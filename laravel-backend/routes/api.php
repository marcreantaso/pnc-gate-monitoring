<?php

use App\Http\Controllers\Api\V1\AlertController;
use App\Http\Controllers\Api\V1\DashboardController;
use App\Http\Controllers\Api\V1\GateTerminalController;
use App\Http\Controllers\Api\V1\VisitorController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function () {
    Route::get('/health', fn () => response()->json(['status' => 'ok', 'service' => 'pinnacle-gate-laravel']));

    // Gate Kiosk Device Routes (authenticated by X-Gate-Token)
    Route::prefix('gate')->group(function () {
        Route::post('/scan', [GateTerminalController::class, 'scan']);
        Route::post('/verify', [GateTerminalController::class, 'verify']);
        Route::post('/override', [GateTerminalController::class, 'override']);
    });

    // Staff & Student Authenticated Routes
    Route::middleware('auth:sanctum')->group(function () {
        Route::get('/dashboard/summary', [DashboardController::class, 'summary']);
        Route::get('/logs', [DashboardController::class, 'logs']);
        Route::apiResource('/visitors', VisitorController::class)->only(['index', 'store', 'show']);
        Route::get('/alerts', [AlertController::class, 'index']);
        Route::post('/alerts/{alert}/resolve', [AlertController::class, 'resolve']);
    });
});
