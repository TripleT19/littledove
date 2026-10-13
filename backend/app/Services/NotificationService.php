<?php

namespace App\Services;

use App\Models\AppNotification;
use App\Models\User;

class NotificationService
{
    /**
     * Create a single notification for one user.
     */
    public static function send(
        int $userId,
        string $type,
        string $title,
        ?string $body = null,
        ?string $actionUrl = null,
        array $data = []
    ): AppNotification {
        return AppNotification::create([
            'user_id'    => $userId,
            'type'       => $type,
            'title'      => $title,
            'body'       => $body,
            'action_url' => $actionUrl,
            'data'       => $data ?: null,
        ]);
    }

    /**
     * Notify every active user that has one of the given roles.
     * Optionally exclude one user (typically the actor).
     */
    public static function notifyRoles(
        array $roles,
        string $type,
        string $title,
        ?string $body = null,
        ?string $actionUrl = null,
        array $data = [],
        ?int $excludeUserId = null
    ): void {
        $query = User::whereIn('role', $roles)->where('is_active', true);
        if ($excludeUserId) $query->where('id', '!=', $excludeUserId);

        $query->pluck('id')->each(function ($id) use ($type, $title, $body, $actionUrl, $data) {
            self::send((int) $id, $type, $title, $body, $actionUrl, $data);
        });
    }

    /**
     * Notify managers assigned to a specific outlet, plus every
     * COO / admin (who can also review anything).
     */
    public static function notifyManagersForOutlet(
        int $outletId,
        string $type,
        string $title,
        ?string $body = null,
        ?string $actionUrl = null,
        array $data = [],
        ?int $excludeUserId = null
    ): void {
        $query = User::where('is_active', true)
            ->where(function ($q) use ($outletId) {
                $q->whereIn('role', ['admin', 'coo'])
                  ->orWhere(function ($q2) use ($outletId) {
                      $q2->where('role', 'manager')
                         ->where('outlet_id', $outletId);
                  });
            });

        if ($excludeUserId) $query->where('id', '!=', $excludeUserId);

        $query->pluck('id')->each(function ($id) use ($type, $title, $body, $actionUrl, $data) {
            self::send((int) $id, $type, $title, $body, $actionUrl, $data);
        });
    }
}