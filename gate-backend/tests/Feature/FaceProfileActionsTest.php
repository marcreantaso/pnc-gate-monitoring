<?php

use App\Enums\UserRole;
use App\Models\FaceProfile;
use App\Models\Presence;
use App\Models\User;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Laravel\Sanctum\Sanctum;

function actionStudent(string $id, string $name): User
{
    $user = User::create([
        'display_id' => $id,
        'full_name' => $name,
        'email' => strtolower($id).'@example.com',
        'password' => Hash::make('Password123!'),
        'role' => null,
        'department' => 'BSCS',
        'status' => 'active',
    ]);
    Presence::create(['user_id' => $user->id, 'is_inside' => false]);
    FaceProfile::create([
        'user_id' => $user->id,
        'embedding' => array_fill(0, 128, 0.1),
        'samples_count' => 2,
        'consented_at' => now(),
        'model' => 'sface',
    ]);

    return $user;
}

beforeEach(function () {
    Http::fake(['*8766/reload-gallery' => Http::response(['galleryCount' => 0], 200)]);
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
});

it('deletes one face profile and audits it', function () {
    $student = actionStudent('2026-0101', 'First Student');

    $this->deleteJson("/api/users/{$student->id}/face-profile")
        ->assertOk()
        ->assertJsonPath('data.faceProfile.samplesCount', 0);

    expect($student->fresh()->faceProfile)->toBeNull();
    $this->assertDatabaseHas('security_logs', ['event_type' => 'face.profile_deleted']);
});

it('returns 404 when the person has no face profile', function () {
    $user = User::create(['display_id' => '2026-0102', 'full_name' => 'No Face', 'email' => 'noface@example.com', 'password' => Hash::make('x'), 'role' => null, 'department' => 'G', 'status' => 'active']);
    $this->deleteJson("/api/users/{$user->id}/face-profile")->assertNotFound();
});

it('requires the RESET confirmation to reset all profiles', function () {
    actionStudent('2026-0103', 'First Student');
    actionStudent('2026-0104', 'Second Student');

    $this->postJson('/api/faces/reset', [])->assertUnprocessable();
    $this->postJson('/api/faces/reset', ['confirmation' => 'reset'])->assertUnprocessable();
    expect(FaceProfile::count())->toBe(2);

    $this->postJson('/api/faces/reset', ['confirmation' => 'RESET'])
        ->assertOk()
        ->assertJsonPath('data.deleted', 2);
    expect(FaceProfile::count())->toBe(0);
    $this->assertDatabaseHas('security_logs', ['event_type' => 'face.profiles_reset']);
});

it('forbids non-admins', function () {
    $student = actionStudent('2026-0105', 'Student');
    $other = User::create(['display_id' => '2026-0106', 'full_name' => 'Other', 'email' => 'other@example.com', 'password' => Hash::make('x'), 'role' => null, 'department' => 'G', 'status' => 'active']);
    Sanctum::actingAs($other);

    $this->deleteJson("/api/users/{$student->id}/face-profile")->assertForbidden();
    $this->postJson('/api/faces/reset', ['confirmation' => 'RESET'])->assertForbidden();
});
