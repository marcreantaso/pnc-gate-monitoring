<?php

namespace App\Http\Requests;

use App\Enums\UserRole;
use App\Rules\PrivateStreamUrl;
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
        $isStream = $this->input('source_type', $camera?->source_type ?? 'webcam') === 'stream';

        return [
            'name' => ['required', 'string', 'max:120'],
            'gate_id' => ['nullable', 'integer', 'exists:gates,id'],
            'source_type' => ['nullable', Rule::in(['webcam', 'stream'])],
            'rotation' => ['nullable', 'integer', Rule::in([0, 90, 180, 270])],
            'mirror' => ['sometimes', 'boolean'],
            'rtsp_url' => [
                Rule::requiredIf(fn () => $isStream && !$camera),
                'nullable', 'string', 'max:2048',
                Rule::when($isStream, [new PrivateStreamUrl]),
            ],
            'gateway_stream_key' => ['required', 'string', 'max:120', Rule::unique('cameras', 'gateway_stream_key')->ignore($camera)],
            'enabled' => ['sometimes', 'boolean'],
            'line_config' => ['nullable', 'array'],
            'line_config.x1' => ['nullable', 'numeric', 'between:0,1'],
            'line_config.y1' => ['nullable', 'numeric', 'between:0,1'],
            'line_config.x2' => ['nullable', 'numeric', 'between:0,1'],
            'line_config.y2' => ['nullable', 'numeric', 'between:0,1'],
            'detect_width' => ['nullable', 'integer', 'between:320,4096'],
            'min_face_width' => ['nullable', 'integer', 'between:40,400'],
            'recognition_config' => ['nullable', 'array'],
            'recognition_config.roi' => ['nullable', 'array'],
            'recognition_config.roi.x' => ['nullable', 'numeric', 'between:0,1'],
            'recognition_config.roi.y' => ['nullable', 'numeric', 'between:0,1'],
            'recognition_config.roi.w' => ['nullable', 'numeric', 'between:0,1'],
            'recognition_config.roi.h' => ['nullable', 'numeric', 'between:0,1'],
            'recognition_config.min_sharpness' => ['nullable', 'numeric', 'between:0,5000'],
            'recognition_config.min_brightness' => ['nullable', 'numeric', 'between:0,255'],
        ];
    }

    public function withValidator($validator): void
    {
        $validator->after(function ($validator) {
            $roi = $this->input('recognition_config.roi');
            if (!is_array($roi)) {
                return;
            }
            $x = (float) ($roi['x'] ?? 0);
            $y = (float) ($roi['y'] ?? 0);
            $w = (float) ($roi['w'] ?? 0);
            $h = (float) ($roi['h'] ?? 0);
            if ($w <= 0 || $h <= 0) {
                $validator->errors()->add('recognition_config.roi', 'ROI width and height must be positive.');
            }
            if ($x + $w > 1.0 || $y + $h > 1.0) {
                $validator->errors()->add('recognition_config.roi', 'ROI must lie entirely inside the image (x+w and y+h must not exceed 1).');
            }
        });
    }
}
