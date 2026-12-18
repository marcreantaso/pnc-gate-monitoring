import { beforeEach, describe, expect, it } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import App from '../App.vue'
import AdminLayout from '@/layouts/AdminLayout.vue'
import AuthLayout from '@/layouts/AuthLayout.vue'
import StudentLayout from '@/layouts/StudentLayout.vue'
import AdminAuditLogsView from '@/views/admin/AdminAuditLogsView.vue'
import AdminCamerasView from '@/views/admin/AdminCamerasView.vue'
import AdminCurrentlyInsideView from '@/views/admin/AdminCurrentlyInsideView.vue'
import AdminDashboardView from '@/views/admin/AdminDashboardView.vue'
import AdminLiveMonitoringView from '@/views/admin/AdminLiveMonitoringView.vue'
import AdminLogsView from '@/views/admin/AdminLogsView.vue'
import AdminNotRegisteredView from '@/views/admin/AdminNotRegisteredView.vue'
import AdminRegistrationsView from '@/views/admin/AdminRegistrationsView.vue'
import AdminReportsView from '@/views/admin/AdminReportsView.vue'
import AdminReviewDetailView from '@/views/admin/AdminReviewDetailView.vue'
import AdminSettingsView from '@/views/admin/AdminSettingsView.vue'
import AdminStudentsView from '@/views/admin/AdminStudentsView.vue'
import AdminSystemHealthView from '@/views/admin/AdminSystemHealthView.vue'
import AdminUsersView from '@/views/admin/AdminUsersView.vue'
import LoginView from '@/views/auth/LoginView.vue'
import StudentHistoryView from '@/views/student/StudentHistoryView.vue'
import StudentHomeView from '@/views/student/StudentHomeView.vue'
import StudentNotificationsView from '@/views/student/StudentNotificationsView.vue'
import StudentRegistrationView from '@/views/student/StudentRegistrationView.vue'

function createTestRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', redirect: '/login' },
      {
        path: '/login',
        component: AuthLayout,
        children: [{ path: '', component: LoginView, meta: { defaultRole: 'student' } }],
      },
      {
        path: '/student',
        component: StudentLayout,
        children: [
          { path: 'profile', component: StudentHomeView },
          { path: 'registration', component: StudentRegistrationView },
          { path: 'history', component: StudentHistoryView },
          { path: 'notifications', component: StudentNotificationsView },
        ],
      },
      {
        path: '/admin',
        component: AdminLayout,
        children: [
          { path: 'dashboard', component: AdminDashboardView, meta: { title: 'Dashboard' } },
          { path: 'students', component: AdminStudentsView, meta: { title: 'Students' } },
          { path: 'registrations', component: AdminRegistrationsView, meta: { title: 'Registrations' } },
          { path: 'registrations/:id', component: AdminReviewDetailView, meta: { title: 'Registration review' } },
          { path: 'not-registered', component: AdminNotRegisteredView, meta: { title: 'Not registered' } },
          { path: 'cameras', component: AdminCamerasView, meta: { title: 'Cameras' } },
          { path: 'live', component: AdminLiveMonitoringView, meta: { title: 'Live monitoring' } },
          { path: 'logs', component: AdminLogsView, meta: { title: 'Entry/exit logs' } },
          { path: 'inside', component: AdminCurrentlyInsideView, meta: { title: 'Currently inside' } },
          { path: 'reports', component: AdminReportsView, meta: { title: 'Reports' } },
          { path: 'users', component: AdminUsersView, meta: { title: 'Users and roles' } },
          { path: 'audit', component: AdminAuditLogsView, meta: { title: 'Audit logs' } },
          { path: 'health', component: AdminSystemHealthView, meta: { title: 'System health' } },
          { path: 'settings', component: AdminSettingsView, meta: { title: 'Settings' } },
        ],
      },
    ],
  })
}

describe('App full route integration', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  it('signs in as student and renders all 4 student portal views', async () => {
    const router = createTestRouter()
    await router.push('/login')
    await router.isReady()

    const wrapper = mount(App, {
      global: { plugins: [createPinia(), router] },
    })

    expect(wrapper.text()).toContain('PnCGA')
    await wrapper.find('form').trigger('submit.prevent')
    await flushPromises()

    expect(router.currentRoute.value.path).toBe('/student/profile')
    expect(wrapper.text()).toContain('My profile')

    await router.push('/student/registration')
    await flushPromises()
    expect(wrapper.text()).toContain('Face registration')

    await router.push('/student/history')
    await flushPromises()
    expect(wrapper.text()).toContain('Showing 1–6 of 12')

    await router.push('/student/notifications')
    await flushPromises()
    expect(wrapper.text()).toContain('Registration update')
  })

  it('signs in as administrator and renders all 14 admin console views without errors', async () => {
    const router = createTestRouter()
    await router.push('/login')
    await router.isReady()

    const wrapper = mount(App, {
      global: { plugins: [createPinia(), router] },
    })

    const adminTab = wrapper.findAll('[role="tab"]').find((el) => el.text().includes('Administrator'))
    await adminTab.trigger('click')
    await wrapper.find('form').trigger('submit.prevent')
    await flushPromises()

    const adminChecks = [
      ['/admin/dashboard', 'Entries and exits (7 days)'],
      ['/admin/students', 'Sync from Enrollment'],
      ['/admin/registrations', 'Quality score'],
      ['/admin/registrations/reg-1', 'Submitted views'],
      ['/admin/not-registered', 'Completion rate'],
      ['/admin/cameras', 'Camera 1 Snapshot Preview'],
      ['/admin/live', 'Detection feed'],
      ['/admin/logs', 'Needs review'],
      ['/admin/inside', 'Students inside now'],
      ['/admin/reports', 'Preview Summary'],
      ['/admin/users', 'Role permissions'],
      ['/admin/audit', 'Approved registration'],
      ['/admin/health', 'Time sync (NTP)'],
      ['/admin/settings', 'Recognition thresholds'],
    ]

    for (const [path, expectedText] of adminChecks) {
      await router.push(path)
      await flushPromises()
      expect(wrapper.text()).toContain(expectedText)
    }
  })
})
