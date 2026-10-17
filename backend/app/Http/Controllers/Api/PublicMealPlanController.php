<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Outlet;
use App\Models\Subscription;
use App\Models\SubscriptionPrice;
use App\Services\NotificationService;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

class PublicMealPlanController extends Controller
{
    private const CAFE_TYPE = 'cafe';
    private const PAYMENT_WINDOW_MINUTES = 30;

    public function index()
    {
        $cafes = Outlet::query()
            ->where('is_published', true)
            ->where('type', self::CAFE_TYPE)
            ->where('is_active', true)
            ->with(['subscriptionPrices' => fn ($q) =>
                $q->where('is_active', true)->where('monthly_rate', '>', 0)
            ])
            ->orderBy('name')
            ->get();

        return $cafes
            ->filter(fn ($c) => $c->subscriptionPrices->isNotEmpty())
            ->map(fn ($c) => $this->serializeCafe($c))
            ->values();
    }

    public function show(string $slug)
    {
        $cafe = Outlet::query()
            ->where('slug', $slug)
            ->where('is_published', true)
            ->where('type', self::CAFE_TYPE)
            ->where('is_active', true)
            ->with(['subscriptionPrices' => fn ($q) =>
                $q->where('is_active', true)->where('monthly_rate', '>', 0)
            ])
            ->firstOrFail();

        return $this->serializeCafe($cafe);
    }

    public function subscribe(Request $request)
    {
        $data = $request->validate([
            'outlet_id'       => ['required', 'exists:outlets,id'],
            'meal_type'       => ['required', 'in:breakfast,half_meal,full_meal'],
            'months'          => ['required', 'integer', 'min:1', 'max:6'],
            'start_date'      => ['required', 'date', 'after_or_equal:today'],
            'subscriber_name' => ['required', 'string', 'min:2', 'max:150'],
            'customer_email'  => ['required', 'email', 'max:255'],
            'customer_phone'  => ['required', 'string', 'min:7', 'max:40'],
            'notes'           => ['nullable', 'string', 'max:1000'],
        ], [
            'subscriber_name.required'  => 'Your full name is required.',
            'customer_email.required'   => 'Your email is required so we can send your code.',
            'customer_phone.required'   => 'A phone number is required.',
            'start_date.after_or_equal' => 'Start date cannot be in the past.',
        ]);

        $outlet = Outlet::where('id', $data['outlet_id'])
            ->where('type', self::CAFE_TYPE)
            ->where('is_published', true)
            ->firstOrFail();

        $price = SubscriptionPrice::where('outlet_id', $outlet->id)
            ->where('meal_type', $data['meal_type'])
            ->where('is_active', true)
            ->where('monthly_rate', '>', 0)
            ->first();

        if (!$price) {
            return response()->json(['error' => 'This plan is not available.'], 422);
        }

        $monthlyRate = (float) $price->monthly_rate;
        $months      = (int) $data['months'];
        $total       = round($monthlyRate * $months, 2);
        $startDate   = Carbon::parse($data['start_date']);

        $sub = Subscription::create([
            'access_token'    => Str::random(48),
            'reference'       => 'MS-' . Str::upper(Str::random(8)),
            'subscriber_name' => trim($data['subscriber_name']),
            'customer_email'  => strtolower(trim($data['customer_email'])),
            'customer_phone'  => trim($data['customer_phone']),
            'outlet_id'       => $outlet->id,
            'plan_name'       => $this->planLabel($data['meal_type']),
            'meal_type'       => $data['meal_type'],
            'months'          => $months,
            'monthly_rate'    => $monthlyRate,
            'start_date'      => $startDate->toDateString(),
            'end_date'        => $startDate->copy()->addMonths($months)->subDay()->toDateString(),
            'amount_paid'     => $total,
            'payment_method'  => 'mobile_money',
            'status'          => 'pending',
            'payment_status'  => 'pending',
            'payment_due_at'  => now()->addMinutes(self::PAYMENT_WINDOW_MINUTES),
            'notes'           => $data['notes'] ?? null,
            'source'          => 'website',
        ]);

        $sub->load('outlet');

        /* ★ Notify café managers + admins of the new subscription */
        try {
            NotificationService::notifyNewSubscription($sub);
        } catch (\Throwable $e) {
            Log::warning('New subscription notification failed', [
                'subscription_id' => $sub->id,
                'error'           => $e->getMessage(),
            ]);
        }

        return response()->json($this->serialize($sub), 201);
    }

    public function showByToken(string $token)
    {
        $sub = Subscription::with(['outlet', 'payments'])
            ->where('access_token', $token)
            ->first();

        if (!$sub) {
            return response()->json(['error' => 'Subscription not found.'], 404);
        }

        return response()->json($this->serialize($sub));
    }

