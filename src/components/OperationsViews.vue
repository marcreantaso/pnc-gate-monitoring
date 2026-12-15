<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import {
  type AccessLogRecord,
  type AccessRuleRecord,
  type AlertRecord,
  ASSETS,
  type CredentialType,
  type DemoAccount,
  type GateInfo,
  type NavSection,
  type VisitorRecord,
} from '../types';

const props = defineProps<{
  section: Exclude<NavSection, 'dashboard'>;
  currentUser: DemoAccount;
  accounts: DemoAccount[];
  gates: GateInfo[];
  logs: AccessLogRecord[];
  alerts: AlertRecord[];
  visitors: VisitorRecord[];
  rules: AccessRuleRecord[];
  strictThreshold: number;
  looseThreshold: number;
}>();

const emit = defineEmits<{
  toggleCredential: [userId: number, credId: number];
  issueCredential: [userId: number, type: CredentialType, value: string];
  recordConsent: [userId: number];
  enrollSample: [userId: number];
  createVisitor: [payload: Omit<VisitorRecord, 'id' | 'qrToken' | 'status'>];
  resolveAlert: [id: number, note: string];
  updateThresholds: [strict: number, loose: number];
  toggleRule: [ruleId: number];
  openTerminal: [];
}>();

/* Live Monitor filters */
const gateFilter = ref('');
const dirFilter = ref('');
const decFilter = ref('');
const filteredMonitorLogs = computed(() =>
  props.logs.filter((l) => {
    if (gateFilter.value && String(l.gateId) !== gateFilter.value) return false;
    if (dirFilter.value && l.direction !== dirFilter.value) return false;
    if (decFilter.value && l.decision !== decFilter.value) return false;
    return true;
  })
);

/* Entry Logs search */
const logSearch = ref('');
const filteredEntryLogs = computed(() => {
  const q = logSearch.value.trim().toLowerCase();
  if (!q) return props.logs;
  return props.logs.filter(
    (l) =>
      l.personName.toLowerCase().includes(q) ||
      l.displayId.toLowerCase().includes(q) ||
      l.reason.toLowerCase().includes(q)
  );
});

/* Users & Enrollment */
const selectedUserId = ref<number>(4);
const selectedAccount = computed(
  () => props.accounts.find((a) => a.id === selectedUserId.value) ?? props.accounts[0]
);
const newCredType = ref<CredentialType>('BARCODE');
const newCredValue = ref('');

const handleIssueCredSubmit = () => {
  const target = selectedAccount.value;
  if (!target) return;
  const val =
    newCredType.value === 'QR' && !newCredValue.value.trim()
      ? `PNC-U${target.id}-${Math.random().toString(36).slice(2, 10).toUpperCase()}`
      : newCredValue.value.trim();
  if (!val) return;
  emit('issueCredential', target.id, newCredType.value, val);
  newCredValue.value = '';
};

/* Visitors */
const createVisitorOpen = ref(false);
const activePass = ref<VisitorRecord | null>(null);
const vFullName = ref('');
const vContactNo = ref('');
const vIdPresented = ref('');
const vPurpose = ref('');

const handleVisitorSubmit = () => {
  emit('createVisitor', {
    fullName: vFullName.value,
    contactNo: vContactNo.value,
    idPresented: vIdPresented.value,
    purpose: vPurpose.value,
    validFrom: 'Now',
    validUntil: 'Today 06:00 PM',
  });
  vFullName.value = '';
  vContactNo.value = '';
  vIdPresented.value = '';
  vPurpose.value = '';
  createVisitorOpen.value = false;
};

const printPass = () => {
  window.print();
};

/* Alerts */
const resolvingAlertId = ref<number | null>(null);
const resolveNote = ref('');

const handleResolveSubmit = () => {
  if (resolvingAlertId.value === null || resolveNote.value.trim().length < 3) return;
  emit('resolveAlert', resolvingAlertId.value, resolveNote.value.trim());
  resolvingAlertId.value = null;
};

