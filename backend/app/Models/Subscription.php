<?php

namespace App\Models;

use Carbon\Carbon;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;

class Subscription extends Model
{
    protected $fillable = [
        // ── Existing fields ─────────────────────────────────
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

        // ── Public self-service flow ────────────────────────
        'access_token',
        'reference',
        'customer_email',
        'customer_phone',
        'payment_status',
        'payment_gateway',
        'payment_payload',
        'payment_confirmed_at',
        'payment_due_at',
        'receipt_number',
        'source',
    ];

    protected $casts = [
        'start_date'           => 'date',
        'plan_changed_at'      => 'date',
        'end_date'             => 'date',
        'monthly_rate'         => 'float',
        'amount_paid'          => 'float',
        'credit_carried'       => 'float',
        'months'               => 'integer',
        'payment_payload'      => 'array',
        'payment_confirmed_at' => 'datetime',
        'payment_due_at'       => 'datetime',
    ];

    /* ══════════════════════════════════════════════════════════════
       RELATIONS
       ══════════════════════════════════════════════════════════════ */

    public function user(): BelongsTo     { return $this->belongsTo(User::class); }
    public function outlet(): BelongsTo   { return $this->belongsTo(Outlet::class); }
    public function recorder(): BelongsTo { return $this->belongsTo(User::class, 'recorded_by'); }

    public function payments(): HasMany
    {
        return $this->hasMany(SubscriptionPayment::class)
            ->orderByDesc('payment_date')
            ->orderByDesc('id');
    }

    /* ══════════════════════════════════════════════════════════════
       CODES
       ══════════════════════════════════════════════════════════════ */

    public static function generateReference(): string
    {
        do {
            $ref = 'MS-' . Str::upper(Str::random(8));
        } while (self::where('reference', $ref)->exists());

        return $ref;
    }

    public static function generateAccessToken(): string
    {
        return Str::random(48);
    }

    /* ══════════════════════════════════════════════════════════════
       STATE HELPERS
       ══════════════════════════════════════════════════════════════ */

    public function isPending(): bool
    {
        return $this->status === 'pending' || $this->payment_status === 'pending';
    }

    public function isActive(): bool
    {
        return $this->status === 'active';
    }

    public function isExpired(): bool
    {
        if ($this->status !== 'active') return true;
        if (!$this->end_date) return false;
        return $this->end_date->isPast();
    }

    /* ══════════════════════════════════════════════════════════════
       MONEY
       ══════════════════════════════════════════════════════════════ */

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

    /* ══════════════════════════════════════════════════════════════
       BUYING POWER (what actually counts toward the current plan)
       ══════════════════════════════════════════════════════════════ */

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

    /* ══════════════════════════════════════════════════════════════
       COVERAGE
       ══════════════════════════════════════════════════════════════ */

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

    /**
     * The end date as derived from buying power.
     *
     * Uses real calendar months (not 30-day chunks) so it matches
     * what the public checkout flow writes into `end_date` directly.
     */
    public function getComputedEndDateAttribute(): ?Carbon
    {
        $start = $this->period_start;
        if (!$start) return null;
        return $start->copy()->addMonths($this->months_covered)->subDay();
    }

    /**
     * Days remaining until the subscription ends.
     *
     * Prefers the persisted `end_date` (written by the public flow
     * or syncTotals) so it works even before any payment rows exist.
     */
    public function getDaysRemainingAttribute(): int
    {
        $end = $this->end_date ?? $this->computed_end_date;
        if (!$end) return 0;

        return max(0, (int) now()->startOfDay()->diffInDays(
            $end->copy()->startOfDay(),
            false,
        ));
    }

    /**
     * Total calendar days the plan spans (inclusive).
     */
    public function getTotalDaysAttribute(): ?int
    {
        if (!$this->start_date || !$this->end_date) return null;

        $start = Carbon::parse($this->start_date)->startOfDay();
        $end   = Carbon::parse($this->end_date)->startOfDay();

        return max(1, (int) $start->diffInDays($end) + 1);
    }

    /**
     * Days already used since the start date.
     */
    public function getDaysPassedAttribute(): ?int
    {
        $total = $this->total_days;
        if ($total === null) return null;

        $start = Carbon::parse($this->start_date)->startOfDay();
        if ($start->isFuture()) return 0;

        return max(0, min($total, (int) $start->diffInDays(now()->startOfDay()) + 1));
    }

    /* ══════════════════════════════════════════════════════════════
       SYNC
       ══════════════════════════════════════════════════════════════ */

    /**
     * Recalculate amount_paid and end_date from the payment ledger.
     * Called after any manual add/delete of a SubscriptionPayment.
     */
    public function syncTotals(): void
    {
        $this->amount_paid = $this->net_paid;
        $this->end_date    = $this->computed_end_date?->toDateString();
        $this->save();
    }
}