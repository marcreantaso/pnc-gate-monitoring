<?php

use App\Enums\CredentialType;
use App\Enums\UserRole;
use App\Models\Credential;
use App\Models\FaceProfile;
use App\Models\Gate;
use App\Models\GateFactor;
use App\Models\Presence;
use App\Models\SecurityLog;
use App\Models\User;
use App\Policies\CameraPolicy;
use App\Services\FaceMatchService;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;

function faceVec(int $seed = 1): array
{
    return array_map(fn ($i) => sin($i * 1.37 + $seed * 2.11) + 0.5 * sin($i * 0.71 + $seed * 5.3), range(0, 127));
}

function fakeJpegUpload(): UploadedFile
{
    // Minimal valid 1x1 JPEG (GD extension is unavailable in this env).
    $bytes = base64_decode('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////2wBDAf//////////////////////////////////////////////////////////////////////////////////////wAARCAAQABADAREAAhEBAxEB/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/xAAUAQEAAAAAAAAAAAAAAAAAAAAA/8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAwDAQACEQMRAD8AvwH/2Q==');
    $path = tempnam(sys_get_temp_dir(), 'face').'.jpg';
    file_put_contents($path, $bytes);

    return new UploadedFile($path, 'frame.jpg', 'image/jpeg', null, true);
}

function makeStudent(string $displayId, string $name, ?string $model): User
{
    $student = User::create([
        'display_id' => $displayId,
        'full_name' => $name,
        'email' => strtolower($displayId).'@example.com',
        'password' => Hash::make('Password123!'),
        'role' => null,
        'department' => 'BSCS',
        'program' => 'BSCS',
        'status' => 'active',
    ]);
    Presence::create(['user_id' => $student->id, 'is_inside' => false]);
    FaceProfile::create([
        'user_id' => $student->id,
        'embedding' => faceVec(1),
        'samples_count' => 3,
        'consented_at' => now(),
        'model' => $model,
        'model_version' => $model ? '2021dec' : null,
    ]);

    return $student;
}

beforeEach(function () {
    $this->admin = User::create([
        'display_id' => 'ADMIN001',
        'full_name' => 'System Administrator',
        'email' => 'admin@example.com',
        'password' => Hash::make('Password123!'),
        'role' => UserRole::Admin,
        'department' => 'MIS',
        'status' => 'active',
    ]);
    $this->gate = Gate::create(['name' => 'Main Gate', 'location' => 'Test', 'online' => true]);
    $this->student = makeStudent('2026-0001', 'Enrolled Student', 'sface');
    Credential::create([
        'user_id' => $this->student->id,
        'type' => CredentialType::Barcode,
        'value' => 'TEST-0001',
        'active' => true,
    ]);
    GateFactor::create([
        'gate_id' => $this->gate->id,
        'user_type' => 'student',
        'enabled' => true,
        'require_face' => true,
        'liveness_required' => false,
    ]);
    Sanctum::actingAs($this->admin);
});

it('grants on identical sface embedding (cosine 1.0) and denies opposite', function () {
    $profile = $this->student->faceProfile;
    $service = app(FaceMatchService::class);

    expect($service->evaluate($profile, faceVec(1))['outcome'])->toBe('GRANTED')
        ->and($service->evaluate($profile, array_map(fn ($v) => -$v, faceVec(1)))['outcome'])->toBe('DENIED');
});

it('never matches a legacy profile from another model', function () {
    $legacy = makeStudent('2026-0002', 'Legacy Student', null);
    $service = app(FaceMatchService::class);

    expect($service->evaluate($legacy->faceProfile, faceVec(1))['outcome'])->toBe('REENROLL_REQUIRED');
});

it('serves the gallery only with the vision secret and logs every fetch', function () {
    config(['gate.vision.internal_secret' => 'gallery-secret']);
    makeStudent('2026-0003', 'Legacy Student', null);

    $this->getJson('/api/internal/face-gallery')->assertUnauthorized();

    $this->withHeader('X-Vision-Secret', 'gallery-secret')
        ->getJson('/api/internal/face-gallery')
        ->assertOk()
        ->assertJsonPath('data.0.display_id', '2026-0001')
        ->assertJsonPath('data.0.department', 'BSCS')
        ->assertJsonPath('data.0.model', 'sface');

    expect(SecurityLog::where('event_type', 'face.gallery_fetched')->count())->toBe(1);
});

