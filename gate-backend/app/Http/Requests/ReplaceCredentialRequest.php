<?php

namespace App\Http\Requests;

use App\Enums\CredentialType;
use App\Enums\UserRole;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class ReplaceCredentialRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->role === UserRole::Admin;
    }

    public function rules(): array
    {
        $credential = $this->route('credential');

        return [
            'value' => [
                Rule::requiredIf($credential instanceof \App\Models\Credential && $credential->type !== CredentialType::Qr),
                'nullable', 'string', 'max:512', 'unique:credentials,value',
            ],
        ];
    }
}
