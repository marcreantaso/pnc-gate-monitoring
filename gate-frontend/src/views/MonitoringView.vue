<script setup lang="ts">
import { onMounted, ref, watch } from 'vue';
import { extractApiError, gateApi } from '../services/api';
import { useRealtime } from '../composables/useRealtime';
import { useMonitoringStore } from '../stores/monitoring';
import type { AccessLogRecord } from '../types';
import { formatDateTime } from '../utils/datetime';

const monitoring = useMonitoringStore();

const gateFilter = ref('');
const directionFilter = ref('');
const decisionFilter = ref('');
const search = ref('');
const credentialFilter = ref('');
const dateFrom = ref('');
const dateTo = ref('');
const selectedLog = ref<AccessLogRecord | null>(null);

const currentFilters = () => ({
  gateId: gateFilter.value,
  direction: directionFilter.value,
  decision: decisionFilter.value,
  search: search.value,
  credentialType: credentialFilter.value,
  dateFrom: dateFrom.value,
  dateTo: dateTo.value,
});

async function exportPdf() {
  try {
    const blob = await gateApi.exportAccessLogsPdf(currentFilters());
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'gate-access-logs.pdf';
    link.click();
    URL.revokeObjectURL(url);
  } catch (err) {
    monitoring.error = extractApiError(err, 'PDF export failed.');
  }
}

watch([gateFilter, directionFilter, decisionFilter, search, credentialFilter, dateFrom, dateTo], () => {
  void monitoring.refresh(currentFilters(), 1);
});

useRealtime({
  events: [{ channel: 'gates', event: '.access.decided' }],
  onPoll: () => monitoring.refresh(currentFilters()),
});

onMounted(async () => {
  await monitoring.refresh(currentFilters());
});
</script>

