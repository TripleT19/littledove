<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Vehicle extends Model
{
    protected $fillable = [
        'plate_no', 'vin', 'make', 'model', 'year', 'color', 'seats',
        'daily_rate', 'current_mileage', 'next_service_due',
        'next_service_mileage', 'insurance_expiry', 'fitness_expiry',
        'fuel_type', 'notes', 'assigned_driver_id', 'status',
    ];

    protected $casts = [
        'daily_rate'           => 'decimal:2',
        'current_mileage'      => 'decimal:2',
        'next_service_mileage' => 'decimal:2',
        'next_service_due'     => 'date',
        'insurance_expiry'     => 'date',
        'fitness_expiry'       => 'date',
    ];

    public function bookings()      { return $this->hasMany(CarBooking::class); }
    public function maintenance()   { return $this->hasMany(VehicleMaintenance::class); }
    public function issues()        { return $this->hasMany(VehicleIssue::class); }
    public function logs()          { return $this->hasMany(VehicleLog::class); }
    public function assignedDriver(){ return $this->belongsTo(User::class, 'assigned_driver_id'); }

    /* ── Computed helpers ──────────────────────────────────── */

    public function getOpenIssuesCountAttribute(): int
    {
        return $this->issues()->whereIn('status', ['open', 'in_review'])->count();
    }

    public function getUpcomingMaintenanceCountAttribute(): int
    {
        return $this->maintenance()
            ->whereIn('status', ['scheduled', 'in_progress'])
            ->where('scheduled_date', '<=', now()->addDays(30)->toDateString())
            ->count();
    }

    public function getServiceOverdueAttribute(): bool
    {
        if ($this->next_service_due && $this->next_service_due->isPast()) return true;
        if ($this->next_service_mileage && $this->current_mileage >= $this->next_service_mileage) return true;
        return false;
    }

    public function getInsuranceExpiredAttribute(): bool
    {
        return $this->insurance_expiry && $this->insurance_expiry->isPast();
    }

    public function getFitnessExpiredAttribute(): bool
    {
        return $this->fitness_expiry && $this->fitness_expiry->isPast();
    }
}