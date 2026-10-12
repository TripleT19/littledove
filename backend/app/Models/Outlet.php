<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Outlet extends Model
{
    protected $fillable = [
        'name', 'type', 'campus', 'location',
        'inventory_outlet_id', 'is_active',
    ];

    protected $casts = [
        'is_active' => 'boolean',
    ];

    public function menuItems()   { return $this->hasMany(MenuItem::class); }
    public function orders()      { return $this->hasMany(Order::class); }
    public function dailySheets() { return $this->hasMany(DailySheet::class); }
    public function users()       { return $this->hasMany(User::class); }
    public function inventoryItems() { return $this->hasMany(InventoryItem::class); }

    /** The outlet whose inventory this outlet uses. */
    public function inventoryOutlet()
    {
        return $this->belongsTo(Outlet::class, 'inventory_outlet_id');
    }

    /**
     * Resolve the outlet_id we should read/write inventory against.
     * If this outlet shares inventory, returns the owner's id.
     * Otherwise returns its own id.
     */
    public function getEffectiveInventoryOutletIdAttribute(): int
    {
        return (int) ($this->inventory_outlet_id ?? $this->id);
    }
}