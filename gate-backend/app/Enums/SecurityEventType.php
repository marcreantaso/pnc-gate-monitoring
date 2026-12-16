<?php

namespace App\Enums;

enum SecurityEventType: string
{
    case AuthLogin = 'auth.login';
    case AuthLoginFailed = 'auth.login_failed';
    case AuthLogout = 'auth.logout';
    case DeviceTokenIssued = 'device_token.issued';
    case DeviceTokenRevoked = 'device_token.revoked';
    case UserCreated = 'user.created';
    case CredentialCreated = 'credential.created';
    case CredentialToggled = 'credential.toggled';
    case FaceEnrolled = 'face.enrolled';
    case SettingChanged = 'setting.changed';
    case DataExported = 'data.exported';
    case AccessOverride = 'access.override';
    case FootageViewed = 'footage.viewed';
}
