<?php

use App\Http\Controllers\Api\V1\AuthController;
use App\Http\Controllers\Api\V1\EnrollmentController;
use App\Http\Controllers\Api\V1\GateConfigController;
use App\Http\Controllers\Api\V1\AlertsController;
use App\Http\Controllers\Api\V1\CamerasController;
use App\Http\Controllers\Api\V1\InternalFaceController;
use App\Http\Controllers\Api\V1\VisionIngestController;
use App\Http\Controllers\Api\V1\GateTerminalController;
use App\Http\Controllers\Api\V1\GatesController;
use App\Http\Controllers\Api\V1\DashboardController;
use App\Http\Controllers\Api\V1\MonitoringController;
use App\Http\Controllers\Api\V1\ReportsController;
use App\Http\Controllers\Api\V1\SecurityLogController;
use App\Http\Controllers\Api\V1\StudentsController;
use App\Http\Controllers\Api\V1\SettingsController;
use Illuminate\Support\Facades\Route;

Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:login');

Route::post('/internal/camera-events', [VisionIngestController::class, 'store'])->middleware('throttle:300,1');
Route::get('/internal/face-gallery', [InternalFaceController::class, 'gallery'])->middleware('throttle:60,1');

Route::middleware(['auth:sanctum', 'throttle:api'])->group(function () {
    Route::get('/me', [AuthController::class, 'me']);
    Route::post('/logout', [AuthController::class, 'logout']);
    Route::get('/monitoring', [MonitoringController::class, 'summary']);
    Route::get('/dashboard/summary', [DashboardController::class, 'summary']);
    Route::get('/reports/access', [ReportsController::class, 'access']);
    Route::get('/reports/population', [ReportsController::class, 'population']);
    Route::get('/reports/gates', [ReportsController::class, 'gates']);
    Route::get('/reports/auth', [ReportsController::class, 'auth']);
    Route::get('/reports/cameras', [ReportsController::class, 'cameras']);
    Route::get('/reports/export.csv', [ReportsController::class, 'exportCsv']);
    Route::get('/reports/export.pdf', [ReportsController::class, 'exportPdf']);
    Route::get('/access-logs/export.pdf', [MonitoringController::class, 'exportPdf']);
    Route::get('/gates', [GatesController::class, 'index']);
    Route::post('/gates', [GatesController::class, 'store']);
    Route::put('/gates/{gate}/controller-settings', [GatesController::class, 'updateControllerSettings']);
    Route::put('/gates/{gate}/maintenance', [GatesController::class, 'updateMaintenance']);
    Route::get('/gates/{gate}/heartbeats', [GatesController::class, 'heartbeats']);
    Route::post('/gates/{gate}/heartbeats', [GatesController::class, 'recordHeartbeat']);
    Route::post('/gates/{gate}/emergency-release', [GatesController::class, 'emergencyRelease'])->middleware('throttle:gate');
    Route::post('/cameras/recognition-token', [CamerasController::class, 'recognitionToken']);
    Route::post('/cameras/test-connection', [CamerasController::class, 'testConnection']);
    Route::get('/cameras/features', [CamerasController::class, 'features']);
    Route::get('/cameras', [CamerasController::class, 'index']);
    Route::post('/cameras', [CamerasController::class, 'store']);
    Route::put('/cameras/{camera}', [CamerasController::class, 'update']);
    Route::delete('/cameras/{camera}', [CamerasController::class, 'destroy']);
    Route::post('/cameras/{camera}/view-token', [CamerasController::class, 'viewToken']);
    Route::get('/cameras/events', [CamerasController::class, 'events']);
    Route::get('/camera-events/{event}/snapshot', [CamerasController::class, 'snapshot']);
    Route::get('/alerts', [AlertsController::class, 'index']);
    Route::post('/alerts/{alert}/acknowledge', [AlertsController::class, 'acknowledge']);
    Route::post('/alerts/{alert}/resolve', [AlertsController::class, 'resolve']);
    Route::get('/gates/{gate}/factors', [GateConfigController::class, 'factors']);
    Route::put('/gates/{gate}/factors', [GateConfigController::class, 'upsertFactor']);
    Route::get('/gates/{gate}/schedules', [GateConfigController::class, 'schedules']);
    Route::post('/gates/{gate}/schedules', [GateConfigController::class, 'storeSchedule']);
    Route::delete('/gates/{gate}/schedules/{schedule}', [GateConfigController::class, 'deleteSchedule']);

    Route::get('/settings', [SettingsController::class, 'index']);
    Route::put('/settings', [SettingsController::class, 'update']);
    Route::get('/security-logs', [SecurityLogController::class, 'index']);
    Route::post('/security-logs/export', [SecurityLogController::class, 'storeExport']);

    Route::get('/users', [EnrollmentController::class, 'index']);
    Route::post('/users', [EnrollmentController::class, 'storeUser']);
    Route::patch('/users/{user}', [EnrollmentController::class, 'updateUser']);
    Route::post('/users/{user}/credentials', [EnrollmentController::class, 'storeCredential']);
    Route::patch('/users/{user}/credentials/{credential}/toggle', [EnrollmentController::class, 'toggleCredential']);
    Route::patch('/users/{user}/credentials/{credential}/archive', [EnrollmentController::class, 'archiveCredential']);
    Route::delete('/users/{user}/credentials/{credential}', [EnrollmentController::class, 'destroyCredential']);
    Route::post('/users/{user}/face-profile', [EnrollmentController::class, 'enrollFace']);
    Route::delete('/users/{user}/face-profile', [EnrollmentController::class, 'destroyFace']);
    Route::post('/faces/reset', [EnrollmentController::class, 'resetFaces']);
    Route::patch('/users/{user}/status', [EnrollmentController::class, 'toggleStatus']);
    Route::patch('/users/{user}/credentials/{credential}/revoke', [EnrollmentController::class, 'revokeCredential']);
    Route::post('/users/{user}/credentials/{credential}/replace', [EnrollmentController::class, 'replaceCredential']);

    Route::get('/students/import-template', [StudentsController::class, 'template']);
    Route::get('/students/export', [StudentsController::class, 'export']);
    Route::post('/students/import', [StudentsController::class, 'import']);

    Route::post('/gate/scan', [GateTerminalController::class, 'scan'])->middleware('throttle:gate');
    Route::post('/gate/verify', [GateTerminalController::class, 'verify'])->middleware('throttle:gate');
    Route::post('/gate/override', [GateTerminalController::class, 'override'])->middleware('throttle:gate');
});
