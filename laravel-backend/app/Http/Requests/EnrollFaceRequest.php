<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class EnrollFaceRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'consented' => ['required', 'accepted'],
            'embedding' => ['sometimes', 'array', 'min:8'],
            'embedding.*' => ['numeric'],
        ];
    }
}
