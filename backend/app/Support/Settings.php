<?php

namespace App\Support;

use App\Models\SiteSetting;
use Carbon\Carbon;

class Settings
{
    public const DEFAULTS = [
        'online_payments_enabled'      => '1',
        'min_payment_months'           => '2',
        'min_payment_absolute'         => '0',
        'max_payment_months'           => '4',
        'payment_proof_whatsapp'       => '',
        'booking_expiry_days'          => '7',
        'admin_notification_email'     => '',
        'hostel_payment_start_date'    => '',

        /* ── Payment account numbers ─────────────────────────── */
        'payment_bank_name'            => '',
        'payment_bank_account_name'    => '',
        'payment_bank_account_number'  => '',
        'payment_bank_icon'            => '',   // NEW — image URL
        'payment_airtel_money_number'  => '',
        'payment_airtel_money_name'    => '',
        'payment_airtel_money_icon'    => '',   // NEW — image URL
        'payment_mpamba_number'        => '',
        'payment_mpamba_name'          => '',
        'payment_mpamba_icon'          => '',   // NEW — image URL

        /* ── Hostel rules (JSON array of {id,title,body}) ────── */
        'hostel_rules'                 => '[]',
    ];

    public const PUBLIC_KEYS = [
        'online_payments_enabled',
        'min_payment_months',
        'min_payment_absolute',
        'max_payment_months',
        'payment_proof_whatsapp',
        'booking_expiry_days',
        'hostel_payment_start_date',
        'payment_bank_name',
        'payment_bank_account_name',
        'payment_bank_account_number',
        'payment_bank_icon',
        'payment_airtel_money_number',
        'payment_airtel_money_name',
        'payment_airtel_money_icon',
        'payment_mpamba_number',
        'payment_mpamba_name',
        'payment_mpamba_icon',
        'hostel_rules',
    ];

    public static function get(string $key, mixed $default = null): mixed
    {
        $value = SiteSetting::where('key', $key)->value('value');
        return $value ?? ($default ?? self::DEFAULTS[$key] ?? null);
    }

    public static function set(string $key, mixed $value): void
    {
        SiteSetting::updateOrCreate(
            ['key'   => $key],
            ['value' => is_bool($value) ? ($value ? '1' : '0') : (string) $value],
        );
    }

    public static function all(): array
    {
        $rows = SiteSetting::whereIn('key', array_keys(self::DEFAULTS))
            ->pluck('value', 'key')->toArray();
        return array_merge(self::DEFAULTS, $rows);
    }

    public static function publicValues(): array
    {
        $rows = SiteSetting::whereIn('key', self::PUBLIC_KEYS)
            ->pluck('value', 'key')->toArray();

        $out = [];
        foreach (self::PUBLIC_KEYS as $k) {
            $out[$k] = $rows[$k] ?? self::DEFAULTS[$k] ?? '';
        }
        return $out;
    }

    public static function onlinePaymentsEnabled(): bool
    {
        return self::get('online_payments_enabled', '1') === '1';
    }

    public static function bookingExpiryDays(): int
    {
        return max(1, (int) self::get('booking_expiry_days', '7'));
    }

    public static function paymentStartMonth(): ?Carbon
    {
        $raw = trim((string) self::get('hostel_payment_start_date', ''));
        if ($raw === '') return null;
        try { return Carbon::parse($raw)->startOfMonth(); }
        catch (\Throwable) { return null; }
    }
}