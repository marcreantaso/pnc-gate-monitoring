<script setup lang="ts">
import { ref } from 'vue';
import { useGateTerminal } from '../composables/useGateTerminal';
import { ASSETS, type CredentialType, type Direction, type GateRecord } from '../types';

defineProps<{ gates: GateRecord[] }>();
const emit = defineEmits<{ committed: [] }>();

const {
  phase,
  gateId,
  direction,
  credentialType,
  credentialValue,
  scannedPerson,
  result,
  errorMessage,
  busy,
  reset,
  scan,
  verifyFace,
} = useGateTerminal(async () => {
  emit('committed');
});

const probeMode = ref<'match' | 'mismatch'>('match');

const runFaceCheck = () => {
  const distance = probeMode.value === 'match' ? 0.2841 : 0.8412;
  void verifyFace(distance);
};
</script>

<template>
  <div class="max-w-3xl mx-auto space-y-5">
    <div class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-4 flex flex-wrap items-center justify-between gap-3">
      <select
        v-model="gateId"
        aria-label="Gate"
        class="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm font-semibold text-[var(--text)]"
        @change="reset"
      >
        <option v-for="g in gates" :key="g.id" :value="g.id">{{ g.name }}</option>
      </select>

      <div class="flex rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-1">
        <button
          v-for="dir in (['IN', 'OUT'] as Direction[])"
          :key="dir"
          type="button"
          :class="['rounded-md px-4 py-1 text-xs font-bold cursor-pointer', direction === dir ? 'bg-[var(--brand-500)] text-[var(--text)]' : 'text-[var(--text-muted)]']"
          @click="direction = dir; reset()"
        >
          {{ dir }}
        </button>
      </div>
    </div>

    <div v-if="phase === 'SCAN'" class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-6 space-y-5">
      <div class="flex justify-center gap-2">
        <button
          v-for="t in (['BARCODE', 'RFID', 'QR'] as CredentialType[])"
          :key="t"
          type="button"
          :class="['rounded-lg px-4 py-2 text-xs font-bold cursor-pointer', credentialType === t ? 'bg-[var(--brand-500)] text-[var(--text)]' : 'border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-muted)]']"
          @click="credentialType = t"
        >
          {{ t }}
        </button>
      </div>

      <form class="flex gap-2" @submit.prevent="scan()">
        <input
          v-model="credentialValue"
          placeholder="Credential value"
          class="flex-1 rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-4 py-2.5 text-sm font-mono-tabular text-[var(--text)] focus:border-[var(--brand-500)] focus:outline-none"
        />
        <button type="submit" :disabled="busy" class="rounded-lg bg-[var(--brand-500)] hover:bg-[var(--brand-600)] px-6 py-2.5 text-xs font-bold uppercase text-[var(--text)] cursor-pointer">
          Scan
        </button>
      </form>

      <div class="flex flex-wrap justify-center gap-2 pt-2 border-t border-[var(--border)]">
        <button type="button" class="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-xs font-mono-tabular cursor-pointer" @click="scan('BARCODE', '2302510')">
          BARCODE: 2302510
        </button>
        <button type="button" class="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-xs font-mono-tabular cursor-pointer" @click="scan('QR', 'PNC-QR-2302510')">
          QR: PNC-QR-2302510
        </button>
        <button type="button" class="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-xs font-mono-tabular cursor-pointer" @click="scan('RFID', 'RFID-FAC104')">
          RFID: RFID-FAC104
        </button>
      </div>
    </div>

    <div v-else-if="phase === 'FACE' && scannedPerson" class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-6 space-y-5">
      <div class="flex items-center justify-between">
        <div>
          <h2 class="text-lg font-bold text-[var(--text)]">{{ scannedPerson.fullName }}</h2>
          <p class="text-xs font-mono-tabular text-[var(--text-muted)]">{{ scannedPerson.displayId }} · {{ scannedPerson.department }}</p>
        </div>
        <button type="button" class="text-xs text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer" @click="reset">Cancel</button>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
        <img
          :src="probeMode === 'match' ? ASSETS.studentFace : ASSETS.impostorFace"
          alt="Gate camera frame"
          class="w-full max-h-56 rounded-[var(--radius-input)] object-cover border border-[var(--border)]"
        />
        <div class="space-y-3">
          <div class="grid grid-cols-2 gap-2">
            <button type="button" :class="['rounded-lg border py-2 text-xs font-bold cursor-pointer', probeMode === 'match' ? 'border-[var(--success)] text-[var(--success)]' : 'border-[var(--border)] text-[var(--text-muted)]']" @click="probeMode = 'match'">
              Match (0.28)
            </button>
            <button type="button" :class="['rounded-lg border py-2 text-xs font-bold cursor-pointer', probeMode === 'mismatch' ? 'border-[var(--danger)] text-[var(--danger)]' : 'border-[var(--border)] text-[var(--text-muted)]']" @click="probeMode = 'mismatch'">
              Mismatch (0.84)
            </button>
          </div>
          <p v-if="errorMessage" class="text-xs font-semibold text-[var(--warning)]">{{ errorMessage }}</p>
          <button type="button" :disabled="busy" class="w-full rounded-lg bg-[var(--brand-500)] hover:bg-[var(--brand-600)] py-2.5 text-xs font-bold uppercase text-[var(--text)] cursor-pointer" @click="runFaceCheck">
            Verify Face
          </button>
        </div>
      </div>
    </div>

    <div
      v-else-if="phase === 'RESULT' && result"
      :class="[
        'rounded-[var(--radius-card)] p-8 text-center space-y-3',
        result.decision === 'GRANTED' ? 'bg-[var(--brand-600)]' : 'bg-[var(--danger)]',
      ]"
    >
      <h2 class="text-3xl font-extrabold uppercase tracking-wider text-[var(--text)]">{{ result.decision }}</h2>
      <p v-if="scannedPerson" class="text-base font-bold text-[var(--text)]">
        {{ scannedPerson.fullName }} ({{ scannedPerson.displayId }})
      </p>
      <p class="font-mono-tabular text-xs text-[var(--text)]">{{ result.reason }}</p>
      <p v-if="result.faceScore !== null" class="font-mono-tabular text-xs text-[var(--text)]">
        Score: {{ result.faceScore.toFixed(4) }}
      </p>
      <button type="button" class="mt-2 rounded-lg bg-[var(--surface)] px-5 py-2 text-xs font-bold uppercase text-[var(--text)] cursor-pointer" @click="reset">
        Next Scan
      </button>
    </div>
  </div>
</template>
