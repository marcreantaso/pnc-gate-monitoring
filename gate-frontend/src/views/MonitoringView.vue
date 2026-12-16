<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue';
import { useMonitoringStore } from '../stores/monitoring';

const monitoring = useMonitoringStore();

const gateFilter = ref('');
const directionFilter = ref('');
const decisionFilter = ref('');
const search = ref('');

const currentFilters = () => ({
  gateId: gateFilter.value,
  direction: directionFilter.value,
  decision: decisionFilter.value,
  search: search.value,
});

watch([gateFilter, directionFilter, decisionFilter, search], () => {
  void monitoring.refresh(currentFilters());
});

onMounted(async () => {
  await monitoring.refresh(currentFilters());
  monitoring.startPolling(currentFilters);
});

onUnmounted(() => {
  monitoring.stopPolling();
});
</script>

<template>
  <div class="space-y-6">
    <section class="grid grid-cols-2 lg:grid-cols-4 gap-4">
      <div class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5">
        <p class="text-xs text-[var(--text-muted)]">Inside Campus</p>
        <p class="mt-2 text-3xl font-extrabold tabular-nums text-[var(--success)]">{{ monitoring.insideCount }}</p>
      </div>
      <div class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5">
        <p class="text-xs text-[var(--text-muted)]">Entries Today</p>
        <p class="mt-2 text-3xl font-extrabold tabular-nums text-[var(--text)]">{{ monitoring.entriesToday }}</p>
      </div>
      <div class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5">
        <p class="text-xs text-[var(--text-muted)]">Exits Today</p>
        <p class="mt-2 text-3xl font-extrabold tabular-nums text-[var(--text)]">{{ monitoring.exitsToday }}</p>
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
        <select v-model="gateFilter" class="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)]">
          <option value="">All Gates</option>
          <option v-for="g in monitoring.gates" :key="g.id" :value="String(g.id)">{{ g.name }}</option>
        </select>
        <select v-model="directionFilter" class="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)]">
          <option value="">All Directions</option>
          <option value="IN">IN</option>
          <option value="OUT">OUT</option>
        </select>
        <select v-model="decisionFilter" class="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)]">
          <option value="">All Decisions</option>
          <option value="GRANTED">GRANTED</option>
          <option value="DENIED">DENIED</option>
        </select>
      </div>
      <button
        type="button"
        class="rounded-lg bg-[var(--brand-500)] hover:bg-[var(--brand-600)] px-4 py-2 text-xs font-bold uppercase tracking-wider text-[var(--on-brand)] cursor-pointer whitespace-nowrap"
        @click="void monitoring.exportCsv(monitoring.logs)"
      >
        Export CSV
      </button>
    </section>

    <p v-if="monitoring.error" class="text-xs font-semibold text-[var(--danger)]">{{ monitoring.error }}</p>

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
          <tr v-for="row in monitoring.logs" :key="row.id" class="border-b border-[var(--border)] last:border-none">
            <td class="px-4 py-3 font-mono-tabular text-xs text-[var(--text-muted)] whitespace-nowrap">{{ row.scannedAt }}</td>
            <td class="px-4 py-3">
              <span class="font-semibold text-[var(--text)]">{{ row.personName }}</span>
              <span class="ml-1.5 font-mono-tabular text-xs text-[var(--text-muted)]">{{ row.displayId }}</span>
            </td>
            <td class="px-4 py-3 text-xs text-[var(--text)]">{{ row.gateName }}</td>
            <td class="px-4 py-3 font-mono-tabular text-xs text-[var(--text)]">{{ row.direction }}</td>
            <td class="px-4 py-3 font-mono-tabular text-xs text-[var(--text-muted)]">{{ row.credentialType }}</td>
            <td class="px-4 py-3 text-right font-mono-tabular text-xs text-[var(--text-muted)]">
              {{ row.faceScore !== null ? row.faceScore.toFixed(4) : '—' }}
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
    </section>
  </div>
</template>
