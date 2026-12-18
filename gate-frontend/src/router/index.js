import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '@/stores/authStore'

import AuthLayout from '@/layouts/AuthLayout.vue'
import StudentLayout from '@/layouts/StudentLayout.vue'
import AdminLayout from '@/layouts/AdminLayout.vue'

import LoginView from '@/views/auth/LoginView.vue'
import StudentHomeView from '@/views/student/StudentHomeView.vue'
import StudentRegistrationView from '@/views/student/StudentRegistrationView.vue'
import StudentHistoryView from '@/views/student/StudentHistoryView.vue'
import StudentNotificationsView from '@/views/student/StudentNotificationsView.vue'

import AdminDashboardView from '@/views/admin/AdminDashboardView.vue'
import AdminStudentsView from '@/views/admin/AdminStudentsView.vue'
import AdminRegistrationsView from '@/views/admin/AdminRegistrationsView.vue'
import AdminReviewDetailView from '@/views/admin/AdminReviewDetailView.vue'
import AdminNotRegisteredView from '@/views/admin/AdminNotRegisteredView.vue'
import AdminCamerasView from '@/views/admin/AdminCamerasView.vue'
import AdminLiveMonitoringView from '@/views/admin/AdminLiveMonitoringView.vue'
import AdminLogsView from '@/views/admin/AdminLogsView.vue'
import AdminCurrentlyInsideView from '@/views/admin/AdminCurrentlyInsideView.vue'
import AdminReportsView from '@/views/admin/AdminReportsView.vue'
import AdminUsersView from '@/views/admin/AdminUsersView.vue'
import AdminAuditLogsView from '@/views/admin/AdminAuditLogsView.vue'
import AdminSystemHealthView from '@/views/admin/AdminSystemHealthView.vue'
import AdminSettingsView from '@/views/admin/AdminSettingsView.vue'

const routes = [
  {
    path: '/',
    redirect: () => {
      const auth = useAuthStore()
      if (!auth.isAuthenticated) return '/login'
      return auth.role === 'admin' ? '/admin/dashboard' : '/student/profile'
    },
  },
  {
    path: '/login',
    component: AuthLayout,
    children: [
      {
        path: '',
        name: 'login',
        component: LoginView,
        meta: { guestOnly: true, defaultRole: 'student' },
      },
      {
        path: 'admin',
        name: 'admin-login',
        component: LoginView,
        meta: { guestOnly: true, defaultRole: 'admin' },
      },
    ],
  },
  {
    path: '/student',
    component: StudentLayout,
    meta: { requiresAuth: true, role: 'student' },
    redirect: '/student/profile',
    children: [
      { path: 'profile', name: 'student-profile', component: StudentHomeView },
      { path: 'registration', name: 'student-registration', component: StudentRegistrationView },
      { path: 'history', name: 'student-history', component: StudentHistoryView },
      { path: 'notifications', name: 'student-notifications', component: StudentNotificationsView },
    ],
  },
  {
    path: '/admin',
    component: AdminLayout,
    meta: { requiresAuth: true, role: 'admin' },
    redirect: '/admin/dashboard',
    children: [
      { path: 'dashboard', name: 'admin-dashboard', component: AdminDashboardView, meta: { title: 'Dashboard' } },
      { path: 'students', name: 'admin-students', component: AdminStudentsView, meta: { title: 'Students' } },
      { path: 'registrations', name: 'admin-registrations', component: AdminRegistrationsView, meta: { title: 'Registrations' } },
      { path: 'registrations/:id', name: 'admin-review', component: AdminReviewDetailView, meta: { title: 'Registration review' } },
      { path: 'not-registered', name: 'admin-not-registered', component: AdminNotRegisteredView, meta: { title: 'Not registered' } },
      { path: 'cameras', name: 'admin-cameras', component: AdminCamerasView, meta: { title: 'Cameras' } },
      { path: 'live', name: 'admin-live', component: AdminLiveMonitoringView, meta: { title: 'Live monitoring' } },
      { path: 'logs', name: 'admin-logs', component: AdminLogsView, meta: { title: 'Entry/exit logs' } },
      { path: 'inside', name: 'admin-inside', component: AdminCurrentlyInsideView, meta: { title: 'Currently inside' } },
      { path: 'reports', name: 'admin-reports', component: AdminReportsView, meta: { title: 'Reports' } },
      { path: 'users', name: 'admin-users', component: AdminUsersView, meta: { title: 'Users and roles' } },
      { path: 'audit', name: 'admin-audit', component: AdminAuditLogsView, meta: { title: 'Audit logs' } },
      { path: 'health', name: 'admin-health', component: AdminSystemHealthView, meta: { title: 'System health' } },
      { path: 'settings', name: 'admin-settings', component: AdminSettingsView, meta: { title: 'Settings' } },
    ],
  },
  {
    path: '/:pathMatch(.*)*',
    redirect: '/',
  },
]

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
})

router.beforeEach((to) => {
  const auth = useAuthStore()

  if (to.meta.requiresAuth && !auth.isAuthenticated) {
    return to.meta.role === 'admin' ? '/login/admin' : '/login'
  }

  if (to.meta.role && auth.role !== to.meta.role) {
    return auth.role === 'admin' ? '/admin/dashboard' : '/student/profile'
  }

  if (to.meta.guestOnly && auth.isAuthenticated) {
    return auth.role === 'admin' ? '/admin/dashboard' : '/student/profile'
  }

  return true
})

export default router
