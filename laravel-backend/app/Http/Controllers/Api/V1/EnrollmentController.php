<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\UserStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\EnrollFaceRequest;
use App\Http\Requests\StoreCredentialRequest;
use App\Http\Requests\StoreUserRequest;
use App\Http\Resources\UserResource;
use App\Models\Credential;
use App\Models\FaceProfile;
use App\Models\Presence;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

class EnrollmentController extends Controller
{
    public function index(): JsonResponse
    {
        $users = User::with(['credentials', 'faceProfile', 'presence'])->latest('id')->get();
        return response()->json(['data' => UserResource::collection($users)]);
    }

    public function storeUser(StoreUserRequest $request): JsonResponse
    {
        $user = User::create([
            'display_id' => $request->string('display_id'),
            'full_name' => $request->string('full_name'),
            'email' => $request->string('email'),
            'password' => Hash::make(Str::random(24)),
            'role' => $request->input('role'),
            'department' => $request->string('department'),
            'status' => $request->input('status', UserStatus::Active->value),
        ]);

        Presence::create(['user_id' => $user->id, 'is_inside' => false]);

        return response()->json(['data' => new UserResource($user->load(['credentials', 'faceProfile', 'presence']))], 201);
    }

    public function storeCredential(StoreCredentialRequest $request, User $user): JsonResponse
    {
        $user->credentials()->create([
            'type' => $request->string('type'),
            'value' => $request->string('value'),
            'active' => true,
        ]);

        return response()->json(['data' => new UserResource($user->load(['credentials', 'faceProfile', 'presence']))], 201);
    }

    public function toggleCredential(User $user, Credential $credential): JsonResponse
    {
        abort_if($credential->user_id !== $user->id, 404);
        $credential->update(['active' => !$credential->active]);

        return response()->json(['data' => new UserResource($user->load(['credentials', 'faceProfile', 'presence']))]);
    }

    public function enrollFace(EnrollFaceRequest $request, User $user): JsonResponse
    {
        $profile = FaceProfile::firstOrNew(['user_id' => $user->id]);
        $profile->embedding = $request->input('embedding', array_fill(0, 8, 0.25));
        $profile->samples_count = ($profile->samples_count ?? 0) + 1;
        $profile->consented_at ??= now();
        $profile->save();

        return response()->json(['data' => new UserResource($user->load(['credentials', 'faceProfile', 'presence']))]);
    }
}
