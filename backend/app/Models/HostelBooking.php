<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class HostelBooking extends Model
{
    protected $fillable = [
        /* Identity */
        'booking_no', 'booking_code', 'access_token', 'reference',

        /* Owner — null for guest public bookings */
        'user_id',

        /* Guest / customer info */
        'full_name', 'email', 'phone', 'message',

        /* Location */
        'hostel_id', 'room_id',

        /* Dates */
        'check_in', 'check_out',
        'semester', 'semester_name', 'semester_start', 'semester_end',

        /* Payment */
        'amount',
        'payment_amount', 'payment_currency',
        'payment_method', 'payment_status',
        'payment_reference', 'payment_confirmed_at',
        'payment_proof_path', 'payment_proof_note',

        /* Booking lifecycle */
        'status',
        'reserved_until', 'expires_at',
        'admin_confirmed_at', 'admin_confirmed_by',
        'expiry_notified_at',
    ];

    protected $casts = [
        'check_in'             => 'date',
        'check_out'            => 'date',
        'semester_start'       => 'date',
        'semester_end'         => 'date',
        'amount'               => 'decimal:2',
        'payment_amount'       => 'decimal:2',
        'reserved_until'       => 'datetime',
        'expires_at'           => 'datetime',
        'admin_confirmed_at'   => 'datetime',
        'payment_confirmed_at' => 'datetime',
        'expiry_notified_at'   => 'datetime',
    ];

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

    public function hostel()
    {
        return $this->belongsTo(Hostel::class);
    }

    public function confirmedBy()
    {
        return $this->belongsTo(User::class, 'admin_confirmed_by');
    }

    /* ══════════════════════════════════════════════════════════════
       LIFECYCLE HELPERS
       ══════════════════════════════════════════════════════════════ */

    /**
     * Is this booking currently holding a room?
     * True for pending / awaiting_confirmation that aren't expired.
     */
    public function isActive(): bool
    {
        if (!in_array($this->status, ['pending', 'awaiting_confirmation'], true)) {
            return false;
        }
        return !$this->is_expired;
    }

    /**
     * Accessor: is_expired
     * - true  → the booking's grace period has passed
     * - false → still inside the grace period, or already terminal
     *           (paid / cancelled → not expired)
     */
    public function getIsExpiredAttribute(): bool
    {
        if (in_array($this->status, ['paid', 'completed'], true)) {
            return false;
        }
        if (in_array($this->status, ['expired', 'cancelled'], true)) {
            return true;
        }

        $deadline = $this->expires_at ?? $this->reserved_until;
        if (!$deadline) {
            return false;
        }

        return now()->greaterThan($deadline);
    }

    /**
     * Accessor: hours_left
     * Hours remaining until expiry, floored at 0.
     */
    public function getHoursLeftAttribute(): int
    {
        if (in_array($this->status, ['paid', 'completed'], true)) {
            return 0;
        }

        $deadline = $this->expires_at ?? $this->reserved_until;
        if (!$deadline) {
            return 24; // sensible default if no expiry was set
        }

        $diff = now()->diffInHours($deadline, false);
        return max(0, (int) $diff);
    }

    /**
     * Method alias used by email templates (`hoursUntilExpiry()`).
     */
    public function hoursUntilExpiry(): int
    {
        return $this->hours_left;
    }

    /**
     * Was this booking made under the manual payment flow?
     */
    public function isManual(): bool
    {
        return $this->payment_method === 'manual';
    }

    /**
     * Was this booking made under the online (PayChangu) flow?
     */
    public function isOnline(): bool
    {
        return $this->payment_method === 'online';
    }

    /* ══════════════════════════════════════════════════════════════
       SCOPES
       ══════════════════════════════════════════════════════════════ */

    /** Bookings that are still awaiting payment / confirmation. */
    public function scopePending($query)
    {
        return $query->whereIn('status', ['pending', 'awaiting_confirmation']);
    }

    /** Pending bookings that have passed their expiry deadline. */
    public function scopeExpired($query)
    {
        return $query->pending()
            ->whereNotNull('expires_at')
            ->where('expires_at', '<=', now());
    }
}