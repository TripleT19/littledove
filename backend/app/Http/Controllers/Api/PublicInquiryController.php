<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Mail\BookingConfirmationMail;
use App\Mail\NewInquiryReceivedMail;
use App\Models\AppNotification;
use App\Models\Hostel;
use App\Models\HostelOccupancy;
use App\Models\Inquiry;
use App\Models\Room;
use App\Models\SiteSetting;
use App\Models\User;
use App\Support\Settings;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Throwable;

class PublicInquiryController extends Controller
{
    /* ══════════════════════════════════════════════════════════════════
       HOSTEL BOOKING
       ══════════════════════════════════════════════════════════════════ */

    public function bookHostel(Request $request)
    {
        $data = $request->validate([
            'full_name'      => ['required', 'string', 'max:150'],
            'email'          => ['required', 'email', 'max:255'],
            'phone'          => ['required', 'string', 'max:30'],
            'hostel_slug'    => ['required', 'string', 'exists:hostels,slug'],
            'room_id'        => ['nullable', 'integer', 'exists:rooms,id'],
            'check_in'       => ['nullable', 'date', 'after_or_equal:today'],
            'payment_amount' => ['required', 'numeric', 'min:0'],
            'payment_method' => ['nullable', 'in:manual,online'],
            'message'        => ['nullable', 'string', 'max:2000'],
            '_hp'            => ['nullable', 'string', 'max:255'],
        ]);

        if ($this->isSpam($request)) {
            return response()->json([
                'message' => 'Thank you. We will be in touch shortly.',
            ], 201);
        }

        $hostel = Hostel::query()
            ->where('slug', $data['hostel_slug'])
            ->where('is_active', true)
            ->first();

        if (!$hostel) {
            return response()->json([
                'error' => 'This hostel is currently unavailable.',
            ], 404);
        }

        /* ── Payment method: decided strictly by admin setting ──────── */
        $onlinePaymentsEnabled = $this->settingIsEnabled(
            Settings::get('online_payments_enabled', '1')
        );
        $gatewayConfigured = (bool) config('services.paychangu.secret_key');

        $paymentMethod = ($onlinePaymentsEnabled && $gatewayConfigured)
            ? 'online'
            : 'manual';

        /* ── Resolve the requested room ──────────────────────────── */
        if (!empty($data['room_id'])) {
            $room = $hostel->rooms()
                ->where('rooms.id', $data['room_id'])
                ->first();

            if (!$room) {
                return response()->json([
                    'error' => 'That room does not belong to this hostel.',
                ], 422);
            }
        } else {
            $room = $hostel->rooms()
                ->get()
                ->filter(fn (Room $c) => $this->roomHasSpace($c))
                ->sortBy('amount_per_bed_per_month')
                ->first();
        }

        if (!$room) {
            return response()->json([
                'error' => 'No rooms are available in this hostel right now.',
            ], 422);
        }

        $monthlyRate = (float) ($room->amount_per_bed_per_month ?? 0);
        if ($monthlyRate <= 0) {
            return response()->json([
                'error' => 'This room has no price set. Please contact support.',
            ], 422);
        }

        /* ── Payment settings ───────────────────────────────────── */
        $minAbsolute = max(0, (float) Settings::get('min_payment_absolute', '0'));
        $minMonths   = max(1, (int) Settings::get('min_payment_months', '1'));
        $maxMonths   = max($minMonths, (int) Settings::get('max_payment_months', '4'));
        $expiryDays  = max(1, min(30, (int) Settings::get('booking_expiry_days', '7')));

        $minAmount = round(max($monthlyRate * $minMonths, $minAbsolute), 2);
        $maxAmount = round($monthlyRate * $maxMonths, 2);
        $amount    = round((float) $data['payment_amount'], 2);

        if ($maxAmount < $minAmount) {
            Log::error('Invalid hostel payment settings.', [
                'hostel_id' => $hostel->id,
                'room_id'   => $room->id,
                'minimum'   => $minAmount,
                'maximum'   => $maxAmount,
            ]);
            return response()->json([
                'error' => 'The hostel payment settings are invalid. Please contact the administrator.',
            ], 422);
        }

        if ($amount < $minAmount) {
            return response()->json([
                'error'          => 'The minimum payment is MWK ' . number_format($minAmount, 2) . '.',
                'minimum_amount' => $minAmount,
                'maximum_amount' => $maxAmount,
                'minimum_months' => $minMonths,
                'maximum_months' => $maxMonths,
                'monthly_rate'   => $monthlyRate,
            ], 422);
        }

        if ($amount > $maxAmount) {
            return response()->json([
                'error'          => 'The maximum payment is MWK ' . number_format($maxAmount, 2) . '.',
                'minimum_amount' => $minAmount,
                'maximum_amount' => $maxAmount,
                'minimum_months' => $minMonths,
                'maximum_months' => $maxMonths,
                'monthly_rate'   => $monthlyRate,
            ], 422);
        }

        /* ── Semester + months ──────────────────────────────────── */
        $semester = SiteSetting::currentSemester();
        if (!is_array($semester)) $semester = [];

        $semesterMonths = $this->monthsForSemesterStart(
            isset($semester['start']) ? (string) $semester['start'] : null
        );

        $months   = max(1, min($maxMonths, (int) ceil($amount / $monthlyRate)));
        $currency = config('services.paychangu.currency', 'MWK');

        /* ── Create the booking inside a locked transaction ─────── */
        try {
            $result = DB::transaction(function () use (
                $data, $hostel, $room, $semester, $amount, $months,
                $currency, $expiryDays, $paymentMethod, $request
            ) {
                $freshRoom = Room::query()->lockForUpdate()->find($room->id);
                if (!$freshRoom) {
                    return ['error' => 'The selected room could not be found.'];
                }

                $activeOccupancies = $freshRoom->occupancies()
                    ->where('is_active', true)
                    ->count();

                $pendingReservations = Inquiry::query()
                    ->where('room_id', $freshRoom->id)
                    ->where('type', 'hostel')
                    ->where('payment_status', 'pending')
                    ->whereIn('status', ['pending', 'awaiting_confirmation'])
                    ->where(function ($query) {
                        $query->where(function ($q) {
                            $q->whereNotNull('reserved_until')
                                ->where('reserved_until', '>', now());
                        })->orWhere(function ($q) {
                            $q->whereNull('reserved_until')
                                ->whereNotNull('expires_at')
                                ->where('expires_at', '>', now());
                        });
                    })
                    ->count();

                if (($activeOccupancies + $pendingReservations) >= (int) $freshRoom->capacity) {
                    return ['error' => 'That room was just taken. Please select another room.'];
                }

                $reservedUntil = now()->addDays($expiryDays);

                $inquiry = Inquiry::create([
                    'reference'        => Inquiry::generateReference('HSB'),
                    'booking_code'     => Inquiry::generateBookingCode(),
                    'access_token'     => Inquiry::generateAccessToken(),

                    'type'             => 'hostel',
                    'full_name'        => trim($data['full_name']),
                    'email'            => strtolower(trim($data['email'])),
                    'phone'            => trim($data['phone']),
                    'message'          => $data['message'] ?? null,

                    'hostel_id'        => $hostel->id,
                    'room_id'          => $freshRoom->id,
                    'check_in'         => $data['check_in'] ?? null,

                    'status'           => 'pending',

                    'payment_method'   => $paymentMethod,
                    'payment_status'   => 'pending',
                    'payment_amount'   => $amount,
                    'payment_currency' => $currency,
                    'payment_months'   => $months,

                    'reserved_until'   => $reservedUntil,
                    'expires_at'       => $reservedUntil,

                    'semester_name'    => $semester['name'] ?? null,
                    'semester_start'   => $semester['start'] ?? null,
                    'semester_end'     => $semester['end'] ?? null,

                    'source'           => 'website',
                    'ip'               => $request->ip(),
                    'user_agent'       => substr((string) $request->userAgent(), 0, 255),
                ]);

                return [
                    'inquiry'        => $inquiry,
                    'reserved_until' => $reservedUntil,
                ];
            }, 3);
        } catch (Throwable $e) {
            Log::error('Hostel booking creation failed.', [
                'hostel_id' => $hostel->id,
                'room_id'   => $room->id,
                'email'     => $data['email'],
                'error'     => $e->getMessage(),
            ]);
            return response()->json([
                'error' => 'We could not complete your booking. Please try again or contact support.',
            ], 500);
        }

        if (isset($result['error'])) {
            return response()->json(['error' => $result['error']], 422);
        }

        /** @var Inquiry $inquiry */
        $inquiry = $result['inquiry'];

        $emailSent = $this->sendBookingEmail($inquiry);
        $this->notifyAdmins(
            $inquiry,
            'New hostel booking',
            "{$inquiry->full_name} submitted a hostel booking — {$inquiry->booking_code}"
        );
        $this->emailAdmins($inquiry);

        $checkoutAvailable = $paymentMethod === 'online' && $gatewayConfigured;

        return response()->json([
            'id'             => $inquiry->id,
            'access_token'   => $inquiry->access_token,
            'booking_code'   => $inquiry->booking_code,
            'reference'      => $inquiry->reference,

            'status'         => $inquiry->status,
            'payment_status' => $inquiry->payment_status,
            'payment_method' => $inquiry->payment_method,

            'message' => $paymentMethod === 'online'
                ? 'Booking reserved! Complete your payment to confirm.'
                : 'Booking reserved! Upload your payment receipt to confirm.',

            'reserved_until'  => $inquiry->reserved_until?->toIso8601String(),
            'expires_at'      => $inquiry->expires_at?->toIso8601String(),
            'hours_left'      => $inquiry->hoursUntilExpiry(),
            'expiry_days'     => $expiryDays,

            'semester'        => $semester,
            'semester_months' => $semesterMonths,

            'payment_amount'   => (float) $inquiry->payment_amount,
            'payment_months'   => (int) $inquiry->payment_months,
            'payment_currency' => $inquiry->payment_currency,
            'payment_rate'     => $monthlyRate,

            'minimum_payment' => $minAmount,
            'maximum_payment' => $maxAmount,

            'checkout_available' => $checkoutAvailable,
            'email_sent'         => $emailSent,

            'whatsapp_number' => Settings::get('payment_proof_whatsapp', ''),
        ], 201);
    }

