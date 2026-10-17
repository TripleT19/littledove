<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Mail\PaymentConfirmedMail;
use App\Models\HostelOccupancy;
use App\Models\HostelPayment;
use App\Models\Inquiry;
use App\Models\Room;
use App\Models\SiteSetting;
use App\Services\NotificationService;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;

class PaymentController extends Controller
{
    private const ACCEPTED_EVENT_TYPES = [
        'checkout.payment',
        'api.charge.payment',
    ];

    /* ══════════════════════════════════════════════════════════════════
       INITIATE — POST /api/public/bookings/{inquiry}/pay
       ══════════════════════════════════════════════════════════════════ */
    public function initiate(Request $request, Inquiry $inquiry)
    {
        if ($inquiry->type !== 'hostel') {
            return response()->json(['error' => 'Only hostel bookings can be paid here.'], 422);
        }
        if ($inquiry->payment_status === 'paid') {
            return response()->json(['error' => 'This booking has already been paid. Use /pay-more to top up.'], 422);
        }
        if ($inquiry->payment_status !== 'pending' || $inquiry->isExpired()) {
            return response()->json(['error' => 'This booking is no longer available for payment.'], 422);
        }

        $secretKey = config('services.paychangu.secret_key');
        if (!$secretKey) {
            return response()->json(['error' => 'Payment gateway is not configured.'], 500);
        }

        $amount   = $this->resolveAmount($inquiry);
        $currency = config('services.paychangu.currency', 'MWK');
        $txRef    = 'PC-' . $inquiry->booking_code . '-' . Str::upper(Str::random(6));

        $websiteUrl       = $this->websiteUrl();
        $webhookUrl       = $this->webhookUrl();
        $bookingStatusUrl = $websiteUrl . '/booking-status?token='
            . $inquiry->access_token . '&paid=1';

        $payload = [
            'amount'       => $amount,
            'currency'     => $currency,
            'email'        => $inquiry->email,
            'first_name'   => $this->firstName($inquiry->full_name),
            'last_name'    => $this->lastName($inquiry->full_name),
            'tx_ref'       => $txRef,
            'webhook_url'  => $webhookUrl,
            'callback_url' => $bookingStatusUrl,
            'return_url'   => $bookingStatusUrl,
        ];

        try {
            $response = Http::withToken($secretKey)
                ->acceptJson()
                ->timeout(25)
                ->post(
                    config('services.paychangu.base_url', 'https://api.paychangu.com') . '/payment',
                    $payload,
                );
        } catch (\Throwable $e) {
            Log::error('PayChangu initiate network error', ['error' => $e->getMessage()]);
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
            return response()->json(['error' => 'Payment gateway did not return a checkout URL.'], 500);
        }

        $inquiry->update([
            'payment_reference' => $txRef,
            'payment_gateway'   => 'paychangu',
            'payment_amount'    => $amount,
            'payment_currency'  => $currency,
        ]);

        return response()->json(['checkout_url' => $checkoutUrl, 'tx_ref' => $txRef]);
    }

