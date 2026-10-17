<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Mail\OrderPaidMail;
use App\Models\Order;
use App\Models\SiteSetting;
use App\Services\NotificationService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;

class OrderPaymentController extends Controller
{
    private const ACCEPTED_EVENTS = ['checkout.payment', 'api.charge.payment'];

    /* ══════════════════════════════════════════════════════════════════
       INITIATE — POST /api/public/restaurant-orders/{order}/pay
       ══════════════════════════════════════════════════════════════════ */
    public function initiate(Request $request, Order $order)
    {
        if ($order->payment_status === Order::PAYMENT_PAID) {
            return response()->json(['error' => 'This order is already paid.'], 422);
        }
        if ($order->status === Order::STATUS_CANCELLED) {
            return response()->json(['error' => 'This order was cancelled.'], 422);
        }
        if ($order->isExpired()) {
            return response()->json(['error' => 'This order expired. Please place a new order.'], 422);
        }

        $secretKey = config('services.paychangu.secret_key');
        if (!$secretKey) {
            return response()->json(['error' => 'Payment gateway is not configured.'], 500);
        }

        $amount   = (float) $order->total;
        $currency = $order->payment_currency ?: config('services.paychangu.currency', 'MWK');
        $txRef    = 'ORD-' . $order->order_no . '-' . Str::upper(Str::random(6));

        $websiteUrl = $this->websiteUrl();
        $statusUrl  = $websiteUrl . '/order-status?token=' . $order->access_token . '&paid=1';

        $payload = [
            'amount'       => $amount,
            'currency'     => $currency,
            'email'        => $order->customer_email,
            'first_name'   => $this->firstName($order->customer_name),
            'last_name'    => $this->lastName($order->customer_name),
            'tx_ref'       => $txRef,
            'webhook_url'  => $this->webhookUrl(),
            'callback_url' => $statusUrl,
            'return_url'   => $statusUrl,
        ];

        try {
            $response = Http::withToken($secretKey)->acceptJson()->timeout(25)->post(
                config('services.paychangu.base_url', 'https://api.paychangu.com') . '/payment',
                $payload,
            );
        } catch (\Throwable $e) {
            Log::error('Order payment: network error', ['error' => $e->getMessage()]);
            return response()->json(['error' => 'Could not reach the payment gateway.'], 502);
        }

        $body = $response->json();
        if ($response->failed()) {
            return response()->json(['error' => $body['message'] ?? 'Could not start payment.'], 500);
        }

        $checkoutUrl =
            data_get($body, 'data.checkout_url')
            ?? data_get($body, 'checkout_url')
            ?? data_get($body, 'data.payment_url')
            ?? data_get($body, 'payment_url');

        if (!$checkoutUrl) {
            return response()->json(['error' => 'Gateway did not return a checkout URL.'], 500);
        }

        $order->update([
            'payment_reference' => $txRef,
            'payment_gateway'   => 'paychangu',
            'payment_amount'    => $amount,
        ]);

        return response()->json(['checkout_url' => $checkoutUrl, 'tx_ref' => $txRef]);
    }

    /* ══════════════════════════════════════════════════════════════════
       VERIFY — GET /api/public/restaurant-orders/t/{token}/verify
       ══════════════════════════════════════════════════════════════════ */
    public function verify(string $token)
    {
        $order = Order::where('access_token', $token)->first();
        if (!$order) return response()->json(['error' => 'Order not found.'], 404);

        if ($order->payment_status !== Order::PAYMENT_PAID && $order->payment_reference) {
            try { $this->verifyWithGateway($order, $order->payment_reference); }
            catch (\Throwable $e) { Log::warning('Order verify failed: ' . $e->getMessage()); }
        }

        $order->refresh();
        return response()->json([
            'status'         => $order->status,
            'payment_status' => $order->payment_status,
            'paid'           => $order->isPaid(),
        ]);
    }

