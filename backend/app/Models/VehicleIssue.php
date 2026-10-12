<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class VehicleIssue extends Model
{
    protected $fillable = [
        'vehicle_id', 'reported_by', 'resolved_by', 'booking_id',
        'title', 'description', 'severity', 'status',
        'mileage_when_reported', 'repair_cost', 'resolution_notes', 'resolved_at',
    ];

    protected $casts = [
        'mileage_when_reported' => 'decimal:2',
        'repair_cost'           => 'decimal:2',
        'resolved_at'           => 'datetime',
    ];

    public function vehicle()   { return $this->belongsTo(Vehicle::class); }
    public function reporter()  { return $this->belongsTo(User::class, 'reported_by'); }
    public function resolver()  { return $this->belongsTo(User::class, 'resolved_by'); }
    public function booking()   { return $this->belongsTo(CarBooking::class, 'booking_id'); }
}