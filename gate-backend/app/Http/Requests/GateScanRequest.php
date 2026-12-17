<?php

namespace App\Http\Requests;

use App\Enums\CredentialType;
use App\Enums\UserRole;
use App\Enums\GateDirection;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class GateScanRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->role === UserRole::Admin;
    }

    public function rules(): array
    {
        return [
            'gate_id' => ['required', 'integer', 'exists:gates,id'],
            'direction' => ['required', Rule::enum(GateDirection::class)],
            'credential_type' => ['required', Rule::enum(CredentialType::class)],
            'credential_value' => ['required', 'string', 'max:120'],
        ];
    }
}
