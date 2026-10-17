<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class MenuItem extends Model
{
    /* ══════════════════════════════════════════════════════════════
       FILLABLE
       ══════════════════════════════════════════════════════════════ */
    protected $fillable = [
        'outlet_id',
        'inventory_item_id',
        'menu_category_id',
        'name',
        'description',
        'image',
        'price',
        'is_available',
        'is_featured',
        'sort_order',
    ];

    /* ══════════════════════════════════════════════════════════════
       CASTS
       ══════════════════════════════════════════════════════════════ */
    protected $casts = [
        'price'        => 'decimal:2',
        'is_available' => 'boolean',
        'is_featured'  => 'boolean',
        'sort_order'   => 'integer',
    ];

    /* ══════════════════════════════════════════════════════════════
       APPENDS
       ══════════════════════════════════════════════════════════════ */
    protected $appends = [
        'cost_per_portion',
    ];

    /* ══════════════════════════════════════════════════════════════
       RELATIONS
       ══════════════════════════════════════════════════════════════ */

    public function outlet()
    {
        return $this->belongsTo(Outlet::class);
    }

    public function category()
    {
        return $this->belongsTo(MenuCategory::class, 'menu_category_id');
    }

    /** Keep this alias — some code uses ->menuCategory() */
    public function menuCategory()
    {
        return $this->category();
    }

    public function inventoryItem()
    {
        return $this->belongsTo(InventoryItem::class);
    }

    /* ══════════════════════════════════════════════════════════════
       ACCESSORS
       ══════════════════════════════════════════════════════════════ */

    /**
     * The item's display name.
     *
     * Priority:
     *   1. Its own `name` column (set from the admin panel)
     *   2. The linked inventory item's name (legacy behaviour)
     *   3. null
     */
    public function getNameAttribute(): ?string
    {
        $own = $this->attributes['name'] ?? null;

        if (is_string($own) && trim($own) !== '') {
            return trim($own);
        }

        return $this->inventoryItem?->name;
    }

    /**
     * Cost per portion derived from the linked inventory item.
     * Returns 0 when there's no link or a zero ratio.
     */
    public function getCostPerPortionAttribute(): float
    {
        $inv = $this->inventoryItem;
        if (!$inv) return 0.0;

        $ratio = (float) ($inv->portions_per_unit ?: 1);
        if ($ratio <= 0) return 0.0;

        return round((float) $inv->unit_cost / $ratio, 2);
    }

    /* ══════════════════════════════════════════════════════════════
       SCOPES
       ══════════════════════════════════════════════════════════════ */

    public function scopeAvailable($q)
    {
        return $q->where('is_available', true);
    }

    public function scopeFeatured($q)
    {
        return $q->where('is_featured', true);
    }

    public function scopeForOutlet($q, int $outletId)
    {
        return $q->where('outlet_id', $outletId);
    }
}