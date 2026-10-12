<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Expense extends Model
{
    protected $fillable = [
        'outlet_id', 'recorded_by',
        'expense_date', 'category', 'vendor', 'description', 'amount',
        'payment_method', 'reference', 'receipt_number',
        'status', 'approved_by', 'approved_at', 'rejection_reason',
        'is_recurring', 'recurring_parent_id',
        'notes',
    ];

    protected $casts = [
        'expense_date'   => 'date',
        'amount'         => 'decimal:2',
        'approved_at'    => 'datetime',
        'is_recurring'   => 'boolean',
    ];

    public function outlet()      { return $this->belongsTo(Outlet::class); }
    public function recorder()    { return $this->belongsTo(User::class, 'recorded_by'); }
    public function approver()    { return $this->belongsTo(User::class, 'approved_by'); }

    /* Self-referencing relationship for recurring expenses */
    public function parent()      { return $this->belongsTo(Expense::class, 'recurring_parent_id'); }
    public function occurrences() { return $this->hasMany(Expense::class, 'recurring_parent_id'); }
}