    /* ══════════════════════════════════════════════════════════════════
       PAY MORE — POST /api/public/bookings/{token}/pay-more
       ══════════════════════════════════════════════════════════════════ */
    public function payMore(Request $request, string $token)
    {
        $data = $request->validate([
            'amount' => ['required', 'numeric', 'min:1000'],
        ]);

        $inquiry = Inquiry::with(['hostel', 'room'])
            ->where('access_token', $token)
            ->where('type', 'hostel')
            ->first();

        if (!$inquiry) {
            return response()->json(['error' => 'Booking not found.'], 404);
        }
        if ($inquiry->payment_status !== 'paid') {
            return response()->json(['error' => 'Complete the initial payment first.'], 422);
        }

        $secretKey = config('services.paychangu.secret_key');
        if (!$secretKey) {
            return response()->json(['error' => 'Payment gateway is not configured.'], 500);
        }

        $amount   = round((float) $data['amount'], 2);
        $currency = $inquiry->payment_currency ?: config('services.paychangu.currency', 'MWK');
        $txRef    = 'PC-' . $inquiry->booking_code . '-T' . Str::upper(Str::random(6));

        $websiteUrl       = $this->websiteUrl();
        $webhookUrl       = $this->webhookUrl();
        $bookingStatusUrl = $websiteUrl . '/booking-status?token='
            . $inquiry->access_token . '&paid=1';

        $payload = [
            'amount'       => $amount,
            'currency'     => $currency,
            'email'        => $inquiry->email,
            'first_name'   => $this->firstName($inquiry->full_name),
            'last_name'    => $this->lastName($inquiry->full_name),
            'tx_ref'       => $txRef,
            'webhook_url'  => $webhookUrl,
            'callback_url' => $bookingStatusUrl,
            'return_url'   => $bookingStatusUrl,
        ];

        try {
            $response = Http::withToken($secretKey)
                ->acceptJson()
                ->timeout(25)
                ->post(
                    config('services.paychangu.base_url', 'https://api.paychangu.com') . '/payment',
                    $payload,
                );
        } catch (\Throwable $e) {
            Log::error('PayChangu payMore network error', ['error' => $e->getMessage()]);
            return response()->json(['error' => 'Could not reach the payment gateway.'], 502);
        }

        $body = $response->json();
        if ($response->failed()) {
            return response()->json(['error' => $body['message'] ?? 'Could not start top-up.'], 500);
        }

        $checkoutUrl =
            data_get($body, 'data.checkout_url')
            ?? data_get($body, 'checkout_url')
            ?? data_get($body, 'data.payment_url')
            ?? data_get($body, 'payment_url');

        if (!$checkoutUrl) {
            return response()->json(['error' => 'Payment gateway did not return a checkout URL.'], 500);
        }

        /* Persist state — do NOT clobber existing processed_refs/attempts */
        $state = $inquiry->payment_payload ?? [];
        $state['top_up_refs'] = array_values(array_unique(array_merge(
            $state['top_up_refs'] ?? [],
            [$txRef],
        )));
        $state['last_ref'] = $txRef;

        $inquiry->update([
            'payment_reference' => $txRef,
            'payment_payload'   => $state,
        ]);

        Log::info('PayChangu payMore initiated', [
            'inquiry_id' => $inquiry->id,
            'tx_ref'     => $txRef,
            'amount'     => $amount,
        ]);

        return response()->json(['checkout_url' => $checkoutUrl, 'tx_ref' => $txRef]);
    }

    /* ══════════════════════════════════════════════════════════════════
       WEBHOOK — POST /api/public/paychangu/webhook
       ══════════════════════════════════════════════════════════════════ */
    public function webhook(Request $request)
    {
        if ($request->isMethod('GET')) {
            return $this->handleRedirect($request);
        }

        $secret    = (string) config('services.paychangu.webhook_secret');
        $signature = (string) $request->header('Signature');
        $payload   = $request->getContent();

        if (!$secret) {
            return response()->json(['error' => 'Webhook not configured.'], 503);
        }
        if (!$signature) {
            return response()->json(['error' => 'Missing signature.'], 401);
        }

        $computed = hash_hmac('sha256', $payload, $secret);
        if (!hash_equals($computed, $signature)) {
            Log::warning('PayChangu webhook: signature mismatch.');
            return response()->json(['error' => 'Invalid signature.'], 401);
        }

        $data      = $request->all();
        $eventType = $data['event_type'] ?? null;
        $status    = $data['status']     ?? null;

        $txRef =
            $data['tx_ref']
            ?? data_get($data, 'data.tx_ref')
            ?? $data['reference']
            ?? data_get($data, 'data.reference')
            ?? null;

        Log::info('PayChangu webhook received', [
            'tx_ref' => $txRef,
            'status' => $status,
            'event'  => $eventType,
            'amount' => $data['amount'] ?? data_get($data, 'data.amount'),
        ]);

        $eventIsAcceptable =
            $eventType === null
            || in_array($eventType, self::ACCEPTED_EVENT_TYPES, true);

        if ($status !== 'success' || !$txRef || !$eventIsAcceptable) {
            return response()->json(['status' => 'ignored']);
        }

        $inquiry = $this->findInquiryByTxRef($txRef);
        if (!$inquiry) {
            Log::error('PayChangu webhook: unknown reference', ['tx_ref' => $txRef]);
            return response()->json(['status' => 'not_found'], 404);
        }

        $confirmedAmount = (float) (
            $data['amount']
            ?? data_get($data, 'data.amount')
            ?? 0
        );

        try {
            $this->markAsPaid($inquiry, $confirmedAmount, $data, $txRef);
        } catch (\Throwable $e) {
            Log::error('PayChangu webhook: markAsPaid threw', [
                'inquiry_id' => $inquiry->id,
                'tx_ref'     => $txRef,
                'error'      => $e->getMessage(),
                'trace'      => $e->getTraceAsString(),
            ]);
            return response()->json(['status' => 'error', 'message' => $e->getMessage()], 500);
        }

        return response()->json(['status' => 'success']);
    }

