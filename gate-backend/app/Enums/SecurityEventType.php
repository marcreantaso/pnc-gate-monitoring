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
    case UserUpdated = 'user.updated';
    case CredentialCreated = 'credential.created';
    case CredentialToggled = 'credential.toggled';
    case FaceEnrolled = 'face.enrolled';
    case FaceDuplicateRejected = 'face.duplicate_rejected';
    case FaceProfilesReset = 'face.profiles_reset';
    case FaceProfileDeleted = 'face.profile_deleted';
    case FaceProfilesImported = 'face.profiles_imported';
    case StudentsImported = 'students.imported';
    case UserStatusChanged = 'user.status_changed';
    case CredentialRevoked = 'credential.revoked';
    case CredentialReplaced = 'credential.replaced';
    case CredentialArchived = 'credential.archived';
    case CredentialDeleted = 'credential.deleted';
    case SettingChanged = 'setting.changed';
    case DataExported = 'data.exported';
    case AccessGranted = 'access.granted';
    case AccessDenied = 'access.denied';
    case AccessOverride = 'access.override';
    case FootageViewed = 'footage.viewed';
    case CameraIdentityViewed = 'camera.identity_viewed';
    case FaceGalleryFetched = 'face.gallery_fetched';
    case GateEmergencyRelease = 'gate.emergency_release';
    case AlertAcknowledged = 'alert.acknowledged';
    case AlertResolved = 'alert.resolved';
}
