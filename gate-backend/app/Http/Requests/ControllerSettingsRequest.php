<?php

namespace App\Http\Requests;

use App\Enums\UserRole;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class ControllerSettingsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->role === UserRole::Admin;
    }

    public function rules(): array
    {
        return [
            'driver' => ['required', Rule::in(['simulated', 'real'])],
            'controller_host' => ['nullable', 'string', 'max:255'],
            'controller_port' => ['nullable', 'integer', 'min:1', 'max:65535'],
            'relay_channel' => ['nullable', 'integer', 'min:1', 'max:16'],
        ];
    }
}
