<?php

namespace App\Console\Commands;

use App\Models\HostelBooking;
use App\Support\Settings;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Mail;

class ExpireHostelBookings extends Command
{
    protected $signature   = 'bookings:expire';
    protected $description = 'Send expiry warnings and expire unconfirmed bookings (manual flow).';

    public function handle(): int
    {
        $now = now();

        /* 1. Send 24h-before reminder (once per booking) */
        $soon = HostelBooking::with(['room.hostel', 'hostel'])
            ->whereIn('status', ['pending', 'awaiting_confirmation'])
            ->whereNull('expiry_notified_at')
            ->whereNotNull('expires_at')
            ->where('expires_at', '>', $now)
            ->where('expires_at', '<=', $now->copy()->addDay())
            ->get();

        foreach ($soon as $booking) {
            try {
                Mail::to($booking->email)->send(new \App\Mail\BookingExpiringSoon($booking));
                $booking->update(['expiry_notified_at' => $now]);
                $this->info("Reminder sent: {$booking->booking_code}");
            } catch (\Throwable $e) {
                report($e);
            }
        }

        /* 2. Expire past-due bookings */
        $expired = HostelBooking::with(['room', 'hostel'])
            ->whereIn('status', ['pending', 'awaiting_confirmation'])
            ->whereNotNull('expires_at')
            ->where('expires_at', '<=', $now)
            ->get();

        foreach ($expired as $booking) {
            try {
                // Send BEFORE deleting/changing anything
                Mail::to($booking->email)->send(new \App\Mail\BookingExpired($booking));

                $booking->update([
                    'status'         => 'expired',
                    'payment_status' => 'failed',
                ]);

                $room = $booking->room;
                if ($room) {
                    $room->decrement('occupied');
                    if ($room->occupied < $room->capacity) {
                        $room->update(['status' => 'available']);
                    }
                }

                if (class_exists(\App\Models\HostelOccupancy::class)) {
                    \App\Models\HostelOccupancy::where('booking_id', $booking->id)
                        ->update(['is_active' => false, 'checked_out_at' => now()]);
                }

                $this->info("Expired: {$booking->booking_code}");
            } catch (\Throwable $e) {
                report($e);
                $this->error("Failed to expire {$booking->booking_code}: {$e->getMessage()}");
            }
        }

        return self::SUCCESS;
    }
}