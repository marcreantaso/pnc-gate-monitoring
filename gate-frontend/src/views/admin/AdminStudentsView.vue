<script setup>
import { computed, ref, watch } from 'vue'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppModal from '@/components/ui/AppModal.vue'
import DataTable from '@/components/ui/DataTable.vue'
import { useToast } from '@/composables/useToast'
import { useAdminStore } from '@/stores/adminStore'
import { statusTone } from '@/utils/formatters'

const adminStore = useAdminStore()
const { showToast } = useToast()

const searchQuery = ref(adminStore.globalSearchQuery || '')
const programFilter = ref('All Programs')
const statusFilter = ref('All')
const activeStudent = ref(null)

watch(
  () => adminStore.globalSearchQuery,
  (val) => {
    searchQuery.value = val
  },
)

const filteredStudents = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  return adminStore.students.filter((stu) => {
    if (q && !stu.name.toLowerCase().includes(q) && !stu.id.toLowerCase().includes(q)) {
      return false
    }
    if (programFilter.value !== 'All Programs' && stu.program !== programFilter.value) {
      return false
    }
    if (statusFilter.value !== 'All' && stu.registrationStatus !== statusFilter.value) {
      return false
    }
    return true
  })
})

const columns = [
  { key: 'id', label: 'ID', cellClass: 'font-mono-tabular' },
  { key: 'name', label: 'Name' },
  { key: 'program', label: 'Program' },
  { key: 'registrationStatus', label: 'Registration' },
  { key: 'lastSync', label: 'Last sync', cellClass: 'font-mono-tabular' },
  { key: 'action', label: 'Action', align: 'right' },
]

function handleSync() {
  adminStore.syncEnrollment()
  showToast(`Synced ${adminStore.metrics.totalEnrolled.toLocaleString()} student records from Enrollment System.`)
}

function applySearchToast() {
  showToast(`Showing ${filteredStudents.value.length} matching student record(s).`)
}
</script>

<template>
  <div class="stack-md">
    <div class="toolbar-right">
      <AppButton variant="secondary" @click="handleSync">Sync from Enrollment</AppButton>
    </div>

    <div class="card filter-grid">
      <div>
        <label class="field-label">Search</label>
        <input v-model="searchQuery" type="text" class="app-input" placeholder="Name or Student ID" />
      </div>
      <div>
        <label class="field-label">Program</label>
        <select v-model="programFilter" class="app-select">
          <option>All Programs</option>
          <option>BS Computer Science</option>
          <option>BS Information Technology</option>
        </select>
      </div>
      <div>
        <label class="field-label">Registration status</label>
        <select v-model="statusFilter" class="app-select">
          <option>All</option>
          <option>Approved</option>
          <option>Under Review</option>
          <option>Recapture</option>
          <option>Rejected</option>
          <option>Not Started</option>
        </select>
      </div>
      <div>
        <AppButton variant="primary" block @click="applySearchToast">Search</AppButton>
      </div>
    </div>

    <DataTable :columns="columns" :rows="filteredStudents">
      <template #cell-name="{ value }">
        <span class="font-bold">{{ value }}</span>
      </template>
      <template #cell-registrationStatus="{ value }">
        <AppBadge :tone="statusTone(value)">{{ value }}</AppBadge>
      </template>
      <template #cell-action="{ row }">
        <AppButton variant="secondary" size="sm" @click="activeStudent = row">View</AppButton>
      </template>
    </DataTable>

    <AppModal
      :open="Boolean(activeStudent)"
      title="Student Record Details"
      @close="activeStudent = null"
    >
      <div v-if="activeStudent" class="stack-sm">
        <div class="detail-row">
          <span class="detail-key">Student ID</span>
          <span class="font-mono-tabular font-bold">{{ activeStudent.id }}</span>
        </div>
        <div class="detail-row">
          <span class="detail-key">Full name</span>
          <span class="font-bold">{{ activeStudent.name }}</span>
        </div>
        <div class="detail-row">
          <span class="detail-key">Program &amp; Year</span>
          <span>{{ activeStudent.program }} · {{ activeStudent.yearLevel }}</span>
        </div>
        <div class="detail-row">
          <span class="detail-key">Email</span>
          <span>{{ activeStudent.email }}</span>
        </div>
        <div class="detail-row">
          <span class="detail-key">Registration status</span>
          <AppBadge :tone="statusTone(activeStudent.registrationStatus)">
            {{ activeStudent.registrationStatus }}
          </AppBadge>
        </div>
        <div class="detail-row">
          <span class="detail-key">Last enrollment sync</span>
          <span class="font-mono-tabular">{{ activeStudent.lastSync }}</span>
        </div>
      </div>
      <template #footer>
        <AppButton variant="primary" @click="activeStudent = null">Close</AppButton>
      </template>
    </AppModal>
  </div>
</template>

<style scoped>
.toolbar-right {
  display: flex;
  justify-content: flex-end;
}

.filter-grid {
  padding: 1rem;
  display: grid;
  grid-template-columns: 1fr;
  gap: 0.75rem;
  align-items: end;
}

@media (min-width: 768px) {
  .filter-grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}

.detail-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.6rem 0;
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
