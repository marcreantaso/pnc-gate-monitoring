<script setup>
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import DataTable from '@/components/ui/DataTable.vue'
import TabBar from '@/components/ui/TabBar.vue'
import { useAdminStore } from '@/stores/adminStore'
import { formatPercent, statusTone } from '@/utils/formatters'

const router = useRouter()
const adminStore = useAdminStore()

const activeTab = ref('submitted')

const countsByStatus = computed(() => {
  const counts = { submitted: 0, review: 0, recapture: 0, approved: 0, rejected: 0 }
  for (const r of adminStore.registrations) {
    if (counts[r.status] !== undefined) counts[r.status] += 1
  }
  return counts
})

const tabs = computed(() => [
  { id: 'submitted', label: `Submitted (${countsByStatus.value.submitted})` },
  { id: 'review', label: `Under review (${countsByStatus.value.review})` },
  { id: 'recapture', label: `Recapture (${countsByStatus.value.recapture})` },
  { id: 'approved', label: `Approved (${countsByStatus.value.approved})` },
  { id: 'rejected', label: `Rejected (${countsByStatus.value.rejected})` },
])

const filteredRegistrations = computed(() =>
  adminStore.registrations.filter((r) => r.status === activeTab.value),
)

const columns = [
  { key: 'studentName', label: 'Student' },
  { key: 'submittedAt', label: 'Submitted', cellClass: 'font-mono-tabular' },
  { key: 'qualityScore', label: 'Quality score', cellClass: 'font-mono-tabular' },
  { key: 'status', label: 'Status' },
  { key: 'action', label: 'Action', align: 'right' },
]

const statusDisplayMap = {
  submitted: 'Submitted',
  review: 'Under Review',
  recapture: 'Recapture',
  approved: 'Approved',
  rejected: 'Rejected',
}

function openReview(reg) {
  adminStore.selectRegistration(reg.id)
  router.push(`/admin/registrations/${reg.id}`)
}
</script>

<template>
  <div class="stack-md">
    <TabBar v-model="activeTab" :tabs="tabs" />

    <DataTable :columns="columns" :rows="filteredRegistrations">
      <template #cell-studentName="{ value }">
        <span class="font-bold">{{ value }}</span>
      </template>
      <template #cell-qualityScore="{ value }">
        <span class="quality-score">{{ formatPercent(value) }}</span>
      </template>
      <template #cell-status="{ value }">
        <AppBadge :tone="statusTone(statusDisplayMap[value])">
          {{ statusDisplayMap[value] || value }}
        </AppBadge>
      </template>
      <template #cell-action="{ row }">
        <AppButton variant="primary" size="sm" @click="openReview(row)">Review</AppButton>
      </template>
    </DataTable>
  </div>
</template>

<style scoped>
.quality-score {
  font-weight: 800;
  color: var(--brand-300);
}
</style>
