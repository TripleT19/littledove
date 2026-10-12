<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class InvoiceItem extends Model
{
    protected $fillable = [
        'invoice_id', 'user_id', 'description', 'additional_description',
        'unit_type', 'quantity_months', 'unit_price', 'total',
    ];

    protected $casts = [
        'unit_price'      => 'decimal:2',
        'total'           => 'decimal:2',
        'quantity_months' => 'integer',
    ];

    public function invoice() { return $this->belongsTo(Invoice::class); }
    public function user()    { return $this->belongsTo(User::class); }
}