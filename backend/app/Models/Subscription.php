<?php

namespace App\Models;

use Carbon\Carbon;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Subscription extends Model
{
    protected $fillable = [
        'user_id',
        'subscriber_name',
        'outlet_id',
        'plan_name',
        'meal_type',
        'months',
        'monthly_rate',
        'start_date',
        'plan_changed_at',
        'end_date',
        'amount_paid',
        'credit_carried',
        'payment_method',
        'payment_reference',
        'recorded_by',
        'notes',
        'status',
    ];

    protected $casts = [
        'start_date'      => 'date',
        'plan_changed_at' => 'date',
        'end_date'        => 'date',
        'monthly_rate'    => 'float',
        'amount_paid'     => 'float',
        'credit_carried'  => 'float',
        'months'          => 'integer',
    ];

    public function user(): BelongsTo     { return $this->belongsTo(User::class); }
    public function outlet(): BelongsTo   { return $this->belongsTo(Outlet::class); }
    public function recorder(): BelongsTo { return $this->belongsTo(User::class, 'recorded_by'); }

    public function payments(): HasMany
    {
        return $this->hasMany(SubscriptionPayment::class)
            ->orderByDesc('payment_date')->orderByDesc('id');
    }

    /* ══════════════════════════════════════════════════════════════════
       MONEY
       ══════════════════════════════════════════════════════════════════ */

    public function getTotalChargedAttribute(): float
    {
        return (float) $this->payments()->where('type', 'payment')->sum('amount');
    }

    public function getTotalRefundedAttribute(): float
    {
        return (float) $this->payments()->where('type', 'refund')->sum('amount');
    }

    public function getNetPaidAttribute(): float
    {
        return $this->total_charged - $this->total_refunded;
    }

    /* ══════════════════════════════════════════════════════════════════
       BUYING POWER (what actually counts toward current plan)
       ══════════════════════════════════════════════════════════════════ */

    public function getPeriodStartAttribute(): ?Carbon
    {
        if ($this->plan_changed_at) {
            return Carbon::parse($this->plan_changed_at)->startOfDay();
        }
        return $this->start_date ? Carbon::parse($this->start_date)->startOfDay() : null;
    }

    public function getPeriodPaymentsAttribute(): float
    {
        if (!$this->plan_changed_at) {
            // No plan change yet — all payments count.
            return $this->total_charged;
        }
        return (float) $this->payments()
            ->where('type', 'payment')
            ->whereDate('payment_date', '>=', $this->plan_changed_at)
            ->sum('amount');
    }

    public function getPeriodRefundsAttribute(): float
    {
        if (!$this->plan_changed_at) {
            return $this->total_refunded;
        }
        return (float) $this->payments()
            ->where('type', 'refund')
            ->whereDate('payment_date', '>=', $this->plan_changed_at)
            ->sum('amount');
    }

    public function getBuyingPowerAttribute(): float
    {
        if ($this->plan_changed_at) {
            return max(0, (float) $this->credit_carried
                + $this->period_payments
                - $this->period_refunds);
        }
        return max(0, $this->period_payments - $this->period_refunds);
    }

    /* ══════════════════════════════════════════════════════════════════
       COVERAGE
       ══════════════════════════════════════════════════════════════════ */

    public function getMonthsCoveredAttribute(): int
    {
        $rate = (float) $this->monthly_rate;
        if ($rate <= 0) return 0;
        return (int) floor($this->buying_power / $rate);
    }

    public function getPartialPaymentAttribute(): float
    {
        $rate = (float) $this->monthly_rate;
        if ($rate <= 0) return 0;
        return round($this->buying_power - ($this->months_covered * $rate), 2);
    }

    public function getComputedEndDateAttribute(): ?Carbon
    {
        $start = $this->period_start;
        if (!$start) return null;
        return $start->copy()->addDays($this->months_covered * 30)->subDay();
    }

    public function getDaysRemainingAttribute(): int
    {
        $end = $this->computed_end_date;
        if (!$end) return 0;
        return max(0, now()->startOfDay()->diffInDays($end, false));
    }

    /* ══════════════════════════════════════════════════════════════════
       SYNC
       ══════════════════════════════════════════════════════════════════ */
    public function syncTotals(): void
    {
        $this->amount_paid = $this->net_paid;
        $this->end_date    = $this->computed_end_date?->toDateString();
        $this->save();
    }
}