<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Expense;
use App\Models\Outlet;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class ExpenseController extends Controller
{
    /* ══════════════════════════════════════════════════════════════════
       CATEGORY CATALOG
       ══════════════════════════════════════════════════════════════════ */
    public const CATEGORIES = [
        'food'          => 'Food & Ingredients',
        'beverages'     => 'Beverages',
        'utilities'     => 'Utilities (water, electricity)',
        'rent'          => 'Rent',
        'salaries'      => 'Salaries & Wages',
        'transport'     => 'Transport & Fuel',
        'maintenance'   => 'Repairs & Maintenance',
        'supplies'      => 'Supplies & Stationery',
        'marketing'     => 'Marketing',
        'licenses'      => 'Licenses & Permits',
        'bank_charges'  => 'Bank Charges',
        'miscellaneous' => 'Miscellaneous',
    ];

    /* ══════════════════════════════════════════════════════════════════
       LIST
       ─────────────────────────────────────────────────────────────────
       Filters: ?outlet_id= ?category= ?status= ?from= ?to= ?search=
       ══════════════════════════════════════════════════════════════════ */
    public function index(Request $request)
    {
        $query = Expense::with(['outlet', 'recorder', 'approver'])
            ->orderByDesc('expense_date')
            ->orderByDesc('id');

        if ($request->filled('outlet_id')) {
            $query->where('outlet_id', $request->integer('outlet_id'));
        }
        if ($request->filled('category')) {
            $query->where('category', $request->string('category'));
        }
        if ($request->filled('status')) {
            $query->where('status', $request->string('status'));
        }
        if ($request->filled('from')) {
            $query->where('expense_date', '>=', $request->date('from'));
        }
        if ($request->filled('to')) {
            $query->where('expense_date', '<=', $request->date('to'));
        }
        if ($request->boolean('recurring_only')) {
            $query->where('is_recurring', true);
        }
        if ($request->filled('search')) {
            $s = $request->string('search')->toString();
            $query->where(function ($q) use ($s) {
                $q->where('description', 'like', "%{$s}%")
                  ->orWhere('vendor', 'like', "%{$s}%")
                  ->orWhere('reference', 'like', "%{$s}%")
                  ->orWhere('receipt_number', 'like', "%{$s}%");
            });
        }

        return $query->limit(500)->get()->map(fn ($e) => $this->serialize($e));
    }

    /* ══════════════════════════════════════════════════════════════════
       META — categories + outlets for form dropdowns
       ══════════════════════════════════════════════════════════════════ */
    public function meta()
    {
        $outlets = Outlet::where('is_active', true)
            ->orderBy('name')
            ->get(['id', 'name', 'type', 'campus']);

        return response()->json([
            'categories' => collect(self::CATEGORIES)
                ->map(fn ($label, $key) => ['key' => $key, 'label' => $label])
                ->values(),
            'outlets'    => $outlets,
        ]);
    }

    /* ══════════════════════════════════════════════════════════════════
       STATS — aggregates for the current filter scope
       ══════════════════════════════════════════════════════════════════ */
    public function stats(Request $request)
    {
        $base = Expense::query();

        if ($request->filled('outlet_id')) $base->where('outlet_id', $request->integer('outlet_id'));
        if ($request->filled('from'))      $base->where('expense_date', '>=', $request->date('from'));
        if ($request->filled('to'))        $base->where('expense_date', '<=', $request->date('to'));

        $total     = (clone $base)->where('status', 'approved')->sum('amount');
        $pending   = (clone $base)->where('status', 'pending')->sum('amount');
        $thisMonth = (clone $base)
            ->where('status', 'approved')
            ->whereBetween('expense_date', [
                now()->startOfMonth()->toDateString(),
                now()->endOfMonth()->toDateString(),
            ])
            ->sum('amount');

        $byCategory = (clone $base)
            ->where('status', 'approved')
            ->selectRaw('category, SUM(amount) as total')
            ->groupBy('category')
            ->orderByDesc('total')
            ->limit(8)
            ->get()
            ->map(fn ($r) => [
                'category' => $r->category,
                'label'    => self::CATEGORIES[$r->category] ?? $r->category,
                'total'    => (float) $r->total,
            ]);

        $byOutlet = (clone $base)
            ->where('status', 'approved')
            ->selectRaw('outlet_id, SUM(amount) as total')
            ->groupBy('outlet_id')
            ->with('outlet:id,name')
            ->get()
            ->map(fn ($r) => [
                'outlet_id'   => $r->outlet_id,
                'outlet_name' => $r->outlet?->name,
                'total'       => (float) $r->total,
            ]);

        return response()->json([
            'total'       => (float) $total,
            'pending'     => (float) $pending,
            'this_month'  => (float) $thisMonth,
            'by_category' => $byCategory,
            'by_outlet'   => $byOutlet,
        ]);
    }

    /* ══════════════════════════════════════════════════════════════════
       STORE — single expense
       ══════════════════════════════════════════════════════════════════ */
    public function store(Request $request)
    {
        $data = $request->validate([
            'outlet_id'      => ['required', 'exists:outlets,id'],
            'expense_date'   => ['required', 'date'],
            'category'       => ['required', 'string', 'max:60'],
            'vendor'         => ['nullable', 'string', 'max:255'],
            'description'    => ['required', 'string', 'max:500'],
            'amount'         => ['required', 'numeric', 'min:0.01'],
            'payment_method' => ['required', 'in:cash,mobile_money,bank,voucher'],
            'reference'      => ['nullable', 'string', 'max:100'],
            'receipt_number' => ['nullable', 'string', 'max:100'],
            'is_recurring'   => ['boolean'],
            'notes'          => ['nullable', 'string', 'max:1000'],
            'status'         => ['sometimes', 'in:pending,approved'],
        ]);

        $user = $request->user();
        $autoApprove = in_array($user->role, ['admin', 'coo', 'manager']);

        $data['recorded_by'] = $user->id;
        $data['status']      = $autoApprove ? ($data['status'] ?? 'approved') : 'pending';
        $data['is_recurring'] = (bool) ($data['is_recurring'] ?? false);

        if ($data['status'] === 'approved') {
            $data['approved_by'] = $user->id;
            $data['approved_at'] = now();
        }

        $expense = Expense::create($data);

        return response()->json(
            $this->serialize($expense->load(['outlet', 'recorder', 'approver'])),
            201
        );
    }

    /* ══════════════════════════════════════════════════════════════════
       BULK STORE — record multiple expenses in one request
       ─────────────────────────────────────────────────────────────────
       Body:
         outlet_id, expense_date, payment_method, is_recurring (shared)
         rows: [
           { category, vendor, description, amount, reference },
           ...
         ]
       ══════════════════════════════════════════════════════════════════ */
    public function bulkStore(Request $request)
    {
        $data = $request->validate([
            'outlet_id'          => ['required', 'exists:outlets,id'],
            'expense_date'       => ['required', 'date'],
            'payment_method'     => ['required', 'in:cash,mobile_money,bank,voucher'],
            'is_recurring'       => ['boolean'],
            'rows'               => ['required', 'array', 'min:1', 'max:50'],
            'rows.*.category'    => ['required', 'string', 'max:60'],
            'rows.*.vendor'      => ['nullable', 'string', 'max:255'],
            'rows.*.description' => ['required', 'string', 'max:500'],
            'rows.*.amount'      => ['required', 'numeric', 'min:0.01'],
            'rows.*.reference'   => ['nullable', 'string', 'max:100'],
        ]);

        $user        = $request->user();
        $autoApprove = in_array($user->role, ['admin', 'coo', 'manager']);

        return DB::transaction(function () use ($data, $user, $autoApprove) {
            $created = [];
            $failed  = [];

            foreach ($data['rows'] as $row) {
                try {
                    $expense = Expense::create([
                        'outlet_id'      => $data['outlet_id'],
                        'recorded_by'    => $user->id,
                        'expense_date'   => $data['expense_date'],
                        'category'       => $row['category'],
                        'vendor'         => $row['vendor'] ?? null,
                        'description'    => $row['description'],
                        'amount'         => $row['amount'],
                        'payment_method' => $data['payment_method'],
                        'reference'      => $row['reference'] ?? null,
                        'is_recurring'   => (bool) ($data['is_recurring'] ?? false),
                        'status'         => $autoApprove ? 'approved' : 'pending',
                        'approved_by'    => $autoApprove ? $user->id : null,
                        'approved_at'    => $autoApprove ? now() : null,
                    ]);

                    $created[] = $this->serialize(
                        $expense->load(['outlet', 'recorder', 'approver'])
                    );
                } catch (\Throwable $e) {
                    $failed[] = [
                        'description' => $row['description'],
                        'reason'      => $e->getMessage(),
                    ];
                }
            }

            return response()->json([
                'message' => count($created) . ' expense(s) recorded',
                'created' => $created,
                'failed'  => $failed,
            ], 201);
        });
    }

    /* ══════════════════════════════════════════════════════════════════
       UPDATE
       ══════════════════════════════════════════════════════════════════ */
    public function update(Request $request, Expense $expense)
    {
        if ($expense->status === 'approved'
            && !in_array($request->user()->role, ['admin', 'coo'])) {
            return response()->json([
                'error' => 'Approved expenses can only be edited by COO or Admin.',
            ], 422);
        }

        $data = $request->validate([
            'outlet_id'      => ['sometimes', 'exists:outlets,id'],
            'expense_date'   => ['sometimes', 'date'],
            'category'       => ['sometimes', 'string', 'max:60'],
            'vendor'         => ['sometimes', 'nullable', 'string', 'max:255'],
            'description'    => ['sometimes', 'string', 'max:500'],
            'amount'         => ['sometimes', 'numeric', 'min:0.01'],
            'payment_method' => ['sometimes', 'in:cash,mobile_money,bank,voucher'],
            'reference'      => ['sometimes', 'nullable', 'string', 'max:100'],
            'receipt_number' => ['sometimes', 'nullable', 'string', 'max:100'],
            'is_recurring'   => ['sometimes', 'boolean'],
            'notes'          => ['sometimes', 'nullable', 'string', 'max:1000'],
        ]);

        $expense->update($data);

        return $this->serialize(
            $expense->fresh()->load(['outlet', 'recorder', 'approver'])
        );
    }

    /* ══════════════════════════════════════════════════════════════════
       APPROVE / REJECT
       ══════════════════════════════════════════════════════════════════ */
    public function approve(Request $request, Expense $expense)
    {
        if (!in_array($request->user()->role, ['admin', 'coo', 'manager'])) {
            return response()->json(['error' => 'Not authorized.'], 403);
        }
        if ($expense->status === 'approved') {
            return response()->json(['error' => 'Already approved.'], 422);
        }

        $expense->update([
            'status'           => 'approved',
            'approved_by'      => $request->user()->id,
            'approved_at'      => now(),
            'rejection_reason' => null,
        ]);

        return $this->serialize(
            $expense->fresh()->load(['outlet', 'recorder', 'approver'])
        );
    }

    public function reject(Request $request, Expense $expense)
    {
        if (!in_array($request->user()->role, ['admin', 'coo', 'manager'])) {
            return response()->json(['error' => 'Not authorized.'], 403);
        }
        if ($expense->status === 'approved') {
            return response()->json(['error' => 'Approved expenses cannot be rejected.'], 422);
        }

        $data = $request->validate([
            'reason' => ['required', 'string', 'min:3'],
        ]);

        $expense->update([
            'status'           => 'rejected',
            'approved_by'      => $request->user()->id,
            'approved_at'      => now(),
            'rejection_reason' => $data['reason'],
        ]);

        return $this->serialize(
            $expense->fresh()->load(['outlet', 'recorder', 'approver'])
        );
    }

    /* ══════════════════════════════════════════════════════════════════
       LOG OCCURRENCE — record the next instance of a recurring expense
       ══════════════════════════════════════════════════════════════════ */
    public function logOccurrence(Request $request, Expense $expense)
    {
        if (!$expense->is_recurring) {
            return response()->json([
                'error' => 'This expense is not marked as recurring.',
            ], 422);
        }

        $data = $request->validate([
            'amount'         => ['required', 'numeric', 'min:0.01'],
            'expense_date'   => ['required', 'date'],
            'reference'      => ['nullable', 'string', 'max:100'],
            'receipt_number' => ['nullable', 'string', 'max:100'],
            'notes'          => ['nullable', 'string', 'max:1000'],
        ]);

        $user        = $request->user();
        $autoApprove = in_array($user->role, ['admin', 'coo', 'manager']);
        $parentId    = $expense->recurring_parent_id ?? $expense->id;

        return DB::transaction(function () use ($data, $expense, $user, $autoApprove, $parentId) {
            $new = Expense::create([
                'outlet_id'           => $expense->outlet_id,
                'recorded_by'         => $user->id,
                'expense_date'        => $data['expense_date'],
                'category'            => $expense->category,
                'vendor'              => $expense->vendor,
                'description'         => $expense->description,
                'amount'              => $data['amount'],
                'payment_method'      => $expense->payment_method,
                'reference'           => $data['reference'] ?? null,
                'receipt_number'      => $data['receipt_number'] ?? null,
                'notes'               => $data['notes'] ?? null,
                'status'              => $autoApprove ? 'approved' : 'pending',
                'approved_by'         => $autoApprove ? $user->id : null,
                'approved_at'         => $autoApprove ? now() : null,
                'is_recurring'        => true,
                'recurring_parent_id' => $parentId,
            ]);

            return response()->json(
                $this->serialize($new->load(['outlet', 'recorder', 'approver'])),
                201
            );
        });
    }

    /* ══════════════════════════════════════════════════════════════════
       DELETE
       ══════════════════════════════════════════════════════════════════ */
    public function destroy(Request $request, Expense $expense)
    {
        if ($expense->status === 'approved'
            && !in_array($request->user()->role, ['admin', 'coo'])) {
            return response()->json([
                'error' => 'Approved expenses can only be deleted by COO or Admin.',
            ], 422);
        }

        $expense->delete();

        return response()->json(['message' => 'Expense deleted']);
    }

    /* ══════════════════════════════════════════════════════════════════
       BULK DELETE
       ══════════════════════════════════════════════════════════════════ */
    public function bulkDestroy(Request $request)
    {
        $data = $request->validate([
            'ids'   => ['required', 'array', 'min:1'],
            'ids.*' => ['integer', 'exists:expenses,id'],
        ]);

        $user = $request->user();

        $blocked = Expense::whereIn('id', $data['ids'])
            ->where('status', 'approved')
            ->when(!in_array($user->role, ['admin', 'coo']), fn ($q) => $q)
            ->pluck('id')
            ->toArray();

        $deletable = array_diff($data['ids'], $blocked);
        Expense::whereIn('id', $deletable)->delete();

        return response()->json([
            'message' => count($deletable) . ' deleted · ' . count($blocked) . ' blocked (approved)',
            'deleted' => count($deletable),
            'blocked' => count($blocked),
        ]);
    }

    /* ══════════════════════════════════════════════════════════════════
       SERIALIZER
       ══════════════════════════════════════════════════════════════════ */
    private function serialize(Expense $e): array
    {
        return [
            'id'                  => $e->id,
            'expense_date'        => $e->expense_date?->toDateString(),
            'category'            => $e->category,
            'category_label'      => self::CATEGORIES[$e->category] ?? $e->category,
            'vendor'              => $e->vendor,
            'description'         => $e->description,
            'amount'              => (float) $e->amount,
            'payment_method'      => $e->payment_method,
            'reference'           => $e->reference,
            'receipt_number'      => $e->receipt_number,
            'status'              => $e->status,
            'rejection_reason'    => $e->rejection_reason,
            'notes'               => $e->notes,
            'created_at'          => $e->created_at,
            'approved_at'         => $e->approved_at,
            'is_recurring'        => (bool) $e->is_recurring,
            'recurring_parent_id' => $e->recurring_parent_id,
            'occurrences_count'   => $e->occurrences()->count(),
            'outlet'              => $e->outlet ? [
                'id'     => $e->outlet->id,
                'name'   => $e->outlet->name,
                'campus' => $e->outlet->campus,
            ] : null,
            'recorder'            => $e->recorder ? [
                'id'        => $e->recorder->id,
                'full_name' => $e->recorder->full_name,
            ] : null,
            'approver'            => $e->approver ? [
                'id'        => $e->approver->id,
                'full_name' => $e->approver->full_name,
            ] : null,
        ];
    }
}