<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class HostelPayment extends Model
{
    protected $fillable = [
        'occupancy_id', 'amount', 'period_month',
        'payment_date', 'payment_method', 'reference',
        'notes', 'recorded_by', 'source',
    ];

    protected $casts = [
        'amount'       => 'decimal:2',
        'period_month' => 'date',
        'payment_date' => 'date',
    ];

    public function occupancy() { return $this->belongsTo(HostelOccupancy::class, 'occupancy_id'); }
    public function recorder()  { return $this->belongsTo(User::class, 'recorded_by'); }
}