<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AccessLog;
use App\Services\ReportService;
use Illuminate\Http\JsonResponse;

class DashboardController extends Controller
{
    public function summary(ReportService $reports): JsonResponse
    {
        $this->authorize('viewAny', AccessLog::class);

        return response()->json(['data' => $reports->dashboardSummary()]);
    }
}
