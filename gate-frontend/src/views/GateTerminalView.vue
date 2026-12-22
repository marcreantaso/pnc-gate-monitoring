<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import OverridePanel from '../components/gate/OverridePanel.vue';
import { useCodeScanner } from '../composables/useCodeScanner';
import { useFaceApi } from '../composables/useFaceApi';
import { useLiveness } from '../composables/useLiveness';
import { gateApi } from '../services/api';
import { useMonitoringStore } from '../stores/monitoring';
import { useTerminalStore } from '../stores/terminal';
import type { CredentialType, Direction, PersonRecord } from '../types';

const monitoring = useMonitoringStore();
const terminal = useTerminalStore();

const codeVideoRef = ref<HTMLVideoElement | null>(null);
const faceVideoRef = ref<HTMLVideoElement | null>(null);
const {
  scanning,
  error: scanError,
  startScan,
  stopScan,
} = useCodeScanner(codeVideoRef);
const {
  cameraActive,
  error: faceError,
  startCamera,
  stopCamera,
  captureFrameBase64,
} = useFaceApi(faceVideoRef);
const {
  passed: livenessPassed,
  status: livenessStatus,
  startBlinkChallenge,
  stop: stopLiveness,
} = useLiveness(faceVideoRef);
const allUsers = ref<PersonRecord[]>([]);
const selectedGate = computed(() => monitoring.gates.find((g) => g.id === terminal.gateId));

let heartbeatTimer: number | undefined;

function sendHeartbeat() {
  void gateApi.terminalHeartbeat(terminal.gateId).catch(() => undefined);
}

onMounted(async () => {
  sendHeartbeat();
  heartbeatTimer = window.setInterval(sendHeartbeat, 15000);
  allUsers.value = (await gateApi.getUsers().catch(() => null))?.users ?? [];
  await monitoring.refresh();
  if (monitoring.gates[0]) {
    terminal.gateId = monitoring.gates[0].id;
  }
});

watch(
  () => terminal.gateId,
  () => sendHeartbeat(),
);

onUnmounted(() => {
  if (heartbeatTimer !== undefined) window.clearInterval(heartbeatTimer);
  stopLiveness();
  stopScan();
  stopCamera();
});

watch(
  () => terminal.phase,
  (phase) => {
    if (phase === 'FACE') {
      stopScan();
      void startCamera();
    } else {
      stopLiveness();
      stopCamera();
    }
  }
);

async function startOpticalScan() {
  await startScan((detectedValue) => {
    void terminal.scan(terminal.credentialType, detectedValue);
  });
}

async function verifyLiveFace() {
  const frameBase64 = await captureFrameBase64();
  if (!frameBase64) return;
  const committed = await terminal.verifyFace(frameBase64, livenessPassed.value);
  if (committed) {
    await monitoring.refresh();
  }
}
</script>

