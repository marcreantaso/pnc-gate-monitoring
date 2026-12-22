<?php

use App\Enums\UserRole;
use App\Models\Camera;
use App\Models\Gate;
use App\Models\User;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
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
    Sanctum::actingAs($this->admin);
});

function cameraPayload(array $overrides = []): array
{
    return array_merge([
        'name' => 'iPhone Camera',
        'gate_id' => null,
        'source_type' => 'stream',
        'rtsp_url' => 'rtsp://iphoneuser:secretpass@192.168.1.50:554/stream1',
        'rotation' => 0,
        'mirror' => false,
        'gateway_stream_key' => 'iphone-main',
        'enabled' => true,
    ], $overrides);
}

it('accepts private LAN stream urls and never returns the url to the browser', function () {
    $response = $this->postJson('/api/cameras', cameraPayload());

    $response->assertCreated()
        ->assertJsonPath('data.sourceType', 'stream')
        ->assertJsonPath('data.hasRtspUrl', true)
        ->assertJsonMissingPath('data.rtsp_url')
        ->assertJsonMissingPath('data.rtsp_url_encrypted');

    expect($response->getContent())->not->toContain('secretpass');
    expect(Camera::first()->rtsp_url_encrypted)->toBe('rtsp://iphoneuser:secretpass@192.168.1.50:554/stream1');
});

it('rejects public stream addresses and non-rtsp/http schemes', function () {
    $this->postJson('/api/cameras', cameraPayload(['rtsp_url' => 'rtsp://8.8.8.8:554/stream1']))
        ->assertUnprocessable()
        ->assertJsonValidationErrors('rtsp_url');

    $this->postJson('/api/cameras', cameraPayload(['rtsp_url' => 'ftp://192.168.1.50/stream']))
        ->assertUnprocessable()
        ->assertJsonValidationErrors('rtsp_url');
});

it('accepts webcam sources without a url', function () {
    $this->postJson('/api/cameras', cameraPayload([
        'name' => 'Webcam',
        'source_type' => 'webcam',
        'rtsp_url' => null,
        'gateway_stream_key' => 'webcam-main',
    ]))->assertCreated()->assertJsonPath('data.sourceType', 'webcam');
});

it('forwards test-connection to the vision service and returns its verdict', function () {
    Http::fake(['*8766/sources/test' => Http::response([
        'ok' => true, 'reason' => null, 'width' => 1280, 'height' => 720, 'fps' => 24.0, 'previewFrame' => 'abc',
    ], 200)]);

    $this->postJson('/api/cameras/test-connection', [
        'source_type' => 'stream',
        'rtsp_url' => 'rtsp://192.168.1.50:554/stream1',
        'rotation' => 90,
        'mirror' => true,
    ])->assertOk()
        ->assertJsonPath('data.ok', true)
        ->assertJsonPath('data.width', 1280);

    Http::assertSent(fn ($request) => str_contains($request->url(), '/sources/test')
        && $request['rotation'] === 90
        && $request['mirror'] === true);
});

it('reports a readable failure when the vision service is down', function () {
    Http::fake(['*8766/sources/test' => Http::response(['error' => 'boom'], 500)]);

    $this->postJson('/api/cameras/test-connection', [
        'source_type' => 'webcam',
    ])->assertOk()->assertJsonPath('data.ok', false);
});

it('opens the camera source on the vision service for a recognition session', function () {
    $camera = Camera::create([
        'name' => 'iPhone Camera',
        'source_type' => 'stream',
        'rotation' => 90,
        'mirror' => true,
        'rtsp_url_encrypted' => 'rtsp://iphoneuser:secretpass@192.168.1.50:554/stream1',
        'gateway_stream_key' => 'iphone-main',
        'enabled' => true,
    ]);

    Http::fake(['*8766/sources/open' => Http::response(['ok' => true], 200)]);

    $response = $this->postJson('/api/cameras/recognition-token', ['camera_id' => $camera->id]);

    $response->assertOk()
        ->assertJsonPath('data.source', 'camera-'.$camera->id);
    expect($response->getContent())->not->toContain('secretpass');

    Http::assertSent(fn ($request) => str_contains($request->url(), '/sources/open')
        && $request['source_id'] === 'camera-'.$camera->id
        && $request['url'] === 'rtsp://iphoneuser:secretpass@192.168.1.50:554/stream1'
        && $request['rotation'] === 90);
});

it('stores per-camera recognition settings and forwards them to the vision service', function () {
    $response = $this->postJson('/api/cameras', cameraPayload([
        'gateway_stream_key' => 'settings-main',
        'detect_width' => 1920,
        'min_face_width' => 100,
        'recognition_config' => [
            'roi' => ['x' => 0.1, 'y' => 0.2, 'w' => 0.8, 'h' => 0.6],
            'min_sharpness' => 45,
            'min_brightness' => 55,
        ],
    ]));

    $response->assertCreated()
        ->assertJsonPath('data.detectWidth', 1920)
        ->assertJsonPath('data.minFaceWidth', 100)
        ->assertJsonPath('data.recognitionConfig.min_sharpness', 45);

    $camera = Camera::first();
    Http::fake(['*8766/sources/open' => Http::response(['ok' => true], 200)]);
    $this->postJson('/api/cameras/recognition-token', ['camera_id' => $camera->id])->assertOk();

    Http::assertSent(fn ($request) => str_contains($request->url(), '/sources/open')
        && $request['detect_width'] === 1920
        && $request['min_face_width'] === 100
        && $request['recognition_config']['roi']['w'] === 0.8
        && $request['recognition_config']['min_brightness'] === 55);

    $this->postJson('/api/cameras', cameraPayload([
        'gateway_stream_key' => 'settings-bad',
        'detect_width' => 100,
    ]))->assertUnprocessable()->assertJsonValidationErrors('detect_width');
});

it('rejects ROI rectangles outside the image or with non-positive size', function () {
    $this->postJson('/api/cameras', cameraPayload([
        'gateway_stream_key' => 'roi-outside',
        'recognition_config' => ['roi' => ['x' => 0.8, 'y' => 0.0, 'w' => 0.5, 'h' => 1.0]],
    ]))->assertUnprocessable()->assertJsonValidationErrors('recognition_config.roi');

    $this->postJson('/api/cameras', cameraPayload([
        'gateway_stream_key' => 'roi-zero',
        'recognition_config' => ['roi' => ['x' => 0.0, 'y' => 0.0, 'w' => 0, 'h' => 1.0]],
    ]))->assertUnprocessable()->assertJsonValidationErrors('recognition_config.roi');
});
