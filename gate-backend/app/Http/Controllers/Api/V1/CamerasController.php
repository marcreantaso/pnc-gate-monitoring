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
        $data['rtsp_url_encrypted'] = $data['rtsp_url'] ?? null;
        unset($data['rtsp_url']);
        $camera = Camera::create($data);

        return response()->json(['data' => $this->serialize($camera, app(CameraService::class))], 201);
    }

    public function update(CameraRequest $request, Camera $camera): JsonResponse
    {
        $this->authorize('update', $camera);
        $data = $request->validated();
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

    public function recognitionToken(Request $request, CameraService $cameras, SecurityLogService $audit): JsonResponse
    {
        $this->authorize('viewAny', Camera::class);
        $canSeeIdentities = $request->user()->can('viewIdentities', Camera::class);

        $audit->record(SecurityEventType::FootageViewed, $request->user(), null, [
            'source' => 'recognition',
            'can_see_identities' => $canSeeIdentities,
        ], $request);
        if ($canSeeIdentities) {
            $audit->record(SecurityEventType::CameraIdentityViewed, $request->user(), null, [
                'source' => 'recognition',
            ], $request);
        }

        $token = $cameras->recognitionToken($canSeeIdentities);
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
            'lineConfig' => $camera->line_config,
            'hasRtspUrl' => !empty($camera->rtsp_url_encrypted),
        ];
    }
}
