<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { Menu } from 'lucide-vue-next';
import PnCgaBrand from '../PnCgaBrand.vue';
import ThemeToggle from '../ui/ThemeToggle.vue';
import { useAlertsStore } from '../../stores/alerts';
import { useAuthStore } from '../../stores/auth';

const props = defineProps<{ realtimeStatus?: 'connected' | 'reconnecting' | 'offline' }>();
const emit = defineEmits<{ 'toggle-sidebar': [] }>();

const auth = useAuthStore();
const alerts = useAlertsStore();
const router = useRouter();

const search = ref('');
const live = computed(() => (props.realtimeStatus ?? 'connected') === 'connected');

function submitSearch() {
  const q = search.value.trim();
  if (!q) return;
  void router.push({ path: '/enrollment', query: { q } });
}

const profileOpen = ref(false);
const headerRef = ref<HTMLElement | null>(null);

const roleLabel = computed(() => {
  if (!auth.user?.role) return 'STUDENT';
  return auth.user.role === 'admin' ? 'SYSTEM ADMINISTRATOR' : auth.user.role.toUpperCase();
});

function handleOutsideClick(event: MouseEvent) {
  if (headerRef.value && !headerRef.value.contains(event.target as Node)) {
    profileOpen.value = false;
  }
}

onMounted(() => document.addEventListener('click', handleOutsideClick));
onUnmounted(() => document.removeEventListener('click', handleOutsideClick));

async function handleLogout() {
  profileOpen.value = false;
  await auth.logout();
  await router.push('/login');
}
</script>

<template>
  <header
    ref="headerRef"
    class="sticky top-0 z-30 h-[60px] shrink-0 border-b border-[var(--border)] bg-[var(--surface)] px-4 sm:px-6"
  >
    <div class="flex h-full items-center justify-between gap-4">
      <div class="flex items-center gap-3 sm:gap-6 min-w-0 [&_.brand-suffix]:hidden min-[480px]:[&_.brand-suffix]:inline">
        <RouterLink to="/monitoring" class="shrink-0 focus:outline-none">
          <PnCgaBrand size="md" />
        </RouterLink>

        <div v-if="auth.user" class="hidden sm:flex items-center gap-3 text-[13px] tracking-wide min-w-0">
          <span class="font-mono-tabular font-semibold text-[var(--text)]">{{ auth.user.displayId }}</span>
          <span class="text-[var(--border)]">|</span>
          <span class="font-bold uppercase text-[var(--brand-300)] truncate">{{ roleLabel }}</span>
        </div>
      </div>

      <div v-if="live" class="hidden md:flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1 text-[11px] text-[var(--text-muted)]">
        <span class="relative flex h-2 w-2">
          <span class="absolute inline-flex h-full w-full animate-ping rounded-full bg-[var(--brand-500)] opacity-60" />
          <span class="relative inline-flex h-2 w-2 rounded-full bg-[var(--brand-500)]" />
        </span>
        <span class="font-semibold text-[var(--text)]">Connected</span>
        <span class="text-[var(--border)]">|</span>
        <span>System Live</span>
      </div>

      <div class="flex items-center gap-1.5 sm:gap-2 shrink-0">
        <form class="flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5" role="search" @submit.prevent="submitSearch">
          <button type="submit" aria-label="Search" class="text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer">
            <svg viewBox="0 0 24 24" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="2">
              <circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" />
            </svg>
          </button>
          <input
            v-model="search"
            type="search"
            placeholder="Search"
            aria-label="Search people"
            class="w-20 sm:w-36 min-w-0 bg-transparent text-xs text-[var(--text)] placeholder:text-[var(--text-muted)] focus:outline-none"
            @keydown.esc="search = ''"
          />
        </form>

        <button
          type="button"
          aria-label="Toggle sidebar"
          class="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--brand-500)] hover:bg-[var(--surface-2)] hover:text-[var(--brand-300)] transition-colors cursor-pointer"
          @click="emit('toggle-sidebar')"
        >
          <Menu class="h-5 w-5" />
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

        <div v-if="auth.user" class="relative">
          <button
            type="button"
            aria-label="Account menu"
            class="inline-flex h-9 w-9 items-center justify-center rounded-full text-[var(--brand-500)] hover:bg-[var(--surface-2)] hover:text-[var(--brand-300)] transition-colors cursor-pointer"
            @click="profileOpen = !profileOpen"
          >
            <svg viewBox="0 0 24 24" class="h-5 w-5" fill="currentColor">
              <path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2Zm0 4a3.2 3.2 0 1 1-3.2 3.2A3.2 3.2 0 0 1 12 6Zm0 14a7.6 7.6 0 0 1-5.6-2.45 4.85 4.85 0 0 1 11.2 0A7.6 7.6 0 0 1 12 20Z" />
            </svg>
          </button>

          <div
            v-if="profileOpen"
            class="absolute right-0 mt-2 w-60 rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-3 shadow-lg space-y-2.5 z-40"
          >
            <div>
              <p class="text-sm font-bold text-[var(--text)] truncate">{{ auth.user.fullName }}</p>
              <p class="text-xs font-mono-tabular text-[var(--text-muted)]">
                {{ auth.user.displayId }} · {{ auth.user.department }}
              </p>
              <p v-if="auth.user.role" class="mt-1 text-[11px] font-bold uppercase tracking-wider text-[var(--brand-300)]">
                {{ roleLabel }}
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
  </header>
</template>
