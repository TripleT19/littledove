<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;

class Order extends Model
{
    protected $fillable = [
        'order_no', 'access_token',
        'user_id', 'outlet_id',
        'customer_name', 'customer_email', 'customer_phone',
        'order_type', 'notes',
        'status', 'payment_status',
        'subtotal', 'total', 'payment_currency',
        'payment_reference', 'payment_gateway', 'payment_amount',
        'payment_payload', 'payment_confirmed_at', 'payment_due_at',
        'taken_at', 'taken_by', 'preparing_at', 'ready_at',
        'completed_at', 'cancelled_at', 'cancellation_reason',
        'pickup_time', 'fulfillment_type',
        'delivery_location_id', 'delivery_location_name',
        'delivery_fee', 'takeaway_box_fee',
    ];

    protected $casts = [
        'payment_payload'       => 'array',
        'payment_confirmed_at'  => 'datetime',
        'payment_due_at'        => 'datetime',
        'taken_at'              => 'datetime',
        'preparing_at'          => 'datetime',
        'ready_at'              => 'datetime',
        'completed_at'          => 'datetime',
        'cancelled_at'          => 'datetime',
        'subtotal'              => 'float',
        'total'                 => 'float',
        'payment_amount'        => 'float',
        'pickup_time'   => 'datetime',
        'delivery_fee'  => 'float',
        'takeaway_box_fee' => 'float',
    ];

    public const STATUS_PENDING    = 'pending';
    public const STATUS_PAID       = 'paid';
    public const STATUS_TAKEN      = 'taken';
    public const STATUS_PREPARING  = 'preparing';
    public const STATUS_READY      = 'ready';
    public const STATUS_COMPLETED  = 'completed';
    public const STATUS_CANCELLED  = 'cancelled';

    public const PAYMENT_UNPAID    = 'unpaid';
    public const PAYMENT_PAID      = 'paid';
    public const PAYMENT_FAILED    = 'failed';
    public const PAYMENT_REFUNDED  = 'refunded';

    /* ── Relationships ─────────────────────────────────── */
    public function items(): HasMany       { return $this->hasMany(OrderItem::class); }
    public function outlet(): BelongsTo    { return $this->belongsTo(Outlet::class); }
    public function user(): BelongsTo      { return $this->belongsTo(User::class); }
    public function takenBy(): BelongsTo   { return $this->belongsTo(User::class, 'taken_by'); }

    /* ── Codes ─────────────────────────────────────────── */
    public static function generateOrderNo(): string
    {
        do {
            $no = 'ORD-' . Str::upper(Str::random(6));
        } while (self::where('order_no', $no)->exists());

        return $no;
    }

    public static function generateAccessToken(): string
    {
        return Str::random(48);
    }

    /* ── State helpers ─────────────────────────────────── */
    public function isPaid(): bool      { return $this->payment_status === self::PAYMENT_PAID; }
    public function isPending(): bool   { return $this->status === self::STATUS_PENDING; }
    public function isExpired(): bool
    {
        return $this->status === self::STATUS_PENDING
            && $this->payment_due_at
            && $this->payment_due_at->isPast();
    }
    public function isOpen(): bool
    {
        return in_array($this->status, [
            self::STATUS_PAID, self::STATUS_TAKEN,
            self::STATUS_PREPARING, self::STATUS_READY,
        ], true);
    }

    /** Total = items + add-ons (delivery + packaging) */
    public function grandTotal(): float
    {
        return round(
            (float) $this->subtotal
            + (float) $this->delivery_fee
            + (float) $this->takeaway_box_fee,
            2,
        );
    }
}