<?php

namespace App\Http\Requests;

use App\Enums\UserRole;
use App\Enums\UserStatus;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateUserRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->role === UserRole::Admin;
    }

    public function rules(): array
    {
        $userId = $this->route('user')?->id;

        return [
            'display_id' => ['sometimes', 'string', 'max:32', Rule::unique('users', 'display_id')->ignore($userId)],
            'full_name' => ['sometimes', 'string', 'max:120'],
            'email' => ['sometimes', 'email', 'max:160', Rule::unique('users', 'email')->ignore($userId)],
            'department' => ['sometimes', 'string', 'max:80'],
            'program' => ['sometimes', 'nullable', 'string', 'max:80'],
            'year_level' => ['sometimes', 'nullable', 'string', 'max:20'],
            'section' => ['sometimes', 'nullable', 'string', 'max:32'],
            'status' => ['sometimes', Rule::enum(UserStatus::class)],
        ];
    }
}
