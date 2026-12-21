<?php

use App\Models\FaceProfile;
use App\Models\Presence;
use App\Models\User;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;

function npyVec(int $seed): array
{
    return array_map(fn ($i) => sin($i * 1.37 + $seed * 2.11) + 0.5 * sin($i * 0.71 + $seed * 5.3), range(0, 127));
}

function writeNpy(string $path, array $rows): void
{
    $shape = [count($rows), count($rows[0])];
    $header = "{'descr': '<f4', 'fortran_order': False, 'shape': (".implode(', ', $shape)."), }";
    $total = 10 + strlen($header) + 1;
    $header .= str_repeat(' ', (64 - $total % 64) % 64)."\n";
    $data = '';
    foreach ($rows as $row) {
        foreach ($row as $value) {
            $data .= pack('g', $value);
        }
    }
    file_put_contents($path, "\x93NUMPY".chr(1).chr(0).pack('v', strlen($header)).$header.$data);
}

function importUser(string $id, string $name): User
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

    return $user;
}

beforeEach(function () {
    Http::fake(['*8766/reload-gallery' => Http::response(['galleryCount' => 0], 200)]);
    $this->npy = tempnam(sys_get_temp_dir(), 'centroids').'.npy';
    $this->labels = tempnam(sys_get_temp_dir(), 'labels').'.json';
});

afterEach(function () {
    @unlink($this->npy);
    @unlink($this->labels);
});

it('imports centroids for existing users and skips duplicates', function () {
    $first = importUser('EMP001', 'First Person');
    FaceProfile::create([
        'user_id' => $first->id,
        'embedding' => npyVec(1),
        'samples_count' => 2,
        'consented_at' => now(),
        'model' => 'sface',
    ]);
    importUser('EMP002', 'Second Person');

    writeNpy($this->npy, [npyVec(1), npyVec(9)]); // row 0 duplicates EMP001, row 1 is new
    file_put_contents($this->labels, json_encode([
        ['index' => 0, 'employee_id' => 'EMP002', 'name' => 'Second Person', 'samples' => 3],
        ['index' => 1, 'employee_id' => 'EMP002', 'name' => 'Second Person', 'samples' => 3],
    ]));

    $this->artisan('faces:import-centroids', ['centroids' => $this->npy, 'labels' => $this->labels])
        ->assertSuccessful();

    $profile = User::where('display_id', 'EMP002')->first()->faceProfile;
    expect($profile)->not->toBeNull()
        ->and($profile->model)->toBe('sface')
        ->and($profile->samples_count)->toBe(3);
    // The duplicate row was refused, so EMP002 keeps the distinct embedding.
    $cosine = \App\Services\FaceMatchService::cosine($profile->embedding, npyVec(9));
    expect($cosine)->toBeGreaterThan(0.99);
});

it('skips unknown users unless --create-missing is given', function () {
    writeNpy($this->npy, [npyVec(5)]);
    file_put_contents($this->labels, json_encode([
        ['index' => 0, 'employee_id' => 'EMP404', 'name' => 'New Employee', 'samples' => 2],
    ]));

    $this->artisan('faces:import-centroids', ['centroids' => $this->npy, 'labels' => $this->labels])
        ->assertSuccessful();
    expect(User::where('display_id', 'EMP404')->exists())->toBeFalse();

    $this->artisan('faces:import-centroids', ['centroids' => $this->npy, 'labels' => $this->labels, '--create-missing' => true])
        ->assertSuccessful();
    $user = User::where('display_id', 'EMP404')->first();
    expect($user)->not->toBeNull()
        ->and($user->faceProfile->samples_count)->toBe(2);
});

it('rejects a file that is not a float32 npy', function () {
    file_put_contents($this->npy, 'not an npy');
    file_put_contents($this->labels, '[]');

    $this->artisan('faces:import-centroids', ['centroids' => $this->npy, 'labels' => $this->labels])
        ->assertFailed();
});
