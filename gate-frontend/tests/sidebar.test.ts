import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';
import AppSidebar from '../src/components/layout/AppSidebar.vue';
import { useAuthStore } from '../src/stores/auth';
import type { PersonRecord } from '../src/types';

const paths = ['/dashboard', '/monitoring', '/reports', '/enrollment', '/terminal', '/gates', '/cameras', '/settings', '/alerts', '/login'];

function makeRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: paths.map((path) => ({ path, component: { template: '<div />' } })),
  });
}

function adminUser(): PersonRecord {
  return {
    id: 1,
    displayId: 'ADMIN001',
    fullName: 'System Administrator',
    email: 'admin@example.com',
    role: 'admin',
    department: 'MIS',
    program: null,
    yearLevel: null,
    section: null,
    status: 'active',
    isInside: false,
    credentials: [],
    faceProfile: { consentedAt: null, samplesCount: 0 },
  };
}

describe('AppSidebar', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    useAuthStore().user = adminUser();
  });

  it('renders all nav labels in order when expanded', async () => {
    const router = makeRouter();
    await router.push('/dashboard');
    const wrapper = mount(AppSidebar, {
      props: { collapsed: false, mobileOpen: false },
      global: { plugins: [router] },
    });

    const labels = wrapper.findAll('nav a').map((a) => a.text().trim());
    expect(labels).toEqual([
      'Dashboard', 'Monitoring', 'Reports', 'Enrollment',
      'Gate Terminal', 'Gates', 'Cameras', 'Settings',
    ]);
  });

  it('hides labels in collapsed rail but keeps accessible names', async () => {
    const router = makeRouter();
    await router.push('/gates');
    const wrapper = mount(AppSidebar, {
      props: { collapsed: true, mobileOpen: false },
      global: { plugins: [router] },
    });

    const links = wrapper.findAll('nav a');
    expect(links).toHaveLength(8);
    expect(links[0].text().trim()).toBe('');
    expect(links[0].attributes('aria-label')).toBe('Dashboard');
    expect(links[0].attributes('title')).toBe('Dashboard');
    expect(links.find((a) => a.attributes('href') === '/gates')?.classes().join(' ')).toContain('sidebar-active');
  });

  it('hides all items when the signed-in user has no staff role', async () => {
    useAuthStore().user = { ...adminUser(), role: null };
    const router = makeRouter();
    const wrapper = mount(AppSidebar, {
      props: { collapsed: false, mobileOpen: false },
      global: { plugins: [router] },
    });

    expect(wrapper.findAll('nav a')).toHaveLength(0);
  });
});
