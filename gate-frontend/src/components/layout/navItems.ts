import type { Component } from 'vue';
import {
  BarChart3, Camera, DoorOpen, LayoutDashboard, Settings, Terminal, UserPlus, Video,
} from 'lucide-vue-next';
import type { StaffRole } from '../../types';

export interface NavItem {
  label: string;
  to: string;
  icon: Component;
  roles: StaffRole[];
}

export const NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard, roles: ['admin'] },
  { label: 'Monitoring', to: '/monitoring', icon: Video, roles: ['admin'] },
  { label: 'Reports', to: '/reports', icon: BarChart3, roles: ['admin'] },
  { label: 'Enrollment', to: '/enrollment', icon: UserPlus, roles: ['admin'] },
  { label: 'Gate Terminal', to: '/terminal', icon: Terminal, roles: ['admin'] },
  { label: 'Gates', to: '/gates', icon: DoorOpen, roles: ['admin'] },
  { label: 'Cameras', to: '/cameras', icon: Camera, roles: ['admin'] },
  { label: 'Settings', to: '/settings', icon: Settings, roles: ['admin'] },
];
