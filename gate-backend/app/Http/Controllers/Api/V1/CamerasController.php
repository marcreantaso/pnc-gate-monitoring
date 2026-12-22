<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\SecurityEventType;
use App\Http\Controllers\Controller;
use App\Http\Requests\CameraRequest;
use App\Models\Camera;
use App\Models\CameraEvent;
use App\Services\CameraService;
use App\Services\SecurityLogService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

class CamerasController extends Controller
{
    public function index(CameraService $cameras): JsonResponse
    {
        $this->authorize('viewAny', Camera::class);

        return response()->json(['data' => Camera::with('gate')->orderBy('name')->get()->map(
            fn (Camera $c) => $this->serialize($c, $cameras),
        )]);
    }

    public function store(CameraRequest $request): JsonResponse
    {
        $this->authorize('create', Camera::class);
        $data = $request->validated();
        $data['source_type'] = $data['source_type'] ?? 'webcam';
        $data['rotation'] = $data['rotation'] ?? 0;
        $data['mirror'] = $data['mirror'] ?? false;
        $data['rtsp_url_encrypted'] = $data['rtsp_url'] ?? null;
        unset($data['rtsp_url']);
        $camera = Camera::create($data);

        return response()->json(['data' => $this->serialize($camera, app(CameraService::class))], 201);
    }

    public function update(CameraRequest $request, Camera $camera): JsonResponse
    {
        $this->authorize('update', $camera);
        $data = $request->validated();
        $data['source_type'] = $data['source_type'] ?? $camera->source_type ?? 'webcam';
        $data['rotation'] = $data['rotation'] ?? $camera->rotation ?? 0;
        $data['mirror'] = $data['mirror'] ?? $camera->mirror ?? false;
        if ($request->filled('rtsp_url')) {
            $data['rtsp_url_encrypted'] = $data['rtsp_url'];
        }
        unset($data['rtsp_url']);
        $camera->update($data);

        return response()->json(['data' => $this->serialize($camera, app(CameraService::class))]);
    }

    public function destroy(Camera $camera): JsonResponse
    {
        $this->authorize('delete', $camera);
        $camera->delete();

        return response()->json(['status' => 'deleted']);
    }

    public function viewToken(Request $request, Camera $camera, CameraService $cameras, SecurityLogService $audit): JsonResponse
    {
        $this->authorize('view', $camera);
        $audit->record(SecurityEventType::FootageViewed, $request->user(), $camera, [
            'gateway_stream_key' => $camera->gateway_stream_key,
        ], $request);

        return response()->json(['data' => $cameras->viewToken($camera)]);
    }

    public function features(): JsonResponse
    {
        $this->authorize('viewAny', Camera::class);

        return response()->json(['data' => [
            'yoloEnabled' => (bool) config('gate.vision.yolo_enabled'),
        ]]);
    }

    public function recognitionToken(Request $request, CameraService $cameras, SecurityLogService $audit, \App\Services\VisionClientService $vision): JsonResponse
    {
        $this->authorize('viewAny', Camera::class);
        $canSeeIdentities = $request->user()->can('viewIdentities', Camera::class);

        $sourceConfig = ['source_id' => 'webcam', 'type' => 'webcam', 'url' => null, 'rotation' => 0, 'mirror' => false, 'detect_width' => null, 'min_face_width' => null, 'recognition_config' => null];
        $subject = null;
        if ($request->filled('camera_id')) {
            $camera = Camera::findOrFail($request->integer('camera_id'));
            $subject = $camera;
            $sourceConfig = $cameras->sourceConfig($camera);
            if ($sourceConfig['type'] === 'stream' && empty($sourceConfig['url'])) {
                return response()->json(['message' => 'This camera has no stream URL configured.'], 422);
            }
        }

        // Only the vision service opens cameras; ask it (server-to-server)
        // to open this source before handing the browser the stream URL.
        $vision->openSource($sourceConfig);

        $audit->record(SecurityEventType::FootageViewed, $request->user(), $subject, [
            'source' => 'recognition',
            'source_id' => $sourceConfig['source_id'],
            'can_see_identities' => $canSeeIdentities,
        ], $request);
        if ($canSeeIdentities) {
            $audit->record(SecurityEventType::CameraIdentityViewed, $request->user(), $subject, [
                'source' => 'recognition',
                'source_id' => $sourceConfig['source_id'],
            ], $request);
        }

        $token = $cameras->recognitionToken($canSeeIdentities, $sourceConfig['source_id']);
        $galleryCount = \App\Models\FaceProfile::query()
            ->whereNotNull('consented_at')
            ->where('samples_count', '>', 0)
            ->where('model', config('gate.face.model'))
            ->count();

        return response()->json(['data' => [
            ...$token,
            'galleryCount' => $galleryCount,
        ]]);
    }

