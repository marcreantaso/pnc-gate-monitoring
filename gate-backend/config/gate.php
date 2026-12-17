<?php

return [
    'attempt_token_ttl' => (int) env('GATE_ATTEMPT_TTL', 60),
    'backup' => [
        'path' => env('BACKUP_PATH') ?: storage_path('backups'),
        'timezone' => env('BACKUP_TIMEZONE', 'Asia/Manila'),
        'hour' => (int) env('BACKUP_HOUR', 2),
    ],
    'hardware' => [
        'simulate' => filter_var(env('SIMULATE_HARDWARE', false), FILTER_VALIDATE_BOOLEAN),
    ],
    'vision' => [
        'gateway_url' => env('CAMERA_GATEWAY_URL'),
        'internal_secret' => env('VISION_INTERNAL_SECRET'),
    ],
    'face' => [
        'strict_threshold' => (float) env('FACE_STRICT_THRESHOLD', 0.45),
        'loose_threshold' => (float) env('FACE_LOOSE_THRESHOLD', 0.60),
    ],
];
