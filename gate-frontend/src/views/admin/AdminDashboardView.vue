<script setup>
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import DataTable from '@/components/ui/DataTable.vue'
import KpiCard from '@/components/ui/KpiCard.vue'
import { useToast } from '@/composables/useToast'
import { downloadCsv } from '@/services/exportService'
import { useAdminStore } from '@/stores/adminStore'
import { formatScore, statusTone } from '@/utils/formatters'

const router = useRouter()
const adminStore = useAdminStore()
const { showToast } = useToast()

const maxTraffic = computed(() => {
  const vals = adminStore.weeklyTraffic.flatMap((d) => [d.entries, d.exits])
  return Math.max(100, ...vals)
})

const recentLogs = computed(() => adminStore.logs.slice(0, 5))
const previewPending = computed(() => adminStore.pendingRegistrations.slice(0, 4))

const logColumns = [
  { key: 'time', label: 'Time', cellClass: 'font-mono-tabular' },
  { key: 'student', label: 'Student' },
  { key: 'studentId', label: 'ID', cellClass: 'font-mono-tabular' },
  { key: 'cameras', label: 'Camera' },
  { key: 'confidence', label: 'Match', cellClass: 'font-mono-tabular' },
  { key: 'direction', label: 'Direction', align: 'right' },
]

function barHeightPct(val) {
  return `${Math.max(18, Math.round((val / maxTraffic.value) * 100))}%`
}

function exportTrafficCsv() {
  downloadCsv(
    'pncga-7day-traffic.csv',
    ['Day', 'Entries', 'Exits'],
    adminStore.weeklyTraffic.map((d) => [d.day, d.entries, d.exits]),
  )
  showToast('7-day summary exported to CSV.')
}

function openReview(reg) {
  adminStore.selectRegistration(reg.id)
  router.push(`/admin/registrations/${reg.id}`)
}
</script>

<template>
  <div class="stack-lg">
    <div class="grid-kpi">
      <KpiCard
        title="Pending registrations"
        :value="adminStore.pendingCount"
        subtitle="Updated just now"
        tone="warning"
      />
      <KpiCard
        title="Currently inside"
        :value="adminStore.metrics.currentlyInsideBase"
        subtitle="Live campus count"
        tone="info"
      />
      <KpiCard
        title="Entries today"
        :value="adminStore.metrics.entriesToday.toLocaleString()"
        subtitle="+6.4% vs yesterday"
        tone="success"
      />
      <KpiCard
        title="Cameras online"
        :value="`${adminStore.onlineCamerasCount} / ${adminStore.cameras.length}`"
        subtitle="All RTSP feeds active"
        tone="success"
      />
    </div>

    <div class="grid-12">
      <div class="col-span-8 card panel-pad">
        <div class="panel-header">
          <div>
            <h2 class="panel-title">Entries and exits (7 days)</h2>
            <div class="chart-legend">
              <span class="legend-item">
                <span class="legend-dot legend-dot--brand" /> Entries
              </span>
              <span class="legend-item">
                <span class="legend-dot legend-dot--info" /> Exits
              </span>
            </div>
          </div>
          <AppButton variant="secondary" size="sm" @click="exportTrafficCsv">Export</AppButton>
        </div>

        <div class="chart-bars">
          <div v-for="item in adminStore.weeklyTraffic" :key="item.day" class="chart-col">
            <div class="chart-pair">
              <div
                class="chart-bar chart-bar--entry"
                :style="{ height: barHeightPct(item.entries) }"
                :title="`Entries: ${item.entries}`"
              />
              <div
                class="chart-bar chart-bar--exit"
                :style="{ height: barHeightPct(item.exits) }"
                :title="`Exits: ${item.exits}`"
              />
            </div>
          </div>
        </div>
        <div class="chart-days">
          <span v-for="item in adminStore.weeklyTraffic" :key="item.day" class="chart-day">
            {{ item.day }}
          </span>
        </div>
      </div>

      <div class="col-span-4 card panel-pad">
        <div class="panel-header">
          <h2 class="panel-title">Pending registrations</h2>
          <button type="button" class="text-link-btn" @click="router.push('/admin/registrations')">
            View queue
          </button>
        </div>
        <div class="queue-preview">
          <div v-if="previewPending.length === 0" class="empty-note">
            All pending submissions have been reviewed.
          </div>
          <div v-for="reg in previewPending" :key="reg.id" class="queue-preview__row">
            <div class="queue-preview__user">
              <div class="mini-avatar">{{ reg.studentName[0] }}</div>
              <div>
                <div class="queue-preview__name">{{ reg.studentName }}</div>
                <div class="queue-preview__time">{{ reg.submittedAt }}</div>
              </div>
            </div>
            <AppButton variant="secondary" size="sm" @click="openReview(reg)">Review</AppButton>
          </div>
        </div>
      </div>
    </div>

    <div class="grid-12">
      <div class="col-span-8">
        <DataTable :columns="logColumns" :rows="recentLogs">
          <template #cell-student="{ value }">
            <span class="font-semibold">{{ value }}</span>
          </template>
          <template #cell-cameras="{ value }">
            <span>Camera {{ value }}</span>
          </template>
          <template #cell-confidence="{ value }">
            <span class="confidence-val">{{ formatScore(value) }}</span>
          </template>
          <template #cell-direction="{ value }">
            <AppBadge :tone="statusTone(value)">{{ value }}</AppBadge>
          </template>
          <template #footer>
            <span class="font-semibold">Recent entry/exit logs</span>
            <AppButton variant="secondary" size="sm" @click="router.push('/admin/logs')">
              View all
            </AppButton>
          </template>
        </DataTable>
      </div>

      <div class="col-span-4 card panel-pad stack-sm">
        <h2 class="panel-title">Camera status</h2>
        <div v-for="cam in adminStore.cameras" :key="cam.id" class="cam-status-row">
          <div>
            <div class="cam-status-row__name">Camera {{ cam.id }}</div>
            <div class="cam-status-row__url font-mono-tabular">{{ cam.rtspUrl }}</div>
          </div>
          <AppBadge :tone="statusTone(cam.status)">{{ cam.status }}</AppBadge>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.panel-pad {
  padding: 1.25rem;
}

