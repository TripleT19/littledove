<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Mail\BookingConfirmationMail;
use App\Models\Hostel;
use App\Models\HostelBooking;
use App\Models\Room;
use App\Support\Settings;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;

class HostelController extends Controller
{
    /* ══════════════════════════════════════════════════════════════
       PUBLIC LISTINGS
       ══════════════════════════════════════════════════════════════ */

    public function index()
    {
        return Hostel::with(['rooms', 'outlet'])->orderBy('name')->get();
    }

    public function rooms()
    {
        return Room::with('hostel')
            ->whereIn('status', ['available', 'full'])
            ->orderBy('room_number')
            ->get();
    }

    /* ══════════════════════════════════════════════════════════════
       ADMIN — list bookings
       ══════════════════════════════════════════════════════════════ */

    public function bookings(Request $request)
    {
        $query = HostelBooking::with(['user', 'room.hostel', 'hostel'])
            ->orderByDesc('created_at');

        if ($request->user()->role === 'customer') {
            $query->where('user_id', $request->user()->id);
        }

        return $query->get();
    }

    /* ══════════════════════════════════════════════════════════════
       PUBLIC — create a booking
       Handles both online and manual payment flows.
       ══════════════════════════════════════════════════════════════ */

    public function store(Request $request)
    {
        $data = $request->validate([
            'full_name'      => 'required|string|max:120',
            'email'          => 'required|email|max:120',
            'phone'          => 'required|string|max:30',
            'room_id'        => 'required|exists:rooms,id',
            'check_in'       => 'required|date',
            'semester'       => 'nullable|string|max:100',
            'payment_amount' => 'nullable|numeric|min:0',
            'message'        => 'nullable|string|max:1000',
            '_hp'            => 'nullable|string',
        ]);

        // Honeypot
        if (!empty($data['_hp'])) {
            return response()->json(['error' => 'Invalid request.'], 422);
        }

        return DB::transaction(function () use ($data, $request) {
            $room = Room::with('hostel')->lockForUpdate()->findOrFail($data['room_id']);

            if ($room->occupied >= $room->capacity) {
                return response()->json(['error' => 'This room is now full.'], 422);
            }

            $onlineEnabled = Settings::onlinePaymentsEnabled();
            $expiryDays    = Settings::bookingExpiryDays();

            /* ── Amount bounds ──────────────────────────────── */
            $rate      = (float) ($room->amount_per_bed_per_month ?? 0);
            $minAbs    = (float) Settings::get('min_payment_absolute', '0');
            $minMonths = (float) Settings::get('min_payment_months', '2');
            $maxMonths = (float) Settings::get('max_payment_months', '4');

            $minAmount = $minAbs > 0 ? $minAbs : round($rate * $minMonths);
            $maxAmount = round($rate * $maxMonths);

            $amount = (float) ($data['payment_amount'] ?? $minAmount);

            if ($amount < $minAmount) {
                return response()->json([
                    'error' => 'Minimum payment is ' . number_format($minAmount) . ' MWK.',
                ], 422);
            }
            if ($amount > $maxAmount) {
                return response()->json([
                    'error' => 'Maximum payment is ' . number_format($maxAmount) . ' MWK.',
                ], 422);
            }

            /* ── Expiry window ─────────────────────────────── */
            $expiresAt = $onlineEnabled
                ? now()->addHours(24)
                : now()->addDays($expiryDays);

            /* ── Create the booking ────────────────────────── */
            $booking = HostelBooking::create([
                'booking_no'       => 'HB-' . strtoupper(Str::random(10)),
                'booking_code'     => strtoupper(Str::random(6)),
                'access_token'     => Str::random(48),
                'reference'        => 'REF-' . strtoupper(Str::random(10)),

                'user_id'          => $request->user()?->id,
                'full_name'        => $data['full_name'],
                'email'            => $data['email'],
                'phone'            => $data['phone'],
                'message'          => $data['message'] ?? null,

                'hostel_id'        => $room->hostel_id,
                'room_id'          => $room->id,
                'check_in'         => $data['check_in'],
                'semester'         => $data['semester'] ?? null,

                'amount'           => $amount,
                'payment_amount'   => $amount,
                'payment_currency' => 'MWK',
                'payment_method'   => $onlineEnabled ? 'online' : 'manual',
                'payment_status'   => 'pending',

                'status'           => 'pending',
                'reserved_until'   => $expiresAt,
                'expires_at'       => $expiresAt,
            ]);

            /* ── Hold the room ─────────────────────────────── */
            $room->occupied += 1;
            if ($room->occupied >= $room->capacity) {
                $room->status = 'full';
            }
            $room->save();

            /* ── Welcome email ─────────────────────────────── */
            try {
                Mail::to($booking->email)->send(new BookingConfirmationMail($booking));
            } catch (\Throwable $e) {
                report($e); // don't fail the booking on email failure
            }

            /* ── Response (matches frontend `BookingResponse`) ─ */
            return response()->json([
                'id'                 => $booking->id,
                'access_token'       => $booking->access_token,
                'booking_code'       => $booking->booking_code,
                'reference'          => $booking->reference,
                'message'            => $onlineEnabled
                    ? 'Booking created — complete payment to confirm.'
                    : 'Booking created — upload your receipt to confirm.',
                'reserved_until'     => $booking->reserved_until?->toIso8601String(),
                'hours_left'         => $booking->hours_left,
                'semester'           => [
                    'name'  => $booking->semester_name ?? ($booking->semester ?? ''),
                    'start' => $booking->semester_start?->toDateString() ?? '',
                    'end'   => $booking->semester_end?->toDateString() ?? '',
                ],
                'payment_amount'     => (float) $booking->payment_amount,
                'payment_currency'   => $booking->payment_currency,
                'email_sent'         => true,
                'checkout_available' => $onlineEnabled,
                'payment_method'     => $booking->payment_method,
                'expiry_days'        => $expiryDays,
                'whatsapp_number'    => Settings::get('payment_proof_whatsapp'),
            ], 201);
        });
    }