    /* ══════════════════════════════════════════════════════════════════
       BOOKING LOOKUP
       ══════════════════════════════════════════════════════════════════ */

    public function lookupBooking(Request $request)
    {
        $data = $request->validate([
            'email' => ['required', 'email', 'max:255'],
            'code'  => ['required', 'string', 'min:4', 'max:12'],
        ]);

        $inquiry = Inquiry::with(['hostel', 'room'])
            ->where('email', strtolower(trim($data['email'])))
            ->where('booking_code', strtoupper(trim($data['code'])))
            ->where('type', 'hostel')
            ->first();

        if (!$inquiry) {
            return response()->json([
                'error' => 'No booking was found for that email and booking code.',
            ], 404);
        }

        $this->expireBookingIfNecessary($inquiry);
        $inquiry->refresh()->load(['hostel', 'room']);

        return response()->json($this->serializeBooking($inquiry));
    }

    public function showBookingByToken(string $token)
    {
        $inquiry = Inquiry::with(['hostel', 'room'])
            ->where('access_token', $token)
            ->where('type', 'hostel')
            ->first();

        if (!$inquiry) {
            return response()->json([
                'error' => 'This booking link is invalid or has expired.',
            ], 404);
        }

        $this->expireBookingIfNecessary($inquiry);
        $inquiry->refresh()->load(['hostel', 'room']);

        return response()->json($this->serializeBooking($inquiry));
    }

