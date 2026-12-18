<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Mail\ReceiptUploadedMail;
use App\Models\Inquiry;
use App\Support\Settings;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class PublicPaymentProofController extends Controller
{
    /**
     * POST /api/public/hostel-bookings/{token}/payment-proof
     *
     * Behaviour is driven by the CURRENT settings:
     *   • online_payments_enabled = 1  →  reject (use Pay Now instead)
     *   • online_payments_enabled = 0  →  accept (initial / replace / top-up)
     */
    public function upload(Request $request, string $token)
    {
        $booking = Inquiry::where('access_token', $token)
            ->where('type', 'hostel')
            ->firstOrFail();

        /* ── CHANGE: settings-based gate instead of stored payment_method ── */
        if (Settings::onlinePaymentsEnabled()) {
            return response()->json([
                'error' => 'Online payments are currently active. Use the "Pay Now" button on the booking page instead of uploading a receipt.',
            ], 422);
        }

        if (in_array($booking->status, ['cancelled', 'expired'], true)) {
            return response()->json([
                'error' => 'This booking has been closed and can no longer accept receipts.',
            ], 422);
        }

        if ($booking->payment_status === 'expired') {
            return response()->json([
                'error' => 'This booking has expired. Please make a new booking.',
            ], 422);
        }

        if (
            $booking->payment_status === 'pending'
            && $booking->expires_at
            && now()->greaterThan($booking->expires_at)
        ) {
            $booking->update(['status' => 'expired', 'payment_status' => 'expired']);
            return response()->json([
                'error' => 'This booking has expired. Please make a new booking.',
            ], 422);
        }

        $isTopUp = $booking->payment_status === 'paid';

        /* ── Validate ─────────────────────────────────────────── */
        $rules = [
            'file' => ['required', 'file', 'mimes:jpg,jpeg,png,pdf,webp', 'max:5120'],
            'note' => ['nullable', 'string', 'max:1000'],
        ];

        if ($isTopUp) {
            $rules['amount'] = ['required', 'numeric', 'min:1000'];
        }

        $data = $request->validate($rules);

        /* ── Store the file ───────────────────────────────────── */
        $file      = $data['file'];
        $extension = strtolower($file->getClientOriginalExtension() ?: 'bin');
        $prefix    = $isTopUp ? 'topup' : 'booking';
        $filename  = "{$prefix}_{$booking->id}_" . Str::random(12) . ".{$extension}";

        $path = $file->storeAs('payment-proofs', $filename, 'local');

        if (!$path) {
            return response()->json([
                'error' => 'The receipt could not be saved. Please try again.',
            ], 500);
        }

        if (!$this->isAcceptableBinary(Storage::disk('local')->path($path))) {
            Storage::disk('local')->delete($path);
            return response()->json([
                'error' => 'The uploaded file is not a valid image or PDF. Please try again.',
            ], 422);
        }

        /* ══════════════════════════════════════════════════════
           BRANCH — top-up vs initial/replacement
           ══════════════════════════════════════════════════════ */

        if ($isTopUp) {
            $requestId = 'tup_' . Str::lower(Str::random(10));
            $amount    = round((float) $data['amount'], 2);

            $state = $booking->payment_payload ?? [];
            $state['top_up_requests'] = $state['top_up_requests'] ?? [];
            $state['top_up_requests'][] = [
                'id'           => $requestId,
                'amount'       => $amount,
                'note'         => $data['note'] ?? null,
                'receipt_path' => $path,
                'created_at'   => now()->toIso8601String(),
                'status'       => 'pending',
            ];

            $booking->update(['payment_payload' => $state]);

            $this->notifyAdmin($booking, "Top-up receipt uploaded — {$booking->booking_code}");

            return response()->json([
                'message'    => 'Top-up receipt uploaded. An admin will verify it shortly.',
                'request_id' => $requestId,
                'amount'     => $amount,
                'status'     => 'pending_confirmation',
            ], 200);
        }

        $oldPath = $booking->payment_proof_path;

        $booking->update([
            'payment_proof_path' => $path,
            'payment_proof_note' => $data['note'] ?? null,
            'status'             => 'awaiting_confirmation',
        ]);

        if ($oldPath && $oldPath !== $path && Storage::disk('local')->exists($oldPath)) {
            Storage::disk('local')->delete($oldPath);
        }

        $this->notifyAdmin($booking, "Receipt uploaded — {$booking->booking_code}");

        return response()->json([
            'message'        => 'Receipt uploaded successfully. Your booking is awaiting admin confirmation.',
            'status'         => $booking->status,
            'payment_status' => $booking->payment_status,
            'booking_code'   => $booking->booking_code,
        ], 200);
    }

    private function notifyAdmin(Inquiry $booking, string $subject): void
    {
        try {
            $adminEmail = Settings::get('admin_notification_email');
            if ($adminEmail) {
                Mail::to($adminEmail)->send(
                    new ReceiptUploadedMail($booking->fresh(['hostel', 'room']))
                );
            }
        } catch (\Throwable $e) {
            report($e);
        }
    }

    private function isAcceptableBinary(string $absolutePath): bool
    {
        $handle = @fopen($absolutePath, 'rb');
        if (!$handle) return false;

        $sample = fread($handle, 1024);
        fclose($handle);

        if (!is_string($sample) || $sample === '') return false;

        if (str_starts_with($sample, "\xFF\xD8\xFF"))                                    return true;
        if (str_starts_with($sample, "\x89PNG\r\n\x1A\n"))                               return true;
        if (str_starts_with($sample, 'GIF87a') || str_starts_with($sample, 'GIF89a'))    return true;
        if (strlen($sample) >= 12
            && substr($sample, 0, 4) === 'RIFF'
            && substr($sample, 8, 4) === 'WEBP') {
            return true;
        }

        $pdfPos = strpos($sample, '%PDF-');
        if ($pdfPos !== false && $pdfPos < 1024) return true;

        return false;
    }
}