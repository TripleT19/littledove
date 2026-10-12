<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class VehicleLog extends Model
{
    protected $fillable = ['vehicle_id', 'user_id', 'event', 'summary', 'meta'];

    protected $casts = ['meta' => 'array'];

    public function vehicle() { return $this->belongsTo(Vehicle::class); }
    public function user()    { return $this->belongsTo(User::class); }
}