<script setup lang="ts">
import { ref } from 'vue';
import { ASSETS } from '../types';
import PinnaCleWordmark from './PinnaCleWordmark.vue';

defineProps<{
  loading: boolean;
  error: string;
}>();

const emit = defineEmits<{
  submit: [displayId: string, password: string];
}>();

const displayId = ref('ADMIN001');
const password = ref('Password123!');

const fillRole = (id: string) => {
  displayId.value = id;
  emit('submit', id, password.value);
};
</script>

<template>
  <div class="min-h-screen flex items-center justify-center bg-[var(--bg)] p-6">
    <div class="w-full max-w-sm rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-7 space-y-6">
      <div class="flex flex-col items-center gap-3 text-center">
        <div class="h-14 w-14 rounded-full bg-[var(--text)] p-1 overflow-hidden">
          <img
            :src="ASSETS.universityCrest"
            alt="University of Cabuyao seal"
            class="h-full w-full object-contain"
          />
        </div>
        <PinnaCleWordmark size="lg" />
      </div>

      <form class="space-y-3" @submit.prevent="emit('submit', displayId, password)">
        <label class="block space-y-1">
          <span class="text-xs font-semibold text-[var(--text-muted)]">Staff ID</span>
          <input
            v-model="displayId"
            type="text"
            class="w-full rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3.5 py-2.5 text-sm font-mono-tabular text-[var(--text)] focus:border-[var(--brand-500)] focus:outline-none"
            required
          />
        </label>

        <label class="block space-y-1">
          <span class="text-xs font-semibold text-[var(--text-muted)]">Password</span>
          <input
            v-model="password"
            type="password"
            class="w-full rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3.5 py-2.5 text-sm text-[var(--text)] focus:border-[var(--brand-500)] focus:outline-none"
            required
          />
        </label>

        <p v-if="error" class="text-xs font-semibold text-[var(--danger)]">{{ error }}</p>

        <button
          type="submit"
          :disabled="loading"
          class="w-full rounded-lg bg-[var(--brand-500)] hover:bg-[var(--brand-600)] py-2.5 text-xs font-bold uppercase tracking-wider text-[var(--text)] transition-colors cursor-pointer disabled:opacity-50"
        >
          {{ loading ? 'Signing In...' : 'Sign In' }}
        </button>
      </form>

      <div class="border-t border-[var(--border)] pt-4 grid grid-cols-2 gap-2">
        <button
          type="button"
          class="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] hover:border-[var(--brand-500)] py-2 text-xs font-semibold text-[var(--text)] cursor-pointer"
          @click="fillRole('ADMIN001')"
        >
          Admin
        </button>
        <button
          type="button"
          class="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] hover:border-[var(--brand-500)] py-2 text-xs font-semibold text-[var(--text)] cursor-pointer"
          @click="fillRole('GRD001')"
        >
          Guard
        </button>
      </div>
    </div>
  </div>
</template>