    /* ══════════════════════════════════════════════════════════════════
       VERIFY — GET /api/public/bookings/{token}/verify
       ══════════════════════════════════════════════════════════════════ */
    public function verify(string $token)
    {
        $inquiry = Inquiry::with(['hostel', 'room'])
            ->where('access_token', $token)
            ->where('type', 'hostel')
            ->first();

        if (!$inquiry) return response()->json(['error' => 'Booking not found.'], 404);

        $refs = [];
        if ($inquiry->payment_reference) $refs[] = $inquiry->payment_reference;
        foreach (($inquiry->payment_payload['top_up_refs'] ?? []) as $r) {
            if ($r && !in_array($r, $refs, true)) $refs[] = $r;
        }

        foreach ($refs as $ref) {
            try {
                $this->verifyWithGateway($inquiry, $ref);
            } catch (\Throwable $e) {
                Log::error('verify: verifyWithGateway threw', [
                    'inquiry_id' => $inquiry->id,
                    'tx_ref'     => $ref,
                    'error'      => $e->getMessage(),
                ]);
            }
        }

        $inquiry->refresh();

        return response()->json([
            'status' => $inquiry->payment_status,
            'paid'   => $inquiry->payment_status === 'paid',
            'amount' => (float) $inquiry->payment_amount,
        ]);
    }

    /* ══════════════════════════════════════════════════════════════════
       RECEIPT — GET /api/public/bookings/{token}/receipt
       ══════════════════════════════════════════════════════════════════ */
    public function receipt(string $token)
    {
        $inquiry = Inquiry::with(['hostel', 'room'])
            ->where('access_token', $token)
            ->where('type', 'hostel')
            ->first();

        if (!$inquiry) return response()->json(['error' => 'Receipt not found.'], 404);
        if ($inquiry->payment_status !== 'paid') return response()->json(['error' => 'Not paid yet.'], 409);

        $state       = $inquiry->payment_payload ?? [];
        $lastPayload = $state['last_payload'] ?? $state;

        $method   = data_get($lastPayload, 'authorization.channel')
            ?? data_get($lastPayload, 'authorization.mobile_money.operator')
            ?? 'Online';
        $operator = data_get($lastPayload, 'authorization.mobile_money.operator');
        $transId  = data_get($lastPayload, 'authorization.mobile_money.trans_id');

        $coverage = $this->computeCoverage($inquiry);
        $contact  = $this->siteContact();

        $payments = collect($state['attempts'] ?? [])
            ->map(fn ($a) => [
                'tx_ref' => $a['tx_ref'] ?? null,
                'amount' => (float) ($a['amount'] ?? 0),
                'at'     => $a['at'] ?? null,
                'type'   => $a['type'] ?? 'payment',
            ])
            ->values()
            ->all();

        return response()->json([
            'receipt_number' => $inquiry->receipt_number,
            'reference'      => $inquiry->payment_reference,
            'booking_code'   => $inquiry->booking_code,
            'paid_at'        => $inquiry->payment_confirmed_at?->toIso8601String(),
            'amount'         => (float) $inquiry->payment_amount,
            'currency'       => $inquiry->payment_currency ?? 'MWK',
            'rate'           => $coverage['rate'] ?? null,
            'coverage'       => $coverage,
            'gateway'        => $inquiry->payment_gateway ?? 'paychangu',
            'method'         => $method,
            'operator'       => $operator,
            'transaction_id' => $transId,
            'payments'       => $payments,

            'customer' => [
                'name'  => $inquiry->full_name,
                'email' => $inquiry->email,
                'phone' => $inquiry->phone,
            ],

            'hostel' => $inquiry->hostel ? [
                'name'   => $inquiry->hostel->name,
                'campus' => $inquiry->hostel->campus ?? null,
            ] : null,

            'room' => $inquiry->room ? [
                'number' => $inquiry->room->room_number,
                'type'   => $inquiry->room->room_type,
            ] : null,

            'start_month' => $inquiry->semester_start?->toDateString(),

            'site' => $contact,
        ]);
    }

