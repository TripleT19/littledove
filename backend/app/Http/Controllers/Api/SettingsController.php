<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\SiteSetting;
use App\Support\Settings;
use Illuminate\Http\Request;

class SettingsController extends Controller
{
    /** GET /api/public/settings — the key/value map for the whole site */
    public function publicIndex()
    {
        $siteKeys = [
            'semester_name', 'semester_start', 'semester_end',
            'contact_phone', 'contact_email', 'whatsapp_number',
            'physical_address', 'office_hours',
            'company_name', 'company_tagline', 'company_description',
            'facebook_url', 'instagram_url', 'twitter_url', 'tiktok_url',
            'footer_description',
        ];

        $site = SiteSetting::whereIn('key', $siteKeys)->pluck('value', 'key')->toArray();
        $payment = Settings::publicValues();

        return response()->json(array_merge($site, $payment));
    }

    /** GET /api/(public/)admin/settings */
    public function adminIndex(Request $request)
    {
        $this->ensureAdmin($request);
        return response()->json(Settings::all());
    }

    public function adminUpdate(Request $request)
    {
        $this->ensureAdmin($request);

        $data = $request->validate([
            'online_payments_enabled'   => 'sometimes|boolean',
            'min_payment_months'        => 'sometimes|numeric|min:0.25|max:12',
            'min_payment_absolute'      => 'sometimes|numeric|min:0',
            'max_payment_months'        => 'sometimes|numeric|min:0.5|max:12',
            'payment_proof_whatsapp'    => 'sometimes|nullable|string|max:30',
            'booking_expiry_days'       => 'sometimes|integer|min:1|max:60',
            'admin_notification_email'  => 'sometimes|nullable|email|max:150',
            'hostel_payment_start_date' => 'sometimes|nullable|date',   // ── CHANGE
        ]);

        foreach ($data as $key => $value) {
            Settings::set($key, $value ?? '');
        }

        return response()->json([
            'message'  => 'Settings updated.',
            'settings' => Settings::all(),
        ]);
    }

    private function ensureAdmin(Request $request): void
    {
        $role = $request->user()?->role;
        if (!in_array($role, ['admin', 'coo', 'manager'], true)) {
            abort(403, 'Only admins, COOs, and managers can manage payment settings.');
        }
    }
}