    public function testConnection(Request $request, \App\Services\VisionClientService $vision): JsonResponse
    {
        $this->authorize('viewAny', Camera::class);

        $data = $request->validate([
            'source_type' => ['required', \Illuminate\Validation\Rule::in(['webcam', 'stream'])],
            'rtsp_url' => ['nullable', 'string', 'max:2048', \Illuminate\Validation\Rule::requiredIf($request->input('source_type') === 'stream'), new \App\Rules\PrivateStreamUrl],
            'rotation' => ['nullable', 'integer', \Illuminate\Validation\Rule::in([0, 90, 180, 270])],
            'mirror' => ['sometimes', 'boolean'],
        ], [], [
            'rtsp_url' => 'stream URL',
        ]);

        $result = $vision->testSource([
            'type' => $data['source_type'],
            'url' => $data['rtsp_url'] ?? null,
            'rotation' => (int) ($data['rotation'] ?? 0),
            'mirror' => (bool) ($data['mirror'] ?? false),
        ]);

        return response()->json(['data' => $result]);
    }

    public function events(Request $request): JsonResponse
    {
        $this->authorize('viewAny', Camera::class);

        $events = CameraEvent::with('camera')
            ->when($request->filled('camera_id'), fn ($q) => $q->where('camera_id', $request->integer('camera_id')))
            ->latest('event_at')
            ->limit(50)
            ->get()
            ->map(fn (CameraEvent $e) => [
                'id' => $e->id,
                'cameraId' => $e->camera_id,
                'cameraName' => $e->camera?->name,
                'trackId' => $e->track_id,
                'direction' => $e->direction,
                'eventAt' => $e->event_at?->toJSON(),
                'hasSnapshot' => $e->snapshot_path !== null,
            ]);

        return response()->json(['data' => $events]);
    }

    public function snapshot(Request $request, CameraEvent $event, SecurityLogService $audit)
    {
        $this->authorize('viewAny', Camera::class);
        abort_if(!$event->snapshot_path || !Storage::disk('local')->exists($event->snapshot_path), 404);
        $audit->record(SecurityEventType::FootageViewed, $request->user(), $event->camera, [
            'camera_event_id' => $event->id,
            'snapshot' => true,
        ], $request);

        return Storage::disk('local')->response($event->snapshot_path);
    }

    private function serialize(Camera $camera, CameraService $cameras): array
    {
        return [
            'id' => $camera->id,
            'name' => $camera->name,
            'gateId' => $camera->gate_id,
            'gateName' => $camera->gate?->name,
            'gatewayStreamKey' => $camera->gateway_stream_key,
            'enabled' => (bool) $camera->enabled,
            'status' => $cameras->statusFor($camera),
            'sourceType' => $camera->source_type ?? 'webcam',
            'rotation' => (int) ($camera->rotation ?? 0),
            'mirror' => (bool) ($camera->mirror ?? false),
            'lineConfig' => $camera->line_config,
            'detectWidth' => $camera->detect_width,
            'minFaceWidth' => $camera->min_face_width,
            'recognitionConfig' => $camera->recognition_config,
            'hasRtspUrl' => !empty($camera->rtsp_url_encrypted),
        ];
    }
}
