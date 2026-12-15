<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import {
  ASSETS,
  type CredentialType,
  type Decision,
  type DemoAccount,
  type Direction,
  type GateInfo,
  type VisitorRecord,
} from '../types';

type KioskPhase = 'IDLE' | 'CREDENTIAL_OK' | 'GRANTED' | 'OVERRIDE' | 'RETRY' | 'DENIED';

interface PipelineStep {
  label: string;
  status: 'pending' | 'pass' | 'fail';
  detail: string;
}

const props = defineProps<{
  gates: GateInfo[];
  accounts: DemoAccount[];
  visitors: VisitorRecord[];
  strictThreshold: number;
  looseThreshold: number;
}>();

const emit = defineEmits<{
  exitTerminal: [];
  commitDecision: [
    payload: {
      gate: GateInfo;
      direction: Direction;
      credentialType: CredentialType;
      account: DemoAccount | null;
      visitor: VisitorRecord | null;
      decision: Decision;
      faceScore: number | null;
      reason: string;
    },
  ];
}>();

const selectedGateId = ref<number>(props.gates[0]?.id ?? 1);
const direction = ref<Direction>('IN');
const credType = ref<CredentialType>('BARCODE');
const codeInput = ref('2302510');
const phase = ref<KioskPhase>('IDLE');
const matchedAccount = ref<DemoAccount | null>(null);
const matchedVisitor = ref<VisitorRecord | null>(null);
const probeType = ref<'genuine' | 'impostor'>('genuine');
const faceScore = ref<number | null>(null);
const message = ref('');
const clock = ref(new Date().toLocaleTimeString());
const overrideOpen = ref(false);
const overrideReason = ref('');

const makeInitialPipeline = (): PipelineStep[] => [
  { label: '1. Attempt Token', status: 'pending', detail: 'Waiting for scan' },
  { label: '2. Credential Check', status: 'pending', detail: 'BARCODE / RFID / QR' },
  { label: '3. Person Status', status: 'pending', detail: 'Active check' },
  { label: '4. Access Rule', status: 'pending', detail: 'Day & time window' },
  { label: '5. Anti-Passback', status: 'pending', detail: 'Presence check' },
  { label: '6. 1:1 Face Match', status: 'pending', detail: `Strict <= ${props.strictThreshold}` },
  { label: '7. DB Log & Broadcast', status: 'pending', detail: 'Atomic transaction' },
];

const pipeline = ref<PipelineStep[]>(makeInitialPipeline());

const activeGate = computed(
  () => props.gates.find((g) => g.id === selectedGateId.value) ?? props.gates[0]
);

let clockInterval: number | undefined;
onMounted(() => {
  clockInterval = window.setInterval(() => {
    clock.value = new Date().toLocaleTimeString();
  }, 1000);
});
onUnmounted(() => {
  if (clockInterval) window.clearInterval(clockInterval);
});

const resetTerminal = () => {
  phase.value = 'IDLE';
  matchedAccount.value = null;
  matchedVisitor.value = null;
  faceScore.value = null;
  message.value = '';
  overrideOpen.value = false;
  overrideReason.value = '';
  pipeline.value = makeInitialPipeline();
};

