<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Alert;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AlertsController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $this->authorize('viewAny', Alert::class);

        $alerts = Alert::query()
            ->with('gate')
            ->when($request->filled('status'), fn ($q) => $q->where('status', $request->string('status')))
            ->latest('id')
            ->limit(100)
            ->get()
            ->map(fn (Alert $a) => [
                'id' => $a->id,
                'type' => $a->type,
                'severity' => $a->severity,
                'gateId' => $a->gate_id,
                'gateName' => $a->gate?->name,
                'message' => $a->message,
                'status' => $a->status,
                'createdAt' => $a->created_at?->toJSON(),
            ]);

        return response()->json(['data' => $alerts]);
    }
}
