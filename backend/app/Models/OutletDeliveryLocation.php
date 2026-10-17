<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class OutletDeliveryLocation extends Model
{
    protected $fillable = ['outlet_id', 'name', 'fee', 'is_active', 'sort_order'];

    protected $casts = [
        'fee'        => 'float',
        'is_active'  => 'boolean',
        'sort_order' => 'integer',
    ];

    public function outlet(): BelongsTo { return $this->belongsTo(Outlet::class); }
}