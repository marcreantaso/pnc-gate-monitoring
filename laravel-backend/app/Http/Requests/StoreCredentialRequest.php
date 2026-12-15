<?php

namespace App\Http\Requests;

use App\Enums\CredentialType;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreCredentialRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'type' => ['required', Rule::enum(CredentialType::class)],
            'value' => ['required', 'string', 'max:120', 'unique:credentials,value'],
        ];
    }
}