    /* ══════════════════════════════════════════════════════════════════
       WEBHOOK — POST /api/public/paychangu/order-webhook
       ══════════════════════════════════════════════════════════════════ */
    public function webhook(Request $request)
    {
        if ($request->isMethod('GET')) {
            return $this->handleRedirect($request);
        }

        $secret    = (string) config('services.paychangu.webhook_secret');
        $signature = (string) $request->header('Signature');
        $payload   = $request->getContent();

        if (!$secret)    return response()->json(['error' => 'Webhook not configured.'], 503);
        if (!$signature) return response()->json(['error' => 'Missing signature.'], 401);

        if (!hash_equals(hash_hmac('sha256', $payload, $secret), $signature)) {
            Log::warning('Order webhook: signature mismatch.');
            return response()->json(['error' => 'Invalid signature.'], 401);
        }

        $data      = $request->all();
        $eventType = $data['event_type'] ?? null;
        $status    = $data['status']     ?? null;
        $txRef     = $data['tx_ref'] ?? data_get($data, 'data.tx_ref')
            ?? $data['reference'] ?? data_get($data, 'data.reference') ?? null;

        $eventOk = $eventType === null || in_array($eventType, self::ACCEPTED_EVENTS, true);
        if ($status !== 'success' || !$txRef || !$eventOk) {
            return response()->json(['status' => 'ignored']);
        }

        $order = Order::where('payment_reference', $txRef)->first();
        if (!$order) {
            Log::error('Order webhook: unknown reference', ['tx_ref' => $txRef]);
            return response()->json(['status' => 'not_found'], 404);
        }

        $amount = (float) ($data['amount'] ?? data_get($data, 'data.amount') ?? 0);

        try { $this->markAsPaid($order, $amount, $data, $txRef); }
        catch (\Throwable $e) {
            Log::error('Order webhook: markAsPaid threw', ['order_id' => $order->id, 'error' => $e->getMessage()]);
            return response()->json(['status' => 'error'], 500);
        }

        return response()->json(['status' => 'success']);
    }

    /* ══════════════════════════════════════════════════════════════════
       MARK AS PAID — the CORE
       ─────────────────────────────────────────────────────────────────
       Phase 1: DB transaction (commit payment + customer state)
       Phase 2: Email (outside txn — never rolls back payment)
       Phase 3: Notifications (outside txn)
       ══════════════════════════════════════════════════════════════════ */
    private function markAsPaid(Order $order, float $amount, array $payload, string $txRef): void
    {
        if ($amount <= 0) return;

        $fresh = null;
        $newlyPaid = false;

        DB::transaction(function () use ($order, $amount, $payload, $txRef, &$fresh, &$newlyPaid) {
            $fresh = Order::lockForUpdate()->find($order->id);
            if (!$fresh) return;

            $state = $fresh->payment_payload ?? [];
            $refs  = $state['processed_refs'] ?? [];
            if (in_array($txRef, $refs, true)) return;

            $refs[] = $txRef;
            $state['processed_refs'] = array_values(array_unique($refs));
            $state['last_payload']   = $payload;
            $state['last_ref']       = $txRef;

            $wasUnpaid = $fresh->payment_status !== Order::PAYMENT_PAID;

            $fresh->update([
                'payment_status'       => Order::PAYMENT_PAID,
                'payment_gateway'      => 'paychangu',
                'payment_amount'       => $amount,
                'payment_confirmed_at' => $fresh->payment_confirmed_at ?? now(),
                'payment_payload'      => $state,
                'status'               => $wasUnpaid && $fresh->status === Order::STATUS_PENDING
                    ? Order::STATUS_PAID
                    : $fresh->status,
            ]);

            $newlyPaid = $wasUnpaid;
        });

        if (!$fresh || !$newlyPaid) return;

        /* ══ PHASE 2: EMAIL ═══════════════════════════════════ */
        try {
            $fresh->load(['items', 'outlet']);
            Mail::to($fresh->customer_email)->send(
                new OrderPaidMail($fresh, $this->siteContact()),
            );
            Log::info('Order paid email sent', ['order_id' => $fresh->id]);
        } catch (\Throwable $e) {
            Log::error('Order paid email failed', [
                'order_id' => $fresh->id, 'error' => $e->getMessage(),
            ]);
        }

        /* ══ PHASE 3: NOTIFICATIONS ═══════════════════════════
           Notify chef + baker at the outlet + all admins/coo/managers */
        try {
            NotificationService::notifyOrderPaid($fresh);
            Log::info('Order paid notifications dispatched', ['order_id' => $fresh->id]);
        } catch (\Throwable $e) {
            Log::warning('Order paid notification failed', [
                'order_id' => $fresh->id, 'error' => $e->getMessage(),
            ]);
        }
    }