    public function receiptPdf(string $token)
    {
        $inquiry = Inquiry::with(['hostel', 'room'])
            ->where('access_token', $token)
            ->where('type', 'hostel')
            ->first();

        if (!$inquiry)                abort(404, 'Receipt not found.');
        if ($inquiry->payment_status !== 'paid') abort(409, 'Not paid yet.');

        $data = $this->receipt($token)->getData(true);

        $pdf = \Barryvdh\DomPDF\Facade\Pdf::loadView('pdf.receipt', ['r' => $data])
            ->setPaper('a4', 'portrait')
            ->setOption('isRemoteEnabled', true)
            ->setOption('isHtml5ParserEnabled', true)
            ->setOption('defaultFont', 'DejaVu Sans');

        return $pdf->download('receipt-' . ($data['receipt_number'] ?? $data['booking_code']) . '.pdf');
    }

    /* ══════════════════════════════════════════════════════════════════
       MARK AS PAID — the CORE
       ─────────────────────────────────────────────────────────────────
       1. DB transaction FIRST (payment_amount, ledger, occupancy)
       2. Email outside the txn
       3. Notifications outside the txn — always, regardless of email
          or allocation success
       ══════════════════════════════════════════════════════════════════ */
    private function markAsPaid(Inquiry $inquiry, float $amount, array $payload = [], string $txRef = ''): void
    {
        if ($amount <= 0) {
            Log::warning('markAsPaid: amount <= 0', [
                'inquiry_id' => $inquiry->id,
                'tx_ref'     => $txRef,
            ]);
            return;
        }

        $isTopUp    = false;
        $committed  = false;
        $fresh      = null;
        $processed  = false;

        /* ══ PHASE 1: DB TRANSACTION ══════════════════════════ */
        try {
            DB::transaction(function () use (
                $inquiry, $amount, $payload, $txRef,
                &$isTopUp, &$fresh, &$processed
            ) {
                $fresh = Inquiry::lockForUpdate()->find($inquiry->id);
                if (!$fresh) return;

                $state         = $fresh->payment_payload ?? [];
                $processedRefs = $state['processed_refs'] ?? [];

                if ($txRef && in_array($txRef, $processedRefs, true)) {
                    Log::info('markAsPaid: tx_ref already processed', [
                        'inquiry_id' => $fresh->id,
                        'tx_ref'     => $txRef,
                    ]);
                    return;
                }

                $isTopUp   = $fresh->payment_status === 'paid';
                $oldAmount = (float) ($fresh->payment_amount ?? 0);
                $newAmount = $isTopUp ? ($oldAmount + $amount) : $amount;

                $rate      = (float) ($fresh->room?->amount_per_bed_per_month ?? 0);
                $newMonths = $fresh->payment_months;
                if ($rate > 0) {
                    $newMonths = max(1, (int) ceil($newAmount / $rate));
                }

                $attempts   = $state['attempts'] ?? [];
                $attempts[] = [
                    'tx_ref' => $txRef,
                    'amount' => $amount,
                    'at'     => now()->toIso8601String(),
                    'type'   => $isTopUp ? 'topup' : 'initial',
                ];

                if ($txRef && !in_array($txRef, $processedRefs, true)) {
                    $processedRefs[] = $txRef;
                }

                $state['last_payload']   = $payload;
                $state['processed_refs'] = array_values(array_unique($processedRefs));
                $state['attempts']       = $attempts;
                if ($txRef) $state['last_ref'] = $txRef;

                $updates = [
                    'payment_status'  => 'paid',
                    'payment_gateway' => 'paychangu',
                    'payment_amount'  => $newAmount,
                    'payment_months'  => $newMonths,
                    'payment_payload' => $state,
                ];
                if (!$fresh->payment_confirmed_at) {
                    $updates['payment_confirmed_at'] = now();
                }
                if (!$fresh->receipt_number) {
                    $updates['receipt_number'] = $this->generateReceiptNumber($fresh);
                }

                $fresh->update($updates);

                Log::info('markAsPaid: DB updated', [
                    'inquiry_id' => $fresh->id,
                    'is_top_up'  => $isTopUp,
                    'old_amount' => $oldAmount,
                    'new_amount' => $newAmount,
                    'tx_ref'     => $txRef,
                ]);

                $fresh->refresh()->load(['hostel', 'room', 'hostelOccupancy']);

                if (!$isTopUp) {
                    $this->tryAllocateOccupancy($fresh);
                    $fresh->refresh()->load(['hostel', 'room', 'hostelOccupancy']);
                }

                if ($occupancy = $fresh->hostelOccupancy) {
                    $this->recordPaymentsAcrossMonths(
                        $occupancy,
                        $amount,
                        $rate,
                        $fresh->semester_start
                            ? Carbon::parse($fresh->semester_start)->startOfMonth()
                            : now()->startOfMonth(),
                        $fresh,
                        null,
                    );
                    Log::info('markAsPaid: ledger extended', [
                        'inquiry_id'   => $fresh->id,
                        'occupancy_id' => $occupancy->id,
                        'amount'       => $amount,
                    ]);
                } else {
                    Log::warning('markAsPaid: no occupancy — ledger NOT extended', [
                        'inquiry_id' => $fresh->id,
                    ]);
                }

                $processed = true;
            });

            $committed = true;
        } catch (\Throwable $e) {
            Log::error('markAsPaid: DB transaction failed', [
                'inquiry_id' => $inquiry->id,
                'tx_ref'     => $txRef,
                'error'      => $e->getMessage(),
                'trace'      => $e->getTraceAsString(),
            ]);
            throw $e;
        }

        if (!$committed || !$processed || !$fresh) {
            return;
        }

        /* ══ PHASE 2: EMAIL ═══════════════════════════════════ */
        try {
            $coverage = $this->computeCoverage($fresh);
            Mail::to($fresh->email)->send(
                new PaymentConfirmedMail(
                    inquiry:     $fresh,
                    amountPaid:  $amount,
                    currency:    $fresh->payment_currency ?? 'MWK',
                    coverage:    $coverage,
                    isTopUp:     $isTopUp,
                    siteContact: $this->siteContact(),
                ),
            );
            Log::info('markAsPaid: email sent', [
                'inquiry_id' => $fresh->id,
                'to'         => $fresh->email,
            ]);
        } catch (\Throwable $e) {
            Log::error('markAsPaid: email failed', [
                'inquiry_id' => $fresh->id,
                'error'      => $e->getMessage(),
            ]);
        }

        /* ══ PHASE 3: NOTIFICATIONS ═══════════════════════════
           Notify admins/coo/managers + outlet manager of the payment */
        try {
            $this->dispatchPaymentNotification($fresh, $amount, $isTopUp);
        } catch (\Throwable $e) {
            Log::warning('markAsPaid: notification failed', [
                'inquiry_id' => $fresh->id,
                'error'      => $e->getMessage(),
            ]);
        }
    }

