<?php

namespace App\Services;

use App\Models\Camera;
use App\Models\GateHeartbeat;

class CameraService
{
    public function __construct(private readonly HeartbeatService $heartbeats) {}

    public function statusFor(Camera $camera): string
    {
        if (!$camera->enabled) {
            return 'disabled';
        }

        $heartbeat = GateHeartbeat::where('gate_id', $camera->gate_id)
            ->where('device_type', 'camera')
            ->where('device_key', $camera->gateway_stream_key)
            ->first();

        return $heartbeat ? $this->heartbeats->effectiveStatus($heartbeat) : 'unknown';
    }

    public function viewToken(Camera $camera): array
    {
        $gateway = rtrim((string) config('gate.vision.gateway_url'), '/');
        $expires = now()->addMinutes(5);
        $payload = rtrim(strtr(base64_encode(json_encode([
            'camera_id' => $camera->id,
            'exp' => $expires->timestamp,
        ])), '+/', '-_'), '=');
        $signature = hash_hmac('sha256', $payload, $this->key());
        $token = $payload.'.'.$signature;

        return [
            'cameraId' => $camera->id,
            'streamUrl' => $gateway !== ''
                ? $gateway.'/'.$camera->gateway_stream_key.'/index.m3u8?token='.$token
                : null,
            'connected' => $gateway !== '',
            'expiresAt' => $expires->toJSON(),
        ];
    }

    /**
     * Short-lived token for the OpenCV recognition WebSocket. The vision
     * service verifies the HMAC and strips identities when the payload
     * does not allow them, so names never depend on client-side hiding.
     *
     * @return array{token: string, wsUrl: string, expiresAt: string, canSeeIdentities: bool}
     */
    public function recognitionToken(bool $canSeeIdentities): array
    {
        $expires = now()->addSeconds(60);
        $payload = rtrim(strtr(base64_encode(json_encode([
            'exp' => $expires->timestamp,
            'identities' => $canSeeIdentities,
        ])), '+/', '-_'), '=');
        $secret = (string) (config('gate.vision.identity_secret') ?: config('app.key'));
        $signature = hash_hmac('sha256', $payload, $secret);

        return [
            'token' => $payload.'.'.$signature,
            'wsUrl' => (string) config('gate.vision.ws_url'),
            'expiresAt' => $expires->toJSON(),
            'canSeeIdentities' => $canSeeIdentities,
        ];
    }

    private function key(): string
    {
        $key = (string) config('app.key');
        if (str_starts_with($key, 'base64:')) {
            $decoded = base64_decode(substr($key, 7), true);

            return $decoded === false ? $key : $decoded;
        }

        return $key;
    }
}
