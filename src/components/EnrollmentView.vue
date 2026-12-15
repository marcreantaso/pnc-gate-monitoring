<script setup lang="ts">
import { computed, ref } from 'vue';
import { ASSETS, type CredentialType, type PersonRecord } from '../types';

const props = defineProps<{ users: PersonRecord[] }>();

const emit = defineEmits<{
  createUser: [payload: { displayId: string; fullName: string; email: string; department: string; role: null; status: 'active' }];
  issueCredential: [userId: number, type: CredentialType, value: string];
  toggleCredential: [userId: number, credentialId: number];
  enrollFace: [userId: number, consented: boolean];
}>();

const selectedId = ref<number>(props.users[0]?.id ?? 1);
const selected = computed(() => props.users.find((u) => u.id === selectedId.value) ?? props.users[0]);

const displayId = ref('');
const fullName = ref('');
const email = ref('');
const department = ref('');
const credType = ref<CredentialType>('BARCODE');
const credValue = ref('');
const consentChecked = ref(false);

const addPerson = () => {
  if (!displayId.value.trim() || !fullName.value.trim()) return;
  emit('createUser', {
    displayId: displayId.value.trim(),
    fullName: fullName.value.trim(),
    email: email.value.trim() || `${displayId.value.trim().toLowerCase()}@pnc.edu.ph`,
    department: department.value.trim() || 'General',
    role: null,
    status: 'active',
  });
  displayId.value = '';
  fullName.value = '';
  email.value = '';
  department.value = '';
};

const assignCredential = () => {
  if (!selected.value || !credValue.value.trim()) return;
  emit('issueCredential', selected.value.id, credType.value, credValue.value.trim());
  credValue.value = '';
};

const captureFace = () => {
  if (!selected.value || !consentChecked.value) return;
  emit('enrollFace', selected.value.id, true);
};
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
        <button type="submit" class="w-full rounded-lg bg-[var(--brand-500)] hover:bg-[var(--brand-600)] py-2 text-xs font-bold uppercase text-[var(--text)] cursor-pointer">Enroll Person</button>
      </form>

      <div class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
        <button
          v-for="u in users"
          :key="u.id"
          type="button"
          :class="['w-full text-left px-4 py-3 border-b border-[var(--border)] last:border-none flex items-center justify-between cursor-pointer', selected?.id === u.id ? 'bg-[var(--brand-900)]' : 'hover:bg-[var(--surface-2)]']"
          @click="selectedId = u.id; consentChecked = Boolean(u.faceProfile.consentedAt)"
        >
          <div>
            <p class="text-sm font-bold text-[var(--text)]">{{ u.fullName }}</p>
            <p class="text-xs font-mono-tabular text-[var(--text-muted)]">{{ u.displayId }} · {{ u.department }}</p>
          </div>
          <span :class="['text-xs font-bold uppercase', u.status === 'active' ? 'text-[var(--success)]' : 'text-[var(--danger)]']">
            {{ u.status }}
          </span>
        </button>
      </div>
    </section>

    <section v-if="selected" class="lg:col-span-7 rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5 space-y-5">
      <div class="flex items-center justify-between">
        <div>
          <h2 class="text-lg font-bold text-[var(--text)]">{{ selected.fullName }}</h2>
          <p class="text-xs font-mono-tabular text-[var(--text-muted)]">{{ selected.displayId }} · {{ selected.department }}</p>
        </div>
        <span class="text-xs font-bold uppercase text-[var(--brand-300)]">
          {{ selected.isInside ? 'Inside' : 'Outside' }}
        </span>
      </div>

      <div class="border-t border-[var(--border)] pt-4 space-y-3">
        <h3 class="text-xs font-bold uppercase text-[var(--text-muted)]">Credentials</h3>
        <div v-for="c in selected.credentials" :key="c.id" class="flex items-center justify-between rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-xs">
          <span>
            <strong class="text-[var(--brand-300)]">{{ c.type }}</strong>
            <span class="ml-2 font-mono-tabular">{{ c.value }}</span>
          </span>
          <button type="button" :class="['font-bold cursor-pointer', c.active ? 'text-[var(--danger)]' : 'text-[var(--success)]']" @click="emit('toggleCredential', selected.id, c.id)">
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
          <button type="submit" class="rounded-lg bg-[var(--brand-500)] px-4 py-2 text-xs font-bold uppercase text-[var(--text)] cursor-pointer">
            Assign
          </button>
        </form>
      </div>

      <div class="border-t border-[var(--border)] pt-4 space-y-3">
        <h3 class="text-xs font-bold uppercase text-[var(--text-muted)]">Face Profile</h3>
        <div class="flex items-center gap-4">
          <img :src="ASSETS.studentFace" alt="Face enrollment preview" class="h-16 w-16 rounded-[var(--radius-input)] object-cover border border-[var(--border)]" />
          <div class="space-y-2">
            <label class="flex items-center gap-2 text-xs text-[var(--text)] cursor-pointer">
              <input v-model="consentChecked" type="checkbox" class="accent-[var(--brand-500)]" />
              <span>Biometric consent</span>
            </label>
            <div class="flex items-center gap-3">
              <button
                type="button"
                :disabled="!consentChecked"
                class="rounded-lg bg-[var(--brand-500)] hover:bg-[var(--brand-600)] px-4 py-2 text-xs font-bold uppercase text-[var(--text)] disabled:opacity-40 cursor-pointer"
                @click="captureFace"
              >
                Capture Face
              </button>
              <span class="font-mono-tabular text-xs text-[var(--text-muted)]">
                Samples: {{ selected.faceProfile.samplesCount }}
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>
