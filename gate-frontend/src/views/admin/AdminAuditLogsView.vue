<script setup>
import AppButton from '@/components/ui/AppButton.vue'
import DataTable from '@/components/ui/DataTable.vue'
import { useToast } from '@/composables/useToast'
import { downloadCsv } from '@/services/exportService'
import { useAdminStore } from '@/stores/adminStore'

const adminStore = useAdminStore()
const { showToast } = useToast()

const columns = [
  { key: 'timestamp', label: 'Timestamp', cellClass: 'font-mono-tabular' },
  { key: 'user', label: 'User', cellClass: 'font-mono-tabular' },
  { key: 'action', label: 'Action' },
  { key: 'target', label: 'Target', cellClass: 'font-mono-tabular' },
  { key: 'ip', label: 'IP address', cellClass: 'font-mono-tabular' },
]

function exportAuditCsv() {
  downloadCsv(
    'pncga-audit-trail.csv',
    ['Timestamp', 'User', 'Action', 'Target', 'IP Address'],
    adminStore.auditLogs.map((a) => [a.timestamp, a.user, a.action, a.target, a.ip]),
  )
  showToast('Audit trail exported.')
}
</script>

<template>
  <div class="stack-md">
    <div class="toolbar-right">
      <AppButton variant="secondary" @click="exportAuditCsv">Export</AppButton>
    </div>

    <DataTable :columns="columns" :rows="adminStore.auditLogs">
      <template #cell-action="{ value }">
        <span class="font-semibold">{{ value }}</span>
      </template>
      <template #cell-ip="{ value }">
        <span class="ip-muted">{{ value }}</span>
      </template>
    </DataTable>
  </div>
</template>

<style scoped>
.toolbar-right {
  display: flex;
  justify-content: flex-end;
}

.ip-muted {
  color: var(--text-muted);
}
</style>
