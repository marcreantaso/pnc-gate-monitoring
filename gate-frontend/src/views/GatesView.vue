<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { extractApiError, gateApi } from '../services/api';
import GateAccessConfig from '../components/gates/GateAccessConfig.vue';
import { useRealtime } from '../composables/useRealtime';
import GateCard from '../components/gates/GateCard.vue';
import GateHeartbeats from '../components/gates/GateHeartbeats.vue';
import { useGatesStore } from '../stores/gates';

const gates = useGatesStore();
const newGateName = ref('');
const newGateLocation = ref('');
const creating = ref(false);
const createError = ref('');

async function createGate() {
  creating.value = true;
  createError.value = '';
  try {
    await gateApi.createGate({ name: newGateName.value.trim(), location: newGateLocation.value.trim() });
    newGateName.value = '';
    newGateLocation.value = '';
    await gates.refresh();
  } catch (err) {
    createError.value = extractApiError(err, 'Failed to create gate.');
  } finally {
    creating.value = false;
  }
}

useRealtime({
  events: [{ channel: 'gates', event: '.gate.status_changed' }],
  onPoll: () => gates.refresh(),
});

onMounted(() => gates.refresh());
</script>

<template>
  <div class="space-y-6">
    <h1 class="text-lg font-extrabold tracking-tight text-[var(--text)]">Gates</h1>
    <form class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5 flex flex-wrap gap-2 items-center" @submit.prevent="createGate">
      <input v-model="newGateName" aria-label="Gate name" placeholder="Gate name" required class="flex-1 min-w-[160px] rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)] focus:border-[var(--brand-500)]" />
      <input v-model="newGateLocation" aria-label="Gate location" placeholder="Location" required class="flex-1 min-w-[160px] rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)] focus:border-[var(--brand-500)]" />
      <button type="submit" :disabled="creating" class="rounded-lg bg-[var(--brand-500)] px-4 py-2 text-xs font-bold uppercase text-[var(--on-brand)] cursor-pointer disabled:opacity-50">
        {{ creating ? 'Adding…' : 'Add Gate' }}
      </button>
      <p v-if="createError" class="w-full text-xs font-semibold text-[var(--danger)]">{{ createError }}</p>
    </form>

    <p v-if="gates.loading" class="text-sm text-[var(--text-muted)]">Loading…</p>
    <p v-else-if="gates.error" class="text-sm font-semibold text-[var(--danger)]">{{ gates.error }}</p>
    <div v-for="gate in gates.gates" :key="gate.id" class="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
      <GateCard :gate="gate" />
      <div class="space-y-4">
        <GateHeartbeats :gate-id="gate.id" />
        <GateAccessConfig :gate-id="gate.id" />
      </div>
    </div>
  </div>
</template>
