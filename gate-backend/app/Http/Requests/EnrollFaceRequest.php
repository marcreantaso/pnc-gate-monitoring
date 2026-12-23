<?php

namespace App\Http\Requests;

use App\Enums\UserRole;
use Illuminate\Foundation\Http\FormRequest;

class EnrollFaceRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->role === UserRole::Admin;
    }

    public function rules(): array
    {
        return [
            'consented' => ['required', 'accepted'],
            // Primary path: a JPEG frame forwarded server-to-server to the
            // vision service for embedding. The legacy embedding array is
            // still accepted for API compatibility but is never produced
            // by the enrollment UI anymore.
            'frame' => ['nullable', 'file', 'image', 'max:5120'],
            'pose' => ['nullable', 'string', 'in:front,left,right'],
            'embedding.*' => ['nullable', 'numeric', 'between:-10,10'],
            'embedding' => ['nullable', 'array', 'size:128', function (string $attribute, mixed $value, \Closure $fail) {
                if ($value === null) {
                    return;
                }
                $values = array_map('floatval', is_array($value) ? $value : []);
                if (count($values) === 128) {
                    $mean = array_sum($values) / 128;
                    $variance = array_sum(array_map(fn ($v) => ($v - $mean) ** 2, $values)) / 128;
                    if ($variance < 0.0001) {
                        $fail('Embedding appears constant; capture a real face sample.');
                    }
                }
            }],
        ];
    }

    public function withValidator($validator): void
    {
        $validator->after(function ($validator) {
            if (!$this->hasFile('frame') && !is_array($this->input('embedding'))) {
                $validator->errors()->add('frame', 'A camera frame is required for enrollment.');
            }
        });
    }
}
