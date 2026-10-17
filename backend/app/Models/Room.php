<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Room extends Model
{
    protected $fillable = [
        'hostel_id',
        'room_number',
        'room_type',
        'capacity',
        'occupied',
        'status',
        'amount_per_bed_per_month',
        'price_per_semester',
    ];

    protected $casts = [
        'capacity'                 => 'integer',
        'occupied'                 => 'integer',
        'amount_per_bed_per_month' => 'decimal:2',
        'price_per_semester'       => 'decimal:2',
    ];

    /* ══════════════════════════════════════════════════════════════
       RELATIONS
       ══════════════════════════════════════════════════════════════ */

    public function hostel()
    {
        return $this->belongsTo(Hostel::class);
    }

    public function occupancies()
    {
        return $this->hasMany(HostelOccupancy::class);
    }

    public function activeOccupancies()
    {
        return $this->hasMany(HostelOccupancy::class)->where('is_active', true);
    }

    public function inquiries()
    {
        return $this->hasMany(Inquiry::class);
    }

    /* ══════════════════════════════════════════════════════════════
       ACCESSORS — the real source of truth
       ══════════════════════════════════════════════════════════════ */

    /** Real number of active occupants (from hostel_occupancies). */
    public function getActiveOccupantsAttribute(): int
    {
        /* Use eager-loaded count if available. */
        if (array_key_exists('active_occupants', $this->attributes)) {
            return (int) $this->attributes['active_occupants'];
        }
        return $this->activeOccupancies()->count();
    }

    /** Real number of available beds (capacity − active occupants). */
    public function getAvailableBedsAttribute(): int
    {
        return max(0, $this->capacity - $this->active_occupants);
    }

    public function getIsFullAttribute(): bool
    {
        return $this->available_beds === 0;
    }

    /* ══════════════════════════════════════════════════════════════
       COUNTER SYNC — the "single write" path
       ══════════════════════════════════════════════════════════════ */

    /**
     * Recompute `occupied` and `status` from actual occupancy rows.
     * Called automatically by HostelOccupancy::booted().
     */
    public function syncOccupancyCounter(): void
    {
        $actual = $this->activeOccupancies()->count();

        $this->occupied = $actual;
        $this->status   = $actual >= $this->capacity ? 'full' : 'available';

        /* saveQuietly — prevents any model-event loops. */
        $this->saveQuietly();
    }
}