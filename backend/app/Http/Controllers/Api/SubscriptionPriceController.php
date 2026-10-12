<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Outlet;
use App\Models\SubscriptionPrice;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class SubscriptionPriceController extends Controller
{
    private const PLAN_META = [
        'breakfast'  => ['label' => 'Breakfast (once a day)',  'meals_per_day' => 1],
        'half_meal'  => ['label' => 'Half Meal (once a day)',  'meals_per_day' => 1],
        'full_meal'  => ['label' => 'Full Meal (twice a day)', 'meals_per_day' => 2],
    ];

    /* ══════════════════════════════════════════════════════════════════
       INDEX — return pricing for every café + plan
       ══════════════════════════════════════════════════════════════════ */
    public function index()
    {
        $cafes = Outlet::where('type', 'cafe')
            ->where('is_active', true)
            ->orderBy('name')
            ->get(['id', 'name', 'campus']);

        /* Load all prices keyed by "outlet_id:meal_type" for O(1) lookup */
        $prices = SubscriptionPrice::all();

        $priceMap = [];
        foreach ($prices as $p) {
            $key = ((int) $p->outlet_id) . ':' . $p->meal_type;
            $priceMap[$key] = $p;
        }

        $result = $cafes->map(function ($cafe) use ($priceMap) {
            $cafeId = (int) $cafe->id;

            $plans = collect(self::PLAN_META)->map(function ($meta, $mealType) use ($priceMap, $cafeId) {
                $key = $cafeId . ':' . $mealType;
                $row = $priceMap[$key] ?? null;

                return [
                    'meal_type'     => $mealType,
                    'label'         => $meta['label'],
                    'meals_per_day' => $meta['meals_per_day'],
                    'monthly_rate'  => $row ? (float) $row->monthly_rate : null,
                    'is_active'     => $row ? (bool) $row->is_active : false,
                    'configured'    => $row !== null,
                ];
            })->values();

            return [
                'outlet_id' => $cafeId,
                'name'      => $cafe->name,
                'campus'    => $cafe->campus,
                'plans'     => $plans,
            ];
        });

        return response()->json(['cafes' => $result]);
    }

    /* ══════════════════════════════════════════════════════════════════
       UPSERT — bulk save prices for a café
       ══════════════════════════════════════════════════════════════════ */
    public function upsert(Request $request)
    {
        $data = $request->validate([
            'outlet_id'            => ['required', 'exists:outlets,id'],
            'plans'                => ['required', 'array', 'min:1'],
            'plans.*.meal_type'    => ['required', 'in:breakfast,half_meal,full_meal'],
            'plans.*.monthly_rate' => ['required', 'numeric', 'min:0'],
            'plans.*.is_active'    => ['required', 'boolean'],
        ]);

        $cafe = Outlet::find($data['outlet_id']);
        if (!$cafe || $cafe->type !== 'cafe') {
            return response()->json(['error' => 'Pricing is only for cafés.'], 422);
        }

        $outletId = (int) $data['outlet_id'];
        $saved = [];

        return DB::transaction(function () use ($data, $outletId, &$saved) {
            foreach ($data['plans'] as $p) {
                $row = SubscriptionPrice::updateOrCreate(
                    [
                        'outlet_id' => $outletId,
                        'meal_type' => $p['meal_type'],
                    ],
                    [
                        'monthly_rate' => (float) $p['monthly_rate'],
                        'is_active'    => (bool) $p['is_active'],
                    ]
                );

                $saved[] = [
                    'meal_type'    => $row->meal_type,
                    'monthly_rate' => (float) $row->monthly_rate,
                    'is_active'    => (bool) $row->is_active,
                ];
            }

            return response()->json([
                'message'    => 'Pricing saved',
                'outlet_id'  => $outletId,
                'saved'      => $saved,
            ]);
        });
    }

    /* ══════════════════════════════════════════════════════════════════
       DEBUG — quick sanity check (remove in production)
       ══════════════════════════════════════════════════════════════════ */
    public function debug()
    {
        return response()->json([
            'count' => SubscriptionPrice::count(),
            'rows'  => SubscriptionPrice::all(),
        ]);
    }
}