    /* ══════════════════════════════════════════════════════════════════
       NOTIFY ADMINS + OUTLET MANAGERS OF HOSTEL PAYMENT
       ══════════════════════════════════════════════════════════════════ */
    private function dispatchPaymentNotification(Inquiry $inquiry, float $amount, bool $isTopUp): void
    {
        $bookingRef  = $inquiry->booking_code ?? $inquiry->reference;
        $hostelName  = $inquiry->hostel?->name ?? 'Hostel';
        $outletId    = $inquiry->hostel?->outlet_id;

        $title = ($isTopUp ? 'Top-up' : 'Payment') . " — {$bookingRef}";
        $body  = sprintf(
            '%s · %s · %s %s',
            $inquiry->full_name,
            $hostelName,
            number_format($amount, 2),
            $inquiry->payment_currency ?: 'MWK'
        );
        $data = [
            'inquiry_id'   => $inquiry->id,
            'booking_code' => $bookingRef,
            'is_top_up'    => $isTopUp,
            'amount'       => $amount,
            'hostel_id'    => $inquiry->hostel_id,
        ];

        /* Outlet-scoped managers + admin + coo */
        if ($outletId) {
            NotificationService::notifyManagersForOutlet(
                (int) $outletId,
                'hostel.payment',
                $title,
                $body,
                '/hostels',
                $data,
            );
        } else {
            /* Fallback — no outlet, notify all admins/coo/managers */
            NotificationService::notifyRoles(
                ['admin', 'coo', 'manager'],
                'hostel.payment',
                $title,
                $body,
                '/hostels',
                $data,
            );
        }

        Log::info('Hostel payment notifications dispatched', [
            'inquiry_id' => $inquiry->id,
            'booking'    => $bookingRef,
            'is_top_up'  => $isTopUp,
        ]);
    }

