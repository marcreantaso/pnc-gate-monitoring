<script setup>
import { reactive, watch } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import ToggleSwitch from '@/components/ui/ToggleSwitch.vue'
import { useToast } from '@/composables/useToast'
import { useAdminStore } from '@/stores/adminStore'
import { formatScore } from '@/utils/formatters'
import { validateSettingsPayload } from '@/utils/validators'

const adminStore = useAdminStore()
const { showToast } = useToast()

const draft = reactive(JSON.parse(JSON.stringify(adminStore.settings)))

watch(
  () => adminStore.settings,
  (next) => {
    Object.assign(draft.thresholds, next.thresholds)
    Object.assign(draft.transactions, next.transactions)
    Object.assign(draft.notifications, next.notifications)
    Object.assign(draft.security, next.security)
  },
  { deep: true },
)

const thresholdFields = [
  { key: 'match', label: 'Match threshold' },
  { key: 'uncertain', label: 'Uncertain margin' },
  { key: 'quality', label: 'Minimum face quality' },
]

function handleSave() {
  const err = validateSettingsPayload(draft)
  if (err) {
    showToast(err, 'warning')
    return
  }
  adminStore.saveSettings(draft)
  showToast('System settings saved.')
}

function handleReset() {
  adminStore.resetSettings()
  showToast('Settings reset to defaults.')
}
</script>

<template>
  <div class="stack-md">
    <div class="grid-2">
      <div class="card panel-pad stack-md">
        <h2 class="panel-title">Recognition thresholds</h2>
        <div v-for="item in thresholdFields" :key="item.key">
          <div class="slider-header">
            <span class="font-semibold">{{ item.label }}</span>
            <span class="font-mono-tabular slider-val">
              {{ formatScore(draft.thresholds[item.key]) }}
            </span>
          </div>
          <input
            v-model.number="draft.thresholds[item.key]"
            type="range"
            min="0"
            max="1"
            step="0.01"
            class="app-range"
          />
        </div>
      </div>

      <div class="card panel-pad stack-md">
        <h2 class="panel-title">Transactions</h2>
        <div>
          <label class="field-label">Duplicate window (seconds)</label>
          <input
            v-model.number="draft.transactions.duplicateWindowSec"
            type="number"
            min="1"
            max="300"
            class="app-input font-mono-tabular"
          />
        </div>
        <div>
          <label class="field-label">Biometric retention (days)</label>
          <input
            v-model.number="draft.transactions.biometricRetentionDays"
            type="number"
            min="30"
            max="3650"
            class="app-input font-mono-tabular"
          />
        </div>
      </div>

      <div class="card panel-pad stack-sm">
        <h2 class="panel-title">Notifications</h2>
        <ToggleSwitch v-model="draft.notifications.regDec" label="Registration decisions" />
        <ToggleSwitch v-model="draft.notifications.recapture" label="Recapture requests" />
        <ToggleSwitch v-model="draft.notifications.camOffline" label="Camera offline alerts" />
      </div>

      <div class="card panel-pad stack-sm">
        <h2 class="panel-title">Security</h2>
        <ToggleSwitch v-model="draft.security.httpsCam" label="Require HTTPS camera access" />
        <ToggleSwitch v-model="draft.security.logAccess" label="Log all template access" />
        <ToggleSwitch v-model="draft.security.twoStep" label="Two-step admin sign in" />
      </div>
    </div>

    <div class="settings-actions">
      <AppButton variant="secondary" @click="handleReset">Reset</AppButton>
      <AppButton variant="primary" @click="handleSave">Save settings</AppButton>
    </div>
  </div>
</template>

<style scoped>
.panel-pad {
  padding: 1.25rem;
}

.panel-title {
  margin: 0;
  font-size: 1rem;
  font-weight: 800;
}

.slider-header {
  display: flex;
  justify-content: space-between;
  font-size: 0.875rem;
  margin-bottom: 0.4rem;
}

.slider-val {
  font-weight: 800;
  color: var(--brand-300);
}

.settings-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.75rem;
}
</style>