const handleStep1Scan = (customValue?: string, customType?: CredentialType) => {
  const value = (customValue ?? codeInput.value).trim();
  const type = customType ?? credType.value;
  if (!value) return;

  if (type === 'QR' && value.startsWith('PNC-V.')) {
    const visitor = props.visitors.find((v) => v.qrToken === value);
    if (!visitor) {
      phase.value = 'DENIED';
      message.value = 'Visitor QR signature not found.';
      return;
    }
    if (visitor.status === 'completed' || visitor.status === 'cancelled') {
      phase.value = 'DENIED';
      message.value = `Visitor QR pass is ${visitor.status} and cannot be reused.`;
      emit('commitDecision', {
        gate: activeGate.value,
        direction: direction.value,
        credentialType: type,
        account: null,
        visitor,
        decision: 'DENIED',
        faceScore: null,
        reason: 'VISITOR_QR_REUSED',
      });
      return;
    }
    if (direction.value === 'IN' && visitor.status !== 'pending') {
      phase.value = 'DENIED';
      message.value = 'Visitor has already checked in.';
      return;
    }
    if (direction.value === 'OUT' && visitor.status !== 'checked_in') {
      phase.value = 'DENIED';
      message.value = 'Visitor has not checked in yet.';
      return;
    }

    matchedVisitor.value = visitor;
    matchedAccount.value = null;
    phase.value = 'GRANTED';
    message.value = 'Visitor QR pass verified. Gate relay opened.';
    pipeline.value = [
      { label: '1. Attempt Token', status: 'pass', detail: 'Single-use 60s token issued' },
      { label: '2. Credential Check', status: 'pass', detail: 'HMAC-SHA256 QR valid' },
      { label: '3. Person Status', status: 'pass', detail: 'Within valid time window' },
      { label: '4. Access Rule', status: 'pass', detail: 'Visitor pass allowed' },
      { label: '5. Anti-Passback', status: 'pass', detail: `Visitor ${direction.value} valid` },
      { label: '6. 1:1 Face Match', status: 'pass', detail: 'Skipped (visitor rule)' },
      { label: '7. DB Log & Broadcast', status: 'pass', detail: 'Visitor status & log committed' },
    ];
    emit('commitDecision', {
      gate: activeGate.value,
      direction: direction.value,
      credentialType: type,
      account: null,
      visitor,
      decision: 'GRANTED',
      faceScore: null,
      reason: 'VISITOR_PASS_VALID',
    });
    return;
  }

  const account = props.accounts.find((a) =>
    a.credentials.some((c) => c.active && c.type === type && c.value === value)
  );

  if (!account) {
    phase.value = 'DENIED';
    message.value = `No active ${type} credential matches "${value}".`;
    pipeline.value = pipeline.value.map((s, idx) =>
      idx === 1 ? { ...s, status: 'fail', detail: 'Credential not found' } : s
    );
    return;
  }

  if (account.status !== 'active') {
    matchedAccount.value = account;
    phase.value = 'DENIED';
    message.value = `Account status is ${account.status}. Entry denied.`;
    pipeline.value = [
      { label: '1. Attempt Token', status: 'pass', detail: 'Token generated' },
      { label: '2. Credential Check', status: 'pass', detail: `${type} active` },
      { label: '3. Person Status', status: 'fail', detail: `Status: ${account.status}` },
      { label: '4. Access Rule', status: 'pending', detail: 'Halted' },
      { label: '5. Anti-Passback', status: 'pending', detail: 'Halted' },
      { label: '6. 1:1 Face Match', status: 'pending', detail: 'Halted' },
      { label: '7. DB Log & Broadcast', status: 'fail', detail: 'Denial logged & alert raised' },
    ];
    emit('commitDecision', {
      gate: activeGate.value,
      direction: direction.value,
      credentialType: type,
      account,
      visitor: null,
      decision: 'DENIED',
      faceScore: null,
      reason: 'USER_INACTIVE',
    });
    return;
  }

  matchedAccount.value = account;
  matchedVisitor.value = null;
  phase.value = 'CREDENTIAL_OK';
  message.value = 'Credential verified. Look at camera and blink to complete 1:1 verification.';
  pipeline.value = [
    { label: '1. Attempt Token', status: 'pass', detail: 'Token active (60s TTL)' },
    { label: '2. Credential Check', status: 'pass', detail: `${type} valid` },
    { label: '3. Person Status', status: 'pass', detail: 'Active' },
    { label: '4. Access Rule', status: 'pending', detail: 'Checked on verify' },
    { label: '5. Anti-Passback', status: 'pending', detail: 'Checked on verify' },
    { label: '6. 1:1 Face Match', status: 'pending', detail: 'Awaiting face probe' },
    { label: '7. DB Log & Broadcast', status: 'pending', detail: 'Waiting' },
  ];
};

