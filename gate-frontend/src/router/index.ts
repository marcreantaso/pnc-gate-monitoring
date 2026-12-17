import { createRouter, createWebHistory } from 'vue-router';
import Login from '../pages/auth/Login.vue';
import { useAuthStore } from '../stores/auth';
import EnrollmentView from '../views/EnrollmentView.vue';
import GateTerminalView from '../views/GateTerminalView.vue';
import MonitoringView from '../views/MonitoringView.vue';
import AlertsView from '../views/AlertsView.vue';
import CamerasView from '../views/CamerasView.vue';
import DashboardView from '../views/DashboardView.vue';
import GatesView from '../views/GatesView.vue';
import ReportsView from '../views/ReportsView.vue';
import SettingsView from '../views/SettingsView.vue';

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/login', name: 'login', component: Login, meta: { guestOnly: true } },
    { path: '/dashboard', name: 'dashboard', component: DashboardView, meta: { requiresAuth: true } },
    { path: '/reports', name: 'reports', component: ReportsView, meta: { requiresAuth: true } },
    { path: '/monitoring', name: 'monitoring', component: MonitoringView, meta: { requiresAuth: true } },
    { path: '/enrollment', name: 'enrollment', component: EnrollmentView, meta: { requiresAuth: true } },
    { path: '/terminal', name: 'terminal', component: GateTerminalView, meta: { requiresAuth: true } },
    { path: '/settings', name: 'settings', component: SettingsView, meta: { requiresAuth: true } },
    { path: '/gates', name: 'gates', component: GatesView, meta: { requiresAuth: true } },
    { path: '/alerts', name: 'alerts', component: AlertsView, meta: { requiresAuth: true } },
    { path: '/cameras', name: 'cameras', component: CamerasView, meta: { requiresAuth: true } },
    { path: '/:pathMatch(.*)*', redirect: '/dashboard' },
  ],
});

router.beforeEach(async (to) => {
  const auth = useAuthStore();
  await auth.ensureSession();

  if (to.meta.requiresAuth && !auth.user) {
    return { name: 'login' };
  }
  if (to.meta.guestOnly && auth.user) {
    return { name: 'dashboard' };
  }
  return true;
});

export default router;
