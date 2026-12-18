import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useAdminStore } from '@/stores/adminStore'
import { useStudentStore } from '@/stores/studentStore'

describe('Student registration & portal workflows', () => {
  beforeEach(() => {
    window.localStorage.clear()
    setActivePinia(createPinia())
  })

  it('advances through 3-angle capture and triggers recapture alert on failure', () => {
    const student = useStudentStore()
    student.setRegStep(3)
    student.setActiveAngle('front')

    const frontRes = student.captureAngle('front', 'data:image/png;base64,abc', false)
    expect(frontRes.passed).toBe(true)
    expect(student.registration.captures.front.status).toBe('Done')
    expect(student.registration.activeAngle).toBe('left')

    const failRes = student.captureAngle('left', '', true)
    expect(failRes.passed).toBe(false)
    expect(student.registration.step).toBe(3.5)
    expect(student.registration.captures.left.status).toBe('Failed')

    student.retakeAngle('left')
    expect(student.registration.step).toBe(3)
    expect(student.registration.activeAngle).toBe('left')
  })

  it('submits registration and updates admin queue and notifications', () => {
    const student = useStudentStore()
    const admin = useAdminStore()

    student.captureAngle('front', '', false)
    student.captureAngle('left', '', false)
    student.captureAngle('right', '', false)
    expect(student.registration.step).toBe(4)

    const initialNotifs = student.notifications.length
    student.submitRegistration()
    admin.upsertStudentRegistrationSubmission(student.profile, student.registration.captures)

    expect(student.registration.step).toBe(5)
    expect(student.profile.registrationStatus).toBe('Under Review')
    expect(student.notifications.length).toBe(initialNotifs + 1)

    const submittedItem = admin.registrations.find((r) => r.studentId === student.profile.studentId)
    expect(submittedItem?.status).toBe('submitted')
  })
})
