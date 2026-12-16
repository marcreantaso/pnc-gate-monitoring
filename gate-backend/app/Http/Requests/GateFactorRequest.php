<?php

namespace App\Http\Requests;

use App\Enums\UserRole;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class GateFactorRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->role === UserRole::Admin;
    }

    public function rules(): array
    {
        return [
            'user_type' => ['required', Rule::in(['admin', 'student'])],
            'enabled' => ['sometimes', 'boolean'],
            'require_face' => ['sometimes', 'boolean'],
            'liveness_required' => ['sometimes', 'boolean'],
        ];
    }
}
