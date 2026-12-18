<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import { useToast } from '@/composables/useToast'
import { useAdminStore } from '@/stores/adminStore'
import { useStudentStore } from '@/stores/studentStore'
import { getInitials, statusTone } from '@/utils/formatters'
import { validateRemarksForDecision } from '@/utils/validators'

const route = useRoute()
const router = useRouter()
const adminStore = useAdminStore()
const studentStore = useStudentStore()
const { showToast } = useToast()

const activeReg = computed(() => {
  const paramId = route.params.id
  return (
    adminStore.registrations.find((r) => r.id === paramId) ||
    adminStore.selectedRegistration ||
    adminStore.registrations[0]
  )
})

const remarks = ref(activeReg.value?.remarks || '')
const remarksError = ref('')

watch(
  activeReg,
  (nextReg) => {
    remarks.value = nextReg?.remarks || ''
    remarksError.value = ''
  },
  { immediate: true },
)

const statusLabel = computed(() => {
  const map = {
    submitted: 'Submitted',
    review: 'Under Review',
    recapture: 'Recapture',
    approved: 'Approved',
    rejected: 'Rejected',
  }
  return map[activeReg.value?.status] || 'Submitted'
})

function selectCandidate(reg) {
  adminStore.selectRegistration(reg.id)
  router.replace(`/admin/registrations/${reg.id}`)
}

function handleDecision(decision) {
  if (!activeReg.value) return
  const validationMsg = validateRemarksForDecision(decision, remarks.value)
  if (validationMsg) {
    remarksError.value = validationMsg
    showToast(validationMsg, 'warning')
    return
  }

  remarksError.value = ''
  const updated = adminStore.reviewRegistration(activeReg.value.id, decision, remarks.value.trim())

  if (updated && updated.studentId === studentStore.profile.studentId) {
    studentStore.applyAdminDecision(decision, remarks.value.trim())
  }

  const msgMap = {
    approved: 'Registration approved! Biometric template activated.',
    recapture: 'Recapture requested and student notified.',
    rejected: 'Registration rejected and student notified.',
  }
  showToast(msgMap[decision], decision === 'rejected' ? 'danger' : 'success')
  router.push('/admin/registrations')
}
</script>

<template>
  <div v-if="activeReg" class="stack-md">
    <div class="row-between">
      <div class="breadcrumb">
        <button type="button" class="breadcrumb__link" @click="router.push('/admin/registrations')">
          Registrations
        </button>
        <span>/</span>
        <span>Review</span>
        <span>/</span>
        <strong class="breadcrumb__current">{{ activeReg.studentName }}</strong>
      </div>
      <AppButton variant="secondary" size="sm" @click="router.push('/admin/registrations')">
        ← Back to Queue
      </AppButton>
    </div>

    <div>
      <div class="queue-label">Queue ({{ adminStore.registrations.length }})</div>
      <div class="queue-strip">
        <button
          v-for="cand in adminStore.registrations"
          :key="cand.id"
          type="button"
          class="queue-chip card"
          :class="{ 'queue-chip--active': cand.id === activeReg.id }"
          @click="selectCandidate(cand)"
        >
          <div class="queue-chip__name">{{ cand.studentName }}</div>
          <div class="queue-chip__sub">{{ cand.submittedAt }}</div>
        </button>
      </div>
    </div>

    <div class="card summary-banner">
      <div class="summary-banner__left">
        <div class="summary-avatar">{{ getInitials(activeReg.studentName) }}</div>
        <div>
          <div class="summary-name">{{ activeReg.studentName }}</div>
          <div class="summary-meta font-mono-tabular">
            {{ activeReg.program }}, {{ activeReg.yearLevel }} · ID {{ activeReg.studentId }}
          </div>
        </div>
      </div>
      <AppBadge :tone="statusTone(statusLabel)">{{ statusLabel }}</AppBadge>
    </div>

    <div class="card panel-pad stack-md">
      <h2 class="panel-title">Submitted views</h2>
      <div class="grid-3">
        <div
          v-for="view in activeReg.views"
          :key="view.angle"
          class="view-card"
          :class="{ 'view-card--warn': view.tone === 'warning' }"
        >
          <div class="view-card__box">{{ view.angle }} Face Image</div>
          <div class="row-between">
            <span class="font-bold">{{ view.angle }}</span>
            <span
              class="font-mono-tabular font-extrabold"
              :style="{ color: `var(--${view.tone})` }"
            >
              {{ view.score }}%
            </span>
          </div>
        </div>
      </div>

      <div class="checks-table">
        <div v-for="chk in activeReg.checks" :key="chk.label" class="checks-table__row">
          <span class="font-semibold">{{ chk.label }}</span>
          <AppBadge :tone="statusTone(chk.status)">{{ chk.status }}</AppBadge>
        </div>
      </div>
    </div>

    <div class="card panel-pad stack-md">
      <div>
        <label class="field-label">Remarks (required for reject or recapture)</label>
        <textarea
          v-model="remarks"
          rows="3"
          class="app-textarea"
          placeholder="Enter feedback for the student (e.g., Please recapture right angle without glare)..."
        />
        <p v-if="remarksError" class="remarks-error" role="alert">{{ remarksError }}</p>
      </div>

      <div class="grid-3">
        <AppButton variant="primary" size="lg" @click="handleDecision('approved')">
          Approve
        </AppButton>
        <AppButton variant="warning" size="lg" @click="handleDecision('recapture')">
          Request recapture
        </AppButton>
        <AppButton variant="danger" size="lg" @click="handleDecision('rejected')">
          Reject
        </AppButton>
      </div>
    </div>
  </div>
