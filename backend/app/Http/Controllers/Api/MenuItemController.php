<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\InventoryItem;
use App\Models\MenuItem;
use Illuminate\Http\Request;

class MenuItemController extends Controller
{
    public function index(Request $request)
    {
        $query = MenuItem::with(['outlet', 'inventoryItem']);

        if ($request->filled('outlet_id')) {
            $query->where('outlet_id', $request->integer('outlet_id'));
        }

        return $query->get()->map(fn (MenuItem $m) => $this->serialize($m));
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'inventory_item_id' => ['required', 'exists:inventory_items,id'],
            'price'             => ['required', 'numeric', 'min:0'],
            'is_available'      => ['boolean'],
        ]);

        $inv = InventoryItem::findOrFail($data['inventory_item_id']);

        // Enforce 1 menu item per inventory item per outlet
        $existing = MenuItem::where('outlet_id', $inv->outlet_id)
            ->where('inventory_item_id', $inv->id)
            ->first();

        if ($existing) {
            return response()->json([
                'error' => 'A menu item already exists for this inventory item.',
            ], 422);
        }

        $menu = MenuItem::create([
            'outlet_id'         => $inv->outlet_id,
            'inventory_item_id' => $inv->id,
            'price'             => $data['price'],
            'is_available'      => $data['is_available'] ?? true,
        ]);

        return response()->json($this->serialize($menu->load(['outlet', 'inventoryItem'])), 201);
    }

    public function update(Request $request, MenuItem $menuItem)
    {
        $data = $request->validate([
            'price'        => ['sometimes', 'numeric', 'min:0'],
            'is_available' => ['sometimes', 'boolean'],
        ]);

        $menuItem->update($data);

        return $this->serialize($menuItem->fresh()->load(['outlet', 'inventoryItem']));
    }

    public function destroy(MenuItem $menuItem)
    {
        $menuItem->delete();
        return response()->json(['message' => 'Menu item deleted']);
    }

    /** Shape the response the frontend expects. */
    private function serialize(MenuItem $m): array
    {
        $inv = $m->inventoryItem;

        return [
            'id'                 => $m->id,
            'outlet_id'          => $m->outlet_id,
            'outlet'             => $m->outlet?->only(['id', 'name', 'type']),
            'inventory_item_id'  => $m->inventory_item_id,
            'name'               => $inv?->name,
            'unit'               => $inv?->unit,
            'portion_unit'       => $inv?->portion_label,
            'portions_per_unit'  => (float) ($inv?->portions_per_unit ?: 1),
            'stock_quantity'     => (float) ($inv?->quantity ?? 0),
            'total_portions'     => $inv?->total_portions ?? 0,
            'price'              => (float) $m->price,
            'cost_price'         => $m->cost_per_portion,
            'is_available'       => (bool) $m->is_available,
        ];
    }
}