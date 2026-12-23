<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\SecurityEventType;
use App\Enums\UserStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\EnrollFaceRequest;
use App\Http\Requests\StoreCredentialRequest;
use App\Http\Requests\StoreUserRequest;
use App\Http\Requests\UpdateUserRequest;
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
use Illuminate\Validation\ValidationException;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

class EnrollmentController extends Controller
{
    public function index(): JsonResponse
    {
        $this->authorize('viewAny', User::class);
        $perPage = min(max((int) request()->query('per_page', 25), 1), 100);
        $search = trim((string) request()->query('search', ''));
        $users = User::with(['credentials', 'faceProfile', 'presence'])
            ->when($search !== '', function ($query) use ($search) {
                $term = '%'.$search.'%';
                $query->where(fn ($q) => $q
                    ->where('full_name', 'like', $term)
                    ->orWhere('display_id', 'like', $term)
                    ->orWhere('department', 'like', $term));
            })
            ->when(request()->filled('department'), fn ($query) => $query->where('department', request()->query('department')))
            ->when(request()->filled('program'), fn ($query) => $query->where('program', request()->query('program')))
            ->when(request()->filled('year_level'), fn ($query) => $query->where('year_level', request()->query('year_level')))
            ->when(request()->filled('status'), fn ($query) => $query->where('status', request()->query('status')))
            ->latest('id')
            ->paginate($perPage)
            ->withQueryString();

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

    public function updateUser(UpdateUserRequest $request, User $user, SecurityLogService $audit): JsonResponse
    {
        $this->authorize('update', $user);
        $user->update($request->validated());
        $audit->record(SecurityEventType::UserUpdated, $request->user(), $user, [], $request);

        return response()->json(['data' => new UserResource($user->load(['credentials', 'faceProfile', 'presence']))]);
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

    public function archiveCredential(User $user, Credential $credential, SecurityLogService $audit): JsonResponse
    {
        $this->authorize('update', $credential);
        abort_if($credential->user_id !== $user->id, 404);
        $credential->update(['archived_at' => $credential->archived_at === null ? now() : null]);
        $audit->record(SecurityEventType::CredentialArchived, request()->user(), $credential, [
            'user_id' => $user->id,
            'archived' => $credential->archived_at !== null,
        ], request());

        return response()->json(['data' => new UserResource($user->load(['credentials', 'faceProfile', 'presence']))]);
    }

    public function destroyCredential(User $user, Credential $credential, SecurityLogService $audit): JsonResponse
    {
        $this->authorize('delete', $credential);
        abort_if($credential->user_id !== $user->id, 404);
        $audit->record(SecurityEventType::CredentialDeleted, request()->user(), $credential, [
            'user_id' => $user->id,
            'type' => $credential->type->value,
        ], request());
        $credential->delete();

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

    public function enrollFace(EnrollFaceRequest $request, User $user, SecurityLogService $audit, \App\Services\VisionClientService $vision, \App\Services\EnrollmentImageValidator $images): JsonResponse
    {
        $this->authorize('update', new FaceProfile);
        $profile = FaceProfile::firstOrNew(['user_id' => $user->id]);
        $count = (int) ($profile->samples_count ?? 0);
        $enrollmentQuality = null;

        if ($request->hasFile('frame')) {
            // Primary path: frame → vision service (server-to-server) → embedding.
            $pose = (string) $request->input('pose', 'front');
            $frameBytes = (string) file_get_contents($request->file('frame')->getRealPath());
            // Signature decides, not the uploaded filename: HEIF content
            // renamed to .jpg is rejected here with a readable reason.
            $rejection = $images->rejectionReason($frameBytes, $request->file('frame')->getClientOriginalExtension());
            if ($rejection !== null) {
                throw ValidationException::withMessages(['frame' => 'Enrollment image rejected: '.$rejection.'.']);
            }
            try {
                $embedded = $vision->embedJpeg($frameBytes, $pose);
            } catch (\RuntimeException $e) {
                throw ValidationException::withMessages(['frame' => $e->getMessage()]);
            }
            if (!$embedded['ok'] || $embedded['embedding'] === null) {
                throw ValidationException::withMessages(['frame' => $embedded['reason'] ?? 'No usable face found in the frame.']);
            }
            $incoming = $embedded['embedding'];
            $enrollmentQuality = $embedded['quality'] ?? [];
            $this->assertNotDuplicate($incoming, $user->id, $audit);

            $model = (string) config('gate.face.model');
            $existing = $profile->embedding;
            // Profile (left/right) samples are captured and validated but do
            // not shift the averaged embedding: SFace is trained on frontal
            // faces, so mixing them in can degrade recognition.
            if ($pose === 'front') {
                if ($count > 0 && $profile->model === $model && is_array($existing) && count($existing) === count($incoming)) {
                    $averaged = [];
                    foreach ($incoming as $i => $value) {
                        $averaged[$i] = (((float) $existing[$i] * $count) + $value) / ($count + 1);
                    }
                    $profile->embedding = self::renormalize($averaged);
                } else {
                    $profile->embedding = self::renormalize($incoming);
                }
                $profile->model = $model;
                $profile->model_version = (string) config('gate.face.model_version');
            } elseif (!is_array($existing) || $existing === []) {
                $profile->embedding = self::renormalize($incoming);
                $profile->model = $model;
                $profile->model_version = (string) config('gate.face.model_version');
            }
        } else {
            // Legacy embedding path (not used by the enrollment UI anymore).
            if ($profile->model === config('gate.face.model')) {
                throw ValidationException::withMessages(['embedding' => 'This student is enrolled with camera capture. Re-enroll with a camera frame.']);
            }
            $incoming = array_map('floatval', $request->input('embedding'));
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
            $profile->model = 'face-api';
            $profile->model_version = null;
        }

        $profile->samples_count = $count + 1;
        $profile->consented_at ??= now();
        $profile->save();
        $vision->reloadGallery();
        $audit->record(SecurityEventType::FaceEnrolled, $request->user(), $profile, [
            'user_id' => $user->id,
            'samples_count' => $profile->samples_count,
            'model' => $profile->model,
            'quality' => $enrollmentQuality,
        ], $request);

        return response()->json(['data' => new UserResource($user->load(['credentials', 'faceProfile', 'presence']))]);
    }

    public function destroyFace(User $user, SecurityLogService $audit, \App\Services\VisionClientService $vision): JsonResponse
    {
        $profile = $user->faceProfile;
        abort_if($profile === null, 404, 'This person has no face profile.');
        $this->authorize('delete', $profile);
        $audit->record(SecurityEventType::FaceProfileDeleted, request()->user(), $profile, [
            'user_id' => $user->id,
            'samples_count' => $profile->samples_count,
        ], request());
        $profile->delete();
        $vision->reloadGallery();

        return response()->json(['data' => new UserResource($user->load(['credentials', 'faceProfile', 'presence']))]);
    }

    public function resetFaces(\Illuminate\Http\Request $request, SecurityLogService $audit, \App\Services\VisionClientService $vision): JsonResponse
    {
        $this->authorize('viewAny', User::class);
        $request->validate(['confirmation' => ['required', 'in:RESET']]);

        \Illuminate\Support\Facades\Artisan::call('backup:database');
        $count = FaceProfile::query()->count();
        FaceProfile::query()->delete();
        $audit->record(SecurityEventType::FaceProfilesReset, $request->user(), null, ['deleted' => $count], $request);
        $vision->reloadGallery();

        return response()->json(['data' => ['deleted' => $count]]);
    }

    /**
     * Block enrolling a face that already matches another student.
     *
     * @param  array<int, float>  $incoming
     */
    private function assertNotDuplicate(array $incoming, int $excludeUserId, SecurityLogService $audit): void
    {
        $settings = app(\App\Services\SettingsService::class);
        $threshold = (float) $settings->get('face_cosine_threshold');
        $margin = (float) $settings->get('face_margin');
        $scores = [];
        // Every usable profile counts, whatever model it was enrolled with:
        // an old-model face is still the same person.
        $others = FaceProfile::query()
            ->with('user')
            ->where('user_id', '!=', $excludeUserId)
            ->whereNotNull('embedding')
            ->whereNotNull('consented_at')
            ->where('samples_count', '>', 0)
            ->get();
        foreach ($others as $other) {
            if (!is_array($other->embedding) || $other->user === null) {
                continue;
            }
            $scores[] = [\App\Services\FaceMatchService::cosine($other->embedding, $incoming), $other];
        }
        if ($scores === []) {
            return;
        }
        usort($scores, fn ($a, $b) => $b[0] <=> $a[0]);
        [$bestScore, $best] = $scores[0];
        $secondScore = $scores[1][0] ?? null;

        $duplicate = $bestScore >= $threshold
            && ($secondScore === null || $bestScore - $secondScore >= $margin);

        if ($duplicate) {
            $audit->record(SecurityEventType::FaceDuplicateRejected, request()->user(), $best, [
                'matched_user_id' => $best->user_id,
                'score' => round($bestScore, 4),
            ], request());
            throw ValidationException::withMessages([
                'frame' => "This face is already enrolled for {$best->user->full_name} ({$best->user->display_id}). Enrollment blocked.",
            ]);
        }
    }

    /**
     * @param  array<int, float>  $embedding
     * @return array<int, float>
     */
    private static function renormalize(array $embedding): array
    {
        $norm = sqrt(array_sum(array_map(fn ($v) => (float) $v * (float) $v, $embedding)));
        if ($norm <= 0.0) {
            return $embedding;
        }

        return array_map(fn ($v) => (float) $v / $norm, $embedding);
    }
}
