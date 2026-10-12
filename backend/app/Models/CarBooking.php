<?php
namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class CarBooking extends Model
{
    protected $fillable = [
        'booking_no', 'user_id', 'vehicle_id', 'driver_id',
        'start_datetime', 'end_datetime', 'pickup_location',
        'dropoff_location', 'with_driver', 'total', 'status', 'payment_status',
    ];
    protected $casts = [
        'start_datetime' => 'datetime',
        'end_datetime'   => 'datetime',
        'with_driver'    => 'boolean',
        'total'          => 'decimal:2',
    ];

    public function user()    { return $this->belongsTo(User::class); }
    public function vehicle() { return $this->belongsTo(Vehicle::class); }
    public function driver()  { return $this->belongsTo(User::class, 'driver_id'); }
}