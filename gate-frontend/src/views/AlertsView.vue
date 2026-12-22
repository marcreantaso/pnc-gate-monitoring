<script setup lang="ts">
import { onMounted, ref, watch } from 'vue';
import { useAlertsStore } from '../stores/alerts';
import { formatDateTime } from '../utils/datetime';

const alerts = useAlertsStore();
const statusFilter = ref('');
const severityFilter = ref('');
const notes = ref<Record<number, string>>({});

async function load(page = 1) {
  await alerts.load({
    status: statusFilter.value || undefined,
    severity: severityFilter.value || undefined,
    page,
  });
}

const busyId = ref<number | null>(null);

async function act(id: number, action: () => Promise<void>) {
  busyId.value = id;
  try {
    await action();
  } finally {
    busyId.value = null;
  }
}

watch([statusFilter, severityFilter], () => load(1));
onMounted(load);
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h1 class="text-lg font-semibold tracking-wide text-[var(--text)]">Alerts</h1>
      <div class="flex gap-2">
        <select v-model="statusFilter" class="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)]">
          <option value="">All Statuses</option>
          <option value="open">Open</option>
          <option value="acknowledged">Acknowledged</option>
          <option value="resolved">Resolved</option>
        </select>
        <select v-model="severityFilter" class="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)]">
          <option value="">All Severities</option>
          <option value="critical">Critical</option>
          <option value="warning">Warning</option>
        </select>
      </div>
    </div>

    <p v-if="alerts.loading" class="text-sm text-[var(--text-muted)]">Loading…</p>
    <p v-else-if="alerts.error" class="text-sm font-semibold text-[var(--danger)]">{{ alerts.error }}</p>
    <p v-else-if="!alerts.items.length" class="text-sm text-[var(--text-muted)]">No alerts.</p>

    <section v-else class="space-y-3">
      <div
        v-for="alert in alerts.items"
        :key="alert.id"
        class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-4 space-y-2"
      >
        <div class="flex items-center justify-between gap-3">
          <p class="text-sm font-semibold text-[var(--text)]">{{ alert.message }}</p>
          <span :class="['text-xs font-bold uppercase', alert.severity === 'critical' ? 'text-[var(--danger)]' : 'text-[var(--warning)]']">
            {{ alert.severity }}
          </span>
        </div>
        <p class="text-xs font-mono-tabular text-[var(--text-muted)]">
          {{ alert.type }} · {{ alert.gateName ?? 'No gate' }} · {{ alert.status }} · {{ formatDateTime(alert.createdAt) }}
        </p>
        <p v-if="alert.resolutionNote" class="text-xs text-[var(--text-muted)]">Resolution: {{ alert.resolutionNote }}</p>
        <div v-if="alert.status !== 'resolved'" class="flex flex-wrap gap-2 items-center">
          <button
            v-if="alert.status === 'open'"
            type="button"
            class="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-50"
            :disabled="busyId === alert.id"
            @click="act(alert.id, () => alerts.acknowledge(alert.id))"
          >
            Acknowledge
          </button>
          <input
            v-model="notes[alert.id]"
            placeholder="Resolution note"
            class="flex-1 min-w-[180px] rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-xs text-[var(--text)]"
          />
          <button
            type="button"
            :disabled="!notes[alert.id]?.trim() || busyId === alert.id"
            class="rounded-lg bg-[var(--brand-500)] px-3 py-1.5 text-xs font-bold uppercase text-[var(--on-brand)] cursor-pointer disabled:opacity-50"
            @click="act(alert.id, () => alerts.resolve(alert.id, notes[alert.id]))"
          >
            Resolve
          </button>
        </div>
      </div>

      <div class="flex items-center justify-between text-xs">
        <span class="font-mono-tabular text-[var(--text-muted)]">Page {{ alerts.page }} of {{ alerts.lastPage }} · {{ alerts.total }} alerts</span>
        <span class="flex gap-2">
          <button type="button" :disabled="alerts.page <= 1 || alerts.loading" class="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 font-semibold cursor-pointer disabled:opacity-50" @click="load(alerts.page - 1)">Previous</button>
          <button type="button" :disabled="alerts.page >= alerts.lastPage || alerts.loading" class="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 font-semibold cursor-pointer disabled:opacity-50" @click="load(alerts.page + 1)">Next</button>
        </span>
      </div>
    </section>
  </div>
</template>
