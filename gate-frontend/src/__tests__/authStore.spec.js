import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useAuthStore } from '@/stores/authStore'

describe('authStore', () => {
  beforeEach(() => {
    window.localStorage.clear()
    setActivePinia(createPinia())
  })

  it('authenticates valid student credentials and persists session', async () => {
    const auth = useAuthStore()
    const res = await auth.signIn({
      role: 'student',
      identifier: '2022-00123',
      password: 'password123',
    })

    expect(res.ok).toBe(true)
    expect(res.requiresTwoStep).toBe(false)
    expect(auth.isAuthenticated).toBe(true)
    expect(auth.role).toBe('student')
  })

  it('rejects unrecognized admin credentials', async () => {
    const auth = useAuthStore()
    const res = await auth.signIn({
      role: 'admin',
      identifier: 'randomuser',
      password: 'password123',
    })

    expect(res.ok).toBe(false)
    expect(auth.error).toContain('Unrecognized staff credentials')
    expect(auth.isAuthenticated).toBe(false)
  })

  it('supports two-step verification when enabled for admin', async () => {
    const auth = useAuthStore()
    const res = await auth.signIn({
      role: 'admin',
      identifier: 'ADMIN001',
      password: 'password123',
      twoStepEnabled: true,
    })

    expect(res.ok).toBe(true)
    expect(res.requiresTwoStep).toBe(true)
    expect(auth.isAuthenticated).toBe(false)

    expect(auth.verifyTwoStep('000000')).toBe(false)
    expect(auth.error).toContain('Invalid 6-digit')

    expect(auth.verifyTwoStep('482910')).toBe(true)
    expect(auth.isAuthenticated).toBe(true)
    expect(auth.role).toBe('admin')

    auth.signOut()
    expect(auth.isAuthenticated).toBe(false)
  })
})
