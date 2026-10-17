<?php

namespace App\Services;

use App\Models\AppNotification;
use App\Models\Order;
use App\Models\Subscription;
use App\Models\User;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Log;

class NotificationService
{
    /* ══════════════════════════════════════════════════════════════════
       CORE — send to one user
       ══════════════════════════════════════════════════════════════════ */
    public static function send(
        int $userId,
        string $type,
        string $title,
        ?string $body = null,
        ?string $actionUrl = null,
        array $data = []
    ): bool {
        try {
            AppNotification::create([
                'user_id'    => $userId,
                'type'       => $type,
                'title'      => $title,
                'body'       => $body,
                'action_url' => $actionUrl,
                'data'       => $data,
            ]);
            return true;
        } catch (\Throwable $e) {
            Log::warning('NotificationService::send failed', [
                'user_id' => $userId,
                'type'    => $type,
                'error'   => $e->getMessage(),
            ]);
            return false;
        }
    }

    /* ══════════════════════════════════════════════════════════════════
       CORE — send to all users with given roles
       ══════════════════════════════════════════════════════════════════ */
    public static function notifyRoles(
        array $roles,
        string $type,
        string $title,
        ?string $body = null,
        ?string $actionUrl = null,
        array $data = [],
        ?int $excludeUserId = null
    ): int {
        $userIds = User::whereIn('role', $roles)
            ->where('is_active', true)
            ->when($excludeUserId, fn ($q) => $q->where('id', '!=', $excludeUserId))
            ->pluck('id');

        return static::dispatchToMany($userIds, $type, $title, $body, $actionUrl, $data);
    }

    /* ══════════════════════════════════════════════════════════════════
       CORE — managers of a specific outlet + all admins/coo/managers
       ══════════════════════════════════════════════════════════════════ */
    public static function notifyManagersForOutlet(
        int $outletId,
        string $type,
        string $title,
        ?string $body = null,
        ?string $actionUrl = null,
        array $data = [],
        ?int $excludeUserId = null
    ): int {
        $userIds = collect()
            ->merge(
                User::where('role', 'manager')
                    ->where('outlet_id', $outletId)
                    ->where('is_active', true)
                    ->pluck('id')
            )
            ->merge(
                User::whereIn('role', ['admin', 'coo'])
                    ->where('is_active', true)
                    ->pluck('id')
            )
            ->when($excludeUserId, fn ($c) => $c->reject(fn ($id) => (int) $id === $excludeUserId))
            ->unique()
            ->values();

        return static::dispatchToMany($userIds, $type, $title, $body, $actionUrl, $data);
    }

    /* ══════════════════════════════════════════════════════════════════
       NEW ORDER PLACED (unpaid or immediately paid)
       To: chef & baker at outlet + every admin/coo/manager
       ══════════════════════════════════════════════════════════════════ */
    public static function notifyNewOrder(Order $order): int
    {
        $userIds = static::orderRecipients((int) $order->outlet_id);

        return static::dispatchToMany(
            $userIds,
            'order.created',
            "New order — {$order->order_no}",
            sprintf(
                '%s · %s · %s %s',
                $order->customer_name,
                $order->outlet?->name ?? 'Outlet',
                number_format((float) $order->total, 2),
                $order->payment_currency ?: 'MWK'
            ),
            '/orders',
            [
                'order_id'       => $order->id,
                'order_no'       => $order->order_no,
                'outlet_id'      => $order->outlet_id,
                'payment_status' => $order->payment_status,
            ]
        );
    }

    /* ══════════════════════════════════════════════════════════════════
       ORDER PAID (webhook / verify)
       To: chef & baker at outlet + every admin/coo/manager
       ══════════════════════════════════════════════════════════════════ */
    public static function notifyOrderPaid(Order $order): int
    {
        $userIds = static::orderRecipients((int) $order->outlet_id);

        return static::dispatchToMany(
            $userIds,
            'order.paid',
            "Order paid — {$order->order_no}",
            sprintf(
                '%s · %s · %s %s',
                $order->customer_name,
                $order->outlet?->name ?? 'Outlet',
                number_format((float) $order->total, 2),
                $order->payment_currency ?: 'MWK'
            ),
            '/orders',
            [
                'order_id'  => $order->id,
                'order_no'  => $order->order_no,
                'outlet_id' => $order->outlet_id,
            ]
        );
    }

