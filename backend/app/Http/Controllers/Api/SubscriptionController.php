<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Outlet;
use App\Models\Subscription;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class SubscriptionController extends Controller
{
    /* ══════════════════════════════════════════════════════════════════
       PLAN CATALOG
       ─────────────────────────────────────────────────────────────────
       Monthly rates per plan type. Extend or replace with a DB table
       if you need per-outlet pricing.
       ══════════════════════════════════════════════════════════════════ */
    private const PLANS = [
        'breakfast' => [
            'label'        => 'Breakfast (once a day)',
            'meals_per_day'=> 1,
            'description'  => 'Morning meal only — served once daily.',
            'monthly_rate' => 40000,
        ],
        'half_meal' => [
            'label'        => 'Half Meal (once a day)',
            'meals_per_day'=> 1,
            'description'  => 'One main meal per day — lunch or supper.',
            'monthly_rate' => 60000,
        ],
        'full_meal' => [
            'label'        => 'Full Meal (twice a day)',
            'meals_per_day'=> 2,
            'description'  => 'Two meals per day — lunch and supper.',
            'monthly_rate' => 110000,
        ],
    ];

    /* ══════════════════════════════════════════════════════════════════
       PLANS — expose the catalog to the frontend
       ══════════════════════════════════════════════════════════════════ */
    public function plans()
    {
        $cafes = Outlet::where('type', 'cafe')
            ->where('is_active', true)
            ->orderBy('name')
            ->get(['id', 'name', 'campus']);

        $prices = SubscriptionPrice::where('is_active', true)->get();

        $planMeta = [
            'breakfast'  => ['label' => 'Breakfast (once a day)',  'description' => 'Morning meal only — served once daily.',     'meals_per_day' => 1],
            'half_meal'  => ['label' => 'Half Meal (once a day)',  'description' => 'One main meal per day — lunch or supper.',    'meals_per_day' => 1],
            'full_meal'  => ['label' => 'Full Meal (twice a day)', 'description' => 'Two meals per day — lunch and supper.',       'meals_per_day' => 2],
        ];

        /* Build a per-café catalog so the frontend knows the exact price at
        the selected outlet. */
        $cafeCatalog = $cafes->map(function ($cafe) use ($prices, $planMeta) {
            $rows = collect($planMeta)->map(function ($meta, $key) use ($prices, $cafe) {
                $price = $prices->firstWhere(fn ($p) =>
                    (int) $p->outlet_id === (int) $cafe->id && $p->meal_type === $key
                );
                return [
                    'key'           => $key,
                    'label'         => $meta['label'],
                    'description'   => $meta['description'],
                    'meals_per_day' => $meta['meals_per_day'],
                    'monthly_rate'  => $price ? (float) $price->monthly_rate : null,
                    'available'     => $price !== null,
                ];
            })->values();

            return [
                'id'     => (int) $cafe->id,
                'name'   => $cafe->name,
                'campus' => $cafe->campus,
                'plans'  => $rows,
            ];
        })->values();

        /* A flat plan list for convenience — average or default rates */
        $flatPlans = collect($planMeta)->map(fn ($meta, $key) => [
            'key'           => $key,
            'label'         => $meta['label'],
            'description'   => $meta['description'],
            'meals_per_day' => $meta['meals_per_day'],
            'monthly_rate'  => 0, /* overridden per café */
        ])->values();

        return response()->json([
            'plans'        => $flatPlans,
            'cafes'        => $cafeCatalog,
        ]);
    }

    /* ══════════════════════════════════════════════════════════════════
       LIST
       ─────────────────────────────────────────────────────────────────
       Students see only their own subscriptions.
       Staff (manager / coo / admin) see everything, filterable by:
         ?outlet_id= ?status= ?search=
       ══════════════════════════════════════════════════════════════════ */
    public function index(Request $request)
    {
        $query = Subscription::with(['user', 'outlet', 'recorder'])
            ->orderByDesc('created_at');

        $user = $request->user();
        $isStaff = in_array($user->role, ['admin', 'coo', 'manager']);

        if (!$isStaff) {
            $query->where('user_id', $user->id);
        } else {
            if ($request->filled('outlet_id')) {
                $query->where('outlet_id', $request->integer('outlet_id'));
            }
            if ($request->filled('search')) {
                $s = $request->string('search')->toString();
                $query->whereHas('user', function ($q) use ($s) {
                    $q->where('full_name', 'like', "%{$s}%")
                      ->orWhere('email', 'like', "%{$s}%")
                      ->orWhere('username', 'like', "%{$s}%");
                });
            }
        }

        if ($request->filled('status')) {
            $query->where('status', $request->string('status'));
        }

        return $query->get()->map(fn ($s) => $this->serialize($s));
    }

    /* ══════════════════════════════════════════════════════════════════
       STORE — create a subscription
       ══════════════════════════════════════════════════════════════════ */
    public function store(Request $request)
    {
        $data = $request->validate([
            'user_id'           => ['required', 'exists:users,id'],
            'outlet_id'         => ['required', 'exists:outlets,id'],
            'meal_type'         => ['required', 'in:breakfast,half_meal,full_meal'],
            'months'            => ['required', 'integer', 'min:1', 'max:12'],
            'start_date'        => ['required', 'date'],
            'monthly_rate'      => ['nullable', 'numeric', 'min:0'],
            'amount_paid'       => ['required', 'numeric', 'min:0'],
            'payment_method'    => ['required', 'in:cash,mobile_money,bank,voucher'],
            'payment_reference' => ['nullable', 'string', 'max:100'],
            'notes'             => ['nullable', 'string', 'max:500'],
        ]);

        $cafe = Outlet::find($data['outlet_id']);
        if (!$cafe || $cafe->type !== 'cafe') {
            return response()->json([
                'error' => 'Subscriptions are only available at cafés.',
            ], 422);
        }

        /* Compute monthly rate if not overridden */
        $planMeta = self::PLANS[$data['meal_type']] ?? null;
        if (!$planMeta) {
            return response()->json(['error' => 'Unknown meal plan.'], 422);
        }

        $monthlyRate = $data['monthly_rate'] ?? $planMeta['monthly_rate'];

        /* Compute dates */
        $start = Carbon::parse($data['start_date'])->startOfDay();
        $end   = $start->copy()->addDays($data['months'] * 30)->subDay();

        return DB::transaction(function () use ($data, $start, $end, $monthlyRate, $planMeta, $request) {

            /* Prevent duplicate active subscription for same user + outlet */
            $exists = Subscription::where('user_id', $data['user_id'])
                ->where('outlet_id', $data['outlet_id'])
                ->where('status', 'active')
                ->where('end_date', '>=', now()->toDateString())
                ->exists();

            if ($exists) {
                return response()->json([
                    'error' => 'This subscriber already has an active plan at this café.',
                ], 422);
            }

            $subscription = Subscription::create([
                'user_id'           => $data['user_id'],
                'outlet_id'         => $data['outlet_id'],
                'plan_name'         => $planMeta['label'] . ' · ' . $data['months'] . ' month(s)',
                'meal_type'         => $data['meal_type'],
                'months'            => $data['months'],
                'monthly_rate'      => $monthlyRate,
                'start_date'        => $start->toDateString(),
                'end_date'          => $end->toDateString(),
                'amount_paid'       => $data['amount_paid'],
                'payment_method'    => $data['payment_method'],
                'payment_reference' => $data['payment_reference'] ?? null,
                'recorded_by'       => $request->user()->id,
                'notes'             => $data['notes'] ?? null,
                'status'            => 'active',
            ]);

            return response()->json(
                $this->serialize($subscription->load(['user', 'outlet', 'recorder'])),
                201
            );
        });
    }

    /* ══════════════════════════════════════════════════════════════════
       SHOW
       ══════════════════════════════════════════════════════════════════ */
    public function show(Request $request, Subscription $subscription)
    {
        $user = $request->user();
        $isStaff = in_array($user->role, ['admin', 'coo', 'manager']);

        if (!$isStaff && $subscription->user_id !== $user->id) {
            return response()->json(['error' => 'Not authorized.'], 403);
        }

        return $this->serialize($subscription->load(['user', 'outlet', 'recorder']));
    }

    /* ══════════════════════════════════════════════════════════════════
       UPDATE STATUS — active / cancelled / expired
       ══════════════════════════════════════════════════════════════════ */
    public function updateStatus(Request $request, Subscription $subscription)
    {
        if (!in_array($request->user()->role, ['admin', 'coo', 'manager'])) {
            return response()->json(['error' => 'Not authorized.'], 403);
        }

        $data = $request->validate([
            'status' => ['required', 'in:active,cancelled,expired'],
        ]);

        $subscription->update(['status' => $data['status']]);

        return $this->serialize($subscription->fresh()->load(['user', 'outlet', 'recorder']));
    }

    /* ══════════════════════════════════════════════════════════════════
       DESTROY
       ══════════════════════════════════════════════════════════════════ */
    public function destroy(Request $request, Subscription $subscription)
    {
        if (!in_array($request->user()->role, ['admin', 'coo', 'manager'])) {
            return response()->json(['error' => 'Not authorized.'], 403);
        }

        $subscription->delete();

        return response()->json(['message' => 'Subscription deleted']);
    }

    /* ══════════════════════════════════════════════════════════════════
       SERIALIZER
       ══════════════════════════════════════════════════════════════════ */
    private function serialize(Subscription $s): array
    {
        return [
            'id'                => $s->id,
            'plan_name'         => $s->plan_name,
            'meal_type'         => $s->meal_type,
            'months'            => $s->months,
            'monthly_rate'      => (float) $s->monthly_rate,
            'start_date'        => $s->start_date?->toDateString(),
            'end_date'          => $s->end_date?->toDateString(),
            'amount_paid'       => (float) $s->amount_paid,
            'payment_method'    => $s->payment_method,
            'payment_reference' => $s->payment_reference,
            'notes'             => $s->notes,
            'status'            => $s->status,
            'days_remaining'    => $s->end_date
                ? max(0, now()->startOfDay()->diffInDays($s->end_date, false))
                : 0,
            'created_at'        => $s->created_at,
            'user'              => $s->user ? [
                'id'        => $s->user->id,
                'full_name' => $s->user->full_name,
                'email'     => $s->user->email,
                'username'  => $s->user->username,
            ] : null,
            'outlet'            => $s->outlet ? [
                'id'     => $s->outlet->id,
                'name'   => $s->outlet->name,
                'campus' => $s->outlet->campus,
            ] : null,
            'recorder'          => $s->recorder ? [
                'id'        => $s->recorder->id,
                'full_name' => $s->recorder->full_name,
            ] : null,
        ];
    }
}