<?php

namespace App\Services;

use App\Models\FaceProfile;

class FaceMatchService
{
    public function evaluate(FaceProfile $profile, float $distance): string
    {
        if ($profile->samples_count === 0 || $profile->consented_at === null) {
            return 'FACE_NOT_ENROLLED';
        }

        $strict = (float) config('gate.face.strict_threshold');
        $loose = (float) config('gate.face.loose_threshold');

        if ($distance <= $strict) {
            return 'GRANTED';
        }

        return $distance <= $loose ? 'RETRY' : 'DENIED';
    }
}
