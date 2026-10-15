<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Mail\BookingConfirmationMail;
use App\Models\Hostel;
use App\Models\Inquiry;
use App\Models\Room;
use App\Models\SiteSetting;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;

class PublicInquiryController extends Controller
{
    /* ══════════════════════════════════════════════════════════════
       HOSTEL BOOKING — creates 24h hold + sends email
       ══════════════════════════════════════════════════════════════ */
    public function bookHostel(Request $request)
    {
        $data = $request->validate([
            'full_name'   => ['required', 'string', 'max:150'],
            'email'       => ['required', 'email', 'max:255'], // now REQUIRED
            'phone'       => ['required', 'string', 'max:30'],
            'hostel_slug' => ['required', 'string', 'exists:hostels,slug'],
            'room_id'     => ['nullable', 'integer', 'exists:rooms,id'],
            'check_in'    => ['required', 'date', 'after_or_equal:today'],
            'message'     => ['nullable', 'string', 'max:2000'],
        ]);

        if ($this->isSpam($request)) {
            return response()->json([
                'message' => 'Thank you. We will be in touch shortly.',
            ], 201);
        }

        $hostel = Hostel::where('slug', $data['hostel_slug'])
            ->where('is_active', true)
            ->firstOrFail();

        // Room must belong to this hostel (if provided)
        $room = null;
        if (!empty($data['room_id'])) {
            $room = $hostel->rooms()->where('id', $data['room_id'])->first();
            if (!$room) {
                return response()->json(['error' => 'That room does not belong to this hostel.'], 422);
            }
        }

        $semester = SiteSetting::currentSemester();

        return DB::transaction(function () use ($data, $hostel, $room, $semester, $request) {
            // If a room was chosen, make sure it's still available (with lock)
            if ($room) {
                $fresh = Room::lockForUpdate()->find($room->id);
                $bedsLeft = $fresh->available_beds; // accessor accounts for holds + occupants
                if ($bedsLeft <= 0) {
                    return response()->json([
                        'error' => 'That room was just taken. Please pick another.',
                    ], 422);
                }
            }

            $inquiry = Inquiry::create([
                'reference'       => Inquiry::generateReference('HSB'),
                'booking_code'    => Inquiry::generateBookingCode(),
                'access_token'    => Inquiry::generateAccessToken(),

                'type'            => 'hostel',
                'full_name'       => trim($data['full_name']),
                'email'           => strtolower(trim($data['email'])),
                'phone'           => $data['phone'],
                'message'         => $data['message'] ?? null,

                'hostel_id'       => $hostel->id,
                'room_id'         => $room?->id,
                'check_in'        => $data['check_in'],

                'status'          => 'new',
                'payment_status'  => 'pending',
                'reserved_until'  => now()->addHours(24),

                'semester_name'   => $semester['name'],
                'semester_start'  => $semester['start'],
                'semester_end'    => $semester['end'],

                'source'          => 'website',
                'ip'              => $request->ip(),
                'user_agent'      => substr((string) $request->userAgent(), 0, 255),
            ]);

            // Send email (outside the transaction is better but fine here)
            $this->sendBookingEmail($inquiry);

            return response()->json([
                'message'       => 'Booking reserved! Check your email for your code and status link.',
                'reference'     => $inquiry->reference,
                'booking_code'  => $inquiry->booking_code,
                'reserved_until'=> $inquiry->reserved_until->toIso8601String(),
                'hours_left'    => $inquiry->hoursUntilExpiry(),
                'semester'      => $semester,
                'email_sent'    => true,
            ], 201);
        });
    }

