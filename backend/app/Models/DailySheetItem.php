<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class DailySheetItem extends Model
{
    protected $fillable = [
        'daily_sheet_id', 'menu_item_id', 'inventory_item_id', 'portions_per_unit',
        'opening_qty', 'opening_portions',
        'taken_qty', 'taken_portions',
        'used_qty', 'used_portions',
        'left_qty', 'left_portions',
        'balance_qty', 'balance_portions',
        'unit_price', 'unit_cost',
    ];

    protected $casts = [
        'portions_per_unit' => 'decimal:2',
        'opening_qty'       => 'decimal:2',
        'opening_portions'  => 'decimal:2',
        'taken_qty'         => 'decimal:2',
        'taken_portions'    => 'decimal:2',
        'used_qty'          => 'decimal:2',
        'used_portions'     => 'decimal:2',
        'left_qty'          => 'decimal:2',
        'left_portions'     => 'decimal:2',
        'balance_qty'       => 'decimal:2',
        'balance_portions'  => 'decimal:2',
        'unit_price'        => 'decimal:2',
        'unit_cost'         => 'decimal:2',
    ];

    public function dailySheet()   { return $this->belongsTo(DailySheet::class); }
    public function menuItem()     { return $this->belongsTo(MenuItem::class); }
    public function inventoryItem(){ return $this->belongsTo(InventoryItem::class); }
}