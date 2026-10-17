<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Mail\SubscriptionConfirmedMail;
use App\Models\SiteSetting;
use App\Models\Subscription;
use App\Models\SubscriptionPayment;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;

class MealPlanPaymentController extends Controller
{
    private const ACCEPTED_EVENTS = ['checkout.payment', 'api.charge.payment'];

    public function initiate(Request $request, Subscription $subscription)
    {
        if ($subscription->status !== 'pending') {
            return response()->json(['error' => 'This subscription is not awaiting payment.'], 422);
        }

        $secret = config('services.paychangu.secret_key');
        if (!$secret) {
            return response()->json(['error' => 'Payment gateway is not configured.'], 500);
        }

        $amount   = (float) ($subscription->monthly_rate * $subscription->months);
        $currency = config('services.paychangu.currency', 'MWK');
        $txRef    = 'SUB-' . $subscription->reference . '-' . Str::upper(Str::random(6));

        $websiteUrl = $this->websiteUrl();
        $statusUrl  = $websiteUrl . '/meal-plan-status?token=' . $subscription->access_token . '&paid=1';

        $payload = [
            'amount'       => $amount,
            'currency'     => $currency,
            'email'        => $subscription->customer_email,
            'first_name'   => $this->firstName($subscription->subscriber_name),
            'last_name'    => $this->lastName($subscription->subscriber_name),
            'tx_ref'       => $txRef,
            'webhook_url'  => $this->webhookUrl(),
            'callback_url' => $statusUrl,
            'return_url'   => $statusUrl,
        ];

        try {
            $response = Http::withToken($secret)->acceptJson()->timeout(25)->post(
                config('services.paychangu.base_url', 'https://api.paychangu.com') . '/payment',
                $payload,
            );
        } catch (\Throwable $e) {
            Log::error('Meal plan pay: network error', ['error' => $e->getMessage()]);
            return response()->json(['error' => 'Could not reach the payment gateway.'], 502);
        }

        $body = $response->json();
        if ($response->failed()) {
            return response()->json(['error' => $body['message'] ?? 'Could not start payment.'], 500);
        }

        $checkoutUrl = data_get($body, 'data.checkout_url')
            ?? data_get($body, 'checkout_url')
            ?? data_get($body, 'data.payment_url')
            ?? data_get($body, 'payment_url');

        if (!$checkoutUrl) {
            return response()->json(['error' => 'Gateway did not return a checkout URL.'], 500);
        }

        $subscription->update([
            'payment_reference' => $txRef,
            'payment_gateway'   => 'paychangu',
        ]);

        return response()->json(['checkout_url' => $checkoutUrl, 'tx_ref' => $txRef]);
    }

    public function verify(string $token)
    {
        $sub = Subscription::where('access_token', $token)->first();
        if (!$sub) return response()->json(['error' => 'Not found.'], 404);

        if ($sub->payment_status !== 'paid' && $sub->payment_reference) {
            try { $this->verifyWithGateway($sub, $sub->payment_reference); }
            catch (\Throwable $e) { Log::warning('Meal plan verify failed: ' . $e->getMessage()); }
        }

        $sub->refresh();
        return response()->json([
            'status'         => $sub->status,
            'payment_status' => $sub->payment_status,
            'paid'           => $sub->payment_status === 'paid',
        ]);
    }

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

        $sub = Subscription::where('payment_reference', $txRef)->first();
        if (!$sub) {
            Log::error('Meal plan webhook: unknown reference', ['tx_ref' => $txRef]);
            return response()->json(['status' => 'not_found'], 404);
        }

        $amount = (float) ($data['amount'] ?? data_get($data, 'data.amount') ?? 0);

        try { $this->markAsPaid($sub, $amount, $data, $txRef); }
        catch (\Throwable $e) {
            Log::error('Meal plan webhook failed', ['sub_id' => $sub->id, 'error' => $e->getMessage()]);
            return response()->json(['status' => 'error'], 500);
        }

