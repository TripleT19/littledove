<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class VehicleMaintenance extends Model
{
    protected $table = 'vehicle_maintenance';

    protected $fillable = [
        'vehicle_id', 'recorded_by', 'type', 'title', 'description',
        'scheduled_date', 'completed_date', 'mileage_at_service',
        'cost', 'vendor', 'reference', 'status', 'priority', 'notes',
    ];

    protected $casts = [
        'scheduled_date'   => 'date',
        'completed_date'   => 'date',
        'mileage_at_service' => 'decimal:2',
        'cost'             => 'decimal:2',
    ];

    public function vehicle()  { return $this->belongsTo(Vehicle::class); }
    public function recorder() { return $this->belongsTo(User::class, 'recorded_by'); }
}