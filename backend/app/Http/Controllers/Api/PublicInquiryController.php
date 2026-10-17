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
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;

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
            'message'        => ['nullable', 'string', 'max:2000'],
        ]);

        if ($this->isSpam($request)) {
            return response()->json([
                'message' => 'Thank you. We will be in touch shortly.',
            ], 201);
        }

        $hostel = Hostel::where('slug', $data['hostel_slug'])
            ->where('is_active', true)
            ->firstOrFail();

        /* ── Resolve room ─────────────────────────────────── */
        if (!empty($data['room_id'])) {
            $room = $hostel->rooms()->where('id', $data['room_id'])->first();
            if (!$room) {
                return response()->json([
                    'error' => 'That room does not belong to this hostel.',
                ], 422);
            }
        } else {
            $room = $hostel->rooms()
                ->get()
                ->filter(function (Room $r) {
                    $active = $r->occupancies()->where('is_active', true)->count();
                    return $active < $r->capacity;
                })
                ->sortBy('amount_per_bed_per_month')
                ->first();
        }

        if (!$room) {
            return response()->json([
                'error' => 'No rooms available in this hostel right now.',
            ], 422);
        }

        /* ── Validate amount against rate & semester window ─ */
        $monthlyRate = (float) $room->amount_per_bed_per_month;
        if ($monthlyRate <= 0) {
            return response()->json([
                'error' => 'This room has no price set. Please contact support.',
            ], 422);
        }

        $semester       = SiteSetting::currentSemester();
        $semesterMonths = $this->monthsForSemesterStart($semester['start'] ?? null);
        $minMonths      = 2;
        $minAmount      = round($monthlyRate * $minMonths, 2);
        $maxAmount      = round($monthlyRate * $semesterMonths, 2);
        $amount         = round((float) $data['payment_amount'], 2);

        if ($amount < $minAmount) {
            return response()->json([
                'error' => sprintf(
                    'Minimum payment is %s (%d months).',
                    number_format($minAmount, 0),
                    $minMonths,
                ),
            ], 422);
        }

        if ($amount > $maxAmount) {
            return response()->json([
                'error' => sprintf(
                    'Maximum payment is %s (%d months for this semester).',
                    number_format($maxAmount, 0),
                    $semesterMonths,
                ),
            ], 422);
        }

        $months = (int) ceil($amount / $monthlyRate);
        $months = max($minMonths, min($semesterMonths, $months));

        $currency = config('services.paychangu.currency', 'MWK');

        $result = DB::transaction(function () use (
            $data, $hostel, $room, $semester, $amount, $months, $currency, $request
        ) {
            $fresh = Room::lockForUpdate()->find($room->id);
            if (!$fresh) {
                return ['error' => 'Room not found.'];
            }

            $active = $fresh->occupancies()->where('is_active', true)->count();
            if ($active >= $fresh->capacity) {
                return ['error' => 'That room was just taken. Please pick another.'];
            }

            $inquiry = Inquiry::create([
                'reference'      => Inquiry::generateReference('HSB'),
                'booking_code'   => Inquiry::generateBookingCode(),
                'access_token'   => Inquiry::generateAccessToken(),

                'type'           => 'hostel',
                'full_name'      => trim($data['full_name']),
                'email'          => strtolower(trim($data['email'])),
                'phone'          => $data['phone'],
                'message'        => $data['message'] ?? null,

                'hostel_id'      => $hostel->id,
                'room_id'        => $fresh->id,
                'check_in'       => $data['check_in'] ?? null,

                'status'         => 'new',
                'payment_status' => 'pending',
                'reserved_until' => now()->addHours(24),

                'semester_name'  => $semester['name'],
                'semester_start' => $semester['start'],
                'semester_end'   => $semester['end'],

                'payment_amount'   => $amount,
                'payment_months'   => $months,
                'payment_currency' => $currency,

                'source'     => 'website',
                'ip'         => $request->ip(),
                'user_agent' => substr((string) $request->userAgent(), 0, 255),
            ]);

            return ['inquiry' => $inquiry];
        });

        if (isset($result['error'])) {
            return response()->json(['error' => $result['error']], 422);
        }

        /** @var Inquiry $inquiry */
        $inquiry = $result['inquiry'];

        $this->sendBookingEmail($inquiry);

        /* Notify admins about the booking — in-app + email */
        $this->notifyAdmins(
            $inquiry,
            'New hostel booking',
            "{$inquiry->full_name} booked a bed — {$inquiry->booking_code}",
        );
        $this->emailAdmins($inquiry);

        return response()->json([
            'id'                 => $inquiry->id,
            'access_token'       => $inquiry->access_token,
            'booking_code'       => $inquiry->booking_code,
            'reference'          => $inquiry->reference,
            'message'            => 'Booking reserved! Check your email for your code and status link.',
            'reserved_until'     => $inquiry->reserved_until->toIso8601String(),
            'hours_left'         => $inquiry->hoursUntilExpiry(),
            'semester'           => $semester,
            'semester_months'    => $semesterMonths,
            'payment_amount'     => (float) $inquiry->payment_amount,
            'payment_months'     => (int) $inquiry->payment_months,
            'payment_currency'   => $inquiry->payment_currency,
            'payment_rate'       => $monthlyRate,
            'email_sent'         => true,
            'checkout_available' => (bool) config('services.paychangu.secret_key'),
        ], 201);
    }

    /* ══════════════════════════════════════════════════════════════════
       LOOKUP — POST /api/public/hostel-bookings/lookup
       ══════════════════════════════════════════════════════════════════ */
    public function lookupBooking(Request $request)
    {
        $data = $request->validate([
            'email' => ['required', 'email'],
            'code'  => ['required', 'string', 'min:4', 'max:12'],
        ]);

        $inquiry = Inquiry::with(['hostel', 'room'])
            ->where('email', strtolower(trim($data['email'])))
            ->where('booking_code', strtoupper(trim($data['code'])))
            ->where('type', 'hostel')
            ->first();

        if (!$inquiry) {
            return response()->json([
                'error' => 'No booking found for that email + code combination.',
            ], 404);
        }

        if ($inquiry->payment_status === 'pending' && $inquiry->isExpired()) {
            $inquiry->update(['payment_status' => 'expired']);
            $inquiry->refresh();
        }

        return response()->json($this->serializeBooking($inquiry));
    }

    /* ══════════════════════════════════════════════════════════════════
       LOOKUP by access token — GET /api/public/hostel-bookings/t/{token}
       ══════════════════════════════════════════════════════════════════ */
    public function showBookingByToken(string $token)
    {
        $inquiry = Inquiry::with(['hostel', 'room'])
            ->where('access_token', $token)
            ->where('type', 'hostel')
            ->first();

        if (!$inquiry) {
            return response()->json(['error' => 'This link is invalid or has expired.'], 404);
        }

        if ($inquiry->payment_status === 'pending' && $inquiry->isExpired()) {
            $inquiry->update(['payment_status' => 'expired']);
            $inquiry->refresh();
        }

        return response()->json($this->serializeBooking($inquiry));
    }

    /* ══════════════════════════════════════════════════════════════════
       RESEND — POST /api/public/hostel-bookings/resend
       ══════════════════════════════════════════════════════════════════ */
    public function resendBookingEmail(Request $request)
    {
        $data = $request->validate(['email' => ['required', 'email']]);

        $generic = [
            'message' => 'If we found a booking for that email, we sent the details again.',
        ];

        $recent = Inquiry::where('email', strtolower($data['email']))
            ->where('type', 'hostel')
            ->where('updated_at', '>', now()->subHour())
            ->count();

        if ($recent >= 3) return response()->json($generic);

        $inquiry = Inquiry::with(['hostel', 'room'])
            ->where('email', strtolower($data['email']))
            ->where('type', 'hostel')
            ->latest()
            ->first();

        if (!$inquiry) return response()->json($generic);

        if ($inquiry->payment_status === 'pending' && $inquiry->isExpired()) {
            $inquiry->update(['payment_status' => 'expired']);
            $inquiry->refresh();
        }

        $this->sendBookingEmail($inquiry);
        $inquiry->touch();

        return response()->json($generic);
    }

    /* ══════════════════════════════════════════════════════════════════
       GENERIC CONTACT FORM — POST /api/public/inquiries
       ─────────────────────────────────────────────────────────────────
       Sends to admins:
         • an AppNotification (bell)
         • an email (NewInquiryReceivedMail)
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
        ]);

        if ($this->isSpam($request)) {
            return response()->json([
                'message' => 'Thank you. We will be in touch shortly.',
            ], 201);
        }

        $inquiry = Inquiry::create([
            'reference'      => Inquiry::generateReference('INQ'),
            'type'           => $data['type'] ?? 'contact',
            'full_name'      => trim($data['full_name']),
            'email'          => $data['email'] ?? null,
            'phone'          => $data['phone'] ?? null,
            'subject'        => $data['subject'] ?? null,
            'message'        => trim($data['message']),
            'outlet_id'      => $data['outlet_id'] ?? null,
            'preferred_date' => $data['preferred_date'] ?? null,
            'guests'         => $data['guests'] ?? null,
            'status'         => 'new',
            'source'         => 'website',
            'ip'             => $request->ip(),
            'user_agent'     => substr((string) $request->userAgent(), 0, 255),
        ]);

        /* ══ Notify admins — in-app + email ══════════════════ */
        $this->notifyAdmins(
            $inquiry,
            $this->inquiryTitleFor($inquiry),
            "{$inquiry->full_name} — " . mb_substr((string) $inquiry->message, 0, 140),
        );
        $this->emailAdmins($inquiry);

        return response()->json([
            'message'   => 'Thank you! We will get back to you within 24 hours.',
            'reference' => $inquiry->reference,
        ], 201);
    }

    /* ══════════════════════════════════════════════════════════════════
       MEAL PLAN INQUIRY — POST /api/public/meal-plan-inquiry
       ══════════════════════════════════════════════════════════════════ */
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
        ]);

        if ($this->isSpam($request)) {
            return response()->json(['message' => 'Thank you. We will be in touch shortly.'], 201);
        }

        $inquiry = Inquiry::create([
            'reference'      => Inquiry::generateReference('MPL'),
            'type'           => 'meal_plan',
            'full_name'      => trim($data['full_name']),
            'email'          => $data['email'] ?? null,
            'phone'          => $data['phone'],
            'subject'        => "Meal plan: {$data['plan']} · {$data['campus']}",
            'message'        => $data['message'] ?? null,
            'preferred_date' => $data['start_date'] ?? null,
            'status'         => 'new',
            'source'         => 'website',
            'ip'             => $request->ip(),
            'user_agent'     => substr((string) $request->userAgent(), 0, 255),
        ]);

        $this->notifyAdmins(
            $inquiry,
            'New meal plan enquiry',
            "{$inquiry->full_name} — {$data['plan']} · {$data['campus']}",
        );
        $this->emailAdmins($inquiry);

        return response()->json([
            'message'   => 'Enquiry received! We will contact you shortly.',
            'reference' => $inquiry->reference,
        ], 201);
    }

    /* ══════════════════════════════════════════════════════════════════
       COVERAGE HELPERS
       ══════════════════════════════════════════════════════════════════ */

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

        $semesterMonths = $this->monthsForSemesterStart(
            $inquiry->semester_start?->toDateString(),
        );
        $semesterAmount = round($rate * $semesterMonths, 2);

        return [
            'rate'             => $rate,
            'amount'           => $amount,
            'full_months'      => $full,
            'partial_amount'   => $hasPart ? $rem : 0.0,
            'partial_balance'  => $hasPart ? round($rate - $rem, 2) : 0.0,
            'months_touched'   => $full + ($hasPart ? 1 : 0),
            'has_partial'      => $hasPart,
            'semester_months'  => $semesterMonths,
            'semester_amount'  => $semesterAmount,
            'semester_balance' => max(0, round($semesterAmount - $amount, 2)),
            'is_semester_paid' => $amount >= ($semesterAmount - 0.009),
        ];
    }

    /* ══════════════════════════════════════════════════════════════════
       SERIALIZER
       ══════════════════════════════════════════════════════════════════ */
    private function serializeBooking(Inquiry $inquiry): array
    {
        $isActive  = $inquiry->payment_status === 'pending' && $inquiry->isHolding();
        $isExpired = $inquiry->payment_status === 'pending' && $inquiry->isExpired();

        $occupancy = HostelOccupancy::where('inquiry_id', $inquiry->id)
            ->where('is_active', true)
            ->first();

        $coverage = $this->computeCoverage($inquiry);

        $roomRate = $inquiry->room?->amount_per_bed_per_month
            ? (float) $inquiry->room->amount_per_bed_per_month
            : ($coverage['rate'] ?? null);

        return [
            'id'             => $inquiry->id,
            'access_token'   => $inquiry->access_token,
            'booking_code'   => $inquiry->booking_code,
            'receipt_number' => $inquiry->receipt_number,
            'reference'      => $inquiry->reference,
            'status'         => $inquiry->payment_status,
            'is_active'      => $isActive,
            'is_expired'     => $isExpired,
            'full_name'      => $inquiry->full_name,
            'email'          => $inquiry->email,

            'hostel' => $inquiry->hostel ? [
                'id'   => (int) $inquiry->hostel->id,
                'name' => (string) $inquiry->hostel->name,
                'slug' => (string) $inquiry->hostel->slug,
            ] : null,

            'room_id' => $inquiry->room_id ? (int) $inquiry->room_id : null,
            'room' => $inquiry->room ? [
                'id'          => (int) $inquiry->room->id,
                'room_number' => (string) $inquiry->room->room_number,
                'room_type'   => (string) $inquiry->room->room_type,
            ] : null,

            'allocated' => $occupancy ? [
                'occupancy_id' => (int) $occupancy->id,
                'check_in'     => $occupancy->check_in?->toDateString(),
            ] : null,

            'check_in'       => $inquiry->check_in?->toDateString(),
            'semester_name'  => $inquiry->semester_name,
            'semester_start' => $inquiry->semester_start?->toDateString(),
            'semester_end'   => $inquiry->semester_end?->toDateString(),
            'reserved_until' => $inquiry->reserved_until?->toIso8601String(),
            'hours_left'     => $inquiry->hoursUntilExpiry(),

            'payment_amount'       => $inquiry->payment_amount ? (float) $inquiry->payment_amount : null,
            'payment_months'       => $inquiry->payment_months ? (int) $inquiry->payment_months : null,
            'payment_rate'         => $roomRate,
            'payment_coverage'     => $coverage,
            'payment_currency'     => $inquiry->payment_currency,
            'payment_reference'    => $inquiry->payment_reference,
            'payment_confirmed_at' => $inquiry->payment_confirmed_at?->toIso8601String(),

            'created_at' => $inquiry->created_at?->toIso8601String(),
        ];
    }

    /* ══════════════════════════════════════════════════════════════════
       NOTIFY ADMINS — in-app notifications
       ══════════════════════════════════════════════════════════════════ */
    private function notifyAdmins(
        Inquiry $inquiry,
        ?string $title = null,
        ?string $body = null,
    ): void {
        try {
            $admins = User::whereIn('role', ['admin', 'coo', 'manager'])
                ->where('is_active', true)
                ->get(['id']);

            if ($admins->isEmpty()) {
                Log::warning('notifyAdmins: no active admins');
                return;
            }

            $finalTitle = $title ?? "New inquiry from {$inquiry->full_name}";
            $finalBody  = $body
                ?? ($inquiry->message
                    ? mb_substr($inquiry->message, 0, 140)
                    : "Reference {$inquiry->reference}");

            $created = 0;
            foreach ($admins as $admin) {
                try {
                    AppNotification::create([
                        'user_id'    => $admin->id,
                        'type'       => 'inquiry',
                        'title'      => $finalTitle,
                        'body'       => $finalBody,
                        'action_url' => "/inquiries",
                        'data'       => [
                            'inquiry_id' => $inquiry->id,
                            'reference'  => $inquiry->reference,
                            'type'       => $inquiry->type,
                        ],
                    ]);
                    $created++;
                } catch (\Throwable $e) {
                    Log::error('notifyAdmins: per-admin insert failed', [
                        'admin_id' => $admin->id,
                        'error'    => $e->getMessage(),
                    ]);
                }
            }

            Log::info('notifyAdmins: done', [
                'created' => $created,
                'total'   => $admins->count(),
                'inquiry' => $inquiry->reference,
            ]);
        } catch (\Throwable $e) {
            Log::error('notifyAdmins: outer failure', [
                'inquiry_id' => $inquiry->id,
                'error'      => $e->getMessage(),
            ]);
        }
    }

    /* ══════════════════════════════════════════════════════════════════
       EMAIL ADMINS — "new message" emails
       ══════════════════════════════════════════════════════════════════ */
    private function emailAdmins(Inquiry $inquiry): void
    {
        try {
            $admins = User::whereIn('role', ['admin', 'coo', 'manager'])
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
            $sent = 0;

            foreach ($admins as $adminEmail) {
                try {
                    Mail::to($adminEmail)->send(
                        new NewInquiryReceivedMail($inquiry, $contact),
                    );
                    $sent++;
                } catch (\Throwable $e) {
                    Log::warning('emailAdmins: send failed', [
                        'inquiry_id' => $inquiry->id,
                        'email'      => $adminEmail,
                        'error'      => $e->getMessage(),
                    ]);
                }
            }

            Log::info('emailAdmins: done', [
                'inquiry' => $inquiry->reference,
                'sent'    => $sent,
                'total'   => $admins->count(),
            ]);
        } catch (\Throwable $e) {
            Log::error('emailAdmins: outer failure', [
                'inquiry_id' => $inquiry->id,
                'error'      => $e->getMessage(),
            ]);
        }
    }

    /* ══════════════════════════════════════════════════════════════════
       HELPERS
       ══════════════════════════════════════════════════════════════════ */
    private function sendBookingEmail(Inquiry $inquiry): void
    {
        if (!$inquiry->email) return;

        try {
            Mail::to($inquiry->email)->send(
                new BookingConfirmationMail($inquiry->load(['hostel', 'room'])),
            );
        } catch (\Throwable $e) {
            Log::error("Booking email failed for inquiry {$inquiry->id}: {$e->getMessage()}");
        }
    }

    private function isSpam(Request $request): bool
    {
        if ($request->filled('_hp')) return true;

        return Inquiry::where('ip', $request->ip())
            ->where('created_at', '>', now()->subHour())
            ->count() >= 10;
    }

    private function inquiryTitleFor(Inquiry $inquiry): string
    {
        return match ($inquiry->type) {
            'catering'  => 'New event / catering enquiry',
            'career'    => 'New career application',
            'meal_plan' => 'New meal plan enquiry',
            'hostel'    => 'New hostel enquiry',
            'other'     => 'New website message',
            default     => 'New website message',
        };
    }

    private function siteContact(): array
    {
        try {
            $s = SiteSetting::query()
                ->whereIn('key', ['company_name', 'contact_email', 'contact_phone', 'whatsapp_number'])
                ->pluck('value', 'key')->all();
        } catch (\Throwable) {
            $s = [];
        }

        return [
            'name'     => $s['company_name'] ?? config('app.name', 'Little Dove'),
            'email'    => $s['contact_email'] ?? config('mail.from.address', 'hello@example.com'),
            'phone'    => $s['contact_phone'] ?? '',
            'whatsapp' => $s['whatsapp_number'] ?? '',
        ];
    }
}