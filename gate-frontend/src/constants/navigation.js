export const STUDENT_TABS = [
  { id: 'home', label: 'Home', mobileLabel: 'Home', route: '/student/profile' },
  { id: 'registration', label: 'Registration', mobileLabel: 'Register', route: '/student/registration' },
  { id: 'history', label: 'History', mobileLabel: 'History', route: '/student/history' },
  { id: 'notifications', label: 'Notifications', mobileLabel: 'Alerts', route: '/student/notifications' },
]

export const ADMIN_NAV_GROUPS = [
  {
    group: 'Overview',
    items: [{ id: 'dashboard', label: 'Dashboard', route: '/admin/dashboard' }],
  },
  {
    group: 'Enrollment & Review',
    items: [
      { id: 'students', label: 'Students', route: '/admin/students' },
      { id: 'registrations', label: 'Registrations', route: '/admin/registrations' },
      { id: 'not-registered', label: 'Not registered', route: '/admin/not-registered' },
    ],
  },
  {
    group: 'Surveillance & Logs',
    items: [
      { id: 'cameras', label: 'Cameras', route: '/admin/cameras' },
      { id: 'live', label: 'Live monitoring', route: '/admin/live' },
      { id: 'logs', label: 'Entry/exit logs', route: '/admin/logs' },
      { id: 'inside', label: 'Currently inside', route: '/admin/inside' },
      { id: 'reports', label: 'Reports', route: '/admin/reports' },
    ],
  },
  {
    group: 'Administration',
    items: [
      { id: 'users', label: 'Users and roles', route: '/admin/users' },
      { id: 'audit', label: 'Audit logs', route: '/admin/audit' },
      { id: 'health', label: 'System health', route: '/admin/health' },
      { id: 'settings', label: 'Settings', route: '/admin/settings' },
    ],
  },
]
