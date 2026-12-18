<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Mail\BookingConfirmedMail;
use App\Mail\BookingRejectedMail;
use App\Models\HostelOccupancy;
use App\Models\HostelPayment;
use App\Models\Inquiry;
use App\Models\Room;
use App\Support\Settings;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Storage;

class HostelBookingAdminController extends Controller
{
    /* ══════════════════════════════════════════════════════════════════
       PENDING
       ══════════════════════════════════════════════════════════════════ */

    public function pending(Request $request)
    {
        $this->ensureAdmin($request);

        $bookings = Inquiry::with([
                'hostel:id,name,slug',
                'room:id,room_number,room_type',
            ])
            ->where('type', 'hostel')
            ->where('payment_method', 'manual')
            ->where(function ($query) {
                $query->whereIn('status', ['pending', 'awaiting_confirmation'])
                    ->orWhere(function ($q) {
                        $q->where('payment_status', 'paid')
                          ->whereRaw("JSON_LENGTH(JSON_EXTRACT(payment_payload, '$.top_up_requests')) > 0");
                    });
            })
            ->where(function ($query) {
                $query->whereNull('expires_at')
                      ->orWhere('expires_at', '>', now())
                      ->orWhere('payment_status', 'paid');
            })
            ->orderByRaw("CASE WHEN status = 'awaiting_confirmation' THEN 0 ELSE 1 END")
            ->orderByDesc('created_at')
            ->get();

        return response()->json(
            $bookings->map(fn (Inquiry $b) => $this->formatBooking($b))->values()
        );
    }

    /* ══════════════════════════════════════════════════════════════════
       RECEIPT (unchanged)
       ══════════════════════════════════════════════════════════════════ */

    public function receipt(Request $request, Inquiry $inquiry)
    {
        $this->ensureAdmin($request);
        abort_unless($inquiry->type === 'hostel', 404);

        $path = $inquiry->payment_proof_path;
        if (!$path) {
            return response()->json(['message' => 'No payment receipt has been uploaded.'], 404);
        }

        $fileDisk  = null;
        $foundPath = $path;

        foreach (['local', 'public'] as $diskName) {
            try {
                $disk = Storage::disk($diskName);
                if ($disk->exists($path)) { $fileDisk = $disk; $foundPath = $path; break; }
                if (str_starts_with($path, 'public/') && $disk->exists(substr($path, 7))) {
                    $fileDisk = $disk; $foundPath = substr($path, 7); break;
                }
            } catch (\Throwable $e) { report($e); }
        }

        if (!$fileDisk) {
            return response()->json(['message' => 'Receipt file not found in storage.'], 404);
        }

        $absolutePath = null;
        $tempPath     = null;

        try {
            $absolutePath = $fileDisk->path($foundPath);
        } catch (\Throwable $e) {
            try {
                $contents = $fileDisk->get($foundPath);
                if ($contents === null) return response()->json(['message' => 'Unable to read receipt.'], 500);
                $tempPath = tempnam(sys_get_temp_dir(), 'receipt_');
                file_put_contents($tempPath, $contents);
                $absolutePath = $tempPath;
            } catch (\Throwable $e2) {
                report($e2);
                return response()->json(['message' => 'Unable to read receipt.'], 500);
            }
        }

        if (!$absolutePath || !file_exists($absolutePath)) {
            return response()->json(['message' => 'Receipt file not found on disk.'], 404);
        }

        $mimeType = $this->detectMime($absolutePath);
        if (!$mimeType) {
            if ($tempPath && file_exists($tempPath)) @unlink($tempPath);
            return response()->json([
                'message' => 'Unsupported receipt file. Please upload a JPG, PNG, WEBP or PDF.',
            ], 415);
        }

        $extension = match ($mimeType) {
            'image/jpeg'      => 'jpg',
            'image/png'       => 'png',
            'image/webp'      => 'webp',
            'image/gif'       => 'gif',
            'application/pdf' => 'pdf',
            default           => 'bin',
        };

        $fileName = 'receipt-' . $inquiry->id . '.' . $extension;

        $response = response()->file($absolutePath, [
            'Content-Type'           => $mimeType,
            'Content-Disposition'    => 'inline; filename="' . $fileName . '"',
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control'          => 'private, no-store, max-age=0',
            'Pragma'                 => 'no-cache',
        ]);

        if ($tempPath) $response->deleteFileAfterSend(true);

        return $response;
    }

    /* ══════════════════════════════════════════════════════════════════
       TOP-UP RECEIPT
       ══════════════════════════════════════════════════════════════════ */

