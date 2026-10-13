<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ProjectPayment extends Model
{
    protected $fillable = [
        'project_id', 'contractor_id', 'amount', 'payment_date',
        'payment_method', 'reference', 'notes', 'recorded_by',
    ];

    protected $casts = [
        'amount'       => 'decimal:2',
        'payment_date' => 'date',
    ];

    public function project()    { return $this->belongsTo(Project::class); }
    public function contractor() { return $this->belongsTo(Contractor::class); }
    public function recorder()   { return $this->belongsTo(User::class, 'recorded_by'); }
}