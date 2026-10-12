<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class InventoryActivityLog extends Model
{
    protected $fillable = [
        'inventory_item_id', 'item_name', 'outlet_id', 'user_id',
        'action', 'delta', 'old_quantity', 'new_quantity',
        'changes', 'reason',
    ];

    protected $casts = [
        'delta'        => 'decimal:2',
        'old_quantity' => 'decimal:2',
        'new_quantity' => 'decimal:2',
        'changes'      => 'array',
    ];

    public function item()  { return $this->belongsTo(InventoryItem::class, 'inventory_item_id'); }
    public function user()  { return $this->belongsTo(User::class); }
    public function outlet(){ return $this->belongsTo(Outlet::class); }
}