const runStep2Decision = (mode: 'match' | 'retry' | 'mismatch' | 'outside_hours') => {
  const account = matchedAccount.value;
  if (!account) return;

  if (mode === 'outside_hours') {
    phase.value = 'DENIED';
    message.value = 'Access rule: Students are not permitted outside 06:00–21:30.';
    pipeline.value = [
      { label: '1. Attempt Token', status: 'pass', detail: 'Valid' },
      { label: '2. Credential Check', status: 'pass', detail: 'Valid' },
      { label: '3. Person Status', status: 'pass', detail: 'Active' },
      { label: '4. Access Rule', status: 'fail', detail: 'Outside allowed hours' },
      { label: '5. Anti-Passback', status: 'pending', detail: 'Halted' },
      { label: '6. 1:1 Face Match', status: 'pending', detail: 'Halted' },
      { label: '7. DB Log & Broadcast', status: 'fail', detail: 'Denial logged & alert raised' },
    ];
    emit('commitDecision', {
      gate: activeGate.value,
      direction: direction.value,
      credentialType: credType.value,
      account,
      visitor: null,
      decision: 'DENIED',
      faceScore: null,
      reason: 'OUTSIDE_ACCESS_HOURS',
    });
    return;
  }

  const antiPassbackValid =
    (direction.value === 'IN' && !account.isInside) ||
    (direction.value === 'OUT' && account.isInside);

  if (!antiPassbackValid) {
    const msg =
      direction.value === 'IN'
        ? 'Anti-passback: User is already marked INSIDE campus.'
        : 'Anti-passback: User has no active campus ENTRY.';
    phase.value = 'DENIED';
    message.value = msg;
    pipeline.value = [
      { label: '1. Attempt Token', status: 'pass', detail: 'Valid' },
      { label: '2. Credential Check', status: 'pass', detail: 'Valid' },
      { label: '3. Person Status', status: 'pass', detail: 'Active' },
      { label: '4. Access Rule', status: 'pass', detail: 'Within hours' },
      { label: '5. Anti-Passback', status: 'fail', detail: msg },
      { label: '6. 1:1 Face Match', status: 'pending', detail: 'Halted' },
      { label: '7. DB Log & Broadcast', status: 'fail', detail: 'Alert raised' },
    ];
    emit('commitDecision', {
      gate: activeGate.value,
      direction: direction.value,
      credentialType: credType.value,
      account,
      visitor: null,
      decision: 'DENIED',
      faceScore: null,
      reason: 'ANTI_PASSBACK_VIOLATION',
    });
    return;
  }

  if (mode === 'retry') {
    const score = Number(((props.strictThreshold + props.looseThreshold) / 2).toFixed(4));
    probeType.value = 'genuine';
    faceScore.value = score;
    phase.value = 'RETRY';
    message.value = `Face distance ${score} is in retry zone (${props.strictThreshold}–${props.looseThreshold}). Adjust lighting.`;
    return;
  }

  if (mode === 'mismatch') {
    const score = 0.8412;
    probeType.value = 'impostor';
    faceScore.value = score;
    phase.value = 'DENIED';
    message.value = `Face mismatch (distance ${score} > loose ${props.looseThreshold}). High-severity alert raised.`;
    pipeline.value = [
      { label: '1. Attempt Token', status: 'pass', detail: 'Valid' },
      { label: '2. Credential Check', status: 'pass', detail: 'Valid' },
      { label: '3. Person Status', status: 'pass', detail: 'Active' },
      { label: '4. Access Rule', status: 'pass', detail: 'Within hours' },
      { label: '5. Anti-Passback', status: 'pass', detail: `${direction.value} allowed` },
      { label: '6. 1:1 Face Match', status: 'fail', detail: `Distance ${score} > ${props.looseThreshold}` },
      { label: '7. DB Log & Broadcast', status: 'fail', detail: 'DENIED logged + High Alert' },
    ];
    emit('commitDecision', {
      gate: activeGate.value,
      direction: direction.value,
      credentialType: credType.value,
      account,
      visitor: null,
      decision: 'DENIED',
      faceScore: score,
      reason: 'FACE_MISMATCH',
    });
    return;
  }

  const score = 0.2841;
  probeType.value = 'genuine';
  faceScore.value = score;
  phase.value = 'GRANTED';
  message.value = `Identity verified (1:1 distance ${score} <= ${props.strictThreshold}). Gate relay opened.`;
  pipeline.value = [
    { label: '1. Attempt Token', status: 'pass', detail: 'Consumed' },
    { label: '2. Credential Check', status: 'pass', detail: `${credType.value} active` },
    { label: '3. Person Status', status: 'pass', detail: 'Active' },
    { label: '4. Access Rule', status: 'pass', detail: 'Within schedule' },
    { label: '5. Anti-Passback', status: 'pass', detail: `${direction.value} allowed` },
    { label: '6. 1:1 Face Match', status: 'pass', detail: `Distance ${score} <= ${props.strictThreshold}` },
    { label: '7. DB Log & Broadcast', status: 'pass', detail: 'Presence updated & AccessLogged sent' },
  ];
  emit('commitDecision', {
    gate: activeGate.value,
    direction: direction.value,
    credentialType: credType.value,
    account,
    visitor: null,
    decision: 'GRANTED',
    faceScore: score,
    reason: 'FACE_MATCHED',
  });
};