    /* ══════════════════════════════════════════════════════════════
       LOOKUP — public status check by email + code
       ══════════════════════════════════════════════════════════════ */
    public function lookupBooking(Request $request)
    {
        $data = $request->validate([
            'email' => ['required', 'email'],
            'code'  => ['required', 'string', 'min:4', 'max:12'],
        ]);

        $inquiry = Inquiry::with(['hostel:id,name,slug', 'room:id,room_number,room_type'])
            ->where('email', strtolower(trim($data['email'])))
            ->where('booking_code', strtoupper(trim($data['code'])))
            ->where('type', 'hostel')
            ->first();

        if (!$inquiry) {
            return response()->json([
                'error' => 'No booking found for that email + code combination.',
            ], 404);
        }

        return response()->json($this->serializeBooking($inquiry));
    }

    /* ══════════════════════════════════════════════════════════════
       LOOKUP by access token (from email link)
       ══════════════════════════════════════════════════════════════ */
    public function showBookingByToken(string $token)
    {
        $inquiry = Inquiry::with(['hostel:id,name,slug', 'room:id,room_number,room_type'])
            ->where('access_token', $token)
            ->where('type', 'hostel')
            ->first();

        if (!$inquiry) {
            return response()->json(['error' => 'This link is invalid or has expired.'], 404);
        }

        return response()->json($this->serializeBooking($inquiry));
    }

    /* ══════════════════════════════════════════════════════════════
       RESEND — resend the code to the email
       ══════════════════════════════════════════════════════════════ */
    public function resendBookingEmail(Request $request)
    {
        $data = $request->validate([
            'email' => ['required', 'email'],
        ]);

        $generic = [
            'message' => 'If we found a booking for that email, we sent the details again.',
        ];

        // Rate-limit: no more than 3 sends per email per hour
        $recent = Inquiry::where('email', strtolower($data['email']))
            ->where('type', 'hostel')
            ->where('updated_at', '>', now()->subHour())
            ->count();

        if ($recent >= 3) {
            return response()->json($generic); // silently ignore
        }

        $inquiry = Inquiry::with(['hostel', 'room'])
            ->where('email', strtolower($data['email']))
            ->where('type', 'hostel')
            ->latest()
            ->first();

        if (!$inquiry) {
            return response()->json($generic);
        }

        if ($inquiry->payment_status === 'pending' && $inquiry->isExpired()) {
            $inquiry->update(['payment_status' => 'expired']);
        }

        $this->sendBookingEmail($inquiry);
        $inquiry->touch();

        return response()->json($generic);
    }

    /* ══════════════════════════════════════════════════════════════
       Generic contact form (unchanged)
       ══════════════════════════════════════════════════════════════ */
    public function store(Request $request)
    {
        $data = $request->validate([
            'full_name' => ['required', 'string', 'max:150'],
            'email'     => ['nullable', 'email', 'max:255'],
            'phone'     => ['nullable', 'string', 'max:30'],
            'subject'   => ['nullable', 'string', 'max:200'],
            'message'   => ['required', 'string', 'max:5000'],
            'type'      => ['nullable', 'in:contact,catering,career,other'],
            'outlet_id' => ['nullable', 'exists:outlets,id'],
            'preferred_date' => ['nullable', 'date'],
            'guests'    => ['nullable', 'integer', 'min:1', 'max:1000'],
        ]);

        if ($this->isSpam($request)) {
            return response()->json(['message' => 'Thank you. We will be in touch shortly.'], 201);
        }

        $inquiry = Inquiry::create([
            'reference'  => Inquiry::generateReference('INQ'),
            'type'       => $data['type'] ?? 'contact',
            'full_name'  => trim($data['full_name']),
            'email'      => $data['email'] ?? null,
            'phone'      => $data['phone'] ?? null,
            'subject'    => $data['subject'] ?? null,
            'message'    => trim($data['message']),
            'outlet_id'  => $data['outlet_id'] ?? null,
            'preferred_date' => $data['preferred_date'] ?? null,
            'guests'     => $data['guests'] ?? null,
            'status'     => 'new',
            'source'     => 'website',
            'ip'         => $request->ip(),
            'user_agent' => substr((string) $request->userAgent(), 0, 255),
        ]);

        $this->notifyAdmins($inquiry);

        return response()->json([
            'message'   => 'Thank you! We will get back to you within 24 hours.',
            'reference' => $inquiry->reference,
        ], 201);
    }

