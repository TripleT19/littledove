<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Outlet;
use App\Models\Subscription;
use App\Models\SubscriptionPayment;
use App\Models\SubscriptionPrice;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class SubscriptionController extends Controller
{
    private const PLANS = [
        'breakfast' => [
            'label'         => 'Breakfast (once a day)',
            'meals_per_day' => 1,
            'description'   => 'Morning meal only — served once daily.',
            'monthly_rate'  => 40000,
        ],
        'half_meal' => [
            'label'         => 'Half Meal (once a day)',
            'meals_per_day' => 1,
            'description'   => 'One main meal per day — lunch or supper.',
            'monthly_rate'  => 60000,
        ],
        'full_meal' => [
            'label'         => 'Full Meal (twice a day)',
            'meals_per_day' => 2,
            'description'   => 'Two meals per day — lunch and supper.',
            'monthly_rate'  => 110000,
        ],
    ];

    /* ══════════════════════════════════════════════════════════════════
       PLANS
       ══════════════════════════════════════════════════════════════════ */
    public function plans()
    {
        $cafes = Outlet::where('type', 'cafe')
            ->where('is_active', true)
            ->orderBy('name')
            ->get(['id', 'name', 'campus']);

        $prices = SubscriptionPrice::where('is_active', true)->get();

        $planMeta = [
            'breakfast' => ['label' => 'Breakfast (once a day)',  'description' => 'Morning meal only — served once daily.',  'meals_per_day' => 1],
            'half_meal' => ['label' => 'Half Meal (once a day)',  'description' => 'One main meal per day — lunch or supper.', 'meals_per_day' => 1],
            'full_meal' => ['label' => 'Full Meal (twice a day)', 'description' => 'Two meals per day — lunch and supper.',    'meals_per_day' => 2],
        ];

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

        return response()->json([
            'plans' => collect($planMeta)->map(fn ($meta, $key) => [
                'key'           => $key,
                'label'         => $meta['label'],
                'description'   => $meta['description'],
                'meals_per_day' => $meta['meals_per_day'],
                'monthly_rate'  => 0,
            ])->values(),
            'cafes' => $cafeCatalog,
        ]);
    }

    /* ══════════════════════════════════════════════════════════════════
       LIST
       ══════════════════════════════════════════════════════════════════ */
    public function index(Request $request)
    {
        $user  = $request->user();
        $query = Subscription::with(['outlet', 'recorder', 'payments.recorder'])
            ->orderByDesc('created_at');

        if (!in_array($user->role, ['admin', 'coo', 'manager'])) {
            $query->whereRaw('1 = 0');
        } else {
            if ($request->filled('outlet_id')) $query->where('outlet_id', $request->integer('outlet_id'));
            if ($request->filled('status'))    $query->where('status', $request->string('status'));
            if ($request->filled('search')) {
                $s = $request->string('search')->toString();
                $query->where(function ($q) use ($s) {
                    $q->where('subscriber_name', 'like', "%{$s}%")
                      ->orWhere('plan_name', 'like', "%{$s}%");
                });
            }
        }

        return $query->get()->map(fn ($s) => $this->serialize($s));
    }

    /* ══════════════════════════════════════════════════════════════════
       STORE — create OR top-up
       ══════════════════════════════════════════════════════════════════ */
    public function store(Request $request)
    {
        $data = $request->validate([
            'subscriber_name'   => ['required', 'string', 'max:255'],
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
            return response()->json(['error' => 'Subscriptions are only available at cafés.'], 422);
        }

        $planMeta = self::PLANS[$data['meal_type']] ?? null;
        if (!$planMeta) return response()->json(['error' => 'Unknown meal plan.'], 422);

        $monthlyRate = $data['monthly_rate'] ?? $planMeta['monthly_rate'];
        $name        = trim($data['subscriber_name']);

        return DB::transaction(function () use ($data, $name, $monthlyRate, $planMeta, $request) {

            $existing = Subscription::where('outlet_id', $data['outlet_id'])
                ->where('status', 'active')
                ->whereRaw('LOWER(subscriber_name) = ?', [mb_strtolower($name)])
                ->first();

            if ($existing) {
                if ($data['amount_paid'] > 0) {
                    SubscriptionPayment::create([
                        'subscription_id' => $existing->id,
                        'type'            => 'payment',
                        'amount'          => $data['amount_paid'],
                        'payment_date'    => now()->toDateString(),
                        'payment_method'  => $data['payment_method'],
                        'reference'       => $data['payment_reference'] ?? null,
                        'notes'           => $data['notes'] ?? 'Top-up',
                        'recorded_by'     => $request->user()->id,
                    ]);
                    $existing->syncTotals();
                }

                return response()->json([
                    'action'       => 'topped_up',
                    'message'      => "Added {$data['amount_paid']} to {$existing->subscriber_name}'s active plan.",
                    'subscription' => $this->serialize(
                        $existing->fresh()->load(['outlet', 'recorder', 'payments.recorder'])
                    ),
                ], 200);
            }

            $start = Carbon::parse($data['start_date'])->startOfDay();

            $subscription = Subscription::create([
                'user_id'           => null,
                'subscriber_name'   => $name,
                'outlet_id'         => $data['outlet_id'],
                'plan_name'         => $planMeta['label'],   // ← no month suffix
                'meal_type'         => $data['meal_type'],
                'months'            => $data['months'],
                'monthly_rate'      => $monthlyRate,
                'start_date'        => $start->toDateString(),
                'plan_changed_at'   => null,
                'end_date'          => $start->toDateString(),
                'amount_paid'       => 0,
                'credit_carried'    => 0,
                'payment_method'    => $data['payment_method'],
                'payment_reference' => $data['payment_reference'] ?? null,
                'recorded_by'       => $request->user()->id,
                'notes'             => $data['notes'] ?? null,
                'status'            => 'active',
            ]);

            if ($data['amount_paid'] > 0) {
                SubscriptionPayment::create([
                    'subscription_id' => $subscription->id,
                    'type'            => 'payment',
                    'amount'          => $data['amount_paid'],
                    'payment_date'    => $start->toDateString(),
                    'payment_method'  => $data['payment_method'],
                    'reference'       => $data['payment_reference'] ?? null,
                    'notes'           => $data['notes'] ?? 'Initial payment',
                    'recorded_by'     => $request->user()->id,
                ]);
                $subscription->syncTotals();
            }

            return response()->json([
                'action'       => 'created',
                'message'      => 'Subscription created.',
                'subscription' => $this->serialize(
                    $subscription->fresh()->load(['outlet', 'recorder', 'payments.recorder'])
                ),
            ], 201);
        });
    }

    /* ══════════════════════════════════════════════════════════════════
       TOP UP
       ══════════════════════════════════════════════════════════════════ */
    public function topUp(Request $request, Subscription $subscription)
    {
        if ($subscription->status !== 'active') {
            return response()->json(['error' => 'Only active subscriptions can be topped up.'], 422);
        }

        $data = $request->validate([
            'amount'         => ['required', 'numeric', 'min:0.01'],
            'payment_date'   => ['nullable', 'date'],
            'payment_method' => ['required', 'in:cash,mobile_money,bank,voucher'],
            'reference'      => ['nullable', 'string', 'max:100'],
            'notes'          => ['nullable', 'string', 'max:500'],
        ]);

        return DB::transaction(function () use ($data, $subscription, $request) {
            SubscriptionPayment::create([
                'subscription_id' => $subscription->id,
                'type'            => 'payment',
                'amount'          => $data['amount'],
                'payment_date'    => $data['payment_date'] ?? now()->toDateString(),
                'payment_method'  => $data['payment_method'],
                'reference'       => $data['reference'] ?? null,
                'notes'           => $data['notes'] ?? null,
                'recorded_by'     => $request->user()->id,
            ]);

            $subscription->syncTotals();

            return response()->json(
                $this->serialize($subscription->fresh()->load(['outlet', 'recorder', 'payments.recorder']))
            );
        });
    }

    /* ══════════════════════════════════════════════════════════════════
       CHANGE PLAN
       ─────────────────────────────────────────────────────────────────
       Consumes the used portion of the old plan, carries forward the
       remaining credit, and applies the new rate from the change date.
       ══════════════════════════════════════════════════════════════════ */
    public function changePlan(Request $request, Subscription $subscription)
    {
        if ($subscription->status !== 'active') {
            return response()->json(['error' => 'Only active subscriptions can change plans.'], 422);
        }

        $data = $request->validate([
            'meal_type'      => ['required', 'in:breakfast,half_meal,full_meal'],
            'monthly_rate'   => ['nullable', 'numeric', 'min:0'],
            'effective_date' => ['nullable', 'date'],
        ]);

        if ($subscription->meal_type === $data['meal_type']) {
            return response()->json(['error' => 'Subscription is already on this plan.'], 422);
        }

        $newMeta = self::PLANS[$data['meal_type']];
        $newRate = (float) ($data['monthly_rate'] ?? $newMeta['monthly_rate']);
        if ($newRate <= 0) {
            return response()->json(['error' => 'No rate is configured for the new plan.'], 422);
        }

        $effective = Carbon::parse($data['effective_date'] ?? now()->toDateString())->startOfDay();

        return DB::transaction(function () use ($subscription, $data, $newMeta, $newRate, $effective) {

            $periodStart = $subscription->period_start;
            $oldRate     = (float) $subscription->monthly_rate;

            /* Value already consumed on the old plan */
            $daysElapsed   = $periodStart ? max(0, $periodStart->diffInDays($effective, false)) : 0;
            $consumedValue = $oldRate > 0 ? ($daysElapsed / 30) * $oldRate : 0;

            /* Net paid in the current plan period */
            $periodNetPaid = $subscription->period_payments - $subscription->period_refunds;

            /* Credit carried forward */
            $creditCarried = max(0, round($periodNetPaid - $consumedValue, 2));

            $subscription->update([
                'meal_type'       => $data['meal_type'],
                'plan_name'       => $newMeta['label'],
                'monthly_rate'    => $newRate,
                'plan_changed_at' => $effective->toDateString(),
                'credit_carried'  => $creditCarried,
            ]);

            $subscription->syncTotals();

            return response()->json([
                'message'         => "Plan changed to {$newMeta['label']}.",
                'credit_carried'  => $creditCarried,
                'consumed_value'  => round($consumedValue, 2),
                'subscription'    => $this->serialize(
                    $subscription->fresh()->load(['outlet', 'recorder', 'payments.recorder'])
                ),
            ]);
        });
    }

    /* ══════════════════════════════════════════════════════════════════
       REFUND
       ─────────────────────────────────────────────────────────────────
       Records a refund, then recomputes coverage — the end date
       automatically shrinks by the amount refunded.
       ══════════════════════════════════════════════════════════════════ */
    public function refund(Request $request, Subscription $subscription)
    {
        if (!in_array($request->user()->role, ['admin', 'coo'])) {
            return response()->json(['error' => 'Only admins and COO can issue refunds.'], 403);
        }

        $data = $request->validate([
            'amount'       => ['required', 'numeric', 'min:0.01'],
            'refund_date'  => ['nullable', 'date'],
            'reason'       => ['required', 'string', 'max:500'],
        ]);

        $net = $subscription->net_paid;
        if ($data['amount'] > $net + 0.01) {
            return response()->json([
                'error' => "Refund ({$data['amount']}) exceeds the net paid amount ({$net}).",
            ], 422);
        }

        return DB::transaction(function () use ($data, $subscription, $request) {
            $endBefore = $subscription->computed_end_date?->toDateString();

            SubscriptionPayment::create([
                'subscription_id' => $subscription->id,
                'type'            => 'refund',
                'amount'          => $data['amount'],
                'payment_date'    => $data['refund_date'] ?? now()->toDateString(),
                'payment_method'  => 'cash',
                'reference'       => null,
                'notes'           => $data['reason'],
                'recorded_by'     => $request->user()->id,
            ]);

            $subscription->syncTotals();

            return response()->json([
                'message'          => 'Refund recorded.',
                'end_date_before'  => $endBefore,
                'end_date_after'   => $subscription->fresh()->computed_end_date?->toDateString(),
                'subscription'     => $this->serialize(
                    $subscription->fresh()->load(['outlet', 'recorder', 'payments.recorder'])
                ),
            ]);
        });
    }

    /* ══════════════════════════════════════════════════════════════════
       DELETE A PAYMENT / REFUND
       ══════════════════════════════════════════════════════════════════ */
    public function deletePayment(Subscription $subscription, SubscriptionPayment $payment)
    {
        if ((int) $payment->subscription_id !== (int) $subscription->id) {
            return response()->json(['error' => 'Payment does not belong to this subscription.'], 422);
        }

        return DB::transaction(function () use ($subscription, $payment) {
            $payment->delete();
            $subscription->syncTotals();

            return response()->json(
                $this->serialize($subscription->fresh()->load(['outlet', 'recorder', 'payments.recorder']))
            );
        });
    }

    /* ══════════════════════════════════════════════════════════════════
       SHOW / STATUS / DESTROY
       ══════════════════════════════════════════════════════════════════ */
    public function show(Request $request, Subscription $subscription)
    {
        if (!in_array($request->user()->role, ['admin', 'coo', 'manager'])) {
            return response()->json(['error' => 'Not authorized.'], 403);
        }
        return $this->serialize(
            $subscription->load(['outlet', 'recorder', 'payments.recorder'])
        );
    }

    public function updateStatus(Request $request, Subscription $subscription)
    {
        if (!in_array($request->user()->role, ['admin', 'coo', 'manager'])) {
            return response()->json(['error' => 'Not authorized.'], 403);
        }
        $data = $request->validate([
            'status' => ['required', 'in:active,cancelled,expired'],
        ]);
        $subscription->update(['status' => $data['status']]);
        return $this->serialize(
            $subscription->fresh()->load(['outlet', 'recorder', 'payments.recorder'])
        );
    }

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
        $rate          = (float) $s->monthly_rate;
        $buyingPower   = $s->buying_power;
        $monthsCovered = $s->months_covered;
        $partial       = $s->partial_payment;
        $end           = $s->computed_end_date;
        $daysRemaining = $s->days_remaining;

        $targetTotal = (float) $s->months * $rate;

        return [
            'id'               => $s->id,
            'subscriber_name'  => $s->subscriber_name,
            'plan_name'        => $s->plan_name,
            'meal_type'        => $s->meal_type,
            'months'           => (int) $s->months,
            'monthly_rate'     => $rate,
            'start_date'       => $s->start_date?->toDateString(),
            'plan_changed_at'  => $s->plan_changed_at?->toDateString(),
            'end_date'         => $end?->toDateString(),
            'amount_paid'      => $s->net_paid,
            'total_charged'    => $s->total_charged,
            'total_refunded'   => $s->total_refunded,
            'credit_carried'   => (float) $s->credit_carried,
            'buying_power'     => $buyingPower,
            'total_expected'   => $targetTotal,
            'balance'          => round($targetTotal - $buyingPower, 2),
            'months_covered'   => $monthsCovered,
            'partial_payment'  => $partial,
            'days_remaining'   => $daysRemaining,
            'payment_method'   => $s->payment_method,
            'payment_reference'=> $s->payment_reference,
            'notes'            => $s->notes,
            'status'           => $s->status,
            'created_at'       => $s->created_at,
            'outlet' => $s->outlet ? [
                'id'     => $s->outlet->id,
                'name'   => $s->outlet->name,
                'campus' => $s->outlet->campus,
            ] : null,
            'recorder' => $s->recorder ? [
                'id'        => $s->recorder->id,
                'full_name' => $s->recorder->full_name,
            ] : null,
            'payments' => $s->payments->map(fn (SubscriptionPayment $p) => [
                'id'             => $p->id,
                'type'           => $p->type,
                'amount'         => (float) $p->amount,
                'payment_date'   => $p->payment_date?->toDateString(),
                'payment_method' => $p->payment_method,
                'reference'      => $p->reference,
                'notes'          => $p->notes,
                'recorder'       => $p->recorder ? [
                    'id'        => $p->recorder->id,
                    'full_name' => $p->recorder->full_name,
                ] : null,
            ]),
        ];
    }
}