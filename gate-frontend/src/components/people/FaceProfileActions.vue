<script setup lang="ts">
import { ref } from 'vue';
import { useToast } from '../../composables/useToast';
import { useEnrollmentStore } from '../../stores/enrollment';
import type { PersonRecord } from '../../types';
import BaseModal from '../ui/BaseModal.vue';

const props = defineProps<{ person: PersonRecord }>();

const enrollment = useEnrollmentStore();
const { push: pushToast } = useToast();

const deleteOpen = ref(false);
const resetOpen = ref(false);
const confirmation = ref('');

async function deleteProfile() {
  const ok = await enrollment.deleteFaceProfile(props.person.id);
  deleteOpen.value = false;
  pushToast(ok ? 'Face profile deleted' : enrollment.error, ok ? 'success' : 'error');
}

async function resetAll() {
  if (confirmation.value !== 'RESET') return;
  const deleted = await enrollment.resetFaceProfiles();
  resetOpen.value = false;
  confirmation.value = '';
  pushToast(deleted === null ? enrollment.error : `Reset ${deleted} face profile(s)`, deleted === null ? 'error' : 'success');
}
</script>

<template>
  <details class="border-t border-[var(--border)] pt-3">
    <summary class="cursor-pointer text-[11px] font-semibold uppercase text-[var(--text-muted)]">Danger zone</summary>
    <div class="mt-2 flex flex-wrap items-center justify-between gap-2">
    <div class="flex flex-wrap items-center gap-2">
      <button
        type="button"
        class="rounded-lg border border-[var(--danger)] px-3 py-1.5 text-[10px] font-bold uppercase text-[var(--danger)] disabled:opacity-40 cursor-pointer"
        :disabled="enrollment.faceBusy || !person.faceProfile.samplesCount"
        :title="person.faceProfile.samplesCount ? undefined : 'No face profile to delete'"
        @click="deleteOpen = true"
      >
        Delete Profile
      </button>
      <button
        type="button"
        class="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-[10px] font-bold uppercase text-[var(--warning)] disabled:opacity-40 cursor-pointer"
        :disabled="enrollment.faceBusy"
        @click="resetOpen = true; confirmation = ''"
      >
        Reset Recognition
      </button>
    </div>
    <span class="font-mono-tabular text-[10px] text-[var(--text-muted)]">{{ person.faceProfile.samplesCount }} sample(s)</span>
    </div>
  </details>

  <BaseModal :open="deleteOpen" title="Delete Face Profile" @close="deleteOpen = false">
    <div class="space-y-4">
      <p class="text-xs text-[var(--text)]">
        This permanently deletes the face profile of {{ person.fullName }} ({{ person.displayId }}).
        They can enroll again later.
      </p>
      <div class="flex justify-end gap-2">
        <button type="button" class="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-4 py-2 text-xs font-semibold cursor-pointer" @click="deleteOpen = false">Cancel</button>
        <button type="button" :disabled="enrollment.faceBusy" class="rounded-lg bg-[var(--danger)] px-4 py-2 text-xs font-bold text-white disabled:opacity-50 cursor-pointer" @click="deleteProfile">
          {{ enrollment.faceBusy ? 'Deleting…' : 'Delete Profile' }}
        </button>
      </div>
    </div>
  </BaseModal>

  <BaseModal :open="resetOpen" title="Reset Recognition" @close="resetOpen = false">
    <div class="space-y-4">
      <p class="text-xs text-[var(--text)]">
        This deletes every enrolled face profile after a database backup. Everyone must enroll again.
        Type <strong class="font-mono-tabular">RESET</strong> to confirm.
      </p>
      <input
        v-model="confirmation"
        placeholder="RESET"
        class="w-full rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm font-mono-tabular focus:border-[var(--danger)]"
      />
      <div class="flex justify-end gap-2">
        <button type="button" class="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-4 py-2 text-xs font-semibold cursor-pointer" @click="resetOpen = false">Cancel</button>
        <button
          type="button"
          :disabled="confirmation !== 'RESET' || enrollment.faceBusy"
          class="rounded-lg bg-[var(--danger)] px-4 py-2 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
          @click="resetAll"
        >
          {{ enrollment.faceBusy ? 'Resetting…' : 'Reset All Profiles' }}
        </button>
      </div>
    </div>
  </BaseModal>
</template>
