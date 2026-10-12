<?php

namespace App\Models;

use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;

class User extends Authenticatable
{
    use HasApiTokens, Notifiable;

    protected $fillable = [
        'full_name', 'email', 'username', 'phone', 'password',
        'role', 'outlet_id', 'is_active',
        'must_change_password', 'activation_token',
        'activation_expires_at', 'activated_at', 'password_changed_at',
    ];

    protected $hidden = ['password', 'remember_token', 'activation_token'];

    protected $casts = [
        'is_active'              => 'boolean',
        'must_change_password'   => 'boolean',
        'activation_expires_at'  => 'datetime',
        'activated_at'           => 'datetime',
        'password_changed_at'    => 'datetime',
    ];

    public function outlet()         { return $this->belongsTo(Outlet::class); }
    public function orders()         { return $this->hasMany(Order::class); }
    public function subscriptions()  { return $this->hasMany(Subscription::class); }
    public function hostelBookings() { return $this->hasMany(HostelBooking::class); }
    public function carBookings()    { return $this->hasMany(CarBooking::class); }
    public function dailySheets()    { return $this->hasMany(DailySheet::class, 'prepared_by'); }

    public function isStaff(): bool
    {
        return in_array($this->role, ['admin', 'coo', 'manager', 'chef', 'baker', 'driver']);
    }

    /** True when login should be blocked pending activation */
    public function isPendingActivation(): bool
    {
        return !is_null($this->activation_token) && is_null($this->activated_at);
    }
}