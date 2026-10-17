<?php

namespace App\Models;

use Carbon\Carbon;
use Illuminate\Database\Eloquent\Model;

class HostelOccupancy extends Model
{
    protected $fillable = [
        'user_id',
        'inquiry_id',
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

    /* ══════════════════════════════════════════════════════════════
       BOOT — auto-sync the room's `occupied` counter
       ─────────────────────────────────────────────────────────────
       Every create / update / delete of an occupancy triggers a
       recount of active occupancies on that room and writes the
       result to `rooms.occupied`. This is the single source of
       truth and eliminates drift.
       ══════════════════════════════════════════════════════════════ */

    protected static function booted(): void
    {
        static::saved(function (HostelOccupancy $occ) {
            $occ->syncRoomCounters();
        });

        static::deleted(function (HostelOccupancy $occ) {
            $occ->syncRoomCounters();
        });

        /* If the room_id changed (occupant moved rooms), resync
           both the old room and the new one. */
        static::updated(function (HostelOccupancy $occ) {
            if ($occ->wasChanged('room_id')) {
                $oldRoomId = $occ->getOriginal('room_id');
                if ($oldRoomId) {
                    Room::find($oldRoomId)?->syncOccupancyCounter();
                }
                $occ->syncRoomCounters();
            }
        });
    }

    /** Resync the linked room's counters (self's room). */
    public function syncRoomCounters(): void
    {
        $this->room?->syncOccupancyCounter();
    }

    /* ══════════════════════════════════════════════════════════════
       RELATIONS
       ══════════════════════════════════════════════════════════════ */

    public function user()
    {
        return $this->belongsTo(User::class);
    }

    public function room()
    {
        return $this->belongsTo(Room::class);
    }

    public function inquiry()
    {
        return $this->belongsTo(Inquiry::class);
    }

    public function payments()
    {
        return $this->hasMany(HostelPayment::class, 'occupancy_id')
            ->orderBy('period_month')
            ->orderBy('payment_date');
    }

    /* ══════════════════════════════════════════════════════════════
       ACCESSORS
       ══════════════════════════════════════════════════════════════ */

    /** Display name — falls back to linked user for older records. */
    public function getDisplayNameAttribute(): string
    {
        return $this->occupant_name
            ?: $this->user?->full_name
            ?: 'Occupant';
    }

    /** Display email — falls back to linked user. */
    public function getDisplayEmailAttribute(): ?string
    {
        return $this->occupant_email ?: $this->user?->email;
    }

    /** Initials for avatar display. */
    public function getInitialsAttribute(): string
    {
        return collect(explode(' ', $this->display_name))
            ->filter()
            ->take(2)
            ->map(fn ($p) => mb_substr($p, 0, 1))
            ->implode('');
    }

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

        return $raw instanceof Carbon
            ? $raw->copy()->startOfMonth()
            : Carbon::parse($raw)->startOfMonth();
    }

    /**
     * Month-by-month ledger from payment start through the current
     * month, plus any future months that already have a payment.
     */
    public function getMonthlyBreakdownAttribute(): array
    {
        $charge = (float) $this->amount_per_bed_per_month;
        $start  = $this->effective_payment_start;
        if (!$start) return [];

        $now = Carbon::now()->startOfMonth();

        $paidByMonth = $this->payments->groupBy(function ($p) {
            return Carbon::parse($p->period_month)->startOfMonth()->toDateString();
        });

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