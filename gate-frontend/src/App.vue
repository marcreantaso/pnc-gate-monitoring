<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import PnCgaBrand from './components/PnCgaBrand.vue';
import ThemeToggle from './components/ui/ThemeToggle.vue';
import { useAlertsStore } from './stores/alerts';
import { useAuthStore } from './stores/auth';

const auth = useAuthStore();
const alerts = useAlertsStore();
const route = useRoute();
const router = useRouter();

const menuOpen = ref(false);
const profileOpen = ref(false);
const headerRef = ref<HTMLElement | null>(null);

const navItems = [
  { to: '/dashboard', label: 'Dashboard' },
  { to: '/monitoring', label: 'Monitoring' },
  { to: '/reports', label: 'Reports' },
  { to: '/enrollment', label: 'Enrollment' },
  { to: '/terminal', label: 'Gate Terminal' },
  { to: '/gates', label: 'Gates' },
  { to: '/cameras', label: 'Cameras' },
  { to: '/settings', label: 'Settings' },
];

watch(
  () => route.fullPath,
  () => {
    menuOpen.value = false;
    profileOpen.value = false;
  }
);

function handleOutsideClick(event: MouseEvent) {
  if (headerRef.value && !headerRef.value.contains(event.target as Node)) {
    menuOpen.value = false;
    profileOpen.value = false;
  }
}

onMounted(() => {
  document.addEventListener('click', handleOutsideClick);
  if (auth.user) {
    void alerts.refreshOpenCount();
    alerts.startLiveUpdates();
  }
});
onUnmounted(() => document.removeEventListener('click', handleOutsideClick));

async function handleLogout() {
  profileOpen.value = false;
  await auth.logout();
  await router.push('/login');
}
</script>

<template>
  <div class="min-h-screen flex flex-col bg-[var(--bg)] text-[var(--text)]">
    <header
      v-if="auth.user"
      ref="headerRef"
      class="sticky top-0 z-30 h-[60px] border-b border-[var(--border)] bg-[var(--surface)] px-4 sm:px-6"
    >
      <div class="mx-auto flex h-full max-w-7xl items-center justify-between gap-4">
        <div class="flex items-center gap-6 min-w-0">
          <RouterLink to="/monitoring" class="shrink-0 focus:outline-none">
            <PnCgaBrand size="md" />
          </RouterLink>

          <div class="hidden sm:flex items-center gap-3 text-[13px] tracking-wide min-w-0">
            <span class="font-mono-tabular font-semibold text-[var(--text)]">{{ auth.user.displayId }}</span>
            <span class="text-[var(--border)]">|</span>
            <span class="font-bold uppercase text-[var(--brand-300)] truncate">{{ auth.user.fullName }}</span>
          </div>
        </div>

        <div class="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <nav class="hidden md:flex items-center gap-1 mr-2">
            <RouterLink
              v-for="item in navItems"
              :key="item.to"
              :to="item.to"
              active-class="bg-[var(--brand-900)] text-[var(--brand-300)]"
              class="rounded-lg px-3 py-1.5 text-xs font-bold tracking-wide text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)] transition-colors whitespace-nowrap"
            >
              {{ item.label }}
            </RouterLink>
          </nav>

          <button
            type="button"
            aria-label="Toggle navigation menu"
            class="md:hidden inline-flex h-9 w-9 items-center justify-center rounded-full text-[var(--brand-500)] hover:bg-[var(--surface-2)] hover:text-[var(--brand-300)] transition-colors cursor-pointer"
            @click="menuOpen = !menuOpen; profileOpen = false"
          >
            <svg viewBox="0 0 24 24" class="h-5 w-5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round">
              <path d="M4 7h16M4 12h16M4 17h16" />
            </svg>
          </button>

          <button
            type="button"
            aria-label="Alerts"
            class="relative inline-flex h-9 w-9 items-center justify-center rounded-full text-[var(--brand-500)] hover:bg-[var(--surface-2)] hover:text-[var(--brand-300)] transition-colors cursor-pointer"
            @click="router.push('/alerts')"
          >
            <svg viewBox="0 0 24 24" class="h-5 w-5" fill="currentColor">
              <path d="M12 2a7 7 0 0 0-7 7v4l-2 3h18l-2-3V9a7 7 0 0 0-7-7Zm0 17a2.5 2.5 0 0 0 2.4-1.7H9.6A2.5 2.5 0 0 0 12 19Z" />
            </svg>
            <span
              v-if="alerts.openCount > 0"
              class="absolute -top-0.5 -right-0.5 min-w-4 h-4 px-0.5 rounded-full bg-[var(--danger)] text-[var(--on-brand)] text-[10px] font-bold inline-flex items-center justify-center"
            >
              {{ alerts.openCount > 9 ? '9+' : alerts.openCount }}
            </span>
          </button>

          <ThemeToggle :show-label="false" />

          <div class="relative">
            <button
              type="button"
              aria-label="Account menu"
              class="inline-flex h-9 w-9 items-center justify-center rounded-full text-[var(--brand-500)] hover:bg-[var(--surface-2)] hover:text-[var(--brand-300)] transition-colors cursor-pointer"
              @click="profileOpen = !profileOpen; menuOpen = false"
            >
              <svg viewBox="0 0 24 24" class="h-5 w-5" fill="currentColor">
                <path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2Zm0 4a3.2 3.2 0 1 1-3.2 3.2A3.2 3.2 0 0 1 12 6Zm0 14a7.6 7.6 0 0 1-5.6-2.45 4.85 4.85 0 0 1 11.2 0A7.6 7.6 0 0 1 12 20Z" />
              </svg>
            </button>

            <div
              v-if="profileOpen"
              class="absolute right-0 mt-2 w-60 rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-3 shadow-lg space-y-2.5"
            >
              <div>
                <p class="text-sm font-bold text-[var(--text)] truncate">{{ auth.user.fullName }}</p>
                <p class="text-xs font-mono-tabular text-[var(--text-muted)]">
                  {{ auth.user.displayId }} · {{ auth.user.department }}
                </p>
                <p v-if="auth.user.role" class="mt-1 text-[11px] font-bold uppercase tracking-wider text-[var(--brand-300)]">
                  {{ auth.user.role }}
                </p>
              </div>
              <div class="border-t border-[var(--border)] pt-2">
                <button
                  type="button"
                  class="w-full rounded-lg px-3 py-2 text-left text-xs font-bold uppercase tracking-wider text-[var(--danger)] hover:bg-[var(--surface-2)] transition-colors cursor-pointer"
                  @click="handleLogout"
                >
                  Sign Out
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <nav
        v-if="menuOpen"
        class="md:hidden absolute left-0 right-0 top-[60px] border-b border-[var(--border)] bg-[var(--surface)] px-4 py-3 flex flex-col gap-1 shadow-lg"
      >
        <RouterLink
          v-for="item in navItems"
          :key="item.to"
          :to="item.to"
          active-class="bg-[var(--brand-900)] text-[var(--brand-300)]"
          class="rounded-lg px-3 py-2 text-xs font-bold tracking-wide text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
        >
          {{ item.label }}
        </RouterLink>
      </nav>
    </header>

    <main :class="auth.user ? 'flex-1 max-w-6xl w-full mx-auto p-4 sm:p-6' : 'flex-1'">
      <RouterView />
    </main>
  </div>
</template>
