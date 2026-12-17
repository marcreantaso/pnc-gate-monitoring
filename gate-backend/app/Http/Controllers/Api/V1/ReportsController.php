<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\SecurityEventType;
use App\Http\Controllers\Controller;
use App\Models\AccessLog;
use App\Services\PdfReportService;
use App\Services\ReportService;
use App\Services\SecurityLogService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ReportsController extends Controller
{
    public function access(Request $request, ReportService $reports): JsonResponse
    {
        $this->authorize('viewAny', AccessLog::class);

        return response()->json(['data' => $reports->accessReport($this->range($request), $request->string('date')->toString() ?: null)]);
    }

    public function population(Request $request, ReportService $reports): JsonResponse
    {
        $this->authorize('viewAny', AccessLog::class);

        return response()->json(['data' => $reports->populationReport($this->range($request), $request->string('date')->toString() ?: null)]);
    }

    public function gates(ReportService $reports): JsonResponse
    {
        $this->authorize('viewAny', AccessLog::class);

        return response()->json(['data' => $reports->gateUtilization()]);
    }

    public function auth(ReportService $reports): JsonResponse
    {
        $this->authorize('viewAny', AccessLog::class);

        return response()->json(['data' => $reports->authRates()]);
    }

    public function cameras(ReportService $reports): JsonResponse
    {
        $this->authorize('viewAny', AccessLog::class);

        return response()->json(['data' => $reports->cameraUptime()]);
    }

    public function exportCsv(Request $request, ReportService $reports, SecurityLogService $audit): StreamedResponse
    {
        $this->authorize('viewAny', AccessLog::class);
        $report = $request->string('report')->toString() ?: 'access';
        [$header, $rows] = $this->dataset($report, $request, $reports);
        $audit->record(SecurityEventType::DataExported, $request->user(), null, [
            'dataset' => 'report-'.$report.'-csv',
            'row_count' => count($rows),
        ], $request);

        return response()->streamDownload(function () use ($header, $rows) {
            $out = fopen('php://output', 'w');
            fputcsv($out, $header);
            foreach ($rows as $row) {
                fputcsv($out, $row);
            }
            fclose($out);
        }, "report-{$report}.csv", ['Content-Type' => 'text/csv']);
    }

    public function exportPdf(Request $request, ReportService $reports, PdfReportService $pdf, SecurityLogService $audit): StreamedResponse
    {
        $this->authorize('viewAny', AccessLog::class);
        $report = $request->string('report')->toString() ?: 'access';
        [$header, $rows] = $this->dataset($report, $request, $reports);
        $audit->record(SecurityEventType::DataExported, $request->user(), null, [
            'dataset' => 'report-'.$report.'-pdf',
            'row_count' => count($rows),
        ], $request);
        $content = $pdf->textReport('PnCGA Report: '.$report, $header, $rows);

        return response()->streamDownload(function () use ($content) {
            echo $content;
        }, "report-{$report}.pdf", ['Content-Type' => 'application/pdf']);
    }

    private function dataset(string $report, Request $request, ReportService $reports): array
    {
        return match ($report) {
            'gates' => $this->rows(
                ['Gate', 'Total', 'Granted', 'Denied', 'SuccessRate'],
                $reports->gateUtilization(),
                fn ($r) => [$r['gateName'], $r['total'], $r['granted'], $r['denied'], $r['successRate'].'%'],
            ),
            'auth' => $this->rows(
                ['Credential', 'Granted', 'Denied', 'SuccessRate'],
                $reports->authRates()['byCredential'],
                fn ($r) => [$r['credentialType'], $r['granted'], $r['denied'], $r['successRate'].'%'],
            ),
            'cameras' => $this->rows(
                ['Camera', 'Samples', 'Uptime', 'Current'],
                $reports->cameraUptime(),
                fn ($r) => [$r['deviceKey'], $r['samples'], $r['uptimePercent'].'%', $r['currentStatus']],
            ),
            default => $this->rows(
                ['Bucket', 'Entries', 'Exits', 'Granted', 'Denied'],
                $reports->accessReport($this->range($request), $request->string('date')->toString() ?: null)['buckets'],
                fn ($r) => [$r['label'], $r['entries'], $r['exits'], $r['granted'], $r['denied']],
            ),
        };
    }

    private function rows(array $header, array $items, callable $map): array
    {
        return [$header, array_map($map, $items)];
    }

    private function range(Request $request): string
    {
        $range = $request->string('range')->toString();

        return in_array($range, ['weekly', 'monthly'], true) ? $range : 'daily';
    }
}
