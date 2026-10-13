<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Mail\AdminPasswordResetMail;
use App\Mail\UserActivationMail;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class UserController extends Controller
{
    /**
     * Roles that MUST be assigned to an outlet.
     * Admin / COO / Manager can operate across all outlets → outlet optional.
     * Customer never has an outlet.
     */
    private const ROLES_REQUIRING_OUTLET = ['chef', 'baker', 'driver'];

    /**
     * Temporary password used when an admin creates an account without
     * email activation. The user is forced to change it on first login.
     */
    private const DEFAULT_PASSWORD = 'littledove';

    /* ══════════════════════════════════════════════════════════════════
       LIST
       ══════════════════════════════════════════════════════════════════ */
    public function index(Request $request)
    {
        $query = User::with('outlet');

        if ($request->filled('group')) {
            $group = $request->string('group')->toString();
            if ($group === 'staff') {
                $query->whereIn('role', ['admin', 'coo', 'manager', 'chef', 'baker', 'driver']);
            } elseif ($group === 'customers') {
                $query->where('role', 'customer');
            }
        }

        if ($request->filled('role')) {
            $query->where('role', $request->string('role'));
        }

        if ($request->filled('active')) {
            $query->where('is_active', $request->boolean('active'));
        }

        if ($request->filled('search')) {
            $s = $request->string('search')->toString();
            $query->where(function ($q) use ($s) {
                $q->where('full_name', 'like', "%{$s}%")
                  ->orWhere('email', 'like', "%{$s}%")
                  ->orWhere('username', 'like', "%{$s}%")
                  ->orWhere('phone', 'like', "%{$s}%");
            });
        }

        return $query->orderBy('full_name')->get()->map(
            fn (User $u) => $this->serializeUser($u)
        );
    }

    /* ══════════════════════════════════════════════════════════════════
       STORE — create a new user
       ─────────────────────────────────────────────────────────────────
       Two delivery methods:
         • "email"            → send activation link (email required)
         • "default_password" → set password = "littledove", force change
       ══════════════════════════════════════════════════════════════════ */
    public function store(Request $request)
    {
        $data = $request->validate([
            'full_name'       => ['required', 'string', 'max:255'],
            'email'           => ['nullable', 'email', 'unique:users,email'],
            'phone'           => ['nullable', 'string', 'max:20'],
            'role'            => ['required', Rule::in([
                'admin', 'coo', 'manager', 'chef', 'baker', 'driver', 'customer',
            ])],
            'outlet_id'       => ['nullable', 'exists:outlets,id'],
            'is_active'       => ['boolean'],
            'delivery_method' => ['nullable', 'in:email,default_password'],
        ]);

        /* Customers never have an outlet */
        if ($data['role'] === 'customer') {
            $data['outlet_id'] = null;
        }

        /* Chef / Baker / Driver must have an outlet */
        if (in_array($data['role'], self::ROLES_REQUIRING_OUTLET) && empty($data['outlet_id'])) {
            return response()->json([
                'error' => 'This role must be assigned to an outlet.',
            ], 422);
        }

        /* Determine delivery method */
        $method = $data['delivery_method']
            ?? (!empty($data['email']) ? 'email' : 'default_password');

        if ($method === 'email' && empty($data['email'])) {
            return response()->json([
                'error' => 'An email is required to send an activation link.',
            ], 422);
        }

        $username = $this->generateUsername($data['full_name']);

        return DB::transaction(function () use ($data, $method, $username) {

            /* ── Email activation flow ── */
            if ($method === 'email') {
                $token = Str::random(48);

                $user = User::create([
                    'full_name'             => $data['full_name'],
                    'email'                 => $data['email'],
                    'username'              => $username,
                    'phone'                 => $data['phone'] ?? null,
                    /* Random password — user will set their own */
                    'password'              => Hash::make(Str::random(64)),
                    'role'                  => $data['role'],
                    'outlet_id'             => $data['outlet_id'] ?? null,
                    'is_active'             => $data['is_active'] ?? true,
                    'must_change_password'  => true,
                    'activation_token'      => $token,
                    'activation_expires_at' => now()->addDays(7),
                ]);

                $activationLink = $this->buildActivationLink($token);
                $emailSent = $this->trySendActivationEmail($user, $activationLink);

                return response()->json([
                    'user'        => $this->serializeUser($user->load('outlet')),
                    'delivery'    => 'email',
                    'email_sent'  => $emailSent,
                    'message'     => $emailSent
                        ? "Account created. An activation email has been sent to {$user->email}."
                        : "Account created, but the activation email couldn't be sent. "
                          . "Use 'Resend activation' from the user's menu to try again.",
                ], 201);
            }

            /* ── Default password flow ── */
            $user = User::create([
                'full_name'            => $data['full_name'],
                'email'                => $data['email'] ?? null,
                'username'             => $username,
                'phone'                => $data['phone'] ?? null,
                'password'             => Hash::make(self::DEFAULT_PASSWORD),
                'role'                 => $data['role'],
                'outlet_id'            => $data['outlet_id'] ?? null,
                'is_active'            => $data['is_active'] ?? true,
                'must_change_password' => true,
                'activated_at'         => now(),
            ]);

            return response()->json([
                'user'             => $this->serializeUser($user->load('outlet')),
                'delivery'         => 'default_password',
                'initial_password' => self::DEFAULT_PASSWORD,
                'message'          => 'Account created with default password. '
                                    . 'Share it securely — the user must change it on first login.',
            ], 201);
        });
    }

    /* ══════════════════════════════════════════════════════════════════
       UPDATE
       ══════════════════════════════════════════════════════════════════ */
    public function update(Request $request, User $user)
    {
        $data = $request->validate([
            'full_name' => ['sometimes', 'string', 'max:255'],
            'email'     => [
                'sometimes', 'nullable', 'email',
                Rule::unique('users', 'email')->ignore($user->id),
            ],
            'username'  => [
                'sometimes', 'nullable', 'string', 'min:3', 'max:30',
                'regex:/^[a-zA-Z0-9_.-]+$/',
                Rule::unique('users', 'username')->ignore($user->id),
            ],
            'phone'     => ['sometimes', 'nullable', 'string', 'max:20'],
            'password'  => ['sometimes', 'nullable', 'string', 'min:6'],
            'role'      => ['sometimes', Rule::in([
                'admin', 'coo', 'manager', 'chef', 'baker', 'driver', 'customer',
            ])],
            'outlet_id' => ['sometimes', 'nullable', 'exists:outlets,id'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $finalRole = $data['role'] ?? $user->role;

        if ($finalRole === 'customer') {
            $data['outlet_id'] = null;
        }

        $finalOutlet = array_key_exists('outlet_id', $data)
            ? $data['outlet_id']
            : $user->outlet_id;

        if (in_array($finalRole, self::ROLES_REQUIRING_OUTLET) && empty($finalOutlet)) {
            return response()->json([
                'error' => 'This role must be assigned to an outlet.',
            ], 422);
        }

        if (isset($data['username'])) {
            $data['username'] = strtolower($data['username']);
        }

        if (!empty($data['password'])) {
            $data['password'] = Hash::make($data['password']);
            $data['password_changed_at'] = now();
            $data['must_change_password'] = false;
        } else {
            unset($data['password']);
        }

        $user->update($data);

        return response()->json($this->serializeUser($user->fresh()->load('outlet')));
    }

    /* ══════════════════════════════════════════════════════════════════
       DESTROY
       ══════════════════════════════════════════════════════════════════ */
    public function destroy(Request $request, User $user)
    {
        if ($request->user()->id === $user->id) {
            return response()->json([
                'error' => 'You cannot delete your own account.',
            ], 422);
        }

        $user->tokens()->delete();
        $user->delete();

        return response()->json(['message' => 'User deleted']);
    }

    /* ══════════════════════════════════════════════════════════════════
       RESET PASSWORD (admin-initiated)
       ─────────────────────────────────────────────────────────────────
       Emails the temporary password to the user. Returns the plain-text
       password in the response ONLY if the email could not be sent
       (no email on file, or mail delivery failed) so the admin has a
       manual fallback.
       ══════════════════════════════════════════════════════════════════ */
    public function resetPassword(Request $request, User $user)
    {
        $data = $request->validate([
            'password' => ['nullable', 'string', 'min:6'],
        ]);

        $newPassword = $data['password'] ?? self::DEFAULT_PASSWORD;

        $user->update([
            'password'             => Hash::make($newPassword),
            'must_change_password' => true,
            'password_changed_at'  => null,
        ]);

        /* Revoke all sessions */
        $user->tokens()->delete();

        /* Try to email the temporary password */
        $emailSent = false;
        if (!empty($user->email)) {
            try {
                Mail::to($user->email)->send(
                    new AdminPasswordResetMail($user->full_name, $newPassword)
                );
                $emailSent = true;
            } catch (\Throwable $e) {
                Log::error("Admin password reset mail failed for {$user->email}: {$e->getMessage()}");
            }
        }

        return response()->json([
            'message' => $emailSent
                ? "Password reset. A temporary password has been emailed to {$user->email}."
                : 'Password reset. No email on file or delivery failed — share the temporary '
                  . 'password with the user over a secure channel.',
            'email_sent'         => $emailSent,
            /* Only expose the plain password when the email couldn't be sent */
            'temporary_password' => $emailSent ? null : $newPassword,
        ]);
    }

    /* ══════════════════════════════════════════════════════════════════
       SEND ACTIVATION — generate a fresh link and email it
       ══════════════════════════════════════════════════════════════════ */
    public function sendActivation(Request $request, User $user)
    {
        if ($user->activated_at) {
            return response()->json([
                'error' => 'This user has already been activated.',
            ], 422);
        }

        if (empty($user->email)) {
            return response()->json([
                'error' => 'This user does not have an email on file. Use password reset instead.',
            ], 422);
        }

        $token = Str::random(48);

        $user->update([
            'activation_token'      => $token,
            'activation_expires_at' => now()->addDays(7),
        ]);

        $activationLink = $this->buildActivationLink($token);

        try {
            Mail::to($user->email)->send(
                new UserActivationMail($user->full_name, $activationLink, 7)
            );
        } catch (\Throwable $e) {
            Log::error("Activation mail failed for {$user->email}: {$e->getMessage()}");
            return response()->json([
                'error' => 'Failed to send the activation email. Please try again.',
            ], 500);
        }

        return response()->json([
            'message'    => "Activation link sent to {$user->email}.",
            'email_sent' => true,
        ]);
    }

    /* ══════════════════════════════════════════════════════════════════
       HELPERS
       ══════════════════════════════════════════════════════════════════ */

    /**
     * Attempt to deliver the activation email. Returns true on success,
     * false if there's no email on file or the mail transport throws.
     */
    private function trySendActivationEmail(User $user, string $activationLink): bool
    {
        if (empty($user->email)) {
            return false;
        }
        try {
            Mail::to($user->email)->send(
                new UserActivationMail($user->full_name, $activationLink, 7)
            );
            return true;
        } catch (\Throwable $e) {
            Log::error("Activation mail failed for {$user->email}: {$e->getMessage()}");
            return false;
        }
    }

    /**
     * Generate a unique username from a full name.
     * "John Mbewe" → "john.mbewe" → "john.mbewe1" → "john.mbewe2" …
     */
    private function generateUsername(string $fullName): string
    {
        $base = strtolower(preg_replace('/[^a-z0-9]+/i', '.', trim($fullName)));
        $base = trim($base, '.');
        $base = substr($base ?: 'user', 0, 24);

        $candidate = $base;
        $i = 1;
        while (User::where('username', $candidate)->exists()) {
            $candidate = $base . $i;
            $i++;
            if ($i > 999) {
                $candidate = $base . Str::random(4);
                break;
            }
        }
        return $candidate;
    }

    /**
     * Build the activation URL pointing to the FRONTEND, not the backend.
     */
    private function buildActivationLink(string $token): string
    {
        $frontendUrl = rtrim(
            config('app.frontend_url', env('FRONTEND_URL', env('APP_URL', 'http://localhost:3000'))),
            '/'
        );

        return $frontendUrl . "/activate/{$token}";
    }

    /**
     * Consistent user payload across all endpoints.
     */
    private function serializeUser(User $user): array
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
                ]
                : null,
            'created_at'           => $user->created_at,
        ];
    }
}