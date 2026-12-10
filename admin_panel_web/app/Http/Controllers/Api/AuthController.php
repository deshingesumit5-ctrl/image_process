<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rule;

class AuthController extends Controller
{
    public function login(Request $request)
    {
        $email = strtolower(trim((string) $request->input('email', '')));
        $request->merge(['email' => $email]);

        $data = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required', 'string'],
        ]);

        $user = User::query()
            ->with('role')
            ->whereRaw('LOWER(email) = ?', [$email])
            ->first();

        if (! $user || ! Hash::check($data['password'], $user->password)) {
            return response()->json(['message' => 'Invalid credentials'], 422);
        }

        if (! $user->status) {
            return response()->json(['message' => 'This account is inactive'], 422);
        }

        $token = $user->createToken('mobile')->plainTextToken;

        return response()->json([
            'token' => $token,
            'user' => $this->payload($user),
        ]);
    }

    public function me(Request $request)
    {
        $user = $request->user()->load('role');

        return response()->json(['user' => $this->payload($user)]);
    }

    public function logout(Request $request)
    {
        $request->user()->currentAccessToken()?->delete();

        return response()->json(['message' => 'Logged out']);
    }

    public function updateProfile(Request $request)
    {
        $user = $request->user();

        if ($request->has('name')) {
            $request->merge(['name' => trim((string) $request->input('name', ''))]);
        }
        if ($request->has('email')) {
            $request->merge(['email' => strtolower(trim((string) $request->input('email', '')))]);
        }

        $data = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:120'],
            'email' => [
                'sometimes',
                'required',
                'email',
                'max:255',
                Rule::unique('users', 'email')->ignore($user->id),
                function (string $attribute, mixed $value, Closure $fail) use ($user): void {
                    $exists = User::query()
                        ->whereRaw('LOWER(email) = ?', [strtolower((string) $value)])
                        ->where('id', '!=', $user->id)
                        ->exists();
                    if ($exists) {
                        $fail('The email has already been taken.');
                    }
                },
            ],
            'password' => array_values(array_filter([
                'sometimes',
                'nullable',
                'string',
                'min:8',
                $request->has('password_confirmation') ? 'confirmed' : null,
            ])),
            'current_password' => ['required_with:password', 'string'],
        ]);

        $passwordChanged = false;
        if (! empty($data['password'])) {
            if (empty($data['current_password']) || ! Hash::check($data['current_password'], $user->password)) {
                return response()->json([
                    'message' => 'Current password is incorrect',
                    'errors' => ['current_password' => ['Current password is incorrect']],
                ], 422);
            }
            $user->password = $data['password'];
            $passwordChanged = true;
        }
        if (array_key_exists('name', $data)) {
            $user->name = $data['name'];
        }
        if (array_key_exists('email', $data)) {
            $user->email = $data['email'];
        }
        $user->save();

        if ($passwordChanged) {
            $currentTokenId = $user->currentAccessToken()?->id;
            if ($currentTokenId) {
                $user->tokens()->where('id', '!=', $currentTokenId)->delete();
            }
        }

        return response()->json([
            'message' => 'Profile updated successfully',
            'user' => $this->payload($user->fresh('role')),
        ]);
    }

    private function payload(User $user): array
    {
        return [
            'id' => $user->id,
            'name' => $user->name,
            'email' => $user->email,
            'role' => $user->role?->name,
            'permissions' => $user->permissionMap(),
        ];
    }
}
