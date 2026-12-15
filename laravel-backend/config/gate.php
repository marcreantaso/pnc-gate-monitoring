<?php

return [
    'attempt_token_ttl' => (int) env('GATE_ATTEMPT_TTL', 60),
    'face' => [
        'strict_threshold' => (float) env('FACE_STRICT_THRESHOLD', 0.45),
        'loose_threshold' => (float) env('FACE_LOOSE_THRESHOLD', 0.60),
    ],
];
