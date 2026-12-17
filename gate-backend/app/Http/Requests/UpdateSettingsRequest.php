<?php

namespace App\Http\Requests;

use App\Enums\UserRole;
use Illuminate\Foundation\Http\FormRequest;

class UpdateSettingsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->role === UserRole::Admin;
    }

    public function rules(): array
    {
        return [
            'campus_name' => ['sometimes', 'string', 'max:120'],
            'face_strict_threshold' => ['sometimes', 'numeric', 'min:0', 'max:2'],
            'face_loose_threshold' => ['sometimes', 'numeric', 'min:0', 'max:2'],
            'attempt_token_ttl' => ['sometimes', 'integer', 'min:10', 'max:600'],
            'access_log_retention_days' => ['sometimes', 'integer', 'min:1', 'max:3650'],
            'snapshot_retention_days' => ['sometimes', 'integer', 'min:1', 'max:3650'],
            'alert_repeat_threshold' => ['sometimes', 'integer', 'min:1', 'max:100'],
            'alert_repeat_window_minutes' => ['sometimes', 'integer', 'min:1', 'max:1440'],
            'alert_offline_minutes' => ['sometimes', 'integer', 'min:1', 'max:1440'],
            'alert_email_to' => ['sometimes', 'nullable', 'email', 'max:160'],
            'backup_retention_days' => ['sometimes', 'integer', 'min:1', 'max:365'],
        ];
    }
}
