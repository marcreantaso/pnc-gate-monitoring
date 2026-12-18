import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { resolveLoginAccount } from '@/services/authService'
import { loadState, removeState, saveState } from '@/services/storageService'

export const useAuthStore = defineStore('auth', () => {
  const user = ref(loadState('session_user', null))
  const loading = ref(false)
  const error = ref('')
  const pendingTwoStepUser = ref(null)
  const twoStepCodeHint = '482910'

  const isAuthenticated = computed(() => Boolean(user.value))
  const role = computed(() => user.value?.role || null)

  function clearError() {
    error.value = ''
  }

  async function signIn({ role: targetRole, identifier, password, twoStepEnabled = false }) {
    loading.value = true
    error.value = ''
    try {
      const result = resolveLoginAccount({ role: targetRole, identifier, password })
      if (!result.ok) {
        error.value = result.error
        return { ok: false, requiresTwoStep: false }
      }

      if (targetRole === 'admin' && twoStepEnabled) {
        pendingTwoStepUser.value = result.user
        return { ok: true, requiresTwoStep: true }
      }

      user.value = result.user
      saveState('session_user', user.value)
      return { ok: true, requiresTwoStep: false }
    } finally {
      loading.value = false
    }
  }

  function verifyTwoStep(code) {
    error.value = ''
    if (!pendingTwoStepUser.value) {
      error.value = 'No pending verification session.'
      return false
    }
    if (String(code ?? '').trim() !== twoStepCodeHint) {
      error.value = 'Invalid 6-digit verification code. Use 482910.'
      return false
    }
    user.value = pendingTwoStepUser.value
    pendingTwoStepUser.value = null
    saveState('session_user', user.value)
    return true
  }

  function cancelTwoStep() {
    pendingTwoStepUser.value = null
    error.value = ''
  }

  function signOut() {
    user.value = null
    pendingTwoStepUser.value = null
    error.value = ''
    removeState('session_user')
  }

  return {
    user,
    loading,
    error,
    pendingTwoStepUser,
    twoStepCodeHint,
    isAuthenticated,
    role,
    clearError,
    signIn,
    verifyTwoStep,
    cancelTwoStep,
    signOut,
  }
})
