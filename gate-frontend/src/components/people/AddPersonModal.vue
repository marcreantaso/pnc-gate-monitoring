<script setup lang="ts">
import { ref, watch } from 'vue';
import BaseModal from '../ui/BaseModal.vue';
import type { PersonRecord } from '../../types';

export interface PersonForm {
  displayId: string;
  fullName: string;
  email: string;
  department: string;
  program: string;
  yearLevel: string;
  section: string;
}

const props = defineProps<{ open: boolean; person?: PersonRecord | null; busy?: boolean }>();
const emit = defineEmits<{ close: []; save: [form: PersonForm] }>();

const form = ref<PersonForm>(empty());

function empty(): PersonForm {
  return { displayId: '', fullName: '', email: '', department: '', program: '', yearLevel: '', section: '' };
}

watch(
  () => props.open,
  (open) => {
    if (!open) return;
    form.value = props.person
      ? {
          displayId: props.person.displayId,
          fullName: props.person.fullName,
          email: props.person.email,
          department: props.person.department,
          program: props.person.program ?? '',
          yearLevel: props.person.yearLevel ?? '',
          section: props.person.section ?? '',
        }
      : empty();
  },
);

function submit() {
  emit('save', { ...form.value });
}
</script>

<template>
  <BaseModal :open="open" :title="person ? 'Edit Profile' : 'Add Person'" @close="emit('close')">
    <form class="space-y-3" @submit.prevent="submit">
      <div class="grid grid-cols-2 gap-2">
        <input v-model="form.displayId" placeholder="ID number" required class="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm font-mono-tabular focus:border-[var(--brand-500)]" />
        <input v-model="form.department" placeholder="Department" required class="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm focus:border-[var(--brand-500)]" />
      </div>
      <input v-model="form.fullName" placeholder="Full name" required class="w-full rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm focus:border-[var(--brand-500)]" />
      <input v-model="form.email" type="email" placeholder="Email" required class="w-full rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm focus:border-[var(--brand-500)]" />
      <div class="grid grid-cols-3 gap-2">
        <input v-model="form.program" placeholder="Program" required class="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm focus:border-[var(--brand-500)]" />
        <input v-model="form.yearLevel" placeholder="Year" class="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm focus:border-[var(--brand-500)]" />
        <input v-model="form.section" placeholder="Section" class="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm focus:border-[var(--brand-500)]" />
      </div>
      <div class="flex justify-end gap-2 pt-1">
        <button type="button" class="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-4 py-2 text-xs font-semibold cursor-pointer" @click="emit('close')">Cancel</button>
        <button type="submit" :disabled="busy" class="rounded-lg bg-[var(--brand-500)] px-4 py-2 text-xs font-bold uppercase text-[var(--on-brand)] cursor-pointer disabled:opacity-50">
          {{ person ? 'Save Changes' : 'Enroll Person' }}
        </button>
      </div>
    </form>
  </BaseModal>
</template>
