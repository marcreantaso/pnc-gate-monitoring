<?php

namespace App\Http\Requests;

use App\Enums\GateDirection;
use App\Enums\UserRole;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class GateVerifyRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->role === UserRole::Admin;
    }

    public function rules(): array
    {
        return [
            'attempt_token' => ['required', 'string', 'max:64'],
            'gate_id' => ['required', 'integer', 'exists:gates,id'],
            'direction' => ['required', Rule::enum(GateDirection::class)],
            'embedding' => ['required', 'array', 'size:128'],
            'embedding.*' => ['required', 'numeric'],
            'liveness_passed' => ['sometimes', 'boolean'],
        ];
    }
}
