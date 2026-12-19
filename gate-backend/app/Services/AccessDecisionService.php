<?php

namespace App\Services;

use App\Enums\AccessDecision;
use App\Enums\CredentialType;
use App\Enums\GateDirection;
use App\Enums\SecurityEventType;
use App\Enums\UserRole;
use App\Enums\UserStatus;
use App\Events\AccessDecided;
use App\Jobs\SendGateCommand;
use App\Models\AccessLog;
use App\Models\AccessOverride;
use App\Models\Credential;
use App\Models\Gate;
use App\Models\GateFactor;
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
        private readonly SecurityLogService $audit,
        private readonly AlertService $alerts,
    ) {}

    public function issueAttemptToken(Gate $gate, Credential $credential, GateDirection $direction, ?int $operatorId = null): string
    {
        $token = Str::random(32);

        Cache::put($this->cacheKey($token), [
            'gate_id' => $gate->id,
            'credential_id' => $credential->id,
            'user_id' => $credential->user_id,
            'direction' => $direction->value,
            'credential_type' => $credential->type->value,
            'issued_by' => $operatorId,
        ], now()->addSeconds((int) $this->settings->get('attempt_token_ttl')));

        return $token;
    }

    public function requirementsFor(Gate $gate, User $user): array
    {
        $factor = $this->factorFor($gate, $user);

        return [
            'faceRequired' => $factor?->require_face ?? true,
            'livenessRequired' => $factor?->liveness_required ?? false,
        ];
    }

    /**
     * @param  array<int, float>  $probeEmbedding
     */
    public function verify(string $attemptToken, Gate $gate, GateDirection $direction, array $probeEmbedding, bool $livenessPassed = false): array
    {
        $startedAt = microtime(true);
        $factors = [];

        // 1. Attempt token valid
        $attempt = Cache::get($this->cacheKey($attemptToken));
        if (!$attempt || (int) $attempt['gate_id'] !== $gate->id || $attempt['direction'] !== $direction->value) {
            Cache::forget($this->cacheKey($attemptToken));
            $factors['attempt_token'] = 'fail';
            $log = $this->writeLog(null, $gate, $direction, CredentialType::Barcode, null, AccessDecision::Denied, 'ATTEMPT_TOKEN_INVALID', $this->duration($startedAt), $factors);

            return ['decision' => AccessDecision::Denied->value, 'reason' => 'ATTEMPT_TOKEN_INVALID', 'face_score' => null, 'log' => $log];
        }
        $factors['attempt_token'] = 'pass';
        $operatorId = $attempt['issued_by'] ?? null;

        // 2. Credential + account + permission + schedule + direction (cheapest first)
        $credential = Credential::with(['user.faceProfile', 'user.presence'])
            ->where('id', $attempt['credential_id'])
            ->where('active', true)
            ->first();

        if (!$credential || !$credential->user) {
            Cache::forget($this->cacheKey($attemptToken));
            $factors['credential'] = 'fail';
            $type = CredentialType::from($attempt['credential_type']);
            $log = $this->writeLog(null, $gate, $direction, $type, null, AccessDecision::Denied, 'CREDENTIAL_INVALID', $this->duration($startedAt), $factors, operatorId: $operatorId);

            return ['decision' => AccessDecision::Denied->value, 'reason' => 'CREDENTIAL_INVALID', 'face_score' => null, 'log' => $log];
        }
        $factors['credential'] = 'pass';
        $user = $credential->user;
        $factor = $this->factorFor($gate, $user);

        if ($user->status !== UserStatus::Active) {
            Cache::forget($this->cacheKey($attemptToken));
            $factors['account_status'] = 'fail';
            $log = $this->writeLog($user, $gate, $direction, $credential->type, null, AccessDecision::Denied, 'USER_INACTIVE', $this->duration($startedAt), $factors, operatorId: $operatorId);

            return ['decision' => AccessDecision::Denied->value, 'reason' => 'USER_INACTIVE', 'face_score' => null, 'log' => $log];
        }
        $factors['account_status'] = 'pass';

        if (!$this->permitted($gate, $user, $factor)) {
            Cache::forget($this->cacheKey($attemptToken));
            $factors['permission'] = 'fail';
            $log = $this->writeLog($user, $gate, $direction, $credential->type, null, AccessDecision::Denied, 'GATE_NOT_PERMITTED', $this->duration($startedAt), $factors, operatorId: $operatorId);

            return ['decision' => AccessDecision::Denied->value, 'reason' => 'GATE_NOT_PERMITTED', 'face_score' => null, 'log' => $log];
        }
        $factors['permission'] = 'pass';

        if (!$this->withinSchedule($gate, $user)) {
            Cache::forget($this->cacheKey($attemptToken));
            $factors['schedule'] = 'fail';
            $log = $this->writeLog($user, $gate, $direction, $credential->type, null, AccessDecision::Denied, 'SCHEDULE_DENIED', $this->duration($startedAt), $factors, operatorId: $operatorId);

            return ['decision' => AccessDecision::Denied->value, 'reason' => 'SCHEDULE_DENIED', 'face_score' => null, 'log' => $log];
        }
        $factors['schedule'] = 'pass';

        if ($gate->maintenance_mode) {
            Cache::forget($this->cacheKey($attemptToken));
            $factors['maintenance'] = 'fail';
            $log = $this->writeLog($user, $gate, $direction, $credential->type, null, AccessDecision::Denied, 'MAINTENANCE_MODE', $this->duration($startedAt), $factors, operatorId: $operatorId);

            return ['decision' => AccessDecision::Denied->value, 'reason' => 'MAINTENANCE_MODE', 'face_score' => null, 'log' => $log];
        }
        $factors['maintenance'] = 'pass';

        $isInside = (bool) ($user->presence?->is_inside ?? false);
        $presenceValid = ($direction === GateDirection::In && !$isInside)
            || ($direction === GateDirection::Out && $isInside);
        $factors['direction'] = $presenceValid ? 'pass' : 'fail';

        if (!$presenceValid) {
            Cache::forget($this->cacheKey($attemptToken));
            $log = $this->writeLog($user, $gate, $direction, $credential->type, null, AccessDecision::Denied, 'PRESENCE_MISMATCH', $this->duration($startedAt), $factors, operatorId: $operatorId);

            return ['decision' => AccessDecision::Denied->value, 'reason' => 'PRESENCE_MISMATCH', 'face_score' => null, 'log' => $log];
        }

        // 3. Liveness (browser blink/head-turn challenge; limitation documented in HANDOFF/README)
        $livenessRequired = $factor?->liveness_required ?? false;
        $factors['liveness'] = $livenessRequired ? ($livenessPassed ? 'pass' : 'fail') : 'skipped';
        if ($livenessRequired && !$livenessPassed) {
            $this->alerts->livenessFailed($gate, $user);

            return ['decision' => 'RETRY', 'reason' => 'LIVENESS_FAILED', 'face_score' => null, 'log' => null];
        }

        // 4. Face compare 1:1 (unless factor config skips it)
        $requireFace = $factor?->require_face ?? true;
        if (!$requireFace) {
            Cache::forget($this->cacheKey($attemptToken));
            $factors['face'] = 'skipped';
            $log = $this->writeLog($user, $gate, $direction, $credential->type, null, AccessDecision::Granted, 'FACE_NOT_REQUIRED', $this->duration($startedAt), $factors, operatorId: $operatorId);

            return ['decision' => AccessDecision::Granted->value, 'reason' => 'FACE_NOT_REQUIRED', 'face_score' => null, 'log' => $log];
        }

        $profile = $user->faceProfile;
        if (!$profile) {
            Cache::forget($this->cacheKey($attemptToken));
            $factors['face'] = 'fail';
            $log = $this->writeLog($user, $gate, $direction, $credential->type, null, AccessDecision::Denied, 'FACE_NOT_ENROLLED', $this->duration($startedAt), $factors, operatorId: $operatorId);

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
            $factors['face'] = 'fail';
            $log = $this->writeLog($user, $gate, $direction, $credential->type, null, AccessDecision::Denied, 'FACE_NOT_ENROLLED', $this->duration($startedAt), $factors, operatorId: $operatorId);

            return ['decision' => AccessDecision::Denied->value, 'reason' => 'FACE_NOT_ENROLLED', 'face_score' => null, 'log' => $log];
        }

        if ($outcome === 'REENROLL_REQUIRED') {
            $factors['face'] = 'fail';
            $log = $this->writeLog($user, $gate, $direction, $credential->type, null, AccessDecision::Denied, 'FACE_REENROLL_REQUIRED', $this->duration($startedAt), $factors, operatorId: $operatorId);

            return ['decision' => AccessDecision::Denied->value, 'reason' => 'FACE_REENROLL_REQUIRED', 'face_score' => null, 'log' => $log];
        }

        $factors['face'] = $outcome === 'GRANTED' ? 'pass' : 'fail';
        $decision = $outcome === 'GRANTED' ? AccessDecision::Granted : AccessDecision::Denied;
        $reason = $decision === AccessDecision::Granted ? 'FACE_MATCHED' : 'FACE_MISMATCH';
        $log = $this->writeLog($user, $gate, $direction, $credential->type, $distance, $decision, $reason, $this->duration($startedAt), $factors, operatorId: $operatorId);

        return ['decision' => $decision->value, 'reason' => $reason, 'face_score' => $distance, 'log' => $log];
    }

    public function override(User $operator, User $approver, User $subject, Gate $gate, GateDirection $direction, string $reason): AccessLog
    {
        return DB::transaction(function () use ($operator, $approver, $subject, $gate, $direction, $reason) {
            $override = AccessOverride::create([
                'user_id' => $subject->id,
                'gate_id' => $gate->id,
                'direction' => $direction->value,
                'operator_id' => $operator->id,
                'approver_id' => $approver->id,
                'reason' => $reason,
            ]);

            return $this->writeLog(
                $subject, $gate, $direction, CredentialType::Barcode, null,
                AccessDecision::Granted, 'OVERRIDE', null,
                ['override' => 'pass', 'override_id' => $override->id],
                isOverride: true,
                operatorId: $operator->id,
                approverId: $approver->id,
            );
        });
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
        string $reason,
        ?int $durationMs = null,
        array $factors = [],
        bool $isOverride = false,
        ?int $operatorId = null,
        ?int $approverId = null,
    ): AccessLog {
        $log = DB::transaction(function () use ($user, $gate, $direction, $type, $faceScore, $decision, $reason, $durationMs, $factors, $isOverride, $operatorId, $approverId) {
            $log = AccessLog::create([
                'user_id' => $user?->id,
                'gate_id' => $gate->id,
                'direction' => $direction,
                'credential_type' => $type,
                'face_score' => $faceScore,
                'duration_ms' => $durationMs,
                'factors' => $factors !== [] ? $factors : null,
                'is_override' => $isOverride,
                'gate_command_status' => $decision === AccessDecision::Granted ? 'pending' : null,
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

            $event = $isOverride
                ? SecurityEventType::AccessOverride
                : ($decision === AccessDecision::Granted ? SecurityEventType::AccessGranted : SecurityEventType::AccessDenied);
            $this->audit->record($event, $operatorId ? User::find($operatorId) : null, $log, [
                'user_id' => $user?->id,
                'reason' => $reason,
                'duration_ms' => $durationMs,
                'approver_id' => $approverId,
            ], null);

            return $log->load(['user', 'gate']);
        });

        $this->alerts->fromAccessLog($log);
        \Illuminate\Support\Facades\Cache::forget('dashboard.summary');

        DB::afterCommit(function () use ($log, $direction, $decision) {
            if ($decision === AccessDecision::Granted) {
                try {
                    SendGateCommand::dispatch($log->gate_id, $log->id, $direction->value);
                } catch (\Throwable $e) {
                    report($e);
                }
            }
            AccessDecided::dispatch($log);
        });

        return $log;
    }

    private function factorFor(Gate $gate, User $user): ?GateFactor
    {
        return GateFactor::query()
            ->where('gate_id', $gate->id)
            ->where('user_type', $this->userType($user))
            ->first();
    }

    private function userType(User $user): string
    {
        return $user->role === UserRole::Admin ? 'admin' : 'student';
    }

    private function permitted(Gate $gate, User $user, ?GateFactor $factor): bool
    {
        $anyConfigured = GateFactor::query()->where('gate_id', $gate->id)->exists();
        if (!$anyConfigured) {
            return true;
        }

        return $factor !== null && $factor->enabled;
    }

    private function withinSchedule(Gate $gate, User $user): bool
    {
        $schedules = \App\Models\AccessSchedule::query()
            ->where('gate_id', $gate->id)
            ->where('user_type', $this->userType($user))
            ->where('enabled', true)
            ->get();

        if ($schedules->isEmpty()) {
            return true;
        }

        $dow = (int) now()->format('w');
        $now = now()->format('H:i:s');

        return $schedules->contains(
            fn ($s) => $s->day_of_week === $dow
                && $now >= $s->start_time
                && $now <= $s->end_time
        );
    }

    private function duration(float $startedAt): int
    {
        return (int) round((microtime(true) - $startedAt) * 1000);
    }

    private function cacheKey(string $token): string
    {
        return "gate_attempt:{$token}";
    }
}
