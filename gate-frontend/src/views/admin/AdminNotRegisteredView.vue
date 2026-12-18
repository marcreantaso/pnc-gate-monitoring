<script setup>
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import DataTable from '@/components/ui/DataTable.vue'
import KpiCard from '@/components/ui/KpiCard.vue'
import { useToast } from '@/composables/useToast'
import { downloadCsv } from '@/services/exportService'
import { useAdminStore } from '@/stores/adminStore'
import { statusTone } from '@/utils/formatters'

const adminStore = useAdminStore()
const { showToast } = useToast()

const columns = [
  { key: 'name', label: 'Student' },
  { key: 'id', label: 'ID', cellClass: 'font-mono-tabular' },
  { key: 'program', label: 'Program' },
  { key: 'registrationStatus', label: 'Registration' },
  { key: 'lastReminder', label: 'Last reminder', cellClass: 'font-mono-tabular' },
  { key: 'action', label: 'Action', align: 'right' },
]

function handleExport() {
  downloadCsv(
    'pncga-not-registered-students.csv',
    ['ID', 'Name', 'Program', 'Year Level', 'Registration Status', 'Last Reminder'],
    adminStore.unregisteredStudents.map((s) => [
      s.id,
      s.name,
      s.program,
      s.yearLevel,
      s.registrationStatus,
      s.lastReminder,
    ]),
  )
  showToast('Unregistered list exported.')
}

function handleRemindAll() {
  adminStore.sendReminderToAllUnregistered()
  showToast(`Batch reminder sent to ${adminStore.notRegisteredCount} unregistered students.`)
}

function handleRemindOne(stu) {
  adminStore.sendReminderToStudent(stu.id)
  showToast(`Reminder email sent to ${stu.name}.`)
}
</script>

<template>
  <div class="stack-md">
    <div class="toolbar-actions">
      <AppButton variant="secondary" @click="handleExport">Export list</AppButton>
      <AppButton variant="primary" @click="handleRemindAll">Send reminder to all</AppButton>
    </div>

    <div class="grid-kpi">
      <KpiCard
        title="Total enrolled students"
        :value="adminStore.metrics.totalEnrolled.toLocaleString()"
        subtitle="Synced from Enrollment"
        tone="info"
      />
      <KpiCard
        title="Registered (approved)"
        :value="adminStore.metrics.registeredApproved.toLocaleString()"
        subtitle="Active gate templates"
        tone="success"
      />
      <KpiCard
        title="Not registered"
        :value="adminStore.notRegisteredCount.toLocaleString()"
        subtitle="Cannot be recognized"
        tone="warning"
      />
      <KpiCard
        title="Completion rate"
        :value="`${adminStore.completionRate}%`"
        subtitle="Target: 95%"
        tone="success"
      />
    </div>

    <div class="alert-banner alert-banner--warning">
      <span>
        These students cannot be recognized at entry or exit until facial registration is approved.
      </span>
    </div>

    <DataTable :columns="columns" :rows="adminStore.unregisteredStudents">
      <template #cell-name="{ value }">
        <span class="font-bold">{{ value }}</span>
      </template>
      <template #cell-program="{ row }">
        <span>{{ row.program }} · {{ row.yearLevel }}</span>
      </template>
      <template #cell-registrationStatus="{ value }">
        <AppBadge :tone="statusTone(value)">{{ value }}</AppBadge>
      </template>
      <template #cell-action="{ row }">
        <AppButton variant="secondary" size="sm" @click="handleRemindOne(row)">
          Send reminder
        </AppButton>
      </template>
    </DataTable>
  </div>
</template>

<style scoped>
.toolbar-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 0.625rem;
}
</style>
