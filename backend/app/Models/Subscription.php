<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Subscription extends Model
{
    protected $fillable = [
        'user_id', 'outlet_id', 'plan_name', 'meal_type', 'months',
        'monthly_rate', 'start_date', 'end_date', 'amount_paid',
        'payment_method', 'payment_reference', 'recorded_by',
        'notes', 'status',
    ];

    protected $casts = [
        'start_date'   => 'date',
        'end_date'     => 'date',
        'amount_paid'  => 'decimal:2',
        'monthly_rate' => 'decimal:2',
        'months'       => 'integer',
    ];

    public function user()       { return $this->belongsTo(User::class); }
    public function outlet()     { return $this->belongsTo(Outlet::class); }
    public function recorder()   { return $this->belongsTo(User::class, 'recorded_by'); }

    public function getPlanLabelAttribute(): string
    {
        return match ($this->meal_type) {
            'breakfast'  => 'Breakfast',
            'half_meal'  => 'Half Meal (once a day)',
            'full_meal'  => 'Full Meal (twice a day)',
            'lunch'      => 'Lunch',
            'supper'     => 'Supper',
            'full_board' => 'Full Board',
            default      => ucfirst($this->meal_type),
        };
    }
}