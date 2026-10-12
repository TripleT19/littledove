<?php

namespace App\Models;

use Carbon\Carbon;
use Illuminate\Database\Eloquent\Model;

class HostelOccupancy extends Model
{
    protected $fillable = [
        'user_id', 'room_id', 'check_in', 'check_out',
        'amount_per_bed_per_month', 'is_active', 'notes',
    ];

    protected $casts = [
        'check_in'                 => 'date',
        'check_out'                => 'date',
        'amount_per_bed_per_month' => 'decimal:2',
        'is_active'                => 'boolean',
    ];

    public function user()     { return $this->belongsTo(User::class); }
    public function room()     { return $this->belongsTo(Room::class); }
    public function payments() { return $this->hasMany(HostelPayment::class, 'occupancy_id'); }

    /** Total amount paid across all months */
    public function getTotalPaidAttribute(): float
    {
        return (float) $this->payments()->sum('amount');
    }

    /**
     * Full month-by-month ledger from check-in to (now OR last prepaid month).
     * Each entry: { month, charge, paid, balance, is_future }
     *
     * `is_future` is true when the month is AFTER the current calendar month,
     * i.e. a prepaid / advance month.
     */
    public function getMonthlyBreakdownAttribute(): array
    {
        $start = $this->check_in->copy()->startOfMonth();
        $end   = $this->check_out
            ? $this->check_out->copy()->startOfMonth()
            : now()->startOfMonth();

        $rate = (float) $this->amount_per_bed_per_month;

        $payments = $this->payments()->get()->groupBy(fn ($p) =>
            $p->period_month->format('Y-m-d')
        );

        /* Extend the window to include any future prepaid months */
        foreach ($payments->keys() as $key) {
            $paidMonth = Carbon::parse($key)->startOfMonth();
            if ($paidMonth->gt($end)) {
                $end = $paidMonth;
            }
        }

        $now = now()->startOfMonth();

        $out    = [];
        $cursor = $start->copy();
        while ($cursor->lte($end)) {
            $key  = $cursor->format('Y-m-d');
            $paid = $payments->has($key) ? (float) $payments[$key]->sum('amount') : 0;

            $out[] = [
                'month'     => $key,
                'charge'    => $rate,
                'paid'      => $paid,
                'balance'   => max(0, $rate - $paid),
                'is_future' => $cursor->gt($now),
            ];
            $cursor->addMonth();
        }

        return $out;
    }
}