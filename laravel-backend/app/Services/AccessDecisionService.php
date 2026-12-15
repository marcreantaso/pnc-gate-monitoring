<?php

namespace App\Services;

use App\Events\AccessLogged;
use App\Events\AlertRaised;
use App\Models\AccessLog;
use App\Models\AccessRule;
use App\Models\Alert;
use App\Models\CampusUser;
use App\Models\Gate;
use Illuminate\Support\Facades\DB;

class AccessDecisionService
{
    public function __construct(
        private readonly float $strictThreshold = 0.45,
        private readonly float $looseThreshold = 0.60,
    ) {}

    public function evaluateFaceAttempt(
        Gate $gate,
        CampusUser $user,
        string $direction,
        string $credentialType,
        float $distance,
        bool $livenessPassed
    ): array {
        if ($user->status !== 'active') {
            return $this->commitDecision($gate, $user, $direction, $credentialType, null, 'DENIED', 'USER_INACTIVE');
        }

        $rule = AccessRule::where('user_type', $user->user_type)->where('active', true)->first();
        if ($rule && !$rule->isWithinWindow(now())) {
            return $this->commitDecision($gate, $user, $direction, $credentialType, null, 'DENIED', 'OUTSIDE_ACCESS_HOURS');
        }

        $antiPassbackValid = ($direction === 'IN' && !$user->is_inside)
            || ($direction === 'OUT' && $user->is_inside);

        if (!$antiPassbackValid) {
            return $this->commitDecision($gate, $user, $direction, $credentialType, null, 'DENIED', 'ANTI_PASSBACK_VIOLATION');
        }

        if (!$livenessPassed) {
            return ['decision' => 'RETRY', 'reason' => 'LIVENESS_REQUIRED', 'score' => $distance];
        }

        if ($distance <= $this->strictThreshold) {
            return $this->commitDecision($gate, $user, $direction, $credentialType, $distance, 'GRANTED', 'FACE_MATCHED');
        }

        if ($distance <= $this->looseThreshold) {
            return ['decision' => 'RETRY', 'reason' => 'FACE_GREY_ZONE', 'score' => $distance];
        }

        return $this->commitDecision($gate, $user, $direction, $credentialType, $distance, 'DENIED', 'FACE_MISMATCH');
    }

    private function commitDecision(
        Gate $gate,
        CampusUser $user,
        string $direction,
        string $credentialType,
        ?float $faceScore,
        string $decision,
        string $reason
    ): array {
        return DB::transaction(function () use ($gate, $user, $direction, $credentialType, $faceScore, $decision, $reason) {
            $log = AccessLog::create([
                'campus_user_id' => $user->id,
                'gate_id' => $gate->id,
                'direction' => $direction,
                'credential_type' => $credentialType,
                'face_score' => $faceScore,
                'decision' => $decision,
                'reason' => $reason,
                'scanned_at' => now(),
            ]);

            if ($decision === 'GRANTED' || $decision === 'OVERRIDE') {
                $user->update(['is_inside' => $direction === 'IN']);
            } else {
                $alert = Alert::create([
                    'access_log_id' => $log->id,
                    'type' => $reason,
                    'severity' => in_array($reason, ['FACE_MISMATCH', 'USER_INACTIVE'], true) ? 'high' : 'medium',
                    'status' => 'open',
                ]);
                event(new AlertRaised($alert));
            }

            event(new AccessLogged($log));

            return ['decision' => $decision, 'reason' => $reason, 'score' => $faceScore, 'log' => $log];
        });
    }
}
