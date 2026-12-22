<?php

namespace App\Services;

/**
 * Validates enrollment photo contents by their actual file signatures
 * (magic bytes), never by filename extension alone. This catches the
 * known dataset problems: HEIF/HEIC files renamed to .jpg, PNG bytes
 * with a .jpg name, and truncated/unreadable files.
 */
class EnrollmentImageValidator
{
    /** @var array<int, string> ISO-BMFF brands treated as HEIF-family. */
    private const HEIF_BRANDS = ['heic', 'heix', 'hevc', 'hevs', 'heim', 'heis', 'hevm', 'hevs', 'mif1', 'mif2', 'msf1', 'heif', 'avif', 'avis'];

    /**
     * Detect the real image format from magic bytes.
     *
     * @return 'jpeg'|'png'|'heif'|null null when the bytes match no known image signature
     */
    public function detect(string $bytes): ?string
    {
        if (strlen($bytes) >= 3 && $bytes[0] === "\xFF" && $bytes[1] === "\xD8" && $bytes[2] === "\xFF") {
            return 'jpeg';
        }
        if (str_starts_with($bytes, "\x89PNG\r\n\x1A\n")) {
            return 'png';
        }
        if (strlen($bytes) >= 12 && substr($bytes, 4, 4) === 'ftyp'
            && in_array(substr($bytes, 8, 4), self::HEIF_BRANDS, true)) {
            return 'heif';
        }

        return null;
    }

    /**
     * Returns a human-readable rejection reason, or null when the bytes
     * are a JPEG/PNG whose signature agrees with the given extension
     * (jpg/jpeg/png). Unknown extensions only check that the contents
     * are a supported image.
     */
    public function rejectionReason(string $bytes, ?string $extension = null): ?string
    {
        if ($bytes === '') {
            return 'file is empty or unreadable';
        }

        $detected = $this->detect($bytes);
        $extension = strtolower(ltrim((string) $extension, '.'));

        if ($detected === null) {
            return 'file contents are not a recognised JPEG or PNG image';
        }
        if ($detected === 'heif') {
            $suffix = $extension !== '' ? ' disguised as .'.$extension : '';

            return 'file contents are HEIF/HEIC'.$suffix.'; convert to JPEG or PNG first';
        }

        $expected = match ($extension) {
            'jpg', 'jpeg' => 'jpeg',
            'png' => 'png',
            default => null,
        };
        if ($expected !== null && $expected !== $detected) {
            return "file contents ({$detected}) do not match the .{$extension} extension";
        }

        return null;
    }
}
