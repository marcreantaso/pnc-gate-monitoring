<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\SecurityEventType;
use App\Hardware\GateControllerInterface;
use App\Http\Controllers\Controller;
use App\Http\Requests\ControllerSettingsRequest;
use App\Http\Requests\EmergencyReleaseRequest;
use App\Http\Requests\HeartbeatRequest;
use App\Http\Requests\MaintenanceRequest;
use App\Http\Requests\StoreGateRequest;
use App\Http\Resources\GateResource;
use App\Models\Gate;
use App\Models\GateEmergencyRelease;
use App\Services\AlertService;
use App\Services\HeartbeatService;
use App\Services\SecurityLogService;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;
use RuntimeException;

class GatesController extends Controller
{
    public function index(): JsonResponse
    {
        $this->authorize('viewAny', Gate::class);

        return response()->json(['data' => GateResource::collection(Gate::orderBy('id')->get())]);
    }

    public function store(StoreGateRequest $request): JsonResponse
    {
        $this->authorize('create', Gate::class);
        $gate = Gate::create([
            'name' => $request->string('name')->toString(),
            'location' => $request->string('location')->toString(),
            'driver' => 'real',
            'online' => false,
        ]);

        return response()->json(['data' => new GateResource($gate)], 201);
    }

    public function updateControllerSettings(ControllerSettingsRequest $request, Gate $gate): JsonResponse
    {
        $this->authorize('update', $gate);
        $gate->update($request->validated());

        return response()->json(['data' => new GateResource($gate)]);
    }

    public function updateMaintenance(MaintenanceRequest $request, Gate $gate): JsonResponse
    {
        $this->authorize('update', $gate);
        $gate->update([
            'maintenance_mode' => $request->boolean('maintenance_mode'),
            'maintenance_message' => $request->boolean('maintenance_mode')
                ? $request->string('maintenance_message')->toString()
                : null,
        ]);
        \App\Events\GateStatusChanged::dispatch(
            $gate->id, $gate->name,
            app(HeartbeatService::class)->gateOnline($gate),
            (bool) $gate->maintenance_mode,
        );

        return response()->json(['data' => new GateResource($gate)]);
    }

    public function heartbeats(Gate $gate, HeartbeatService $heartbeats): JsonResponse
    {
        $this->authorize('view', $gate);

        return response()->json(['data' => $heartbeats->forGate($gate)]);
    }

    public function recordHeartbeat(HeartbeatRequest $request, Gate $gate, HeartbeatService $heartbeats): JsonResponse
    {
        $this->authorize('update', $gate);
        $heartbeat = $heartbeats->record(
            $gate,
            $request->string('device_type')->toString(),
            $request->string('device_key')->toString(),
            $request->string('status')->toString(),
            $request->input('details', []),
        );

        return response()->json(['data' => [
            'id' => $heartbeat->id,
            'deviceType' => $heartbeat->device_type,
            'deviceKey' => $heartbeat->device_key,
            'status' => $heartbeats->effectiveStatus($heartbeat),
            'lastSeenAt' => $heartbeat->last_seen_at?->toJSON(),
        ]]);
    }

    public function emergencyRelease(EmergencyReleaseRequest $request, Gate $gate, GateControllerInterface $controller, AlertService $alerts, SecurityLogService $audit): JsonResponse
    {
        $this->authorize('emergencyRelease', $gate);

        if (!Hash::check($request->string('password')->toString(), $request->user()->password)) {
            throw ValidationException::withMessages(['password' => 'Password is invalid.']);
        }

        $release = GateEmergencyRelease::create([
            'gate_id' => $gate->id,
            'operator_id' => $request->user()->id,
            'reason' => $request->string('reason')->toString(),
            'driver' => $controller->name(),
            'acknowledged' => false,
        ]);

        try {
            $ack = $controller->open($gate, 'IN');
        } catch (RuntimeException $e) {
            $ack = false;
        }
        $release->update(['acknowledged' => $ack]);

        $audit->record(SecurityEventType::GateEmergencyRelease, $request->user(), $release, [
            'gate_id' => $gate->id,
            'critical' => true,
            'acknowledged' => $ack,
            'reason' => $release->reason,
        ], $request);
        $alert = $alerts->raise(
            'emergency_release', 'critical', $gate, $release,
            "Emergency release at {$gate->name} (acknowledged: ".($ack ? 'yes' : 'no').')',
            ['release_id' => $release->id],
        );

        return response()->json([
            'data' => [
                'releaseId' => $release->id,
                'acknowledged' => $ack,
                'driver' => $controller->name(),
                'alertId' => $alert->id,
            ],
        ], $ack ? 200 : 503);
    }
}
