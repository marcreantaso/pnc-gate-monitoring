<?php

use App\Enums\UserRole;
use App\Models\Gate;
use App\Models\User;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;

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
    $this->student = User::create([
        'display_id' => '2026-0001',
        'full_name' => 'Test Student',
        'email' => 'student@example.com',
        'password' => Hash::make('Password123!'),
        'role' => null,
        'department' => 'BSCS',
        'status' => 'active',
    ]);
    $this->gate = Gate::create(['name' => 'Main Gate', 'location' => 'Test', 'online' => true]);
});

it('allows admin to list users and update settings', function () {
    Sanctum::actingAs($this->admin);

    $this->getJson('/api/users')->assertOk();
    $this->putJson('/api/settings', ['campus_name' => 'Test Campus'])->assertOk()
        ->assertJsonPath('data.campus_name', 'Test Campus');
});

it('forbids students from management endpoints', function () {
    Sanctum::actingAs($this->student);

    $this->getJson('/api/users')->assertForbidden();
    $this->getJson('/api/settings')->assertForbidden();
    $this->getJson('/api/security-logs')->assertForbidden();
    $this->postJson('/api/gate/scan', [
        'gate_id' => $this->gate->id,
        'direction' => 'IN',
        'credential_type' => 'BARCODE',
        'credential_value' => 'TEST-0001',
    ])->assertForbidden();
});

it('requires a valid password for emergency release', function () {
    Sanctum::actingAs($this->admin);

    $this->postJson("/api/gates/{$this->gate->id}/emergency-release", [
        'password' => 'wrong-password',
        'reason' => 'Fire drill test',
    ])->assertUnprocessable();
});
