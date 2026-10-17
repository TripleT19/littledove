<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Str;

class Outlet extends Model
{
    /* ══════════════════════════════════════════════════════════════
       FILLABLE
       ══════════════════════════════════════════════════════════════ */
    protected $fillable = [
        /* ── Core ── */
        'name', 'type', 'campus', 'location',
        'inventory_outlet_id', 'is_active',
        'delivery_enabled', 'takeaway_box_fee', 'allow_own_container',

        /* ── Website content ── */
        'slug', 'tagline', 'description', 'long_description', 'hero_image',
        'gallery', 'opening_hours', 'features',
        'phone', 'email', 'map_embed_url',
        'meta_title', 'meta_description', 'is_published',
    ];

    /* ══════════════════════════════════════════════════════════════
       CASTS
       ══════════════════════════════════════════════════════════════ */
    protected $casts = [
        'is_active'       => 'boolean',
        'is_published'    => 'boolean',
        'gallery'         => 'array',
        'opening_hours'   => 'array',
        'features'        => 'array',
        'inventory_outlet_id' => 'integer',
        'delivery_enabled'    => 'boolean',
        'takeaway_box_fee'    => 'float',
        'allow_own_container' => 'boolean',
    ];

    /* ══════════════════════════════════════════════════════════════
       BOOT — auto-generate slug on save
       ══════════════════════════════════════════════════════════════ */
    protected static function booted(): void
    {
        static::saving(function (Outlet $outlet) {
            if (empty($outlet->slug) && !empty($outlet->name)) {
                $base = Str::slug($outlet->name) ?: 'outlet';
                $slug = $base;
                $i    = 1;

                while (
                    static::where('slug', $slug)
                        ->when($outlet->exists, fn ($q) => $q->where('id', '!=', $outlet->id))
                        ->exists()
                ) {
                    $i++;
                    $slug = "{$base}-{$i}";
                }

                $outlet->slug = $slug;
            }
        });
    }

    public function deliveryLocations(): \Illuminate\Database\Eloquent\Relations\HasMany
    {
        return $this->hasMany(OutletDeliveryLocation::class)->orderBy('sort_order');
    }

    public function subscriptionPrices(): \Illuminate\Database\Eloquent\Relations\HasMany
    {
        return $this->hasMany(SubscriptionPrice::class);
    }
    /* ══════════════════════════════════════════════════════════════
       RELATIONS
       ══════════════════════════════════════════════════════════════ */

    /** Categories for this outlet's menu (website-facing). */
    public function menuCategories()
    {
        return $this->hasMany(MenuCategory::class)->orderBy('sort_order');
    }

    /** Menu items directly attached (legacy). */
    public function menuItems()
    {
        return $this->hasMany(MenuItem::class);
    }

    /** Orders placed at this outlet. */
    public function orders()
    {
        return $this->hasMany(Order::class);
    }

    /** Daily sheets for this outlet. */
    public function dailySheets()
    {
        return $this->hasMany(DailySheet::class);
    }

    /** Staff assigned to this outlet (chefs, bakers, drivers). */
    public function users()
    {
        return $this->hasMany(User::class);
    }

    /** Physical inventory items held at this outlet. */
    public function inventoryItems()
    {
        return $this->hasMany(InventoryItem::class);
    }

    /** The outlet this one shares inventory with. */
    public function inventoryOutlet()
    {
        return $this->belongsTo(Outlet::class, 'inventory_outlet_id');
    }

    /** Outlets that share this outlet's inventory. */
    public function mirrorOutlets()
    {
        return $this->hasMany(Outlet::class, 'inventory_outlet_id');
    }

    /** Hostels belonging to this outlet (if the outlet runs accommodation). */
    public function hostels()
    {
        return $this->hasMany(Hostel::class);
    }

    /* ══════════════════════════════════════════════════════════════
       ACCESSORS
       ══════════════════════════════════════════════════════════════ */

    /**
     * Resolve which outlet_id to read/write inventory against.
     * If this outlet shares inventory, returns the owner's id.
     * Otherwise returns its own id.
     */
    public function getEffectiveInventoryOutletIdAttribute(): int
    {
        return (int) ($this->inventory_outlet_id ?? $this->id);
    }

    /**
     * Friendly display name for the outlet type.
     */
    public function getTypeLabelAttribute(): string
    {
        return [
            'restaurant' => 'Restaurant',
            'cafe'       => 'Café',
            'bakery'     => 'Bakery',
            'cafeteria'  => 'Cafeteria',
            'hostel'     => 'Hostel',
            'car_hire'   => 'Car Hire',
        ][$this->type] ?? ucfirst((string) $this->type);
    }

    /**
     * Is this outlet a food & drink venue (should show on the public menu site)?
     */
    public function getIsFoodOutletAttribute(): bool
    {
        return in_array($this->type, ['restaurant', 'cafe', 'bakery', 'cafeteria'], true);
    }

    /* ══════════════════════════════════════════════════════════════
       SCOPES
       ══════════════════════════════════════════════════════════════ */

    /** Only published outlets. */
    public function scopePublished($q)
    {
        return $q->where('is_published', true);
    }

    /** Only food & drink outlets (restaurants, cafés, bakeries). */
    public function scopeFood($q)
    {
        return $q->whereIn('type', ['restaurant', 'cafe', 'bakery', 'cafeteria']);
    }

    /** Only active outlets. */
    public function scopeActive($q)
    {
        return $q->where('is_active', true);
    }
}