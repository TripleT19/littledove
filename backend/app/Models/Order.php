<?php
namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Order extends Model
{
    protected $fillable = [
        'order_no', 'user_id', 'outlet_id', 'order_type',
        'status', 'payment_status', 'total', 'notes',
    ];
    protected $casts = ['total' => 'decimal:2'];

    public function items()  { return $this->hasMany(OrderItem::class); }
    public function user()   { return $this->belongsTo(User::class); }
    public function outlet() { return $this->belongsTo(Outlet::class); }

    public static function generateOrderNo(): string
    {
        return 'ORD-' . strtoupper(uniqid());
    }
}