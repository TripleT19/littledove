<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Invoice extends Model
{
    protected $fillable = [
        'invoice_number', 'bill_to', 'attention', 'address', 'phone',
        'invoice_date', 'total', 'amount_paid', 'balance',
        'status', 'notes', 'created_by',
    ];

    protected $casts = [
        'invoice_date' => 'date',
        'total'        => 'decimal:2',
        'amount_paid'  => 'decimal:2',
        'balance'      => 'decimal:2',
    ];

    public function items()    { return $this->hasMany(InvoiceItem::class); }
    public function payments() { return $this->hasMany(InvoicePayment::class)->orderByDesc('payment_date'); }
    public function creator()  { return $this->belongsTo(User::class, 'created_by'); }

    /**
     * Recompute amount_paid and balance from payments.
     */
    public function syncTotals(): void
    {
        $paid = $this->payments()->sum('amount');
        $this->amount_paid = $paid;
        $this->balance     = max(0, (float) $this->total - (float) $paid);
        $this->save();
    }
}