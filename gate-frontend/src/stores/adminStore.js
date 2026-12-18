import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import {
  DEFAULT_NOTIFICATION_SETTINGS,
  DEFAULT_SECURITY_SETTINGS,
  DEFAULT_THRESHOLDS,
  DEFAULT_TRANSACTIONS,
} from '@/constants/defaults'
import { createInitialAdminData } from '@/data/mockSeed'
import { loadState, saveState } from '@/services/storageService'
import { formatDisplayDate, formatNowTimestamp, formatTime12h } from '@/utils/formatters'
import { classifyConfidence } from '@/utils/validators'

export const useAdminStore = defineStore('admin', () => {
  const initial = createInitialAdminData()

  const students = ref(loadState('admin_students', initial.students))
  const registrations = ref(loadState('admin_registrations', initial.registrations))
  const selectedRegistrationId = ref(
    loadState('admin_selected_reg_id', initial.registrations[0]?.id || 'reg-1'),
  )
  const cameras = ref(loadState('admin_cameras', initial.cameras))
  const liveDetections = ref(loadState('admin_live_detections', initial.liveDetections))
  const logs = ref(loadState('admin_logs', initial.logs))
  const insideStudents = ref(loadState('admin_inside_students', initial.insideStudents))
  const weeklyTraffic = ref(loadState('admin_weekly_traffic', initial.weeklyTraffic))
  const dailyReports = ref(loadState('admin_daily_reports', initial.dailyReports))
  const users = ref(loadState('admin_users', initial.users))
  const auditLogs = ref(loadState('admin_audit_logs', initial.auditLogs))
  const healthNodes = ref(loadState('admin_health_nodes', initial.healthNodes))
  const incidents = ref(loadState('admin_incidents', initial.incidents))
  const metrics = ref(loadState('admin_metrics', initial.metrics))

  const settings = ref(
    loadState('admin_settings', {
      thresholds: { ...DEFAULT_THRESHOLDS },
      transactions: { ...DEFAULT_TRANSACTIONS },
      notifications: { ...DEFAULT_NOTIFICATION_SETTINGS },
      security: { ...DEFAULT_SECURITY_SETTINGS },
    }),
  )

  const globalSearchQuery = ref('')

  function persist() {
    saveState('admin_students', students.value)
    saveState('admin_registrations', registrations.value)
    saveState('admin_selected_reg_id', selectedRegistrationId.value)
    saveState('admin_cameras', cameras.value)
    saveState('admin_live_detections', liveDetections.value)
    saveState('admin_logs', logs.value)
    saveState('admin_inside_students', insideStudents.value)
    saveState('admin_daily_reports', dailyReports.value)
    saveState('admin_users', users.value)
    saveState('admin_audit_logs', auditLogs.value)
    saveState('admin_health_nodes', healthNodes.value)
    saveState('admin_incidents', incidents.value)
    saveState('admin_metrics', metrics.value)
    saveState('admin_settings', settings.value)
  }

  const pendingRegistrations = computed(() =>
    registrations.value.filter((r) => r.status === 'submitted' || r.status === 'review'),
  )

  const pendingCount = computed(() => pendingRegistrations.value.length)
  const onlineCamerasCount = computed(() => cameras.value.filter((c) => c.status === 'Online').length)
  const activeAlertsCount = computed(
    () =>
      healthNodes.value.filter((n) => n.status !== 'Online').length +
      incidents.value.filter((i) => i.status !== 'Resolved').length,
  )

  const unregisteredStudents = computed(() =>
    students.value.filter((s) => s.registrationStatus === 'Not Started'),
  )

  const notRegisteredCount = computed(() =>
    Math.max(0, metrics.value.totalEnrolled - metrics.value.registeredApproved),
  )

  const completionRate = computed(() => {
    if (!metrics.value.totalEnrolled) return 0
    return Math.round((metrics.value.registeredApproved / metrics.value.totalEnrolled) * 100)
  })

  const selectedRegistration = computed(
    () =>
      registrations.value.find((r) => r.id === selectedRegistrationId.value) ||
      registrations.value[0] ||
      null,
  )

  function addAuditLog(action, target, user = 'admin.misd') {
    auditLogs.value.unshift({
      id: `aud-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: formatNowTimestamp(),
      user,
      action,
      target,
      ip: '192.168.1.20',
    })
    persist()
  }

  function selectRegistration(id) {
    selectedRegistrationId.value = id
    persist()
  }

  function upsertStudentRegistrationSubmission(studentProfile, captures) {
    const frontScore = captures?.front?.quality || 92
    const leftScore = captures?.left?.quality || 89
    const rightScore = captures?.right?.quality || 87
    const avgScore = Math.round((frontScore + leftScore + rightScore) / 3)

    const existing = registrations.value.find((r) => r.studentId === studentProfile.studentId)
    const updatedPayload = {
      id: existing?.id || `reg-${Date.now()}`,
      studentId: studentProfile.studentId,
      studentName: studentProfile.fullName,
      program: studentProfile.program,
      yearLevel: studentProfile.yearLevel,
      submittedAt: `${formatDisplayDate(new Date().toISOString().slice(0, 10))}, ${formatTime12h()}`,
      qualityScore: avgScore,
      status: 'submitted',
      views: [
        { angle: 'Front', score: frontScore, tone: frontScore >= 75 ? 'success' : 'warning' },
        { angle: 'Left', score: leftScore, tone: leftScore >= 75 ? 'success' : 'warning' },
        { angle: 'Right', score: rightScore, tone: rightScore >= 75 ? 'success' : 'warning' },
      ],
      checks: [
        { label: 'Lighting', status: 'Good' },
        { label: 'Sharpness', status: 'Good' },
        { label: 'Right view pose', status: rightScore >= 75 ? 'Good' : 'Low' },
      ],
      remarks: '',
    }

    if (existing) {
      Object.assign(existing, updatedPayload)
    } else {
      registrations.value.unshift(updatedPayload)
    }

    const stu = students.value.find((s) => s.id === studentProfile.studentId)
    if (stu) {
      stu.registrationStatus = 'Under Review'
    }
    persist()
  }

  function reviewRegistration(regId, decision, remarks = '') {
    const target = registrations.value.find((r) => r.id === regId)
    if (!target) return null

    const wasApproved = target.status === 'approved'
    target.status = decision
    target.remarks = remarks

    const stu = students.value.find((s) => s.id === target.studentId)
    const statusLabelMap = {
      approved: 'Approved',
      recapture: 'Recapture',
      rejected: 'Rejected',
    }
    if (stu) {
      stu.registrationStatus = statusLabelMap[decision] || 'Under Review'
    }

    if (decision === 'approved' && !wasApproved) {
      metrics.value.registeredApproved = Math.min(
        metrics.value.totalEnrolled,
        metrics.value.registeredApproved + 1,
      )
    }

    const actionVerb =
      decision === 'approved'
        ? 'Approved registration'
        : decision === 'recapture'
          ? 'Requested recapture'
          : 'Rejected registration'
    addAuditLog(actionVerb, `${target.studentName} (${target.studentId})`)
    persist()
    return target
  }

  function syncEnrollment() {
    const stamp = `Dec 18, ${new Date().toTimeString().slice(0, 5)}`
    for (const stu of students.value) {
      stu.lastSync = stamp
    }
    addAuditLog('Synced from Enrollment System', `${metrics.value.totalEnrolled} student records`)
    persist()
  }

  function sendReminderToStudent(studentId) {
    const stu = students.value.find((s) => s.id === studentId)
    if (!stu) return
    stu.lastReminder = formatDisplayDate(new Date().toISOString().slice(0, 10))
    addAuditLog('Sent registration reminder', `${stu.name} (${stu.id})`)
    persist()
  }

  function sendReminderToAllUnregistered() {
    const today = formatDisplayDate(new Date().toISOString().slice(0, 10))
    for (const stu of unregisteredStudents.value) {
      stu.lastReminder = today
    }
    addAuditLog('Sent batch reminder', `${notRegisteredCount.value} unregistered students`)
    persist()
  }

  function testCamera(cameraId) {
    const cam = cameras.value.find((c) => c.id === cameraId)
    if (!cam) return null
    const latency = 28 + Math.floor(Math.random() * 22)
    cam.status = 'Online'
    cam.latencyMs = latency
    cam.fps = 30
    const healthNode = healthNodes.value.find((n) => n.name === `Camera ${cameraId}`)
    if (healthNode) {
      healthNode.status = 'Online'
      healthNode.latency = `${latency} ms`
      healthNode.checkedAgo = 'Just now'
    }
    addAuditLog('Tested camera RTSP stream', `${cam.name} (${latency} ms)`)
    persist()
    return latency
  }

  function saveCamera(cameraId, payload) {
    const cam = cameras.value.find((c) => c.id === cameraId)
    if (!cam) return
    cam.name = payload.name.trim()
    cam.rtspUrl = payload.rtspUrl.trim()
    cam.placement = payload.placement.trim()
    addAuditLog('Updated camera configuration', cam.name)
    persist()
  }

  function simulateGateDetection({ studentName = 'Juan Dela Cruz', studentId = '2022-00123', cameraId = 1, direction = 'Entry', confidence = 0.91 }) {
    const result = classifyConfidence(confidence, settings.value.thresholds)
    const time = formatTime12h()
    const displayName = result === 'Unknown' ? 'Unregistered Person' : result === 'Uncertain' ? 'Unverified Face' : studentName

    liveDetections.value.unshift({
      id: `det-${Date.now()}`,
      label: `${displayName} · Camera ${cameraId}`,
      confidence: Number(confidence),
      result,
      time,
    })
    if (liveDetections.value.length > 10) {
      liveDetections.value.pop()
    }

    logs.value.unshift({
      id: `log-${Date.now()}`,
      time,
      student: displayName,
      studentId: result === 'Identified' ? studentId : '—',
      direction,
      cameras: String(cameraId),
      confidence: Number(confidence),
      result,
      reviewed: result === 'Identified',
    })

    if (result === 'Identified' && direction === 'Entry') {
      metrics.value.entriesToday += 1
      metrics.value.currentlyInsideBase += 1
      if (!insideStudents.value.some((s) => s.id === studentId)) {
        insideStudents.value.unshift({
          id: studentId,
          name: studentName,
          enteredAt: time,
          duration: 'Just entered',
          camera: `Camera ${cameraId}`,
        })
      }
    } else if (result === 'Identified' && direction === 'Exit') {
      metrics.value.currentlyInsideBase = Math.max(0, metrics.value.currentlyInsideBase - 1)
      insideStudents.value = insideStudents.value.filter((s) => s.id !== studentId)
    }

    persist()
    return { result, displayName }
  }

  function markLogReviewed(logId, note = 'Verified by operator') {
    const log = logs.value.find((l) => l.id === logId)
    if (!log) return
    log.reviewed = true
    addAuditLog('Reviewed gate detection log', `${log.student} (${log.time}) - ${note}`)
    persist()
  }

  function addAdminUser(payload) {
    users.value.push({
      id: `usr-${Date.now()}`,
      name: payload.name.trim(),
      email: payload.email.trim(),
      role: payload.role,
      status: payload.status || 'Active',
      lastLogin: 'Never',
    })
    addAuditLog('Added admin user', `${payload.name} (${payload.role})`)
    persist()
  }

  function updateAdminUser(userId, payload) {
    const usr = users.value.find((u) => u.id === userId)
    if (!usr) return
    usr.name = payload.name.trim()
    usr.email = payload.email.trim()
    usr.role = payload.role
    usr.status = payload.status
    addAuditLog('Updated admin user', `${usr.name} (${usr.role})`)
    persist()
  }

  function runHealthCheck() {
    for (const node of healthNodes.value) {
      node.checkedAgo = 'Just now'
      if (node.name === 'Camera 3') {
        const cam3 = cameras.value.find((c) => c.id === 3)
        node.status = cam3?.status || 'Online'
        node.latency = `${cam3?.latencyMs || 48} ms`
      }
    }
    addAuditLog('Executed system health check', 'All 6 infrastructure nodes')
    persist()
  }

  function resolveIncident(incidentId) {
    const inc = incidents.value.find((i) => i.id === incidentId)
    if (!inc) return
    inc.status = 'Resolved'
    addAuditLog('Resolved system incident', `${inc.component}: ${inc.event}`)
    persist()
  }

  function saveSettings(nextSettings) {
    settings.value = JSON.parse(JSON.stringify(nextSettings))
    addAuditLog(
      'Updated system settings',
      `Match ${Number(settings.value.thresholds.match).toFixed(2)}, 2FA ${settings.value.security.twoStep ? 'ON' : 'OFF'}`,
    )
    persist()
  }

  function resetSettings() {
    settings.value = {
      thresholds: { ...DEFAULT_THRESHOLDS },
      transactions: { ...DEFAULT_TRANSACTIONS },
      notifications: { ...DEFAULT_NOTIFICATION_SETTINGS },
      security: { ...DEFAULT_SECURITY_SETTINGS },
    }
    addAuditLog('Reset system settings', 'Restored default configuration')
    persist()
  }

  return {
    students,
    registrations,
    selectedRegistrationId,
    selectedRegistration,
    cameras,
    liveDetections,
    logs,
    insideStudents,
    weeklyTraffic,
    dailyReports,
    users,
    auditLogs,
    healthNodes,
    incidents,
    metrics,
    settings,
    globalSearchQuery,
    pendingRegistrations,
    pendingCount,
    onlineCamerasCount,
    activeAlertsCount,
    unregisteredStudents,
    notRegisteredCount,
    completionRate,
    addAuditLog,
    selectRegistration,
    upsertStudentRegistrationSubmission,
    reviewRegistration,
    syncEnrollment,
    sendReminderToStudent,
    sendReminderToAllUnregistered,
    testCamera,
    saveCamera,
    simulateGateDetection,
    markLogReviewed,
    addAdminUser,
    updateAdminUser,
    runHealthCheck,
    resolveIncident,
    saveSettings,
    resetSettings,
  }
})
