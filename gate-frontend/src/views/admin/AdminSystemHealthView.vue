<script setup>
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import DataTable from '@/components/ui/DataTable.vue'
import { useToast } from '@/composables/useToast'
import { useAdminStore } from '@/stores/adminStore'
import { statusTone } from '@/utils/formatters'

const adminStore = useAdminStore()
const { showToast } = useToast()

const incidentColumns = [
  { key: 'time', label: 'Time', cellClass: 'font-mono-tabular' },
  { key: 'component', label: 'Component' },
  { key: 'event', label: 'Event' },
  { key: 'status', label: 'Status', align: 'right' },
]

function handleHealthCheck() {
  adminStore.runHealthCheck()
  showToast('Health check completed across all 6 infrastructure nodes.')
}

function handleResolveIncident(inc) {
  adminStore.resolveIncident(inc.id)
  showToast(`Incident on ${inc.component} marked resolved.`)
}
</script>

<template>
  <div class="stack-md">
    <div class="toolbar-right">
      <AppButton variant="secondary" @click="handleHealthCheck">Run Health Check</AppButton>
    </div>

    <div class="grid-3">
      <div v-for="node in adminStore.healthNodes" :key="node.id" class="card node-card">
        <div class="row-between">
          <span class="node-name">{{ node.name }}</span>
          <AppBadge :tone="statusTone(node.status)">{{ node.status }}</AppBadge>
        </div>
        <div class="node-meta">
          Last checked {{ node.checkedAgo }} · Latency
          <strong class="font-mono-tabular node-latency">{{ node.latency }}</strong>
        </div>
      </div>
    </div>

    <div class="card panel-pad stack-sm">
      <h2 class="panel-title">Time sync (NTP)</h2>
      <div class="ntp-row">
        <span>Server clock offset</span>
        <span class="font-mono-tabular font-bold">0 ms</span>
      </div>
      <div class="ntp-row">
        <span>Camera clock drift</span>
        <AppBadge tone="success">Within limit</AppBadge>
      </div>
    </div>

    <DataTable :columns="incidentColumns" :rows="adminStore.incidents">
      <template #cell-component="{ value }">
        <span class="font-bold">{{ value }}</span>
      </template>
      <template #cell-status="{ row }">
        <div class="incident-status">
          <AppBadge :tone="statusTone(row.status)">{{ row.status }}</AppBadge>
          <AppButton
            v-if="row.status !== 'Resolved'"
            variant="secondary"
            size="sm"
            @click="handleResolveIncident(row)"
          >
            Resolve
          </AppButton>
        </div>
      </template>
    </DataTable>
  </div>
</template>

<style scoped>
.toolbar-right {
  display: flex;
  justify-content: flex-end;
}

.node-card {
  padding: 1.25rem;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.node-name {
  font-size: 1rem;
  font-weight: 800;
}

.node-meta {
  font-size: 0.75rem;
  color: var(--text-muted);
}

.node-latency {
  color: var(--text);
}

.panel-pad {
  padding: 1.25rem;
}

.panel-title {
  margin: 0;
  font-size: 1rem;
  font-weight: 800;
}

.ntp-row {
  padding: 0.55rem 0;
  border-bottom: 1px solid var(--border);
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 0.875rem;
}

.ntp-row:last-child {
  border-bottom: 0;
}

.incident-status {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
}
</style>
