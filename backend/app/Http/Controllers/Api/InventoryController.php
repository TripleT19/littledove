<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\InventoryActivityLog;
use App\Models\InventoryItem;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class InventoryController extends Controller
{
    public function index(Request $request)
    {
        $query = InventoryItem::with('outlet');

        if ($request->filled('outlet_id')) {
            $query->where('outlet_id', $request->integer('outlet_id'));
        }

        return $query->orderBy('name')->get()->map(fn ($i) => array_merge($i->toArray(), [
            'total_portions' => $i->total_portions,
            'portion_label'  => $i->portion_label,
        ]));
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'outlet_id'         => ['required', 'exists:outlets,id'],
            'name'              => ['required', 'string', 'max:255'],
            'unit'              => ['required', 'string', 'max:20'],
            'portions_per_unit' => ['nullable', 'numeric', 'min:0'],
            'portion_unit'      => ['nullable', 'string', 'max:30'],
            'quantity'          => ['required', 'numeric', 'min:0'],
            'reorder_level'     => ['required', 'numeric', 'min:0'],
            'unit_cost'         => ['required', 'numeric', 'min:0'],
        ]);

        return DB::transaction(function () use ($data, $request) {
            $item = InventoryItem::create($data);

            InventoryActivityLog::create([
                'inventory_item_id' => $item->id,
                'item_name'         => $item->name,
                'outlet_id'         => $item->outlet_id,
                'user_id'           => $request->user()->id,
                'action'            => 'created',
                'old_quantity'      => 0,
                'new_quantity'      => (float) $item->quantity,
                'changes'           => [
                    'unit'              => $item->unit,
                    'quantity'          => (float) $item->quantity,
                    'unit_cost'         => (float) $item->unit_cost,
                    'reorder_level'     => (float) $item->reorder_level,
                    'portions_per_unit' => $item->portions_per_unit,
                ],
            ]);

            return $item->load('outlet');
        });
    }

    public function update(Request $request, InventoryItem $inventoryItem)
    {
        $data = $request->validate([
            'name'              => ['sometimes', 'string', 'max:255'],
            'unit'              => ['sometimes', 'string', 'max:20'],
            'portions_per_unit' => ['sometimes', 'nullable', 'numeric', 'min:0'],
            'portion_unit'      => ['sometimes', 'nullable', 'string', 'max:30'],
            'quantity'          => ['sometimes', 'numeric', 'min:0'],
            'reorder_level'     => ['sometimes', 'numeric', 'min:0'],
            'unit_cost'         => ['sometimes', 'numeric', 'min:0'],
        ]);

        return DB::transaction(function () use ($data, $inventoryItem, $request) {
            $before = $inventoryItem->only([
                'name', 'unit', 'portions_per_unit', 'portion_unit',
                'quantity', 'reorder_level', 'unit_cost',
            ]);

            $inventoryItem->update($data);

            /* Only log if something actually changed */
            $after = $inventoryItem->fresh()->only(array_keys($data));

            $changes = [];
            foreach ($data as $key => $newVal) {
                $oldVal = $before[$key] ?? null;
                if ((string) $oldVal !== (string) $newVal) {
                    $changes[$key] = ['from' => $oldVal, 'to' => $newVal];
                }
            }

            if (!empty($changes)) {
                InventoryActivityLog::create([
                    'inventory_item_id' => $inventoryItem->id,
                    'item_name'         => $inventoryItem->name,
                    'outlet_id'         => $inventoryItem->outlet_id,
                    'user_id'           => $request->user()->id,
                    'action'            => 'updated',
                    'old_quantity'      => (float) ($before['quantity'] ?? 0),
                    'new_quantity'      => (float) $inventoryItem->quantity,
                    'changes'           => $changes,
                ]);
            }

            return $inventoryItem->fresh()->load('outlet');
        });
    }

    public function adjust(Request $request, InventoryItem $inventoryItem)
    {
        $data = $request->validate([
            'delta'  => ['required', 'numeric'],
            'reason' => ['nullable', 'string', 'max:255'],
        ]);

        return DB::transaction(function () use ($data, $inventoryItem, $request) {
            $oldQty = (float) $inventoryItem->quantity;
            $delta  = (float) $data['delta'];
            $newQty = max(0, $oldQty + $delta);

            $inventoryItem->quantity = $newQty;
            $inventoryItem->save();

            InventoryActivityLog::create([
                'inventory_item_id' => $inventoryItem->id,
                'item_name'         => $inventoryItem->name,
                'outlet_id'         => $inventoryItem->outlet_id,
                'user_id'           => $request->user()->id,
                'action'            => 'adjusted',
                'delta'             => $delta,
                'old_quantity'      => $oldQty,
                'new_quantity'      => $newQty,
                'reason'            => $data['reason'] ?? null,
            ]);

            return $inventoryItem->fresh();
        });
    }

    public function destroy(Request $request, InventoryItem $inventoryItem)
    {
        return DB::transaction(function () use ($inventoryItem, $request) {
            InventoryActivityLog::create([
                'inventory_item_id' => null, // will be nulled by FK on delete
                'item_name'         => $inventoryItem->name,
                'outlet_id'         => $inventoryItem->outlet_id,
                'user_id'           => $request->user()->id,
                'action'            => 'deleted',
                'old_quantity'      => (float) $inventoryItem->quantity,
                'new_quantity'      => 0,
            ]);

            $inventoryItem->delete();

            return response()->json(['message' => 'Inventory item deleted']);
        });
    }

    /* ══════════════════════════════════════════════════════════════
       ACTIVITY LOG — for the Reports page
       Optional filters: ?from= & ?to= & ?action= & ?outlet_id= & ?user_id=
       ══════════════════════════════════════════════════════════════ */
    public function activity(Request $request)
    {
        $query = InventoryActivityLog::with(['user', 'outlet'])
            ->orderByDesc('created_at');

        if ($request->filled('from')) {
            $query->whereDate('created_at', '>=', $request->date('from'));
        }
        if ($request->filled('to')) {
            $query->whereDate('created_at', '<=', $request->date('to'));
        }
        if ($request->filled('action')) {
            $query->where('action', $request->string('action'));
        }
        if ($request->filled('outlet_id')) {
            $query->where('outlet_id', $request->integer('outlet_id'));
        }
        if ($request->filled('user_id')) {
            $query->where('user_id', $request->integer('user_id'));
        }

        return $query->limit(500)->get()->map(fn ($log) => [
            'id'         => $log->id,
            'item_name'  => $log->item_name,
            'action'     => $log->action,
            'delta'      => $log->delta !== null ? (float) $log->delta : null,
            'old_qty'    => $log->old_quantity !== null ? (float) $log->old_quantity : null,
            'new_qty'    => $log->new_quantity !== null ? (float) $log->new_quantity : null,
            'changes'    => $log->changes,
            'reason'     => $log->reason,
            'created_at' => $log->created_at,
            'user'       => $log->user ? [
                'id'        => $log->user->id,
                'full_name' => $log->user->full_name,
                'role'      => $log->user->role,
            ] : null,
            'outlet'     => $log->outlet ? [
                'id'   => $log->outlet->id,
                'name' => $log->outlet->name,
            ] : null,
        ]);
    }
}