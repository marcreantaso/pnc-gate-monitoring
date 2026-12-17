<script setup lang="ts">
import { ref } from 'vue';
import { extractApiError, gateApi } from '../../services/api';
import { useGatesStore } from '../../stores/gates';
import type { GateRecord } from '../../types';

const props = defineProps<{ gate: GateRecord }>();
const gates = useGatesStore();

const driver = ref(props.gate.driver);
const host = ref(props.gate.controllerHost ?? '');
const port = ref(props.gate.controllerPort ? String(props.gate.controllerPort) : '');
const relay = ref(props.gate.relayChannel ? String(props.gate.relayChannel) : '');
const maintenance = ref(props.gate.maintenanceMode);
const maintenanceMessage = ref(props.gate.maintenanceMessage ?? '');
const error = ref('');
const saved = ref(false);
const busy = ref(false);

const emergencyPassword = ref('');
const emergencyReason = ref('');
const emergencyBusy = ref(false);
const emergencyError = ref('');
const emergencyResult = ref('');

async function saveSettings() {
  busy.value = true;
  error.value = '';
  saved.value = false;
  try {
    gates.replace(await gateApi.updateControllerSettings(props.gate.id, {
      driver: driver.value, controllerHost: host.value, controllerPort: port.value, relayChannel: relay.value,
    }));
    saved.value = true;
  } catch (err) {
    error.value = extractApiError(err, 'Failed to save controller settings.');
  } finally {
    busy.value = false;
  }
}

async function saveMaintenance() {
  busy.value = true;
  error.value = '';
  saved.value = false;
  try {
    gates.replace(await gateApi.updateMaintenance(props.gate.id, maintenance.value, maintenanceMessage.value.trim()));
    saved.value = true;
  } catch (err) {
    error.value = extractApiError(err, 'Failed to update maintenance mode.');
  } finally {
    busy.value = false;
  }
}

async function emergencyRelease() {
  emergencyBusy.value = true;
  emergencyError.value = '';
  emergencyResult.value = '';
  try {
    const data = await gateApi.emergencyRelease(props.gate.id, emergencyPassword.value, emergencyReason.value.trim());
    emergencyResult.value = data.acknowledged ? 'Gate opened (acknowledged).' : 'Command sent, not acknowledged.';
    emergencyPassword.value = '';
  } catch (err) {
    emergencyError.value = extractApiError(err, 'Emergency release failed.');
  } finally {
    emergencyBusy.value = false;
  }
}
</script>

<template>
  <section class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
    <div class="flex items-center justify-between">
      <div>
        <h2 class="text-base font-bold text-[var(--text)]">{{ gate.name }}</h2>
        <p class="text-xs text-[var(--text-muted)]">{{ gate.location }}</p>
      </div>
      <span v-if="gate.driver === 'simulated'" class="rounded-full border border-[var(--warning)] px-2 py-0.5 text-[10px] font-bold uppercase text-[var(--warning)]">Simulated</span>
    </div>

    <p v-if="error" class="text-xs font-semibold text-[var(--danger)]">{{ error }}</p>
    <p v-else-if="saved" class="text-xs font-semibold text-[var(--success)]">Saved.</p>

    <form class="grid grid-cols-2 gap-2" @submit.prevent="saveSettings">
      <select v-model="driver" aria-label="Driver" class="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)] focus:border-[var(--brand-500)]">
        <option value="simulated">Simulated</option>
        <option value="real">Real</option>
      </select>
      <input v-model="relay" placeholder="Relay channel" type="number" min="1" max="16" class="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)] focus:border-[var(--brand-500)]" />
      <input v-model="host" placeholder="Controller host" class="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)] focus:border-[var(--brand-500)]" />
      <input v-model="port" placeholder="Port" type="number" min="1" max="65535" class="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)] focus:border-[var(--brand-500)]" />
      <button type="submit" :disabled="busy" class="rounded-lg bg-[var(--brand-500)] px-4 py-2 text-xs font-bold uppercase text-[var(--on-brand)] cursor-pointer disabled:opacity-50">Save Controller</button>
    </form>

    <form class="flex flex-wrap gap-2 items-center" @submit.prevent="saveMaintenance">
      <label class="flex items-center gap-2 text-xs text-[var(--text)] cursor-pointer">
        <input v-model="maintenance" type="checkbox" class="accent-[var(--brand-500)]" />
        Maintenance mode
      </label>
      <input v-model="maintenanceMessage" placeholder="Maintenance message" class="flex-1 min-w-[180px] rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)] focus:border-[var(--brand-500)]" />
      <button type="submit" :disabled="busy" class="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50">Save</button>
    </form>

    <div class="border-t border-[var(--border)] pt-3 space-y-2">
      <h3 class="text-xs font-bold uppercase text-[var(--danger)]">Emergency Release</h3>
      <input v-model="emergencyReason" placeholder="Reason (required)" class="w-full rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)] focus:border-[var(--brand-500)]" />
      <input v-model="emergencyPassword" type="password" placeholder="Your password" autocomplete="current-password" class="w-full rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)] focus:border-[var(--brand-500)]" />
      <p v-if="emergencyError" class="text-xs font-semibold text-[var(--danger)]">{{ emergencyError }}</p>
      <p v-if="emergencyResult" class="text-xs font-semibold text-[var(--success)]">{{ emergencyResult }}</p>
      <button type="button" :disabled="emergencyBusy" class="rounded-lg bg-[var(--danger)] px-4 py-2 text-xs font-bold uppercase text-[var(--on-brand)] cursor-pointer disabled:opacity-50" @click="emergencyRelease">
        {{ emergencyBusy ? '…' : 'Emergency Release' }}
      </button>
    </div>
  </section>
</template>