    /* ══════════════════════════════════════════════════════════════════
       COVERAGE
       ══════════════════════════════════════════════════════════════════ */
    private function computeCoverage(Inquiry $inquiry): ?array
    {
        $amount = (float) ($inquiry->payment_amount ?? 0);

        $rate = $inquiry->room?->amount_per_bed_per_month
            ? (float) $inquiry->room->amount_per_bed_per_month
            : 0.0;

        if ($rate <= 0 && $amount > 0 && $inquiry->payment_months) {
            $rate = round($amount / max(1, (int) $inquiry->payment_months), 2);
        }

        if ($amount <= 0 || $rate <= 0) return null;

        $full    = (int) floor($amount / $rate);
        $rem     = round($amount - $full * $rate, 2);
        $hasPart = $rem > 0.009;

        $sm = $this->monthsForSemesterStart($inquiry->semester_start?->toDateString());
        $sa = round($rate * $sm, 2);

        return [
            'rate'             => $rate,
            'amount'           => $amount,
            'full_months'      => $full,
            'partial_amount'   => $hasPart ? $rem : 0.0,
            'partial_balance'  => $hasPart ? round($rate - $rem, 2) : 0.0,
            'months_touched'   => $full + ($hasPart ? 1 : 0),
            'has_partial'      => $hasPart,
            'semester_months'  => $sm,
            'semester_amount'  => $sa,
            'semester_balance' => max(0, round($sa - $amount, 2)),
            'is_semester_paid' => $amount >= ($sa - 0.009),
        ];
    }

    private function monthsForSemesterStart(?string $start): int
    {
        if (!$start) return 4;
        try {
            $m = (int) Carbon::parse($start)->format('n');
        } catch (\Throwable) {
            return 4;
        }
        return ($m === 5 || $m === 6) ? 3 : 4;
    }

    /* ══════════════════════════════════════════════════════════════════
       GATEWAY / LOOKUP
       ══════════════════════════════════════════════════════════════════ */
    private function handleRedirect(Request $request)
    {
        $txRef      = (string) $request->query('tx_ref', '');
        $inquiry    = $txRef ? $this->findInquiryByTxRef($txRef) : null;
        $websiteUrl = $this->websiteUrl();

        if (!$inquiry) {
            return redirect()->away($websiteUrl . '/booking-status');
        }

        if ($inquiry->payment_status === 'pending' && $inquiry->payment_reference) {
            try {
                $this->verifyWithGateway($inquiry, $inquiry->payment_reference);
            } catch (\Throwable $e) {
                Log::warning("handleRedirect verify failed: {$e->getMessage()}");
            }
        }

        return redirect()->away(
            $websiteUrl . '/booking-status?token=' . $inquiry->access_token . '&paid=1',
        );
    }

    private function verifyWithGateway(Inquiry $inquiry, string $txRef): void
    {
        $secretKey = config('services.paychangu.secret_key');
        if (!$secretKey) return;

        try {
            $response = Http::withToken($secretKey)
                ->acceptJson()
                ->timeout(15)
                ->get(
                    config('services.paychangu.base_url', 'https://api.paychangu.com')
                    . '/verify-payment/' . urlencode($txRef),
                );

            $body   = $response->json();
            $status = data_get($body, 'data.status') ?? data_get($body, 'status');

            Log::info('PayChangu verify result', [
                'tx_ref' => $txRef,
                'status' => $status,
                'amount' => $body['amount'] ?? data_get($body, 'data.amount'),
            ]);

            if ($status !== 'success') return;

            $confirmedAmount = (float) (
                $body['amount']
                ?? data_get($body, 'data.amount')
                ?? 0
            );

            $this->markAsPaid($inquiry, $confirmedAmount, is_array($body) ? $body : [], $txRef);
        } catch (\Throwable $e) {
            Log::error("PayChangu verify failed: {$e->getMessage()}", [
                'tx_ref' => $txRef,
                'trace'  => $e->getTraceAsString(),
            ]);
        }
    }

