<?php

namespace App\Http\Requests;

use App\Enums\CredentialType;
use App\Enums\UserRole;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreCredentialRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->role === UserRole::Admin;
    }

    public function rules(): array
    {
        return [
            'type' => ['required', Rule::enum(CredentialType::class)],
            'value' => [
                Rule::requiredIf(fn () => $this->input('type') !== CredentialType::Qr->value),
                'nullable', 'string', 'max:512', 'unique:credentials,value',
            ],
        ];
    }
}
