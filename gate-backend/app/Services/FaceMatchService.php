<?php

namespace App\Services;

use App\Models\FaceProfile;

class FaceMatchService
{
    /**
     * @param  array<int, float>  $probeEmbedding
     * @return array{outcome: string, distance: ?float}
     */
    public function evaluate(FaceProfile $profile, array $probeEmbedding): array
    {
        $stored = $profile->embedding;
        if (
            $profile->samples_count === 0
            || $profile->consented_at === null
            || !is_array($stored)
            || count($stored) !== count($probeEmbedding)
        ) {
            return ['outcome' => 'FACE_NOT_ENROLLED', 'distance' => null];
        }

        $sum = 0.0;
        foreach ($stored as $index => $value) {
            $diff = (float) $value - (float) $probeEmbedding[$index];
            $sum += $diff * $diff;
        }
        $distance = round(sqrt($sum), 4);

        $settings = app(SettingsService::class);
        $strict = (float) $settings->get('face_strict_threshold');
        $loose = (float) $settings->get('face_loose_threshold');

        if ($distance <= $strict) {
            return ['outcome' => 'GRANTED', 'distance' => $distance];
        }

        return [
            'outcome' => $distance <= $loose ? 'RETRY' : 'DENIED',
            'distance' => $distance,
        ];
    }
}