    public function resendBookingEmail(Request $request)
    {
        $data  = $request->validate(['email' => ['required', 'email', 'max:255']]);
        $email = strtolower(trim($data['email']));
        $generic = ['message' => 'If we found a booking for that email, we sent the details again.'];

        $recent = Inquiry::where('email', $email)
            ->where('type', 'hostel')
            ->where('updated_at', '>', now()->subHour())
            ->count();

        if ($recent >= 3) return response()->json($generic);

        $inquiry = Inquiry::with(['hostel', 'room'])
            ->where('email', $email)
            ->where('type', 'hostel')
            ->latest()
            ->first();

        if (!$inquiry) return response()->json($generic);

        $this->expireBookingIfNecessary($inquiry);
        $this->sendBookingEmail($inquiry);
        $inquiry->touch();

        return response()->json($generic);
    }

    private function expireBookingIfNecessary(Inquiry $inquiry): void
    {
        if ($inquiry->payment_status !== 'pending') return;

        $expiry = $inquiry->expires_at ?? $inquiry->reserved_until;
        if (!$expiry) return;
        if (now()->lessThanOrEqualTo($expiry)) return;

        $inquiry->update([
            'status'         => 'expired',
            'payment_status' => 'expired',
        ]);
    }

    /* ══════════════════════════════════════════════════════════════════
       GENERAL CONTACT + MEAL PLAN
       ══════════════════════════════════════════════════════════════════ */

