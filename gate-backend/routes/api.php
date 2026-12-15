<?php

use App\Http\Controllers\Api\V1\AuthController;
use App\Http\Controllers\Api\V1\EnrollmentController;
use App\Http\Controllers\Api\V1\GateTerminalController;
use App\Http\Controllers\Api\V1\MonitoringController;
use Illuminate\Support\Facades\Route;

Route::post('/login', [AuthController::class, 'login']);

Route::middleware('auth:sanctum')->group(function () {
    Route::get('/me', [AuthController::class, 'me']);
    Route::post('/logout', [AuthController::class, 'logout']);
    Route::get('/monitoring', [MonitoringController::class, 'summary']);

    Route::get('/users', [EnrollmentController::class, 'index']);
    Route::post('/users', [EnrollmentController::class, 'storeUser']);
    Route::post('/users/{user}/credentials', [EnrollmentController::class, 'storeCredential']);
    Route::patch('/users/{user}/credentials/{credential}/toggle', [EnrollmentController::class, 'toggleCredential']);
    Route::post('/users/{user}/face-profile', [EnrollmentController::class, 'enrollFace']);

    Route::post('/gate/scan', [GateTerminalController::class, 'scan']);
    Route::post('/gate/verify', [GateTerminalController::class, 'verify']);
});
