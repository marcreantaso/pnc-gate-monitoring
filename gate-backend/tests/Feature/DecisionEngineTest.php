<?php

use App\Enums\CredentialType;
use App\Enums\GateDirection;
use App\Enums\UserStatus;
use App\Models\AccessSchedule;
use App\Models\Credential;
use App\Models\FaceProfile;
use App\Models\Gate;
use App\Models\GateFactor;
use App\Models\Presence;
use App\Models\User;
use App\Services\AccessDecisionService;
use Illuminate\Support\Facades\Hash;

function decisionEmbedding(): array
{
    return array_map(fn ($i) => 0.05 + (($i % 7) - 3) * 0.02, range(0, 127));
}

beforeEach(function () {
    $this->gate = Gate::create(['name' => 'Main Gate', 'location' => 'Test', 'online' => true]);
    $this->student = User::create([
        'display_id' => '2026-0001',
        'full_name' => 'Test Student',
        'email' => 'student@example.com',
        'password' => Hash::make('Password123!'),
        'role' => null,
        'department' => 'BSCS',
        'program' => 'BSCS',
        'year_level' => '3',
        'section' => 'A',
        'status' => UserStatus::Active,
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
        'embedding' => decisionEmbedding(),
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
    $this->service = app(AccessDecisionService::class);
});

function issueToken($test, GateDirection $direction = GateDirection::In): string
{
    return $test->service->issueAttemptToken($test->gate, $test->credential, $direction);
}

it('grants matching face and updates presence with duration', function () {
    $result = $this->service->verify(issueToken($this), $this->gate, GateDirection::In, decisionEmbedding());

    expect($result['decision'])->toBe('GRANTED')
        ->and($result['reason'])->toBe('FACE_MATCHED')
        ->and($result['log']->duration_ms)->not->toBeNull()
        ->and($result['log']->factors['face'])->toBe('pass')
        ->and($this->student->presence->fresh()->is_inside)->toBeTrue();
});

it('denies mismatched face', function () {
    $wrong = array_map(fn ($v) => -$v, decisionEmbedding());
    $result = $this->service->verify(issueToken($this), $this->gate, GateDirection::In, $wrong);

    expect($result['decision'])->toBe('DENIED')
        ->and($result['reason'])->toBe('FACE_MISMATCH');
});

it('denies inactive users', function () {
    $this->student->update(['status' => UserStatus::Suspended]);
    $result = $this->service->verify(issueToken($this), $this->gate, GateDirection::In, decisionEmbedding());

    expect($result['reason'])->toBe('USER_INACTIVE');
});

it('denies direction mismatch', function () {
    $result = $this->service->verify(issueToken($this, GateDirection::Out), $this->gate, GateDirection::Out, decisionEmbedding());

    expect($result['reason'])->toBe('PRESENCE_MISMATCH');
});

it('retries when liveness is required but missing, then grants', function () {
    GateFactor::where('gate_id', $this->gate->id)->update(['liveness_required' => true]);
    $token = issueToken($this);

    $retry = $this->service->verify($token, $this->gate, GateDirection::In, decisionEmbedding(), false);
    expect($retry['decision'])->toBe('RETRY')
        ->and($retry['reason'])->toBe('LIVENESS_FAILED');

    $granted = $this->service->verify($token, $this->gate, GateDirection::In, decisionEmbedding(), true);
    expect($granted['decision'])->toBe('GRANTED');
});

it('denies outside configured schedules', function () {
    AccessSchedule::create([
        'gate_id' => $this->gate->id,
        'user_type' => 'student',
        'day_of_week' => (int) now()->format('w'),
        'start_time' => now()->copy()->addHours(2)->format('H:i:s'),
        'end_time' => now()->copy()->addHours(3)->format('H:i:s'),
        'enabled' => true,
    ]);

    $result = $this->service->verify(issueToken($this), $this->gate, GateDirection::In, decisionEmbedding());

    expect($result['reason'])->toBe('SCHEDULE_DENIED');
});

it('denies in maintenance mode', function () {
    $this->gate->update(['maintenance_mode' => true, 'maintenance_message' => 'Closed']);

    $result = $this->service->verify(issueToken($this), $this->gate, GateDirection::In, decisionEmbedding());

    expect($result['reason'])->toBe('MAINTENANCE_MODE');
});

it('denies invalid attempt tokens', function () {
    $result = $this->service->verify('invalid-token', $this->gate, GateDirection::In, decisionEmbedding());

    expect($result['decision'])->toBe('DENIED')
        ->and($result['reason'])->toBe('ATTEMPT_TOKEN_INVALID')
        ->and($result['log']->user_id)->toBeNull();
});
