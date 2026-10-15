<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use App\Models\Inquiry;

class Room extends Model
{
    public function getActiveHoldsCountAttribute(): int
    {
        return Inquiry::query()
            ->where('room_id', $this->id)
            ->where('payment_status', 'pending')
            ->where('reserved_until', '>', now())
            ->count();
    }

    public static function currentSemester(): array
    {
        return [
            'name'  => static::get('semester_name', 'Current Semester'),
            'start' => static::get('semester_start', now()->startOfMonth()->toDateString()),
            'end'   => static::get('semester_end',   now()->addMonths(4)->toDateString()),
        ];
    }

    public function getAvailableBedsAttribute(): int
    {
        return max(
            0,
            (int) $this->capacity
                - $this->active_occupants_count
                - $this->active_holds_count
        );
    }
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

}