    /* ══════════════════════════════════════════════════════════════
       PUBLIC — upload payment proof (manual flow only)
       ══════════════════════════════════════════════════════════════ */

    public function uploadPaymentProof(Request $request, string $token)
    {
        $booking = HostelBooking::where('access_token', $token)->firstOrFail();

        if (!in_array($booking->status, ['pending', 'awaiting_confirmation'], true)) {
            return response()->json(['error' => 'This booking cannot accept a receipt.'], 422);
        }

        if ($booking->payment_method !== 'manual') {
            return response()->json(['error' => 'This booking uses online payment.'], 422);
        }

        if ($booking->is_expired) {
            return response()->json(['error' => 'This booking has expired.'], 422);
        }

        $request->validate([
            'file' => 'required|file|mimes:jpg,jpeg,png,pdf,webp|max:5120',
            'note' => 'nullable|string|max:1000',
        ]);

        $file = $request->file('file');
        $ext  = $file->getClientOriginalExtension();
        $name = 'booking_' . $booking->id . '_' . now()->timestamp . '.' . $ext;
        $path = $file->storeAs('payment-proofs', $name, 'local');

        $booking->update([
            'payment_proof_path' => $path,
            'payment_proof_note' => $request->input('note'),
            'status'             => 'awaiting_confirmation',
        ]);

        /* Notify admin (optional — controlled by settings) */
        try {
            $adminEmail = Settings::get('admin_notification_email');
            if ($adminEmail) {
                Mail::to($adminEmail)->send(new \App\Mail\ReceiptUploadedMail($booking));
            }
        } catch (\Throwable $e) {
            report($e);
        }

        return response()->json([
            'message' => 'Receipt uploaded — awaiting admin confirmation.',
            'status'  => $booking->status,
        ]);
    }

    /* ══════════════════════════════════════════════════════════════
       PUBLIC — lookup by token
       ══════════════════════════════════════════════════════════════ */

    public function showByToken(string $token)
    {
        $booking = HostelBooking::with(['hostel', 'room'])
            ->where('access_token', $token)
            ->firstOrFail();

        return response()->json([
            'id'               => $booking->id,
            'access_token'     => $booking->access_token,
            'booking_code'     => $booking->booking_code,
            'reference'        => $booking->reference,
            'status'           => $booking->status,
            'payment_status'   => $booking->payment_status,
            'payment_method'   => $booking->payment_method,
            'is_active'        => $booking->isActive(),
            'is_expired'       => $booking->is_expired,
            'hours_left'       => $booking->hours_left,
            'expires_at'       => $booking->expires_at?->toIso8601String(),
            'payment_amount'   => (float) $booking->payment_amount,
            'payment_currency' => $booking->payment_currency,
            'payment_reference'=> $booking->payment_reference,
            'payment_confirmed_at' => $booking->payment_confirmed_at?->toIso8601String(),
            'full_name'        => $booking->full_name,
            'email'            => $booking->email,
            'phone'            => $booking->phone,
            'check_in'         => $booking->check_in?->toDateString(),
            'semester_name'    => $booking->semester_name,
            'semester_start'   => $booking->semester_start?->toDateString(),
            'semester_end'     => $booking->semester_end?->toDateString(),
            'hostel'           => $booking->hostel ? [
                'id'   => $booking->hostel->id,
                'name' => $booking->hostel->name,
                'slug' => $booking->hostel->slug,
            ] : null,
            'room'             => $booking->room ? [
                'id'          => $booking->room->id,
                'room_number' => $booking->room->room_number,
                'room_type'   => $booking->room->room_type,
            ] : null,
            'created_at'       => $booking->created_at?->toIso8601String(),
        ]);
    }
}