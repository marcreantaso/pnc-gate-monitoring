<script setup lang="ts">
import { onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import AppSidebar from './components/layout/AppSidebar.vue';
import AppTopbar from './components/layout/AppTopbar.vue';
import ToastHost from './components/ui/ToastHost.vue';
import { useRealtime } from './composables/useRealtime';
import { disableRealtime, enableRealtime } from './services/realtime';
import { useAlertsStore } from './stores/alerts';
import { useAuthStore } from './stores/auth';

const auth = useAuthStore();
const alerts = useAlertsStore();
const route = useRoute();

const SIDEBAR_KEY = 'pnca:sidebar-collapsed';
const sidebarCollapsed = ref(
  typeof localStorage !== 'undefined' && localStorage.getItem(SIDEBAR_KEY) === '1',
);
const mobileSidebarOpen = ref(false);

function toggleSidebar() {
  if (window.innerWidth < 768) {
    mobileSidebarOpen.value = !mobileSidebarOpen.value;
  } else {
    sidebarCollapsed.value = !sidebarCollapsed.value;
    localStorage.setItem(SIDEBAR_KEY, sidebarCollapsed.value ? '1' : '0');
  }
}

watch(
  () => route.fullPath,
  () => {
    mobileSidebarOpen.value = false;
  },
);

const { status: realtimeStatus } = useRealtime({
  events: [{ channel: 'alerts', event: '.alert.raised' }],
  onPoll: () => (auth.user ? alerts.refreshOpenCount() : undefined),
});

watch(
  () => auth.user,
  (user) => {
    if (user) {
      enableRealtime();
    } else {
      disableRealtime();
    }
  },
  { immediate: true },
);

onMounted(() => {
  if (auth.user) {
    void alerts.refreshOpenCount();
  }
});
</script>

<template>
  <div
    :class="auth.user
      ? 'h-screen flex flex-col bg-[var(--bg)] text-[var(--text)] overflow-hidden'
      : 'min-h-screen flex flex-col bg-[var(--bg)] text-[var(--text)]'"
  >
    <AppTopbar v-if="auth.user" :realtime-status="realtimeStatus" @toggle-sidebar="toggleSidebar" />

    <div
      v-if="auth.user && (realtimeStatus === 'reconnecting' || realtimeStatus === 'offline')"
      class="shrink-0 border-b border-[var(--border)] bg-[var(--surface-2)] px-4 py-1.5 text-center text-xs font-semibold text-[var(--warning)]"
      role="status"
    >
      {{ realtimeStatus === 'offline' ? 'Live updates off. Refreshing every 5 seconds.' : 'Reconnecting…' }}
    </div>

    <div v-if="auth.user" class="flex flex-1 min-h-0">
      <AppSidebar :collapsed="sidebarCollapsed" :mobile-open="mobileSidebarOpen" />

      <div
        v-if="mobileSidebarOpen"
        class="fixed inset-0 top-[60px] bg-black/50 z-30 md:hidden"
        aria-hidden="true"
        @click="mobileSidebarOpen = false"
      />

      <main class="flex-1 min-w-0 overflow-y-auto">
        <div class="max-w-6xl w-full mx-auto p-4 sm:p-6">
          <RouterView />
        </div>
      </main>
    </div>

    <main v-else class="flex-1">
      <RouterView />
    </main>

    <ToastHost />
  </div>
</template>
