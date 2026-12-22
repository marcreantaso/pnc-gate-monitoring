<?php

use App\Enums\UserRole;
use App\Models\FaceProfile;
use App\Models\Presence;
use App\Models\SecurityLog;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Laravel\Sanctum\Sanctum;

function dupVec(int $seed = 1): array
{
    return array_map(fn ($i) => sin($i * 1.37 + $seed * 2.11) + 0.5 * sin($i * 0.71 + $seed * 5.3), range(0, 127));
}

function dupJpeg(): UploadedFile
{
    $bytes = base64_decode('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////2wBDAf//////////////////////////////////////////////////////////////////////////////////////wAARCAAQABADAREAAhEBAxEB/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/xAAUAQEAAAAAAAAAAAAAAAAAAAAA/8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAwDAQACEQMRAD8AvwH/2Q==');
    $path = tempnam(sys_get_temp_dir(), 'dup').'.jpg';
    file_put_contents($path, $bytes);

    return new UploadedFile($path, 'frame.jpg', 'image/jpeg', null, true);
}

function dupStudent(string $id, string $name, ?array $embedding, ?string $model = 'sface'): User
{
    $user = User::create([
        'display_id' => $id,
        'full_name' => $name,
        'email' => strtolower($id).'@example.com',
        'password' => Hash::make('Password123!'),
        'role' => null,
        'department' => 'BSCS',
        'program' => 'BSCS',
        'status' => 'active',
    ]);
    Presence::create(['user_id' => $user->id, 'is_inside' => false]);
    if ($embedding !== null) {
        FaceProfile::create([
            'user_id' => $user->id,
            'embedding' => $embedding,
            'samples_count' => 2,
            'consented_at' => now(),
            'model' => $model,
        ]);
    }

    return $user;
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
    Sanctum::actingAs($this->admin);
    config(['gate.face.model' => 'sface']);
    Http::fake(['*8766/reload-gallery' => Http::response(['galleryCount' => 0], 200)]);
});

it('blocks enrolling the same face under a second student', function () {
    dupStudent('2026-0001', 'First Student', dupVec(1));
    $second = dupStudent('2026-0002', 'Second Student', null);

    Http::fake(['*8766/embed' => Http::response(['ok' => true, 'embedding' => dupVec(1), 'quality' => [], 'reason' => null], 200)]);

    $this->post('/api/users/'.$second->id.'/face-profile', [
        'consented' => '1',
        'frame' => dupJpeg(),
    ], ['Accept' => 'application/json'])->assertUnprocessable()
        ->assertJsonPath('errors.frame.0', fn ($msg) => str_contains($msg, 'already enrolled for First Student'));

    expect($second->fresh()->faceProfile)->toBeNull()
        ->and(SecurityLog::where('event_type', 'face.duplicate_rejected')->count())->toBe(1);
});

it('blocks duplicates against legacy-model profiles too', function () {
    dupStudent('2026-0003', 'Legacy Student', dupVec(2), null);
    $second = dupStudent('2026-0004', 'Second Student', null);

    Http::fake(['*8766/embed' => Http::response(['ok' => true, 'embedding' => dupVec(2), 'quality' => [], 'reason' => null], 200)]);

    $this->post('/api/users/'.$second->id.'/face-profile', [
        'consented' => '1',
        'frame' => dupJpeg(),
    ], ['Accept' => 'application/json'])->assertUnprocessable();
});

it('accepts a distinct face', function () {
    dupStudent('2026-0005', 'First Student', dupVec(1));
    $second = dupStudent('2026-0006', 'Second Student', null);

    Http::fake(['*8766/embed' => Http::response(['ok' => true, 'embedding' => dupVec(9), 'quality' => [], 'reason' => null], 200)]);

    $this->post('/api/users/'.$second->id.'/face-profile', [
        'consented' => '1',
        'frame' => dupJpeg(),
    ], ['Accept' => 'application/json'])->assertOk();

    expect($second->fresh()->faceProfile->samples_count)->toBe(1);
});

it('faces:reset is a dry run by default and deletes with force', function () {
    dupStudent('2026-0007', 'Enrolled', dupVec(1));

    $this->artisan('faces:reset')->assertSuccessful();
    expect(FaceProfile::count())->toBe(1);

    $this->artisan('faces:reset --force')->assertSuccessful();
    expect(FaceProfile::count())->toBe(0);
});
