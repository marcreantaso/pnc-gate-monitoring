<?php

namespace App\Services;

use App\Enums\AccessDecision;
use App\Enums\CredentialType;
use App\Enums\GateDirection;
use App\Enums\UserStatus;
use App\Models\AccessLog;
use App\Models\Credential;
use App\Models\Gate;
use App\Models\Presence;
use App\Models\User;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class AccessDecisionService
{
    public function __construct(
        private readonly FaceMatchService $faceMatch,
        private readonly SettingsService $settings,
    ) {}

    public function issueAttemptToken(Gate $gate, Credential $credential, GateDirection $direction): string
    {
        $token = Str::random(32);

        Cache::put($this->cacheKey($token), [
            'gate_id' => $gate->id,
            'credential_id' => $credential->id,
            'user_id' => $credential->user_id,
            'direction' => $direction->value,
            'credential_type' => $credential->type->value,
        ], now()->addSeconds((int) $this->settings->get('attempt_token_ttl')));

        return $token;
    }

    /**
     * @param  array<int, float>  $probeEmbedding
     */
    public function verify(string $attemptToken, Gate $gate, GateDirection $direction, array $probeEmbedding): array
    {
        // 1. Attempt token valid
        $attempt = Cache::get($this->cacheKey($attemptToken));
        if (!$attempt || (int) $attempt['gate_id'] !== $gate->id || $attempt['direction'] !== $direction->value) {
            Cache::forget($this->cacheKey($attemptToken));
            $log = $this->writeLog(null, $gate, $direction, CredentialType::Barcode, null, AccessDecision::Denied, 'ATTEMPT_TOKEN_INVALID');
            return ['decision' => AccessDecision::Denied->value, 'reason' => 'ATTEMPT_TOKEN_INVALID', 'face_score' => null, 'log' => $log];
        }

        // 2. Credential valid
        $credential = Credential::with(['user.faceProfile', 'user.presence'])
            ->where('id', $attempt['credential_id'])
            ->where('active', true)
            ->first();

        if (!$credential || !$credential->user) {
            Cache::forget($this->cacheKey($attemptToken));
            $type = CredentialType::from($attempt['credential_type']);
            $log = $this->writeLog(null, $gate, $direction, $type, null, AccessDecision::Denied, 'CREDENTIAL_INVALID');
            return ['decision' => AccessDecision::Denied->value, 'reason' => 'CREDENTIAL_INVALID', 'face_score' => null, 'log' => $log];
        }

        $user = $credential->user;

        // 3. Person active
        if ($user->status !== UserStatus::Active) {
            Cache::forget($this->cacheKey($attemptToken));
            $log = $this->writeLog($user, $gate, $direction, $credential->type, null, AccessDecision::Denied, 'USER_INACTIVE');
            return ['decision' => AccessDecision::Denied->value, 'reason' => 'USER_INACTIVE', 'face_score' => null, 'log' => $log];
        }

        // 4. Direction matches presence (anti-passback)
        $isInside = (bool) ($user->presence?->is_inside ?? false);
        $presenceValid = ($direction === GateDirection::In && !$isInside)
            || ($direction === GateDirection::Out && $isInside);

        if (!$presenceValid) {
            Cache::forget($this->cacheKey($attemptToken));
            $log = $this->writeLog($user, $gate, $direction, $credential->type, null, AccessDecision::Denied, 'PRESENCE_MISMATCH');
            return ['decision' => AccessDecision::Denied->value, 'reason' => 'PRESENCE_MISMATCH', 'face_score' => null, 'log' => $log];
        }

        // 5. Face match
        $profile = $user->faceProfile;
        if (!$profile) {
            Cache::forget($this->cacheKey($attemptToken));
            $log = $this->writeLog($user, $gate, $direction, $credential->type, null, AccessDecision::Denied, 'FACE_NOT_ENROLLED');
            return ['decision' => AccessDecision::Denied->value, 'reason' => 'FACE_NOT_ENROLLED', 'face_score' => null, 'log' => $log];
        }

        $evaluation = $this->faceMatch->evaluate($profile, $probeEmbedding);
        $outcome = $evaluation['outcome'];
        $distance = $evaluation['distance'];

        if ($outcome === 'RETRY') {
            return ['decision' => 'RETRY', 'reason' => 'FACE_RETRY', 'face_score' => $distance, 'log' => null];
        }

        Cache::forget($this->cacheKey($attemptToken));

        if ($outcome === 'FACE_NOT_ENROLLED') {
            $log = $this->writeLog($user, $gate, $direction, $credential->type, null, AccessDecision::Denied, 'FACE_NOT_ENROLLED');
            return ['decision' => AccessDecision::Denied->value, 'reason' => 'FACE_NOT_ENROLLED', 'face_score' => null, 'log' => $log];
        }

        $decision = $outcome === 'GRANTED' ? AccessDecision::Granted : AccessDecision::Denied;
        $reason = $decision === AccessDecision::Granted ? 'FACE_MATCHED' : 'FACE_MISMATCH';
        $log = $this->writeLog($user, $gate, $direction, $credential->type, $distance, $decision, $reason);

        return ['decision' => $decision->value, 'reason' => $reason, 'face_score' => $distance, 'log' => $log];
    }

    public function logDeniedScan(Gate $gate, GateDirection $direction, CredentialType $type, string $reason): AccessLog
    {
        return $this->writeLog(null, $gate, $direction, $type, null, AccessDecision::Denied, $reason);
    }

    private function writeLog(
        ?User $user,
        Gate $gate,
        GateDirection $direction,
        CredentialType $type,
        ?float $faceScore,
        AccessDecision $decision,
        string $reason
    ): AccessLog {
        return DB::transaction(function () use ($user, $gate, $direction, $type, $faceScore, $decision, $reason) {
            $log = AccessLog::create([
                'user_id' => $user?->id,
                'gate_id' => $gate->id,
                'direction' => $direction,
                'credential_type' => $type,
                'face_score' => $faceScore,
                'decision' => $decision,
                'reason' => $reason,
                'scanned_at' => now(),
            ]);

            if ($user && $decision === AccessDecision::Granted) {
                Presence::updateOrCreate(
                    ['user_id' => $user->id],
                    ['last_gate_id' => $gate->id, 'is_inside' => $direction === GateDirection::In]
                );
            }

            return $log->load(['user', 'gate']);
        });
    }

    private function cacheKey(string $token): string
    {
        return "gate_attempt:{$token}";
    }
}
