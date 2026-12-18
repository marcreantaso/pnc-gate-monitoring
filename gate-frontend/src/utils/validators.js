export function validateRequired(value, label = 'This field') {
  if (!String(value ?? '').trim()) {
    return `${label} is required.`
  }
  return ''
}

export function validateRemarksForDecision(decision, remarks) {
  if (decision === 'recapture' && !String(remarks ?? '').trim()) {
    return 'Remarks are required for recapture.'
  }
  if (decision === 'rejected' && !String(remarks ?? '').trim()) {
    return 'Remarks are required to reject.'
  }
  return ''
}

export function validateCameraConfig(camera) {
  if (!String(camera?.name ?? '').trim()) return 'Camera name is required.'
  const rtsp = String(camera?.rtspUrl ?? '').trim()
  if (!rtsp || !rtsp.startsWith('rtsp://')) {
    return 'RTSP URL must start with rtsp://.'
  }
  if (!String(camera?.placement ?? '').trim()) return 'Camera placement is required.'
  return ''
}

export function validateSettingsPayload({ thresholds, transactions }) {
  for (const key of ['match', 'uncertain', 'quality']) {
    const val = Number(thresholds?.[key])
    if (Number.isNaN(val) || val < 0 || val > 1) {
      return 'Threshold values must be between 0.00 and 1.00.'
    }
  }
  const dup = Number(transactions?.duplicateWindowSec)
  if (!Number.isFinite(dup) || dup < 1 || dup > 300) {
    return 'Duplicate window must be between 1 and 300 seconds.'
  }
  const ret = Number(transactions?.biometricRetentionDays)
  if (!Number.isFinite(ret) || ret < 30 || ret > 3650) {
    return 'Biometric retention must be between 30 and 3650 days.'
  }
  return ''
}

export function classifyConfidence(confidence, thresholds) {
  const score = Number(confidence)
  const match = Number(thresholds?.match ?? 0.85)
  const uncertainFloor = Math.max(0, match - Number(thresholds?.uncertain ?? 0.12))
  if (score >= match) return 'Identified'
  if (score >= uncertainFloor) return 'Uncertain'
  return 'Unknown'
}