.panel-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1rem;
  margin-bottom: 1.25rem;
}

.panel-title {
  margin: 0;
  font-size: 1rem;
  font-weight: 800;
}

.chart-legend {
  display: flex;
  align-items: center;
  gap: 1rem;
  margin-top: 0.3rem;
  font-size: 0.75rem;
  color: var(--text-muted);
}

.legend-item {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
}

.legend-dot {
  width: 0.625rem;
  height: 0.625rem;
  border-radius: 3px;
}

.legend-dot--brand {
  background: var(--brand-500);
}

.legend-dot--info {
  background: var(--info);
}

.chart-bars {
  height: 12rem;
  display: flex;
  align-items: flex-end;
  gap: 0.75rem;
  padding-bottom: 0.5rem;
  border-bottom: 1px solid var(--border);
}

.chart-col {
  flex: 1;
  height: 100%;
  display: flex;
  align-items: flex-end;
}

.chart-pair {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: flex-end;
  gap: 0.25rem;
}

.chart-bar {
  flex: 1;
  border-radius: 4px 4px 0 0;
  transition: height 200ms ease;
}

.chart-bar--entry {
  background: var(--brand-500);
}

.chart-bar--exit {
  background: var(--info);
}

.chart-days {
  display: flex;
  padding-top: 0.5rem;
  font-size: 0.75rem;
  font-weight: 700;
  color: var(--text-muted);
}

.chart-day {
  flex: 1;
  text-align: center;
}

.text-link-btn {
  background: transparent;
  border: 0;
  padding: 0;
  font-size: 0.75rem;
  font-weight: 700;
  color: var(--link);
  cursor: pointer;
}

.queue-preview {
  display: flex;
  flex-direction: column;
}

.queue-preview__row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 0.625rem 0;
  border-bottom: 1px solid var(--border);
}

.queue-preview__row:last-child {
  border-bottom: 0;
}

.queue-preview__user {
  display: flex;
  align-items: center;
  gap: 0.625rem;
}

.mini-avatar {
  width: 2rem;
  height: 2rem;
  border-radius: 9999px;
  background: var(--surface-2);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 0.75rem;
  font-weight: 800;
}

.queue-preview__name {
  font-size: 0.875rem;
  font-weight: 700;
}

.queue-preview__time {
  font-size: 0.6875rem;
  color: var(--text-muted);
}

.empty-note {
  font-size: 0.875rem;
  color: var(--text-muted);
  padding: 1rem 0;
}

.confidence-val {
  font-weight: 800;
  color: var(--brand-300);
}

.cam-status-row {
  padding: 0.75rem;
  border-radius: var(--radius-input);
  border: 1px solid var(--border);
  background: var(--surface-2);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}

.cam-status-row__name {
  font-size: 0.875rem;
  font-weight: 700;
}

.cam-status-row__url {
  font-size: 0.75rem;
  color: var(--text-muted);
}
</style>
