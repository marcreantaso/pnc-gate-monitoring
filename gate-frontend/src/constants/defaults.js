export const DEFAULT_THRESHOLDS = {
  match: 0.85,
  uncertain: 0.12,
  quality: 0.78,
}

export const DEFAULT_TRANSACTIONS = {
  duplicateWindowSec: 15,
  biometricRetentionDays: 365,
}

export const DEFAULT_NOTIFICATION_SETTINGS = {
  regDec: true,
  recapture: true,
  camOffline: false,
}

export const DEFAULT_SECURITY_SETTINGS = {
  httpsCam: true,
  logAccess: true,
  twoStep: false,
}

export const REGISTRATION_ANGLES = [
  { id: 'front', label: 'Front' },
  { id: 'left', label: 'Left' },
  { id: 'right', label: 'Right' },
]

export const MAX_CAMERAS = 3
