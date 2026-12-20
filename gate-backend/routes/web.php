<?php

use Illuminate\Support\Facades\Route;

// SPA fallback for the built frontend (see resources/views/spa.blade.php).
// API, Sanctum and health routes keep their own prefixes and are excluded.
Route::get('/{any?}', fn () => view('spa'))->where('any', '^(?!api|sanctum|up|storage|broadcasting).*$');
