<?php

namespace App\Services;

use App\Models\Setting;
use App\Models\User;

class SettingsService
{
    public const KEYS = [
        'campus_name',
        'face_strict_threshold',
        'face_loose_threshold',
        'attempt_token_ttl',
        'access_log_retention_days',
        'snapshot_retention_days',
        'alert_repeat_threshold',
        'alert_repeat_window_minutes',
        'alert_offline_minutes',
        'alert_email_to',
        'backup_retention_days',
    ];

    public function defaults(): array
    {
        return [
            'campus_name' => 'University of Cabuyao',
            'face_strict_threshold' => (float) config('gate.face.strict_threshold'),
            'face_loose_threshold' => (float) config('gate.face.loose_threshold'),
            'attempt_token_ttl' => (int) config('gate.attempt_token_ttl'),
            'access_log_retention_days' => 365,
            'snapshot_retention_days' => 90,
            'alert_repeat_threshold' => 5,
            'alert_repeat_window_minutes' => 10,
            'alert_offline_minutes' => 5,
            'alert_email_to' => '',
            'backup_retention_days' => 7,
        ];
    }

    public function all(): array
    {
        $stored = Setting::query()->pluck('value', 'key');
        $values = $this->defaults();
        foreach ($values as $key => $default) {
            if ($stored->has($key)) {
                $raw = $stored->get($key);
                $values[$key] = is_array($raw) && array_key_exists('v', $raw) ? $raw['v'] : $default;
            }
        }

        return $values;
    }

    public function get(string $key): mixed
    {
        return $this->all()[$key] ?? null;
    }

    public function seedDefaults(?User $actor = null): void
    {
        foreach ($this->defaults() as $key => $value) {
            Setting::query()->updateOrCreate(
                ['key' => $key],
                ['value' => ['v' => $value], 'updated_by' => $actor?->id],
            );
        }
    }

    public function update(array $input, ?User $actor): array
    {
        $changed = [];
        foreach (self::KEYS as $key) {
            if (!array_key_exists($key, $input)) {
                continue;
            }
            Setting::query()->updateOrCreate(
                ['key' => $key],
                ['value' => ['v' => $input[$key]], 'updated_by' => $actor?->id],
            );
            $changed[] = $key;
        }

        return $changed;
    }
}
