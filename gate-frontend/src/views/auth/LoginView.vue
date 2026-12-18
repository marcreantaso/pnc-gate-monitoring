<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import PnCgaBrand from '@/components/brand/PnCgaBrand.vue'
import UniversityCrest from '@/components/brand/UniversityCrest.vue'
import ForgotPasswordModal from '@/components/modals/ForgotPasswordModal.vue'
import AppButton from '@/components/ui/AppButton.vue'
import { useToast } from '@/composables/useToast'
import { useAdminStore } from '@/stores/adminStore'
import { useAuthStore } from '@/stores/authStore'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const adminStore = useAdminStore()
const { showToast } = useToast()

const selectedRole = ref(route.meta?.defaultRole === 'admin' ? 'admin' : 'student')
const identifier = ref(selectedRole.value === 'admin' ? 'ADMIN001' : '2022-00123')
const password = ref('pncga2026')
const showPassword = ref(false)
const otpCode = ref('')
const forgotOpen = ref(false)

const isAdminMode = computed(() => selectedRole.value === 'admin')

watch(
  () => route.meta?.defaultRole,
  (nextRole) => {
    if (nextRole === 'admin' || nextRole === 'student') {
      switchRole(nextRole)
    }
  },
)

function switchRole(nextRole) {
  selectedRole.value = nextRole
  auth.clearError()
  auth.cancelTwoStep()
  identifier.value = nextRole === 'admin' ? 'ADMIN001' : '2022-00123'
  password.value = 'pncga2026'
}

async function handleSignIn() {
  const result = await auth.signIn({
    role: selectedRole.value,
    identifier: identifier.value,
    password: password.value,
    twoStepEnabled: adminStore.settings.security.twoStep,
  })

  if (!result.ok) return

  if (result.requiresTwoStep) {
    showToast('Two-step verification required. Enter code 482910.', 'info')
    return
  }

  if (selectedRole.value === 'admin') {
    adminStore.addAuditLog('Administrator signed in', auth.user?.email || 'ADMIN001')
    showToast('Signed in to Admin Console.')
    router.push('/admin/dashboard')
  } else {
    showToast('Signed in to Student Portal.')
    router.push('/student/profile')
  }
}

function handleTwoStepVerify() {
  const verified = auth.verifyTwoStep(otpCode.value)
  if (!verified) return
  adminStore.addAuditLog('Administrator completed 2-step sign in', auth.user?.email || 'ADMIN001')
  showToast('Two-step verification passed.')
  router.push('/admin/dashboard')
}
</script>

