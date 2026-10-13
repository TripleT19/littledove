<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Mail\PasswordResetMail;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class AuthController extends Controller
{
    /* ══════════════════════════════════════════════════════════════════
       LOGIN
       ─────────────────────────────────────────────────────────────────
       Accepts either `email` or `username` in the `identifier` field.
       Blocks:
         • Invalid credentials
         • Disabled accounts
         • Pending activation (no `activated_at`)
       Returns:
         • Sanctum token
         • User payload
         • `must_change_password` flag so the frontend can force a
           password change before letting the user into the app.
       ══════════════════════════════════════════════════════════════════ */
    public function login(Request $request)
    {
        $data = $request->validate([
            'identifier' => ['required', 'string'],
            'password'   => ['required', 'string'],
        ]);

        $identifier = trim($data['identifier']);

        $user = User::where('email', $identifier)
            ->orWhere('username', $identifier)
            ->first();

        if (!$user || !Hash::check($data['password'], $user->password)) {
            throw ValidationException::withMessages([
                'identifier' => ['Invalid credentials.'],
            ]);
        }

        if (!$user->is_active) {
            throw ValidationException::withMessages([
                'identifier' => ['This account has been disabled. Contact your administrator.'],
            ]);
        }

        if ($user->isPendingActivation()) {
            throw ValidationException::withMessages([
                'identifier' => [
                    'Your account has not been activated yet. '
                    . 'Check your email for the activation link.',
                ],
            ]);
        }

        /* Rotate tokens — revoke previous sessions */
        $user->tokens()->delete();
        $token = $user->createToken('ld-token')->plainTextToken;

        return response()->json([
            'token'                => $token,
            'user'                 => $this->userPayload($user->load('outlet')),
            'must_change_password' => (bool) $user->must_change_password,
        ]);
    }

    /* ══════════════════════════════════════════════════════════════════
       ME — return the current authenticated user
       ══════════════════════════════════════════════════════════════════ */
    public function me(Request $request)
    {
        $user = $request->user()->load('outlet');

        return response()->json([
            'user'                 => $this->userPayload($user),
            'must_change_password' => (bool) $user->must_change_password,
        ]);
    }

    /* ══════════════════════════════════════════════════════════════════
       LOGOUT — revoke the current token
       ══════════════════════════════════════════════════════════════════ */
    public function logout(Request $request)
    {
        $request->user()->currentAccessToken()?->delete();

        return response()->json(['message' => 'Logged out']);
    }

    /* ══════════════════════════════════════════════════════════════════
       ACTIVATE ACCOUNT
       ─────────────────────────────────────────────────────────────────
       Uses the token from the emailed activation link.
       User provides:
         • their chosen username (unique)
         • their new password (confirmed)
       Marks the account as activated.
       ══════════════════════════════════════════════════════════════════ */
    public function activate(Request $request)
    {
        $data = $request->validate([
            'token'    => ['required', 'string'],
            'username' => [
                'required', 'string', 'min:3', 'max:30',
                'regex:/^[a-zA-Z0-9_.-]+$/',
                'unique:users,username',
            ],
            'password' => ['required', 'string', 'min:6', 'confirmed'],
        ]);

        $user = User::where('activation_token', $data['token'])
            ->where('activation_expires_at', '>', now())
            ->first();

        if (!$user) {
            return response()->json([
                'error' => 'This activation link is invalid or has expired.',
            ], 422);
        }

        if ($user->activated_at) {
            return response()->json([
                'error' => 'This account has already been activated.',
            ], 422);
        }

        $user->update([
            'username'              => strtolower($data['username']),
            'password'              => Hash::make($data['password']),
            'activation_token'      => null,
            'activation_expires_at' => null,
            'activated_at'          => now(),
            'must_change_password'  => false,
            'password_changed_at'   => now(),
        ]);

        return response()->json([
            'message' => 'Account activated successfully. You can now log in.',
        ]);
    }

    /* ══════════════════════════════════════════════════════════════════
       CHECK ACTIVATION TOKEN
       Used by the /activate/[token] page to validate the link before
       rendering the form.
       ══════════════════════════════════════════════════════════════════ */
    public function checkActivation(Request $request)
    {
        $data = $request->validate([
            'token' => ['required', 'string'],
        ]);

        $user = User::where('activation_token', $data['token'])
            ->where('activation_expires_at', '>', now())
            ->first();

        if (!$user) {
            return response()->json([
                'valid' => false,
                'error' => 'This activation link is invalid or has expired.',
            ], 422);
        }

        if ($user->activated_at) {
            return response()->json([
                'valid' => false,
                'error' => 'This account has already been activated.',
            ], 422);
        }

        return response()->json([
            'valid'              => true,
            'suggested_username' => $user->username,
            'full_name'          => $user->full_name,
            'email'              => $user->email,
        ]);
    }

    /* ══════════════════════════════════════════════════════════════════
       CHANGE PASSWORD
       Used both for:
         • Forced first-time change after default-password login
         • Regular password change from the profile page
       ══════════════════════════════════════════════════════════════════ */
    public function changePassword(Request $request)
    {
        $data = $request->validate([
            'current_password' => ['required', 'string'],
            'password'         => ['required', 'string', 'min:6', 'confirmed'],
        ]);

        $user = $request->user();

        if (!Hash::check($data['current_password'], $user->password)) {
            return response()->json([
                'error' => 'Your current password is incorrect.',
            ], 422);
        }

        if ($data['current_password'] === $data['password']) {
            return response()->json([
                'error' => 'Your new password must be different from the current one.',
            ], 422);
        }

        $user->update([
            'password'             => Hash::make($data['password']),
            'must_change_password' => false,
            'password_changed_at'  => now(),
        ]);

        return response()->json([
            'message' => 'Password updated successfully.',
            'user'    => $this->userPayload($user->fresh()->load('outlet')),
        ]);
    }

    /* ══════════════════════════════════════════════════════════════════
       FORGOT PASSWORD
       ─────────────────────────────────────────────────────────────────
       Sends a reset link to the user's registered email.
       Responds identically whether the email exists or not, to prevent
       user enumeration.

       NOTE: The reset link is emailed only. It is NEVER returned in
       the response — even in local/dev — so the endpoint behaves like
       a production-grade password reset flow.
       ══════════════════════════════════════════════════════════════════ */
    public function forgotPassword(Request $request)
    {
        $data = $request->validate([
            'email' => ['required', 'email'],
        ]);

        $user = User::where('email', $data['email'])->first();

        $genericResponse = [
            'message' => 'If that email is registered, a reset link has been sent.',
        ];

        /* Always respond the same way to avoid leaking account existence */
        if (!$user || !$user->is_active) {
            return response()->json($genericResponse);
        }

        $token = Str::random(64);

        DB::table('password_reset_tokens')->updateOrInsert(
            ['email' => $user->email],
            [
                'email'      => $user->email,
                'token'      => hash('sha256', $token),
                'created_at' => now(),
            ]
        );

        /* Build the reset URL against the FRONTEND, not the backend */
        $frontendUrl = rtrim(
            config('app.frontend_url', env('FRONTEND_URL', env('APP_URL'))),
            '/'
        );

        $resetUrl = $frontendUrl
            . '/reset-password/' . $token
            . '?email=' . urlencode($user->email);

        try {
            Mail::to($user->email)->send(
                new PasswordResetMail($user->full_name, $resetUrl, 60)
            );
        } catch (\Throwable $e) {
            Log::error('Password reset mail failed: ' . $e->getMessage());
            /* Still return the generic response — the user can retry
               and we log for the sysadmin. */
        }

        return response()->json($genericResponse);
    }

    /* ══════════════════════════════════════════════════════════════════
       CHECK RESET TOKEN
       Validates the reset link before rendering the form.
       ══════════════════════════════════════════════════════════════════ */
    public function checkResetToken(Request $request)
    {
        $data = $request->validate([
            'token' => ['required', 'string'],
            'email' => ['required', 'email'],
        ]);

        $record = DB::table('password_reset_tokens')
            ->where('email', $data['email'])
            ->first();

        if (!$record || !hash_equals($record->token, hash('sha256', $data['token']))) {
            return response()->json([
                'valid' => false,
                'error' => 'This reset link is invalid.',
            ], 422);
        }

        if (now()->diffInMinutes($record->created_at) > 60) {
            return response()->json([
                'valid' => false,
                'error' => 'This reset link has expired. Please request a new one.',
            ], 422);
        }

        $user = User::where('email', $data['email'])->first();

        return response()->json([
            'valid'     => true,
            'full_name' => $user?->full_name,
        ]);
    }

    /* ══════════════════════════════════════════════════════════════════
       RESET PASSWORD
       ─────────────────────────────────────────────────────────────────
       Sets a new password using the emailed token.
       Revokes all sessions so the user must log in again.
       ══════════════════════════════════════════════════════════════════ */
    public function resetPassword(Request $request)
    {
        $data = $request->validate([
            'email'    => ['required', 'email'],
            'token'    => ['required', 'string'],
            'password' => ['required', 'string', 'min:6', 'confirmed'],
        ]);

        $record = DB::table('password_reset_tokens')
            ->where('email', $data['email'])
            ->first();

        if (!$record || !hash_equals($record->token, hash('sha256', $data['token']))) {
            return response()->json([
                'error' => 'This reset link is invalid.',
            ], 422);
        }

        if (now()->diffInMinutes($record->created_at) > 60) {
            return response()->json([
                'error' => 'This reset link has expired. Please request a new one.',
            ], 422);
        }

        $user = User::where('email', $data['email'])->first();

        if (!$user) {
            return response()->json([
                'error' => 'User not found.',
            ], 404);
        }

        $user->update([
            'password'             => Hash::make($data['password']),
            'must_change_password' => false,
            'password_changed_at'  => now(),
        ]);

        /* Force re-login on every device */
        $user->tokens()->delete();

        /* Invalidate the token so it can't be reused */
        DB::table('password_reset_tokens')
            ->where('email', $data['email'])
            ->delete();

        return response()->json([
            'message' => 'Password has been reset. You can now log in with your new password.',
        ]);
    }

    /* ══════════════════════════════════════════════════════════════════
       SERIALIZER — consistent user payload across all auth endpoints
       ══════════════════════════════════════════════════════════════════ */
    private function userPayload(User $user): array
    {
        return [
            'id'                   => $user->id,
            'full_name'            => $user->full_name,
            'email'                => $user->email,
            'username'             => $user->username,
            'phone'                => $user->phone,
            'role'                 => $user->role,
            'is_active'            => (bool) $user->is_active,
            'must_change_password' => (bool) $user->must_change_password,
            'activated_at'         => $user->activated_at,
            'outlet_id'            => $user->outlet_id !== null ? (int) $user->outlet_id : null,
            'outlet'               => $user->outlet
                ? [
                    'id'   => (int) $user->outlet->id,
                    'name' => $user->outlet->name,
                    'type' => $user->outlet->type,
                  ]
                : null,
        ];
    }
}