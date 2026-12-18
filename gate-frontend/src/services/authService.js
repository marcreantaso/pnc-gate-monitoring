export function resolveLoginAccount({ role, identifier, password }) {
  const id = String(identifier ?? '').trim()
  const pw = String(password ?? '')

  if (!id) {
    return { ok: false, error: role === 'admin' ? 'Staff ID or email is required.' : 'Student ID or email is required.' }
  }
  if (!pw || pw.length < 4) {
    return { ok: false, error: 'Password must be at least 4 characters.' }
  }

  if (role === 'admin') {
    const normalized = id.toLowerCase()
    const isAdminMatch =
      normalized.includes('admin') ||
      normalized.includes('misd') ||
      normalized.includes('security') ||
      normalized === 'admin001' ||
      normalized.endsWith('@pnc.edu.ph')

    if (!isAdminMatch) {
      return { ok: false, error: 'Unrecognized staff credentials. Use ADMIN001 or admin.misd@pnc.edu.ph.' }
    }

    return {
      ok: true,
      user: {
        role: 'admin',
        id: 'ADMIN001',
        name: 'MISD Administrator',
        email: id.includes('@') ? id : 'admin.misd@pnc.edu.ph',
        initials: 'AD',
        adminRole: 'System Admin',
      },
    }
  }

  const normalized = id.toLowerCase()
  const isStudentMatch = /^\d{4}-\d{5}$/.test(id) || normalized.includes('juan') || normalized.includes('@school.edu') || normalized.includes('@pnc.edu.ph')
  if (!isStudentMatch) {
    return { ok: false, error: 'Student account not found. Try 2022-00123 or juan.delacruz@school.edu.' }
  }

  return {
    ok: true,
    user: {
      role: 'student',
      id: '2022-00123',
      name: 'Juan Dela Cruz',
      email: 'juan.delacruz@school.edu',
      initials: 'JD',
    },
  }
}
