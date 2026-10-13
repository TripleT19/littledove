<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Contractor extends Model
{
    protected $fillable = [
        'name', 'phone', 'email', 'specialty', 'notes', 'is_active',
    ];

    protected $casts = ['is_active' => 'boolean'];

    public function workEntries() { return $this->hasMany(ProjectWorkEntry::class); }
    public function payments()    { return $this->hasMany(ProjectPayment::class); }

    public function getWorkTotalAttribute(): float
    {
        return (float) $this->workEntries()->sum('amount');
    }

    public function getPaidTotalAttribute(): float
    {
        return (float) $this->payments()->sum('amount');
    }

    public function getBalanceAttribute(): float
    {
        return $this->work_total - $this->paid_total;
    }
}