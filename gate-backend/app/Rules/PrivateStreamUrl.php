<?php

namespace App\Rules;

use Closure;
use Illuminate\Contracts\Validation\ValidationRule;

/**
 * Stream URLs must use rtsp/http and point at a private LAN (or loopback)
 * address. Public addresses are rejected so the vision service cannot be
 * used to reach other hosts (SSRF guard).
 */
class PrivateStreamUrl implements ValidationRule
{
    public function validate(string $attribute, mixed $value, Closure $fail): void
    {
        if (!is_string($value) || $value === '') {
            $fail('A stream URL is required.');

            return;
        }

        $scheme = strtolower((string) parse_url($value, PHP_URL_SCHEME));
        if (!in_array($scheme, ['rtsp', 'http'], true)) {
            $fail('Stream URL must start with rtsp:// or http://.');

            return;
        }

        $host = (string) parse_url($value, PHP_URL_HOST);
        if ($host === '') {
            $fail('Stream URL must include a host.');

            return;
        }

        if (filter_var($host, FILTER_VALIDATE_IP)) {
            if (!self::isPrivateOrLoopback($host)) {
                $fail('Stream URL must point to a private LAN address, not a public address.');
            }

            return;
        }

        $lower = strtolower($host);
        if ($lower === 'localhost' || str_ends_with($lower, '.local') || !str_contains($host, '.')) {
            return; // LAN/mDNS style hostnames
        }

        $resolved = gethostbyname($host);
        if ($resolved !== $host && filter_var($resolved, FILTER_VALIDATE_IP) && !self::isPrivateOrLoopback($resolved)) {
            $fail('Stream URL resolves to a public address; only private LAN addresses are allowed.');

            return;
        }
        if ($resolved === $host) {
            $fail('Stream URL host cannot be verified as a private LAN address.');
        }
    }

    public static function isPrivateOrLoopback(string $ip): bool
    {
        if (filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4)) {
            $long = ip2long($ip);

            return self::inCidr($long, '10.0.0.0', 8)
                || self::inCidr($long, '172.16.0.0', 12)
                || self::inCidr($long, '192.168.0.0', 16)
                || self::inCidr($long, '127.0.0.0', 8);
        }
        if (filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV6)) {
            $first = hexdec(substr(str_replace(':', '', $ip), 0, 2));

            return ($first & 0xfe) === 0xfc // fc00::/7 unique-local
                || $ip === '::1';
        }

        return false;
    }

    private static function inCidr(int $ip, string $network, int $prefix): bool
    {
        $mask = $prefix === 0 ? 0 : (~0 << (32 - $prefix));

        return ($ip & $mask) === (ip2long($network) & $mask);
    }
}
