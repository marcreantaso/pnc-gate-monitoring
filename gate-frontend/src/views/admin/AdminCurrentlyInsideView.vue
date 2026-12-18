<script setup>
import { computed, ref } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppModal from '@/components/ui/AppModal.vue'
import DataTable from '@/components/ui/DataTable.vue'
import KpiCard from '@/components/ui/KpiCard.vue'
import { useToast } from '@/composables/useToast'
import { useAdminStore } from '@/stores/adminStore'

const adminStore = useAdminStore()
const { showToast } = useToast()

const query = ref('')
const appliedQuery = ref('')
const activeSession = ref(null)

const filteredInside = computed(() => {
  const q = appliedQuery.value.trim().toLowerCase()
  if (!q) return adminStore.insideStudents
  return adminStore.insideStudents.filter(
    (s) => s.name.toLowerCase().includes(q) || s.id.toLowerCase().includes(q),
  )
})

const columns = [
  { key: 'name', label: 'Student' },
  { key: 'id', label: 'ID', cellClass: 'font-mono-tabular' },
  { key: 'enteredAt', label: 'Entered at', cellClass: 'font-mono-tabular' },
  { key: 'duration', label: 'Time inside', cellClass: 'font-mono-tabular' },
  { key: 'camera', label: 'Camera' },
  { key: 'action', label: 'Action', align: 'right' },
]

function applySearch() {
  appliedQuery.value = query.value
  showToast('Filtered active occupancy.')
}

function handleRefresh() {
  query.value = ''
  appliedQuery.value = ''
  showToast('Occupancy refreshed.')
}
</script>

<template>
  <div class="stack-md">
    <div class="grid-12">
      <div class="col-span-4">
        <KpiCard
          title="Students inside now"
          :value="adminStore.metrics.currentlyInsideBase"
          subtitle="Updated just now"
          tone="info"
        />
      </div>

      <div class="col-span-8 card search-card">
        <div class="row-between">
          <span class="search-card__eyebrow">Find student on campus</span>
          <AppButton variant="secondary" size="sm" @click="handleRefresh">Refresh</AppButton>
        </div>
        <div class="search-card__row">
          <input
            v-model="query"
            type="text"
            class="app-input"
            placeholder="Search by name or Student ID..."
            @keyup.enter="applySearch"
          />
          <AppButton variant="primary" @click="applySearch">Search</AppButton>
        </div>
      </div>
    </div>

    <DataTable :columns="columns" :rows="filteredInside">
      <template #cell-name="{ value }">
        <span class="font-bold">{{ value }}</span>
      </template>
      <template #cell-duration="{ value }">
        <span class="duration-text">{{ value }}</span>
      </template>
      <template #cell-action="{ row }">
        <AppButton variant="secondary" size="sm" @click="activeSession = row">Details</AppButton>
      </template>
    </DataTable>

    <AppModal
      :open="Boolean(activeSession)"
      title="Campus Entry Session"
      @close="activeSession = null"
    >
      <div v-if="activeSession" class="stack-sm">
        <div class="detail-row">
          <span class="detail-key">Student</span>
          <span class="font-bold">{{ activeSession.name }}</span>
        </div>
        <div class="detail-row">
          <span class="detail-key">Student ID</span>
          <span class="font-mono-tabular">{{ activeSession.id }}</span>
        </div>
        <div class="detail-row">
          <span class="detail-key">Entered at</span>
          <span class="font-mono-tabular">{{ activeSession.enteredAt }}</span>
        </div>
        <div class="detail-row">
          <span class="detail-key">Time inside</span>
          <span class="font-mono-tabular font-bold">{{ activeSession.duration }}</span>
        </div>
        <div class="detail-row">
          <span class="detail-key">Detection point</span>
          <span>{{ activeSession.camera }}</span>
        </div>
      </div>
      <template #footer>
        <AppButton variant="primary" @click="activeSession = null">Close</AppButton>
      </template>
    </AppModal>
  </div>
</template>

<style scoped>
.search-card {
  padding: 1.25rem;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 0.875rem;
}

.search-card__eyebrow {
  font-size: 0.75rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--text-muted);
}

.search-card__row {
  display: flex;
  gap: 0.625rem;
}

.duration-text {
  font-weight: 800;
  color: var(--brand-300);
}

.detail-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.55rem 0;
  border-bottom: 1px solid var(--border);
}

.detail-row:last-child {
  border-bottom: 0;
}

.detail-key {
  color: var(--text-muted);
  font-weight: 600;
}
</style>