</template>

<style scoped>
.breadcrumb {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  font-size: 0.75rem;
  color: var(--text-muted);
}

.breadcrumb__link {
  background: transparent;
  border: 0;
  padding: 0;
  color: var(--link);
  cursor: pointer;
  font-size: 0.75rem;
}

.breadcrumb__current {
  color: var(--text);
}

.queue-label {
  font-size: 0.75rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--text-muted);
  margin-bottom: 0.5rem;
}

.queue-strip {
  display: flex;
  gap: 0.75rem;
  overflow-x: auto;
  padding-bottom: 0.35rem;
}

.queue-chip {
  min-width: 185px;
  padding: 0.75rem;
  text-align: left;
  cursor: pointer;
  flex-shrink: 0;
  color: var(--text);
}

.queue-chip--active {
  border-color: var(--brand-500);
  border-width: 2px;
}

.queue-chip__name {
  font-size: 0.875rem;
  font-weight: 700;
}

.queue-chip__sub {
  font-size: 0.6875rem;
  color: var(--text-muted);
}

.summary-banner {
  padding: 1.25rem;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}

.summary-banner__left {
  display: flex;
  align-items: center;
  gap: 1rem;
}

.summary-avatar {
  width: 3.5rem;
  height: 3.5rem;
  border-radius: 9999px;
  border: 1px solid var(--brand-500);
  background: var(--brand-900);
  color: var(--brand-300);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 1.125rem;
  font-weight: 800;
}

.summary-name {
  font-size: 1.125rem;
  font-weight: 800;
}

.summary-meta {
  font-size: 0.75rem;
  color: var(--text-muted);
}

.panel-pad {
  padding: 1.25rem;
}

.panel-title {
  margin: 0;
  font-size: 1rem;
  font-weight: 800;
}

.view-card {
  padding: 0.75rem;
  border-radius: var(--radius-input);
  border: 1px solid var(--border);
  background: var(--surface-2);
}

.view-card--warn {
  border-color: var(--warning);
}

.view-card__box {
  height: 11rem;
  border-radius: var(--radius-input);
  background: var(--bg);
  color: var(--text-muted);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 0.875rem;
  font-weight: 700;
  margin-bottom: 0.625rem;
}

.checks-table {
  border: 1px solid var(--border);
  border-radius: var(--radius-input);
  overflow: hidden;
}

.checks-table__row {
  padding: 0.65rem 1rem;
  border-bottom: 1px solid var(--border);
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 0.875rem;
}

.checks-table__row:last-child {
  border-bottom: 0;
}

.remarks-error {
  margin: 0.4rem 0 0;
  font-size: 0.75rem;
  font-weight: 700;
  color: var(--danger);
}
</style>