    /* ══════════════════════════════════════════════════════════════════
       GATEWAY VERIFY
       ══════════════════════════════════════════════════════════════════ */
    private function verifyWithGateway(Order $order, string $txRef): void
    {
        $secretKey = config('services.paychangu.secret_key');
        if (!$secretKey) return;

        try {
            $response = Http::withToken($secretKey)->acceptJson()->timeout(15)->get(
                config('services.paychangu.base_url', 'https://api.paychangu.com')
                . '/verify-payment/' . urlencode($txRef),
            );
            $body   = $response->json();
            $status = data_get($body, 'data.status') ?? data_get($body, 'status');
            if ($status !== 'success') return;

            $amount = (float) ($body['amount'] ?? data_get($body, 'data.amount') ?? 0);
            $this->markAsPaid($order, $amount, is_array($body) ? $body : [], $txRef);
        } catch (\Throwable $e) {
            Log::error('Order verify failed: ' . $e->getMessage(), ['tx_ref' => $txRef]);
        }
    }

    /* ══════════════════════════════════════════════════════════════════
       REDIRECT HANDLER (browser return)
       ══════════════════════════════════════════════════════════════════ */
    private function handleRedirect(Request $request)
    {
        $txRef      = (string) $request->query('tx_ref', '');
        $order      = $txRef ? Order::where('payment_reference', $txRef)->first() : null;
        $websiteUrl = $this->websiteUrl();

        if (!$order) return redirect()->away($websiteUrl . '/order-status');

        if ($order->payment_status !== Order::PAYMENT_PAID && $order->payment_reference) {
            try { $this->verifyWithGateway($order, $order->payment_reference); } catch (\Throwable) {}
        }

        return redirect()->away($websiteUrl . '/order-status?token=' . $order->access_token . '&paid=1');
    }

    /* ══════════════════════════════════════════════════════════════════
       HELPERS
       ══════════════════════════════════════════════════════════════════ */
    private function websiteUrl(): string
    {
        return rtrim((string) config('app.website_url',
            env('WEBSITE_URL', env('FRONTEND_URL', 'http://localhost:3001'))), '/');
    }

    private function webhookUrl(): string
    {
        return config('services.paychangu.order_webhook_url')
            ?: url('/api/public/paychangu/order-webhook');
    }

    private function siteContact(): array
    {
        try {
            $s = SiteSetting::query()
                ->whereIn('key', ['company_name', 'contact_email', 'contact_phone', 'whatsapp_number'])
                ->pluck('value', 'key')->all();
        } catch (\Throwable) { $s = []; }

        return [
            'name'     => $s['company_name'] ?? config('app.name', 'Little Dove'),
            'email'    => $s['contact_email'] ?? config('mail.from.address'),
            'phone'    => $s['contact_phone'] ?? '',
            'whatsapp' => $s['whatsapp_number'] ?? '',
        ];
    }

    private function firstName(?string $n): string
    {
        return preg_split('/\s+/', trim((string) $n))[0] ?? 'Customer';
    }

    private function lastName(?string $n): string
    {
        $p = preg_split('/\s+/', trim((string) $n));
        array_shift($p);
        return trim(implode(' ', $p)) ?: 'Customer';
    }
}