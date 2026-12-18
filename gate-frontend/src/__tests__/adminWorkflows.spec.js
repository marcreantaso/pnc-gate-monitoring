import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { buildCsvContent } from '@/services/exportService'
import { useAdminStore } from '@/stores/adminStore'
import { useStudentStore } from '@/stores/studentStore'
import {
  classifyConfidence,
  validateCameraConfig,
  validateRemarksForDecision,
  validateSettingsPayload,
} from '@/utils/validators'

describe('Admin console workflows and validators', () => {
  beforeEach(() => {
    window.localStorage.clear()
    setActivePinia(createPinia())
  })

  it('enforces remarks on recapture/reject and syncs decision to student store', () => {
    const admin = useAdminStore()
    const student = useStudentStore()

    expect(validateRemarksForDecision('recapture', '')).toContain('Remarks are required')
    expect(validateRemarksForDecision('rejected', '   ')).toContain('Remarks are required')
    expect(validateRemarksForDecision('approved', '')).toBe('')

    const reg = admin.reviewRegistration('reg-1', 'recapture', 'Glare on glasses')
    expect(reg.status).toBe('recapture')
    student.applyAdminDecision('recapture', 'Glare on glasses')

    expect(student.profile.registrationStatus).toBe('Recapture')
    expect(student.registration.adminRemarks).toBe('Glare on glasses')
    expect(admin.auditLogs[0].action).toBe('Requested recapture')
  })

  it('validates and persists camera config and runs RTSP test', () => {
    const admin = useAdminStore()
    expect(validateCameraConfig({ name: 'Cam 1', rtspUrl: 'http://bad', placement: 'Gate' })).toContain(
      'rtsp://',
    )

    admin.saveCamera(1, {
      name: 'Main Gate Cam 1 Updated',
      rtspUrl: 'rtsp://192.168.10.21:554/stream1',
      placement: 'North Entry',
    })
    const cam1 = admin.cameras.find((c) => c.id === 1)
    expect(cam1.name).toBe('Main Gate Cam 1 Updated')

    const latency = admin.testCamera(3)
    expect(latency).toBeGreaterThan(0)
    expect(admin.cameras.find((c) => c.id === 3).status).toBe('Online')
  })

  it('classifies confidence thresholds and validates settings bounds', () => {
    const thresholds = { match: 0.85, uncertain: 0.12, quality: 0.78 }
    expect(classifyConfidence(0.91, thresholds)).toBe('Identified')
    expect(classifyConfidence(0.75, thresholds)).toBe('Uncertain')
    expect(classifyConfidence(0.5, thresholds)).toBe('Unknown')

    expect(
      validateSettingsPayload({
        thresholds,
        transactions: { duplicateWindowSec: 0, biometricRetentionDays: 365 },
      }),
    ).toContain('Duplicate window')
  })

  it('manages users, reminders, incidents, and CSV generation', () => {
    const admin = useAdminStore()
    const beforeUsers = admin.users.length
    admin.addAdminUser({ name: 'Carla Dizon', email: 'carla@pnc.edu.ph', role: 'Security Officer' })
    expect(admin.users.length).toBe(beforeUsers + 1)

    admin.resolveIncident('inc-2')
    expect(admin.incidents.find((i) => i.id === 'inc-2').status).toBe('Resolved')

    const csv = buildCsvContent(['Name', 'Note'], [['Dela Cruz, Juan', 'Line "A"']])
    expect(csv).toBe('Name,Note\r\n"Dela Cruz, Juan","Line ""A"""')
  })
})
