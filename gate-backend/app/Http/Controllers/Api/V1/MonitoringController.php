<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\AccessDecision;
use App\Enums\GateDirection;
use App\Enums\SecurityEventType;
use App\Http\Controllers\Controller;
use App\Http\Resources\AccessLogResource;
use App\Http\Resources\GateResource;
use App\Models\AccessLog;
use App\Models\Gate;
use App\Models\Presence;
use App\Services\PdfReportService;
use App\Services\SecurityLogService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\StreamedResponse;

class MonitoringController extends Controller
{
    public function summary(Request $request): JsonResponse
    {
        $this->authorize('viewAny', AccessLog::class);
        $today = today();
        $perPage = min(max((int) $request->query('per_page', 25), 1), 100);
        $logsPage = $this->filteredLogs($request)->latest('scanned_at')->paginate($perPage);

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
            'logs' => [
                'data' => AccessLogResource::collection($logsPage),
                'currentPage' => $logsPage->currentPage(),
                'lastPage' => $logsPage->lastPage(),
                'perPage' => $logsPage->perPage(),
                'total' => $logsPage->total(),
            ],
        ]);
    }

    public function exportPdf(Request $request, PdfReportService $pdf, SecurityLogService $audit): StreamedResponse
    {
        $this->authorize('viewAny', AccessLog::class);
        $logs = $this->filteredLogs($request)->latest('scanned_at')->limit(500)->get();
        $audit->record(SecurityEventType::DataExported, $request->user(), null, [
            'dataset' => 'access-logs-pdf',
            'row_count' => $logs->count(),
        ], $request);

        $rows = $logs->map(fn ($l) => [
            $l->scanned_at?->toDateTimeString() ?? '',
            $l->user?->display_id ?? '-',
            $l->user?->full_name ?? '-',
            $l->gate?->name ?? '-',
            $l->direction->value,
            $l->credential_type->value,
            $l->face_score !== null ? number_format($l->face_score, 4) : '-',
            $l->duration_ms !== null ? $l->duration_ms.'ms' : '-',
            $l->decision->value,
            $l->reason,
        ])->all();

        $content = $pdf->textReport(
            'PnCGA Access Logs',
            ['Time', 'ID', 'Name', 'Gate', 'Dir', 'Credential', 'Face', 'Duration', 'Decision', 'Reason'],
            $rows,
        );

        return response()->streamDownload(function () use ($content) {
            echo $content;
        }, 'gate-access-logs.pdf', ['Content-Type' => 'application/pdf']);
    }

    private function filteredLogs(Request $request)
    {
        return AccessLog::with(['user', 'gate'])
            ->when($request->filled('gate_id'), fn ($q) => $q->where('gate_id', $request->integer('gate_id')))
            ->when($request->filled('user_id'), fn ($q) => $q->where('user_id', $request->integer('user_id')))
            ->when($request->filled('direction'), fn ($q) => $q->where('direction', $request->string('direction')))
            ->when($request->filled('decision'), fn ($q) => $q->where('decision', $request->string('decision')))
            ->when($request->filled('credential_type'), fn ($q) => $q->where('credential_type', $request->string('credential_type')))
            ->when($request->filled('date_from'), fn ($q) => $q->whereDate('scanned_at', '>=', $request->date('date_from')))
            ->when($request->filled('date_to'), fn ($q) => $q->whereDate('scanned_at', '<=', $request->date('date_to')))
            ->when($request->filled('search'), function ($q) use ($request) {
                $term = '%'.$request->string('search').'%';
                $q->whereHas('user', fn ($u) => $u->where('full_name', 'like', $term)->orWhere('display_id', 'like', $term));
            });
    }
}