<template>
  <div class="space-y-6">
    <section class="grid grid-cols-2 lg:grid-cols-4 gap-4">
      <div class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5">
        <p class="text-xs text-[var(--text-muted)]">Inside Campus</p>
        <p class="mt-2 text-3xl font-semibold font-mono-tabular text-[var(--success)]">{{ monitoring.insideCount }}</p>
      </div>
      <div class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5">
        <p class="text-xs text-[var(--text-muted)]">Entries Today</p>
        <p class="mt-2 text-3xl font-semibold font-mono-tabular text-[var(--text)]">{{ monitoring.entriesToday }}</p>
      </div>
      <div class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5">
        <p class="text-xs text-[var(--text-muted)]">Exits Today</p>
        <p class="mt-2 text-3xl font-semibold font-mono-tabular text-[var(--text)]">{{ monitoring.exitsToday }}</p>
      </div>
      <div class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5 space-y-2">
        <p class="text-xs text-[var(--text-muted)]">Gate Status</p>
        <div v-for="g in monitoring.gates" :key="g.id" class="flex items-center justify-between text-xs">
          <span class="font-semibold text-[var(--text)]">{{ g.name }}</span>
          <span :class="g.online ? 'text-[var(--success)] font-bold' : 'text-[var(--danger)] font-bold'">
            {{ g.online ? 'ONLINE' : 'OFFLINE' }}
          </span>
        </div>
      </div>
    </section>

    <section class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-4 flex flex-wrap gap-3 items-center justify-between">
      <div class="flex flex-wrap gap-2 flex-1 min-w-[260px]">
        <input
          v-model="search"
          type="text"
          placeholder="Search ID or name"
          class="flex-1 min-w-[180px] rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)] focus:border-[var(--brand-500)] focus:outline-none"
        />
        <select v-model="gateFilter" class="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)] focus:border-[var(--brand-500)]">
          <option value="">All Gates</option>
          <option v-for="g in monitoring.gates" :key="g.id" :value="String(g.id)">{{ g.name }}</option>
        </select>
        <select v-model="directionFilter" class="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)] focus:border-[var(--brand-500)]">
          <option value="">All Directions</option>
          <option value="IN">IN</option>
          <option value="OUT">OUT</option>
        </select>
        <select v-model="decisionFilter" class="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)] focus:border-[var(--brand-500)]">
          <option value="">All Decisions</option>
          <option value="GRANTED">GRANTED</option>
          <option value="DENIED">DENIED</option>
        </select>
        <select v-model="credentialFilter" class="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)] focus:border-[var(--brand-500)]">
          <option value="">All Credentials</option>
          <option value="BARCODE">BARCODE</option>
          <option value="RFID">RFID</option>
          <option value="QR">QR</option>
        </select>
        <input v-model="dateFrom" type="date" aria-label="From date" class="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)] focus:border-[var(--brand-500)]" />
        <input v-model="dateTo" type="date" aria-label="To date" class="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)] focus:border-[var(--brand-500)]" />
      </div>
      <button
        type="button"
        class="rounded-lg bg-[var(--brand-500)] hover:bg-[var(--brand-600)] px-4 py-2 text-xs font-bold uppercase tracking-wider text-[var(--on-brand)] cursor-pointer whitespace-nowrap"
        @click="void monitoring.exportCsv(monitoring.logs)"
      >
        Export CSV
      </button>
      <button
        type="button"
        class="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-4 py-2 text-xs font-bold uppercase tracking-wider text-[var(--text)] cursor-pointer whitespace-nowrap"
        @click="exportPdf"
      >
        Export PDF
      </button>
    </section>

    <p v-if="monitoring.error" class="text-xs font-semibold text-[var(--danger)]">{{ monitoring.error }}</p>
    <p v-else-if="monitoring.loading" class="text-xs text-[var(--text-muted)]">Loading…</p>

    <section class="overflow-x-auto rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)]">
      <table class="w-full text-left text-sm border-collapse">
        <thead class="border-b border-[var(--border)] bg-[var(--surface-2)] text-xs uppercase text-[var(--text-muted)]">
          <tr>
            <th class="px-4 py-3">Time</th>
            <th class="px-4 py-3">Person</th>
            <th class="px-4 py-3">Gate</th>
            <th class="px-4 py-3">Direction</th>
            <th class="px-4 py-3">Credential</th>
            <th class="px-4 py-3 text-right">Face Score</th>
            <th class="px-4 py-3">Reason</th>
            <th class="px-4 py-3 text-right">Decision</th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="!monitoring.loading && !monitoring.logs.length">
            <td colspan="8" class="px-4 py-6 text-center text-sm text-[var(--text-muted)]">No access logs.</td>
          </tr>
          <tr v-for="row in monitoring.logs" :key="row.id" class="border-b border-[var(--border)] last:border-none cursor-pointer hover:bg-[var(--surface-2)]" @click="selectedLog = row">
            <td class="px-4 py-3 font-mono-tabular text-xs text-[var(--text-muted)] whitespace-nowrap">{{ formatDateTime(row.scannedAt) }}</td>
            <td class="px-4 py-3">
              <span class="font-semibold text-[var(--text)]">{{ row.personName }}</span>
              <span class="ml-1.5 font-mono-tabular text-xs text-[var(--text-muted)]">{{ row.displayId }}</span>
            </td>
            <td class="px-4 py-3 text-xs text-[var(--text)]">{{ row.gateName }}</td>
            <td class="px-4 py-3 font-mono-tabular text-xs text-[var(--text)]">{{ row.direction }}</td>
            <td class="px-4 py-3 font-mono-tabular text-xs text-[var(--text-muted)]">{{ row.credentialType }}</td>
            <td class="px-4 py-3 text-right font-mono-tabular text-xs text-[var(--text-muted)]">
              {{ row.faceScore !== null ? row.faceScore.toFixed(4) : 'n/a' }}
            </td>
            <td class="px-4 py-3 font-mono-tabular text-xs text-[var(--text-muted)]">{{ row.reason }}</td>
            <td class="px-4 py-3 text-right text-xs font-bold uppercase">
              <span :class="row.decision === 'GRANTED' ? 'text-[var(--success)]' : 'text-[var(--danger)]'">
                {{ row.decision }}
              </span>
            </td>
          </tr>
        </tbody>
      </table>
      <div class="flex items-center justify-between px-4 py-3 border-t border-[var(--border)] text-xs">
        <span class="font-mono-tabular text-[var(--text-muted)]">Page {{ monitoring.page }} of {{ monitoring.lastPage }} · {{ monitoring.total }} logs</span>
        <span class="flex gap-2">
          <button type="button" :disabled="monitoring.page <= 1 || monitoring.loading" class="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 font-semibold cursor-pointer disabled:opacity-50" @click="monitoring.refresh(currentFilters(), monitoring.page - 1)">Previous</button>
          <button type="button" :disabled="monitoring.page >= monitoring.lastPage || monitoring.loading" class="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 font-semibold cursor-pointer disabled:opacity-50" @click="monitoring.refresh(currentFilters(), monitoring.page + 1)">Next</button>
        </span>
      </div>
    </section>

    <div v-if="selectedLog" class="fixed inset-y-0 right-0 w-full max-w-sm bg-[var(--surface)] border-l border-[var(--border)] shadow-lg z-40 overflow-y-auto">
      <div class="p-5 space-y-4">
        <div class="flex items-center justify-between">
          <h2 class="text-sm font-bold text-[var(--text)]">Access Log #{{ selectedLog.id }}</h2>
          <button type="button" class="text-xs text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer" @click="selectedLog = null">Close</button>
        </div>
        <dl class="space-y-2 text-sm">
          <div class="flex justify-between"><dt class="text-[var(--text-muted)]">Person</dt><dd class="font-semibold text-[var(--text)]">{{ selectedLog.personName }} ({{ selectedLog.displayId }})</dd></div>
          <div class="flex justify-between"><dt class="text-[var(--text-muted)]">Gate</dt><dd class="text-[var(--text)]">{{ selectedLog.gateName }}</dd></div>
          <div class="flex justify-between"><dt class="text-[var(--text-muted)]">Direction</dt><dd class="font-mono-tabular text-[var(--text)]">{{ selectedLog.direction }}</dd></div>
          <div class="flex justify-between"><dt class="text-[var(--text-muted)]">Credential</dt><dd class="font-mono-tabular text-[var(--text)]">{{ selectedLog.credentialType }}</dd></div>
          <div class="flex justify-between"><dt class="text-[var(--text-muted)]">Decision</dt><dd class="font-bold uppercase text-[var(--text)]">{{ selectedLog.decision }}</dd></div>
          <div class="flex justify-between"><dt class="text-[var(--text-muted)]">Reason</dt><dd class="font-mono-tabular text-[var(--text)]">{{ selectedLog.reason }}</dd></div>
          <div class="flex justify-between"><dt class="text-[var(--text-muted)]">Face Score</dt><dd class="font-mono-tabular text-[var(--text)]">{{ selectedLog.faceScore !== null ? selectedLog.faceScore.toFixed(4) : 'n/a' }}</dd></div>
          <div class="flex justify-between"><dt class="text-[var(--text-muted)]">Duration</dt><dd class="font-mono-tabular text-[var(--text)]">{{ selectedLog.durationMs !== null ? `${selectedLog.durationMs}ms` : 'n/a' }}</dd></div>
          <div class="flex justify-between"><dt class="text-[var(--text-muted)]">Override</dt><dd class="text-[var(--text)]">{{ selectedLog.isOverride ? 'Yes' : 'No' }}</dd></div>
          <div class="flex justify-between"><dt class="text-[var(--text-muted)]">Gate Command</dt><dd class="font-mono-tabular text-[var(--text)]">{{ selectedLog.gateCommandStatus ?? 'n/a' }}</dd></div>
          <div class="flex justify-between"><dt class="text-[var(--text-muted)]">Time</dt><dd class="font-mono-tabular text-[var(--text)]">{{ formatDateTime(selectedLog.scannedAt) }}</dd></div>
        </dl>
        <div v-if="selectedLog.factors" class="space-y-1">
          <h3 class="text-xs font-bold uppercase text-[var(--text-muted)]">Factors</h3>
          <p v-for="(value, key) in selectedLog.factors" :key="key" class="font-mono-tabular text-xs text-[var(--text)]">{{ key }}: {{ value }}</p>
        </div>
      </div>
    </div>
  </div>
</template>