    public function store(Request $request)
    {
        $data = $request->validate([
            'full_name'      => ['required', 'string', 'max:150'],
            'email'          => ['nullable', 'email', 'max:255'],
            'phone'          => ['nullable', 'string', 'max:30'],
            'subject'        => ['nullable', 'string', 'max:200'],
            'message'        => ['required', 'string', 'max:5000'],
            'type'           => ['nullable', 'in:contact,catering,career,other'],
            'outlet_id'      => ['nullable', 'exists:outlets,id'],
            'preferred_date' => ['nullable', 'date'],
            'guests'         => ['nullable', 'integer', 'min:1', 'max:1000'],
            '_hp'            => ['nullable', 'string', 'max:255'],
        ]);

        if ($this->isSpam($request)) {
            return response()->json(['message' => 'Thank you. We will be in touch shortly.'], 201);
        }

        $inquiry = Inquiry::create([
            'reference'       => Inquiry::generateReference('INQ'),
            'type'            => $data['type'] ?? 'contact',
            'full_name'       => trim($data['full_name']),
            'email'           => isset($data['email']) ? strtolower(trim($data['email'])) : null,
            'phone'           => $data['phone'] ?? null,
            'subject'         => $data['subject'] ?? null,
            'message'         => trim($data['message']),
            'outlet_id'       => $data['outlet_id'] ?? null,
            'preferred_date'  => $data['preferred_date'] ?? null,
            'guests'          => $data['guests'] ?? null,
            'status'          => 'new',
            'source'          => 'website',
            'ip'              => $request->ip(),
            'user_agent'      => substr((string) $request->userAgent(), 0, 255),
        ]);

        $this->notifyAdmins($inquiry, $this->inquiryTitleFor($inquiry),
            "{$inquiry->full_name} — " . mb_substr((string) $inquiry->message, 0, 140));
        $this->emailAdmins($inquiry);

        return response()->json([
            'message'   => 'Thank you! We will get back to you within 24 hours.',
            'reference' => $inquiry->reference,
        ], 201);
    }