it('forwards enrollment frames to the vision service and saves sface embeddings', function () {
    $other = makeStudent('2026-0004', 'New Student', null);
    // Not enrolled after all: remove legacy profile created by helper.
    $other->faceProfile->delete();

    Http::fake(['*8766/embed' => Http::response([
        'ok' => true,
        'embedding' => faceVec(3),
        'quality' => ['width' => 150, 'sharpness' => 120.0, 'frontal' => true],
        'reason' => null,
    ], 200)]);

    $this->post('/api/users/'.$other->id.'/face-profile', [
        'consented' => '1',
        'frame' => fakeJpegUpload(),
    ], ['Accept' => 'application/json'])->assertOk();

    $profile = $other->fresh()->faceProfile;
    expect($profile->model)->toBe('sface')
        ->and($profile->samples_count)->toBe(1);

    Http::assertSent(fn ($request) => str_contains($request->url(), '/embed'));
});

it('blocks duplicate enrollment and names the already-enrolled student', function () {
    $other = makeStudent('2026-0005', 'Copycat Student', null);
    $other->faceProfile->delete();

    Http::fake(['*8766/embed' => Http::response([
        'ok' => true,
        'embedding' => faceVec(1), // identical to Enrolled Student's face
        'quality' => ['width' => 150, 'sharpness' => 120.0, 'frontal' => true],
        'reason' => null,
    ], 200)]);

    $this->post('/api/users/'.$other->id.'/face-profile', [
        'consented' => '1',
        'frame' => fakeJpegUpload(),
    ], ['Accept' => 'application/json'])
        ->assertUnprocessable()
        ->assertJsonFragment(['frame' => ['This face is already enrolled for Enrolled Student (2026-0001). Enrollment blocked.']]);
});

it('rejects enrollment frames the vision service cannot use', function () {
    $other = makeStudent('2026-0006', 'Blurry Student', null);
    $other->faceProfile->delete();

    Http::fake(['*8766/embed' => Http::response([
        'ok' => false,
        'embedding' => null,
        'quality' => ['width' => 40],
        'reason' => 'face too small (40px, need 80px) — move closer',
    ], 200)]);

    $this->post('/api/users/'.$other->id.'/face-profile', [
        'consented' => '1',
        'frame' => fakeJpegUpload(),
    ], ['Accept' => 'application/json'])->assertUnprocessable();
});

it('rejects HEIF content uploaded as a .jpg enrollment frame', function () {
    $other = makeStudent('2026-0007', 'Heif Student', null);
    $other->faceProfile->delete();

    Http::fake(['*8766/embed' => Http::response([
        'ok' => true,
        'embedding' => faceVec(3),
        'quality' => [],
        'reason' => null,
    ], 200)]);

    $path = tempnam(sys_get_temp_dir(), 'heif').'.jpg';
    file_put_contents($path, str_repeat("\0", 4).'ftypheic'.str_repeat('c', 64));
    $frame = new UploadedFile($path, 'frame.jpg', 'image/jpeg', null, true);

    $this->post('/api/users/'.$other->id.'/face-profile', [
        'consented' => '1',
        'frame' => $frame,
    ], ['Accept' => 'application/json'])->assertUnprocessable();

    expect($other->fresh()->faceProfile)->toBeNull();
    Http::assertNotSent(fn ($request) => str_contains($request->url(), '/embed'));
});

it('only admins may view identities on the camera recognition stream', function () {
    $policy = new CameraPolicy;

    expect($policy->viewIdentities($this->admin))->toBeTrue()
        ->and($policy->viewIdentities($this->student))->toBeFalse();

    $this->postJson('/api/cameras/recognition-token')
        ->assertOk()
        ->assertJsonPath('data.canSeeIdentities', true)
        ->assertJsonStructure(['data' => ['token', 'wsUrl', 'expiresAt', 'galleryCount']]);

    expect(SecurityLog::where('event_type', 'camera.identity_viewed')->count())->toBe(1);
});
