export const ADMIN_ROLES = ['Administrator', 'Security Officer', 'System Admin']

export const ROLE_PERMISSIONS = [
  { permission: 'Review registrations', scope: 'Admin', roles: ['Administrator', 'System Admin'] },
  { permission: 'View live cameras', scope: 'Security', roles: ['Administrator', 'Security Officer', 'System Admin'] },
  { permission: 'Manage cameras', scope: 'System', roles: ['System Admin'] },
  { permission: 'Edit settings', scope: 'System', roles: ['System Admin'] },
  { permission: 'View audit logs', scope: 'System', roles: ['Administrator', 'System Admin'] },
]
