<?php

namespace App\Console\Commands;

use App\Models\Inquiry;
use Illuminate\Console\Command;

class ExpireStaleBookings extends Command
{
    protected $signature = 'bookings:expire-stale';
    protected $description = 'Mark pending hostel bookings as expired once their 24h hold lapses';

    public function handle(): int
    {
        $count = Inquiry::where('type', 'hostel')
            ->where('payment_status', 'pending')
            ->where('reserved_until', '<', now())
            ->update(['payment_status' => 'expired']);

        $this->info("Marked {$count} booking(s) as expired.");
        return self::SUCCESS;
    }
}