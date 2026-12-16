import { createRouter, createWebHistory } from 'vue-router';
import Login from '../pages/auth/Login.vue';
import { useAuthStore } from '../stores/auth';
import EnrollmentView from '../views/EnrollmentView.vue';
import GateTerminalView from '../views/GateTerminalView.vue';
import MonitoringView from '../views/MonitoringView.vue';
import GatesView from '../views/GatesView.vue';
import SettingsView from '../views/SettingsView.vue';

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/login', name: 'login', component: Login, meta: { guestOnly: true } },
    { path: '/monitoring', name: 'monitoring', component: MonitoringView, meta: { requiresAuth: true } },
    { path: '/enrollment', name: 'enrollment', component: EnrollmentView, meta: { requiresAuth: true } },
    { path: '/terminal', name: 'terminal', component: GateTerminalView, meta: { requiresAuth: true } },
    { path: '/settings', name: 'settings', component: SettingsView, meta: { requiresAuth: true } },
    { path: '/gates', name: 'gates', component: GatesView, meta: { requiresAuth: true } },
    { path: '/:pathMatch(.*)*', redirect: '/monitoring' },
  ],
});

router.beforeEach(async (to) => {
  const auth = useAuthStore();
  await auth.ensureSession();

  if (to.meta.requiresAuth && !auth.user) {
    return { name: 'login' };
  }
  if (to.meta.guestOnly && auth.user) {
    return { name: 'monitoring' };
  }
  return true;
});

export default router;
