<?php

use App\Http\Controllers\Api\V1\AuthController;
use App\Http\Controllers\Api\V1\EnrollmentController;
use App\Http\Controllers\Api\V1\GateTerminalController;
use App\Http\Controllers\Api\V1\MonitoringController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function () {
    Route::post('/login', [AuthController::class, 'login']);

    Route::prefix('gate')->group(function () {
        Route::post('/scan', [GateTerminalController::class, 'scan']);
        Route::post('/verify', [GateTerminalController::class, 'verify']);
    });

    Route::middleware('auth:sanctum')->group(function () {
        Route::post('/logout', [AuthController::class, 'logout']);
        Route::get('/monitoring', [MonitoringController::class, 'summary']);
        Route::get('/users', [EnrollmentController::class, 'index']);
        Route::post('/users', [EnrollmentController::class, 'storeUser']);
        Route::post('/users/{user}/credentials', [EnrollmentController::class, 'storeCredential']);
        Route::patch('/users/{user}/credentials/{credential}/toggle', [EnrollmentController::class, 'toggleCredential']);
        Route::post('/users/{user}/face-profile', [EnrollmentController::class, 'enrollFace']);
    });
});
