<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Project extends Model
{
    protected $fillable = [
        'name', 'description', 'type', 'status', 'budget',
        'start_date', 'expected_end_date', 'actual_end_date',
        'outlet_id', 'notes', 'created_by',
    ];

    protected $casts = [
        'budget'            => 'decimal:2',
        'start_date'        => 'date',
        'expected_end_date' => 'date',
        'actual_end_date'   => 'date',
    ];

    public function outlet()      { return $this->belongsTo(Outlet::class); }
    public function creator()     { return $this->belongsTo(User::class, 'created_by'); }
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

    public function getBudgetRemainingAttribute(): float
    {
        return (float) $this->budget - $this->work_total;
    }
}