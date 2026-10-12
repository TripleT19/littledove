<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class SubscriptionPrice extends Model
{
    protected $fillable = ['outlet_id', 'meal_type', 'monthly_rate', 'is_active'];

    /* ★ The critical fix — force types so comparisons work */
    protected $casts = [
        'outlet_id'    => 'integer',
        'monthly_rate' => 'decimal:2',
        'is_active'    => 'boolean',
    ];

    public function outlet()
    {
        return $this->belongsTo(Outlet::class);
    }
}