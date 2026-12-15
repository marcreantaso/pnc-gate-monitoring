<script setup lang="ts">
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import PinnaCleWordmark from '../components/PinnaCleWordmark.vue';
import { useAuthStore } from '../stores/auth';

const auth = useAuthStore();
const router = useRouter();

const displayId = ref('');
const password = ref('');

async function submit() {
  const ok = await auth.login(displayId.value.trim(), password.value);
  if (ok) {
    await router.push(auth.user?.role === 'guard' ? '/terminal' : '/monitoring');
  }
}
</script>

<template>
  <div class="min-h-screen flex items-center justify-center bg-[var(--bg)] p-6">
    <div class="w-full max-w-sm rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-7 space-y-6">
      <div class="flex flex-col items-center gap-3 text-center">
        <div class="h-14 w-14 rounded-full bg-[var(--text)] p-1 overflow-hidden">
          <img
            src="/images/university-crest.png"
            alt="University of Cabuyao seal"
            class="h-full w-full object-contain"
          />
        </div>
        <PinnaCleWordmark size="lg" />
      </div>

      <form class="space-y-3" @submit.prevent="submit">
        <label class="block space-y-1">
          <span class="text-xs font-semibold text-[var(--text-muted)]">Staff ID</span>
          <input
            v-model="displayId"
            type="text"
            autocomplete="username"
            placeholder="ADMIN001"
            class="w-full rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3.5 py-2.5 text-sm font-mono-tabular text-[var(--text)] focus:border-[var(--brand-500)] focus:outline-none"
            required
          />
        </label>

        <label class="block space-y-1">
          <span class="text-xs font-semibold text-[var(--text-muted)]">Password</span>
          <input
            v-model="password"
            type="password"
            autocomplete="current-password"
            class="w-full rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3.5 py-2.5 text-sm text-[var(--text)] focus:border-[var(--brand-500)] focus:outline-none"
            required
          />
        </label>

        <p v-if="auth.error" class="text-xs font-semibold text-[var(--danger)]">{{ auth.error }}</p>

        <button
          type="submit"
          :disabled="auth.loading"
          class="w-full rounded-lg bg-[var(--brand-500)] hover:bg-[var(--brand-600)] py-2.5 text-xs font-bold uppercase tracking-wider text-[var(--text)] transition-colors cursor-pointer disabled:opacity-50"
        >
          {{ auth.loading ? 'Signing In...' : 'Sign In' }}
        </button>
      </form>
    </div>
  </div>
</template>
