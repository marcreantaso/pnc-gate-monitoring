<?php

use App\Services\EnrollmentImageValidator;

function jpegBytes(): string
{
    return "\xFF\xD8\xFF\xE0".str_repeat('a', 32);
}

function pngBytes(): string
{
    return "\x89PNG\r\n\x1A\n".str_repeat('b', 32);
}

function heifBytes(): string
{
    return str_repeat("\0", 4).'ftypheic'.str_repeat('c', 32);
}

it('detects jpeg, png and heif signatures', function () {
    $validator = app(EnrollmentImageValidator::class);

    expect($validator->detect(jpegBytes()))->toBe('jpeg')
        ->and($validator->detect(pngBytes()))->toBe('png')
        ->and($validator->detect(heifBytes()))->toBe('heif')
        ->and($validator->detect('not an image'))->toBeNull();
});

it('accepts matching jpeg and png signatures', function () {
    $validator = app(EnrollmentImageValidator::class);

    expect($validator->rejectionReason(jpegBytes(), 'jpg'))->toBeNull()
        ->and($validator->rejectionReason(jpegBytes(), 'jpeg'))->toBeNull()
        ->and($validator->rejectionReason(pngBytes(), 'png'))->toBeNull();
});

it('rejects heif content disguised as jpeg', function () {
    $validator = app(EnrollmentImageValidator::class);

    $reason = $validator->rejectionReason(heifBytes(), 'jpg');
    expect($reason)->not->toBeNull()
        ->and($reason)->toContain('HEIF');
});

it('rejects signature and extension mismatches and unknown content', function () {
    $validator = app(EnrollmentImageValidator::class);

    expect($validator->rejectionReason(pngBytes(), 'jpg'))->toContain('do not match')
        ->and($validator->rejectionReason('plain text', 'jpg'))->toContain('not a recognised')
        ->and($validator->rejectionReason('', 'jpg'))->toContain('empty');
});
