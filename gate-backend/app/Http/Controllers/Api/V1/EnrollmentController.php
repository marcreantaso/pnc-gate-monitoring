<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\SecurityEventType;
use App\Enums\UserStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\EnrollFaceRequest;
use App\Http\Requests\StoreCredentialRequest;
use App\Http\Requests\StoreUserRequest;
use App\Http\Resources\UserResource;
use App\Models\Credential;
use App\Models\FaceProfile;
use App\Models\Presence;
use App\Enums\CredentialType;
use App\Http\Requests\ReplaceCredentialRequest;
use App\Models\User;
use App\Services\SecurityLogService;
use App\Services\SignedQrService;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

class EnrollmentController extends Controller
{
    public function index(): JsonResponse
    {
        $this->authorize('viewAny', User::class);
        $perPage = min(max((int) request()->query('per_page', 25), 1), 100);
        $users = User::with(['credentials', 'faceProfile', 'presence'])->latest('id')->paginate($perPage);

        return response()->json([
            'data' => UserResource::collection($users),
            'meta' => [
                'current_page' => $users->currentPage(),
                'last_page' => $users->lastPage(),
                'per_page' => $users->perPage(),
                'total' => $users->total(),
            ],
        ]);
    }

    public function storeUser(StoreUserRequest $request, SecurityLogService $audit): JsonResponse
    {
        $this->authorize('create', User::class);
        $user = User::create([
            'display_id' => $request->string('display_id'),
            'full_name' => $request->string('full_name'),
            'email' => $request->string('email'),
            'password' => Hash::make(Str::random(24)),
            'role' => $request->input('role'),
            'department' => $request->string('department'),
            'program' => $request->input('program'),
            'year_level' => $request->input('year_level'),
            'section' => $request->input('section'),
            'status' => $request->input('status', UserStatus::Active->value),
        ]);

        Presence::create(['user_id' => $user->id, 'is_inside' => false]);
        $audit->record(SecurityEventType::UserCreated, $request->user(), $user, [], $request);

        return response()->json(['data' => new UserResource($user->load(['credentials', 'faceProfile', 'presence']))], 201);
    }

    public function storeCredential(StoreCredentialRequest $request, User $user, SecurityLogService $audit, SignedQrService $qr): JsonResponse
    {
        $this->authorize('create', Credential::class);
        $type = CredentialType::from($request->string('type')->toString());
        $credential = $user->credentials()->create([
            'type' => $type,
            'value' => $type === CredentialType::Qr ? Str::random(64) : $request->string('value')->toString(),
            'active' => true,
        ]);
        if ($type === CredentialType::Qr) {
            $credential->update(['value' => $qr->generate($credential)]);
        }
        $audit->record(SecurityEventType::CredentialCreated, $request->user(), $credential, [
            'user_id' => $user->id,
            'type' => $credential->type->value,
        ], $request);

        return response()->json(['data' => new UserResource($user->load(['credentials', 'faceProfile', 'presence']))], 201);
    }

    public function toggleCredential(User $user, Credential $credential, SecurityLogService $audit): JsonResponse
    {
        $this->authorize('update', $credential);
        abort_if($credential->user_id !== $user->id, 404);
        $credential->update(['active' => !$credential->active]);
        $audit->record(SecurityEventType::CredentialToggled, request()->user(), $credential, [
            'user_id' => $user->id,
            'active' => $credential->active,
        ], request());

        return response()->json(['data' => new UserResource($user->load(['credentials', 'faceProfile', 'presence']))]);
    }

    public function toggleStatus(User $user, SecurityLogService $audit): JsonResponse
    {
        $this->authorize('update', $user);
        $user->update(['status' => $user->status === UserStatus::Active ? UserStatus::Suspended : UserStatus::Active]);
        $audit->record(SecurityEventType::UserStatusChanged, request()->user(), $user, [
            'status' => $user->status->value,
        ], request());

        return response()->json(['data' => new UserResource($user->load(['credentials', 'faceProfile', 'presence']))]);
    }

    public function revokeCredential(User $user, Credential $credential, SecurityLogService $audit): JsonResponse
    {
        $this->authorize('update', $credential);
        abort_if($credential->user_id !== $user->id, 404);
        $credential->update(['active' => false, 'revoked_at' => now()]);
        $audit->record(SecurityEventType::CredentialRevoked, request()->user(), $credential, [
            'user_id' => $user->id,
            'type' => $credential->type->value,
        ], request());

        return response()->json(['data' => new UserResource($user->load(['credentials', 'faceProfile', 'presence']))]);
    }

    public function replaceCredential(ReplaceCredentialRequest $request, User $user, Credential $credential, SecurityLogService $audit, SignedQrService $qr): JsonResponse
    {
        $this->authorize('update', $credential);
        abort_if($credential->user_id !== $user->id, 404);

        $replacement = $user->credentials()->create([
            'type' => $credential->type,
            'value' => $credential->type === CredentialType::Qr ? Str::random(64) : $request->string('value')->toString(),
            'active' => true,
        ]);
        if ($credential->type === CredentialType::Qr) {
            $replacement->update(['value' => $qr->generate($replacement)]);
        }
        $credential->update(['active' => false, 'revoked_at' => now(), 'replaced_by_id' => $replacement->id]);
        $audit->record(SecurityEventType::CredentialReplaced, $request->user(), $credential, [
            'user_id' => $user->id,
            'replaced_by_id' => $replacement->id,
        ], $request);

        return response()->json(['data' => new UserResource($user->load(['credentials', 'faceProfile', 'presence']))]);
    }

    public function enrollFace(EnrollFaceRequest $request, User $user, SecurityLogService $audit): JsonResponse
    {
        $this->authorize('update', new FaceProfile);
        $profile = FaceProfile::firstOrNew(['user_id' => $user->id]);
        $incoming = array_map('floatval', $request->input('embedding'));
        $count = (int) ($profile->samples_count ?? 0);
        $existing = $profile->embedding;

        if ($count > 0 && is_array($existing) && count($existing) === count($incoming)) {
            $averaged = [];
            foreach ($incoming as $i => $value) {
                $averaged[$i] = (((float) $existing[$i] * $count) + $value) / ($count + 1);
            }
            $profile->embedding = $averaged;
        } else {
            $profile->embedding = $incoming;
        }

        $profile->samples_count = $count + 1;
        $profile->consented_at ??= now();
        $profile->save();
        $audit->record(SecurityEventType::FaceEnrolled, $request->user(), $profile, [
            'user_id' => $user->id,
            'samples_count' => $profile->samples_count,
        ], $request);

        return response()->json(['data' => new UserResource($user->load(['credentials', 'faceProfile', 'presence']))]);
    }
}