const confirmOverride = () => {
  if (!matchedAccount.value || overrideReason.value.trim().length < 5) return;
  const reason = overrideReason.value.trim();
  overrideOpen.value = false;
  phase.value = 'OVERRIDE';
  message.value = `Guard override approved: ${reason}`;
  pipeline.value = pipeline.value.map((s, idx) =>
    idx === 6 ? { ...s, status: 'pass', detail: 'OVERRIDE logged & Presence updated' } : s
  );
  emit('commitDecision', {
    gate: activeGate.value,
    direction: direction.value,
    credentialType: credType.value,
    account: matchedAccount.value,
    visitor: null,
    decision: 'OVERRIDE',
    faceScore: null,
    reason,
  });
};

const selectPreset = (type: CredentialType, value: string) => {
  credType.value = type;
  codeInput.value = value;
  handleStep1Scan(value, type);
};
</script>

<template>
  <div class="min-h-screen flex flex-col bg-[var(--bg)] text-[var(--text)]">
    <!-- Kiosk Header -->
    <header class="h-[68px] border-b border-[var(--border)] bg-[var(--surface)] px-6 flex items-center justify-between gap-4">
      <div class="flex items-center gap-3 sm:gap-4">
        <div class="flex items-center gap-2.5">
          <div class="h-9 w-9 rounded-full bg-white p-0.5 border border-[var(--border)] shrink-0 overflow-hidden">
            <img
              :src="ASSETS.universityCrest"
              alt="University of Cabuyao official seal"
              referrerPolicy="no-referrer"
              class="h-full w-full object-contain"
            />
          </div>
          <span class="text-lg font-extrabold whitespace-nowrap">
            <span class="text-[var(--brand-500)]">P</span>innaCle Gate
          </span>
        </div>
        <span class="text-[var(--text-muted)]">|</span>
        <select
          v-model="selectedGateId"
          aria-label="Select gate terminal"
          class="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-sm font-bold text-[var(--brand-300)]"
          @change="resetTerminal()"
        >
          <option v-for="g in gates" :key="g.id" :value="g.id">
            {{ g.name }}
          </option>
        </select>
        <div class="flex rounded-full border border-[var(--border)] bg-[var(--surface-2)] p-0.5">
          <button
            v-for="dir in (['IN', 'OUT'] as Direction[])"
            :key="dir"
            type="button"
            :class="[
              'rounded-full px-3.5 py-1 text-xs font-bold transition-colors cursor-pointer',
              direction === dir
                ? 'bg-[var(--brand-500)] text-white'
                : 'text-[var(--text-muted)] hover:text-[var(--text)]',
            ]"
            @click="direction = dir; resetTerminal()"
          >
            {{ dir }}
          </button>
        </div>
      </div>

      <div class="flex items-center gap-4">
        <span class="font-mono-tabular text-sm font-semibold text-[var(--text)]">{{ clock }}</span>
        <span class="text-xs font-bold text-[var(--success)]">Online</span>
        <button
          type="button"
          class="rounded-full border border-[var(--border)] bg-[var(--surface-2)] hover:bg-[var(--surface)] px-4 py-1.5 text-xs font-semibold text-[var(--text)] cursor-pointer"
          @click="emit('exitTerminal')"
        >
          Back to Dashboard
        </button>
      </div>
    </header>

    <!-- Main Kiosk Stage + 7-Step Pipeline Visual -->
    <main class="flex-1 p-6 max-w-6xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div class="lg:col-span-8 space-y-5">
        <!-- Step 1: Credential Scan -->
        <div
          v-if="phase === 'IDLE'"
          class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8 text-center space-y-6"
        >
          <div class="flex flex-col items-center gap-3">
            <div class="h-16 w-16 rounded-full bg-white p-1 border border-[var(--border)] shadow-sm overflow-hidden">
              <img
                :src="ASSETS.universityCrest"
                alt="University of Cabuyao official seal"
                referrerPolicy="no-referrer"
                class="h-full w-full object-contain"
              />
            </div>
            <div>
              <p class="text-xs font-bold uppercase tracking-[0.2em] text-[var(--brand-300)]">
                Step 1 · Credential Authentication
              </p>
              <h1 class="mt-1.5 text-2xl font-extrabold text-[var(--text)]">
                Tap RFID Card, Scan Barcode, or Present QR Pass
              </h1>
              <p class="mt-1 text-sm text-[var(--text-muted)]">
                {{ activeGate.name }} · {{ direction === 'IN' ? 'Campus Entry Lane' : 'Campus Exit Lane' }}
              </p>
            </div>
          </div>

          <div class="flex justify-center gap-2">
            <button
              v-for="type in (['BARCODE', 'RFID', 'QR'] as CredentialType[])"
              :key="type"
              type="button"
              :class="[
                'rounded-full px-5 py-2 text-xs font-bold transition-colors cursor-pointer',
                credType === type
                  ? 'bg-[var(--brand-500)] text-white'
                  : 'border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-muted)]',
              ]"
              @click="credType = type"
            >
              {{ type }}
            </button>
          </div>

          <form class="max-w-md mx-auto flex gap-2" @submit.prevent="handleStep1Scan()">
            <input
              v-model="codeInput"
              type="text"
              placeholder="Scan or type credential value..."
              class="flex-1 rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-4 py-2.5 text-sm font-mono-tabular text-[var(--text)] focus:border-[var(--brand-500)] focus:outline-none"
            />
            <button
              type="submit"
              class="rounded-full bg-[var(--brand-500)] hover:bg-[var(--brand-600)] px-6 py-2.5 text-xs font-bold uppercase tracking-widest text-white cursor-pointer"
            >
              Scan
            </button>
          </form>

          <div class="border-t border-[var(--border)] pt-5 space-y-2">
            <p class="text-xs text-[var(--text-muted)]">Interactive Thesis Demo Presets</p>
            <div class="flex flex-wrap justify-center gap-2">
              <button
                type="button"
                class="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] hover:border-[var(--brand-500)] px-3 py-1.5 text-xs font-semibold cursor-pointer"
                @click="selectPreset('BARCODE', '2302510')"
              >
                Student Barcode (2302510)
              </button>
              <button
                type="button"
                class="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] hover:border-[var(--danger)] px-3 py-1.5 text-xs font-semibold cursor-pointer"
                @click="selectPreset('RFID', 'RFID-FAC104')"
              >
                Suspended Faculty (FAC104)
              </button>
              <button
                v-if="visitors[0]"
                type="button"
                class="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] hover:border-[var(--brand-500)] px-3 py-1.5 text-xs font-semibold cursor-pointer"
                @click="selectPreset('QR', visitors[0].qrToken)"
              >
                Visitor QR ({{ visitors[0].fullName }})
              </button>
            </div>
          </div>
        </div>

        <!-- Step 2: 1:1 Face Verification -->
        <div
          v-if="(phase === 'CREDENTIAL_OK' || phase === 'RETRY') && matchedAccount"
          class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-6 space-y-5"
        >
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p class="text-xs font-bold uppercase tracking-widest text-[var(--brand-300)]">
                Step 2 · 1:1 Facial Verification
              </p>
              <h2 class="text-2xl font-extrabold text-[var(--text)]">
                {{ matchedAccount.fullName }}
              </h2>
              <p class="text-xs text-[var(--text-muted)]">
                {{ matchedAccount.displayId }} · {{ matchedAccount.department }} · Enrolled samples:
                <span class="tabular-nums">{{ matchedAccount.faceSamples }}</span>
              </p>
            </div>
            <span class="text-xs font-bold text-[var(--brand-300)]">
              Blink Liveness: Ready
            </span>
          </div>

          <div
            v-if="phase === 'RETRY'"
            class="rounded-[var(--radius-input)] border border-[var(--warning)] bg-[var(--warning)]/15 p-3 text-xs font-semibold text-[var(--warning)]"
          >
            {{ message }}
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
            <div class="relative rounded-[var(--radius-card)] overflow-hidden border border-[var(--brand-500)] bg-[var(--surface-2)] aspect-square max-h-64 mx-auto w-full">
              <img
                :src="probeType === 'genuine' ? ASSETS.studentFace : ASSETS.impostorFace"
                alt="Live gate camera face probe"
                referrerPolicy="no-referrer"
                class="h-full w-full object-cover"
              />
              <div class="absolute inset-x-3 bottom-3 rounded-[var(--radius-input)] bg-black/75 px-3 py-1.5 text-[11px] font-mono-tabular text-white flex justify-between">
                <span>128-D Vector Extracted</span>
                <span>EAR: 0.28</span>
              </div>
            </div>

            <div class="space-y-2.5 text-left">
              <p class="text-xs font-semibold text-[var(--text-muted)]">
                Simulate 1:1 Face Probe Outcome
              </p>
              <button
                type="button"
                class="w-full rounded-full bg-[var(--brand-500)] hover:bg-[var(--brand-600)] px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-white cursor-pointer"
                @click="runStep2Decision('match')"
              >
                Genuine Student Match (0.28)
              </button>
              <button
                type="button"
                class="w-full rounded-full border border-[var(--warning)] bg-[var(--surface-2)] hover:bg-[var(--warning)]/15 px-4 py-2 text-xs font-bold text-[var(--warning)] cursor-pointer"
                @click="runStep2Decision('retry')"
              >
                Grey-Zone Retry (0.52)
              </button>
              <button
                type="button"
                class="w-full rounded-full border border-[var(--danger)] bg-[var(--surface-2)] hover:bg-[var(--danger)]/15 px-4 py-2 text-xs font-bold text-[var(--danger)] cursor-pointer"
                @click="runStep2Decision('mismatch')"
              >
                Impostor Mismatch (0.84)
              </button>
              <button
                type="button"
                class="w-full rounded-full border border-[var(--border)] bg-[var(--surface-2)] hover:bg-[var(--surface)] px-4 py-2 text-xs font-semibold text-[var(--text-muted)] cursor-pointer"
                @click="runStep2Decision('outside_hours')"
              >
                Simulate Outside Access Hours
              </button>
            </div>
          </div>

          <div class="flex justify-between items-center pt-2 border-t border-[var(--border)]">
            <button
              type="button"
              class="text-xs font-semibold text-[var(--link)] hover:underline cursor-pointer"
              @click="overrideOpen = true"
            >
              Guard Manual Override
            </button>
            <button
              type="button"
              class="rounded-full border border-[var(--border)] px-4 py-1.5 text-xs font-semibold text-[var(--text-muted)] cursor-pointer"
              @click="resetTerminal()"
            >
              Cancel Scan
            </button>
          </div>
        </div>

        <!-- Decision Output Panel -->
        <div
          v-if="phase === 'GRANTED' || phase === 'OVERRIDE' || phase === 'DENIED'"
          class="rounded-[var(--radius-card)] p-10 text-center text-white space-y-3"
          :style="{
            backgroundColor:
              phase === 'GRANTED'
                ? 'var(--success)'
                : phase === 'OVERRIDE'
                  ? 'var(--brand-600)'
                  : 'var(--danger)',
          }"
        >
          <p class="text-xs font-bold uppercase tracking-[0.25em] opacity-90">
            Gate Relay: {{ phase === 'DENIED' ? 'LOCKED' : 'OPENED (Simulated 4s)' }}
          </p>
          <h2 class="text-4xl font-extrabold uppercase tracking-wider">{{ phase }}</h2>
          <p class="text-xl font-bold">
            {{
              matchedAccount
                ? `${matchedAccount.fullName} (${matchedAccount.displayId})`
                : matchedVisitor
                  ? `${matchedVisitor.fullName} (Visitor)`
                  : 'Unrecognized Credential'
            }}
          </p>
          <p class="text-sm font-medium opacity-95">{{ message }}</p>
          <p v-if="faceScore !== null" class="font-mono-tabular text-xs opacity-90">
            Euclidean distance score: {{ faceScore }}
          </p>
          <div class="pt-4 flex justify-center gap-3">
            <button
              type="button"
              class="rounded-full bg-[var(--surface)] px-6 py-2.5 text-xs font-bold uppercase tracking-wider text-[var(--text)] cursor-pointer"
              @click="resetTerminal()"
            >
              Next Person
            </button>
            <button
              v-if="phase === 'DENIED' && matchedAccount"
              type="button"
              class="rounded-full border border-white/60 px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-white cursor-pointer"
              @click="overrideOpen = true"
            >
              Guard Override
            </button>
          </div>
        </div>
      </div>

      <!-- Right Panel: Institutional Banner + Live 7-Step Decision Pipeline -->
      <aside class="lg:col-span-4 space-y-4">
        <div class="rounded-[var(--radius-card)] border border-[var(--border)] bg-white overflow-hidden shadow-sm">
          <img
            :src="ASSETS.universityBanner"
            alt="University of Cabuyao — Pamantasan ng Cabuyao"
            referrerPolicy="no-referrer"
            class="w-full h-auto object-contain block"
          />
        </div>
        <div class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
          <div>
            <h3 class="text-sm font-bold text-[var(--brand-300)]">
              AccessDecisionService Pipeline
            </h3>
            <p class="text-xs text-[var(--text-muted)]">
              Server execution order &amp; anti-passback state
            </p>
          </div>
          <div class="space-y-2.5">
            <div
              v-for="step in pipeline"
              :key="step.label"
              class="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] p-3 flex items-start justify-between gap-3"
            >
              <div>
                <p class="text-xs font-bold text-[var(--text)]">{{ step.label }}</p>
                <p class="text-[11px] text-[var(--text-muted)]">{{ step.detail }}</p>
              </div>
              <span
                :class="[
                  'text-[11px] font-bold uppercase shrink-0',
                  step.status === 'pass'
                    ? 'text-[var(--success)]'
                    : step.status === 'fail'
                      ? 'text-[var(--danger)]'
                      : 'text-[var(--text-muted)]',
                ]"
              >
                {{ step.status }}
              </span>
            </div>
          </div>
        </div>
      </aside>
    </main>

    <!-- Guard Override Modal -->
    <div
      v-if="overrideOpen"
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
    >
      <form
        class="w-full max-w-md rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-6 space-y-4"
        @submit.prevent="confirmOverride"
      >
        <h3 class="text-base font-bold text-[var(--brand-300)]">Manual Guard Override</h3>
        <p class="text-xs text-[var(--text-muted)]">
          Logged to <span class="font-mono-tabular">access_logs</span> and
          <span class="font-mono-tabular">activity_log</span> with your staff ID.
        </p>
        <input
          v-model="overrideReason"
          type="text"
          placeholder="Mandatory reason (e.g. Verified physical ID manually)"
          class="w-full rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3.5 py-2.5 text-sm text-[var(--text)]"
          required
        />
        <div class="flex justify-end gap-2">
          <button
            type="button"
            class="rounded-full border border-[var(--border)] px-4 py-2 text-xs font-semibold text-[var(--text-muted)] cursor-pointer"
            @click="overrideOpen = false"
          >
            Cancel
          </button>
          <button
            type="submit"
            class="rounded-full bg-[var(--brand-500)] px-5 py-2 text-xs font-bold uppercase tracking-wider text-white cursor-pointer"
          >
            Approve Override
          </button>
        </div>
      </form>
    </div>
  </div>
</template>
