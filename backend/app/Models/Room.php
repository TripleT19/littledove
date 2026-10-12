<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Room extends Model
{
    protected $fillable = [
        'hostel_id', 'room_number', 'room_type',
        'capacity', 'amount_per_bed_per_month', 'occupied',
        'price_per_semester', 'status',
    ];

    protected $casts = [
        'amount_per_bed_per_month' => 'decimal:2',
        'price_per_semester'       => 'decimal:2',
    ];

    public function hostel()      { return $this->belongsTo(Hostel::class); }
    public function occupancies() { return $this->hasMany(HostelOccupancy::class); }

    public function getActiveOccupantsCountAttribute(): int
    {
        return $this->occupancies()->where('is_active', true)->count();
    }

    public function getAvailableBedsAttribute(): int
    {
        return max(0, (int) $this->capacity - $this->active_occupants_count);
    }
}