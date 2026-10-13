<?php

namespace App\Models;

use Carbon\Carbon;
use Illuminate\Database\Eloquent\Model;

class HostelOccupancy extends Model
{
    protected $fillable = [
        'user_id',
        'occupant_name',
        'occupant_email',
        'room_id',
        'check_in',
        'check_out',
        'payment_start_date',
        'amount_per_bed_per_month',
        'is_active',
        'notes',
    ];

    protected $casts = [
        'check_in'           => 'date',
        'check_out'          => 'date',
        'payment_start_date' => 'date',
        'is_active'          => 'boolean',
        'amount_per_bed_per_month' => 'decimal:2',
    ];

    /* ── Relations ─────────────────────────────────────────────── */
    public function user()
    {
        return $this->belongsTo(User::class);
    }

    public function room()
    {
        return $this->belongsTo(Room::class);
    }

    public function payments()
    {
        return $this->hasMany(HostelPayment::class, 'occupancy_id')
            ->orderBy('period_month')
            ->orderBy('payment_date');
    }

    /* ── Accessors ─────────────────────────────────────────────── */

    /** Lifetime amount paid. */
    public function getTotalPaidAttribute(): float
    {
        return (float) $this->payments->sum('amount');
    }

    /** The month that billing should begin from. Falls back to check-in. */
    public function getEffectivePaymentStartAttribute(): ?Carbon
    {
        $raw = $this->payment_start_date ?? $this->check_in;
        if (!$raw) return null;

        return $raw instanceof Carbon ? $raw->copy()->startOfMonth() : Carbon::parse($raw)->startOfMonth();
    }

    /**
     * Month-by-month ledger from payment start through the current month,
     * plus any future months that already have a payment (prepaid).
     */
    public function getMonthlyBreakdownAttribute(): array
    {
        $charge = (float) $this->amount_per_bed_per_month;
        $start  = $this->effective_payment_start;
        if (!$start) return [];

        $now = Carbon::now()->startOfMonth();

        /* Group payments by their (normalized) month for O(1) lookup. */
        $paidByMonth = $this->payments->groupBy(function ($p) {
            return Carbon::parse($p->period_month)->startOfMonth()->toDateString();
        });

        /* How far to walk — at least this month, further if prepaid exists. */
        $lastPaid = $this->payments
            ->map(fn ($p) => Carbon::parse($p->period_month)->startOfMonth())
            ->filter()
            ->max();

        $end = $now->copy();
        if ($lastPaid && $lastPaid->greaterThan($end)) {
            $end = $lastPaid->copy();
        }

        $out    = [];
        $cursor = $start->copy();

        while ($cursor->lessThanOrEqualTo($end)) {
            $key  = $cursor->toDateString();
            $paid = (float) ($paidByMonth->get($key)?->sum('amount') ?? 0);

            $out[] = [
                'month'     => $key,
                'charge'    => $charge,
                'paid'      => $paid,
                'balance'   => max(0, $charge - $paid),
                'is_future' => $cursor->greaterThan($now),
            ];

            $cursor->addMonth();
        }

        return $out;
    }
}