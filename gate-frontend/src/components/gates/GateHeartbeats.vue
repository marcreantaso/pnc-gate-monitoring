<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { extractApiError, gateApi } from '../../services/api';
import type { HeartbeatRecord } from '../../types';
import { formatDateTime } from '../../utils/datetime';

const props = defineProps<{ gateId: number }>();

const heartbeats = ref<HeartbeatRecord[]>([]);
const busy = ref(false);
const error = ref('');

async function load() {
  try {
    heartbeats.value = await gateApi.getHeartbeats(props.gateId);
  } catch (err) {
    error.value = extractApiError(err, 'Failed to load heartbeats.');
  }
}

async function recordSimulated() {
  busy.value = true;
  error.value = '';
  try {
    for (const type of ['rfid_reader', 'qr_reader', 'camera', 'controller']) {
      await gateApi.recordHeartbeat(props.gateId, type);
    }
    await load();
  } catch (err) {
    error.value = extractApiError(err, 'Failed to record heartbeat.');
  } finally {
    busy.value = false;
  }
}

onMounted(load);
</script>

<template>
  <div class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
    <div class="flex items-center justify-between">
      <h3 class="text-xs font-bold uppercase text-[var(--text-muted)]">Device Heartbeats</h3>
      <button type="button" :disabled="busy" class="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-50" @click="recordSimulated">
        Record Simulated
      </button>
    </div>
    <p v-if="error" class="text-xs font-semibold text-[var(--danger)]">{{ error }}</p>
    <p v-else-if="!heartbeats.length" class="text-xs text-[var(--text-muted)]">No heartbeats received.</p>
    <div v-for="h in heartbeats" :key="h.id" class="flex items-center justify-between rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-xs">
      <span class="font-mono-tabular">{{ h.deviceType }} · {{ h.deviceKey }}</span>
      <span class="text-[var(--text-muted)]">{{ formatDateTime(h.lastSeenAt) }}</span>
      <span :class="['font-bold uppercase', h.status === 'online' ? 'text-[var(--success)]' : h.status === 'degraded' ? 'text-[var(--warning)]' : 'text-[var(--danger)]']">
        {{ h.status }}<span v-if="h.details?.simulated" class="ml-1 normal-case">(sim)</span>
      </span>
    </div>
  </div>
</template>
