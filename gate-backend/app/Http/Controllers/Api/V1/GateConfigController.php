<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\AccessScheduleRequest;
use App\Http\Requests\GateFactorRequest;
use App\Models\AccessSchedule;
use App\Models\Gate;
use App\Models\GateFactor;
use Illuminate\Http\JsonResponse;

class GateConfigController extends Controller
{
    public function factors(Gate $gate): JsonResponse
    {
        $this->authorize('view', $gate);

        return response()->json(['data' => GateFactor::where('gate_id', $gate->id)->get()]);
    }

    public function upsertFactor(GateFactorRequest $request, Gate $gate): JsonResponse
    {
        $this->authorize('update', $gate);
        $factor = GateFactor::updateOrCreate(
            ['gate_id' => $gate->id, 'user_type' => $request->string('user_type')->toString()],
            $request->only(['enabled', 'require_face', 'liveness_required']),
        );

        return response()->json(['data' => $factor]);
    }

    public function schedules(Gate $gate): JsonResponse
    {
        $this->authorize('view', $gate);

        return response()->json(['data' => AccessSchedule::where('gate_id', $gate->id)->orderBy(['day_of_week', 'start_time'])->get()]);
    }

    public function storeSchedule(AccessScheduleRequest $request, Gate $gate): JsonResponse
    {
        $this->authorize('update', $gate);
        $schedule = $gate->schedules()->create($request->validated());

        return response()->json(['data' => $schedule], 201);
    }

    public function deleteSchedule(Gate $gate, AccessSchedule $schedule): JsonResponse
    {
        $this->authorize('update', $gate);
        abort_if($schedule->gate_id !== $gate->id, 404);
        $schedule->delete();

        return response()->json(['status' => 'deleted']);
    }
}
