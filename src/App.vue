<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, type Component } from 'vue';
import {
  Activity,
  BarChart3,
  Bell,
  ClipboardList,
  DoorOpen,
  LayoutDashboard,
  LogOut,
  Menu,
  MonitorSmartphone,
  QrCode,
  Settings,
  ShieldAlert,
  UserCheck,
  Users,
  X,
} from 'lucide-vue-next';
import DashboardView from './components/DashboardView.vue';
import GateTerminal from './components/GateTerminal.vue';
import LoginScreen from './components/LoginScreen.vue';
import OperationsViews from './components/OperationsViews.vue';
import PinnaCleWordmark from './components/PinnaCleWordmark.vue';
import { usePinnaCleStore } from './composables/usePinnaCleStore';
import { ASSETS, type NavSection, type RoleName } from './types';

interface NavItemConfig {
  id: NavSection;
  label: string;
  roles: RoleName[];
  icon: Component;
}

const NAV_ITEMS: NavItemConfig[] = [
  { id: 'dashboard', label: 'Dashboard', roles: ['admin', 'guard', 'registrar'], icon: LayoutDashboard },
  { id: 'live-monitor', label: 'Live Monitor', roles: ['admin', 'guard'], icon: Activity },
  { id: 'entry-logs', label: 'Entry & Exit Logs', roles: ['admin', 'guard', 'registrar'], icon: ClipboardList },
  { id: 'users', label: 'Users & Biometrics', roles: ['admin', 'registrar'], icon: Users },
  { id: 'visitors', label: 'Visitors & QR Pass', roles: ['admin', 'guard', 'registrar'], icon: QrCode },
  { id: 'alerts', label: 'Security Alerts', roles: ['admin', 'guard'], icon: ShieldAlert },
  { id: 'reports', label: 'Reports & Export', roles: ['admin', 'registrar'], icon: BarChart3 },
  { id: 'gates', label: 'Gates & Devices', roles: ['admin'], icon: DoorOpen },
  { id: 'settings', label: 'Thresholds & Rules', roles: ['admin'], icon: Settings },
  { id: 'my-access', label: 'My Campus Access', roles: ['student'], icon: UserCheck },
];

const {
  isDark,
  viewMode,
  accounts,
  currentUser,
  activeNav,
  mobileNavOpen,
  gates,
  logs,
  alerts,
  visitors,
  rules,
  strictThreshold,
  looseThreshold,
  todayEntries,
  todayDenied,
  now,
  firebaseUser,
  authLoading,
  authError,
  insideCount,
  openAlertsCount,
  handleGoogleSignIn,
  handleLogin,
  handleSignOut,
  handleCommitDecision,
  handleSimulateLiveScan,
  handleToggleCredential,
  handleIssueCredential,
  handleRecordConsent,
  handleEnrollSample,
  handleCreateVisitor,
  handleResolveAlert,
  handleUpdateThresholds,
  handleToggleRule,
} = usePinnaCleStore();

const desktopSidebarOpen = ref(true);
const activeHeaderMenu = ref<'alerts' | 'profile' | null>(null);
const headerActionsRef = ref<HTMLElement | null>(null);

const visibleNavItems = computed(() =>
  NAV_ITEMS.filter((item) => item.roles.includes(currentUser.value.role))
);

const canViewAlerts = computed(() =>
  visibleNavItems.value.some((i) => i.id === 'alerts')
);

const openAlertsList = computed(() =>
  alerts.value.filter((a) => a.status === 'open').slice(0, 4)
);

const dateDayName = computed(() =>
  now.value.toLocaleDateString(undefined, { weekday: 'long' })
);
const dateFull = computed(() =>
  now.value.toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' })
);
const liveClock = computed(() =>
  now.value.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
);

const toggleSidebar = () => {
  if (typeof window !== 'undefined' && window.innerWidth >= 1024) {
    desktopSidebarOpen.value = !desktopSidebarOpen.value;
  } else {
    mobileNavOpen.value = !mobileNavOpen.value;
  }
};

