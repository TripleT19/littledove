<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Str;

class Inquiry extends Model
{
    protected $fillable = [
        'reference', 'type', 'full_name', 'email', 'phone', 'subject', 'message',
        'outlet_id', 'hostel_id', 'room_id',
        'preferred_date', 'check_in', 'check_out', 'guests',
        'status', 'assigned_to', 'internal_notes',
        'source', 'ip', 'user_agent', 'booking_code', 'access_token', 'payment_status',
        'reserved_until', 'payment_confirmed_at', 'payment_expires_at',
        'semester_name', 'semester_start', 'semester_end',
        'payment_reference', 'payment_amount', 'payment_months', 'payment_currency',
        'payment_gateway', 'payment_payload', 'receipt_number',
    ];

    protected $casts = [
        'preferred_date'       => 'date',
        'check_in'             => 'date',
        'check_out'            => 'date',
        'guests'               => 'integer',
        'reserved_until'       => 'datetime',
        'payment_confirmed_at' => 'datetime',
        'payment_expires_at'   => 'datetime',
        'semester_start'       => 'date',
        'semester_end'         => 'date',
        'payment_amount'       => 'decimal:2',
        'payment_months'       => 'integer',
        'payment_payload'      => 'array',
    ];

    /* ══════════════════════════════════════════════════════════════
       RELATIONS
       ══════════════════════════════════════════════════════════════ */

    public function hostelOccupancy()
    {
        return $this->hasOne(HostelOccupancy::class);
    }

    public function replies(): \Illuminate\Database\Eloquent\Relations\HasMany
    {
        return $this->hasMany(InquiryReply::class)->orderBy('created_at');
    }
    
    public function outlet()
    {
        return $this->belongsTo(Outlet::class);
    }

    public function hostel()
    {
        return $this->belongsTo(Hostel::class);
    }

    public function room()
    {
        return $this->belongsTo(Room::class);
    }

    public function assignee()
    {
        return $this->belongsTo(User::class, 'assigned_to');
    }

    /* ══════════════════════════════════════════════════════════════
       SCOPES
       ══════════════════════════════════════════════════════════════ */

    public function scopeHoldingRoom($q, int $roomId)
    {
        return $q->where('room_id', $roomId)
            ->where('payment_status', 'pending')
            ->where('reserved_until', '>', now());
    }

    public function scopePaid($q)
    {
        return $q->where('payment_status', 'paid');
    }

    public function scopeUnallocatedHostel($q)
    {
        return $q->where('type', 'hostel')
            ->where('payment_status', 'paid')
            ->whereDoesntHave('hostelOccupancy');
    }

    /* ══════════════════════════════════════════════════════════════
       MUTATIONS
       ══════════════════════════════════════════════════════════════ */

    public function markAsPaid(array $payload = [], ?float $amount = null): void
    {
        $this->update([
            'payment_status'       => 'paid',
            'payment_confirmed_at' => now(),
            'payment_gateway'      => 'paychangu',
            'payment_amount'       => $amount ?: $this->payment_amount,
            'payment_payload'      => $payload,
        ]);
    }

    /* ══════════════════════════════════════════════════════════════
       STATE HELPERS
       ══════════════════════════════════════════════════════════════ */

    public function isHolding(): bool
    {
        return $this->payment_status === 'pending'
            && $this->reserved_until
            && $this->reserved_until->isFuture();
    }

    public function isExpired(): bool
    {
        return $this->payment_status === 'pending'
            && $this->reserved_until
            && $this->reserved_until->isPast();
    }

    public function isPaid(): bool
    {
        return $this->payment_status === 'paid';
    }

    public function isAllocated(): bool
    {
        return $this->relationLoaded('hostelOccupancy')
            ? $this->hostelOccupancy !== null
            : $this->hostelOccupancy()->exists();
    }

    public function hoursUntilExpiry(): ?int
    {
        if (!$this->reserved_until) return null;
        $mins = now()->diffInMinutes($this->reserved_until, false);
        return $mins > 0 ? (int) ceil($mins / 60) : 0;
    }

    /* ══════════════════════════════════════════════════════════════
       GENERATORS
       ══════════════════════════════════════════════════════════════ */

    public static function generateBookingCode(): string
    {
        $alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        do {
            $code = '';
            for ($i = 0; $i < 6; $i++) {
                $code .= $alphabet[random_int(0, strlen($alphabet) - 1)];
            }
        } while (static::where('booking_code', $code)->exists());
        return $code;
    }

    public static function generateAccessToken(): string
    {
        do {
            $token = Str::random(48);
        } while (static::where('access_token', $token)->exists());
        return $token;
    }

    public static function generateReference(string $type = 'INQ'): string
    {
        $year  = now()->format('Y');
        $count = static::whereYear('created_at', $year)->count() + 1;
        return sprintf('%s-%s-%04d', $type, $year, $count);
    }
}