    public function lookup(Request $request)
    {
        $data = $request->validate([
            'email' => ['required', 'email'],
            'code'  => ['required', 'string', 'min:4', 'max:20'],
        ]);

        $sub = Subscription::with(['outlet', 'payments'])
            ->where('customer_email', strtolower(trim($data['email'])))
            ->where('reference', strtoupper(trim($data['code'])))
            ->first();

        if (!$sub) {
            return response()->json(['error' => 'No subscription found for that email + code.'], 404);
        }

        return response()->json($this->serialize($sub));
    }

    private function planLabel(string $key): string
    {
        return match ($key) {
            'breakfast' => 'Breakfast (once a day)',
            'half_meal' => 'Half Meal (once a day)',
            'full_meal' => 'Full Meal (twice a day)',
            default     => ucfirst($key),
        };
    }

    private function serializeCafe(Outlet $cafe): array
    {
        return [
            'id'         => $cafe->id,
            'slug'       => $cafe->slug,
            'name'       => $cafe->name,
            'campus'     => $cafe->campus,
            'location'   => $cafe->location,
            'tagline'    => $cafe->tagline,
            'hero_image' => $cafe->hero_image,
            'phone'      => $cafe->phone,
            'plans'      => $cafe->subscriptionPrices
                ->map(fn ($p) => [
                    'meal_type'     => $p->meal_type,
                    'label'         => $this->planLabel($p->meal_type),
                    'description'   => match ($p->meal_type) {
                        'breakfast' => 'Morning meal — served once daily.',
                        'half_meal' => 'One main meal per day — lunch or supper.',
                        'full_meal' => 'Two meals per day — lunch and supper.',
                        default     => null,
                    },
                    'monthly_rate'  => (float) $p->monthly_rate,
                    'meals_per_day' => match ($p->meal_type) {
                        'breakfast' => 1,
                        'half_meal' => 1,
                        'full_meal' => 2,
                        default     => 1,
                    },
                ])
                ->sortBy('monthly_rate')
                ->values()
                ->all(),
        ];
    }

    private function serialize(Subscription $sub): array
    {
        $daysLeft = null;
        if ($sub->status === 'active' && $sub->end_date) {
            $daysLeft = max(0, (int) now()->startOfDay()->diffInDays(
                Carbon::parse($sub->end_date)->startOfDay(),
                false,
            ));
        }

        $totalDays = null;
        $daysPassed = null;
        if ($sub->start_date && $sub->end_date) {
            $totalDays  = max(1, (int) Carbon::parse($sub->start_date)
                ->diffInDays(Carbon::parse($sub->end_date)) + 1);
            $daysPassed = max(0, min($totalDays,
                (int) Carbon::parse($sub->start_date)
                    ->diffInDays(now()->startOfDay()) + 1
            ));
        }

        return [
            'id'             => $sub->id,
            'access_token'   => $sub->access_token,
            'reference'      => $sub->reference,
            'receipt_number' => $sub->receipt_number,
            'status'         => $sub->status,
            'payment_status' => $sub->payment_status ?? 'paid',

            'subscriber_name' => $sub->subscriber_name,
            'customer_email'  => $sub->customer_email,
            'customer_phone'  => $sub->customer_phone,

            'plan_name'    => $sub->plan_name,
            'meal_type'    => $sub->meal_type,
            'months'       => (int) $sub->months,
            'monthly_rate' => (float) $sub->monthly_rate,
            'total_amount' => round((float) $sub->monthly_rate * (int) $sub->months, 2),
            'amount_paid'  => (float) $sub->amount_paid,

            'start_date'     => $sub->start_date?->toDateString(),
            'end_date'       => $sub->end_date?->toDateString(),
            'days_remaining' => $daysLeft,
            'total_days'     => $totalDays,
            'days_passed'    => $daysPassed,

            'payment_method'       => $sub->payment_method,
            'payment_reference'    => $sub->payment_reference,
            'payment_due_at'       => $sub->payment_due_at?->toIso8601String(),
            'payment_confirmed_at' => $sub->payment_confirmed_at?->toIso8601String(),

            'notes' => $sub->notes,

            'outlet' => $sub->outlet ? [
                'id'     => $sub->outlet->id,
                'name'   => $sub->outlet->name,
                'slug'   => $sub->outlet->slug,
                'campus' => $sub->outlet->campus,
                'phone'  => $sub->outlet->phone,
            ] : null,

            'payments' => $sub->payments->map(fn ($p) => [
                'id'           => $p->id,
                'amount'       => (float) $p->amount,
                'payment_date' => $p->payment_date?->toDateString(),
                'method'       => $p->payment_method,
                'reference'    => $p->reference,
                'type'         => $p->type ?? 'payment',
            ])->values()->all(),

            'created_at' => $sub->created_at?->toIso8601String(),
        ];
    }
}