    private function findInquiryByTxRef(string $txRef): ?Inquiry
    {
        /* 1. Primary reference */
        $inquiry = Inquiry::with(['hostel', 'room'])
            ->where('payment_reference', $txRef)
            ->first();
        if ($inquiry) return $inquiry;

        /* 2. Any top-up ref */
        try {
            $inquiry = Inquiry::with(['hostel', 'room'])
                ->whereJsonContains('payment_payload->top_up_refs', $txRef)
                ->first();
            if ($inquiry) return $inquiry;
        } catch (\Throwable $e) {
            Log::warning('findInquiryByTxRef: JSON search failed', [
                'tx_ref' => $txRef,
                'error'  => $e->getMessage(),
            ]);
        }

        /* 3. Extract booking code from PC-{CODE}-XXX */
        if (preg_match('/^PC-([A-Z0-9]+)-/i', $txRef, $m)) {
            return Inquiry::with(['hostel', 'room'])
                ->where('booking_code', strtoupper($m[1]))
                ->whereIn('payment_status', ['pending', 'paid'])
                ->first();
        }

        return null;
    }

    /* ══════════════════════════════════════════════════════════════════
       OCCUPANCY / LEDGER
       ══════════════════════════════════════════════════════════════════ */
    private function tryAllocateOccupancy(Inquiry $inquiry): void
    {
        if ($inquiry->type !== 'hostel' || !$inquiry->room_id) return;
        if (HostelOccupancy::where('inquiry_id', $inquiry->id)->exists()) {
            $this->syncRoomCounter((int) $inquiry->room_id);
            return;
        }

        try {
            DB::transaction(function () use ($inquiry) {
                $room = Room::lockForUpdate()->find($inquiry->room_id);
                if (!$room) return;
                if (HostelOccupancy::where('inquiry_id', $inquiry->id)->exists()) return;

                $active = $room->occupancies()->where('is_active', true)->count();
                if ($active >= $room->capacity) {
                    Log::warning('Allocation skipped: room full', ['inquiry_id' => $inquiry->id]);
                    return;
                }

                $startMonth = $inquiry->semester_start
                    ? Carbon::parse($inquiry->semester_start)->startOfMonth()
                    : now()->startOfMonth();

                $checkIn = $inquiry->check_in
                    ? ($inquiry->check_in instanceof Carbon
                        ? $inquiry->check_in->copy()
                        : Carbon::parse($inquiry->check_in))
                    : $startMonth->copy();

                $occupancy = HostelOccupancy::create([
                    'inquiry_id'               => $inquiry->id,
                    'user_id'                  => null,
                    'occupant_name'            => $inquiry->full_name,
                    'occupant_email'           => $inquiry->email,
                    'room_id'                  => $room->id,
                    'check_in'                 => $checkIn->toDateString(),
                    'payment_start_date'       => $startMonth,
                    'amount_per_bed_per_month' => $room->amount_per_bed_per_month,
                    'is_active'                => true,
                    'notes'                    => "Booked online · {$inquiry->booking_code}",
                ]);

                $this->recordPaymentsAcrossMonths(
                    $occupancy,
                    (float) $inquiry->payment_amount,
                    (float) $room->amount_per_bed_per_month,
                    $startMonth,
                    $inquiry,
                    null,
                );

                $this->syncRoomCounter($room->id);

                Log::info('Allocation created', [
                    'inquiry_id'   => $inquiry->id,
                    'occupancy_id' => $occupancy->id,
                    'room_id'      => $room->id,
                ]);
            });
        } catch (\Throwable $e) {
            Log::error("Auto-allocation failed for inquiry {$inquiry->id}: {$e->getMessage()}");
        }
    }

    private function syncRoomCounter(int $roomId): void
    {
        $room = Room::find($roomId);
        if (!$room) return;

        $actual = $room->occupancies()->where('is_active', true)->count();
        $room->occupied = $actual;
        $room->status   = $actual >= $room->capacity ? 'full' : 'available';
        $room->save();
    }

