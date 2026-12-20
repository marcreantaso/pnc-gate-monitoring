<script setup lang="ts">
import {
  BarElement, CategoryScale, Chart as ChartJS, Legend, LinearScale, Tooltip,
} from 'chart.js';
import { computed, onMounted } from 'vue';
import { Bar } from 'vue-chartjs';
import { useRealtime } from '../composables/useRealtime';
import { useDashboardStore } from '../stores/dashboard';

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip, Legend);

const dashboard = useDashboardStore();

function token(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#888';
}

const hourlyData = computed(() => {
  const rows = dashboard.summary?.entriesPerHour ?? [];
  return {
    labels: rows.map((r) => r.hour),
    datasets: [
      { label: 'Entries', data: rows.map((r) => r.entries), backgroundColor: token('--brand-500') },
      { label: 'Exits', data: rows.map((r) => r.exits), backgroundColor: token('--brand-300') },
    ],
  };
});

const chartOptions = { responsive: true, maintainAspectRatio: false };

useRealtime({
  events: [
    { channel: 'gates', event: '.access.decided' },
    { channel: 'gates', event: '.gate.status_changed' },
    { channel: 'cameras', event: '.camera.status_changed' },
  ],
  onPoll: () => dashboard.load(),
});

onMounted(() => dashboard.load());
</script>

<template>
  <div class="space-y-6">
    <h1 class="text-lg font-semibold tracking-wide text-[var(--text)]">Dashboard</h1>
    <p v-if="dashboard.loading" class="text-sm text-[var(--text-muted)]">Loading…</p>
    <p v-else-if="dashboard.error" class="text-sm font-semibold text-[var(--danger)]">{{ dashboard.error }}</p>

    <template v-else-if="dashboard.summary">
      <section class="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5">
          <p class="text-xs text-[var(--text-muted)]">Inside Campus</p>
          <p class="mt-2 text-3xl font-semibold font-mono-tabular text-[var(--success)]">{{ dashboard.summary.insideCount }}</p>
        </div>
        <div class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5">
          <p class="text-xs text-[var(--text-muted)]">Entries Today</p>
          <p class="mt-2 text-3xl font-semibold font-mono-tabular text-[var(--text)]">{{ dashboard.summary.entriesToday }}</p>
        </div>
        <div class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5">
          <p class="text-xs text-[var(--text-muted)]">Exits Today</p>
          <p class="mt-2 text-3xl font-semibold font-mono-tabular text-[var(--text)]">{{ dashboard.summary.exitsToday }}</p>
        </div>
        <div class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5">
          <p class="text-xs text-[var(--text-muted)]">Failed Today</p>
          <p class="mt-2 text-3xl font-semibold font-mono-tabular text-[var(--danger)]">{{ dashboard.summary.failedToday }}</p>
        </div>
        <div class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5">
          <p class="text-xs text-[var(--text-muted)]">Active Gates</p>
          <p class="mt-2 text-3xl font-semibold font-mono-tabular text-[var(--text)]">{{ dashboard.summary.activeGates }}/{{ dashboard.summary.totalGates }}</p>
        </div>
        <div class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5">
          <p class="text-xs text-[var(--text-muted)]">Camera Availability</p>
          <p :class="['mt-2 font-semibold font-mono-tabular text-[var(--text)]', dashboard.summary.cameraAvailability.total === 0 ? 'text-2xl' : 'text-3xl']">{{ dashboard.summary.cameraAvailability.total === 0 ? 'No cameras' : `${dashboard.summary.cameraAvailability.percent}%` }}</p>
          <p class="text-xs text-[var(--text-muted)]">{{ dashboard.summary.cameraAvailability.total === 0 ? 'No cameras configured' : `${dashboard.summary.cameraAvailability.online}/${dashboard.summary.cameraAvailability.total} online` }}</p>
        </div>
        <div class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5">
          <p class="text-xs text-[var(--text-muted)]">Open Alerts</p>
          <p class="mt-2 text-3xl font-semibold font-mono-tabular text-[var(--warning)]">{{ dashboard.summary.openAlerts }}</p>
        </div>
      </section>

      <section class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5">
        <h2 class="text-sm font-bold text-[var(--text)] mb-3">Entries &amp; Exits Today</h2>
        <div class="h-64">
          <Bar :data="hourlyData" :options="chartOptions" />
        </div>
      </section>

      <section class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5 space-y-2">
        <h2 class="text-sm font-bold text-[var(--text)]">Recent Transactions</h2>
        <p v-if="!dashboard.summary.recentTransactions.length" class="text-xs text-[var(--text-muted)]">No transactions.</p>
        <div v-for="t in dashboard.summary.recentTransactions" :key="t.id" class="flex items-center justify-between rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-xs">
          <span><strong class="text-[var(--text)]">{{ t.personName }}</strong> <span class="font-mono-tabular text-[var(--text-muted)]">{{ t.displayId }}</span> · {{ t.gateName }} · {{ t.direction }}</span>
          <span :class="['font-bold uppercase', t.decision === 'GRANTED' ? 'text-[var(--success)]' : 'text-[var(--danger)]']">{{ t.decision }}</span>
        </div>
      </section>
    </template>
  </div>
</template>
