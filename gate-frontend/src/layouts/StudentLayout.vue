<script setup>
import { onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import PnCgaBrand from '@/components/brand/PnCgaBrand.vue'
import UniversityCrest from '@/components/brand/UniversityCrest.vue'
import HelpSupportModal from '@/components/modals/HelpSupportModal.vue'
import PrivacyNoticeModal from '@/components/modals/PrivacyNoticeModal.vue'
import AccountMenu from '@/components/ui/AccountMenu.vue'
import ThemeToggle from '@/components/ui/ThemeToggle.vue'
import { useToast } from '@/composables/useToast'
import { STUDENT_TABS } from '@/constants/navigation'
import { useAuthStore } from '@/stores/authStore'
import { useStudentStore } from '@/stores/studentStore'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const studentStore = useStudentStore()
const { showToast } = useToast()

const menuOpen = ref(false)
const headerRef = ref(null)
const showPrivacyModal = ref(false)
const helpModalMode = ref(null)

watch(
  () => route.fullPath,
  () => {
    menuOpen.value = false
  },
)

function handleOutsideClick(event) {
  if (headerRef.value && !headerRef.value.contains(event.target)) {
    menuOpen.value = false
  }
}

onMounted(() => document.addEventListener('click', handleOutsideClick))
onUnmounted(() => document.removeEventListener('click', handleOutsideClick))

function isTabActive(tabRoute) {
  return route.path === tabRoute
}

function handleSignOut() {
  auth.signOut()
  showToast('Signed out of Student Portal.', 'info')
  router.push('/login')
}
</script>

<template>
  <div class="student-layout">
    <header ref="headerRef" class="student-header no-print">
      <div class="student-header__inner">
        <div class="student-header__left">
          <RouterLink to="/student/profile" class="brand-lockup">
            <UniversityCrest :size="32" />
            <PnCgaBrand size="md" />
          </RouterLink>

          <div class="student-identity">
            <span class="font-mono-tabular student-identity__id">{{ studentStore.profile.studentId }}</span>
            <span class="student-identity__sep" aria-hidden="true">|</span>
            <span class="student-identity__name">{{ studentStore.profile.fullName }}</span>
          </div>
        </div>

        <div class="student-header__right">
          <nav class="student-nav" aria-label="Student navigation">
            <RouterLink
              v-for="tab in STUDENT_TABS"
              :key="tab.id"
              :to="tab.route"
              class="student-nav__link"
              :class="{ 'student-nav__link--active': isTabActive(tab.route) }"
            >
              <span>{{ tab.label }}</span>
              <span
                v-if="tab.id === 'notifications' && studentStore.unreadCount > 0"
                class="nav-pill-count"
              >
                {{ studentStore.unreadCount }}
              </span>
            </RouterLink>
          </nav>

          <button
            type="button"
            aria-label="Toggle navigation menu"
            :aria-expanded="menuOpen"
            class="mobile-menu-trigger"
            @click="menuOpen = !menuOpen"
          >
            <svg
              viewBox="0 0 24 24"
              class="mobile-menu-trigger__icon"
              fill="none"
              stroke="currentColor"
              stroke-width="2.2"
              stroke-linecap="round"
            >
              <path d="M4 7h16M4 12h16M4 17h16" />
            </svg>
          </button>

          <ThemeToggle :show-label="false" />

          <AccountMenu
            :full-name="studentStore.profile.fullName"
            :display-id="studentStore.profile.studentId"
            :subtitle="studentStore.profile.program"
            role-label="Student Portal"
            @sign-out="handleSignOut"
          />
        </div>
      </div>

      <nav v-if="menuOpen" class="student-mobile-drawer" aria-label="Mobile student navigation">
        <RouterLink
          v-for="tab in STUDENT_TABS"
          :key="tab.id"
          :to="tab.route"
          class="student-mobile-drawer__link"
          :class="{ 'student-mobile-drawer__link--active': isTabActive(tab.route) }"
          @click="menuOpen = false"
        >
          <span>{{ tab.label }}</span>
          <span
            v-if="tab.id === 'notifications' && studentStore.unreadCount > 0"
            class="nav-pill-count"
          >
            {{ studentStore.unreadCount }}
          </span>
        </RouterLink>
      </nav>
    </header>

    <main class="student-main">
      <RouterView />
    </main>

    <footer class="student-footer no-print">
      <div class="student-footer__inner">
        <span>© 2026 PnC Gate Access (PnCGA) · Managed by MISD</span>
        <div class="student-footer__links">
          <button type="button" class="footer-link-btn" @click="showPrivacyModal = true">
            Privacy Policy
          </button>
          <button type="button" class="footer-link-btn" @click="helpModalMode = 'help'">
            Help
          </button>
          <button type="button" class="footer-link-btn" @click="helpModalMode = 'contact'">
            Contact MISD
          </button>
        </div>
      </div>
    </footer>

    <PrivacyNoticeModal :open="showPrivacyModal" @close="showPrivacyModal = false" />
    <HelpSupportModal
      :open="Boolean(helpModalMode)"
      :initial-tab="helpModalMode || 'help'"
      @close="helpModalMode = null"
    />
  </div>
</template>

<style scoped>
.student-layout {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  background: var(--bg);
  color: var(--text);
}

.student-header {
  position: sticky;
  top: 0;
  z-index: 30;
  height: 60px;
  border-bottom: 1px solid var(--border);
  background: var(--surface);
  padding: 0 1rem;
}

@media (min-width: 640px) {
  .student-header {
    padding: 0 1.5rem;
  }
}

.student-header__inner {
  width: 100%;
  height: 100%;
  max-width: 80rem;
  margin: 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}

.student-header__left {
  display: flex;
  align-items: center;
  gap: 1.5rem;
  min-width: 0;
}

.brand-lockup {
  display: inline-flex;
  align-items: center;
  gap: 0.625rem;
  flex-shrink: 0;
  text-decoration: none;
}

.brand-lockup:hover {
  text-decoration: none;
}

.student-identity {
  display: none;
  align-items: center;
  gap: 0.75rem;
  font-size: 0.8125rem;
  letter-spacing: 0.025em;
  min-width: 0;
}

@media (min-width: 640px) {
  .student-identity {
    display: flex;
  }
}

.student-identity__id {
  font-weight: 600;
  color: var(--text);
  white-space: nowrap;
}

.student-identity__sep {
  color: var(--border);
}

.student-identity__name {
  font-weight: 700;
  text-transform: uppercase;
  color: var(--brand-300);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.student-header__right {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  flex-shrink: 0;
}

@media (min-width: 640px) {
  .student-header__right {
    gap: 0.5rem;
  }
}

.student-nav {
  display: none;
  align-items: center;
  gap: 0.25rem;
  margin-right: 0.5rem;
}

@media (min-width: 768px) {
  .student-nav {
    display: flex;
  }
}

.student-nav__link {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  border-radius: 0.5rem;
  padding: 0.375rem 0.75rem;
  font-size: 0.75rem;
  font-weight: 700;
  letter-spacing: 0.025em;
  color: var(--text-muted);
  text-decoration: none;
  white-space: nowrap;
  transition:
    background-color 150ms ease,
    color 150ms ease;
}

.student-nav__link:hover {
  background: var(--surface-2);
  color: var(--text);
  text-decoration: none;
}

.student-nav__link--active {
  background: var(--brand-900);
  color: var(--brand-300);
}

.nav-pill-count {
  padding: 0.05rem 0.4rem;
  border-radius: 9999px;
  background: var(--brand-500);
  color: var(--on-brand);
  font-size: 0.625rem;
  font-weight: 800;
}

.mobile-menu-trigger {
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
  transition:
    background-color 150ms ease,
    color 150ms ease;
}

.mobile-menu-trigger:hover {
  background: var(--surface-2);
  color: var(--brand-300);
}

@media (min-width: 768px) {
  .mobile-menu-trigger {
    display: none;
  }
}

.mobile-menu-trigger__icon {
  width: 1.25rem;
  height: 1.25rem;
}

.student-mobile-drawer {
  position: absolute;
  left: 0;
  right: 0;
  top: 60px;
  border-bottom: 1px solid var(--border);
  background: var(--surface);
  padding: 0.75rem 1rem;
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  box-shadow: var(--shadow-md);
}

@media (min-width: 768px) {
  .student-mobile-drawer {
    display: none;
  }
}

.student-mobile-drawer__link {
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-radius: 0.5rem;
  padding: 0.5rem 0.75rem;
  font-size: 0.75rem;
  font-weight: 700;
  letter-spacing: 0.025em;
  color: var(--text-muted);
  text-decoration: none;
  transition:
    background-color 150ms ease,
    color 150ms ease;
}

.student-mobile-drawer__link:hover {
  background: var(--surface-2);
  color: var(--text);
  text-decoration: none;
}

.student-mobile-drawer__link--active {
  background: var(--brand-900);
  color: var(--brand-300);
}

.student-main {
  flex: 1;
  width: 100%;
  max-width: 72rem;
  margin: 0 auto;
  padding: 1rem;
}

@media (min-width: 640px) {
  .student-main {
    padding: 1.5rem;
  }
}

.student-footer {
  border-top: 1px solid var(--border);
  padding: 1rem 1.5rem;
  font-size: 0.75rem;
  color: var(--text-muted);
}

.student-footer__inner {
  max-width: 72rem;
  margin: 0 auto;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}

.student-footer__links {
  display: flex;
  gap: 1.25rem;
}

.footer-link-btn {
  background: transparent;
  border: 0;
  padding: 0;
  color: var(--text-muted);
  font-size: 0.75rem;
  cursor: pointer;
}

.footer-link-btn:hover {
  color: var(--text);
  text-decoration: underline;
}
</style>
