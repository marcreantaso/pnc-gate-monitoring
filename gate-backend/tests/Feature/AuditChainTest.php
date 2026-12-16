<?php

use App\Enums\SecurityEventType;
use App\Enums\UserRole;
use App\Models\SecurityLog;
use App\Models\User;
use App\Services\SecurityLogService;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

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
});

it('records and verifies a hash chain', function () {
    $audit = app(SecurityLogService::class);
    $audit->record(SecurityEventType::AuthLogin, $this->admin, null, []);
    $audit->record(SecurityEventType::CredentialCreated, $this->admin, null, ['user_id' => 42]);
    $audit->record(SecurityEventType::DataExported, $this->admin, null, ['dataset' => 'students', 'row_count' => 3]);

    $result = $audit->verifyChain();

    expect($result['ok'])->toBeTrue()
        ->and($result['count'])->toBe(3)
        ->and(SecurityLog::count())->toBe(3);
});

it('detects tampering with a stored row', function () {
    $audit = app(SecurityLogService::class);
    $audit->record(SecurityEventType::AuthLogin, $this->admin, null, []);
    $firstId = DB::table('security_logs')->oldest('id')->value('id');
    DB::table('security_logs')->where('id', $firstId)->update(['row_hash' => str_repeat('a', 64)]);

    $audit->verifyChain();
})->throws(RuntimeException::class);

it('is append-only', function () {
    $audit = app(SecurityLogService::class);
    $log = $audit->record(SecurityEventType::AuthLogin, $this->admin, null, []);

    $log->update(['event_type' => SecurityEventType::AuthLogout]);
})->throws(LogicException::class);
