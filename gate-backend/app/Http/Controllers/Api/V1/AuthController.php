<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\SecurityEventType;
use App\Enums\UserRole;
use App\Enums\UserStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\LoginRequest;
use App\Http\Resources\UserResource;
use App\Models\User;
use App\Services\SecurityLogService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;

class AuthController extends Controller
{
    public function login(LoginRequest $request, SecurityLogService $audit): JsonResponse
    {
        $user = User::with(['credentials', 'faceProfile', 'presence'])
            ->where('display_id', $request->string('display_id'))
            ->where('status', UserStatus::Active->value)
            ->where('role', UserRole::Admin->value)
            ->first();

        if (!$user || !Hash::check($request->string('password'), $user->password)) {
            $candidate = User::where('display_id', $request->string('display_id'))->first();
            $audit->record(SecurityEventType::AuthLoginFailed, $candidate, null, [
                'display_id' => $request->string('display_id')->toString(),
            ], $request);

            return response()->json(['message' => 'Invalid administrator credentials.'], 401);
        }

        Auth::guard('web')->login($user);
        $request->session()->regenerate();
        $audit->record(SecurityEventType::AuthLogin, $user, null, [], $request);
        $audit->record(SecurityEventType::DeviceTokenIssued, $user, null, ['type' => 'session'], $request);

        return response()->json([
            'user' => new UserResource($user),
        ]);
    }

    public function me(Request $request): JsonResponse
    {
        $user = $request->user()->load(['credentials', 'faceProfile', 'presence']);
        return response()->json([
            'user' => new UserResource($user),
        ]);
    }

    public function logout(Request $request, SecurityLogService $audit): JsonResponse
    {
        $audit->record(SecurityEventType::DeviceTokenRevoked, $request->user(), null, ['type' => 'session'], $request);
        $audit->record(SecurityEventType::AuthLogout, $request->user(), null, [], $request);
        Auth::guard('web')->logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return response()->json(['status' => 'logged_out']);
    }
}
