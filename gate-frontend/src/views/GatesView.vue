<script setup lang="ts">
import { onMounted } from 'vue';
import GateAccessConfig from '../components/gates/GateAccessConfig.vue';
import GateCard from '../components/gates/GateCard.vue';
import GateHeartbeats from '../components/gates/GateHeartbeats.vue';
import { useGatesStore } from '../stores/gates';

const gates = useGatesStore();

onMounted(() => gates.refresh());
</script>

<template>
  <div class="space-y-6">
    <h1 class="text-lg font-extrabold tracking-tight text-[var(--text)]">Gates</h1>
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
