<script setup>
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import { useStudentStore } from '@/stores/studentStore'
import { getInitials, statusTone } from '@/utils/formatters'

const router = useRouter()
const studentStore = useStudentStore()

const profileRows = computed(() => [
  { label: 'Student ID', value: studentStore.profile.studentId, mono: true },
  { label: 'Full name', value: studentStore.profile.fullName, mono: false },
  { label: 'Program', value: studentStore.profile.program, mono: false },
  { label: 'Year level', value: studentStore.profile.yearLevel, mono: false },
  { label: 'Email', value: studentStore.profile.email, mono: false },
  { label: 'Enrollment status', value: studentStore.profile.enrollmentStatus, badge: true },
  { label: 'Registration status', value: studentStore.profile.registrationStatus, badge: true },
  { label: 'Last updated', value: studentStore.profile.lastUpdated, mono: true },
])
</script>

<template>
  <div>
    <div class="page-header">
      <div>
        <h1 class="page-title">My profile</h1>
        <p class="page-subtitle">Read-only data from the Enrollment System.</p>
      </div>
      <AppButton variant="primary" @click="router.push('/student/registration')">
        View Registration Flow
      </AppButton>
    </div>

    <div class="grid-12">
      <div class="col-span-4 card profile-summary">
        <div class="profile-avatar">
          {{ getInitials(studentStore.profile.fullName) }}
        </div>
        <div class="profile-name">{{ studentStore.profile.fullName }}</div>
        <div class="profile-updated">Updated {{ studentStore.profile.lastUpdated }}</div>
        <AppBadge :tone="statusTone(studentStore.profile.registrationStatus)">
          Registration: {{ studentStore.profile.registrationStatus }}
        </AppBadge>
      </div>

      <div class="col-span-8 card profile-record">
        <div class="profile-record__head">Academic &amp; Access Record</div>
        <div class="profile-record__list">
          <div v-for="row in profileRows" :key="row.label" class="profile-record__row">
            <span class="profile-record__key">{{ row.label }}</span>
            <AppBadge v-if="row.badge" :tone="statusTone(row.value)">
              {{ row.value }}
            </AppBadge>
            <span v-else class="profile-record__val" :class="{ 'font-mono-tabular': row.mono }">
              {{ row.value }}
            </span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.profile-summary {
  padding: 1.5rem;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
}

.profile-avatar {
  width: 7rem;
  height: 7rem;
  border-radius: 9999px;
  border: 2px solid var(--brand-500);
  background: var(--brand-900);
  color: var(--brand-300);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 1.75rem;
  font-weight: 800;
  margin-bottom: 1rem;
}

.profile-name {
  font-size: 1.125rem;
  font-weight: 800;
}

.profile-updated {
  font-size: 0.75rem;
  color: var(--text-muted);
  margin: 0.25rem 0 1rem;
}

.profile-record {
  overflow: hidden;
}

.profile-record__head {
  padding: 0.875rem 1.25rem;
  background: var(--surface-2);
  border-bottom: 1px solid var(--border);
  font-size: 0.75rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--text-muted);
}

.profile-record__row {
  padding: 0.875rem 1.25rem;
  border-bottom: 1px solid var(--border);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  font-size: 0.875rem;
}

.profile-record__row:last-child {
  border-bottom: 0;
}

.profile-record__key {
  font-weight: 600;
  color: var(--text-muted);
}

.profile-record__val {
  font-weight: 700;
}
</style>