<template>
  <div class="login-card card">
    <div class="login-card__header">
      <UniversityCrest :size="56" />
      <PnCgaBrand size="lg" />
    </div>

    <div class="role-tabs" role="tablist" aria-label="Account type">
      <button
        type="button"
        role="tab"
        :aria-selected="!isAdminMode"
        class="role-tab"
        :class="{ 'role-tab--active': !isAdminMode }"
        @click="switchRole('student')"
      >
        Student Sign In
      </button>
      <button
        type="button"
        role="tab"
        :aria-selected="isAdminMode"
        class="role-tab"
        :class="{ 'role-tab--active': isAdminMode }"
        @click="switchRole('admin')"
      >
        Administrator
      </button>
    </div>

    <p class="login-helper">
      {{
        isAdminMode
          ? 'Authorized staff only. Access is logged.'
          : 'Use your institutional enrollment credentials.'
      }}
    </p>

    <form v-if="!auth.pendingTwoStepUser" class="login-form" @submit.prevent="handleSignIn">
      <label class="login-field">
        <span class="login-field__label">{{ isAdminMode ? 'Staff ID or email' : 'Student ID or email' }}</span>
        <input
          v-model="identifier"
          type="text"
          autocomplete="username"
          :placeholder="isAdminMode ? 'ADMIN001' : '2022-00123'"
          class="app-input font-mono-tabular"
          required
        />
      </label>

      <label class="login-field">
        <span class="login-field__label">Password</span>
        <input
          v-model="password"
          :type="showPassword ? 'text' : 'password'"
          autocomplete="current-password"
          class="app-input"
          required
        />
      </label>

      <div class="login-options">
        <label class="show-pw-label">
          <input v-model="showPassword" type="checkbox" />
          <span>Show password</span>
        </label>
        <button type="button" class="forgot-btn" @click="forgotOpen = true">
          Forgot password?
        </button>
      </div>

      <p v-if="auth.error" class="login-error" role="alert">{{ auth.error }}</p>

      <AppButton type="submit" variant="primary" size="lg" block :disabled="auth.loading">
        {{ auth.loading ? 'Signing In...' : 'Sign In' }}
      </AppButton>
    </form>

    <form v-else class="login-form" @submit.prevent="handleTwoStepVerify">
      <div class="alert-banner alert-banner--info">
        <div>
          <strong>Two-step verification</strong>
          <div class="otp-hint">Enter the 6-digit security code (demo: <span class="font-mono-tabular">482910</span>).</div>
        </div>
      </div>

      <label class="login-field">
        <span class="login-field__label">Verification Code</span>
        <input
          v-model="otpCode"
          type="text"
          inputmode="numeric"
          maxlength="6"
          placeholder="482910"
          class="app-input font-mono-tabular"
          required
        />
      </label>

      <p v-if="auth.error" class="login-error" role="alert">{{ auth.error }}</p>

      <div class="otp-actions">
        <AppButton variant="secondary" @click="auth.cancelTwoStep()">Back</AppButton>
        <AppButton type="submit" variant="primary" class="flex-1">Verify &amp; Sign In</AppButton>
      </div>
    </form>

    <p v-if="isAdminMode" class="login-footnote">
      Role-based access applies after sign in.
    </p>

    <ForgotPasswordModal :open="forgotOpen" :role="selectedRole" @close="forgotOpen = false" />
  </div>
</template>

<style scoped>
.login-card {
  width: 100%;
  max-width: 24rem;
  padding: 1.75rem;
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}

.login-card__header {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.75rem;
  text-align: center;
}

.role-tabs {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.375rem;
  padding: 0.25rem;
  border-radius: var(--radius-input);
  background: var(--surface-2);
  border: 1px solid var(--border);
}

.role-tab {
  height: 2rem;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--text-muted);
  font-size: 0.75rem;
  font-weight: 700;
  cursor: pointer;
  transition:
    background-color 150ms ease,
    color 150ms ease;
}

.role-tab--active {
  background: var(--brand-900);
  color: var(--brand-300);
}

.login-helper {
  margin: 0;
  font-size: 0.8125rem;
  color: var(--text-muted);
  text-align: center;
}

.login-form {
  display: flex;
  flex-direction: column;
  gap: 0.875rem;
}

.login-field {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.login-field__label {
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--text-muted);
}

.login-options {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 0.75rem;
}

.show-pw-label {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  color: var(--text-muted);
  cursor: pointer;
  user-select: none;
}

.forgot-btn {
  background: transparent;
  border: 0;
  padding: 0;
  color: var(--link);
  font-size: 0.75rem;
  font-weight: 600;
  cursor: pointer;
}

.forgot-btn:hover {
  text-decoration: underline;
}

.login-error {
  margin: 0;
  font-size: 0.75rem;
  font-weight: 700;
  color: var(--danger);
}

.otp-hint {
  font-size: 0.75rem;
  margin-top: 0.25rem;
}

.otp-actions {
  display: flex;
  gap: 0.625rem;
}

.flex-1 {
  flex: 1;
}

.login-footnote {
  margin: 0;
  padding-top: 0.875rem;
  border-top: 1px solid var(--border);
  text-align: center;
  font-size: 0.75rem;
  color: var(--text-muted);
}
</style>
