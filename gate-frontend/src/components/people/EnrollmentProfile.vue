<script setup lang="ts">
import { computed, ref } from 'vue';
import BaseModal from '../ui/BaseModal.vue';
import CredentialTokenRow from './CredentialTokenRow.vue';
import type { CredentialRecord, CredentialType, PersonRecord } from '../../types';

const props = defineProps<{ person: PersonRecord; credentialBusyId: number | null }>();

const emit = defineEmits<{
  assign: [type: CredentialType, value: string];
  toggle: [credentialId: number];
  replace: [credential: CredentialRecord];
  revoke: [credentialId: number];
  archive: [credential: CredentialRecord];
  delete: [credential: CredentialRecord];
  'toggle-status': [];
  edit: [];
}>();

const credType = ref<CredentialType>('BARCODE');
const credValue = ref('');
const showArchived = ref(false);
const deleteTarget = ref<CredentialRecord | null>(null);

const visibleCredentials = computed(() =>
  props.person.credentials.filter((c) => showArchived.value || !c.archivedAt),
);
const archivedCount = computed(() => props.person.credentials.filter((c) => c.archivedAt).length);
const deleting = computed(() => deleteTarget.value !== null && props.credentialBusyId === deleteTarget.value.id);

function assign() {
  if (credType.value !== 'QR' && !credValue.value.trim()) return;
  emit('assign', credType.value, credValue.value.trim());
  credValue.value = '';
}

function requestDelete(credential: CredentialRecord) {
  deleteTarget.value = credential;
}

function confirmDelete() {
  if (!deleteTarget.value) return;
  emit('delete', deleteTarget.value);
  deleteTarget.value = null;
}

const enrolled = () => Boolean(props.person.faceProfile.enrolled || props.person.faceProfile.samplesCount > 0);
</script>

<template>
  <section class="w-full min-w-0 rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div class="min-w-0">
        <div class="flex flex-wrap items-center gap-2">
          <h2 class="truncate text-lg font-semibold uppercase tracking-wide text-[var(--text)]">{{ person.fullName }}</h2>
          <span class="rounded-full border border-[var(--border)] px-2 py-0.5 text-[10px] font-bold text-[var(--text-muted)]">
            {{ person.isInside ? 'INSIDE' : 'OUTSIDE' }}
          </span>
          <span v-if="enrolled()" class="rounded-full border border-[var(--pill-border)] bg-[var(--pill-bg)] px-2 py-0.5 text-[10px] font-bold text-[var(--pill-text)]">
            ENROLLED
          </span>
        </div>
        <p class="mt-1 text-xs font-mono-tabular text-[var(--text-muted)]">{{ person.displayId }}</p>
        <p class="text-xs text-[var(--text-muted)]">{{ person.department }}</p>
        <p v-if="person.program || person.yearLevel || person.section" class="text-xs text-[var(--text-muted)]">
          {{ [person.program, person.yearLevel, person.section && `Section ${person.section}`].filter(Boolean).join(' · ') }}
        </p>
      </div>
      <div class="flex shrink-0 gap-2">
        <button
          type="button"
          class="rounded-lg border border-[var(--danger)] px-3 py-1.5 text-xs font-semibold text-[var(--danger)] cursor-pointer"
          @click="emit('toggle-status')"
        >
          {{ person.status === 'active' ? 'Deactivate' : 'Activate' }}
        </button>
        <button type="button" class="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-xs font-semibold text-[var(--text)] cursor-pointer" @click="emit('edit')">
          Edit Profile
        </button>
      </div>
    </div>

    <div class="grid grid-cols-1 md:grid-cols-2 gap-4 border-t border-[var(--border)] pt-4 min-w-0 items-center">
      <div class="space-y-2 min-w-0">
        <div class="flex items-center justify-between gap-2">
          <h3 class="text-xs font-bold uppercase text-[var(--text-muted)]">Credentials &amp; Tokens</h3>
          <label v-if="archivedCount" class="flex items-center gap-1 text-[10px] text-[var(--text-muted)] cursor-pointer">
            <input v-model="showArchived" type="checkbox" class="accent-[var(--brand-500)]" />
            Show Archived ({{ archivedCount }})
          </label>
        </div>
        <p v-if="!visibleCredentials.length" class="text-xs text-[var(--text-muted)]">No credentials yet.</p>
        <CredentialTokenRow
          v-for="c in visibleCredentials"
          :key="c.id"
          :credential="c"
          :busy="credentialBusyId === c.id"
          @toggle="emit('toggle', $event)"
          @replace="emit('replace', $event)"
          @revoke="emit('revoke', $event)"
          @archive="emit('archive', $event)"
          @delete="requestDelete"
        />
      </div>

      <div class="space-y-2 min-w-0">
        <h3 class="text-xs font-bold uppercase text-[var(--text-muted)]">Assign Barcode</h3>
        <form class="flex items-center gap-1.5" @submit.prevent="assign">
          <select v-model="credType" class="h-10 shrink-0 rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-2 text-xs text-[var(--text)]">
            <option value="BARCODE">Barcode</option>
            <option value="RFID">RFID</option>
            <option value="QR">QR</option>
          </select>
          <input
            v-model="credValue"
            :placeholder="credType === 'QR' ? 'QR (generated)' : 'Scan or enter barcode...'"
            :required="credType !== 'QR'"
            class="h-10 min-w-0 flex-1 rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-2.5 text-xs font-mono-tabular text-[var(--text)] focus:border-[var(--brand-500)]"
          />
          <button type="submit" class="h-10 shrink-0 rounded-lg bg-[var(--brand-500)] px-3 text-xs font-bold text-[var(--on-brand)] cursor-pointer">Assign</button>
        </form>
      </div>
    </div>

    <BaseModal :open="deleteTarget !== null" title="Delete Token" @close="deleteTarget = null">
      <div class="space-y-4">
        <p class="text-xs text-[var(--text)]">
          This permanently deletes <span class="font-mono-tabular">{{ deleteTarget ? `${deleteTarget.type} ${deleteTarget.value.slice(0, 10)}…` : '' }}</span>.
          It cannot be undone and the token will never grant access again.
        </p>
        <div class="flex justify-end gap-2">
          <button type="button" class="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-4 py-2 text-xs font-semibold text-[var(--text)] cursor-pointer" @click="deleteTarget = null">
            Cancel
          </button>
          <button type="button" :disabled="deleting" class="rounded-lg bg-[var(--danger)] px-4 py-2 text-xs font-bold text-white disabled:opacity-50 cursor-pointer" @click="confirmDelete">
            {{ deleting ? 'Deleting…' : 'Delete Token' }}
          </button>
        </div>
      </div>
    </BaseModal>
  </section>
</template>
