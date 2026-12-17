<?php

namespace App\Http\Requests;

use App\Enums\GateDirection;
use App\Enums\UserRole;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class OverrideGateRequest extends FormRequest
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
            'user_id' => ['required', 'integer', 'exists:users,id'],
            'reason' => ['required', 'string', 'min:10', 'max:1000'],
            'approver_id' => ['required', 'integer', 'exists:users,id', 'different:user_id'],
            'approver_password' => ['required', 'string'],
        ];
    }
}
