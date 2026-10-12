<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class DailySheet extends Model
{
    protected $fillable = [
        'outlet_id', 'prepared_by', 'sheet_date', 'status', 'notes', 'manager_notes',
        'taken_at', 'closed_at',
        'checked_by', 'checked_at', 'approved_by', 'approved_at',
        'escalated_to', 'escalated_by', 'escalated_at', 'escalation_reason',
        'overridden_by', 'overridden_at', 'override_notes',
        'total_taken_value', 'total_revenue', 'total_cost', 'total_balance_value',
    ];

    protected $casts = [
        'sheet_date'          => 'date',
        'taken_at'            => 'datetime',
        'closed_at'           => 'datetime',
        'checked_at'          => 'datetime',
        'approved_at'         => 'datetime',
        'escalated_at'        => 'datetime',
        'overridden_at'       => 'datetime',
        'total_taken_value'   => 'decimal:2',
        'total_revenue'       => 'decimal:2',
        'total_cost'          => 'decimal:2',
        'total_balance_value' => 'decimal:2',
    ];

    public function items()       { return $this->hasMany(DailySheetItem::class); }
    public function outlet()      { return $this->belongsTo(Outlet::class); }
    public function preparer()    { return $this->belongsTo(User::class, 'prepared_by'); }
    public function checker()     { return $this->belongsTo(User::class, 'checked_by'); }
    public function approver()    { return $this->belongsTo(User::class, 'approved_by'); }
    public function escalator()   { return $this->belongsTo(User::class, 'escalated_by'); }
    public function escalatedTo() { return $this->belongsTo(User::class, 'escalated_to'); }
    public function overrider()   { return $this->belongsTo(User::class, 'overridden_by'); }

    public function recalculate(): void
    {
        $items = $this->items()->get();
        $this->total_taken_value   = $items->sum(fn ($i) => (float) $i->taken_portions * (float) $i->unit_price);
        $this->total_revenue       = $items->sum(fn ($i) => (float) $i->used_portions * (float) $i->unit_price);
        $this->total_cost          = $items->sum(fn ($i) => (float) $i->used_qty * (float) $i->unit_cost);
        $this->total_balance_value = $items->sum(fn ($i) => (float) $i->balance_portions * (float) $i->unit_price);
        $this->save();
    }
}