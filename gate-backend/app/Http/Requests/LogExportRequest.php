<?php

namespace App\Http\Requests;

use App\Enums\UserRole;
use Illuminate\Foundation\Http\FormRequest;

class LogExportRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->role === UserRole::Admin;
    }

    public function rules(): array
    {
        return [
            'dataset' => ['required', 'string', 'max:64'],
            'row_count' => ['required', 'integer', 'min:0'],
        ];
    }
}
