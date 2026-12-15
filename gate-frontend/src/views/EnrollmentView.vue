<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useFaceApi } from '../composables/useFaceApi';
import { useEnrollmentStore } from '../stores/enrollment';
import type { CredentialType } from '../types';

const enrollment = useEnrollmentStore();
const selectedId = ref<number>(0);
const selected = computed(
  () => enrollment.users.find((u) => u.id === selectedId.value) ?? enrollment.users[0]
);

const displayId = ref('');
const fullName = ref('');
const email = ref('');
const department = ref('');
const credType = ref<CredentialType>('BARCODE');
const credValue = ref('');
const consentChecked = ref(false);
const videoRef = ref<HTMLVideoElement | null>(null);
const {
  cameraActive,
  error: faceError,
  startCamera,
  stopCamera,
  captureEmbedding,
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
  }
}

async function assignCredential() {
  if (!selected.value || !credValue.value.trim()) return;
  await enrollment.issueCredential(selected.value.id, credType.value, credValue.value.trim());
  credValue.value = '';
}

async function captureFace() {
  if (!selected.value || !consentChecked.value) return;
  const embedding = await captureEmbedding();
  if (embedding) {
    await enrollment.enrollFace(selected.value.id, true, embedding);
  }
}
</script>

<template>
  <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
    <section class="lg:col-span-5 space-y-4">
      <form class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3" @submit.prevent="addPerson">
        <h2 class="text-sm font-bold text-[var(--brand-300)]">Add Person</h2>
        <div class="grid grid-cols-2 gap-2">
          <input v-model="displayId" placeholder="ID Number" class="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm font-mono-tabular" required />
          <input v-model="department" placeholder="Department" class="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm" required />
        </div>
        <input v-model="fullName" placeholder="Full Name" class="w-full rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm" required />
        <input v-model="email" type="email" placeholder="Email" class="w-full rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm" required />
        <button type="submit" :disabled="enrollment.busy" class="w-full rounded-lg bg-[var(--brand-500)] hover:bg-[var(--brand-600)] py-2 text-xs font-bold uppercase text-[var(--on-brand)] cursor-pointer disabled:opacity-50">
          Enroll Person
        </button>
      </form>

      <div class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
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
      </div>
    </section>

    <section v-if="selected" class="lg:col-span-7 rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5 space-y-5">
      <div class="flex items-center justify-between">
        <div>
          <h2 class="text-lg font-bold text-[var(--text)]">{{ selected.fullName }}</h2>
          <p class="text-xs font-mono-tabular text-[var(--text-muted)]">{{ selected.displayId }} · {{ selected.department }}</p>
        </div>
        <span class="text-xs font-bold uppercase text-[var(--brand-300)]">{{ selected.isInside ? 'Inside' : 'Outside' }}</span>
      </div>

      <p v-if="enrollment.error" class="text-xs font-semibold text-[var(--danger)]">{{ enrollment.error }}</p>

      <div class="border-t border-[var(--border)] pt-4 space-y-3">
        <h3 class="text-xs font-bold uppercase text-[var(--text-muted)]">Credentials</h3>
        <div v-for="c in selected.credentials" :key="c.id" class="flex items-center justify-between rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-xs">
          <span>
            <strong class="text-[var(--brand-300)]">{{ c.type }}</strong>
            <span class="ml-2 font-mono-tabular">{{ c.value }}</span>
          </span>
          <button type="button" :class="['font-bold cursor-pointer', c.active ? 'text-[var(--danger)]' : 'text-[var(--success)]']" @click="enrollment.toggleCredential(selected.id, c.id)">
            {{ c.active ? 'Disable' : 'Enable' }}
          </button>
        </div>
        <form class="flex gap-2" @submit.prevent="assignCredential">
          <select v-model="credType" class="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-xs">
            <option value="BARCODE">BARCODE</option>
            <option value="RFID">RFID</option>
            <option value="QR">QR</option>
          </select>
          <input v-model="credValue" placeholder="Credential code" class="flex-1 rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-xs font-mono-tabular" required />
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
            <p v-if="faceError" class="text-xs font-semibold text-[var(--danger)]">{{ faceError }}</p>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>
