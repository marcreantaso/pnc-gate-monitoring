<?php

use App\Enums\CredentialType;
use App\Models\Credential;
use App\Models\Presence;
use App\Models\User;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;

beforeEach(function () {
    $this->admin = User::create([
        'display_id' => 'ADMIN001',
        'full_name' => 'System Administrator',
        'email' => 'admin@pnc.edu.ph',
        'password' => Hash::make('Password123!'),
        'role' => 'admin',
        'department' => 'MIS / CCS',
        'status' => 'active',
    ]);
    $this->student = User::create([
        'display_id' => '2302510',
        'full_name' => 'Marc Gian Reantaso',
        'email' => '2302510@pnc.edu.ph',
        'password' => Hash::make('Password123!'),
        'role' => null,
        'department' => 'BSCS',
        'program' => 'BSCS',
        'status' => 'active',
    ]);
    Presence::create(['user_id' => $this->student->id, 'is_inside' => false]);
    $this->credential = Credential::create([
        'user_id' => $this->student->id,
        'type' => CredentialType::Qr,
        'value' => 'v1.test.token',
        'active' => true,
    ]);
    Sanctum::actingAs($this->admin);
});

it('archives and restores a credential', function () {
    $this->patchJson("/api/users/{$this->student->id}/credentials/{$this->credential->id}/archive")->assertOk();
    expect($this->credential->fresh()->archived_at)->not->toBeNull();

    $this->patchJson("/api/users/{$this->student->id}/credentials/{$this->credential->id}/archive")->assertOk();
    expect($this->credential->fresh()->archived_at)->toBeNull();
});

it('permanently deletes a credential and audits it', function () {
    $this->deleteJson("/api/users/{$this->student->id}/credentials/{$this->credential->id}")
        ->assertOk()
        ->assertJsonPath('data.credentials', []);

    expect(Credential::find($this->credential->id))->toBeNull();
    $this->assertDatabaseHas('security_logs', ['event_type' => 'credential.deleted']);
});

it('forbids non-admins from archiving or deleting', function () {
    $guard = User::create([
        'display_id' => 'GRD001',
        'full_name' => 'Guard',
        'email' => 'guard@pnc.edu.ph',
        'password' => Hash::make('Password123!'),
        'role' => null,
        'department' => 'Security',
        'status' => 'active',
    ]);
    Sanctum::actingAs($guard);

    $this->patchJson("/api/users/{$this->student->id}/credentials/{$this->credential->id}/archive")->assertForbidden();
    $this->deleteJson("/api/users/{$this->student->id}/credentials/{$this->credential->id}")->assertForbidden();
    expect($this->credential->fresh())->not->toBeNull();
});

it('denies gate scan for an archived credential', function () {
    $gate = \App\Models\Gate::create(['name' => 'Main', 'location' => 'Entrance', 'online' => true]);
    $this->credential->update(['archived_at' => now()]);

    $this->postJson('/api/gate/scan', [
        'gate_id' => $gate->id,
        'direction' => 'IN',
        'credential_type' => 'QR',
        'credential_value' => 'v1.test.token',
    ])->assertNotFound();
});
