<?php

namespace App\Services;

use App\Models\Credential;

class SignedQrService
{
    public function generate(Credential $credential): string
    {
        $payload = $this->base64Url($this->payload($credential));

        return 'v1.'.$payload.'.'.$this->sign($payload);
    }

    public function validate(string $value, Credential $credential): bool
    {
        $parts = explode('.', $value);
        if (count($parts) !== 3 || $parts[0] !== 'v1') {
            return false;
        }

        if (!hash_equals($this->sign($parts[1]), $parts[2])) {
            return false;
        }

        $decoded = json_decode(base64_decode(strtr($parts[1], '-_', '+/'), true) ?: '', true);

        return is_array($decoded)
            && ($decoded['u'] ?? null) === $credential->user_id
            && ($decoded['c'] ?? null) === $credential->id;
    }

    public function isSigned(string $value): bool
    {
        return str_starts_with($value, 'v1.');
    }

    private function payload(Credential $credential): string
    {
        return json_encode(['u' => $credential->user_id, 'c' => $credential->id]);
    }

    private function sign(string $payload): string
    {
        return hash_hmac('sha256', $payload, $this->key());
    }

    private function key(): string
    {
        $key = (string) config('app.key');
        if (str_starts_with($key, 'base64:')) {
            $decoded = base64_decode(substr($key, 7), true);

            return $decoded === false ? $key : $decoded;
        }

        return $key;
    }
    private function base64Url(string $data): string
    {
        return rtrim(strtr(base64_encode($data), '+/', '-_'), '=');
    }
}
