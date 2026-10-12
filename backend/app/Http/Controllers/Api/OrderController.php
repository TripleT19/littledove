<?php
namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\MenuItem;
use App\Models\Order;
use App\Models\OrderItem;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class OrderController extends Controller
{
    public function index(Request $request)
    {
        $user = $request->user();
        $query = Order::with(['items.menuItem', 'outlet', 'user'])->orderByDesc('created_at');

        if ($user->role === 'customer') {
            $query->where('user_id', $user->id);
        }
        if (in_array($user->role, ['chef', 'baker'])) {
            $query->where('outlet_id', $user->outlet_id);
        }

        return $query->get();
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'outlet_id'  => 'required|exists:outlets,id',
            'order_type' => 'in:takeaway,dine_in,delivery',
            'items'      => 'required|array|min:1',
            'items.*.menu_item_id' => 'required|exists:menu_items,id',
            'items.*.qty'          => 'required|integer|min:1',
            'notes'      => 'nullable|string',
        ]);

        return DB::transaction(function () use ($data, $request) {
            $order = Order::create([
                'order_no'   => Order::generateOrderNo(),
                'user_id'    => $request->user()->id,
                'outlet_id'  => $data['outlet_id'],
                'order_type' => $data['order_type'] ?? 'takeaway',
                'status'     => 'pending',
                'notes'      => $data['notes'] ?? null,
            ]);

            $total = 0;
            foreach ($data['items'] as $line) {
                $menu = MenuItem::findOrFail($line['menu_item_id']);
                $subtotal = $menu->price * $line['qty'];
                OrderItem::create([
                    'order_id'     => $order->id,
                    'menu_item_id' => $menu->id,
                    'quantity'     => $line['qty'],
                    'unit_price'   => $menu->price,
                    'subtotal'     => $subtotal,
                ]);
                $total += $subtotal;
            }
            $order->update(['total' => $total]);

            return response()->json($order->load('items.menuItem'), 201);
        });
    }

    public function updateStatus(Request $request, Order $order)
    {
        $data = $request->validate([
            'status' => 'required|in:pending,preparing,ready,completed,cancelled',
        ]);
        $order->update(['status' => $data['status']]);
        return $order->fresh()->load('items.menuItem');
    }
}