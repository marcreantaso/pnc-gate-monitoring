<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import StudentCsvTools from '../components/people/StudentCsvTools.vue';
import { useFaceApi } from '../composables/useFaceApi';
import { useEnrollmentStore } from '../stores/enrollment';
import type { CredentialType } from '../types';
import { formatDateTime } from '../utils/datetime';

const enrollment = useEnrollmentStore();
const selectedId = ref<number>(0);
const selected = computed(
  () => enrollment.users.find((u) => u.id === selectedId.value) ?? enrollment.users[0]
);

const displayId = ref('');
const fullName = ref('');
const email = ref('');
const department = ref('');
const program = ref('');
const yearLevel = ref('');
const section = ref('');
const credType = ref<CredentialType>('BARCODE');
const credValue = ref('');
const consentChecked = ref(false);
const videoRef = ref<HTMLVideoElement | null>(null);
const {
  cameraActive,
  error: faceError,
  startCamera,
  stopCamera,
  captureFrameBlob,
} = useFaceApi(videoRef);

onMounted(async () => {
  await enrollment.fetchUsers();
  if (enrollment.users[0]) {
    selectedId.value = enrollment.users[0].id;
    consentChecked.value = Boolean(enrollment.users[0].faceProfile.consentedAt);
  }
});

async function addPerson() {
  const created = await enrollment.createUser({
    displayId: displayId.value.trim(),
    fullName: fullName.value.trim(),
    email: email.value.trim(),
    department: department.value.trim(),
    program: program.value.trim() || null,
    yearLevel: yearLevel.value.trim() || null,
    section: section.value.trim() || null,
    role: null,
    status: 'active',
  });
  if (created) {
    selectedId.value = created.id;
    consentChecked.value = false;
    displayId.value = '';
    fullName.value = '';
    email.value = '';
    department.value = '';
    program.value = '';
    yearLevel.value = '';
    section.value = '';
  }
}

watch(selectedId, (id) => {
  if (id) void enrollment.loadHistory(id);
});

async function assignCredential() {
  if (!selected.value || !credValue.value.trim()) return;
  await enrollment.issueCredential(selected.value.id, credType.value, credValue.value.trim());
  credValue.value = '';
}

async function captureFace() {
  if (!selected.value || !consentChecked.value) return;
  const frame = await captureFrameBlob();
  if (frame) {
    await enrollment.enrollFace(selected.value.id, true, frame);
  }
}
</script>