    public function topUpReceipt(Request $request, Inquiry $inquiry, string $requestId)
    {
        $this->ensureAdmin($request);
        abort_unless($inquiry->type === 'hostel', 404);

        $state = $inquiry->payment_payload ?? [];
        $req = collect($state['top_up_requests'] ?? [])->firstWhere('id', $requestId);

        if (!$req || empty($req['receipt_path'])) {
            return response()->json(['message' => 'Top-up receipt not found.'], 404);
        }

        $path = $req['receipt_path'];
        $disk = Storage::disk('local');

        if (!$disk->exists($path)) {
            return response()->json(['message' => 'Top-up receipt file is missing.'], 404);
        }

        $absolute = $disk->path($path);
        $mime = $this->detectMime($absolute) ?? 'application/octet-stream';

        return response()->file($absolute, [
            'Content-Type'           => $mime,
            'Content-Disposition'    => 'inline; filename="topup-' . $requestId . '.' . pathinfo($absolute, PATHINFO_EXTENSION) . '"',
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control'          => 'private, no-store, max-age=0',
        ]);
    }

    /* ══════════════════════════════════════════════════════════════════
       CONFIRM — handles BOTH initial confirmation AND top-ups
       ══════════════════════════════════════════════════════════════════ */

    public function confirm(Request $request, Inquiry $inquiry)
    {
        $this->ensureAdmin($request);

        $result = DB::transaction(function () use ($request, $inquiry) {
            $booking = Inquiry::whereKey($inquiry->id)->lockForUpdate()->firstOrFail();

            if ($booking->type !== 'hostel') {
                return ['error' => 'This is not a hostel booking.', 'status' => 422];
            }
            if ($booking->payment_method !== 'manual') {
                return ['error' => 'This action is for manual-payment bookings only.', 'status' => 422];
            }

            /* ── CASE A: already paid → process pending top-ups ── */
            if ($booking->payment_status === 'paid') {
                $state = $booking->payment_payload ?? [];
                $requests = $state['top_up_requests'] ?? [];
                $pendingIds = collect($requests)
                    ->where('status', 'pending')
                    ->pluck('id')
                    ->all();

                if (empty($pendingIds)) {
                    return ['error' => 'There are no pending top-up requests for this booking.', 'status' => 422];
                }

                $addedTotal = 0.0;
                foreach ($requests as &$r) {
                    if (($r['status'] ?? null) === 'pending') {
                        $r['status']       = 'confirmed';
                        $r['confirmed_at'] = now()->toIso8601String();
                        $addedTotal       += (float) ($r['amount'] ?? 0);
                    }
                }
                unset($r);

                $state['top_up_requests'] = $requests;
                $state['processed_refs']  = array_values(array_unique(array_merge(
                    $state['processed_refs'] ?? [],
                    $pendingIds
                )));

                $oldAmount = (float) ($booking->payment_amount ?? 0);
                $newAmount = round($oldAmount + $addedTotal, 2);

                $rate      = (float) ($booking->room?->amount_per_bed_per_month ?? 0);
                $newMonths = $booking->payment_months;
                if ($rate > 0) {
                    $newMonths = max(1, (int) ceil($newAmount / $rate));
                }

                $booking->update([
                    'payment_amount'  => $newAmount,
                    'payment_months'  => $newMonths,
                    'payment_payload' => $state,
                ]);

                $booking->refresh()->load(['hostel', 'room', 'hostelOccupancy']);

                /* Extend ledger — uses the occupancy's stored start date
                   so top-ups align with the current billing schedule. */
                if ($occupancy = $booking->hostelOccupancy) {
                    $this->recordPaymentsAcrossMonths(
                        $occupancy,
                        $addedTotal,
                        $rate,
                        $occupancy->payment_start_date
                            ? Carbon::parse($occupancy->payment_start_date)->startOfMonth()
                            : (Settings::paymentStartMonth() ?? now()->startOfMonth()),
                        $booking,
                        $request->user()->id,
                    );
                }

                return [
                    'booking'      => $booking,
                    'occupancy'    => $occupancy ?? null,
                    'top_up'       => true,
                    'added_amount' => $addedTotal,
                ];
            }

            /* ── CASE B: initial confirmation ──────────────────── */
            if ($booking->status === 'paid') {
                return ['error' => 'This booking has already been confirmed.', 'status' => 422];
            }
            if (in_array($booking->status, ['cancelled', 'expired'], true)) {
                return ['error' => 'This booking has been cancelled or expired.', 'status' => 422];
            }
            if ($booking->expires_at && now()->greaterThan($booking->expires_at)) {
                $booking->update(['status' => 'expired', 'payment_status' => 'expired']);
                return ['error' => 'This booking has expired.', 'status' => 422];
            }

            $booking->update([
                'status'               => 'paid',
                'payment_status'       => 'paid',
                'admin_confirmed_at'   => now(),
                'admin_confirmed_by'   => $request->user()->id,
                'payment_confirmed_at' => now(),
            ]);

            $occupancy = $this->allocateOccupancy($booking, $request->user()->id);

            return [
                'booking'      => $booking->fresh(['hostel', 'room']),
                'occupancy'    => $occupancy,
                'top_up'       => false,
                'added_amount' => 0.0,
            ];
        });

        if (isset($result['error'])) {
            return response()->json(['error' => $result['error']], $result['status'] ?? 422);
        }

        $booking = $result['booking'];

        if ($booking->email) {
            try {
                Mail::to($booking->email)->send(new BookingConfirmedMail($booking));
            } catch (\Throwable $e) {
                report($e);
            }
        }

        return response()->json([
            'message'      => $result['top_up'] ?? false
                ? 'Top-up confirmed. Balance updated.'
                : 'Payment confirmed and room allocated.',
            'booking'      => $booking,
            'occupancy'    => $result['occupancy'] ?? null,
            'top_up'       => $result['top_up'] ?? false,
            'added_amount' => $result['added_amount'] ?? 0,
        ]);
    }

