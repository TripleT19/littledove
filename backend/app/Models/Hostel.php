<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Hostel extends Model
{
    protected $fillable = ['name', 'gender', 'is_active', 'outlet_id'];

    protected $casts = ['is_active' => 'boolean'];

    public function rooms()  { return $this->hasMany(Room::class); }
    public function outlet() { return $this->belongsTo(Outlet::class); }
}