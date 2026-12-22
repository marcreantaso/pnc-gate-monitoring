<script setup lang="ts">
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import { NAV_ITEMS } from './navItems';
import { useAuthStore } from '../../stores/auth';
import type { StaffRole } from '../../types';

const props = defineProps<{
  collapsed: boolean;
  mobileOpen: boolean;
}>();

const auth = useAuthStore();
const base = import.meta.env.BASE_URL;
const route = useRoute();

const rail = computed(() => props.collapsed && !props.mobileOpen);

const visibleItems = computed(() =>
  NAV_ITEMS.filter((item) => auth.user?.role && item.roles.includes(auth.user.role as StaffRole)),
);

const roleLabel = computed(() => {
  if (!auth.user?.role) return 'STUDENT';
  return auth.user.role === 'admin' ? 'SYSTEM ADMINISTRATOR' : auth.user.role.toUpperCase();
});

function isActive(to: string): boolean {
  return route.path === to;
}
</script>

<template>
  <aside
    :class="[
      'fixed md:sticky top-[60px] left-0 z-40 md:z-auto h-[calc(100vh-60px)] shrink-0 flex flex-col bg-[var(--sidebar-bg)] border-r border-[var(--sidebar-border)] transition-all duration-200 overflow-hidden',
      mobileOpen ? 'translate-x-0 w-[250px]' : '-translate-x-full md:translate-x-0',
      rail ? 'md:w-[72px]' : 'md:w-[250px]',
      'w-[250px]',
    ]"
    aria-label="Sidebar navigation"
  >
    <div :class="['flex flex-col items-center gap-1.5 px-4 pt-6 pb-5 border-b border-[var(--sidebar-border)]', rail ? 'px-2' : '']">
      <img
        :src="`${base}images/university-crest-transparent.png`"
        alt="University of Cabuyao"
        :class="rail ? 'h-9 w-9' : 'h-14 w-14'"
        class="object-contain shrink-0 transition-all duration-200"
      />
      <template v-if="!rail">
        <p class="text-center text-[11px] leading-tight text-[var(--sidebar-text)]">Gate Access and Monitoring System</p>
        <p class="text-center text-[11px] font-bold uppercase tracking-wider text-[var(--sidebar-icon)]">{{ roleLabel }}</p>
      </template>
    </div>

    <nav class="flex-1 overflow-y-auto no-scrollbar py-3 px-2 space-y-1">
      <RouterLink
        v-for="item in visibleItems"
        :key="item.to"
        :to="item.to"
        :title="rail ? item.label : undefined"
        :aria-label="item.label"
        :class="[
          'flex items-center rounded-lg text-[13px] font-semibold transition-colors',
          rail ? 'justify-center px-2 py-2.5' : 'gap-3 px-3 py-2.5',
          isActive(item.to)
            ? 'bg-[var(--sidebar-active)] text-[var(--brand-300)]'
            : 'text-[var(--sidebar-text)] hover:bg-[var(--sidebar-hover)] hover:text-[var(--text)]',
        ]"
      >
        <component :is="item.icon" class="h-[19px] w-[19px] shrink-0 text-[var(--sidebar-icon)]" />
        <span v-if="!rail" class="truncate">{{ item.label }}</span>
      </RouterLink>
    </nav>
  </aside>
</template>
