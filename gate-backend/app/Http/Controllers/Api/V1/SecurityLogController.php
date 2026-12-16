<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\SecurityEventType;
use App\Http\Controllers\Controller;
use App\Http\Requests\LogExportRequest;
use App\Http\Resources\SecurityLogResource;
use App\Models\SecurityLog;
use App\Services\SecurityLogService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class SecurityLogController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $this->authorize('viewAny', SecurityLog::class);

        $perPage = min(max((int) $request->query('per_page', 25), 1), 100);
        $logs = SecurityLog::query()
            ->with('actor')
            ->when($request->filled('event_type'), fn ($q) => $q->where('event_type', $request->string('event_type')))
            ->latest('id')
            ->paginate($perPage);

        return response()->json([
            'data' => SecurityLogResource::collection($logs),
            'meta' => [
                'current_page' => $logs->currentPage(),
                'last_page' => $logs->lastPage(),
                'per_page' => $logs->perPage(),
                'total' => $logs->total(),
            ],
        ]);
    }

    public function storeExport(LogExportRequest $request, SecurityLogService $audit): JsonResponse
    {
        $this->authorize('create', SecurityLog::class);
        $audit->record(SecurityEventType::DataExported, $request->user(), null, [
            'dataset' => $request->string('dataset')->toString(),
            'row_count' => $request->integer('row_count'),
        ], $request);

        return response()->json(['status' => 'recorded'], 201);
    }
}
