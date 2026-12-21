<?php

use Illuminate\Support\Facades\Http;

beforeEach(function () {
    $this->dir = sys_get_temp_dir().'/audit-'.uniqid();
    mkdir($this->dir.'/EMP001', 0777, true);
    mkdir($this->dir.'/EMP002', 0777, true);
    mkdir($this->dir.'/EMP003', 0777, true);
    $jpeg = "\xFF\xD8\xFF\xE0".str_repeat('a', 32);
    file_put_contents($this->dir.'/EMP001/good.jpg', $jpeg);
    file_put_contents($this->dir.'/EMP001/Valinado01.jpg', str_repeat("\0", 4).'ftypheic'.str_repeat('c', 32));
    file_put_contents($this->dir.'/EMP002/kb_trinidad_02jpg', $jpeg.'-kb');
    file_put_contents($this->dir.'/EMP002/copy.jpg', $jpeg);
    file_put_contents($this->dir.'/EMP003/photo.jog', $jpeg.'-jog');
});

afterEach(function () {
    exec('rm -rf '.escapeshellarg($this->dir));
});

it('faces:audit-photos reports signature, duplicate and filename problems without changing files', function () {
    $before = [];
    foreach (glob($this->dir.'/*/*') as $file) {
        $before[$file] = sha1_file($file);
    }

    $this->artisan('faces:audit-photos', ['folder' => $this->dir])
        ->expectsOutputToContain('5 problem(s) found')
        ->assertSuccessful();

    foreach ($before as $file => $hash) {
        expect(sha1_file($file))->toBe($hash);
    }
});

it('employees:sync skips HEIF-disguised photos by signature', function () {
    mkdir($this->dir.'/EMP009', 0777, true);
    file_put_contents($this->dir.'/EMP009/disguised.jpg', str_repeat("\0", 4).'ftypheic'.str_repeat('c', 32));
    $csv = $this->dir.'/sync.csv';
    file_put_contents($csv, "employee_id,name,image_path\nEMP009,Heif Person,employee_pics/EMP009/disguised.jpg\n");

    $embedding = array_map(fn ($i) => sin($i * 1.37) + 0.5 * sin($i * 0.71), range(0, 127));
    Http::fake([
        '*8766/embed' => Http::response(['ok' => true, 'embedding' => $embedding, 'quality' => [], 'reason' => null], 200),
        '*8766/reload-gallery' => Http::response(['galleryCount' => 0], 200),
    ]);

    $this->artisan('employees:sync', ['csv' => $csv, 'images' => $this->dir, '--create-missing' => true])
        ->assertSuccessful();

    expect(\App\Models\User::where('display_id', 'EMP009')->first())->toBeNull();
    Http::assertNotSent(fn ($request) => str_contains($request->url(), '/embed'));
});