<template>
  <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
    <section class="lg:col-span-5 space-y-4">
      <form class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3" @submit.prevent="addPerson">
        <h2 class="text-sm font-bold text-[var(--brand-300)]">Add Person</h2>
        <div class="grid grid-cols-2 gap-2">
          <input v-model="displayId" placeholder="ID Number" class="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm font-mono-tabular focus:border-[var(--brand-500)]" required />
          <input v-model="department" placeholder="Department" class="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm focus:border-[var(--brand-500)]" required />
        </div>
        <input v-model="fullName" placeholder="Full Name" class="w-full rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm focus:border-[var(--brand-500)]" required />
        <input v-model="email" type="email" placeholder="Email" class="w-full rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm focus:border-[var(--brand-500)]" required />
        <div class="grid grid-cols-3 gap-2">
          <input v-model="program" placeholder="Program" required class="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm focus:border-[var(--brand-500)]" />
          <input v-model="yearLevel" placeholder="Year" class="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm focus:border-[var(--brand-500)]" />
          <input v-model="section" placeholder="Section" class="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm focus:border-[var(--brand-500)]" />
        </div>
        <button type="submit" :disabled="enrollment.busy" class="w-full rounded-lg bg-[var(--brand-500)] hover:bg-[var(--brand-600)] py-2 text-xs font-bold uppercase text-[var(--on-brand)] cursor-pointer disabled:opacity-50">
          Enroll Person
        </button>
      </form>

      <StudentCsvTools @imported="enrollment.fetchUsers" />

      <div class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
        <p v-if="enrollment.loading" class="px-4 py-3 text-xs text-[var(--text-muted)]">Loading…</p>
        <p v-else-if="!enrollment.users.length" class="px-4 py-3 text-xs text-[var(--text-muted)]">No people yet.</p>
        <button
          v-for="u in enrollment.users"
          :key="u.id"
          type="button"
          :class="['w-full text-left px-4 py-3 border-b border-[var(--border)] last:border-none flex items-center justify-between cursor-pointer', selected?.id === u.id ? 'bg-[var(--brand-900)]' : 'hover:bg-[var(--surface-2)]']"
          @click="selectedId = u.id; consentChecked = Boolean(u.faceProfile.consentedAt)"
        >
          <div>
            <p class="text-sm font-bold text-[var(--text)]">{{ u.fullName }}</p>
            <p class="text-xs font-mono-tabular text-[var(--text-muted)]">{{ u.displayId }} · {{ u.department }}</p>
          </div>
          <span :class="['text-xs font-bold uppercase', u.status === 'active' ? 'text-[var(--success)]' : 'text-[var(--danger)]']">{{ u.status }}</span>
        </button>
        <div class="flex items-center justify-between px-4 py-2 border-t border-[var(--border)] text-xs">
          <span class="text-[var(--text-muted)]">Page {{ enrollment.page }} of {{ enrollment.lastPage }} · {{ enrollment.total }}</span>
          <span class="flex gap-2">
            <button type="button" :disabled="enrollment.page <= 1 || enrollment.loading" class="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 font-semibold cursor-pointer disabled:opacity-50" @click="enrollment.fetchUsers(enrollment.page - 1)">Previous</button>
            <button type="button" :disabled="enrollment.page >= enrollment.lastPage || enrollment.loading" class="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 font-semibold cursor-pointer disabled:opacity-50" @click="enrollment.fetchUsers(enrollment.page + 1)">Next</button>
          </span>
        </div>
      </div>
    </section>

    <section v-if="selected" class="lg:col-span-7 rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5 space-y-5">
      <div class="flex items-center justify-between">
        <div>
          <h2 class="text-lg font-bold text-[var(--text)]">{{ selected.fullName }}</h2>
          <p class="text-xs font-mono-tabular text-[var(--text-muted)]">{{ selected.displayId }} · {{ selected.department }}</p>
          <p v-if="selected.program || selected.yearLevel || selected.section" class="text-xs text-[var(--text-muted)]">
            {{ [selected.program, selected.yearLevel, selected.section].filter(Boolean).join(' · ') }}
          </p>
        </div>
        <div class="flex items-center gap-3">
          <span class="text-xs font-bold uppercase text-[var(--brand-300)]">{{ selected.isInside ? 'Inside' : 'Outside' }}</span>
          <button
            type="button"
            :class="['rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-xs font-semibold cursor-pointer', selected.status === 'active' ? 'text-[var(--danger)]' : 'text-[var(--success)]']"
            @click="enrollment.toggleStatus(selected.id)"
          >
            {{ selected.status === 'active' ? 'Deactivate' : 'Activate' }}
          </button>
        </div>
      </div>

      <p v-if="enrollment.error" class="text-xs font-semibold text-[var(--danger)]">{{ enrollment.error }}</p>

      <div class="border-t border-[var(--border)] pt-4 space-y-3">
        <h3 class="text-xs font-bold uppercase text-[var(--text-muted)]">Credentials</h3>
        <div v-for="c in selected.credentials" :key="c.id" class="flex items-center justify-between rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-xs">
          <span>
            <strong class="text-[var(--brand-300)]">{{ c.type }}</strong>
            <span class="ml-2 font-mono-tabular">{{ c.value }}</span>
            <span v-if="c.revokedAt" class="ml-2 font-bold text-[var(--danger)]">Revoked</span>
            <span v-else-if="!c.active" class="ml-2 font-bold text-[var(--warning)]">Disabled</span>
            <span v-if="c.replacedById" class="ml-2 text-[var(--text-muted)]">→ #{{ c.replacedById }}</span>
          </span>
          <span class="flex gap-2">
            <button v-if="!c.revokedAt" type="button" :class="['font-bold cursor-pointer', c.active ? 'text-[var(--warning)]' : 'text-[var(--success)]']" @click="enrollment.toggleCredential(selected.id, c.id)">
              {{ c.active ? 'Disable' : 'Enable' }}
            </button>
            <button
              v-if="!c.revokedAt"
              type="button"
              class="font-bold text-[var(--primary)] cursor-pointer text-[var(--brand-300)]"
              @click="enrollment.replaceCredential(selected.id, c.id, c.type === 'QR' ? '' : credValue.trim())"
            >
              Replace
            </button>
            <button v-if="!c.revokedAt" type="button" class="font-bold cursor-pointer text-[var(--danger)]" @click="enrollment.revokeCredential(selected.id, c.id)">
              Revoke
            </button>
          </span>
        </div>
        <form class="flex gap-2" @submit.prevent="assignCredential">
          <select v-model="credType" class="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-xs focus:border-[var(--brand-500)]">
            <option value="BARCODE">BARCODE</option>
            <option value="RFID">RFID</option>
            <option value="QR">QR</option>
          </select>
          <input v-model="credValue" :placeholder="credType === 'QR' ? 'QR code (generated)' : 'Credential code'" :required="credType !== 'QR'" class="flex-1 rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-xs font-mono-tabular focus:border-[var(--brand-500)]" />
          <button type="submit" class="rounded-lg bg-[var(--brand-500)] px-4 py-2 text-xs font-bold uppercase text-[var(--on-brand)] cursor-pointer">Assign</button>
        </form>
      </div>

      <div class="border-t border-[var(--border)] pt-4 space-y-3">
        <h3 class="text-xs font-bold uppercase text-[var(--text-muted)]">Face Profile</h3>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
          <video ref="videoRef" autoplay muted playsinline class="w-full h-40 rounded-[var(--radius-input)] bg-[var(--bg)] border border-[var(--border)] object-cover" />
          <div class="space-y-2.5">
            <label class="flex items-center gap-2 text-xs text-[var(--text)] cursor-pointer">
              <input v-model="consentChecked" type="checkbox" class="accent-[var(--brand-500)]" />
              <span>Biometric consent</span>
            </label>
            <div class="flex flex-wrap gap-2">
              <button type="button" class="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-xs font-semibold cursor-pointer" @click="cameraActive ? stopCamera() : startCamera()">
                {{ cameraActive ? 'Stop Camera' : 'Start Camera' }}
              </button>
              <button type="button" :disabled="!consentChecked || !cameraActive || enrollment.busy" class="rounded-lg bg-[var(--brand-500)] hover:bg-[var(--brand-600)] px-4 py-2 text-xs font-bold uppercase text-[var(--on-brand)] disabled:opacity-40 cursor-pointer" @click="captureFace">
                Capture Face
              </button>
            </div>
            <p class="font-mono-tabular text-xs text-[var(--text-muted)]">Samples: {{ selected.faceProfile.samplesCount }}</p>
            <p v-if="selected.faceProfile.reenrollRequired" class="text-xs font-semibold text-[var(--warning)]">Re-enroll required — this face was enrolled with the old model and will not match. Capture a new face to re-enroll.</p>
            <p v-if="faceError" class="text-xs font-semibold text-[var(--danger)]">{{ faceError }}</p>
          </div>
        </div>
      </div>

      <div class="border-t border-[var(--border)] pt-4 space-y-2">
        <h3 class="text-xs font-bold uppercase text-[var(--text-muted)]">Access History</h3>
        <p v-if="!enrollment.history.length" class="text-xs text-[var(--text-muted)]">No access logs for this person.</p>
        <div v-for="log in enrollment.history" :key="log.id" class="flex items-center justify-between rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-xs">
          <span class="font-mono-tabular">{{ formatDateTime(log.scannedAt) }} · {{ log.gateName }} · {{ log.direction }} · {{ log.credentialType }}</span>
          <span :class="['font-bold uppercase', log.decision === 'GRANTED' ? 'text-[var(--success)]' : 'text-[var(--danger)]']">
            {{ log.decision }} · {{ log.reason }}
          </span>
        </div>
      </div>
    </section>
  </div>
</template>
