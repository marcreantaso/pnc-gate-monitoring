<?php

use App\Enums\UserRole;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Laravel\Sanctum\Sanctum;

beforeEach(function () {
    $admin = User::create([
        'display_id' => 'ADMIN001',
        'full_name' => 'System Administrator',
        'email' => 'admin@example.com',
        'password' => bcrypt('Password123!'),
        'role' => UserRole::Admin,
        'department' => 'MIS',
        'status' => 'active',
    ]);
    Sanctum::actingAs($admin);
});

function studentCsvUpload(string $rows): UploadedFile
{
    $path = tempnam(sys_get_temp_dir(), 'students').'.csv';
    file_put_contents($path, "student_number,full_name,email,program,department,year,section,status\n".$rows);

    return new UploadedFile($path, 'students.csv', 'text/csv', null, true);
}

it('imports department as its own field, not copied from program', function () {
    $this->post('/api/students/import', [
        'file' => studentCsvUpload("2026-1001,Juan Dela Cruz,juan@example.com,BSCS,College of Computer Studies,2,A,active\n"),
    ], ['Accept' => 'application/json'])->assertOk()
        ->assertJsonPath('data.imported.0', '2026-1001');

    $user = User::where('display_id', '2026-1001')->first();
    expect($user->program)->toBe('BSCS')
        ->and($user->department)->toBe('College of Computer Studies');
});

it('falls back to Student department when the CSV cell is empty', function () {
    $this->post('/api/students/import', [
        'file' => studentCsvUpload("2026-1002,Ana Reyes,ana@example.com,BSIT,,1,B,active\n"),
    ], ['Accept' => 'application/json'])->assertOk();

    expect(User::where('display_id', '2026-1002')->first()->department)->toBe('Student');
});

it('exports department next to program', function () {
    User::create([
        'display_id' => '2026-1003', 'full_name' => 'Export Me', 'email' => 'export@example.com',
        'password' => bcrypt('x'), 'role' => null, 'department' => 'CCS', 'program' => 'BSCS',
        'status' => 'active',
    ]);

    $response = $this->get('/api/students/export');
    $response->assertOk();
    expect($response->streamedContent())
        ->toContain('program,department')
        ->toContain('BSCS,CCS');
});
