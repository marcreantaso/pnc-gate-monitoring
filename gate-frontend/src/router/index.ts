import { createRouter, createWebHistory } from 'vue-router';
import Login from '../pages/auth/Login.vue';
import { useAuthStore } from '../stores/auth';
// Feature views are lazy so heavy deps (face-api, zxing, hls, chart.js)
// load only when their page is visited.
const EnrollmentView = () => import('../views/EnrollmentView.vue');
const GateTerminalView = () => import('../views/GateTerminalView.vue');
const MonitoringView = () => import('../views/MonitoringView.vue');
const AlertsView = () => import('../views/AlertsView.vue');
const CamerasView = () => import('../views/CamerasView.vue');
const DashboardView = () => import('../views/DashboardView.vue');
const GatesView = () => import('../views/GatesView.vue');
const ReportsView = () => import('../views/ReportsView.vue');
const SettingsView = () => import('../views/SettingsView.vue');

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
