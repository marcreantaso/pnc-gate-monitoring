<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\SecurityEventType;
use App\Http\Controllers\Controller;
use App\Http\Requests\ImportStudentsRequest;
use App\Models\User;
use App\Services\SecurityLogService;
use App\Services\StudentCsvService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\StreamedResponse;

class StudentsController extends Controller
{
    public function template(StudentCsvService $csv)
    {
        $this->authorize('viewAny', User::class);

        return response()->download($csv->templatePath(), 'students-import.csv');
    }

    public function export(Request $request, StudentCsvService $csv, SecurityLogService $audit): StreamedResponse
    {
        $this->authorize('viewAny', User::class);
        $students = $csv->students();
        $audit->record(SecurityEventType::DataExported, $request->user(), null, [
            'dataset' => 'students',
            'row_count' => $students->count(),
        ], $request);

        return response()->streamDownload(function () use ($students) {
            $out = fopen('php://output', 'w');
            fputcsv($out, StudentCsvService::HEADER);
            foreach ($students as $s) {
                fputcsv($out, [
                    $s->display_id, $s->full_name, $s->email,
                    $s->program ?? '', $s->department ?? '', $s->year_level ?? '', $s->section ?? '', $s->status->value,
                ]);
            }
            fclose($out);
        }, 'students-export.csv', ['Content-Type' => 'text/csv']);
    }

    public function import(ImportStudentsRequest $request, StudentCsvService $csv, SecurityLogService $audit): JsonResponse
    {
        $this->authorize('create', User::class);
        $report = $csv->import($request->file('file'));
        $audit->record(SecurityEventType::StudentsImported, $request->user(), null, [
            'imported' => count($report['imported']),
            'errors' => count($report['errors']),
        ], $request);

        return response()->json(['data' => $report]);
    }
}
