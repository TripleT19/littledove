<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class InventoryItem extends Model
{
    protected $fillable = [
        'outlet_id', 'name', 'unit', 'portions_per_unit', 'portion_unit',
        'quantity', 'reorder_level', 'unit_cost',
    ];

    protected $casts = [
        'quantity'          => 'decimal:2',
        'reorder_level'     => 'decimal:2',
        'unit_cost'         => 'decimal:2',
        'portions_per_unit' => 'decimal:2',
    ];

    public function outlet()    { return $this->belongsTo(Outlet::class); }
    public function menuItems() { return $this->hasMany(MenuItem::class); }

    /** First linked menu item (one per inventory item per outlet). */
    public function menuItem()  { return $this->hasOne(MenuItem::class); }

    public function getTotalPortionsAttribute(): float
    {
        $ratio = (float) ($this->portions_per_unit ?: 1);
        return round((float) $this->quantity * $ratio, 2);
    }

    public function getPortionLabelAttribute(): string
    {
        return $this->portion_unit ?: 'portion';
    }
}