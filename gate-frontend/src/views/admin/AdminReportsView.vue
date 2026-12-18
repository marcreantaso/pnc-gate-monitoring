<script setup>
import { computed, ref } from 'vue'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import DataTable from '@/components/ui/DataTable.vue'
import { useToast } from '@/composables/useToast'
import { downloadCsv, triggerPrintReport } from '@/services/exportService'
import { useAdminStore } from '@/stores/adminStore'
import { formatScore, statusTone } from '@/utils/formatters'

const adminStore = useAdminStore()
const { showToast } = useToast()

const reportType = ref('Daily Entry/Exit')
const fromDate = ref('2026-12-10')
const toDate = ref('2026-12-17')
const studentFilter = ref('')

const applied = ref({
  reportType: 'Daily Entry/Exit',
  fromDate: '2026-12-10',
  toDate: '2026-12-17',
  studentFilter: '',
})

const dailyColumns = [
  { key: 'date', label: 'Date', cellClass: 'font-mono-tabular' },
  { key: 'entries', label: 'Entries', align: 'right', cellClass: 'font-mono-tabular' },
  { key: 'exits', label: 'Exits', align: 'right', cellClass: 'font-mono-tabular' },
  { key: 'unknown', label: 'Unknown', align: 'right', cellClass: 'font-mono-tabular' },
  { key: 'insideAtClose', label: 'Inside at close', align: 'right', cellClass: 'font-mono-tabular' },
]

const unrecognizedColumns = [
  { key: 'time', label: 'Time', cellClass: 'font-mono-tabular' },
  { key: 'student', label: 'Subject' },
  { key: 'direction', label: 'Direction' },
  { key: 'cameras', label: 'Cameras', cellClass: 'font-mono-tabular' },
  { key: 'confidence', label: 'Confidence', align: 'right', cellClass: 'font-mono-tabular' },
  { key: 'result', label: 'Classification', align: 'right' },
]

const isUnrecognizedMode = computed(() => applied.value.reportType === 'Unrecognized Events')

const filteredDailyRows = computed(() =>
  adminStore.dailyReports.filter((r) => {
    if (applied.value.fromDate && r.isoDate < applied.value.fromDate) return false
    if (applied.value.toDate && r.isoDate > applied.value.toDate) return false
    return true
  }),
)

const filteredUnrecognizedRows = computed(() =>
  adminStore.logs.filter((l) => l.result === 'Unknown' || l.result === 'Uncertain'),
)

function handleGenerate() {
  applied.value = {
    reportType: reportType.value,
    fromDate: fromDate.value,
    toDate: toDate.value,
    studentFilter: studentFilter.value.trim(),
  }
  showToast('Report preview generated.')
}

function exportCsv() {
  if (isUnrecognizedMode.value) {
    downloadCsv(
      'pncga-unrecognized-events-report.csv',
      ['Time', 'Subject', 'Direction', 'Cameras', 'Confidence', 'Classification'],
      filteredUnrecognizedRows.value.map((r) => [
        r.time,
        r.student,
        r.direction,
        r.cameras,
        formatScore(r.confidence),
        r.result,
      ]),
    )
  } else {
    downloadCsv(
      'pncga-daily-entry-exit-report.csv',
      ['Date', 'Entries', 'Exits', 'Unknown', 'Inside at Close'],
      filteredDailyRows.value.map((r) => [r.date, r.entries, r.exits, r.unknown, r.insideAtClose]),
    )
  }
  showToast('Downloading CSV report...')
}

function exportPdf() {
  showToast('Opening printable PDF report view...')
  triggerPrintReport()
}
</script>

<template>
  <div class="stack-md">
    <div class="card report-filters no-print">
      <div>
        <label class="field-label">Report type</label>
        <select v-model="reportType" class="app-select">
          <option>Daily Entry/Exit</option>
          <option>Unrecognized Events</option>
        </select>
      </div>
      <div>
        <label class="field-label">From</label>
        <input v-model="fromDate" type="date" class="app-input font-mono-tabular" />
      </div>
      <div>
        <label class="field-label">To</label>
        <input v-model="toDate" type="date" class="app-input font-mono-tabular" />
      </div>
      <div>
        <label class="field-label">Student (optional)</label>
        <input v-model="studentFilter" type="text" class="app-input" placeholder="All students" />
      </div>
      <div>
        <AppButton variant="primary" block @click="handleGenerate">Generate</AppButton>
      </div>
    </div>

    <div class="card preview-bar">
      <div>
        <span class="preview-title">Preview Summary · {{ applied.reportType }}</span>
        <span v-if="applied.studentFilter" class="preview-sub">
          Filter: {{ applied.studentFilter }}
        </span>
      </div>
      <div class="row-wrap no-print">
        <AppButton variant="secondary" size="sm" @click="exportPdf">PDF</AppButton>
        <AppButton variant="secondary" size="sm" @click="exportCsv">CSV</AppButton>
      </div>
    </div>

    <DataTable
      v-if="!isUnrecognizedMode"
      :columns="dailyColumns"
      :rows="filteredDailyRows"
      row-key="isoDate"
    >
      <template #cell-unknown="{ value }">
        <span class="warn-num">{{ value }}</span>
      </template>
    </DataTable>

    <DataTable v-else :columns="unrecognizedColumns" :rows="filteredUnrecognizedRows">
      <template #cell-confidence="{ value }">
        <span>{{ formatScore(value) }}</span>
      </template>
      <template #cell-result="{ value }">
        <AppBadge :tone="statusTone(value)">{{ value }}</AppBadge>
      </template>
    </DataTable>
  </div>
</template>

<style scoped>
.report-filters {
  padding: 1rem;
  display: grid;
  grid-template-columns: 1fr;
  gap: 0.75rem;
  align-items: end;
}

@media (min-width: 768px) {
  .report-filters {
    grid-template-columns: repeat(5, minmax(0, 1fr));
  }
}

.preview-bar {
  padding: 1rem 1.25rem;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}

.preview-title {
  font-weight: 800;
  font-size: 1rem;
}

.preview-sub {
  margin-left: 0.65rem;
  font-size: 0.75rem;
  color: var(--text-muted);
}

.warn-num {
  color: var(--warning);
  font-weight: 700;
}
</style>
