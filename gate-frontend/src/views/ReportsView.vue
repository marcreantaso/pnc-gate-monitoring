<script setup lang="ts">
import {
  BarElement, CategoryScale, Chart as ChartJS, Legend, LinearScale, LineElement,
  PointElement, Tooltip,
} from 'chart.js';
import { computed, onMounted, ref, watch } from 'vue';
import { Bar, Line } from 'vue-chartjs';
import { extractApiError, gateApi } from '../services/api';
import { useReportsStore } from '../stores/reports';

ChartJS.register(CategoryScale, LinearScale, BarElement, LineElement, PointElement, Tooltip, Legend);

const reports = useReportsStore();
const exportReport = ref('access');
const exportBusy = ref(false);
const exportError = ref('');

function token(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#888';
}

const accessData = computed(() => ({
  labels: reports.access.map((b) => b.label),
  datasets: [
    { label: 'Granted', data: reports.access.map((b) => b.granted), backgroundColor: token('--brand-500') },
    { label: 'Denied', data: reports.access.map((b) => b.denied), backgroundColor: token('--danger') },
  ],
}));

const populationData = computed(() => ({
  labels: reports.population.map((b) => b.label),
  datasets: [
    { label: 'Inside', data: reports.population.map((b) => b.inside), borderColor: token('--brand-500'), backgroundColor: token('--brand-500'), tension: 0.2, spanGaps: false },
  ],
}));

const chartOptions = { responsive: true, maintainAspectRatio: false };

async function exportAs(format: 'csv' | 'pdf') {
  exportBusy.value = true;
  exportError.value = '';
  try {
    const blob = await gateApi.exportReport(exportReport.value, format, reports.range, reports.date);
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `report-${exportReport.value}.${format}`;
    link.click();
    URL.revokeObjectURL(url);
  } catch (err) {
    exportError.value = extractApiError(err, 'Export failed.');
  } finally {
    exportBusy.value = false;
  }
}

watch([() => reports.range, () => reports.date], () => reports.load());
onMounted(() => reports.load());
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h1 class="text-lg font-extrabold tracking-tight text-[var(--text)]">Reports</h1>
      <div class="flex flex-wrap gap-2 items-center">
        <select v-model="reports.range" class="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)]">
          <option value="daily">Daily</option>
          <option value="weekly">Weekly</option>
          <option value="monthly">Monthly</option>
        </select>
        <input v-model="reports.date" type="date" class="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)]" />
        <select v-model="exportReport" class="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)]">
          <option value="access">Access</option>
          <option value="gates">Gates</option>
          <option value="auth">Authentication</option>
          <option value="cameras">Cameras</option>
        </select>
        <button type="button" :disabled="exportBusy" class="rounded-lg bg-[var(--brand-500)] px-3 py-2 text-xs font-bold uppercase text-[var(--on-brand)] cursor-pointer disabled:opacity-50" @click="exportAs('csv')">Export CSV</button>
        <button type="button" :disabled="exportBusy" class="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-xs font-bold uppercase text-[var(--text)] cursor-pointer disabled:opacity-50" @click="exportAs('pdf')">Export PDF</button>
      </div>
    </div>

    <p v-if="reports.loading" class="text-sm text-[var(--text-muted)]">Loading…</p>
    <p v-else-if="reports.error" class="text-sm font-semibold text-[var(--danger)]">{{ reports.error }}</p>
    <p v-if="exportError" class="text-xs font-semibold text-[var(--danger)]">{{ exportError }}</p>

    <template v-if="!reports.loading">
      <section class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5">
        <h2 class="text-sm font-bold text-[var(--text)] mb-3">Access</h2>
        <div class="h-64"><Bar :data="accessData" :options="chartOptions" /></div>
      </section>

      <section class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5">
        <h2 class="text-sm font-bold text-[var(--text)] mb-3">Population (hourly snapshots)</h2>
        <p v-if="!reports.population.some((b) => b.inside !== null)" class="text-xs text-[var(--text-muted)] mb-1">No data yet.</p>
        <div class="h-64"><Line :data="populationData" :options="chartOptions" /></div>
      </section>

      <div class="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        <section class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5 space-y-2">
          <h2 class="text-sm font-bold text-[var(--text)]">Gate Utilization</h2>
          <p v-if="!reports.gates.length" class="text-xs text-[var(--text-muted)]">No gates yet.</p>
          <div v-for="g in reports.gates" :key="g.gateId" class="flex justify-between text-xs border-b border-[var(--border)] pb-2 last:border-none">
            <span class="text-[var(--text)]">{{ g.gateName }}</span>
            <span class="font-mono-tabular text-[var(--text-muted)]">{{ g.granted }}/{{ g.total }} · {{ g.successRate }}%</span>
          </div>
        </section>

        <section class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5 space-y-2">
          <h2 class="text-sm font-bold text-[var(--text)]">Authentication</h2>
          <p v-if="reports.auth && reports.auth.total === 0" class="text-xs text-[var(--text-muted)]">No authentication attempts yet.</p>
          <p v-if="reports.auth" class="text-xs text-[var(--text-muted)]">
            Success {{ reports.auth.successRate }}% ({{ reports.auth.granted }}/{{ reports.auth.total }})
          </p>
          <div v-for="c in reports.auth?.byCredential ?? []" :key="c.credentialType" class="flex justify-between text-xs border-b border-[var(--border)] pb-2 last:border-none">
            <span class="font-mono-tabular text-[var(--text)]">{{ c.credentialType }}</span>
            <span class="font-mono-tabular text-[var(--text-muted)]">{{ c.successRate }}%</span>
          </div>
          <p v-for="r in reports.auth?.topFailureReasons ?? []" :key="r.reason" class="flex justify-between text-xs">
            <span class="font-mono-tabular text-[var(--danger)]">{{ r.reason }}</span>
            <span class="font-mono-tabular text-[var(--text-muted)]">{{ r.count }}</span>
          </p>
        </section>

        <section class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5 space-y-2 lg:col-span-2">
          <h2 class="text-sm font-bold text-[var(--text)]">Camera Uptime (30 days)</h2>
          <p v-if="!reports.cameras.length" class="text-xs text-[var(--text-muted)]">No camera history yet.</p>
          <div v-for="c in reports.cameras" :key="c.deviceKey" class="flex justify-between text-xs border-b border-[var(--border)] pb-2 last:border-none">
            <span class="font-mono-tabular text-[var(--text)]">{{ c.deviceKey }} · {{ c.samples }} samples</span>
            <span class="font-mono-tabular text-[var(--text-muted)]">{{ c.uptimePercent }}% · {{ c.currentStatus }}</span>
          </div>
        </section>
      </div>
    </template>
  </div>
</template>