    /* ══════════════════════════════════════════════════════════════════
       ORDER STATUS CHANGED (taken / preparing / ready / completed)
       To: the customer if they have an account, plus admins on complete
       ══════════════════════════════════════════════════════════════════ */
    public static function notifyOrderStatusChanged(
        Order $order,
        string $previous,
        string $new,
        ?int $actorId = null
    ): int {
        $created = 0;

        /* ── Customer gets status updates on their own order ── */
        if ($order->user_id) {
            $titles = [
                'taken'     => 'Order accepted',
                'preparing' => 'Order being prepared',
                'ready'     => 'Order ready for pickup',
                'completed' => 'Order completed',
                'cancelled' => 'Order cancelled',
            ];

            $body = match ($new) {
                'taken'     => "The kitchen has accepted {$order->order_no}.",
                'preparing' => "Your order {$order->order_no} is being prepared.",
                'ready'     => "Your order {$order->order_no} is ready — show your code at the counter.",
                'completed' => "Your order {$order->order_no} is complete. Enjoy!",
                'cancelled' => $order->cancellation_reason
                    ? "Your order {$order->order_no} was cancelled: {$order->cancellation_reason}"
                    : "Your order {$order->order_no} was cancelled.",
                default     => "Your order {$order->order_no} is now {$new}.",
            };

            if (static::send(
                (int) $order->user_id,
                "order.{$new}",
                $titles[$new] ?? "Order {$new}",
                $body,
                $order->access_token
                    ? "/order-status?token={$order->access_token}"
                    : '/order-status',
                ['order_id' => $order->id, 'order_no' => $order->order_no, 'status' => $new]
            )) {
                $created++;
            }
        }

        /* ── Admin/COO gets cancellation alerts ── */
        if ($new === 'cancelled') {
            $created += static::notifyRoles(
                ['admin', 'coo'],
                'order.cancelled',
                "Order cancelled — {$order->order_no}",
                sprintf(
                    '%s · %s · %s',
                    $order->customer_name,
                    $order->outlet?->name ?? 'Outlet',
                    $order->cancellation_reason ?: 'No reason given'
                ),
                '/orders',
                ['order_id' => $order->id, 'order_no' => $order->order_no],
                $actorId
            );
        }

        return $created;
    }

    /* ══════════════════════════════════════════════════════════════════
       NEW SUBSCRIPTION (unpaid or immediately paid)
       To: café manager at outlet + every admin/coo/manager
       ══════════════════════════════════════════════════════════════════ */
    public static function notifyNewSubscription(Subscription $sub): int
    {
        $userIds = static::subscriptionRecipients((int) $sub->outlet_id);

        return static::dispatchToMany(
            $userIds,
            'subscription.created',
            "New meal plan — {$sub->reference}",
            sprintf(
                '%s · %s · %d month%s · %s %s',
                $sub->subscriber_name,
                $sub->outlet?->name ?? 'Café',
                (int) $sub->months,
                (int) $sub->months === 1 ? '' : 's',
                number_format((float) $sub->monthly_rate * (int) $sub->months, 2),
                $sub->payment_currency ?: 'MWK'
            ),
            '/subscriptions',
            [
                'subscription_id' => $sub->id,
                'reference'       => $sub->reference,
                'outlet_id'       => $sub->outlet_id,
                'payment_status'  => $sub->payment_status,
            ]
        );
    }

    /* ══════════════════════════════════════════════════════════════════
       SUBSCRIPTION PAID (webhook / verify)
       To: café manager at outlet + every admin/coo/manager
       ══════════════════════════════════════════════════════════════════ */
    public static function notifySubscriptionPaid(Subscription $sub): int
    {
        $userIds = static::subscriptionRecipients((int) $sub->outlet_id);

        return static::dispatchToMany(
            $userIds,
            'subscription.paid',
            "Meal plan paid — {$sub->reference}",
            sprintf(
                '%s · %s · %s %s',
                $sub->subscriber_name,
                $sub->outlet?->name ?? 'Café',
                number_format((float) $sub->amount_paid, 2),
                $sub->payment_currency ?: 'MWK'
            ),
            '/subscriptions',
            [
                'subscription_id' => $sub->id,
                'reference'       => $sub->reference,
                'outlet_id'       => $sub->outlet_id,
            ]
        );
    }

    /* ══════════════════════════════════════════════════════════════════
       RECIPIENT BUILDERS
       ══════════════════════════════════════════════════════════════════ */
    private static function orderRecipients(int $outletId): Collection
    {
        /* Kitchen (chef + baker) at the outlet + all admin/coo/manager */
        return collect()
            ->merge(
                User::whereIn('role', ['chef', 'baker'])
                    ->where('outlet_id', $outletId)
                    ->where('is_active', true)
                    ->pluck('id')
            )
            ->merge(
                User::whereIn('role', ['admin', 'coo', 'manager'])
                    ->where('is_active', true)
                    ->pluck('id')
            )
            ->unique()
            ->values();
    }

    private static function subscriptionRecipients(int $outletId): Collection
    {
        /* Managers of that outlet (café) + all admin/coo/manager */
        return collect()
            ->merge(
                User::where('role', 'manager')
                    ->where('outlet_id', $outletId)
                    ->where('is_active', true)
                    ->pluck('id')
            )
            ->merge(
                User::whereIn('role', ['admin', 'coo', 'manager'])
                    ->where('is_active', true)
                    ->pluck('id')
            )
            ->unique()
            ->values();
    }

    /* ══════════════════════════════════════════════════════════════════
       BULK DISPATCH
       ══════════════════════════════════════════════════════════════════ */
    private static function dispatchToMany(
        Collection $userIds,
        string $type,
        string $title,
        ?string $body,
        ?string $actionUrl,
        array $data
    ): int {
        if ($userIds->isEmpty()) {
            Log::warning('NotificationService: no recipients', ['type' => $type]);
            return 0;
        }

        $created = 0;
        foreach ($userIds as $userId) {
            if (static::send((int) $userId, $type, $title, $body, $actionUrl, $data)) {
                $created++;
            }
        }

        Log::info('NotificationService: dispatched', [
            'type'      => $type,
            'created'   => $created,
            'total'     => $userIds->count(),
        ]);

        return $created;
    }
}