/* Reports CSV */
const exportCsv = () => {
  const header = 'Time,ID,Name,Gate,Direction,Method,FaceScore,Decision,Reason';
  const rows = props.logs.map((l) =>
    [
      l.scannedAt,
      l.displayId,
      `"${l.personName}"`,
      l.gateName,
      l.direction,
      l.credentialType,
      l.faceScore ?? '',
      l.decision,
      l.reason,
    ].join(',')
  );
  const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'campus-gate-access-report.csv';
  link.click();
  URL.revokeObjectURL(url);
};

/* Gates & Settings */
const strictVal = ref(String(props.strictThreshold));
const looseVal = ref(String(props.looseThreshold));
const thresholdSaved = ref(false);

watch(
  () => [props.strictThreshold, props.looseThreshold],
  ([s, l]) => {
    strictVal.value = String(s);
    looseVal.value = String(l);
  }
);

const handleSaveThresholds = () => {
  emit('updateThresholds', Number(strictVal.value) || 0.45, Number(looseVal.value) || 0.6);
  thresholdSaved.value = true;
  window.setTimeout(() => {
    thresholdSaved.value = false;
  }, 2000);
};

/* Student My Access */
const myLogs = computed(() =>
  props.logs.filter((l) => l.displayId === props.currentUser.displayId)
);
</script>

