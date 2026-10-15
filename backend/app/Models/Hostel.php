<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Hostel extends Model
{
    protected $fillable = [
        'name', 'gender', 'is_active', 'outlet_id',
        'slug', 'tagline', 'description', 'long_description', 'hero_image',
        'amenities', 'included_items', 'house_rules', 'nearby_places',
        'meta_title', 'meta_description', 'is_featured', 'sort_order',
    ];

    protected $casts = [
        'is_active'       => 'boolean',
        'is_featured'     => 'boolean',
        'amenities'       => 'array',
        'included_items'  => 'array',
        'house_rules'     => 'array',
        'nearby_places'   => 'array',
    ];

    public function images()
    {
        return $this->hasMany(HostelImage::class)->orderBy('sort_order');
    }

    public function rooms()  { return $this->hasMany(Room::class); }
    public function outlet() { return $this->belongsTo(Outlet::class); }
}