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
            'embedding' => ['required', 'array', 'size:128'],
            'embedding.*' => ['required', 'numeric', 'between:-10,10'],
            'embedding' => [function (string $attribute, mixed $value, \Closure $fail) {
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
}
