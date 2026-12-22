<?php

use App\Models\FaceProfile;
use App\Models\User;
use Illuminate\Support\Facades\Http;

function syncVec(int $seed = 1): array
{
    return array_map(fn ($i) => sin($i * 1.37 + $seed * 2.11) + 0.5 * sin($i * 0.71 + $seed * 5.3), range(0, 127));
}

beforeEach(function () {
    $this->dir = sys_get_temp_dir().'/sync-'.uniqid();
    mkdir($this->dir.'/EMP001', 0777, true);
    // Real JPEG magic bytes: sync validates signatures, not just extensions.
    file_put_contents($this->dir.'/EMP001/a.jpg', "\xFF\xD8\xFF\xE0jpeg-a");
    file_put_contents($this->dir.'/EMP001/b.jpg', "\xFF\xD8\xFF\xE0jpeg-b");
    file_put_contents($this->dir.'/EMP001/notes.txt', 'not an image');
    $this->csv = $this->dir.'/employees.csv';
    file_put_contents($this->csv, "employee_id,name,image_path\nEMP001,Kb Trinidad,employee_pics/EMP001/a.jpg\nEMP002,Other Person,employee_pics/EMP002/x.jpg\n");
});

afterEach(function () {
    exec('rm -rf '.escapeshellarg($this->dir));
});

it('enrolls employees from the csv and photo folders, ignoring non-images', function () {
    Http::fake([
        '*8766/embed' => Http::response(['ok' => true, 'embedding' => syncVec(1), 'quality' => [], 'reason' => null], 200),
        '*8766/reload-gallery' => Http::response(['galleryCount' => 1], 200),
    ]);

    $this->artisan('employees:sync', ['csv' => $this->csv, 'images' => $this->dir, '--create-missing' => true])
        ->assertSuccessful();

    $user = User::where('display_id', 'EMP001')->first();
    expect($user)->not->toBeNull()
        ->and($user->faceProfile->samples_count)->toBe(2)
        ->and($user->faceProfile->model)->toBe('sface');
    // EMP002 has no folder, so neither a user nor a profile is created.
    expect(User::where('display_id', 'EMP002')->first())->toBeNull();
});

it('skips a centroid that duplicates an existing face', function () {
    Http::fake([
        '*8766/embed' => Http::response(['ok' => true, 'embedding' => syncVec(1), 'quality' => [], 'reason' => null], 200),
        '*8766/reload-gallery' => Http::response(['galleryCount' => 1], 200),
    ]);
    $first = User::create(['display_id' => 'EMP001', 'full_name' => 'Kb', 'email' => 'emp001@example.com', 'password' => bcrypt('x'), 'department' => 'G', 'status' => 'active']);
    FaceProfile::create(['user_id' => $first->id, 'embedding' => syncVec(1), 'samples_count' => 1, 'consented_at' => now(), 'model' => 'sface']);

    $this->artisan('employees:sync', ['csv' => $this->csv, 'images' => $this->dir, '--create-missing' => true])
        ->assertSuccessful();

    expect(FaceProfile::where('user_id', '!=', $first->id)->count())->toBe(0);
});
