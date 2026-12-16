<?php

namespace App\Http\Requests;

use App\Enums\UserRole;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class CameraRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->role === UserRole::Admin;
    }

    public function rules(): array
    {
        $camera = $this->route('camera');

        return [
            'name' => ['required', 'string', 'max:120'],
            'gate_id' => ['nullable', 'integer', 'exists:gates,id'],
            'rtsp_url' => [
                Rule::requiredIf(fn () => !$camera),
                'nullable', 'string', 'max:2048', 'regex:/^rtsps?:\/\//',
            ],
            'gateway_stream_key' => ['required', 'string', 'max:120', Rule::unique('cameras', 'gateway_stream_key')->ignore($camera)],
            'enabled' => ['sometimes', 'boolean'],
            'line_config' => ['nullable', 'array'],
            'line_config.x1' => ['nullable', 'numeric', 'between:0,1'],
            'line_config.y1' => ['nullable', 'numeric', 'between:0,1'],
            'line_config.x2' => ['nullable', 'numeric', 'between:0,1'],
            'line_config.y2' => ['nullable', 'numeric', 'between:0,1'],
        ];
    }
}