const handleBrandHome = () => {
  activeNav.value = currentUser.value.role === 'student' ? 'my-access' : 'dashboard';
  activeHeaderMenu.value = null;
};

const handleOutsideClick = (event: MouseEvent) => {
  if (
    activeHeaderMenu.value &&
    headerActionsRef.value &&
    !headerActionsRef.value.contains(event.target as Node)
  ) {
    activeHeaderMenu.value = null;
  }
};

const handleKeyDown = (event: KeyboardEvent) => {
  if (event.key === 'Escape') {
    activeHeaderMenu.value = null;
  }
};

onMounted(() => {
  window.addEventListener('click', handleOutsideClick);
  window.addEventListener('keydown', handleKeyDown);
});

onUnmounted(() => {
  window.removeEventListener('click', handleOutsideClick);
  window.removeEventListener('keydown', handleKeyDown);
});
</script>

<template>
  <LoginScreen
    v-if="viewMode === 'login'"
    :accounts="accounts"
    :is-dark="isDark"
    :auth-loading="authLoading"
    :auth-error="authError"
    @toggle-theme="isDark = !isDark"
    @login="handleLogin"
    @open-terminal="viewMode = 'terminal'"
    @google-sign-in="handleGoogleSignIn"
  />

  <GateTerminal
    v-else-if="viewMode === 'terminal'"
    :gates="gates"
    :accounts="accounts"
    :visitors="visitors"
    :strict-threshold="strictThreshold"
    :loose-threshold="looseThreshold"
    @exit-terminal="viewMode = 'app'"
    @commit-decision="handleCommitDecision"
  />

  <div v-else class="min-h-screen flex flex-col bg-[var(--bg)] text-[var(--text)]">
    <!-- PinnaCle Top Header Bar matching reference design -->
    <header class="sticky top-0 z-40 h-[60px] border-b border-[var(--border)] bg-[var(--surface)] px-4 sm:px-6 flex items-center justify-between gap-4 shrink-0">
      <div class="flex items-center gap-6 sm:gap-10 min-w-0">
        <button
          type="button"
          class="flex items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-500)] rounded-md cursor-pointer shrink-0"
          aria-label="PinnaCle Gate Home"
          @click="handleBrandHome"
        >
          <PinnaCleWordmark size="md" />
        </button>

        <div class="flex items-center gap-2.5 sm:gap-3 min-w-0 text-xs sm:text-sm">
          <span class="font-mono-tabular font-bold tracking-wide text-[var(--text)] shrink-0">
            {{ currentUser.displayId }}
          </span>
          <span class="text-[var(--text-muted)]/50 select-none shrink-0" aria-hidden="true">|</span>
          <span class="font-bold uppercase tracking-wide text-[#16a34a] truncate">
            {{ currentUser.fullName }}
          </span>
        </div>
      </div>

      <!-- Right 4 Emerald Utility Icons matching PinnaCle header -->
      <div ref="headerActionsRef" class="relative flex items-center gap-1 sm:gap-2 shrink-0">
        <button
          type="button"
          aria-label="Toggle navigation menu"
          :aria-expanded="desktopSidebarOpen || mobileNavOpen"
          class="h-10 w-10 inline-flex items-center justify-center rounded-lg text-[#16a34a] hover:bg-[var(--surface-2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-500)] transition-colors cursor-pointer"
          @click="toggleSidebar"
        >
          <Menu class="h-5 w-5" stroke-width="2.2" />
        </button>

        <button
          type="button"
          :aria-label="isDark ? 'Switch to light mode' : 'Switch to dark mode'"
          class="h-10 w-10 inline-flex items-center justify-center rounded-lg text-[#16a34a] hover:bg-[var(--surface-2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-500)] transition-colors cursor-pointer"
          @click="isDark = !isDark"
        >
          <svg class="h-[18px] w-[18px]" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M12 2a10 10 0 1 0 0 20V2zm0-2a12 12 0 1 1 0 24A12 12 0 0 1 12 0z" />
          </svg>
        </button>

        <button
          type="button"
          aria-label="Notifications and security alerts"
          :aria-expanded="activeHeaderMenu === 'alerts'"
          class="relative h-10 w-10 inline-flex items-center justify-center rounded-lg text-[#16a34a] hover:bg-[var(--surface-2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-500)] transition-colors cursor-pointer"
          @click.stop="activeHeaderMenu = activeHeaderMenu === 'alerts' ? null : 'alerts'"
        >
          <Bell class="h-[18px] w-[18px] fill-current" />
          <span
            v-if="canViewAlerts && openAlertsCount > 0"
            class="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-[var(--danger)] text-white text-[10px] font-extrabold leading-4 text-center tabular-nums"
          >
            {{ openAlertsCount }}
          </span>
        </button>

        <button
          type="button"
          aria-label="Account and session menu"
          :aria-expanded="activeHeaderMenu === 'profile'"
          class="h-10 w-10 inline-flex items-center justify-center rounded-lg text-[#16a34a] hover:bg-[var(--surface-2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-500)] transition-colors cursor-pointer"
          @click.stop="activeHeaderMenu = activeHeaderMenu === 'profile' ? null : 'profile'"
        >
          <svg class="h-[22px] w-[22px]" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 4a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7zm0 14c-2.67 0-5.04-1.26-6.56-3.22.05-2.16 4.38-3.35 6.56-3.35 2.17 0 6.51 1.19 6.56 3.35A8.22 8.22 0 0 1 12 20z" />
          </svg>
        </button>

        <!-- Alerts & Activity Popover -->
        <div
          v-if="activeHeaderMenu === 'alerts'"
          class="absolute right-0 top-[54px] w-80 rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] shadow-xl p-4 space-y-3 z-50"
        >
          <div class="flex items-center justify-between border-b border-[var(--border)] pb-2.5">
            <p class="text-xs font-bold uppercase tracking-wider text-[var(--text)]">
              Gate Alerts &amp; Activity
            </p>
            <span class="font-mono-tabular text-xs font-semibold text-[var(--warning)]">
              {{ openAlertsCount }} open
            </span>
          </div>

          <div v-if="canViewAlerts && openAlertsList.length > 0" class="space-y-2 max-h-60 overflow-y-auto">
            <div
              v-for="item in openAlertsList"
              :key="item.id"
              class="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] p-2.5 space-y-0.5"
            >
              <div class="flex items-center justify-between gap-2 text-xs">
                <span class="font-bold text-[var(--danger)]">{{ item.type }}</span>
                <span class="font-mono-tabular text-[11px] text-[var(--text-muted)]">{{ item.createdAt }}</span>
              </div>
              <p class="text-xs font-semibold text-[var(--text)] truncate">{{ item.personName }}</p>
              <p class="text-[11px] text-[var(--text-muted)]">{{ item.gateName }}</p>
            </div>
          </div>
          <div v-else class="py-3 text-center text-xs text-[var(--text-muted)]">
            No open security alerts right now.
          </div>

          <div class="pt-1 flex items-center justify-between gap-2 border-t border-[var(--border)]">
            <button
              v-if="canViewAlerts"
              type="button"
              class="w-full rounded-lg bg-[var(--brand-500)] hover:bg-[var(--brand-600)] py-2 px-3 text-xs font-bold text-white transition-colors cursor-pointer"
              @click="activeNav = 'alerts'; activeHeaderMenu = null"
            >
              Open Security Alerts
            </button>
            <button
              v-else
              type="button"
              class="w-full rounded-lg bg-[var(--brand-500)] hover:bg-[var(--brand-600)] py-2 px-3 text-xs font-bold text-white transition-colors cursor-pointer"
              @click="activeNav = 'my-access'; activeHeaderMenu = null"
            >
              View My Access History
            </button>
          </div>
        </div>

        <!-- Account & Session Popover -->
        <div
          v-if="activeHeaderMenu === 'profile'"
          class="absolute right-0 top-[54px] w-72 rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] shadow-xl p-4 space-y-3 z-50"
        >
          <div class="space-y-1 border-b border-[var(--border)] pb-3">
            <p class="text-sm font-bold text-[var(--text)] truncate">{{ currentUser.fullName }}</p>
            <p class="text-xs font-mono-tabular text-[var(--brand-300)]">
              {{ currentUser.displayId }} · {{ currentUser.department }}
            </p>
            <p class="text-[11px] text-[var(--text-muted)] capitalize">
              Role: {{ currentUser.role }} · {{ firebaseUser ? 'Cloud Synced' : 'Local Preview' }}
            </p>
          </div>

          <div class="space-y-2">
            <button
              v-if="!firebaseUser"
              type="button"
              :disabled="authLoading"
              class="w-full rounded-lg bg-[var(--brand-500)] hover:bg-[var(--brand-600)] py-2 px-3 text-xs font-bold text-white transition-colors cursor-pointer disabled:opacity-50"
              @click="handleGoogleSignIn(); activeHeaderMenu = null"
            >
              {{ authLoading ? 'Connecting Google...' : 'Sign in with Google (Cloud Sync)' }}
            </button>

            <button
              v-if="currentUser.role !== 'student'"
              type="button"
              class="w-full flex items-center justify-center gap-2 rounded-lg border border-[var(--brand-500)] bg-[var(--brand-900)] py-2 px-3 text-xs font-bold text-[var(--brand-300)] hover:opacity-90 transition-opacity cursor-pointer"
              @click="viewMode = 'terminal'; activeHeaderMenu = null"
            >
              <MonitorSmartphone class="h-3.5 w-3.5" />
              <span>Open Gate Terminal</span>
            </button>

            <button
              type="button"
              class="w-full flex items-center justify-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] hover:bg-[var(--bg)] py-2 px-3 text-xs font-semibold text-[var(--text)] transition-colors cursor-pointer"
              @click="handleSignOut(); activeHeaderMenu = null"
            >
              <LogOut class="h-3.5 w-3.5" />
              <span>{{ firebaseUser ? 'Sign Out' : 'Switch Account / Login' }}</span>
            </button>
          </div>
        </div>
      </div>
    </header>

    <div class="flex-1 flex min-h-0 relative">
      <!-- Mobile Sidebar Backdrop -->
      <div
        v-if="mobileNavOpen"
        class="fixed inset-0 z-40 bg-black/60 lg:hidden"
        aria-hidden="true"
        @click="mobileNavOpen = false"
      />

      <!-- Left PinnaCle Emerald Sidebar (~250px) -->
      <aside
        :class="[
          'fixed inset-y-0 left-0 z-50 w-[250px] shrink-0 bg-[var(--sidebar)] text-white flex flex-col border-r border-white/10 transition-transform duration-200 lg:static',
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0',
          desktopSidebarOpen ? 'lg:flex' : 'lg:hidden',
        ]"
      >
        <div class="h-[60px] px-4 flex items-center justify-between border-b border-white/10 shrink-0">
          <div class="flex items-center gap-3 min-w-0">
            <div class="h-9 w-9 rounded-full overflow-hidden border border-white/25 bg-white p-0.5 shrink-0">
              <img
                :src="ASSETS.universityCrest"
                alt="University of Cabuyao official seal"
                referrerPolicy="no-referrer"
                class="h-full w-full object-contain"
              />
            </div>
            <div class="min-w-0">
              <p class="text-sm font-extrabold tracking-tight truncate">
                <span class="text-[var(--brand-300)]">P</span>innaCle Gate
              </p>
              <p class="text-[10px] uppercase tracking-widest text-white/65 truncate">
                Univ. of Cabuyao
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close navigation"
            class="lg:hidden p-1.5 rounded-md text-white/75 hover:text-white cursor-pointer"
            @click="mobileNavOpen = false"
          >
            <X class="h-4 w-4" />
          </button>
        </div>

        <!-- Campus Status Summary Block -->
        <div class="mx-3 mt-4 rounded-[var(--radius-input)] border border-white/10 bg-black/25 p-3.5 space-y-2">
          <div class="flex items-center justify-between text-[11px] uppercase tracking-wider text-white/65">
            <span>Campus Status</span>
            <span class="font-bold text-[var(--brand-300)]">
              {{ firebaseUser ? 'CLOUD' : 'PREVIEW' }}
            </span>
          </div>
          <div class="flex items-baseline justify-between">
            <span class="text-xs text-white/80">Inside Campus</span>
            <span class="text-lg font-extrabold tabular-nums text-white">
              {{ insideCount.toLocaleString() }}
            </span>
          </div>
          <div class="flex items-baseline justify-between text-xs text-white/70">
            <span>Active Gates</span>
            <span class="font-mono-tabular font-semibold text-[var(--brand-300)]">
              {{ gates.filter((g) => g.online).length }} / {{ gates.length }} Online
            </span>
          </div>
        </div>

        <!-- Role-Filtered Navigation Links -->
        <nav class="flex-1 overflow-y-auto px-3 py-4 space-y-1" aria-label="Main navigation">
          <button
            v-for="item in visibleNavItems"
            :key="item.id"
            type="button"
            :class="[
              'w-full flex items-center justify-between gap-2.5 rounded-[var(--radius-input)] px-3 py-2.5 text-sm font-semibold transition-colors cursor-pointer',
              activeNav === item.id
                ? 'bg-[var(--brand-600)] text-white'
                : 'text-white/75 hover:bg-white/10 hover:text-white',
            ]"
            @click="activeNav = item.id; mobileNavOpen = false"
          >
            <span class="flex items-center gap-2.5 truncate">
              <component :is="item.icon" class="h-4 w-4 shrink-0" />
              <span class="truncate">{{ item.label }}</span>
            </span>
            <span
              v-if="item.id === 'alerts' && openAlertsCount > 0"
              class="font-mono-tabular text-xs font-bold text-[var(--warning)]"
            >
              {{ openAlertsCount }}
            </span>
          </button>
        </nav>

        <!-- Bottom Gate Nodes + Kiosk Launcher -->
        <div class="p-3 border-t border-white/10 space-y-3 shrink-0">
          <div class="space-y-1.5 px-1">
            <p class="text-[10px] font-bold uppercase tracking-widest text-white/55">
              Campus Gate Nodes
            </p>
            <div v-for="g in gates" :key="g.id" class="flex items-center justify-between text-xs">
              <span class="text-white/85 truncate">{{ g.name }}</span>
              <span class="font-mono-tabular text-[11px] font-semibold text-[var(--brand-300)]">
                {{ g.online ? 'ONLINE' : 'OFFLINE' }}
              </span>
            </div>
          </div>

          <button
            type="button"
            class="w-full flex items-center justify-center gap-2 rounded-full bg-[var(--brand-500)] hover:bg-[var(--brand-600)] py-2 px-4 text-xs font-bold uppercase tracking-wider text-white transition-colors cursor-pointer whitespace-nowrap"
            @click="viewMode = 'terminal'"
          >
            <MonitorSmartphone class="h-3.5 w-3.5 shrink-0" />
            <span>Gate Terminal</span>
          </button>
        </div>
      </aside>

      <!-- Main Column: Workspace Content + RightRail -->
      <div class="flex-1 min-w-0 flex flex-col">

      <div class="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto flex flex-col xl:flex-row gap-6 items-start">
        <main class="flex-1 min-w-0 w-full">
          <DashboardView
            v-if="activeNav === 'dashboard'"
            :current-user="currentUser"
            :inside-count="insideCount"
            :today-entries="todayEntries"
            :today-denied="todayDenied"
            :open-alerts-count="openAlertsCount"
            :logs="logs"
            @navigate="(sec) => (activeNav = sec)"
            @open-terminal="viewMode = 'terminal'"
            @simulate-live-scan="handleSimulateLiveScan"
          />
          <OperationsViews
            v-else
            :section="activeNav"
            :current-user="currentUser"
            :accounts="accounts"
            :gates="gates"
            :logs="logs"
            :alerts="alerts"
            :visitors="visitors"
            :rules="rules"
            :strict-threshold="strictThreshold"
            :loose-threshold="looseThreshold"
            @toggle-credential="handleToggleCredential"
            @issue-credential="handleIssueCredential"
            @record-consent="handleRecordConsent"
            @enroll-sample="handleEnrollSample"
            @create-visitor="handleCreateVisitor"
            @resolve-alert="handleResolveAlert"
            @update-thresholds="handleUpdateThresholds"
            @toggle-rule="handleToggleRule"
            @open-terminal="viewMode = 'terminal'"
          />
        </main>

        <aside v-if="activeNav === 'dashboard'" class="w-full xl:w-[320px] shrink-0 space-y-5">
          <section class="rounded-[var(--radius-card)] bg-brand-gradient p-5 text-white shadow-sm space-y-3">
            <div class="flex items-center justify-between text-xs uppercase tracking-widest text-white/80">
              <span>{{ dateDayName }}</span>
              <span>PNC Gate</span>
            </div>
            <p class="text-3xl font-extrabold font-mono-tabular tracking-tight">
              {{ liveClock }}
            </p>
            <p class="text-xs font-medium text-white/85">{{ dateFull }}</p>
            <div class="pt-2 border-t border-white/15 flex items-center justify-between text-[11px] text-white/80">
              <span>Katapatan Main Campus</span>
              <span class="font-semibold text-[var(--brand-300)]">
                {{ firebaseUser ? 'Cloud Synced' : 'Local Preview' }}
              </span>
            </div>
          </section>

          <section class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
            <div class="flex items-center justify-between">
              <h2 class="text-sm font-bold text-[var(--brand-300)]">Gate Status</h2>
              <span class="text-xs font-mono-tabular text-[var(--text-muted)]">
                {{ gates.length }} Terminals
              </span>
            </div>
            <div class="space-y-3">
              <div
                v-for="gate in gates"
                :key="gate.id"
                class="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] p-3 space-y-1"
              >
                <div class="flex items-center justify-between">
                  <span class="text-sm font-bold text-[var(--text)]">{{ gate.name }}</span>
                  <span class="text-xs font-bold text-[var(--success)]">
                    {{ gate.online ? 'ONLINE' : 'OFFLINE' }}
                  </span>
                </div>
                <p class="text-xs text-[var(--text-muted)]">{{ gate.location }}</p>
                <div class="flex items-center justify-between text-[11px] font-mono-tabular text-[var(--text-muted)] pt-1">
                  <span>Lane: {{ gate.directionMode }}</span>
                  <span>Heartbeat: {{ gate.lastSeen }}</span>
                </div>
              </div>
            </div>
            <button
              type="button"
              class="w-full rounded-full bg-[var(--brand-500)] hover:bg-[var(--brand-600)] py-2.5 text-xs font-bold uppercase tracking-wider text-white transition-colors cursor-pointer"
              @click="viewMode = 'terminal'"
            >
              Open Gate Terminal
            </button>
          </section>

          <section class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
            <h2 class="text-sm font-bold text-[var(--brand-300)]">
              Biometric Engine Policy
            </h2>
            <div class="space-y-2 text-xs">
              <div class="flex justify-between">
                <span class="text-[var(--text-muted)]">Strict Threshold (1:1)</span>
                <span class="font-mono-tabular font-bold text-[var(--text)]">
                  &le; {{ strictThreshold.toFixed(2) }}
                </span>
              </div>
              <div class="flex justify-between">
                <span class="text-[var(--text-muted)]">Retry Zone Max</span>
                <span class="font-mono-tabular font-bold text-[var(--text)]">
                  &le; {{ looseThreshold.toFixed(2) }}
                </span>
              </div>
              <div class="flex justify-between">
                <span class="text-[var(--text-muted)]">RA 10173 Consented</span>
                <span class="font-mono-tabular font-bold text-[var(--success)]">
                  {{ accounts.filter((a) => a.consented).length }} / {{ accounts.length }} Users
                </span>
              </div>
            </div>
          </section>
        </aside>
      </div>
    </div>
    </div>
  </div>
</template>
