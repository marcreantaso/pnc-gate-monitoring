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
            // Primary path: JPEG frame (base64) embedded server-side by
            // the vision service. Legacy embedding array still accepted.
            'frame_base64' => ['nullable', 'string'],
            'embedding' => ['nullable', 'array', 'size:128'],
            'embedding.*' => ['nullable', 'numeric'],
            'liveness_passed' => ['sometimes', 'boolean'],
        ];
    }

    public function withValidator($validator): void
    {
        $validator->after(function ($validator) {
            $hasFrame = is_string($this->input('frame_base64')) && $this->input('frame_base64') !== '';
            if (!$hasFrame && !is_array($this->input('embedding'))) {
                $validator->errors()->add('embedding', 'A face frame or embedding is required.');
            }
        });
    }
}
