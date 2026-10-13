<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\DailySheet;
use App\Models\DailySheetItem;
use App\Models\InventoryItem;
use App\Models\MenuItem;
use App\Models\Outlet;
use App\Services\NotificationService;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class DailySheetController extends Controller
{
    /* ══════════════════════════════════════════════════════════════════
       ROLE HIERARCHY
       ══════════════════════════════════════════════════════════════════ */
    private const ROLE_LEVEL = [
        'customer' => 0,
        'driver'   => 1,
        'baker'    => 2,
        'chef'     => 2,
        'manager'  => 3,
        'coo'      => 4,
        'admin'    => 5,
    ];

    private function isReviewer(string $role): bool
    {
        return in_array($role, ['admin', 'coo', 'manager']);
    }

    private function isSeniorReviewer(string $role): bool
    {
        return in_array($role, ['admin', 'coo']);
    }

    /* ══════════════════════════════════════════════════════════════════
       LIST
       ══════════════════════════════════════════════════════════════════ */
    public function index(Request $request)
    {
        $query = DailySheet::with([
                'outlet', 'preparer', 'checker', 'approver',
                'escalator', 'escalatedTo', 'overrider',
            ])
            ->orderByDesc('sheet_date')->orderByDesc('id');

        $user = $request->user();

        if (in_array($user->role, ['chef', 'baker'])) {
            $query->where('outlet_id', $user->outlet_id);
        } elseif ($request->filled('outlet_id')) {
            $query->where('outlet_id', $request->integer('outlet_id'));
        }

        if ($request->filled('status')) {
            $query->where('status', $request->string('status'));
        }

        if ($request->boolean('escalated_only')) {
            $query->whereNotNull('escalated_at');
        }

        return $query->get()->map(fn ($s) => $this->serializeSheet($s));
    }

    /* ══════════════════════════════════════════════════════════════════
       OPENING
       ══════════════════════════════════════════════════════════════════ */
    public function opening(Request $request)
    {
        $data = $request->validate([
            'outlet_id' => ['required', 'exists:outlets,id'],
        ]);

        $outlet = Outlet::findOrFail($data['outlet_id']);
        $inventoryOutletId = $outlet->effective_inventory_outlet_id;

        $inventory = InventoryItem::where('outlet_id', $inventoryOutletId)
            ->orderBy('name')->get();

        $menuByInventory = MenuItem::where('outlet_id', $outlet->id)
            ->where('is_available', true)
            ->get()->keyBy('inventory_item_id');

        $items = $inventory->map(function (InventoryItem $inv) use ($menuByInventory) {
            $ratio = (float) ($inv->portions_per_unit ?: 1);
            $menu  = $menuByInventory->get($inv->id);

            return [
                'inventory_item_id' => $inv->id,
                'menu_item_id'      => $menu?->id,
                'name'              => $inv->name,
                'unit'              => $inv->unit,
                'portion_unit'      => $inv->portion_label,
                'portions_per_unit' => $ratio,
                'stock_qty'         => (float) $inv->quantity,
                'stock_portions'    => round((float) $inv->quantity * $ratio, 2),
                'price'             => (float) ($menu?->price ?? 0),
                'cost_price'        => $menu
                    ? $menu->cost_per_portion
                    : ($ratio > 0 ? round((float) $inv->unit_cost / $ratio, 2) : 0),
                'has_price'         => $menu !== null,
            ];
        })->values();

        return response()->json([
            'items'                 => $items,
            'inventory_outlet_id'   => $inventoryOutletId,
            'inventory_outlet_name' => Outlet::find($inventoryOutletId)?->name,
        ]);
    }

    /* ══════════════════════════════════════════════════════════════════
       STORE
       ══════════════════════════════════════════════════════════════════ */
    public function store(Request $request)
    {
        $data = $request->validate([
            'outlet_id'                 => ['required', 'exists:outlets,id'],
            'sheet_date'                => ['required', 'date'],
            'notes'                     => ['nullable', 'string'],
            'items'                     => ['required', 'array', 'min:1'],
            'items.*.inventory_item_id' => ['required', 'exists:inventory_items,id'],
            'items.*.taken_qty'         => ['required', 'numeric', 'min:0.01'],
        ]);

        $outlet = Outlet::findOrFail($data['outlet_id']);

        if (DailySheet::where('outlet_id', $data['outlet_id'])
            ->where('sheet_date', $data['sheet_date'])
            ->whereIn('status', ['open', 'submitted', 'approved'])
            ->exists()) {
            return response()->json([
                'error' => 'An active sheet already exists for this outlet and date.',
            ], 422);
        }

        $stillOpen = DailySheet::where('outlet_id', $data['outlet_id'])
            ->where('status', 'open')->first();
        if ($stillOpen) {
            return response()->json([
                'error' => 'Close the open sheet from '
                    . $stillOpen->sheet_date->toDateString() . ' first.',
            ], 422);
        }

        return DB::transaction(function () use ($data, $request, $outlet) {
            $sheet = DailySheet::create([
                'outlet_id'   => $outlet->id,
                'prepared_by' => $request->user()->id,
                'sheet_date'  => $data['sheet_date'],
                'status'      => 'open',
                'notes'       => $data['notes'] ?? null,
                'taken_at'    => now(),
            ]);

            foreach ($data['items'] as $line) {
                $inv  = InventoryItem::findOrFail($line['inventory_item_id']);
                $menu = MenuItem::where('outlet_id', $outlet->id)
                    ->where('inventory_item_id', $inv->id)->first();

                $ratio      = (float) ($inv->portions_per_unit ?: 1);
                $openingQty = (float) $inv->quantity;
                $takenQty   = (float) $line['taken_qty'];
                $storeBal   = max(0, $openingQty - $takenQty);

                DailySheetItem::create([
                    'daily_sheet_id'    => $sheet->id,
                    'menu_item_id'      => $menu?->id,
                    'inventory_item_id' => $inv->id,
                    'portions_per_unit' => $ratio,
                    'opening_qty'       => $openingQty,
                    'opening_portions'  => round($openingQty * $ratio, 2),
                    'taken_qty'         => $takenQty,
                    'taken_portions'    => round($takenQty * $ratio, 2),
                    'used_qty'          => 0,
                    'used_portions'     => 0,
                    'left_qty'          => 0,
                    'left_portions'     => 0,
                    'balance_qty'       => $storeBal,
                    'balance_portions'  => round($storeBal * $ratio, 2),
                    'unit_price'        => (float) ($menu?->price ?? 0),
                    'unit_cost'         => $menu
                        ? $menu->cost_per_portion
                        : ($ratio > 0 ? round((float) $inv->unit_cost / $ratio, 2) : 0),
                ]);

                $inv->quantity = $storeBal;
                $inv->save();
            }

            $sheet->load('items');
            $sheet->recalculate();

            return response()->json(
                $this->serializeSheet($sheet->fresh()->load($this->relations())),
                201
            );
        });
    }

    /* ══════════════════════════════════════════════════════════════════
       UPDATE
       ══════════════════════════════════════════════════════════════════ */
    public function update(Request $request, DailySheet $dailySheet)
    {
        if ($dailySheet->status !== 'open') {
            return response()->json([
                'error' => 'Only open sheets can be edited. Current status: ' . $dailySheet->status,
            ], 422);
        }

        $data = $request->validate([
            'notes'                     => ['nullable', 'string'],
            'items'                     => ['required', 'array', 'min:1'],
            'items.*.inventory_item_id' => ['required', 'exists:inventory_items,id'],
            'items.*.taken_qty'         => ['required', 'numeric', 'min:0.01'],
        ]);

        $existingIds = $dailySheet->items->pluck('inventory_item_id')
            ->filter()->map(fn ($v) => (int) $v)->unique()->values()->toArray();
        $requestIds = collect($data['items'])->pluck('inventory_item_id')
            ->map(fn ($v) => (int) $v)->unique()->values()->toArray();

        if (!empty(array_diff($requestIds, $existingIds))) {
            return response()->json([
                'error' => 'Cannot add new items while editing. Delete this sheet and create a new one if you need different items.',
            ], 422);
        }

        return DB::transaction(function () use ($data, $dailySheet) {
            foreach ($dailySheet->items as $old) {
                if ($old->inventory_item_id) {
                    $inv = InventoryItem::find($old->inventory_item_id);
                    if ($inv) {
                        $inv->quantity = (float) $inv->quantity + (float) $old->taken_qty;
                        $inv->save();
                    }
                }
            }
            $dailySheet->items()->delete();

            if (array_key_exists('notes', $data)) {
                $dailySheet->notes = $data['notes'];
                $dailySheet->save();
            }

            foreach ($data['items'] as $line) {
                $inv  = InventoryItem::findOrFail($line['inventory_item_id']);
                $menu = MenuItem::where('outlet_id', $dailySheet->outlet_id)
                    ->where('inventory_item_id', $inv->id)->first();

                $ratio      = (float) ($inv->portions_per_unit ?: 1);
                $openingQty = (float) $inv->quantity;
                $takenQty   = (float) $line['taken_qty'];
                $storeBal   = max(0, $openingQty - $takenQty);

                DailySheetItem::create([
                    'daily_sheet_id'    => $dailySheet->id,
                    'menu_item_id'      => $menu?->id,
                    'inventory_item_id' => $inv->id,
                    'portions_per_unit' => $ratio,
                    'opening_qty'       => $openingQty,
                    'opening_portions'  => round($openingQty * $ratio, 2),
                    'taken_qty'         => $takenQty,
                    'taken_portions'    => round($takenQty * $ratio, 2),
                    'used_qty'          => 0,
                    'used_portions'     => 0,
                    'left_qty'          => 0,
                    'left_portions'     => 0,
                    'balance_qty'       => $storeBal,
                    'balance_portions'  => round($storeBal * $ratio, 2),
                    'unit_price'        => (float) ($menu?->price ?? 0),
                    'unit_cost'         => $menu
                        ? $menu->cost_per_portion
                        : ($ratio > 0 ? round((float) $inv->unit_cost / $ratio, 2) : 0),
                ]);

                $inv->quantity = $storeBal;
                $inv->save();
            }

            $dailySheet->load('items');
            $dailySheet->recalculate();

            return $this->serializeSheet($dailySheet->fresh()->load($this->relations()));
        });
    }

    /* ══════════════════════════════════════════════════════════════════
       CLOSE — submit for approval → notify managers + COO + admin
       ══════════════════════════════════════════════════════════════════ */
    public function close(Request $request, DailySheet $dailySheet)
    {
        if ($dailySheet->status !== 'open') {
            return response()->json(['error' => 'Only open sheets can be closed.'], 422);
        }

        $data = $request->validate([
            'notes'            => ['nullable', 'string'],
            'items'            => ['required', 'array', 'min:1'],
            'items.*.id'       => ['required', 'integer', 'exists:daily_sheet_items,id'],
            'items.*.used_qty' => ['required', 'numeric', 'min:0'],
            'items.*.left_qty' => ['required', 'numeric', 'min:0'],
        ]);

        $itemIds = collect($data['items'])->pluck('id')->map(fn ($v) => (int) $v)->toArray();
        $sheetItems = DailySheetItem::where('daily_sheet_id', (int) $dailySheet->id)
            ->whereIn('id', $itemIds)->get()->keyBy('id');

        if ($sheetItems->count() !== count($itemIds)) {
            return response()->json(['error' => 'Some items do not belong to this sheet.'], 422);
        }

        $mismatches = [];
        foreach ($data['items'] as $line) {
            $item = $sheetItems->get((int) $line['id']);
            if (!$item) continue;
            $takenQty = (float) $item->taken_qty;
            $usedQty  = (float) $line['used_qty'];
            $leftQty  = (float) $line['left_qty'];
            if (abs($takenQty - ($usedQty + $leftQty)) > 0.01) {
                $inv = $item->inventoryItem;
                $mismatches[] = sprintf(
                    '%s: taken %.2f %s, used + left = %.2f %s',
                    $inv?->name ?? 'item',
                    $takenQty, $inv?->unit ?? '',
                    $usedQty + $leftQty, $inv?->unit ?? ''
                );
            }
        }

        if (!empty($mismatches)) {
            return response()->json([
                'error'      => 'Balance check failed: ' . implode(' · ', $mismatches),
                'mismatches' => $mismatches,
            ], 422);
        }

        return DB::transaction(function () use ($data, $dailySheet, $sheetItems, $request) {
            foreach ($data['items'] as $line) {
                $item = $sheetItems->get((int) $line['id']);
                if (!$item) continue;
                $usedQty = (float) $line['used_qty'];
                $leftQty = (float) $line['left_qty'];
                $ratio   = (float) $item->portions_per_unit;

                $item->used_qty         = $usedQty;
                $item->used_portions    = round($usedQty * $ratio, 2);
                $item->left_qty         = $leftQty;
                $item->left_portions    = round($leftQty * $ratio, 2);
                $item->balance_qty      = round((float) $item->opening_qty - $usedQty, 2);
                $item->balance_portions = round($item->balance_qty * $ratio, 2);
                $item->save();

                if ($leftQty > 0 && $item->inventory_item_id) {
                    $inv = InventoryItem::find($item->inventory_item_id);
                    if ($inv) {
                        $inv->quantity = (float) $inv->quantity + $leftQty;
                        $inv->save();
                    }
                }
            }

            if (array_key_exists('notes', $data)) {
                $dailySheet->notes = $data['notes'];
            }
            $dailySheet->status    = 'submitted';
            $dailySheet->closed_at = now();
            $dailySheet->save();

            $dailySheet->load('items');
            $dailySheet->recalculate();

            $fresh = $dailySheet->fresh()->load($this->relations());

            /* ★ Notify managers of this outlet + COO + admin */
            try {
                NotificationService::notifyManagersForOutlet(
                    (int) $fresh->outlet_id,
                    'sheet.submitted',
                    'Daily sheet awaiting approval',
                    sprintf(
                        '%s · %s',
                        $fresh->outlet?->name ?? 'Outlet',
                        optional($fresh->sheet_date)->format('d M Y') ?? ''
                    ),
                    '/daily-sheets',
                    ['sheet_id' => $fresh->id, 'outlet_id' => $fresh->outlet_id],
                    $request->user()?->id
                );
            } catch (\Throwable $e) {
                Log::warning('Sheet submitted notification failed: ' . $e->getMessage());
            }

            return $this->serializeSheet($fresh);
        });
    }

    /* ══════════════════════════════════════════════════════════════════
       REOPEN
       ══════════════════════════════════════════════════════════════════ */
    public function reopen(Request $request, DailySheet $dailySheet)
    {
        $user = $request->user();

        if (in_array($user->role, ['chef', 'baker'])) {
            if ($dailySheet->prepared_by !== $user->id) {
                return response()->json(['error' => 'You can only reopen your own sheets.'], 403);
            }
        } elseif ($user->role === 'manager') {
            if ($dailySheet->outlet_id !== $user->outlet_id) {
                return response()->json(['error' => 'Not authorized for this outlet.'], 403);
            }
        } elseif (!$this->isSeniorReviewer($user->role)) {
            return response()->json(['error' => 'Not authorized.'], 403);
        }

        if ($dailySheet->status !== 'rejected') {
            return response()->json(['error' => 'Only rejected sheets can be reopened.'], 422);
        }

        return DB::transaction(function () use ($dailySheet) {
            foreach ($dailySheet->items as $item) {
                if ($item->inventory_item_id && (float) $item->left_qty > 0) {
                    $inv = InventoryItem::find($item->inventory_item_id);
                    if ($inv) {
                        $inv->quantity = max(0, (float) $inv->quantity - (float) $item->left_qty);
                        $inv->save();
                    }
                }
                $item->used_qty         = 0;
                $item->used_portions    = 0;
                $item->left_qty         = 0;
                $item->left_portions    = 0;
                $item->balance_qty      = round((float) $item->opening_qty - (float) $item->taken_qty, 2);
                $item->balance_portions = round($item->balance_qty * (float) $item->portions_per_unit, 2);
                $item->save();
            }

            $dailySheet->status             = 'open';
            $dailySheet->manager_notes      = null;
            $dailySheet->checked_by         = null;
            $dailySheet->checked_at         = null;
            $dailySheet->approved_by        = null;
            $dailySheet->approved_at        = null;
            $dailySheet->closed_at          = null;
            $dailySheet->escalated_to       = null;
            $dailySheet->escalated_by       = null;
            $dailySheet->escalated_at       = null;
            $dailySheet->escalation_reason  = null;
            $dailySheet->overridden_by      = null;
            $dailySheet->overridden_at      = null;
            $dailySheet->override_notes     = null;
            $dailySheet->save();

            $dailySheet->load('items');
            $dailySheet->recalculate();

            return $this->serializeSheet($dailySheet->fresh()->load($this->relations()));
        });
    }

    public function show(DailySheet $dailySheet)
    {
        return $this->serializeSheet($dailySheet->load($this->relations()));
    }

    /* ══════════════════════════════════════════════════════════════════
       CHECK
       ══════════════════════════════════════════════════════════════════ */
    public function check(Request $request, DailySheet $dailySheet)
    {
        $user = $request->user();
        if (!$this->isReviewer($user->role)) {
            return response()->json(['error' => 'Not authorized.'], 403);
        }

        $dailySheet->checked_by = $user->id;
        $dailySheet->checked_at = Carbon::now();
        $dailySheet->save();

        return $this->serializeSheet($dailySheet->fresh()->load($this->relations()));
    }

    /* ══════════════════════════════════════════════════════════════════
       REJECT → notify the preparer
       ══════════════════════════════════════════════════════════════════ */
    public function reject(Request $request, DailySheet $dailySheet)
    {
        $user = $request->user();
        if (!$this->isReviewer($user->role)) {
            return response()->json(['error' => 'Not authorized.'], 403);
        }
        if ($dailySheet->status === 'approved') {
            return response()->json(['error' => 'Approved sheets cannot be rejected.'], 422);
        }
        if ($dailySheet->status === 'open') {
            return response()->json(['error' => 'Close the day first before requesting changes.'], 422);
        }

        $data = $request->validate(['manager_notes' => ['required', 'string', 'min:3']]);

        $dailySheet->status        = 'rejected';
        $dailySheet->manager_notes = $data['manager_notes'];
        $dailySheet->checked_by    = $user->id;
        $dailySheet->checked_at    = Carbon::now();
        $dailySheet->approved_by   = null;
        $dailySheet->approved_at   = null;
        $dailySheet->save();

        $fresh = $dailySheet->fresh()->load($this->relations());

        /* ★ Notify preparer */
        try {
            if ($fresh->prepared_by && (int) $fresh->prepared_by !== (int) $user->id) {
                NotificationService::send(
                    (int) $fresh->prepared_by,
                    'sheet.rejected',
                    'Daily sheet returned for changes',
                    sprintf(
                        '%s · %s — %s',
                        $fresh->outlet?->name ?? 'Outlet',
                        optional($fresh->sheet_date)->format('d M Y') ?? '',
                        $data['manager_notes']
                    ),
                    '/daily-sheets',
                    ['sheet_id' => $fresh->id, 'reason' => $data['manager_notes']]
                );
            }
        } catch (\Throwable $e) {
            Log::warning('Sheet rejected notification failed: ' . $e->getMessage());
        }

        return $this->serializeSheet($fresh);
    }

    /* ══════════════════════════════════════════════════════════════════
       APPROVE → notify preparer
       ══════════════════════════════════════════════════════════════════ */
    public function approve(Request $request, DailySheet $dailySheet)
    {
        $user = $request->user();
        if (!$this->isReviewer($user->role)) {
            return response()->json(['error' => 'Not authorized.'], 403);
        }
        if ($dailySheet->status === 'approved') {
            return response()->json(['error' => 'Already approved.'], 422);
        }
        if ($dailySheet->status === 'open') {
            return response()->json(['error' => 'Close the day first before approving.'], 422);
        }

        $isOverride = $this->isSeniorReviewer($user->role)
            && $dailySheet->status === 'rejected';

        $dailySheet->status      = 'approved';
        $dailySheet->approved_by = $user->id;
        $dailySheet->approved_at = Carbon::now();
        if (!$dailySheet->checked_by) {
            $dailySheet->checked_by = $user->id;
            $dailySheet->checked_at = Carbon::now();
        }
        if ($isOverride) {
            $dailySheet->overridden_by = $user->id;
            $dailySheet->overridden_at = Carbon::now();
        }
        $dailySheet->save();

        $fresh = $dailySheet->fresh()->load($this->relations());

        /* ★ Notify preparer */
        try {
            if ($fresh->prepared_by && (int) $fresh->prepared_by !== (int) $user->id) {
                NotificationService::send(
                    (int) $fresh->prepared_by,
                    'sheet.approved',
                    'Daily sheet approved',
                    sprintf(
                        '%s · %s',
                        $fresh->outlet?->name ?? 'Outlet',
                        optional($fresh->sheet_date)->format('d M Y') ?? ''
                    ),
                    '/daily-sheets',
                    ['sheet_id' => $fresh->id]
                );
            }
        } catch (\Throwable $e) {
            Log::warning('Sheet approved notification failed: ' . $e->getMessage());
        }

        return $this->serializeSheet($fresh);
    }

    /* ══════════════════════════════════════════════════════════════════
       ESCALATE → notify COO / Admin
       ══════════════════════════════════════════════════════════════════ */
    public function escalate(Request $request, DailySheet $dailySheet)
    {
        $user = $request->user();

        if (!in_array($user->role, ['chef', 'baker'])) {
            return response()->json(['error' => 'Only chefs and bakers can escalate.'], 403);
        }
        if ($dailySheet->prepared_by !== $user->id) {
            return response()->json(['error' => 'You can only escalate your own sheets.'], 403);
        }
        if ($dailySheet->status !== 'rejected') {
            return response()->json(['error' => 'Only rejected sheets can be escalated.'], 422);
        }
        if ($dailySheet->escalated_at) {
            return response()->json(['error' => 'This sheet is already escalated to the COO.'], 422);
        }

        $data = $request->validate([
            'reason' => ['required', 'string', 'min:5'],
        ]);

        $dailySheet->escalated_by      = $user->id;
        $dailySheet->escalated_at      = Carbon::now();
        $dailySheet->escalation_reason = $data['reason'];
        $dailySheet->save();

        $fresh = $dailySheet->fresh()->load($this->relations());

        /* ★ Notify COO + Admin */
        try {
            NotificationService::notifyRoles(
                ['admin', 'coo'],
                'sheet.escalated',
                'Daily sheet escalated to COO',
                sprintf(
                    '%s escalated %s · %s — %s',
                    $user->full_name,
                    $fresh->outlet?->name ?? 'Outlet',
                    optional($fresh->sheet_date)->format('d M Y') ?? '',
                    $data['reason']
                ),
                '/daily-sheets',
                ['sheet_id' => $fresh->id, 'escalated_by' => $user->id, 'reason' => $data['reason']],
                $user->id
            );
        } catch (\Throwable $e) {
            Log::warning('Sheet escalated notification failed: ' . $e->getMessage());
        }

        return $this->serializeSheet($fresh);
    }

    /* ══════════════════════════════════════════════════════════════════
       OVERRIDE
       ══════════════════════════════════════════════════════════════════ */
    public function override(Request $request, DailySheet $dailySheet)
    {
        $user = $request->user();
        if (!$this->isSeniorReviewer($user->role)) {
            return response()->json(['error' => 'Only COO or Admin can override a manager decision.'], 403);
        }
        if ($dailySheet->status === 'open') {
            return response()->json(['error' => 'Close the day first.'], 422);
        }
        if ($dailySheet->status === 'approved') {
            return response()->json(['error' => 'Already approved.'], 422);
        }

        $data = $request->validate([
            'decision' => ['required', 'in:approved,rejected'],
            'notes'    => ['required', 'string', 'min:5'],
        ]);

        $dailySheet->status         = $data['decision'];
        $dailySheet->override_notes = $data['notes'];
        $dailySheet->overridden_by  = $user->id;
        $dailySheet->overridden_at  = Carbon::now();
        $dailySheet->checked_by     = $user->id;
        $dailySheet->checked_at     = Carbon::now();

        if ($data['decision'] === 'approved') {
            $dailySheet->approved_by = $user->id;
            $dailySheet->approved_at = Carbon::now();
        } else {
            $dailySheet->approved_by   = null;
            $dailySheet->approved_at   = null;
            $dailySheet->manager_notes = $data['notes'];
        }

        $dailySheet->save();

        $fresh = $dailySheet->fresh()->load($this->relations());

        /* ★ Notify preparer of the override decision */
        try {
            if ($fresh->prepared_by && (int) $fresh->prepared_by !== (int) $user->id) {
                NotificationService::send(
                    (int) $fresh->prepared_by,
                    $data['decision'] === 'approved' ? 'sheet.approved' : 'sheet.rejected',
                    $data['decision'] === 'approved'
                        ? 'Daily sheet approved (override)'
                        : 'Daily sheet returned (override)',
                    sprintf(
                        '%s · %s — %s',
                        $fresh->outlet?->name ?? 'Outlet',
                        optional($fresh->sheet_date)->format('d M Y') ?? '',
                        $data['notes']
                    ),
                    '/daily-sheets',
                    ['sheet_id' => $fresh->id, 'override' => true]
                );
            }
        } catch (\Throwable $e) {
            Log::warning('Sheet override notification failed: ' . $e->getMessage());
        }

        return $this->serializeSheet($fresh);
    }

    /* ══════════════════════════════════════════════════════════════════
       DELETE
       ══════════════════════════════════════════════════════════════════ */
    public function destroy(DailySheet $dailySheet)
    {
        if ($dailySheet->status === 'approved') {
            return response()->json(['error' => 'Approved sheets cannot be deleted.'], 422);
        }

        DB::transaction(function () use ($dailySheet) {
            foreach ($dailySheet->items as $item) {
                if ($item->inventory_item_id) {
                    $inv = InventoryItem::find($item->inventory_item_id);
                    if ($inv) {
                        $inv->quantity = (float) $inv->quantity
                                       + (float) $item->taken_qty
                                       - (float) $item->left_qty;
                        $inv->quantity = max(0, $inv->quantity);
                        $inv->save();
                    }
                }
            }
            $dailySheet->items()->delete();
            $dailySheet->delete();
        });

        return response()->json(['message' => 'Daily sheet deleted']);
    }

    /* ══════════════════════════════════════════════════════════════════
       HELPERS
       ══════════════════════════════════════════════════════════════════ */
    private function relations(): array
    {
        return [
            'items.inventoryItem',
            'items.menuItem',
            'outlet', 'preparer', 'checker', 'approver',
            'escalator', 'escalatedTo', 'overrider',
        ];
    }

    private function serializeSheet(DailySheet $sheet): array
    {
        return [
            'id'                  => $sheet->id,
            'sheet_date'          => $sheet->sheet_date?->toDateString(),
            'status'              => $sheet->status,
            'notes'               => $sheet->notes,
            'manager_notes'       => $sheet->manager_notes,
            'override_notes'      => $sheet->override_notes,
            'escalation_reason'   => $sheet->escalation_reason,
            'total_taken_value'   => (float) $sheet->total_taken_value,
            'total_revenue'       => (float) $sheet->total_revenue,
            'total_cost'          => (float) $sheet->total_cost,
            'total_balance_value' => (float) $sheet->total_balance_value,
            'taken_at'            => $sheet->taken_at,
            'closed_at'           => $sheet->closed_at,
            'checked_at'          => $sheet->checked_at,
            'approved_at'         => $sheet->approved_at,
            'escalated_at'        => $sheet->escalated_at,
            'overridden_at'       => $sheet->overridden_at,
            'outlet' => $sheet->outlet
                ? ['id' => $sheet->outlet->id, 'name' => $sheet->outlet->name]
                : null,
            'preparer'     => $this->userShape($sheet->preparer),
            'checker'      => $this->userShape($sheet->checker),
            'approver'     => $this->userShape($sheet->approver),
            'escalator'    => $this->userShape($sheet->escalator),
            'escalated_to' => $this->userShape($sheet->escalatedTo),
            'overrider'    => $this->userShape($sheet->overrider),
            'items' => $sheet->items->map(function (DailySheetItem $it) {
                $inv = $it->inventoryItem;
                return [
                    'id'                => $it->id,
                    'menu_item_id'      => $it->menu_item_id,
                    'inventory_item_id' => $it->inventory_item_id,
                    'name'              => $inv?->name,
                    'unit'              => $inv?->unit,
                    'portion_unit'      => $inv?->portion_label,
                    'portions_per_unit' => (float) $it->portions_per_unit,
                    'opening_qty'       => (float) $it->opening_qty,
                    'opening_portions'  => (float) $it->opening_portions,
                    'taken_qty'         => (float) $it->taken_qty,
                    'taken_portions'    => (float) $it->taken_portions,
                    'used_qty'          => (float) $it->used_qty,
                    'used_portions'     => (float) $it->used_portions,
                    'left_qty'          => (float) $it->left_qty,
                    'left_portions'     => (float) $it->left_portions,
                    'balance_qty'       => (float) $it->balance_qty,
                    'balance_portions'  => (float) $it->balance_portions,
                    'unit_price'        => (float) $it->unit_price,
                    'unit_cost'         => (float) $it->unit_cost,
                    'taken_value'       => (float) $it->taken_portions * (float) $it->unit_price,
                    'revenue'           => (float) $it->used_portions * (float) $it->unit_price,
                    'left_value'        => (float) $it->left_portions * (float) $it->unit_price,
                ];
            }),
        ];
    }

    private function userShape(?object $user): ?array
    {
        if (!$user) return null;
        return [
            'id'        => $user->id,
            'full_name' => $user->full_name,
            'role'      => $user->role,
        ];
    }
}