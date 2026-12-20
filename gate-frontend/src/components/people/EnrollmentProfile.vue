<script setup lang="ts">
import { Check, Copy } from 'lucide-vue-next';
import { ref } from 'vue';
import type { CredentialRecord, CredentialType, PersonRecord } from '../../types';

const props = defineProps<{ person: PersonRecord }>();

const emit = defineEmits<{
  assign: [type: CredentialType, value: string];
  toggle: [credentialId: number];
  replace: [credential: CredentialRecord];
  revoke: [credentialId: number];
  'toggle-status': [];
  edit: [];
}>();

const credType = ref<CredentialType>('BARCODE');
const credValue = ref('');
const copiedId = ref<number | null>(null);

function short(value: string): string {
  return value.length > 18 ? `${value.slice(0, 8)}…${value.slice(-5)}` : value;
}

async function copy(credential: CredentialRecord) {
  try {
    await navigator.clipboard.writeText(credential.value);
    copiedId.value = credential.id;
    window.setTimeout(() => {
      if (copiedId.value === credential.id) copiedId.value = null;
    }, 1500);
  } catch {
    copiedId.value = null;
  }
}

function assign() {
  if (credType.value !== 'QR' && !credValue.value.trim()) return;
  emit('assign', credType.value, credValue.value.trim());
  credValue.value = '';
}

const enrolled = () => Boolean(props.person.faceProfile.enrolled || props.person.faceProfile.samplesCount > 0);
</script>

<template>
  <section class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4 min-w-0">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div class="min-w-0">
        <div class="flex flex-wrap items-center gap-2">
          <h2 class="truncate text-lg font-extrabold uppercase text-[var(--text)]">{{ person.fullName }}</h2>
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

    <div class="grid grid-cols-1 md:grid-cols-2 gap-4 border-t border-[var(--border)] pt-4 min-w-0">
      <div class="space-y-2 min-w-0">
        <h3 class="text-xs font-bold uppercase text-[var(--text-muted)]">Credentials &amp; Tokens</h3>
        <p v-if="!person.credentials.length" class="text-xs text-[var(--text-muted)]">No credentials yet.</p>
        <div
          v-for="c in person.credentials"
          :key="c.id"
          class="flex min-w-0 items-center gap-2 rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-xs"
        >
          <span class="shrink-0 rounded bg-[var(--brand-900)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--brand-300)]">{{ c.type }}</span>
          <span class="min-w-0 flex-1 truncate font-mono-tabular text-[var(--text-muted)]" :title="c.value">{{ short(c.value) }}</span>
          <span v-if="c.revokedAt" class="shrink-0 font-bold text-[var(--danger)]">Revoked</span>
          <span v-else-if="!c.active" class="shrink-0 font-bold text-[var(--warning)]">Off</span>
          <button type="button" :aria-label="`Copy ${c.type} credential`" class="shrink-0 text-[var(--text-muted)] hover:text-[var(--brand-300)] cursor-pointer" @click="copy(c)">
            <Check v-if="copiedId === c.id" class="h-3.5 w-3.5 text-[var(--success)]" />
            <Copy v-else class="h-3.5 w-3.5" />
          </button>
          <template v-if="!c.revokedAt">
            <button type="button" class="shrink-0 font-bold text-[var(--warning)] cursor-pointer" @click="emit('toggle', c.id)">{{ c.active ? 'Disable' : 'Enable' }}</button>
            <button type="button" class="shrink-0 font-bold text-[var(--brand-300)] cursor-pointer" @click="emit('replace', c)">Replace</button>
            <button type="button" class="shrink-0 font-bold text-[var(--danger)] cursor-pointer" @click="emit('revoke', c.id)">Revoke</button>
          </template>
        </div>
      </div>

      <div class="space-y-2 min-w-0">
        <h3 class="text-xs font-bold uppercase text-[var(--text-muted)]">Assign Barcode</h3>
        <form class="flex gap-1.5" @submit.prevent="assign">
          <select v-model="credType" class="shrink-0 rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-2 py-2 text-xs text-[var(--text)]">
            <option value="BARCODE">Barcode</option>
            <option value="RFID">RFID</option>
            <option value="QR">QR</option>
          </select>
          <input
            v-model="credValue"
            :placeholder="credType === 'QR' ? 'QR (generated)' : 'Scan or enter barcode...'"
            :required="credType !== 'QR'"
            class="min-w-0 flex-1 rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-2 text-xs font-mono-tabular text-[var(--text)] focus:border-[var(--brand-500)]"
          />
          <button type="submit" class="shrink-0 rounded-lg bg-[var(--brand-500)] px-3 py-2 text-xs font-bold text-[var(--on-brand)] cursor-pointer">Assign</button>
        </form>
      </div>
    </div>
  </section>
</template>