<template>
  <div class="max-w-3xl mx-auto space-y-5">
    <div class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-4 flex flex-wrap items-center justify-between gap-3">
      <select
        v-model="terminal.gateId"
        aria-label="Gate"
        class="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm font-semibold text-[var(--text)]"
        @change="terminal.reset"
      >
        <option v-for="g in monitoring.gates" :key="g.id" :value="g.id">{{ g.name }}</option>
      </select>

      <div class="flex rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-1">
        <button
          v-for="dir in (['IN', 'OUT'] as Direction[])"
          :key="dir"
          type="button"
          :class="['rounded-md px-4 py-1 text-xs font-bold cursor-pointer', terminal.direction === dir ? 'bg-[var(--brand-500)] text-[var(--on-brand)]' : 'text-[var(--text-muted)]']"
          @click="terminal.direction = dir; terminal.reset()"
        >
          {{ dir }}
        </button>
      </div>
    </div>

    <div v-if="selectedGate?.maintenanceMode" class="rounded-[var(--radius-card)] border border-[var(--warning)] bg-[var(--surface)] p-4 text-sm font-semibold text-[var(--warning)]">
      {{ selectedGate.maintenanceMessage || 'Gate under maintenance.' }}
    </div>

    <div v-if="terminal.phase === 'SCAN'" class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-6 space-y-5">
      <div class="flex justify-center gap-2">
        <button
          v-for="t in (['BARCODE', 'RFID', 'QR'] as CredentialType[])"
          :key="t"
          type="button"
          :class="['rounded-lg px-4 py-2 text-xs font-bold cursor-pointer', terminal.credentialType === t ? 'bg-[var(--brand-500)] text-[var(--on-brand)]' : 'border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-muted)]']"
          @click="terminal.credentialType = t"
        >
          {{ t }}
        </button>
      </div>

      <form class="flex gap-2" @submit.prevent="terminal.scan()">
        <input
          v-model="terminal.credentialValue"
          placeholder="Scan RFID or type credential"
          class="flex-1 rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-4 py-2.5 text-sm font-mono-tabular text-[var(--text)] focus:border-[var(--brand-500)] focus:outline-none"
        />
        <button type="submit" :disabled="terminal.busy" class="rounded-lg bg-[var(--brand-500)] hover:bg-[var(--brand-600)] px-6 py-2.5 text-xs font-bold uppercase text-[var(--on-brand)] cursor-pointer disabled:opacity-50">
          Scan
        </button>
      </form>

      <div v-if="terminal.credentialType !== 'RFID'" class="space-y-3 pt-2 border-t border-[var(--border)]">
        <div class="flex items-center justify-between">
          <span class="text-xs font-semibold text-[var(--text-muted)]">Optical Scanner</span>
          <button
            type="button"
            class="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-xs font-semibold cursor-pointer"
            @click="scanning ? stopScan() : startOpticalScan()"
          >
            {{ scanning ? 'Stop Scanner' : 'Start Camera Scanner' }}
          </button>
        </div>
        <video v-show="scanning" ref="codeVideoRef" autoplay muted playsinline class="w-full h-44 rounded-[var(--radius-input)] bg-[var(--bg)] border border-[var(--border)] object-cover" />
        <p v-if="scanError" class="text-xs font-semibold text-[var(--danger)]">{{ scanError }}</p>
      </div>
    </div>

    <OverridePanel
      v-if="terminal.phase === 'SCAN'"
      :gates="monitoring.gates"
      :users="allUsers"
      :gate-id="terminal.gateId"
      :direction="terminal.direction"
      @completed="monitoring.refresh()"
    />

    <div v-else-if="terminal.phase === 'FACE' && terminal.scannedPerson" class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-6 space-y-5">
      <div class="flex items-center justify-between">
        <div>
          <h2 class="text-lg font-bold text-[var(--text)]">{{ terminal.scannedPerson.fullName }}</h2>
          <p class="text-xs font-mono-tabular text-[var(--text-muted)]">{{ terminal.scannedPerson.displayId }} · {{ terminal.scannedPerson.department }}</p>
        </div>
        <button type="button" class="text-xs text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer" @click="terminal.reset">Cancel</button>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
        <video ref="faceVideoRef" autoplay muted playsinline class="w-full h-56 rounded-[var(--radius-input)] bg-[var(--bg)] border border-[var(--border)] object-cover" />
        <div class="space-y-3">
          <p v-if="faceError" class="text-xs font-semibold text-[var(--warning)]">{{ faceError }}</p>
          <p v-if="terminal.errorMessage" class="text-xs font-semibold text-[var(--warning)]">{{ terminal.errorMessage }}</p>
          <button
            v-if="terminal.livenessRequired"
            type="button"
            :disabled="terminal.busy || !cameraActive || livenessPassed"
            class="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-2)] py-2.5 text-xs font-bold uppercase text-[var(--text)] cursor-pointer disabled:opacity-50"
            @click="startBlinkChallenge"
          >
            {{ livenessPassed ? 'Liveness Passed' : 'Start Liveness Check' }}
          </button>
          <p v-if="terminal.livenessRequired && livenessStatus" class="text-xs text-[var(--text-muted)]">{{ livenessStatus }}</p>
          <button type="button" :disabled="terminal.busy || !cameraActive || (terminal.livenessRequired && !livenessPassed)" class="w-full rounded-lg bg-[var(--brand-500)] hover:bg-[var(--brand-600)] py-2.5 text-xs font-bold uppercase text-[var(--on-brand)] cursor-pointer disabled:opacity-50" @click="verifyLiveFace">
            Verify Face
          </button>
        </div>
      </div>
    </div>

    <div
      v-else-if="terminal.phase === 'RESULT' && terminal.result"
      :class="['rounded-[var(--radius-card)] p-8 text-center space-y-3', terminal.result.decision === 'GRANTED' ? 'bg-[var(--brand-600)]' : 'bg-[var(--danger)]']"
    >
      <h2 class="text-3xl font-extrabold uppercase tracking-wider text-[var(--on-brand)]">{{ terminal.result.decision }}</h2>
      <p v-if="terminal.scannedPerson" class="text-base font-bold text-[var(--on-brand)]">
        {{ terminal.scannedPerson.fullName }} ({{ terminal.scannedPerson.displayId }})
      </p>
      <p class="font-mono-tabular text-xs text-[var(--on-brand)]">{{ terminal.result.reason }}</p>
      <p v-if="terminal.result.faceScore !== null" class="font-mono-tabular text-xs text-[var(--on-brand)]">
        Score: {{ terminal.result.faceScore.toFixed(4) }}
      </p>
      <button type="button" class="mt-2 rounded-lg bg-[var(--surface)] px-5 py-2 text-xs font-bold uppercase text-[var(--text)] cursor-pointer" @click="terminal.reset">
        Next Scan
      </button>
    </div>
  </div>
</template>
