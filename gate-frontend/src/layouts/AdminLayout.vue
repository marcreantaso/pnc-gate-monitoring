<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import PnCgaBrand from '@/components/brand/PnCgaBrand.vue'
import UniversityCrest from '@/components/brand/UniversityCrest.vue'
import AccountMenu from '@/components/ui/AccountMenu.vue'
import ThemeToggle from '@/components/ui/ThemeToggle.vue'
import { useToast } from '@/composables/useToast'
import { ADMIN_NAV_GROUPS } from '@/constants/navigation'
import { useAdminStore } from '@/stores/adminStore'
import { useAuthStore } from '@/stores/authStore'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const adminStore = useAdminStore()
const { showToast } = useToast()

const mobileSidebarOpen = ref(false)
const pageTitle = computed(() => route.meta?.title || 'Dashboard')

const NAV_ICON_PATHS = {
  dashboard: 'M3 13h8V3H3v10Zm0 8h8v-6H3v6Zm10 0h8V11h-8v10Zm0-18v6h8V3h-8Z',
  students: 'M16 11a4 4 0 1 0-8 0 4 4 0 0 0 8 0ZM4 20a6 6 0 0 1 16 0',
  registrations: 'M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M9 5a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2M9 5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2m-6 8 2 2 4-4',
  'not-registered': 'M12 9v4m0 4h.01M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z',
  cameras: 'M15 10l4.55-2.28A1 1 0 0 1 21 8.62v6.76a1 1 0 0 1-1.45.9L15 14M4 8h9a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2Z',
  live: 'M12 12m-3 0a3 3 0 1 0 6 0 3 3 0 1 0-6 0M5.64 5.64a9 9 0 0 0 0 12.72m12.72-12.72a9 9 0 0 1 0 12.72',
  logs: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
  inside: 'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2m8-10a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm14-1-3 3-1.5-1.5',
  reports: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6Zm0 0v6h6M8 13h8m-8 4h5',
  users: 'M12 2 4 5v6.09c0 5.05 3.41 9.76 8 10.91 4.59-1.15 8-5.86 8-10.91V5l-8-3Zm0 7a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5Z',
  audit: 'M12 8v4l3 3m6-3a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z',
  health: 'M22 12h-4l-3 9L9 3l-3 9H2',
  settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm7.4-2.5a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z',
}

watch(
  () => route.fullPath,
  () => {
    mobileSidebarOpen.value = false
  },
)

function isNavActive(item) {
  if (route.path === item.route) return true
  if (item.id === 'registrations' && route.name === 'admin-review') return true
  return false
}

function handleQuickSearch() {
  if (route.path !== '/admin/students') {
    router.push('/admin/students')
  }
}

function handleSignOut() {
  auth.signOut()
  showToast('Signed out of Admin Console.', 'info')
  router.push('/login/admin')
}
</script>

