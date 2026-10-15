<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class MenuItem extends Model
{
    protected $fillable = [
        'outlet_id',
        'inventory_item_id',
        'price',
        'is_available',
        'menu_category_id', 
        'description', 
        'image', 
        'is_featured', 
        'sort_order',
    ];

    protected $casts = [
        'price'        => 'decimal:2',
        'is_available' => 'boolean',
        'is_featured' => 'boolean',
        'sort_order'  => 'integer',
    ];
    public function category() { return $this->belongsTo(MenuCategory::class, 'menu_category_id'); }
    public function outlet()        { return $this->belongsTo(Outlet::class); }
    public function inventoryItem() { return $this->belongsTo(InventoryItem::class); }

    /** Name comes straight from the linked inventory item. */
    public function getNameAttribute(): ?string
    {
        return $this->inventoryItem?->name;
    }

    /** Cost per portion = inventory unit cost ÷ portions per unit. */
    public function getCostPerPortionAttribute(): float
    {
        $inv = $this->inventoryItem;
        if (!$inv) return 0;
        $ratio = (float) ($inv->portions_per_unit ?: 1);
        return $ratio > 0 ? round((float) $inv->unit_cost / $ratio, 2) : 0;
    }
}