    /* ══════════════════════════════════════════════════════════════════
       REJECT TOP-UP
       ══════════════════════════════════════════════════════════════════ */

    public function rejectTopUp(Request $request, Inquiry $inquiry, string $requestId)
    {
        $this->ensureAdmin($request);

        $result = DB::transaction(function () use ($inquiry, $requestId) {
            $booking = Inquiry::whereKey($inquiry->id)->lockForUpdate()->firstOrFail();
            if ($booking->type !== 'hostel') {
                return ['error' => 'Not a hostel booking.', 'status' => 422];
            }

            $state = $booking->payment_payload ?? [];
            $requests = $state['top_up_requests'] ?? [];

            $found = false;
            foreach ($requests as &$r) {
                if (($r['id'] ?? null) === $requestId) {
                    if (($r['status'] ?? null) !== 'pending') {
                        return ['error' => 'This top-up has already been processed.', 'status' => 422];
                    }
                    $r['status']       = 'rejected';
                    $r['rejected_at']  = now()->toIso8601String();
                    $found             = true;
                    break;
                }
            }
            unset($r);

            if (!$found) {
                return ['error' => 'Top-up request not found.', 'status' => 404];
            }

            $state['top_up_requests'] = $requests;
            $booking->update(['payment_payload' => $state]);

            return ['booking' => $booking->fresh(['hostel', 'room'])];
        });

        if (isset($result['error'])) {
            return response()->json(['error' => $result['error']], $result['status'] ?? 422);
        }

        return response()->json([
            'message' => 'Top-up request rejected.',
            'booking' => $result['booking'],
        ]);
    }

    /* ══════════════════════════════════════════════════════════════════
       REJECT — initial booking only
       ══════════════════════════════════════════════════════════════════ */

    public function reject(Request $request, Inquiry $inquiry)
    {
        $this->ensureAdmin($request);

        $result = DB::transaction(function () use ($inquiry) {
            $booking = Inquiry::whereKey($inquiry->id)->lockForUpdate()->firstOrFail();

            if ($booking->type !== 'hostel') {
                return ['error' => 'This is not a hostel booking.', 'status' => 422];
            }
            if ($booking->status === 'paid' || $booking->payment_status === 'paid') {
                return ['error' => 'A paid booking cannot be rejected. Delete it instead.', 'status' => 422];
            }
            if (in_array($booking->status, ['cancelled', 'expired'], true)) {
                return ['error' => 'This booking has already been closed.', 'status' => 422];
            }

            $booking->update(['status' => 'cancelled', 'payment_status' => 'failed']);

            $room = $booking->room;
            if ($room) {
                $room->decrement('occupied');
                if ($room->occupied < $room->capacity) {
                    $room->update(['status' => 'available']);
                }
            }

            return ['booking' => $booking->fresh(['hostel', 'room'])];
        });

        if (isset($result['error'])) {
            return response()->json(['error' => $result['error']], $result['status'] ?? 422);
        }

        $booking = $result['booking'];

        if ($booking->email) {
            try {
                Mail::to($booking->email)->send(new BookingRejectedMail($booking));
            } catch (\Throwable $e) {
                report($e);
            }
        }

        return response()->json([
            'message' => 'Booking rejected successfully.',
            'booking' => $booking,
        ]);
    }