<template>
  <div class="admin-layout">
    <div
      v-if="mobileSidebarOpen"
      class="sidebar-backdrop"
      @click="mobileSidebarOpen = false"
    />

    <aside
      class="admin-sidebar no-print"
      :class="{ 'admin-sidebar--open': mobileSidebarOpen }"
    >
      <div class="admin-sidebar__brand">
        <RouterLink to="/admin/dashboard" class="brand-lockup" @click="mobileSidebarOpen = false">
          <UniversityCrest :size="30" />
          <PnCgaBrand size="sm" />
        </RouterLink>
        <button
          type="button"
          class="mobile-close-btn"
          aria-label="Close navigation"
          @click="mobileSidebarOpen = false"
        >
          <svg viewBox="0 0 24 24" class="icon-20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round">
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>
      </div>

      <nav class="admin-sidebar__nav" aria-label="Admin sidebar navigation">
        <div v-for="group in ADMIN_NAV_GROUPS" :key="group.group" class="nav-group">
          <div class="nav-group__label">{{ group.group }}</div>
          <div class="nav-group__items">
            <RouterLink
              v-for="item in group.items"
              :key="item.id"
              :to="item.route"
              class="sidebar-link"
              :class="{ 'sidebar-link--active': isNavActive(item) }"
              @click="mobileSidebarOpen = false"
            >
              <span class="sidebar-link__main">
                <svg
                  viewBox="0 0 24 24"
                  class="sidebar-link__icon"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.9"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  aria-hidden="true"
                >
                  <path :d="NAV_ICON_PATHS[item.id] || NAV_ICON_PATHS.dashboard" />
                </svg>
                <span>{{ item.label }}</span>
              </span>
              <span
                v-if="item.id === 'registrations' && adminStore.pendingCount > 0"
                class="sidebar-badge"
              >
                {{ adminStore.pendingCount }}
              </span>
            </RouterLink>
          </div>
        </div>
      </nav>
    </aside>

    <div class="admin-workspace">
      <header class="admin-topbar no-print">
        <div class="admin-topbar__left">
          <button
            type="button"
            class="mobile-menu-btn"
            aria-label="Toggle navigation menu"
            @click="mobileSidebarOpen = true"
          >
            <svg viewBox="0 0 24 24" class="icon-20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round">
              <path d="M4 7h16M4 12h16M4 17h16" />
            </svg>
          </button>

          <h1 class="admin-topbar__title">{{ pageTitle }}</h1>

          <div class="admin-identity">
            <span class="admin-identity__sep" aria-hidden="true">|</span>
            <span class="font-mono-tabular admin-identity__id">{{ auth.user?.id || 'ADMIN001' }}</span>
            <span class="admin-identity__sep" aria-hidden="true">·</span>
            <span class="admin-identity__name">{{ auth.user?.name || 'MISD Administrator' }}</span>
          </div>
        </div>

        <div class="admin-topbar__right">
          <div class="quick-search-wrap">
            <svg
              viewBox="0 0 24 24"
              class="quick-search__icon"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
            <input
              v-model="adminStore.globalSearchQuery"
              type="search"
              class="quick-search"
              placeholder="Search student or ID..."
              @keyup.enter="handleQuickSearch"
            />
          </div>

          <button
            type="button"
            class="alerts-pill-btn"
            aria-label="System alerts"
            @click="router.push('/admin/health')"
          >
            <svg
              viewBox="0 0 24 24"
              class="alerts-pill-btn__icon"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 0 1-3.46 0" />
            </svg>
            <span class="alerts-pill-btn__label">Alerts</span>
            <span class="alerts-pill-btn__count font-mono-tabular">{{ adminStore.activeAlertsCount }}</span>
          </button>

          <ThemeToggle :show-label="false" />

          <AccountMenu
            :full-name="auth.user?.name || 'MISD Administrator'"
            :display-id="auth.user?.id || 'ADMIN001'"
            :subtitle="auth.user?.email || 'admin.misd@pnc.edu.ph'"
            :role-label="auth.user?.adminRole || 'System Admin'"
            @sign-out="handleSignOut"
          />
        </div>
      </header>

      <main class="admin-main">
        <RouterView />
      </main>
    </div>
  </div>
</template>

<style scoped>
.admin-layout {
  min-height: 100vh;
  display: flex;
  background: var(--bg);
  color: var(--text);
}

.sidebar-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.55);
  z-index: 35;
}

@media (min-width: 1024px) {
  .sidebar-backdrop {
    display: none;
  }
}

.admin-sidebar {
  position: fixed;
  top: 0;
  bottom: 0;
  left: 0;
  z-index: 40;
  width: 268px;
  background: var(--surface);
  border-right: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  transform: translateX(-100%);
  transition: transform 180ms ease;
}

.admin-sidebar--open {
  transform: translateX(0);
}

@media (min-width: 1024px) {
  .admin-sidebar {
    position: sticky;
    top: 0;
    height: 100vh;
    transform: none;
    flex-shrink: 0;
  }
}

.admin-sidebar__brand {
  height: 60px;
  padding: 0 1rem;
  border-bottom: 1px solid var(--border);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.brand-lockup {
  display: inline-flex;
  align-items: center;
  gap: 0.625rem;
  min-width: 0;
  text-decoration: none;
}

.brand-lockup:hover {
  text-decoration: none;
}

.mobile-close-btn,
.mobile-menu-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2.25rem;
  height: 2.25rem;
  border: 0;
  border-radius: 9999px;
  background: transparent;
  color: var(--brand-500);
  cursor: pointer;
  flex-shrink: 0;
  transition:
    background-color 150ms ease,
    color 150ms ease;
}

.mobile-close-btn:hover,
.mobile-menu-btn:hover {
  background: var(--surface-2);
  color: var(--brand-300);
}

@media (min-width: 1024px) {
  .mobile-close-btn,
  .mobile-menu-btn {
    display: none;
  }
}

.icon-20 {
  width: 1.25rem;
  height: 1.25rem;
}

.admin-sidebar__nav {
  flex: 1;
  overflow-y: auto;
  padding: 1rem 0.75rem;
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}

.nav-group__label {
  padding: 0 0.75rem;
  margin-bottom: 0.375rem;
  font-size: 0.625rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.14em;
  color: var(--text-muted);
}

