<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\RateLimiter;

class PasswordResetController extends Controller
{
    public function sendOtp(Request $request)
    {
        $data = $request->validate(['email' => ['required', 'email']]);
        $email = strtolower(trim($data['email']));
        $user = User::query()->whereRaw('LOWER(email) = ?', [$email])->first();

        if ($user && $user->status) {
            $otp = (string) random_int(100000, 999999);
            Cache::put("pwd_otp:$email", Hash::make($otp), now()->addMinutes(10));

            Mail::raw("Your password reset OTP is $otp. It is valid for 10 minutes.",
                fn ($m) => $m->to($user->email)->subject('Password Reset OTP'));
        }

        return response()->json(['message' => 'If the account exists, an OTP has been sent.']);
    }

    public function update(Request $request)
    {
        $email = strtolower(trim((string) $request->input('email', '')));
        $request->merge(['email' => $email]);

        $data = $request->validate([
            'email' => ['required', 'email'],
            'otp' => ['required', 'digits:6'],
            'password' => ['required', 'string', 'min:8', 'confirmed'],
        ]);

        $key = "pwd_otp_try:$email";
        $hash = Cache::get("pwd_otp:$email");
        $user = User::query()->whereRaw('LOWER(email) = ?', [$email])->first();

        if (RateLimiter::tooManyAttempts($key, 5) || ! $hash || ! Hash::check($data['otp'], $hash)
            || ! $user || ! $user->status) {
            RateLimiter::hit($key, 600);

            return response()->json(['message' => 'Invalid or expired OTP.'], 422);
        }

        // The model's 'hashed' cast hashes this
        $user->password = $data['password'];
        $user->save();
        $user->tokens()->delete();

        Cache::forget("pwd_otp:$email");
        RateLimiter::clear($key);

        return response()->json([
            'message' => 'Password updated successfully',
            'email' => $user->email,
        ]);
    }
}