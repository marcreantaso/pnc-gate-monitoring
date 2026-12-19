<?php

namespace App\Services;

use App\Models\FaceProfile;

class FaceMatchService
{
    /**
     * Cosine similarity between the stored SFace embedding and the probe.
     * Records enrolled with any other model (including legacy face-api
     * rows where model is null) never match: they need re-enrollment.
     *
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

        if (($profile->model ?? null) !== config('gate.face.model')) {
            return ['outcome' => 'REENROLL_REQUIRED', 'distance' => null];
        }

        $similarity = self::cosine($stored, $probeEmbedding);
        $distance = round($similarity, 4);

        $settings = app(SettingsService::class);
        $threshold = (float) $settings->get('face_cosine_threshold');

        if ($similarity >= $threshold) {
            return ['outcome' => 'GRANTED', 'distance' => $distance];
        }

        return [
            'outcome' => $similarity >= $threshold - 0.15 ? 'RETRY' : 'DENIED',
            'distance' => $distance,
        ];
    }

    /**
     * @param  array<int, float>  $a
     * @param  array<int, float>  $b
     */
    public static function cosine(array $a, array $b): float
    {
        $dot = 0.0;
        $normA = 0.0;
        $normB = 0.0;
        foreach ($a as $index => $value) {
            $other = (float) ($b[$index] ?? 0.0);
            $dot += (float) $value * $other;
            $normA += (float) $value * (float) $value;
            $normB += $other * $other;
        }
        if ($normA <= 0.0 || $normB <= 0.0) {
            return -1.0;
        }

        return $dot / (sqrt($normA) * sqrt($normB));
    }
}
