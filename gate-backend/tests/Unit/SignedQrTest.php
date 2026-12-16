<?php

use App\Enums\CredentialType;
use App\Models\Credential;
use App\Services\SignedQrService;

it('signs and validates QR credentials bound to user and credential', function () {
    $credential = new Credential(['user_id' => 9, 'type' => CredentialType::Qr, 'value' => 'temp']);
    $credential->id = 5;

    $token = app(SignedQrService::class)->generate($credential);

    expect($token)->toStartWith('v1.')
        ->and(app(SignedQrService::class)->validate($token, $credential))->toBeTrue();
});

it('rejects tampered or foreign QR tokens', function () {
    $service = app(SignedQrService::class);
    $credential = new Credential(['user_id' => 9, 'type' => CredentialType::Qr, 'value' => 'temp']);
    $credential->id = 5;
    $token = $service->generate($credential);
    $tampered = substr($token, 0, -1).(str_ends_with($token, '0') ? '1' : '0');

    $other = new Credential(['user_id' => 9, 'type' => CredentialType::Qr, 'value' => 'temp']);
    $other->id = 6;

    expect($service->validate($tampered, $credential))->toBeFalse()
        ->and($service->validate($token, $other))->toBeFalse();
});
