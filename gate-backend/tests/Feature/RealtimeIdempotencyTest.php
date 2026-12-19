<?php

use App\Enums\CredentialType;
use App\Enums\UserRole;
use App\Events\GateStatusChanged;
use App\Models\AccessLog;
use App\Models\Credential;
use App\Models\FaceProfile;
use App\Models\Gate;
use App\Models\GateFactor;
use App\Models\Presence;
use App\Models\SecurityLog;
use App\Models\User;
use App\Services\HeartbeatService;
use Illuminate\Support\Facades\Event;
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
    $this->gate = Gate::create(['name' => 'Main Gate', 'location' => 'Test', 'online' => true]);
    $this->student = User::create([
        'display_id' => '2026-0001',
        'full_name' => 'Test Student',
        'email' => 'student@example.com',
        'password' => Hash::make('Password123!'),
        'role' => null,
        'department' => 'BSCS',
        'status' => 'active',
    ]);
    Presence::create(['user_id' => $this->student->id, 'is_inside' => false]);
    $this->credential = Credential::create([
        'user_id' => $this->student->id,
        'type' => CredentialType::Barcode,
        'value' => 'TEST-0001',
        'active' => true,
    ]);
    FaceProfile::create([
        'user_id' => $this->student->id,
        'embedding' => array_map(fn ($i) => 0.05 + (($i % 7) - 3) * 0.02, range(0, 127)),
        'model' => 'sface',
        'model_version' => '2021dec',
        'samples_count' => 1,
        'consented_at' => now(),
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

it('replays a retried scan with the same attempt token exactly once', function () {
    $payload = ['gate_id' => $this->gate->id, 'direction' => 'IN', 'credential_type' => 'BARCODE', 'credential_value' => 'TEST-0001'];

    $first = $this->withHeader('Idempotency-Key', 'scan-key-1')->postJson('/api/gate/scan', $payload);
    $second = $this->withHeader('Idempotency-Key', 'scan-key-1')->postJson('/api/gate/scan', $payload);

    $first->assertOk();
    expect($second->json('attemptToken'))->toBe($first->json('attemptToken'))
        ->and(SecurityLog::where('event_type', 'device_token.issued')->count())->toBe(1);
});

it('replays a retried verify without writing a second access log', function () {
    $scan = $this->postJson('/api/gate/scan', [
        'gate_id' => $this->gate->id, 'direction' => 'IN',
        'credential_type' => 'BARCODE', 'credential_value' => 'TEST-0001',
    ]);
    $attempt = $scan->json('attemptToken');

    $payload = [
        'attempt_token' => $attempt,
        'gate_id' => $this->gate->id,
        'direction' => 'IN',
        'embedding' => array_map(fn ($i) => 0.05 + (($i % 7) - 3) * 0.02, range(0, 127)),
        'model' => 'sface',
        'model_version' => '2021dec',
        'liveness_passed' => false,
    ];
    $first = $this->withHeader('Idempotency-Key', 'verify-key-1')->postJson('/api/gate/verify', $payload);
    $second = $this->withHeader('Idempotency-Key', 'verify-key-1')->postJson('/api/gate/verify', $payload);

    $first->assertOk()->assertJsonPath('decision', 'GRANTED');
    expect($second->json('log.id'))->toBe($first->json('log.id'))
        ->and(AccessLog::where('user_id', $this->student->id)->count())->toBe(1);
});

it('broadcasts gate status only when the effective status flips', function () {
    Event::fake([GateStatusChanged::class]);
    $service = app(HeartbeatService::class);

    $service->record($this->gate, 'controller', 'controller-1', 'online');
    $service->record($this->gate, 'controller', 'controller-1', 'online');

    Event::assertDispatchedTimes(GateStatusChanged::class, 1);
});
