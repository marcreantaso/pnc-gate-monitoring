<?php

return [
    'attempt_token_ttl' => (int) env('GATE_ATTEMPT_TTL', 60),
    'vision' => [
        'gateway_url' => env('CAMERA_GATEWAY_URL'),
        'internal_secret' => env('VISION_INTERNAL_SECRET'),
    ],
    'face' => [
        'strict_threshold' => (float) env('FACE_STRICT_THRESHOLD', 0.45),
        'loose_threshold' => (float) env('FACE_LOOSE_THRESHOLD', 0.60),
    ],
];