.nav-group__items {
  display: flex;
  flex-direction: column;
  gap: 0.1875rem;
}

.sidebar-link {
  height: 2.25rem;
  padding: 0 0.75rem;
  border-radius: 0.5rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  font-size: 0.75rem;
  font-weight: 700;
  letter-spacing: 0.025em;
  color: var(--text-muted);
  text-decoration: none;
  transition:
    background-color 150ms ease,
    color 150ms ease;
}

.sidebar-link:hover {
  color: var(--text);
  background: var(--surface-2);
  text-decoration: none;
}

.sidebar-link--active {
  background: var(--brand-900);
  color: var(--brand-300);
}

.sidebar-link__main {
  display: inline-flex;
  align-items: center;
  gap: 0.625rem;
  min-width: 0;
}

.sidebar-link__icon {
  width: 1rem;
  height: 1rem;
  flex-shrink: 0;
}

.sidebar-badge {
  padding: 0.0625rem 0.4375rem;
  border-radius: 9999px;
  border: 1px solid var(--pill-border);
  background: var(--pill-bg);
  color: var(--pill-text);
  font-size: 0.625rem;
  font-weight: 800;
}

.admin-workspace {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.admin-topbar {
  position: sticky;
  top: 0;
  z-index: 20;
  height: 60px;
  padding: 0 1rem;
  border-bottom: 1px solid var(--border);
  background: var(--surface);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}

@media (min-width: 640px) {
  .admin-topbar {
    padding: 0 1.5rem;
  }
}

.admin-topbar__left {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  min-width: 0;
}

.admin-topbar__title {
  margin: 0;
  font-size: 0.9375rem;
  font-weight: 800;
  letter-spacing: -0.01em;
  color: var(--text);
  white-space: nowrap;
}

.admin-identity {
  display: none;
  align-items: center;
  gap: 0.625rem;
  font-size: 0.8125rem;
  letter-spacing: 0.025em;
  min-width: 0;
}

@media (min-width: 1280px) {
  .admin-identity {
    display: flex;
  }
}

.admin-identity__sep {
  color: var(--border);
}

.admin-identity__id {
  font-weight: 600;
  color: var(--text);
  white-space: nowrap;
}

.admin-identity__name {
  font-weight: 700;
  text-transform: uppercase;
  color: var(--brand-300);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.admin-topbar__right {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-shrink: 0;
}

.quick-search-wrap {
  position: relative;
  display: none;
  align-items: center;
}

@media (min-width: 640px) {
  .quick-search-wrap {
    display: flex;
  }
}

.quick-search__icon {
  position: absolute;
  left: 0.6875rem;
  width: 0.9375rem;
  height: 0.9375rem;
  color: var(--text-muted);
  pointer-events: none;
}

.quick-search {
  width: 13.5rem;
  height: 2.125rem;
  border-radius: var(--radius-input);
  border: 1px solid var(--border);
  background: var(--surface-2);
  padding: 0 0.75rem 0 2.125rem;
  font-size: 0.8125rem;
  color: var(--text);
  transition: border-color 150ms ease;
}

.quick-search::placeholder {
  color: var(--text-muted);
}

.quick-search:focus {
  outline: none;
  border-color: var(--brand-500);
}

.alerts-pill-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  height: 2.125rem;
  padding: 0 0.6875rem;
  border-radius: 0.5rem;
  border: 1px solid var(--border);
  background: var(--surface-2);
  color: var(--text-muted);
  font-size: 0.75rem;
  font-weight: 700;
  letter-spacing: 0.025em;
  cursor: pointer;
  transition:
    border-color 150ms ease,
    color 150ms ease;
}

.alerts-pill-btn:hover {
  border-color: var(--brand-500);
  color: var(--text);
}

.alerts-pill-btn__icon {
  width: 0.9375rem;
  height: 0.9375rem;
  color: var(--brand-500);
}

.alerts-pill-btn__label {
  display: none;
}

@media (min-width: 768px) {
  .alerts-pill-btn__label {
    display: inline;
  }
}

.alerts-pill-btn__count {
  padding: 0.0625rem 0.375rem;
  border-radius: 9999px;
  border: 1px solid var(--pill-border);
  background: var(--pill-bg);
  color: var(--pill-text);
  font-size: 0.6875rem;
  font-weight: 800;
}

.admin-main {
  flex: 1;
  width: 100%;
  max-width: 1400px;
  margin: 0 auto;
  padding: 1rem;
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}

@media (min-width: 640px) {
  .admin-main {
    padding: 1.5rem;
  }
}
</style>
