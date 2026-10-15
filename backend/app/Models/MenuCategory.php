<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class MenuCategory extends Model
{
    protected $fillable = ['outlet_id', 'name', 'description', 'sort_order', 'is_visible'];
    protected $casts    = ['is_visible' => 'boolean', 'sort_order' => 'integer'];

    public function outlet()    { return $this->belongsTo(Outlet::class); }
    public function menuItems() { return $this->hasMany(MenuItem::class)->orderBy('sort_order'); }
}