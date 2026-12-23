<?php

namespace App\Services;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;
use RuntimeException;

/**
 * Server-to-server client for the stateless OpenCV vision service.
 * The service token/secret never leaves Laravel; browsers only ever
 * talk to Laravel.
 */
class VisionClientService
{
    /**
     * @param  string  $pose  front|left|right - profile poses relax the
     *                        frontal gate on the vision service
     * @return array{ok: bool, embedding: ?array, quality: array, reason: ?string}
     */
    public function embedJpeg(string $jpeg, string $pose = 'front'): array
    {
        $url = rtrim((string) config('gate.vision.service_url'), '/').'/embed';
        if (in_array($pose, ['left', 'right'], true)) {
            $url .= '?pose='.$pose;
        }

        try {
            $response = Http::timeout(10)
                ->withBody($jpeg, 'image/jpeg')
                ->post($url);
        } catch (ConnectionException) {
            throw new RuntimeException('Face recognition service is offline. Frame was not processed.');
        }

        if ($response->status() === 503) {
            throw new RuntimeException('Face recognition service is unavailable: '.($response->json('reason') ?? 'model files missing on the vision service.'));
        }

        if (!$response->successful()) {
            throw new RuntimeException('Face recognition service returned HTTP '.$response->status().'.');
        }

        $data = $response->json();

        return [
            'ok' => (bool) ($data['ok'] ?? false),
            'embedding' => isset($data['embedding']) && is_array($data['embedding']) ? array_map('floatval', $data['embedding']) : null,
            'quality' => is_array($data['quality'] ?? null) ? $data['quality'] : [],
            'reason' => $data['reason'] ?? null,
        ];
    }

    /**
     * Ask the vision service to open (or keep open) a capture source.
     * Stream URLs travel only from Laravel to the service on localhost.
     *
     * @param  array{source_id: string, type: string, url: ?string, rotation: int, mirror: bool}  $source
     */
    public function openSource(array $source): void
    {
        $url = rtrim((string) config('gate.vision.service_url'), '/').'/sources/open';

        try {
            Http::timeout(10)->acceptJson()->post($url, $source);
        } catch (ConnectionException) {
            // The WebSocket stream reports "service offline" readably;
            // failing to pre-open a source must not break the session.
        }
    }

    /**
     * Ask the vision service to test-open a source for a few seconds.
     *
     * @param  array{type: string, url: ?string, rotation: int, mirror: bool}  $source
     * @return array{ok: bool, reason: ?string, width: ?int, height: ?int, fps: ?float, previewFrame: ?string}
     */
    public function testSource(array $source): array
    {
        $url = rtrim((string) config('gate.vision.service_url'), '/').'/sources/test';

        try {
            $response = Http::timeout(15)->acceptJson()->post($url, $source);
        } catch (ConnectionException) {
            return ['ok' => false, 'reason' => 'Vision service offline. Is gate-vision running?', 'width' => null, 'height' => null, 'fps' => null, 'previewFrame' => null];
        }

        if (!$response->successful()) {
            return ['ok' => false, 'reason' => 'Vision service returned HTTP '.$response->status().'.', 'width' => null, 'height' => null, 'fps' => null, 'previewFrame' => null];
        }

        return [
            'ok' => (bool) ($response->json('ok') ?? false),
            'reason' => $response->json('reason'),
            'width' => $response->json('width'),
            'height' => $response->json('height'),
            'fps' => $response->json('fps'),
            'previewFrame' => $response->json('previewFrame'),
        ];
    }

    /**
     * Tell the vision service to re-fetch the enrolled gallery now, so a
     * just-enrolled face is recognized immediately instead of on the
     * next periodic refresh. Fire-and-forget: the periodic refresh
     * remains the fallback.
     */
    public function reloadGallery(): void
    {
        $url = rtrim((string) config('gate.vision.service_url'), '/').'/reload-gallery';

        try {
            Http::timeout(10)->acceptJson()->post($url);
        } catch (ConnectionException) {
            // Enrollment already saved; the periodic gallery refresh
            // on the vision service will pick the face up shortly.
        }
    }

    /**
     * @return array{status: string, modelsLoaded: bool, galleryCount: int, cameraOpen: bool}
     */
    public function health(): array
    {
        $url = rtrim((string) config('gate.vision.service_url'), '/').'/health';

        try {
            $response = Http::timeout(3)->get($url);
        } catch (ConnectionException) {
            return ['status' => 'offline', 'modelsLoaded' => false, 'galleryCount' => 0, 'cameraOpen' => false];
        }

        if (!$response->successful()) {
            return ['status' => 'offline', 'modelsLoaded' => false, 'galleryCount' => 0, 'cameraOpen' => false];
        }

        return [
            'status' => (string) ($response->json('status') ?? 'offline'),
            'modelsLoaded' => (bool) ($response->json('modelsLoaded') ?? false),
            'galleryCount' => (int) ($response->json('galleryCount') ?? 0),
            'cameraOpen' => (bool) ($response->json('cameraOpen') ?? false),
        ];
    }
}