    public function mealPlan(Request $request)
    {
        $data = $request->validate([
            'full_name'  => ['required', 'string', 'max:150'],
            'email'      => ['nullable', 'email', 'max:255'],
            'phone'      => ['required', 'string', 'max:30'],
            'plan'       => ['required', 'string', 'max:60'],
            'campus'     => ['required', 'string', 'max:60'],
            'start_date' => ['nullable', 'date'],
            'message'    => ['nullable', 'string', 'max:2000'],
            '_hp'        => ['nullable', 'string', 'max:255'],
        ]);

        if ($this->isSpam($request)) {
            return response()->json(['message' => 'Thank you. We will be in touch shortly.'], 201);
        }

        $inquiry = Inquiry::create([
            'reference'      => Inquiry::generateReference('MPL'),
            'type'           => 'meal_plan',
            'full_name'      => trim($data['full_name']),
            'email'          => isset($data['email']) ? strtolower(trim($data['email'])) : null,
            'phone'          => trim($data['phone']),
            'subject'        => "Meal plan: {$data['plan']} · {$data['campus']}",
            'message'        => $data['message'] ?? null,
            'preferred_date' => $data['start_date'] ?? null,
            'status'         => 'new',
            'source'         => 'website',
            'ip'             => $request->ip(),
            'user_agent'     => substr((string) $request->userAgent(), 0, 255),
        ]);

        $this->notifyAdmins($inquiry, 'New meal plan enquiry',
            "{$inquiry->full_name} — {$data['plan']} · {$data['campus']}");
        $this->emailAdmins($inquiry);

        return response()->json([
            'message'   => 'Enquiry received! We will contact you shortly.',
            'reference' => $inquiry->reference,
        ], 201);
    }

    /* ══════════════════════════════════════════════════════════════════
       ROOM AVAILABILITY
       ══════════════════════════════════════════════════════════════════ */
    private function roomHasSpace(Room $room): bool
    {
        $active = $room->occupancies()->where('is_active', true)->count();

        $pending = Inquiry::query()
            ->where('room_id', $room->id)
            ->where('type', 'hostel')
            ->where('payment_status', 'pending')
            ->whereIn('status', ['pending', 'awaiting_confirmation'])
            ->where(function ($q) {
                $q->where(fn ($x) => $x->whereNotNull('reserved_until')->where('reserved_until', '>', now()))
                  ->orWhere(fn ($x) => $x->whereNull('reserved_until')->whereNotNull('expires_at')->where('expires_at', '>', now()));
            })
            ->count();

        return ($active + $pending) < (int) $room->capacity;
    }

    private function monthsForSemesterStart(?string $start): int
    {
        if (!$start) return 4;
        try { $m = (int) Carbon::parse($start)->format('n'); }
        catch (Throwable) { return 4; }
        return in_array($m, [5, 6], true) ? 3 : 4;
    }