    private function recordPaymentsAcrossMonths(
        HostelOccupancy $occupancy,
        float $totalAmount,
        float $rate,
        Carbon $startMonth,
        Inquiry $inquiry,
        ?int $recordedBy
    ): void {
        if ($totalAmount <= 0) return;

        if ($rate <= 0) {
            HostelPayment::create([
                'occupancy_id'   => $occupancy->id,
                'amount'         => round($totalAmount, 2),
                'period_month'   => $startMonth->toDateString(),
                'payment_date'   => $inquiry->payment_confirmed_at?->toDateString() ?? now()->toDateString(),
                'payment_method' => 'mobile_money',
                'source'         => 'paychangu',
                'reference'      => $inquiry->payment_reference,
                'notes'          => "Paid online · {$inquiry->booking_code}",
                'recorded_by'    => $recordedBy,
            ]);
            return;
        }

        $remaining = round($totalAmount, 2);
        $cursor    = $startMonth->copy();
        $guard     = 0;

        while ($remaining > 0.009 && $guard < 240) {
            $guard++;
            $monthKey = $cursor->toDateString();

            $alreadyPaid = (float) $occupancy->payments()
                ->where('period_month', $monthKey)
                ->sum('amount');

            $monthBalance = max(0, $rate - $alreadyPaid);
            if ($monthBalance <= 0.009) {
                $cursor->addMonth();
                continue;
            }

            $allocate = round(min($remaining, $monthBalance), 2);

            HostelPayment::create([
                'occupancy_id'   => $occupancy->id,
                'amount'         => $allocate,
                'period_month'   => $monthKey,
                'payment_date'   => $inquiry->payment_confirmed_at?->toDateString() ?? now()->toDateString(),
                'payment_method' => 'mobile_money',
                'source'         => 'paychangu',
                'reference'      => $inquiry->payment_reference,
                'notes'          => "Paid online · {$inquiry->booking_code}",
                'recorded_by'    => $recordedBy,
            ]);

            $remaining = round($remaining - $allocate, 2);
            $cursor->addMonth();
        }
    }

    /* ══════════════════════════════════════════════════════════════════
       MISC
       ══════════════════════════════════════════════════════════════════ */
    private function generateReceiptNumber(Inquiry $inquiry): string
    {
        $base      = sprintf('LD-%s-%s', now()->format('Y'), $inquiry->booking_code);
        $candidate = $base;
        $i         = 1;
        while (Inquiry::where('receipt_number', $candidate)->exists()) {
            $i++;
            $candidate = $base . '-' . $i;
        }
        return $candidate;
    }

    private function siteContact(): array
    {
        try {
            $s = SiteSetting::query()
                ->whereIn('key', ['company_name', 'contact_email', 'contact_phone', 'whatsapp_number'])
                ->pluck('value', 'key')
                ->all();
        } catch (\Throwable) {
            $s = [];
        }

        return [
            'name'     => $s['company_name'] ?? config('app.name', 'Little Dove Investments'),
            'email'    => $s['contact_email'] ?? config('mail.from.address', 'hello@example.com'),
            'phone'    => $s['contact_phone'] ?? '',
            'whatsapp' => $s['whatsapp_number'] ?? '',
        ];
    }

    private function websiteUrl(): string
    {
        $url = config('app.website_url',
            env('WEBSITE_URL', env('FRONTEND_URL', 'http://localhost:3001')));
        return rtrim((string) $url, '/');
    }

    private function webhookUrl(): string
    {
        $explicit = config('services.paychangu.webhook_url');
        return $explicit ?: url('/api/public/paychangu/webhook');
    }

    private function resolveAmount(Inquiry $inquiry): float
    {
        if ($inquiry->payment_amount && (float) $inquiry->payment_amount > 0) {
            return (float) $inquiry->payment_amount;
        }
        $rate = (float) ($inquiry->room?->amount_per_bed_per_month ?? 0);
        return $rate > 0 ? round($rate * 4, 2) : 100.00;
    }

    private function firstName(?string $name): string
    {
        return preg_split('/\s+/', trim((string) $name))[0] ?? 'Customer';
    }

    private function lastName(?string $name): string
    {
        $parts = preg_split('/\s+/', trim((string) $name));
        array_shift($parts);
        return trim(implode(' ', $parts)) ?: 'Customer';
    }
}