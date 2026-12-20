<script setup lang="ts">
import { Archive, Check, Copy, MoreVertical, Trash2 } from 'lucide-vue-next';
import { onMounted, onUnmounted, ref } from 'vue';
import type { CredentialRecord } from '../../types';

const props = defineProps<{ credential: CredentialRecord; busy: boolean }>();

const emit = defineEmits<{
  archive: [credential: CredentialRecord];
  delete: [credential: CredentialRecord];
  toggle: [credentialId: number];
  replace: [credential: CredentialRecord];
  revoke: [credentialId: number];
}>();

const copied = ref(false);
const menuOpen = ref(false);
const menuRef = ref<HTMLElement | null>(null);

function short(value: string): string {
  return value.length > 18 ? `${value.slice(0, 8)}…${value.slice(-5)}` : value;
}

async function copy() {
  try {
    await navigator.clipboard.writeText(props.credential.value);
    copied.value = true;
    window.setTimeout(() => (copied.value = false), 1500);
  } catch {
    copied.value = false;
  }
}

function closeOnOutside(event: MouseEvent) {
  if (menuOpen.value && menuRef.value && !menuRef.value.contains(event.target as Node)) {
    menuOpen.value = false;
  }
}

function closeOnEscape(event: KeyboardEvent) {
  if (event.key === 'Escape') menuOpen.value = false;
}

onMounted(() => {
  document.addEventListener('click', closeOnOutside);
  document.addEventListener('keydown', closeOnEscape);
});
onUnmounted(() => {
  document.removeEventListener('click', closeOnOutside);
  document.removeEventListener('keydown', closeOnEscape);
});

function run(action: 'archive' | 'delete') {
  menuOpen.value = false;
  emit(action, props.credential);
}
</script>

<template>
  <div
    :class="[
      'flex min-w-0 items-center gap-2 rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-xs',
      credential.archivedAt ? 'opacity-60' : '',
    ]"
  >
    <span class="shrink-0 rounded bg-[var(--brand-900)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--brand-300)]">{{ credential.type }}</span>
    <span class="min-w-0 flex-1 truncate font-mono-tabular text-[var(--text-muted)]" :title="credential.value">{{ short(credential.value) }}</span>

    <span v-if="credential.archivedAt" class="shrink-0 font-bold text-[var(--warning)]">Archived</span>
    <span v-else-if="credential.revokedAt" class="shrink-0 font-bold text-[var(--danger)]">Revoked</span>
    <span v-else-if="!credential.active" class="shrink-0 font-bold text-[var(--warning)]">Off</span>

    <button type="button" aria-label="Copy token" class="shrink-0 text-[var(--text-muted)] hover:text-[var(--brand-300)] cursor-pointer" @click="copy">
      <Check v-if="copied" class="h-3.5 w-3.5 text-[var(--success)]" />
      <Copy v-else class="h-3.5 w-3.5" />
    </button>

    <template v-if="credential.archivedAt">
      <button type="button" :disabled="busy" class="shrink-0 font-bold text-[var(--brand-300)] disabled:opacity-40 cursor-pointer" @click="emit('archive', credential)">Restore</button>
      <button type="button" :disabled="busy" class="shrink-0 font-bold text-[var(--danger)] disabled:opacity-40 cursor-pointer" @click="emit('delete', credential)">Delete</button>
    </template>

    <template v-else-if="credential.revokedAt">
      <button type="button" :disabled="busy" class="inline-flex shrink-0 items-center gap-1 font-bold text-[var(--warning)] disabled:opacity-40 cursor-pointer" @click="emit('archive', credential)">
        <Archive class="h-3.5 w-3.5" /> Archive
      </button>
      <button type="button" :disabled="busy" class="inline-flex shrink-0 items-center gap-1 font-bold text-[var(--danger)] disabled:opacity-40 cursor-pointer" @click="emit('delete', credential)">
        <Trash2 class="h-3.5 w-3.5" /> Delete
      </button>
    </template>

    <template v-else>
      <button type="button" :disabled="busy" class="shrink-0 font-bold text-[var(--warning)] disabled:opacity-40 cursor-pointer" @click="emit('toggle', credential.id)">{{ credential.active ? 'Disable' : 'Enable' }}</button>
      <button type="button" :disabled="busy" class="shrink-0 font-bold text-[var(--brand-300)] disabled:opacity-40 cursor-pointer" @click="emit('replace', credential)">Replace</button>
      <button type="button" :disabled="busy" class="shrink-0 font-bold text-[var(--danger)] disabled:opacity-40 cursor-pointer" @click="emit('revoke', credential.id)">Revoke</button>

      <div ref="menuRef" class="relative shrink-0">
        <button
          type="button"
          aria-label="More token actions"
          :aria-expanded="menuOpen"
          class="rounded p-0.5 text-[var(--text-muted)] hover:bg-[var(--surface)] hover:text-[var(--text)] disabled:opacity-40 cursor-pointer"
          :disabled="busy"
          @click.stop="menuOpen = !menuOpen"
        >
          <MoreVertical class="h-4 w-4" />
        </button>
        <div v-if="menuOpen" role="menu" class="absolute right-0 top-full z-20 mt-1 w-32 overflow-hidden rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface)] shadow-lg">
          <button type="button" role="menuitem" class="flex w-full items-center gap-1.5 px-2.5 py-1.5 text-left text-[11px] font-semibold text-[var(--warning)] hover:bg-[var(--surface-2)] cursor-pointer" @click.stop="run('archive')">
            <Archive class="h-3.5 w-3.5" /> Archive
          </button>
          <button type="button" role="menuitem" class="flex w-full items-center gap-1.5 px-2.5 py-1.5 text-left text-[11px] font-semibold text-[var(--danger)] hover:bg-[var(--surface-2)] cursor-pointer" @click.stop="run('delete')">
            <Trash2 class="h-3.5 w-3.5" /> Delete
          </button>
        </div>
      </div>
    </template>
  </div>
</template>
