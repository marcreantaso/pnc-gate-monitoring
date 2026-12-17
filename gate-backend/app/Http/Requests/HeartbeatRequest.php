<?php

namespace App\Http\Requests;

use App\Enums\UserRole;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class HeartbeatRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->role === UserRole::Admin;
    }

    public function rules(): array
    {
        return [
            'device_type' => ['required', Rule::in(['rfid_reader', 'qr_reader', 'camera', 'controller', 'terminal'])],
            'device_key' => ['required', 'string', 'max:80'],
            'status' => ['required', Rule::in(['online', 'offline', 'degraded'])],
            'details' => ['sometimes', 'array'],
        ];
    }
}
