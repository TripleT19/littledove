<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rule;

class ProfileController extends Controller
{
    /* ══════════════════════════════════════════════════════════════════
       SHOW
       ══════════════════════════════════════════════════════════════════ */
    public function show(Request $request)
    {
        $user = $request->user()->load('outlet');

        return response()->json([
            'id'         => $user->id,
            'full_name'  => $user->full_name,
            'email'      => $user->email,      // read-only on the client
            'username'   => $user->username,
            'phone'      => $user->phone,
            'role'       => $user->role,
            'is_active'  => (bool) $user->is_active,
            'created_at' => $user->created_at,
            'password_changed_at' => $user->password_changed_at,
            'outlet'     => $user->outlet
                ? ['id' => $user->outlet->id, 'name' => $user->outlet->name]
                : null,
        ]);
    }

    /* ══════════════════════════════════════════════════════════════════
       UPDATE — email is NOT editable here
       ══════════════════════════════════════════════════════════════════ */
    public function update(Request $request)
    {
        $user = $request->user();

        $data = $request->validate([
            'full_name' => ['sometimes', 'string', 'max:255'],
            'username'  => [
                'sometimes', 'string', 'min:3', 'max:30',
                'regex:/^[a-zA-Z0-9_.-]+$/',
                Rule::unique('users', 'username')->ignore($user->id),
            ],
            'phone'     => ['sometimes', 'nullable', 'string', 'max:20'],
        ]);

        if (isset($data['username'])) {
            $data['username'] = strtolower($data['username']);
        }

        $user->update($data);

        return response()->json([
            'message' => 'Profile updated successfully.',
            'user'    => [
                'id'        => $user->id,
                'full_name' => $user->full_name,
                'email'     => $user->email,
                'username'  => $user->username,
                'phone'     => $user->phone,
                'role'      => $user->role,
                'outlet_id' => $user->outlet_id,
            ],
        ]);
    }

    /* ══════════════════════════════════════════════════════════════════
       CHANGE PASSWORD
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

        return response()->json(['message' => 'Password updated successfully.']);
    }
}