    private function computeCoverage(Inquiry $inquiry): ?array
    {
        $amount = (float) ($inquiry->payment_amount ?? 0);
        $rate   = $inquiry->room?->amount_per_bed_per_month
            ? (float) $inquiry->room->amount_per_bed_per_month : 0.0;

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

    /* ══════════════════════════════════════════════════════════════════
       SERIALIZER
       ══════════════════════════════════════════════════════════════════ */
    private function serializeBooking(Inquiry $inquiry): array
    {
        $expiry = $inquiry->expires_at ?? $inquiry->reserved_until;

        $isExpired = $inquiry->status === 'expired'
            || $inquiry->payment_status === 'expired'
            || ($inquiry->payment_status === 'pending' && $expiry && now()->greaterThan($expiry));

        $isActive = !$isExpired
            && !in_array($inquiry->status, ['cancelled', 'closed'], true);

        /* Latest occupancy — active OR historical (for checkout state). */
        $occupancy = HostelOccupancy::query()
            ->where('inquiry_id', $inquiry->id)
            ->orderByDesc('id')
            ->first();

        $wasCheckedOut = (bool) (
            $occupancy
            && !$occupancy->is_active
            && $occupancy->check_out !== null
        );

        $coverage = $this->computeCoverage($inquiry);
        $roomRate = $inquiry->room?->amount_per_bed_per_month
            ? (float) $inquiry->room->amount_per_bed_per_month
            : ($coverage['rate'] ?? null);

        $state = $inquiry->payment_payload ?? [];
        $topUps = collect($state['top_up_requests'] ?? [])
            ->map(fn ($t) => [
                'id'               => $t['id'] ?? null,
                'amount'           => (float) ($t['amount'] ?? 0),
                'note'             => $t['note'] ?? null,
                'status'           => $t['status'] ?? 'pending',
                'created_at'       => $t['created_at'] ?? null,
                'receipt_uploaded' => (bool) ($t['receipt_path'] ?? null),
            ])
            ->values()
            ->all();

        return [
            'id'             => $inquiry->id,
            'access_token'   => $inquiry->access_token,
            'booking_code'   => $inquiry->booking_code,
            'receipt_number' => $inquiry->receipt_number,
            'reference'      => $inquiry->reference,

            'status'         => $inquiry->status,
            'payment_status' => $inquiry->payment_status,
            'payment_method' => $inquiry->payment_method,

            'is_active'  => $isActive,
            'is_expired' => $isExpired,

            /* Checkout signals */
            'checked_out'   => $wasCheckedOut,
            'checkout_date' => $wasCheckedOut ? $occupancy->check_out?->toDateString() : null,

            /* Reflects the CURRENT admin setting so the UI can decide */
            'online_payments_enabled' => Settings::onlinePaymentsEnabled(),

            'full_name' => $inquiry->full_name,
            'email'     => $inquiry->email,
            'phone'     => $inquiry->phone,

            'hostel' => $inquiry->hostel ? [
                'id'   => (int) $inquiry->hostel->id,
                'name' => (string) $inquiry->hostel->name,
                'slug' => (string) $inquiry->hostel->slug,
            ] : null,

            'room_id' => $inquiry->room_id ? (int) $inquiry->room_id : null,
            'room'    => $inquiry->room ? [
                'id'          => (int) $inquiry->room->id,
                'room_number' => (string) $inquiry->room->room_number,
                'room_type'   => (string) $inquiry->room->room_type,
            ] : null,

            'allocated' => $occupancy ? [
                'occupancy_id' => (int) $occupancy->id,
                'check_in'     => $occupancy->check_in?->toDateString(),
                'check_out'    => $occupancy->check_out?->toDateString(),
                'is_active'    => (bool) $occupancy->is_active,
            ] : null,

            'check_in'       => $inquiry->check_in?->toDateString(),
            'semester_name'  => $inquiry->semester_name,
            'semester_start' => $inquiry->semester_start?->toDateString(),
            'semester_end'   => $inquiry->semester_end?->toDateString(),

            'reserved_until' => $inquiry->reserved_until?->toIso8601String(),
            'expires_at'     => $inquiry->expires_at?->toIso8601String(),
            'hours_left'     => $inquiry->hoursUntilExpiry(),

            'payment_amount'   => $inquiry->payment_amount !== null ? (float) $inquiry->payment_amount : null,
            'payment_months'   => $inquiry->payment_months ? (int) $inquiry->payment_months : null,
            'payment_rate'     => $roomRate,
            'payment_coverage' => $coverage,
            'payment_currency' => $inquiry->payment_currency,
            'payment_reference'=> $inquiry->payment_reference,

            'payment_confirmed_at' => $inquiry->payment_confirmed_at?->toIso8601String(),

            'payment_proof_uploaded' => (bool) $inquiry->payment_proof_path,
            'payment_proof_note'     => $inquiry->payment_proof_note,

            'top_up_requests' => $topUps,

            'created_at' => $inquiry->created_at?->toIso8601String(),
        ];
    }

    /* ══════════════════════════════════════════════════════════════════
       NOTIFICATIONS
       ══════════════════════════════════════════════════════════════════ */
    private function notifyAdmins(Inquiry $inquiry, ?string $title = null, ?string $body = null): void
    {
        try {
            $admins = User::query()
                ->whereIn('role', ['admin', 'coo', 'manager'])
                ->where('is_active', true)
                ->get(['id']);

            if ($admins->isEmpty()) {
                Log::warning('notifyAdmins: no active admins');
                return;
            }

            $finalTitle = $title ?? "New inquiry from {$inquiry->full_name}";
            $finalBody  = $body ?? ($inquiry->message
                ? mb_substr($inquiry->message, 0, 140)
                : "Reference {$inquiry->reference}");

            foreach ($admins as $admin) {
                try {
                    AppNotification::create([
                        'user_id'    => $admin->id,
                        'type'       => 'inquiry',
                        'title'      => $finalTitle,
                        'body'       => $finalBody,
                        'action_url' => '/inquiries',
                        'data'       => [
                            'inquiry_id' => $inquiry->id,
                            'reference'  => $inquiry->reference,
                            'type'       => $inquiry->type,
                        ],
                    ]);
                } catch (Throwable $e) {
                    Log::error('notifyAdmins: per-admin insert failed', [
                        'admin_id' => $admin->id,
                        'error'    => $e->getMessage(),
                    ]);
                }
            }
        } catch (Throwable $e) {
            Log::error('notifyAdmins: outer failure', [
                'inquiry_id' => $inquiry->id,
                'error'      => $e->getMessage(),
            ]);
        }
    }

    private function emailAdmins(Inquiry $inquiry): void
    {
        try {
            $admins = User::query()
                ->whereIn('role', ['admin', 'coo', 'manager'])
                ->where('is_active', true)
                ->whereNotNull('email')
                ->pluck('email')
                ->filter()
                ->unique()
                ->values();

            if ($admins->isEmpty()) {
                Log::warning('emailAdmins: no admin emails');
                return;
            }

            $contact = $this->siteContact();

            foreach ($admins as $adminEmail) {
                try {
                    Mail::to($adminEmail)->send(new NewInquiryReceivedMail($inquiry, $contact));
                } catch (Throwable $e) {
                    Log::warning('emailAdmins: send failed', [
                        'inquiry_id' => $inquiry->id,
                        'email'      => $adminEmail,
                        'error'      => $e->getMessage(),
                    ]);
                }
            }
        } catch (Throwable $e) {
            Log::error('emailAdmins: outer failure', [
                'inquiry_id' => $inquiry->id,
                'error'      => $e->getMessage(),
            ]);
        }
    }

    private function sendBookingEmail(Inquiry $inquiry): bool
    {
        if (!$inquiry->email) return false;

        try {
            Mail::to($inquiry->email)->send(
                new BookingConfirmationMail($inquiry->load(['hostel', 'room']))
            );
            return true;
        } catch (Throwable $e) {
            Log::error('Booking email failed.', [
                'inquiry_id' => $inquiry->id,
                'email'      => $inquiry->email,
                'error'      => $e->getMessage(),
            ]);
            return false;
        }
    }

    /* ══════════════════════════════════════════════════════════════════
       SPAM + MISC
       ══════════════════════════════════════════════════════════════════ */
    private function isSpam(Request $request): bool
    {
        if ($request->filled('_hp')) return true;

        return Inquiry::query()
            ->where('ip', $request->ip())
            ->where('created_at', '>', now()->subHour())
            ->count() >= 10;
    }

    private function inquiryTitleFor(Inquiry $inquiry): string
    {
        return match ($inquiry->type) {
            'catering' => 'New event / catering enquiry',
            'career'   => 'New career application',
            'meal_plan'=> 'New meal plan enquiry',
            'hostel'   => 'New hostel enquiry',
            'other'    => 'New website message',
            default    => 'New website message',
        };
    }

    private function siteContact(): array
    {
        try {
            $settings = SiteSetting::query()
                ->whereIn('key', ['company_name', 'contact_email', 'contact_phone', 'whatsapp_number'])
                ->pluck('value', 'key')
                ->all();
        } catch (Throwable) {
            $settings = [];
        }

        return [
            'name'     => $settings['company_name'] ?? config('app.name', 'Little Dove'),
            'email'    => $settings['contact_email'] ?? config('mail.from.address', 'hello@example.com'),
            'phone'    => $settings['contact_phone'] ?? '',
            'whatsapp' => $settings['whatsapp_number'] ?? '',
        ];
    }

    private function settingIsEnabled($value): bool
    {
        if (is_bool($value)) return $value;
        return in_array(
            strtolower(trim((string) $value)),
            ['1', 'true', 'yes', 'on', 'enabled'],
            true
        );
    }
}