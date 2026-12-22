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
        'yolo_enabled' => filter_var(env('YOLO_ENABLED', false), FILTER_VALIDATE_BOOLEAN),
        'service_url' => env('VISION_SERVICE_URL', 'http://127.0.0.1:8766'),
        'ws_url' => env('VISION_WS_URL', 'ws://127.0.0.1:8765/stream'),
        'identity_secret' => env('VISION_IDENTITY_SECRET') ?: env('VISION_INTERNAL_SECRET'),
    ],
    'face' => [
        'model' => env('FACE_MODEL', 'sface'),
        'model_version' => env('FACE_MODEL_VERSION', '2021dec'),
        'cosine_threshold' => (float) env('FACE_COSINE_THRESHOLD', 0.45),
        'margin' => (float) env('FACE_MARGIN', 0.08),
    ],
];
