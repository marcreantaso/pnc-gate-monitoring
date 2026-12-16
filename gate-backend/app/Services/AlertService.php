<?php

namespace App\Services;

use App\Enums\AccessDecision;
use App\Events\AlertRaised;
use App\Mail\AlertNotification;
use App\Models\AccessLog;
use App\Models\Alert;
use App\Models\Gate;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Throwable;

class AlertService
{
    public function __construct(private readonly SettingsService $settings) {}

    public function raise(string $type, string $severity, ?Gate $gate, ?Model $subject, string $message, array $metadata = []): Alert
    {
        $existing = Alert::where('type', $type)
            ->where('status', 'open')
            ->where('gate_id', $gate?->id)
            ->where('subject_type', $subject?->getMorphClass())
            ->where('subject_id', $subject?->getKey())
            ->where('created_at', '>=', now()->subMinutes(15))
            ->latest('id')
            ->first();

        if ($existing) {
            return $existing;
        }

        $alert = Alert::create([
            'type' => $type,
            'severity' => $severity,
            'gate_id' => $gate?->id,
            'subject_type' => $subject?->getMorphClass(),
            'subject_id' => $subject?->getKey(),
            'message' => $message,
            'metadata' => $metadata !== [] ? $metadata : null,
            'status' => 'open',
        ]);

        $this->notify($alert);

        return $alert;
    }

    public function fromAccessLog(AccessLog $log): void
    {
        if ($log->decision !== AccessDecision::Denied) {
            return;
        }

        $subject = $log->user ?? $log->gate;
        $gateLabel = $log->gate?->name ?? 'a gate';

        match ($log->reason) {
            'CREDENTIAL_NOT_FOUND', 'CREDENTIAL_INVALID', 'ATTEMPT_TOKEN_INVALID' => $this->raise(
                'invalid_credential', 'warning', $log->gate, $subject,
                "Invalid credential attempt at {$gateLabel}.",
                ['access_log_id' => $log->id, 'reason' => $log->reason],
            ),
            'FACE_MISMATCH', 'FACE_NOT_ENROLLED' => $this->raise(
                'face_failure', 'warning', $log->gate, $subject,
                "Face verification failed at {$gateLabel}.",
                ['access_log_id' => $log->id, 'reason' => $log->reason],
            ),
            default => null,
        };

        $threshold = (int) $this->settings->get('alert_repeat_threshold');
        $window = (int) $this->settings->get('alert_repeat_window_minutes');
        $query = AccessLog::query()
            ->where('decision', AccessDecision::Denied->value)
            ->where('created_at', '>=', now()->subMinutes($window));
        $query->when($log->user_id, fn ($q) => $q->where('user_id', $log->user_id), fn ($q) => $q->where('gate_id', $log->gate_id));
        if ($query->count() >= $threshold) {
            $this->raise(
                'repeated_failures', 'critical', $log->gate, $subject,
                "Repeated access failures at {$gateLabel} ({$threshold} in {$window} minutes).",
                ['access_log_id' => $log->id, 'threshold' => $threshold, 'window_minutes' => $window],
            );
        }
    }

    public function livenessFailed(AccessLog|Gate $gate, ?Model $subject): void
    {
        $this->raise(
            'liveness_failure', 'warning',
            $gate instanceof Gate ? $gate : $gate->gate,
            $subject,
            'Liveness check failed.',
            [],
        );
    }

    private function notify(Alert $alert): void
    {
        try {
            AlertRaised::dispatch($alert);
        } catch (Throwable $e) {
            Log::warning('Alert broadcast failed: '.$e->getMessage());
        }

        $emailTo = trim((string) $this->settings->get('alert_email_to'));
        if ($emailTo !== '' && $alert->severity === 'critical') {
            try {
                Mail::to($emailTo)->send(new AlertNotification($alert));
            } catch (Throwable $e) {
                Log::warning('Alert email failed: '.$e->getMessage());
            }
        }
    }
}
