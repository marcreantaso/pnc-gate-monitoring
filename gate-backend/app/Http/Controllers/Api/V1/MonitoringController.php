<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\AccessDecision;
use App\Enums\GateDirection;
use App\Http\Controllers\Controller;
use App\Http\Resources\AccessLogResource;
use App\Http\Resources\GateResource;
use App\Models\AccessLog;
use App\Models\Gate;
use App\Models\Presence;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class MonitoringController extends Controller
{
    public function summary(Request $request): JsonResponse
    {
        $this->authorize('viewAny', AccessLog::class);
        $today = today();

        $logsQuery = AccessLog::with(['user', 'gate'])
            ->when($request->filled('gate_id'), fn ($q) => $q->where('gate_id', $request->integer('gate_id')))
            ->when($request->filled('user_id'), fn ($q) => $q->where('user_id', $request->integer('user_id')))
            ->when($request->filled('direction'), fn ($q) => $q->where('direction', $request->string('direction')))
            ->when($request->filled('decision'), fn ($q) => $q->where('decision', $request->string('decision')))
            ->when($request->filled('search'), function ($q) use ($request) {
                $term = '%' . $request->string('search') . '%';
                $q->whereHas('user', fn ($u) => $u->where('full_name', 'like', $term)->orWhere('display_id', 'like', $term));
            })
            ->latest('scanned_at')
            ->limit(100);

        return response()->json([
            'insideCount' => Presence::where('is_inside', true)->count(),
            'entriesToday' => AccessLog::whereDate('scanned_at', $today)
                ->where('direction', GateDirection::In)
                ->where('decision', AccessDecision::Granted)
                ->count(),
            'exitsToday' => AccessLog::whereDate('scanned_at', $today)
                ->where('direction', GateDirection::Out)
                ->where('decision', AccessDecision::Granted)
                ->count(),
            'gates' => GateResource::collection(Gate::orderBy('id')->get()),
            'logs' => AccessLogResource::collection($logsQuery->get()),
        ]);
    }
}