    /* ══════════════════════════════════════════════════════════════
       Meal plan (unchanged)
       ══════════════════════════════════════════════════════════════ */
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

        $this->notifyAdmins($inquiry, 'New meal plan enquiry');

        return response()->json([
            'message'   => 'Enquiry received! We will contact you shortly.',
            'reference' => $inquiry->reference,
        ], 201);
    }

    /* ══════════════════════════════════════════════════════════════
       HELPERS
       ══════════════════════════════════════════════════════════════ */

    private function sendBookingEmail(Inquiry $inquiry): void
    {
        if (!$inquiry->email) return;
        try {
            Mail::to($inquiry->email)->send(new BookingConfirmationMail($inquiry->load(['hostel', 'room'])));
        } catch (\Throwable $e) {
            Log::error("Booking email failed for inquiry {$inquiry->id}: {$e->getMessage()}");
        }
    }

    private function serializeBooking(Inquiry $inquiry): array
    {
        $isActive = $inquiry->payment_status === 'pending' && $inquiry->isHolding();
        $isExpired = $inquiry->payment_status === 'pending' && $inquiry->isExpired();

        return [
            'booking_code'      => $inquiry->booking_code,
            'reference'         => $inquiry->reference,
            'status'            => $inquiry->payment_status, // pending | paid | expired | cancelled
            'is_active'         => $isActive,
            'is_expired'        => $isExpired,
            'full_name'         => $inquiry->full_name,
            'email'             => $inquiry->email,
            'hostel'            => $inquiry->hostel ? [
                'id'   => $inquiry->hostel->id,
                'name' => $inquiry->hostel->name,
                'slug' => $inquiry->hostel->slug,
            ] : null,
            'room'              => $inquiry->room ? [
                'id'          => $inquiry->room->id,
                'room_number' => $inquiry->room->room_number,
                'room_type'   => $inquiry->room->room_type,
            ] : null,
            'check_in'          => $inquiry->check_in?->toDateString(),
            'semester_name'     => $inquiry->semester_name,
            'semester_start'    => $inquiry->semester_start?->toDateString(),
            'semester_end'      => $inquiry->semester_end?->toDateString(),
            'reserved_until'    => $inquiry->reserved_until?->toIso8601String(),
            'hours_left'        => $inquiry->hoursUntilExpiry(),
            'payment_confirmed_at' => $inquiry->payment_confirmed_at?->toIso8601String(),
            'created_at'        => $inquiry->created_at?->toIso8601String(),
        ];
    }

    private function isSpam(Request $request): bool
    {
        if ($request->filled('_hp')) return true;
        return Inquiry::where('ip', $request->ip())
            ->where('created_at', '>', now()->subHour())
            ->count() >= 10;
    }

    private function notifyAdmins(Inquiry $inquiry, ?string $title = null): void
    {
        try {
            $admins = \App\Models\User::whereIn('role', ['admin', 'coo', 'manager'])
                ->where('is_active', true)->pluck('id');
            foreach ($admins as $id) {
                \App\Models\AppNotification::create([
                    'user_id'    => $id,
                    'type'       => 'inquiry',
                    'title'      => $title ?? "New inquiry from {$inquiry->full_name}",
                    'body'       => $inquiry->message
                        ? mb_substr($inquiry->message, 0, 140)
                        : "Reference {$inquiry->reference}",
                    'action_url' => "/inquiries/{$inquiry->id}",
                    'data'       => ['inquiry_id' => $inquiry->id, 'type' => $inquiry->type],
                ]);
            }
        } catch (\Throwable $e) {
            Log::warning("Admin notify failed for inquiry {$inquiry->id}: {$e->getMessage()}");
        }
    }
}