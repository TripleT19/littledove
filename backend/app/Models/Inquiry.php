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
    ];

    protected $casts = [
        'preferred_date' => 'date',
        'check_in'       => 'date',
        'check_out'      => 'date',
        'guests'         => 'integer',
        'reserved_until'       => 'datetime',
        'payment_confirmed_at' => 'datetime',
        'payment_expires_at'   => 'datetime',
        'semester_start'       => 'date',
        'semester_end'         => 'date',
    ];

    public function scopeHoldingRoom($q, int $roomId)
    {
        return $q->where('room_id', $roomId)
            ->where('payment_status', 'pending')
            ->where('reserved_until', '>', now());
    }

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

    public function hoursUntilExpiry(): ?int
    {
        if (!$this->reserved_until) return null;
        $mins = now()->diffInMinutes($this->reserved_until, false);
        return $mins > 0 ? (int) ceil($mins / 60) : 0;
    }

    public static function generateBookingCode(): string
    {
        // 6-char alphanumeric, uppercase, no confusing chars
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
            $token = \Illuminate\Support\Str::random(48);
        } while (static::where('access_token', $token)->exists());
        return $token;
    }
    public function outlet()   { return $this->belongsTo(Outlet::class); }
    public function hostel()   { return $this->belongsTo(Hostel::class); }
    public function room()     { return $this->belongsTo(Room::class); }
    public function assignee() { return $this->belongsTo(User::class, 'assigned_to'); }

    public static function generateReference(string $type = 'INQ'): string
    {
        $year = now()->format('Y');
        $count = static::whereYear('created_at', $year)->count() + 1;
        return sprintf('%s-%s-%04d', $type, $year, $count);
    }
}