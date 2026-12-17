<?php

use App\Models\Presence;
use App\Models\PresenceSnapshot;
use App\Models\User;
use App\Services\ReportService;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Artisan;

beforeEach(function () {
    foreach (range(1, 3) as $i) {
        $user = User::create([
            'display_id' => "2026-10{$i}",
            'full_name' => "Student {$i}",
            'email' => "student{$i}@school.edu.ph",
            'password' => Hash::make('Password123!'),
            'role' => null,
            'department' => 'BSCS',
            'status' => 'active',
        ]);
        Presence::create(['user_id' => $user->id, 'is_inside' => $i <= 2]);
    }
});

it('records one idempotent snapshot per hour from real presence rows', function () {
    Artisan::call('presence:snapshot');
    Artisan::call('presence:snapshot');

    expect(PresenceSnapshot::count())->toBe(1)
        ->and(PresenceSnapshot::first()->inside_count)->toBe(2);
});

it('reports null for hours without snapshots instead of estimating', function () {
    PresenceSnapshot::create(['inside_count' => 2, 'recorded_at' => now()->startOfHour()]);

    $report = app(ReportService::class)->populationReport('daily', now('Asia/Manila')->toDateString());

    $values = collect($report['buckets'])->pluck('inside');
    expect($values->filter()->count())->toBe(1)
        ->and($values->filter(fn ($v) => $v === null)->count())->toBe(23)
        ->and($report['source'])->toBe('presence_snapshots')
        ->and($report['currentInside'])->toBe(2);
});
