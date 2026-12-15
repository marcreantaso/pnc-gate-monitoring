<script setup lang="ts">
import { useRouter } from 'vue-router';
import PinnaCleWordmark from './components/PinnaCleWordmark.vue';
import ThemeToggle from './components/ui/ThemeToggle.vue';
import { useAuthStore } from './stores/auth';

const auth = useAuthStore();
const router = useRouter();

const navItems = [
  { to: '/monitoring', label: 'Monitoring' },
  { to: '/enrollment', label: 'Enrollment' },
  { to: '/terminal', label: 'Gate Terminal' },
];

async function handleLogout() {
  await auth.logout();
  await router.push('/login');
}
</script>

<template>
  <div class="min-h-screen flex flex-col bg-[var(--bg)] text-[var(--text)]">
    <header
      v-if="auth.user"
      class="h-[60px] border-b border-[var(--border)] bg-[var(--surface)] px-4 sm:px-6 flex items-center justify-between gap-4"
    >
      <div class="flex items-center gap-6 min-w-0">
        <PinnaCleWordmark size="md" />
        <div class="hidden sm:flex items-center gap-2.5 text-sm min-w-0">
          <span class="font-mono-tabular font-bold text-[var(--text)]">{{ auth.user.displayId }}</span>
          <span class="text-[var(--text-muted)]">|</span>
          <span class="font-bold uppercase text-[var(--brand-500)] truncate">{{ auth.user.fullName }}</span>
        </div>
      </div>

      <nav class="flex items-center gap-1.5">
        <RouterLink
          v-for="item in navItems"
          :key="item.to"
          :to="item.to"
          active-class="bg-[var(--brand-500)] text-[var(--on-brand)]"
          class="rounded-lg px-3 py-1.5 text-xs font-bold text-[var(--text-muted)] hover:text-[var(--text)] transition-colors whitespace-nowrap"
        >
          {{ item.label }}
        </RouterLink>
        <ThemeToggle class="ml-1" />
        <button
          type="button"
          class="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-xs font-semibold text-[var(--text)] cursor-pointer whitespace-nowrap"
          @click="handleLogout"
        >
          Sign Out
        </button>
      </nav>
    </header>

    <main :class="auth.user ? 'flex-1 max-w-6xl w-full mx-auto p-4 sm:p-6' : 'flex-1'">
      <RouterView />
    </main>
  </div>
</template>