    /* ══════════════════════════════════════════════════════════════════
       ── CHANGE: DELETE — permanently wipe the booking + all records
       ══════════════════════════════════════════════════════════════════
       Removes:
         1. The uploaded receipt file (initial + any top-up receipts)
         2. The HostelOccupancy row (if any)
         3. All HostelPayment rows tied to that occupancy
         4. The Inquiry itself
         5. Recomputes the room's occupied count

       This is a hard delete. Once done, the booking code is gone from
       every list, every report, and can never be recovered.
       ══════════════════════════════════════════════════════════════════ */

    public function delete(Request $request, Inquiry $inquiry)
    {
        $this->ensureAdmin($request);
        abort_unless($inquiry->type === 'hostel', 404);

        $deletedCode = $inquiry->booking_code ?: ('#' . $inquiry->id);

        DB::transaction(function () use ($inquiry) {
            $booking = Inquiry::whereKey($inquiry->id)->lockForUpdate()->firstOrFail();

            /* 1. Delete every file referenced by this booking */
            $paths = [];
            if (!empty($booking->payment_proof_path)) {
                $paths[] = $booking->payment_proof_path;
            }
            $state = $booking->payment_payload ?? [];
            foreach (($state['top_up_requests'] ?? []) as $t) {
                if (!empty($t['receipt_path'])) {
                    $paths[] = $t['receipt_path'];
                }
            }
            foreach ($paths as $p) {
                try {
                    $disk = Storage::disk('local');
                    if ($disk->exists($p)) $disk->delete($p);
                } catch (\Throwable $e) {
                    report($e);
                }
            }

            /* 2. Delete occupancy + all its payments */
            $occupancy = HostelOccupancy::where('inquiry_id', $booking->id)->first();
            if ($occupancy) {
                HostelPayment::where('occupancy_id', $occupancy->id)->delete();
                $occupancy->delete();
            }

            /* 3. Recompute room occupancy from the remaining occupancies */
            if ($booking->room_id) {
                $room = Room::find($booking->room_id);
                if ($room) {
                    $actual = $room->occupancies()->where('is_active', true)->count();
                    $room->occupied = $actual;
                    $room->status   = $actual >= $room->capacity ? 'full' : 'available';
                    $room->save();
                }
            }

            /* 4. Delete the booking itself */
            $booking->delete();
        });

        return response()->json([
            'message' => "Booking {$deletedCode} and all related records have been permanently deleted.",
            'deleted' => true,
        ]);
    }

    /* ══════════════════════════════════════════════════════════════════
       AUTO-ALLOCATION — uses the admin-set payment start date
       ══════════════════════════════════════════════════════════════════ */

    private function allocateOccupancy(Inquiry $booking, ?int $adminId = null): ?HostelOccupancy
    {
        if ($booking->hostelOccupancy()->exists()) {
            return $booking->hostelOccupancy()->first();
        }

        $roomId = $booking->room_id;
        if (!$roomId) return null;

        $room = Room::lockForUpdate()->find($roomId);
        if (!$room) return null;

        $active = $room->occupancies()->where('is_active', true)->count();
        if ($active >= $room->capacity) return null;

        /* ── CHANGE: payment start date comes from the admin setting.
              Fallback: the 1st of the current month if the admin hasn't
              set one yet. */
        $startMonth = Settings::paymentStartMonth() ?? now()->startOfMonth();

        $occupancy = HostelOccupancy::create([
            'inquiry_id'               => $booking->id,
            'user_id'                  => null,
            'occupant_name'            => $booking->full_name,
            'occupant_email'           => $booking->email,
            'room_id'                  => $room->id,
            'check_in'                 => $booking->check_in ?? now()->toDateString(),
            'payment_start_date'       => $startMonth,
            'amount_per_bed_per_month' => $room->amount_per_bed_per_month,
            'is_active'                => true,
            'notes'                    => "Booking {$booking->booking_code}",
        ]);

        $rate = (float) $room->amount_per_bed_per_month;

        $this->recordPaymentsAcrossMonths(
            $occupancy,
            (float) ($booking->payment_amount ?? 0),
            $rate,
            $startMonth,
            $booking,
            $adminId,
        );

        $newActive = $room->occupancies()->where('is_active', true)->count();
        $room->occupied = $newActive;
        $room->status   = $newActive >= $room->capacity ? 'full' : 'available';
        $room->save();

        return $occupancy;
    }

