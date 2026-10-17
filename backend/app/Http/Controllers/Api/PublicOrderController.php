<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\MenuItem;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Outlet;
use App\Services\NotificationService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class PublicOrderController extends Controller
{
    private const FOOD_TYPES = ['restaurant', 'cafe', 'cafeteria'];
    private const PAYMENT_WINDOW_MINUTES = 30;

    public function store(Request $request)
    {
        $data = $request->validate([
            'outlet_id'            => ['required', 'exists:outlets,id'],
            'order_type'           => ['required', 'in:takeaway,dine_in,delivery'],
            'pickup_time'          => ['nullable', 'date'],
            'fulfillment_type'     => ['nullable', 'in:takeaway_box,own_container'],
            'delivery_location_id' => ['nullable', 'exists:outlet_delivery_locations,id'],

            'customer_name'        => ['required', 'string', 'min:2', 'max:150'],
            'customer_email'       => ['required', 'email', 'max:255'],
            'customer_phone'       => ['required', 'string', 'min:7', 'max:40'],
            'notes'                => ['nullable', 'string', 'max:1000'],

            'items'                => ['required', 'array', 'min:1', 'max:50'],
            'items.*.menu_item_id' => ['required', 'exists:menu_items,id'],
            'items.*.quantity'     => ['required', 'integer', 'min:1', 'max:50'],
            'items.*.notes'        => ['nullable', 'string', 'max:300'],
        ], [
            'customer_name.required'  => 'Your full name is required.',
            'customer_name.min'       => 'Please enter your full name.',
            'customer_phone.required' => 'A phone number is required so we can reach you.',
            'customer_phone.min'      => 'Please enter a valid phone number.',
        ]);

        $outlet = Outlet::with('deliveryLocations')
            ->where('id', $data['outlet_id'])
            ->where('is_published', true)
            ->whereIn('type', self::FOOD_TYPES)
            ->firstOrFail();

        $orderType    = $data['order_type'];
        $requiresTime = in_array($orderType, ['takeaway', 'delivery'], true);

        if ($requiresTime) {
            if (empty($data['pickup_time'])) {
                return response()->json([
                    'error' => $orderType === 'delivery'
                        ? 'Please select a delivery time.'
                        : 'Please select a time to collect your order.',
                ], 422);
            }

            try {
                $pickup = \Carbon\Carbon::parse($data['pickup_time']);
                if ($pickup->lt(now()->addMinutes(15))) {
                    return response()->json([
                        'error' => 'The time must be at least 15 minutes from now.',
                    ], 422);
                }
            } catch (\Throwable) {
                return response()->json(['error' => 'Invalid collection time.'], 422);
            }
        }

        $fulfilType  = $data['fulfillment_type'] ?? null;
        $deliveryLoc = null;
        $deliveryFee = 0.0;
        $boxFee      = 0.0;

        if (in_array($orderType, ['takeaway', 'delivery'], true)) {
            if (!$fulfilType) {
                return response()->json([
                    'error' => 'Please choose how you will receive your food (takeaway box or own container).',
                ], 422);
            }
            if ($fulfilType === 'takeaway_box') {
                $boxFee = (float) ($outlet->takeaway_box_fee ?? 0);
            } elseif ($fulfilType === 'own_container' && !$outlet->allow_own_container) {
                return response()->json([
                    'error' => 'This outlet does not allow bringing your own container.',
                ], 422);
            }
        }

        if ($orderType === 'delivery') {
            if (!$outlet->delivery_enabled) {
                return response()->json(['error' => 'Delivery is not available at this outlet.'], 422);
            }
            if (empty($data['delivery_location_id'])) {
                return response()->json(['error' => 'Please select a delivery location.'], 422);
            }
            $deliveryLoc = $outlet->deliveryLocations
                ->firstWhere('id', (int) $data['delivery_location_id']);

            if (!$deliveryLoc || !$deliveryLoc->is_active) {
                return response()->json(['error' => 'Invalid delivery location.'], 422);
            }
            $deliveryFee = (float) $deliveryLoc->fee;
        }

        $menuIds = collect($data['items'])->pluck('menu_item_id')->unique()->values();
        $menuMap = MenuItem::whereIn('id', $menuIds)
            ->where('outlet_id', $outlet->id)
            ->where('is_available', true)
            ->get()
            ->keyBy('id');

        if ($menuMap->count() !== $menuIds->count()) {
            return response()->json([
                'error' => 'One or more items are unavailable or do not belong to this outlet.',
            ], 422);
        }

        $order = DB::transaction(function () use (
            $data, $outlet, $menuMap, $request,
            $orderType, $fulfilType, $deliveryLoc, $deliveryFee, $boxFee
        ) {
            $subtotal = 0.0;
            $lines    = [];

            foreach ($data['items'] as $row) {
                $menu = $menuMap->get($row['menu_item_id']);
                $qty  = (int) $row['quantity'];
                $line = round((float) $menu->price * $qty, 2);

                $lines[] = [
                    'menu_item_id'  => $menu->id,
                    'name_snapshot' => $menu->name,
                    'quantity'      => $qty,
                    'unit_price'    => (float) $menu->price,
                    'subtotal'      => $line,
                    'notes'         => $row['notes'] ?? null,
                ];
                $subtotal += $line;
            }

            $grandTotal = round($subtotal + $deliveryFee + $boxFee, 2);

            $order = Order::create([
                'order_no'               => Order::generateOrderNo(),
                'access_token'           => Order::generateAccessToken(),
                'user_id'                => optional($request->user())->id,
                'outlet_id'              => $outlet->id,
                'customer_name'          => trim($data['customer_name']),
                'customer_email'         => strtolower(trim($data['customer_email'])),
                'customer_phone'         => trim($data['customer_phone']),
                'order_type'             => $orderType,
                'pickup_time'            => $data['pickup_time'] ?? null,
                'fulfillment_type'       => $fulfilType,
                'delivery_location_id'   => $deliveryLoc?->id,
                'delivery_location_name' => $deliveryLoc?->name,
                'delivery_fee'           => $deliveryFee,
                'takeaway_box_fee'       => $boxFee,
                'notes'                  => $data['notes'] ?? null,
                'status'                 => Order::STATUS_PENDING,
                'payment_status'         => Order::PAYMENT_UNPAID,
                'subtotal'               => round($subtotal, 2),
                'total'                  => $grandTotal,
                'payment_currency'       => config('services.paychangu.currency', 'MWK'),
                'payment_due_at'         => now()->addMinutes(self::PAYMENT_WINDOW_MINUTES),
            ]);

            foreach ($lines as $line) {
                OrderItem::create(['order_id' => $order->id] + $line);
            }

            return $order;
        });

        $order->load('items', 'outlet');

        /* ★ Notify kitchen staff + admins of the new order */
        try {
            NotificationService::notifyNewOrder($order);
        } catch (\Throwable $e) {
            Log::warning('New order notification failed', [
                'order_id' => $order->id,
                'error'    => $e->getMessage(),
            ]);
        }

        return response()->json($this->serialize($order), 201);
    }

    public function lookup(Request $request)
    {
        $data = $request->validate([
            'email'    => ['required', 'email'],
            'order_no' => ['required', 'string', 'min:4', 'max:20'],
        ]);

        $order = Order::with(['items', 'outlet'])
            ->where('customer_email', strtolower(trim($data['email'])))
            ->where('order_no', strtoupper(trim($data['order_no'])))
            ->first();

        if (!$order) {
            return response()->json(['error' => 'No order found for that email + code.'], 404);
        }

        return response()->json($this->serialize($order));
    }

    public function showByToken(string $token)
    {
        $order = Order::with(['items', 'outlet'])->where('access_token', $token)->first();
        if (!$order) {
            return response()->json(['error' => 'This order link is invalid or has expired.'], 404);
        }
        return response()->json($this->serialize($order));
    }

    private function serialize(Order $order): array
    {
        return [
            'id'             => $order->id,
            'order_no'       => $order->order_no,
            'access_token'   => $order->access_token,
            'status'         => $order->status,
            'payment_status' => $order->payment_status,
            'is_expired'     => $order->isExpired(),
            'order_type'     => $order->order_type,

            'pickup_time'            => $order->pickup_time?->toIso8601String(),
            'fulfillment_type'       => $order->fulfillment_type,
            'delivery_location_id'   => $order->delivery_location_id,
            'delivery_location_name' => $order->delivery_location_name,
            'delivery_fee'           => (float) ($order->delivery_fee ?? 0),
            'takeaway_box_fee'       => (float) ($order->takeaway_box_fee ?? 0),

            'notes' => $order->notes,

            'customer' => [
                'name'  => $order->customer_name,
                'email' => $order->customer_email,
                'phone' => $order->customer_phone,
            ],
            'outlet' => $order->outlet ? [
                'id'     => $order->outlet->id,
                'name'   => $order->outlet->name,
                'slug'   => $order->outlet->slug,
                'type'   => $order->outlet->type,
                'campus' => $order->outlet->campus,
                'phone'  => $order->outlet->phone,
            ] : null,

            'items' => $order->items->map(fn ($i) => [
                'id'           => $i->id,
                'menu_item_id' => $i->menu_item_id,
                'name'         => $i->name_snapshot,
                'quantity'     => $i->quantity,
                'unit_price'   => (float) $i->unit_price,
                'subtotal'     => (float) $i->subtotal,
                'notes'        => $i->notes,
            ])->values()->all(),

            'subtotal'            => (float) $order->subtotal,
            'total'               => (float) $order->total,
            'currency'            => $order->payment_currency,
            'payment_amount'      => $order->payment_amount ? (float) $order->payment_amount : null,
            'payment_reference'   => $order->payment_reference,
            'payment_due_at'      => $order->payment_due_at?->toIso8601String(),
            'payment_confirmed_at'=> $order->payment_confirmed_at?->toIso8601String(),
            'taken_at'            => $order->taken_at?->toIso8601String(),
            'preparing_at'        => $order->preparing_at?->toIso8601String(),
            'ready_at'            => $order->ready_at?->toIso8601String(),
            'completed_at'        => $order->completed_at?->toIso8601String(),
            'cancelled_at'        => $order->cancelled_at?->toIso8601String(),
            'cancellation_reason' => $order->cancellation_reason,
            'created_at'          => $order->created_at?->toIso8601String(),
        ];
    }
}