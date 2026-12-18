<script setup>
import { computed, ref } from 'vue'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppModal from '@/components/ui/AppModal.vue'
import DataTable from '@/components/ui/DataTable.vue'
import TabBar from '@/components/ui/TabBar.vue'
import { useToast } from '@/composables/useToast'
import { downloadCsv } from '@/services/exportService'
import { useAdminStore } from '@/stores/adminStore'
import { formatScore, statusTone } from '@/utils/formatters'

const adminStore = useAdminStore()
const { showToast } = useToast()

const activeTab = ref('all')
const activeLog = ref(null)

const tabs = [
  { id: 'all', label: 'All' },
  { id: 'review', label: 'Needs review' },
  { id: 'unknown', label: 'Unknown/Uncertain' },
]

const filteredLogs = computed(() => {
  if (activeTab.value === 'review') {
    return adminStore.logs.filter((l) => !l.reviewed)
  }
  if (activeTab.value === 'unknown') {
    return adminStore.logs.filter((l) => l.result === 'Unknown' || l.result === 'Uncertain')
  }
  return adminStore.logs
})

const columns = [
  { key: 'time', label: 'Time', cellClass: 'font-mono-tabular' },
  { key: 'student', label: 'Student' },
  { key: 'direction', label: 'Direction' },
  { key: 'cameras', label: 'Cameras', cellClass: 'font-mono-tabular' },
  { key: 'confidence', label: 'Confidence', cellClass: 'font-mono-tabular font-bold' },
  { key: 'result', label: 'Result' },
  { key: 'action', label: 'Action', align: 'right' },
]

function handleExportCsv() {
  downloadCsv(
    'pncga-entry-exit-logs.csv',
    ['Time', 'Student', 'Student ID', 'Direction', 'Cameras', 'Confidence', 'Result', 'Reviewed'],
    filteredLogs.value.map((l) => [
      l.time,
      l.student,
      l.studentId,
      l.direction,
      l.cameras,
      formatScore(l.confidence),
      l.result,
      l.reviewed ? 'Yes' : 'No',
    ]),
  )
  showToast('Entry/exit logs exported.')
}

function resolveLog(log) {
  adminStore.markLogReviewed(log.id)
  showToast(`Detection log for ${log.student} marked reviewed.`)
  activeLog.value = null
}
</script>

<template>
  <div class="stack-md">
    <div class="row-between">
      <TabBar v-model="activeTab" :tabs="tabs" />
      <AppButton variant="secondary" @click="handleExportCsv">Export CSV</AppButton>
    </div>

    <DataTable :columns="columns" :rows="filteredLogs">
      <template #cell-student="{ value }">
        <span class="font-bold">{{ value }}</span>
      </template>
      <template #cell-confidence="{ value }">
        <span>{{ formatScore(value) }}</span>
      </template>
      <template #cell-result="{ value }">
        <AppBadge :tone="statusTone(value)">{{ value }}</AppBadge>
      </template>
      <template #cell-action="{ row }">
        <AppButton variant="secondary" size="sm" @click="activeLog = row">Open</AppButton>
      </template>
    </DataTable>

    <AppModal
      :open="Boolean(activeLog)"
      title="Detection Frame Detail"
      @close="activeLog = null"
    >
      <div v-if="activeLog" class="stack-md">
        <div class="frame-placeholder">
          Captured Gate Frame · Cameras {{ activeLog.cameras }}
        </div>
        <div class="stack-sm">
          <div class="detail-row">
            <span class="detail-key">Detected Subject</span>
            <span class="font-bold">{{ activeLog.student }}</span>
          </div>
          <div class="detail-row">
            <span class="detail-key">Direction &amp; Time</span>
            <span class="font-mono-tabular">{{ activeLog.direction }} · {{ activeLog.time }}</span>
          </div>
          <div class="detail-row">
            <span class="detail-key">Confidence / Match Threshold</span>
            <span class="font-mono-tabular font-bold">
              {{ formatScore(activeLog.confidence) }} /
              {{ formatScore(adminStore.settings.thresholds.match) }}
            </span>
          </div>
          <div class="detail-row">
            <span class="detail-key">Classification</span>
            <AppBadge :tone="statusTone(activeLog.result)">{{ activeLog.result }}</AppBadge>
          </div>
        </div>
      </div>
      <template #footer>
        <AppButton variant="secondary" @click="activeLog = null">Close</AppButton>
        <AppButton
          v-if="activeLog && !activeLog.reviewed"
          variant="primary"
          @click="resolveLog(activeLog)"
        >
          Mark Reviewed
        </AppButton>
      </template>
    </AppModal>
  </div>
</template>

<style scoped>
.frame-placeholder {
  height: 11rem;
  border-radius: var(--radius-input);
  border: 1px solid var(--border);
  background: var(--surface-2);
  color: var(--text-muted);
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 700;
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