    /* ══════════════════════════════════════════════════════════════════
       PAYMENT SPREADING (unchanged logic)
       ══════════════════════════════════════════════════════════════════ */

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
                'source'         => 'booking',
                'reference'      => $inquiry->reference,
                'notes'          => "Booking {$inquiry->booking_code}",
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
                'source'         => 'booking',
                'reference'      => $inquiry->reference,
                'notes'          => "Booking {$inquiry->booking_code}",
                'recorded_by'    => $recordedBy,
            ]);

            $remaining = round($remaining - $allocate, 2);
            $cursor->addMonth();
        }
    }

    /* ══════════════════════════════════════════════════════════════════
       HELPERS
       ══════════════════════════════════════════════════════════════════ */

    private function detectMime(string $absolutePath): ?string
    {
        $handle = @fopen($absolutePath, 'rb');
        if (!$handle) return null;

        $sample = fread($handle, 1024);
        fclose($handle);

        if (!is_string($sample) || $sample === '') return null;

        $sample = ltrim($sample, " \t\n\r\f");

        if (str_starts_with($sample, "\xFF\xD8\xFF"))                                 return 'image/jpeg';
        if (str_starts_with($sample, "\x89PNG\r\n\x1A\n"))                            return 'image/png';
        if (str_starts_with($sample, 'GIF87a') || str_starts_with($sample, 'GIF89a')) return 'image/gif';

        if (strlen($sample) >= 12
            && substr($sample, 0, 4) === 'RIFF'
            && substr($sample, 8, 4) === 'WEBP') {
            return 'image/webp';
        }

        $pdfPos = strpos($sample, '%PDF-');
        if ($pdfPos !== false && $pdfPos < 1024) return 'application/pdf';

        return null;
    }

    private function formatBooking(Inquiry $booking): array
    {
        $state    = $booking->payment_payload ?? [];
        $topUps   = collect($state['top_up_requests'] ?? [])
            ->map(fn ($t) => [
                'id'          => $t['id'] ?? null,
                'amount'      => (float) ($t['amount'] ?? 0),
                'note'        => $t['note'] ?? null,
                'status'      => $t['status'] ?? 'pending',
                'created_at'  => $t['created_at'] ?? null,
                'receipt_uploaded' => (bool) ($t['receipt_path'] ?? null),
            ])
            ->values()
            ->all();

        $pendingTopUps = collect($topUps)->where('status', 'pending')->count();

        return [
            'id'                 => (int) $booking->id,
            'booking_code'       => $booking->booking_code,
            'reference'          => $booking->reference,
            'full_name'          => $booking->full_name,
            'email'              => $booking->email,
            'phone'              => $booking->phone,
            'status'             => $booking->status,
            'payment_status'     => $booking->payment_status,
            'payment_method'     => $booking->payment_method,
            'payment_amount'     => (float) $booking->payment_amount,
            'payment_currency'   => $booking->payment_currency ?? 'MWK',
            'payment_proof'      => (bool) $booking->payment_proof_path,
            'payment_proof_note' => $booking->payment_proof_note,
            'expires_at'         => $booking->expires_at?->toIso8601String(),
            'hours_left'         => $this->hoursLeft($booking),
            'check_in'           => $booking->check_in?->toDateString(),
            'created_at'         => $booking->created_at?->toIso8601String(),
            'hostel'             => $booking->hostel ? [
                'id'   => (int) $booking->hostel->id,
                'name' => $booking->hostel->name,
                'slug' => $booking->hostel->slug,
            ] : null,
            'room'               => $booking->room ? [
                'id'          => (int) $booking->room->id,
                'room_number' => $booking->room->room_number,
                'room_type'   => $booking->room->room_type,
            ] : null,

            'top_ups'              => $topUps,
            'pending_top_up_count' => $pendingTopUps,
        ];
    }

    private function hoursLeft(Inquiry $booking): ?int
    {
        if (!$booking->expires_at) return null;
        return max(0, (int) now()->diffInHours($booking->expires_at, false));
    }

    private function ensureAdmin(Request $request): void
    {
        $role = $request->user()?->role;
        if (!in_array($role, ['admin', 'coo', 'manager'], true)) {
            abort(403, 'Only admins, COOs, and managers can manage hostel bookings.');
        }
    }
}