<template>
  <!-- LIVE MONITOR -->
  <div v-if="section === 'live-monitor'" class="space-y-5">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="text-xl font-bold text-[var(--brand-300)]">Live Gate Monitor</h1>
        <p class="text-sm text-[var(--text-muted)]">
          Streaming campus entry and exit events over Laravel Reverb WebSockets.
        </p>
      </div>
      <span class="text-xs font-bold uppercase text-[var(--success)]">Channel Connected</span>
    </div>

    <div class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
      <select
        v-model="gateFilter"
        class="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)]"
      >
        <option value="">All Gates</option>
        <option v-for="g in gates" :key="g.id" :value="String(g.id)">{{ g.name }}</option>
      </select>
      <select
        v-model="dirFilter"
        class="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)]"
      >
        <option value="">All Directions</option>
        <option value="IN">IN</option>
        <option value="OUT">OUT</option>
      </select>
      <select
        v-model="decFilter"
        class="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)]"
      >
        <option value="">All Decisions</option>
        <option value="GRANTED">GRANTED</option>
        <option value="DENIED">DENIED</option>
        <option value="OVERRIDE">OVERRIDE</option>
      </select>
    </div>

    <div class="overflow-x-auto rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)]">
      <table class="w-full text-left text-sm border-collapse">
        <thead class="border-b border-[var(--border)] bg-[var(--surface-2)] text-xs uppercase text-[var(--text-muted)]">
          <tr>
            <th class="px-4 py-3">Time</th>
            <th class="px-4 py-3">Person</th>
            <th class="px-4 py-3">Gate / Dir</th>
            <th class="px-4 py-3">Method</th>
            <th class="px-4 py-3">Reason</th>
            <th class="px-4 py-3 text-right">Decision</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="row in filteredMonitorLogs"
            :key="row.id"
            :class="['border-b border-[var(--border)] last:border-none', row.decision === 'DENIED' ? 'bg-[var(--danger)]/15' : '']"
          >
            <td class="px-4 py-3 font-mono-tabular text-xs text-[var(--text-muted)]">{{ row.scannedAt }}</td>
            <td class="px-4 py-3 font-semibold">
              {{ row.personName }}
              <span class="text-xs font-mono-tabular text-[var(--text-muted)]">({{ row.displayId }})</span>
            </td>
            <td class="px-4 py-3 text-xs">{{ row.gateName }} · {{ row.direction }}</td>
            <td class="px-4 py-3 font-mono-tabular text-xs text-[var(--text-muted)]">{{ row.credentialType }}</td>
            <td class="px-4 py-3 text-xs text-[var(--text-muted)]">{{ row.reason }}</td>
            <td class="px-4 py-3 text-right text-xs font-bold uppercase">
              <span
                :class="
                  row.decision === 'GRANTED'
                    ? 'text-[var(--success)]'
                    : row.decision === 'OVERRIDE'
                      ? 'text-[var(--brand-300)]'
                      : 'text-[var(--danger)]'
                "
              >
                {{ row.decision }}
              </span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>

  <!-- ENTRY LOGS -->
  <div v-else-if="section === 'entry-logs'" class="space-y-5">
    <div>
      <h1 class="text-xl font-bold text-[var(--brand-300)]">Entry &amp; Exit Logs</h1>
      <p class="text-sm text-[var(--text-muted)]">
        Indexed transaction history across <span class="font-mono-tabular">access_logs</span>.
      </p>
    </div>
    <div class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-4">
      <input
        v-model="logSearch"
        type="text"
        placeholder="Search by ID number, person name, or reason..."
        class="w-full rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-4 py-2.5 text-sm text-[var(--text)]"
      />
    </div>
    <div class="overflow-x-auto rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)]">
      <table class="w-full text-left text-sm border-collapse">
        <thead class="border-b border-[var(--border)] bg-[var(--surface-2)] text-xs uppercase text-[var(--text-muted)]">
          <tr>
            <th class="px-4 py-3">Time</th>
            <th class="px-4 py-3">ID</th>
            <th class="px-4 py-3">Name</th>
            <th class="px-4 py-3">Gate</th>
            <th class="px-4 py-3">Method</th>
            <th class="px-4 py-3 text-right">Face Score</th>
            <th class="px-4 py-3 text-right">Decision</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in filteredEntryLogs" :key="row.id" class="border-b border-[var(--border)] last:border-none">
            <td class="px-4 py-3 font-mono-tabular text-xs text-[var(--text-muted)]">{{ row.scannedAt }}</td>
            <td class="px-4 py-3 font-mono-tabular text-xs">{{ row.displayId }}</td>
            <td class="px-4 py-3 font-semibold">{{ row.personName }}</td>
            <td class="px-4 py-3 text-xs">{{ row.gateName }} · {{ row.direction }}</td>
            <td class="px-4 py-3 font-mono-tabular text-xs">{{ row.credentialType }}</td>
            <td class="px-4 py-3 text-right font-mono-tabular text-xs">
              {{ row.faceScore !== null ? row.faceScore.toFixed(4) : '—' }}
            </td>
            <td class="px-4 py-3 text-right text-xs font-bold uppercase">
              <span
                :class="
                  row.decision === 'GRANTED'
                    ? 'text-[var(--success)]'
                    : row.decision === 'OVERRIDE'
                      ? 'text-[var(--brand-300)]'
                      : 'text-[var(--danger)]'
                "
              >
                {{ row.decision }}
              </span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>

  <!-- USERS & BIOMETRIC ENROLLMENT -->
  <div v-else-if="section === 'users'" class="space-y-5">
    <div>
      <h1 class="text-xl font-bold text-[var(--brand-300)]">Users &amp; Biometric Enrollment</h1>
      <p class="text-sm text-[var(--text-muted)]">
        Manage credentials, RA 10173 privacy consent, and encrypted 128-D face samples.
      </p>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      <div class="lg:col-span-5 rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
        <button
          v-for="acc in accounts"
          :key="acc.id"
          type="button"
          :class="[
            'w-full text-left px-4 py-3.5 border-b border-[var(--border)] last:border-none flex items-center justify-between transition-colors cursor-pointer',
            selectedAccount.id === acc.id ? 'bg-[var(--brand-900)]' : 'hover:bg-[var(--surface-2)]',
          ]"
          @click="selectedUserId = acc.id"
        >
          <div>
            <p class="text-sm font-bold text-[var(--text)]">{{ acc.fullName }}</p>
            <p class="text-xs text-[var(--text-muted)] font-mono-tabular">
              {{ acc.displayId }} · {{ acc.userType }}
            </p>
          </div>
          <span
            :class="[
              'text-xs font-bold uppercase',
              acc.status === 'active' ? 'text-[var(--success)]' : 'text-[var(--danger)]',
            ]"
          >
            {{ acc.status }}
          </span>
        </button>
      </div>

      <div class="lg:col-span-7 space-y-4">
        <div class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
          <div class="flex items-center justify-between">
            <div>
              <h2 class="text-lg font-bold text-[var(--brand-300)]">{{ selectedAccount.fullName }}</h2>
              <p class="text-xs text-[var(--text-muted)]">
                {{ selectedAccount.displayId }} · {{ selectedAccount.department }}
              </p>
            </div>
            <span class="text-xs font-bold uppercase text-[var(--text-muted)]">
              {{ selectedAccount.isInside ? 'Inside Campus' : 'Outside' }}
            </span>
          </div>

          <div class="border-t border-[var(--border)] pt-4 space-y-3">
            <h3 class="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Issued Credentials
            </h3>
            <div class="space-y-2">
              <div
                v-for="cred in selectedAccount.credentials"
                :key="cred.id"
                class="flex items-center justify-between rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-xs"
              >
                <div>
                  <span class="font-bold text-[var(--brand-300)]">{{ cred.type }}</span>
                  <span class="font-mono-tabular text-[var(--text)] ml-1.5">{{ cred.value }}</span>
                </div>
                <button
                  type="button"
                  :class="['font-bold cursor-pointer', cred.active ? 'text-[var(--danger)]' : 'text-[var(--success)]']"
                  @click="emit('toggleCredential', selectedAccount.id, cred.id)"
                >
                  {{ cred.active ? 'Deactivate' : 'Reactivate' }}
                </button>
              </div>
            </div>

            <form class="flex flex-wrap gap-2" @submit.prevent="handleIssueCredSubmit">
              <select
                v-model="newCredType"
                class="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-xs text-[var(--text)]"
              >
                <option value="BARCODE">BARCODE</option>
                <option value="RFID">RFID</option>
                <option value="QR">QR</option>
              </select>
              <input
                v-model="newCredValue"
                type="text"
                placeholder="Card code or blank for QR"
                class="flex-1 rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-xs text-[var(--text)]"
              />
              <button
                type="submit"
                class="rounded-full bg-[var(--brand-500)] px-4 py-2 text-xs font-bold uppercase text-white cursor-pointer"
              >
                Issue
              </button>
            </form>
          </div>

          <div class="border-t border-[var(--border)] pt-4 space-y-3">
            <div class="flex items-center justify-between">
              <h3 class="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Face Embeddings (Encrypted at Rest)
              </h3>
              <span :class="['text-xs font-bold', selectedAccount.consented ? 'text-[var(--success)]' : 'text-[var(--warning)]']">
                {{ selectedAccount.consented ? 'RA 10173 Consent Recorded' : 'Consent Required' }}
              </span>
            </div>

            <button
              v-if="!selectedAccount.consented"
              type="button"
              class="rounded-full bg-[var(--brand-500)] px-5 py-2 text-xs font-bold uppercase text-white cursor-pointer"
              @click="emit('recordConsent', selectedAccount.id)"
            >
              Record Biometric Consent
            </button>
            <div v-else class="flex items-center gap-4">
              <img
                :src="ASSETS.studentFace"
                alt="Enrollment camera preview"
                referrerPolicy="no-referrer"
                class="h-20 w-20 rounded-[var(--radius-input)] object-cover border border-[var(--border)]"
              />
              <div class="space-y-2">
                <p class="text-sm font-semibold text-[var(--text)] tabular-nums">
                  Enrolled Samples: {{ selectedAccount.faceSamples }} / 5
                </p>
                <button
                  type="button"
                  :disabled="selectedAccount.faceSamples >= 5"
                  class="rounded-full border border-[var(--brand-500)] bg-[var(--brand-900)] px-4 py-1.5 text-xs font-bold text-[var(--brand-300)] disabled:opacity-40 cursor-pointer"
                  @click="emit('enrollSample', selectedAccount.id)"
                >
                  Capture &amp; Encrypt Sample
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>

  <!-- VISITORS & QR PASS -->
  <div v-else-if="section === 'visitors'" class="space-y-5">
    <div class="flex items-center justify-between gap-4">
      <div>
        <h1 class="text-xl font-bold text-[var(--brand-300)]">Visitors &amp; QR Passes</h1>
        <p class="text-sm text-[var(--text-muted)]">
          Pre-register campus visitors with single-cycle signed QR passes.
        </p>
      </div>
      <button
        type="button"
        class="rounded-full bg-[var(--brand-500)] px-5 py-2 text-xs font-bold uppercase tracking-wider text-white cursor-pointer"
        @click="createVisitorOpen = true"
      >
        Pre-Register Visitor
      </button>
    </div>

    <div class="overflow-x-auto rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)]">
      <table class="w-full text-left text-sm border-collapse">
        <thead class="border-b border-[var(--border)] bg-[var(--surface-2)] text-xs uppercase text-[var(--text-muted)]">
          <tr>
            <th class="px-4 py-3">Visitor</th>
            <th class="px-4 py-3">Purpose</th>
            <th class="px-4 py-3">Valid Window</th>
            <th class="px-4 py-3">Status</th>
            <th class="px-4 py-3 text-right">Pass</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="v in visitors" :key="v.id" class="border-b border-[var(--border)] last:border-none">
            <td class="px-4 py-3 font-semibold">{{ v.fullName }}</td>
            <td class="px-4 py-3 text-xs text-[var(--text-muted)]">{{ v.purpose }}</td>
            <td class="px-4 py-3 text-xs font-mono-tabular">{{ v.validFrom }} – {{ v.validUntil }}</td>
            <td class="px-4 py-3 text-xs font-bold uppercase text-[var(--brand-300)]">{{ v.status }}</td>
            <td class="px-4 py-3 text-right">
              <button
                type="button"
                class="rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-4 py-1 text-xs font-semibold cursor-pointer"
                @click="activePass = v"
              >
                View QR Pass
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div v-if="createVisitorOpen" class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <form
        class="w-full max-w-md rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-6 space-y-3"
        @submit.prevent="handleVisitorSubmit"
      >
        <h3 class="text-base font-bold text-[var(--brand-300)]">Pre-Register Visitor</h3>
        <input
          v-model="vFullName"
          placeholder="Visitor Full Name"
          class="w-full rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm"
          required
        />
        <input
          v-model="vContactNo"
          placeholder="Contact Number"
          class="w-full rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm"
          required
        />
        <input
          v-model="vIdPresented"
          placeholder="Valid ID Presented"
          class="w-full rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm"
          required
        />
        <input
          v-model="vPurpose"
          placeholder="Purpose of Visit"
          class="w-full rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm"
          required
        />
        <div class="flex justify-end gap-2 pt-2">
          <button
            type="button"
            class="rounded-full border border-[var(--border)] px-4 py-2 text-xs font-semibold cursor-pointer"
            @click="createVisitorOpen = false"
          >
            Cancel
          </button>
          <button
            type="submit"
            class="rounded-full bg-[var(--brand-500)] px-5 py-2 text-xs font-bold uppercase text-white cursor-pointer"
          >
            Issue Pass
          </button>
        </div>
      </form>
    </div>

    <div v-if="activePass" class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div class="w-full max-w-sm rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-6 text-center space-y-4">
        <h3 class="text-base font-bold text-[var(--brand-300)]">Printable Visitor QR Pass</h3>
        <div class="mx-auto inline-block rounded-[var(--radius-input)] bg-white p-4">
          <svg viewBox="0 0 100 100" class="h-36 w-36" aria-label="Visitor QR Pass">
            <rect x="8" y="8" width="24" height="24" fill="#052e1a" />
            <rect x="13" y="13" width="14" height="14" fill="#fff" />
            <rect x="17" y="17" width="6" height="6" fill="#052e1a" />
            <rect x="68" y="8" width="24" height="24" fill="#052e1a" />
            <rect x="73" y="13" width="14" height="14" fill="#fff" />
            <rect x="77" y="17" width="6" height="6" fill="#052e1a" />
            <rect x="8" y="68" width="24" height="24" fill="#052e1a" />
            <rect x="13" y="73" width="14" height="14" fill="#fff" />
            <rect x="17" y="77" width="6" height="6" fill="#052e1a" />
            <rect x="40" y="14" width="18" height="8" fill="#0b8a57" />
            <rect x="40" y="38" width="20" height="20" fill="#052e1a" />
            <rect x="68" y="42" width="20" height="12" fill="#0b8a57" />
            <rect x="44" y="68" width="16" height="20" fill="#052e1a" />
            <rect x="68" y="68" width="22" height="22" fill="#0b8a57" />
          </svg>
        </div>
        <div>
          <p class="font-bold text-[var(--text)]">{{ activePass.fullName }}</p>
          <p class="text-xs text-[var(--text-muted)]">{{ activePass.purpose }}</p>
          <p class="mt-1 font-mono-tabular text-[11px] text-[var(--brand-300)] break-all">
            {{ activePass.qrToken }}
          </p>
        </div>
        <div class="flex justify-center gap-2 pt-1">
          <button
            type="button"
            class="rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-5 py-2 text-xs font-bold uppercase text-[var(--text)] cursor-pointer"
            @click="printPass"
          >
            Print Pass
          </button>
          <button
            type="button"
            class="rounded-full bg-[var(--brand-500)] px-6 py-2 text-xs font-bold uppercase text-white cursor-pointer"
            @click="activePass = null"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  </div>

  <!-- ALERTS -->
  <div v-else-if="section === 'alerts'" class="space-y-5">
    <div>
      <h1 class="text-xl font-bold text-[var(--brand-300)]">Security Alerts</h1>
      <p class="text-sm text-[var(--text-muted)]">
        Denied access attempts, anti-passback triggers, and guard resolutions.
      </p>
    </div>

    <div class="overflow-x-auto rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)]">
      <table class="w-full text-left text-sm border-collapse">
        <thead class="border-b border-[var(--border)] bg-[var(--surface-2)] text-xs uppercase text-[var(--text-muted)]">
          <tr>
            <th class="px-4 py-3">Time</th>
            <th class="px-4 py-3">Alert</th>
            <th class="px-4 py-3">Subject / Gate</th>
            <th class="px-4 py-3">Severity</th>
            <th class="px-4 py-3 text-right">Action</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="a in alerts" :key="a.id" class="border-b border-[var(--border)] last:border-none">
            <td class="px-4 py-3 font-mono-tabular text-xs text-[var(--text-muted)]">{{ a.createdAt }}</td>
            <td class="px-4 py-3 font-bold text-xs">{{ a.type }}</td>
            <td class="px-4 py-3 text-xs">{{ a.personName }} · {{ a.gateName }}</td>
            <td class="px-4 py-3 text-xs font-bold uppercase">
              <span
                :class="
                  a.severity === 'high'
                    ? 'text-[var(--danger)]'
                    : a.severity === 'medium'
                      ? 'text-[var(--warning)]'
                      : 'text-[var(--text-muted)]'
                "
              >
                {{ a.severity }}
              </span>
            </td>
            <td class="px-4 py-3 text-right">
              <button
                v-if="a.status === 'open'"
                type="button"
                class="rounded-full bg-[var(--brand-500)] px-4 py-1 text-xs font-bold text-white cursor-pointer"
                @click="resolvingAlertId = a.id; resolveNote = ''"
              >
                Resolve
              </button>
              <span v-else class="text-xs text-[var(--success)]">{{ a.resolutionNote }}</span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div v-if="resolvingAlertId !== null" class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <form
        class="w-full max-w-md rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-6 space-y-4"
        @submit.prevent="handleResolveSubmit"
      >
        <h3 class="text-base font-bold text-[var(--brand-300)]">Resolve Security Alert</h3>
        <input
          v-model="resolveNote"
          placeholder="Resolution note (e.g. Checked ID at guard station)"
          class="w-full rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2.5 text-sm"
          required
        />
        <div class="flex justify-end gap-2">
          <button
            type="button"
            class="rounded-full border border-[var(--border)] px-4 py-2 text-xs font-semibold cursor-pointer"
            @click="resolvingAlertId = null"
          >
            Cancel
          </button>
          <button
            type="submit"
            class="rounded-full bg-[var(--brand-500)] px-5 py-2 text-xs font-bold uppercase text-white cursor-pointer"
          >
            Mark Resolved
          </button>
        </div>
      </form>
    </div>
  </div>

  <!-- REPORTS -->
  <div v-else-if="section === 'reports'" class="space-y-5">
    <div class="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 class="text-xl font-bold text-[var(--brand-300)]">Reports &amp; Thesis Metrics</h1>
        <p class="text-sm text-[var(--text-muted)]">
          Daily attendance summary, denial breakdown, and CSV export.
        </p>
      </div>
      <button
        type="button"
        class="rounded-full bg-[var(--brand-500)] px-5 py-2 text-xs font-bold uppercase tracking-wider text-white cursor-pointer"
        @click="exportCsv"
      >
        Export CSV
      </button>
    </div>

    <div class="grid grid-cols-2 sm:grid-cols-4 gap-4">
      <div class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5">
        <p class="text-xs text-[var(--text-muted)]">Logged Transactions</p>
        <p class="mt-2 text-2xl font-extrabold tabular-nums">{{ logs.length }}</p>
      </div>
      <div class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5">
        <p class="text-xs text-[var(--text-muted)]">Granted</p>
        <p class="mt-2 text-2xl font-extrabold tabular-nums text-[var(--success)]">
          {{ logs.filter((l) => l.decision === 'GRANTED').length }}
        </p>
      </div>
      <div class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5">
        <p class="text-xs text-[var(--text-muted)]">Denied</p>
        <p class="mt-2 text-2xl font-extrabold tabular-nums text-[var(--danger)]">
          {{ logs.filter((l) => l.decision === 'DENIED').length }}
        </p>
      </div>
      <div class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5">
        <p class="text-xs text-[var(--text-muted)]">Overrides</p>
        <p class="mt-2 text-2xl font-extrabold tabular-nums text-[var(--warning)]">
          {{ logs.filter((l) => l.decision === 'OVERRIDE').length }}
        </p>
      </div>
    </div>
  </div>

  <!-- GATES & SETTINGS -->
  <div v-else-if="section === 'gates' || section === 'settings'" class="space-y-6">
    <div class="flex items-center justify-between">
      <div>
        <h1 class="text-xl font-bold text-[var(--brand-300)]">Gates &amp; System Thresholds</h1>
        <p class="text-sm text-[var(--text-muted)]">
          Configure gate device tokens, face matching thresholds, and access schedules.
        </p>
      </div>
      <button
        type="button"
        class="rounded-full bg-[var(--brand-500)] px-5 py-2 text-xs font-bold uppercase text-white cursor-pointer"
        @click="emit('openTerminal')"
      >
        Open Terminal
      </button>
    </div>

    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
      <div
        v-for="g in gates"
        :key="g.id"
        class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5 space-y-2"
      >
        <div class="flex items-center justify-between">
          <h3 class="font-bold text-[var(--text)]">{{ g.name }}</h3>
          <span class="text-xs font-bold text-[var(--success)]">Online</span>
        </div>
        <p class="text-xs text-[var(--text-muted)]">{{ g.location }} · Mode: {{ g.directionMode }}</p>
        <p class="font-mono-tabular text-xs text-[var(--brand-300)]">
          Token: {{ g.tokenPreview }}
        </p>
      </div>
    </div>

    <form
      class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4"
      @submit.prevent="handleSaveThresholds"
    >
      <h2 class="text-base font-bold text-[var(--brand-300)]">1:1 Face Verification Thresholds</h2>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div class="space-y-1">
          <label class="text-xs font-semibold text-[var(--text-muted)]">Strict Match (face.strict)</label>
          <input
            v-model="strictVal"
            class="w-full rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm font-mono-tabular"
          />
        </div>
        <div class="space-y-1">
          <label class="text-xs font-semibold text-[var(--text-muted)]">Loose Retry (face.loose)</label>
          <input
            v-model="looseVal"
            class="w-full rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm font-mono-tabular"
          />
        </div>
      </div>
      <div class="flex items-center justify-between">
        <span class="text-xs text-[var(--success)]">{{ thresholdSaved ? 'Thresholds saved.' : '' }}</span>
        <button
          type="submit"
          class="rounded-full bg-[var(--brand-500)] px-5 py-2 text-xs font-bold uppercase text-white cursor-pointer"
        >
          Save Thresholds
        </button>
      </div>
    </form>

    <div class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
      <h2 class="text-base font-bold text-[var(--brand-300)]">Campus Access Rules</h2>
      <div
        v-for="r in rules"
        :key="r.id"
        class="flex items-center justify-between border-b border-[var(--border)] pb-2.5 last:border-none text-sm"
      >
        <div>
          <span class="font-bold uppercase">{{ r.userType }}</span>
          <span class="text-xs text-[var(--text-muted)] ml-1.5">
            · {{ r.daysLabel }} ({{ r.startTime }} – {{ r.endTime }})
          </span>
        </div>
        <button
          type="button"
          :class="[
            'rounded-full px-4 py-1 text-xs font-bold cursor-pointer',
            r.active ? 'bg-[var(--brand-900)] text-[var(--success)]' : 'bg-[var(--surface-2)] text-[var(--danger)]',
          ]"
          @click="emit('toggleRule', r.id)"
        >
          {{ r.active ? 'Active' : 'Disabled' }}
        </button>
      </div>
    </div>
  </div>

  <!-- STUDENT MY ACCESS -->
  <div v-else-if="section === 'my-access'" class="space-y-5">
    <div class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5 flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 class="text-xl font-bold text-[var(--brand-300)]">My Campus Access</h1>
        <p class="text-sm text-[var(--text-muted)]">
          {{ currentUser.displayId }} · {{ currentUser.fullName }} · {{ currentUser.department }}
        </p>
      </div>
      <span :class="['text-xs font-bold uppercase', currentUser.isInside ? 'text-[var(--success)]' : 'text-[var(--text-muted)]']">
        {{ currentUser.isInside ? 'Inside Campus' : 'Outside Campus' }}
      </span>
    </div>

    <div class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5 flex flex-wrap items-center justify-between gap-4">
      <div>
        <h2 class="text-base font-bold text-[var(--brand-300)]">Digital Campus Credentials</h2>
        <p class="text-xs text-[var(--text-muted)]">
          Active gate tokens linked to your student profile
        </p>
        <div class="mt-3 flex flex-wrap gap-2">
          <span
            v-for="c in currentUser.credentials"
            :key="c.id"
            class="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-xs font-mono-tabular"
          >
            <span class="font-bold text-[var(--brand-300)]">{{ c.type }}</span> · {{ c.value }}
          </span>
        </div>
      </div>
    </div>

    <div class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5 flex flex-wrap items-center justify-between gap-4">
      <div>
        <h2 class="text-base font-bold text-[var(--brand-300)]">RA 10173 Biometric Privacy</h2>
        <p class="text-xs text-[var(--text-muted)]">
          {{
            currentUser.consented
              ? `Consent recorded · ${currentUser.faceSamples} encrypted embeddings stored (no photos).`
              : 'Consent required before facial verification enrollment.'
          }}
        </p>
      </div>
      <button
        v-if="!currentUser.consented"
        type="button"
        class="rounded-full bg-[var(--brand-500)] px-5 py-2 text-xs font-bold uppercase text-white cursor-pointer"
        @click="emit('recordConsent', currentUser.id)"
      >
        Accept Consent
      </button>
    </div>

    <div class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5">
      <h2 class="text-base font-bold text-[var(--brand-300)] mb-3">My Recent Gate Activity</h2>
      <p v-if="myLogs.length === 0" class="text-sm text-[var(--text-muted)]">
        No personal scans recorded yet. Try scanning 2302510 in the Gate Terminal.
      </p>
      <div v-else class="space-y-2 text-sm">
        <div
          v-for="l in myLogs"
          :key="l.id"
          class="flex justify-between border-b border-[var(--border)] pb-2 last:border-none"
        >
          <span>{{ l.gateName }} · {{ l.direction }} ({{ l.credentialType }})</span>
          <span class="font-mono-tabular text-xs text-[var(--success)]">{{ l.decision }} · {{ l.scannedAt }}</span>
        </div>
      </div>
    </div>
  </div>
</template>
