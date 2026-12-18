<script setup>
import { computed, ref } from 'vue'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import DataTable from '@/components/ui/DataTable.vue'
import { usePagination } from '@/composables/usePagination'
import { useToast } from '@/composables/useToast'
import { useStudentStore } from '@/stores/studentStore'
import { statusTone } from '@/utils/formatters'

const studentStore = useStudentStore()
const { showToast } = useToast()

const fromDate = ref('2026-12-01')
const toDate = ref('2026-12-17')
const direction = ref('All Directions')

const appliedFilters = ref({
  from: '2026-12-01',
  to: '2026-12-17',
  direction: 'All Directions',
})

const filteredHistory = computed(() =>
  studentStore.history.filter((row) => {
    if (appliedFilters.value.from && row.isoDate < appliedFilters.value.from) return false
    if (appliedFilters.value.to && row.isoDate > appliedFilters.value.to) return false
    if (
      appliedFilters.value.direction !== 'All Directions' &&
      row.direction !== appliedFilters.value.direction
    ) {
      return false
    }
    return true
  }),
)

const {
  currentPage,
  totalItems,
  totalPages,
  paginatedItems,
  rangeStart,
  rangeEnd,
  goToPage,
  prevPage,
  nextPage,
} = usePagination(filteredHistory, 6)

const columns = [
  { key: 'date', label: 'Date', cellClass: 'font-mono-tabular' },
  { key: 'time', label: 'Time', cellClass: 'font-mono-tabular' },
  { key: 'direction', label: 'Direction' },
  { key: 'point', label: 'Entry point' },
  { key: 'status', label: 'Status', align: 'right' },
]

function applyFilters() {
  appliedFilters.value = {
    from: fromDate.value,
    to: toDate.value,
    direction: direction.value,
  }
  goToPage(1)
  showToast('History filters applied.')
}
</script>

<template>
  <div class="stack-md">
    <div class="page-header">
      <div>
        <h1 class="page-title">My entry and exit history</h1>
        <p class="page-subtitle">Verified campus gate passages linked to your facial template.</p>
      </div>
    </div>

    <div class="card filter-bar">
      <div>
        <label class="field-label">From date</label>
        <input v-model="fromDate" type="date" class="app-input font-mono-tabular" />
      </div>
      <div>
        <label class="field-label">To date</label>
        <input v-model="toDate" type="date" class="app-input font-mono-tabular" />
      </div>
      <div>
        <label class="field-label">Direction</label>
        <select v-model="direction" class="app-select">
          <option>All Directions</option>
          <option>Entry</option>
          <option>Exit</option>
        </select>
      </div>
      <div class="filter-bar__action">
        <AppButton variant="primary" block @click="applyFilters">Apply</AppButton>
      </div>
    </div>

    <DataTable :columns="columns" :rows="paginatedItems" empty-text="No gate history matches these filters.">
      <template #cell-direction="{ value }">
        <AppBadge :tone="statusTone(value)">{{ value }}</AppBadge>
      </template>
      <template #cell-status="{ value }">
        <AppBadge :tone="statusTone(value)">{{ value }}</AppBadge>
      </template>

      <template #footer>
        <span>Showing {{ rangeStart }}–{{ rangeEnd }} of {{ totalItems }}</span>
        <div class="pagination-controls">
          <AppButton variant="secondary" size="sm" :disabled="currentPage <= 1" @click="prevPage">
            Prev
          </AppButton>
          <button
            v-for="page in totalPages"
            :key="page"
            type="button"
            class="page-num-btn"
            :class="{ 'page-num-btn--active': currentPage === page }"
            @click="goToPage(page)"
          >
            {{ page }}
          </button>
          <AppButton
            variant="secondary"
            size="sm"
            :disabled="currentPage >= totalPages"
            @click="nextPage"
          >
            Next
          </AppButton>
        </div>
      </template>
    </DataTable>
  </div>
</template>

<style scoped>
.filter-bar {
  padding: 1rem;
  display: grid;
  grid-template-columns: 1fr;
  gap: 0.75rem;
  align-items: end;
}

@media (min-width: 640px) {
  .filter-bar {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}

.pagination-controls {
  display: flex;
  align-items: center;
  gap: 0.375rem;
}

.page-num-btn {
  height: 2rem;
  min-width: 2rem;
  padding: 0 0.5rem;
  border-radius: 6px;
  border: 1px solid var(--border);
  background: var(--surface-2);
  color: var(--text);
  font-size: 0.75rem;
  font-weight: 700;
  cursor: pointer;
}

.page-num-btn--active {
  background: var(--brand-500);
  border-color: var(--brand-500);
  color: var(--on-brand);
}
</style>