        return response()->json(['status' => 'success']);
    }

    private function markAsPaid(Subscription $sub, float $amount, array $payload, string $txRef): void
    {
        if ($amount <= 0) return;

        $fresh = null;
        $newlyPaid = false;

        DB::transaction(function () use ($sub, $amount, $payload, $txRef, &$fresh, &$newlyPaid) {
            $fresh = Subscription::lockForUpdate()->find($sub->id);
            if (!$fresh) return;
            if ($fresh->payment_status === 'paid') return;

            $start = $fresh->start_date ? Carbon::parse($fresh->start_date) : now()->startOfDay();
            if ($start->lt(now()->startOfDay())) {
                $start = now()->startOfDay();
            }
            $end = $start->copy()->addMonths((int) $fresh->months)->subDay();

            $fresh->update([
                'status'               => 'active',
                'payment_status'       => 'paid',
                'payment_gateway'      => 'paychangu',
                'payment_reference'    => $txRef,
                'payment_payload'      => $payload,
                'payment_confirmed_at' => now(),
                'amount_paid'          => $amount,
                'start_date'           => $start->toDateString(),
                'end_date'             => $end->toDateString(),
                'receipt_number'       => 'LD-MP-' . now()->format('Y') . '-' . Str::upper(Str::random(6)),
            ]);

            SubscriptionPayment::create([
                'subscription_id' => $fresh->id,
                'amount'          => $amount,
                'payment_date'    => now()->toDateString(),
                'payment_method'  => 'mobile_money',
                'reference'       => $txRef,
                'notes'           => 'Paid online · ' . $fresh->reference,
                'type'            => 'payment',
            ]);

            $newlyPaid = true;
        });

        if (!$fresh || !$newlyPaid) return;

        try {
            $fresh->load(['outlet', 'payments']);
            Mail::to($fresh->customer_email)->send(
                new SubscriptionConfirmedMail($fresh, $this->siteContact()),
            );
        } catch (\Throwable $e) {
            Log::error('Meal plan email failed', ['sub_id' => $fresh->id, 'error' => $e->getMessage()]);
        }
    }

    private function verifyWithGateway(Subscription $sub, string $txRef): void
    {
        $secret = config('services.paychangu.secret_key');
        if (!$secret) return;

        $response = Http::withToken($secret)->acceptJson()->timeout(15)->get(
            config('services.paychangu.base_url', 'https://api.paychangu.com')
            . '/verify-payment/' . urlencode($txRef),
        );

        $body   = $response->json();
        $status = data_get($body, 'data.status') ?? data_get($body, 'status');
        if ($status !== 'success') return;

        $amount = (float) ($body['amount'] ?? data_get($body, 'data.amount') ?? 0);
        $this->markAsPaid($sub, $amount, is_array($body) ? $body : [], $txRef);
    }

    private function handleRedirect(Request $request)
    {
        $txRef = (string) $request->query('tx_ref', '');
        $sub   = $txRef ? Subscription::where('payment_reference', $txRef)->first() : null;
        $websiteUrl = $this->websiteUrl();

        if (!$sub) return redirect()->away($websiteUrl . '/meal-plan-status');

        if ($sub->payment_status !== 'paid' && $sub->payment_reference) {
            try { $this->verifyWithGateway($sub, $sub->payment_reference); } catch (\Throwable) {}
        }

        return redirect()->away($websiteUrl . '/meal-plan-status?token=' . $sub->access_token . '&paid=1');
    }

    private function websiteUrl(): string
    {
        return rtrim((string) config('app.website_url',
            env('WEBSITE_URL', env('FRONTEND_URL', 'http://localhost:3001'))), '/');
    }

    private function webhookUrl(): string
    {
        return config('services.paychangu.subscription_webhook_url')
            ?: url('/api/public/paychangu/subscription-webhook');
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