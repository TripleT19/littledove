<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Order;
use App\Services\NotificationService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;

class OrderManagementController extends Controller
{
    private const STAFF_ROLES = ['chef', 'baker', 'manager', 'coo', 'admin'];

    public function index(Request $request)
    {
        $user  = $request->user();
        $query = Order::with(['items', 'outlet', 'takenBy'])->orderByDesc('created_at');

        if (in_array($user->role, ['chef', 'baker'], true)) {
            $query->where('outlet_id', $user->outlet_id);
        }
        if ($request->filled('status')) {
            $query->where('status', $request->input('status'));
        }
        if ($request->filled('outlet_id')) {
            $query->where('outlet_id', (int) $request->input('outlet_id'));
        }

        return $query->limit(200)->get()->map(fn (Order $o) => $this->serialize($o));
    }

    public function lookup(Request $request)
    {
        $request->validate(['code' => ['required', 'string', 'min:4', 'max:20']]);

        $user = $request->user();
        if (!in_array($user->role, self::STAFF_ROLES, true)) {
            return response()->json(['error' => 'You do not have permission to look up orders.'], 403);
        }

        $order = Order::with(['items', 'outlet', 'takenBy'])
            ->where('order_no', strtoupper(trim($request->input('code'))))
            ->first();

        if (!$order) {
            return response()->json(['error' => 'No order found with that code.'], 404);
        }

        if (in_array($user->role, ['chef', 'baker'], true)
            && (int) $user->outlet_id !== (int) $order->outlet_id) {
            return response()->json(['error' => 'That order belongs to a different outlet.'], 403);
        }

        return response()->json($this->serialize($order));
    }

    public function claim(Request $request, Order $order)
    {
        $user = $request->user();
        if (!in_array($user->role, self::STAFF_ROLES, true)) {
            return response()->json(['error' => 'Forbidden.'], 403);
        }
        if (in_array($user->role, ['chef', 'baker'], true)
            && (int) $user->outlet_id !== (int) $order->outlet_id) {
            return response()->json(['error' => 'That order belongs to a different outlet.'], 403);
        }

        if (!$order->isPaid()) {
            return response()->json(['error' => 'Order is not paid yet.'], 422);
        }
        if (!in_array($order->status, [Order::STATUS_PAID, Order::STATUS_TAKEN], true)) {
            return response()->json(['error' => "Order is already '{$order->status}'."], 422);
        }

        $wasStatus = $order->status;

        if ($order->status === Order::STATUS_PAID) {
            $order->update([
                'status'   => Order::STATUS_TAKEN,
                'taken_at' => now(),
                'taken_by' => $user->id,
            ]);
        }

        /* ★ Notify customer that their order has been accepted */
        if ($wasStatus !== Order::STATUS_TAKEN) {
            try {
                NotificationService::notifyOrderStatusChanged(
                    $order->fresh(),
                    $wasStatus,
                    Order::STATUS_TAKEN,
                    $user->id,
                );
            } catch (\Throwable $e) {
                Log::warning('Order claim notification failed', [
                    'order_id' => $order->id,
                    'error'    => $e->getMessage(),
                ]);
            }
        }

        return response()->json($this->serialize($order->fresh()->load(['items', 'outlet', 'takenBy'])));
    }

    public function updateStatus(Request $request, Order $order)
    {
        $data = $request->validate([
            'status' => ['required', 'in:preparing,ready,completed,cancelled'],
            'reason' => ['nullable', 'string', 'max:500'],
        ]);

        $user = $request->user();
        if (!in_array($user->role, self::STAFF_ROLES, true)) {
            return response()->json(['error' => 'Forbidden.'], 403);
        }
        if (in_array($user->role, ['chef', 'baker'], true)
            && (int) $user->outlet_id !== (int) $order->outlet_id) {
            return response()->json(['error' => 'That order belongs to a different outlet.'], 403);
        }

        $allowed = [
            Order::STATUS_TAKEN     => [Order::STATUS_PREPARING, Order::STATUS_CANCELLED],
            Order::STATUS_PREPARING => [Order::STATUS_READY,     Order::STATUS_CANCELLED],
            Order::STATUS_READY     => [Order::STATUS_COMPLETED, Order::STATUS_CANCELLED],
        ];

        if (!in_array($data['status'], $allowed[$order->status] ?? [], true)) {
            return response()->json(['error' => "Cannot move from '{$order->status}' to '{$data['status']}'."], 422);
        }

        $previous = $order->status;

        $updates = ['status' => $data['status']];
        match ($data['status']) {
            Order::STATUS_PREPARING => $updates['preparing_at'] = now(),
            Order::STATUS_READY     => $updates['ready_at']     = now(),
            Order::STATUS_COMPLETED => $updates['completed_at'] = now(),
            Order::STATUS_CANCELLED => $updates['cancelled_at'] = now(),
        };
        if ($data['status'] === Order::STATUS_CANCELLED && !empty($data['reason'])) {
            $updates['cancellation_reason'] = $data['reason'];
        }

        $order->update($updates);

        /* ★ Notify customer of status change; admin sees cancellations */
        try {
            NotificationService::notifyOrderStatusChanged(
                $order->fresh(),
                $previous,
                $data['status'],
                $user->id,
            );
        } catch (\Throwable $e) {
            Log::warning('Order status notification failed', [
                'order_id' => $order->id,
                'error'    => $e->getMessage(),
            ]);
        }

        return response()->json($this->serialize($order->fresh()->load(['items', 'outlet', 'takenBy'])));
    }

    private function serialize(Order $order): array
    {
        return [
            'id'             => $order->id,
            'order_no'       => $order->order_no,
            'status'         => $order->status,
            'payment_status' => $order->payment_status,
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
                'id'   => $order->outlet->id,
                'name' => $order->outlet->name,
                'slug' => $order->outlet->slug,
            ] : null,

            'items' => $order->items->map(fn ($i) => [
                'name'       => $i->name_snapshot,
                'quantity'   => $i->quantity,
                'unit_price' => (float) $i->unit_price,
                'subtotal'   => (float) $i->subtotal,
                'notes'      => $i->notes,
            ])->values()->all(),

            'subtotal'            => (float) $order->subtotal,
            'total'               => (float) $order->total,
            'currency'            => $order->payment_currency,
            'payment_confirmed_at'=> $order->payment_confirmed_at?->toIso8601String(),
            'taken_at'            => $order->taken_at?->toIso8601String(),
            'taken_by'            => $order->takenBy ? [
                'id'   => $order->takenBy->id,
                'name' => $order->takenBy->name,
            ] : null,
            'preparing_at'        => $order->preparing_at?->toIso8601String(),
            'ready_at'            => $order->ready_at?->toIso8601String(),
            'completed_at'        => $order->completed_at?->toIso8601String(),
            'cancelled_at'        => $order->cancelled_at?->toIso8601String(),
            'cancellation_reason' => $order->cancellation_reason,
            'created_at'          => $order->created_at?->toIso8601String(),
        ];
    }
}