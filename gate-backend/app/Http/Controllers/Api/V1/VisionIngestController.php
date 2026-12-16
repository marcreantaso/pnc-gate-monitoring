<?php

namespace App\Http\Controllers\Api\V1;

use App\Events\CameraEventOccurred;
use App\Http\Controllers\Controller;
use App\Models\Camera;
use App\Models\CameraEvent;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;

class VisionIngestController extends Controller
{
    public function store(Request $request): JsonResponse
    {
        $secret = (string) config('gate.vision.internal_secret');
        abort_if($secret === '', 503, 'Vision ingest is not configured.');
        abort_unless(
            hash_equals($secret, (string) $request->header('X-Vision-Secret', '')),
            401,
            'Invalid vision secret.',
        );

        $data = $request->validate([
            'camera_id' => ['required', 'integer', 'exists:cameras,id'],
            'track_id' => ['required', 'string', 'max:120'],
            'direction' => ['required', Rule::in(['IN', 'OUT'])],
            'timestamp' => ['required', 'date'],
            'snapshot_base64' => ['nullable', 'string'],
            'metadata' => ['sometimes', 'array'],
        ]);

        $snapshotPath = null;
        if (!empty($data['snapshot_base64'])) {
            $binary = base64_decode($data['snapshot_base64'], true);
            if ($binary !== false && strlen($binary) <= 5_000_000) {
                $snapshotPath = 'camera-snapshots/'.now()->format('YmdHis').'-camera'.$data['camera_id'].'-'.$data['track_id'].'.jpg';
                Storage::disk('local')->put($snapshotPath, $binary);
            }
        }

        $event = CameraEvent::create([
            'camera_id' => $data['camera_id'],
            'track_id' => $data['track_id'],
            'direction' => $data['direction'],
            'event_at' => $data['timestamp'],
            'snapshot_path' => $snapshotPath,
            'metadata' => $data['metadata'] ?? null,
        ]);

        try {
            CameraEventOccurred::dispatch($event);
        } catch (\Throwable) {
            // Informational only: broadcast failure must not fail ingest.
        }

        return response()->json(['data' => ['id' => $event->id]], 201);
    }
}
