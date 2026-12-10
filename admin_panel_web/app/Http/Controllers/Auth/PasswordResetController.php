<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\Request;

class PasswordResetController extends Controller
{
    public function update(Request $request)
    {
        $email = strtolower(trim((string) $request->input('email', '')));
        $request->merge(['email' => $email]);

        $data = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required', 'string', 'min:8', 'confirmed'],
        ]);

        $user = User::query()->whereRaw('LOWER(email) = ?', [$email])->first();

        if (! $user || ! $user->status) {
            return response()->json(['message' => 'No active account found for this email.'], 422);
        }

        $user->password = $data['password']; // hashed by the model cast
        $user->save();
        $user->tokens()->delete();

        return response()->json([
            'message' => 'Password updated successfully',
            'email' => $user->email,
        ]);
    }
}