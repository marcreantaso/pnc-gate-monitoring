<?php

use App\Enums\UserRole;
use App\Models\Gate;
use App\Models\SecurityLog;
use App\Models\User;
use App\Services\SecurityLogService;
use Illuminate\Support\Facades\Hash;

beforeEach(function () {
    $this->admin = User::create([
        'display_id' => 'ADMIN001',
        'full_name' => 'System Administrator',
        'email' => 'admin@pnc.edu.ph',
        'password' => Hash::make('Password123!'),
        'role' => UserRole::Admin,
        'department' => 'MIS',
        'status' => 'active',
    ]);
    Gate::create(['name' => 'Main Gate', 'location' => 'Entrance', 'online' => true]);
    Gate::create(['name' => 'Main Gate', 'location' => 'Entrance duplicate', 'online' => true]);
    Gate::create(['name' => 'Back Gate', 'location' => 'Rear', 'online' => true]);

    User::create([
        'display_id' => '2026-9001',
        'full_name' => 'Test Student',
        'email' => 'test.one@example.com',
        'password' => Hash::make('Password123!'),
        'role' => null,
        'department' => 'BSCS',
        'status' => 'active',
    ]);

    app(SecurityLogService::class)->record(
        \App\Enums\SecurityEventType::AuthLoginFailed,
        null,
        null,
        ['display_id' => 'ADMIN001'],
        null,
    );
});

it('deletes nothing in dry-run mode', function () {
    $this->artisan('data:purge-prototype')->assertExitCode(0);

    expect(User::where('email', 'test.one@example.com')->exists())->toBeTrue()
        ->and(Gate::where('name', 'Main Gate')->count())->toBe(2)
        ->and(SecurityLog::count())->toBe(1);
});

it('purges prototype rows with --force but keeps reference data and the audit chain', function () {
    $this->artisan('data:purge-prototype --force')->assertExitCode(0);

    expect(User::where('email', 'test.one@example.com')->exists())->toBeFalse()
        ->and(User::where('display_id', 'ADMIN001')->exists())->toBeTrue()
        ->and(Gate::where('name', 'Main Gate')->count())->toBe(1)
        ->and(Gate::where('name', 'Back Gate')->exists())->toBeTrue()
        ->and(SecurityLog::count())->toBe(1);
});
