<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\SecurityEventType;
use App\Http\Controllers\Controller;
use App\Http\Requests\ResolveAlertRequest;
use App\Http\Resources\AlertResource;
use App\Models\Alert;
use App\Services\SecurityLogService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

class AlertsController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $this->authorize('viewAny', Alert::class);

        $perPage = min(max((int) $request->query('per_page', 25), 1), 100);
        $alerts = Alert::query()
            ->with('gate')
            ->when($request->filled('status'), fn ($q) => $q->where('status', $request->string('status')))
            ->when($request->filled('severity'), fn ($q) => $q->where('severity', $request->string('severity')))
            ->latest('id')
            ->paginate($perPage);

        return response()->json([
            'data' => AlertResource::collection($alerts),
            'meta' => [
                'current_page' => $alerts->currentPage(),
                'last_page' => $alerts->lastPage(),
                'per_page' => $alerts->perPage(),
                'total' => $alerts->total(),
            ],
        ]);
    }

    public function acknowledge(Request $request, Alert $alert, SecurityLogService $audit): JsonResponse
    {
        $this->authorize('update', $alert);
        if ($alert->status !== 'open') {
            throw ValidationException::withMessages(['status' => 'Only open alerts can be acknowledged.']);
        }

        $alert->update([
            'status' => 'acknowledged',
            'acknowledged_by' => $request->user()->id,
            'acknowledged_at' => now(),
        ]);
        $audit->record(SecurityEventType::AlertAcknowledged, $request->user(), $alert, [
            'type' => $alert->type,
        ], $request);

        return response()->json(['data' => new AlertResource($alert->load('gate'))]);
    }

    public function resolve(ResolveAlertRequest $request, Alert $alert, SecurityLogService $audit): JsonResponse
    {
        $this->authorize('update', $alert);
        if ($alert->status === 'resolved') {
            throw ValidationException::withMessages(['status' => 'Alert is already resolved.']);
        }

        $alert->update([
            'status' => 'resolved',
            'resolved_by' => $request->user()->id,
            'resolved_at' => now(),
            'resolution_note' => $request->string('note')->toString(),
        ]);
        $audit->record(SecurityEventType::AlertResolved, $request->user(), $alert, [
            'type' => $alert->type,
            'note' => $alert->resolution_note,
        ], $request);

        return response()->json(['data' => new AlertResource($alert->load('gate'))]);
    }
}
