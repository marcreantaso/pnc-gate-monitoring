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
     * @return array{ok: bool, embedding: ?array, quality: array, reason: ?string}
     */
    public function embedJpeg(string $jpeg): array
    {
        $url = rtrim((string) config('gate.vision.service_url'), '/').'/embed';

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
