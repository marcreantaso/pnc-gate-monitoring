import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { createInitialStudentData } from '@/data/mockSeed'
import { loadState, saveState } from '@/services/storageService'
import { formatDisplayDate, formatTime12h } from '@/utils/formatters'

export const useStudentStore = defineStore('student', () => {
  const initial = createInitialStudentData()
  const profile = ref(loadState('student_profile', initial.profile))
  const registration = ref(loadState('student_registration', initial.registration))
  const history = ref(loadState('student_history', initial.history))
  const notifications = ref(loadState('student_notifications', initial.notifications))

  function persist() {
    saveState('student_profile', profile.value)
    saveState('student_registration', registration.value)
    saveState('student_history', history.value)
    saveState('student_notifications', notifications.value)
  }

  const unreadCount = computed(() => notifications.value.filter((n) => n.unread).length)

  function setRegStep(step) {
    registration.value.step = step
    persist()
  }

  function setActiveAngle(angleId) {
    registration.value.activeAngle = angleId
    persist()
  }

  function setCameraLabel(label) {
    registration.value.cameraLabel = label
    persist()
  }

  function captureAngle(angleId, previewUrl = '', simulateFailure = false) {
    const nowLabel = `${formatDisplayDate(new Date().toISOString().slice(0, 10))} ${formatTime12h()}`
    if (simulateFailure) {
      registration.value.captures[angleId] = {
        status: 'Failed',
        quality: 54,
        previewUrl,
        capturedAt: nowLabel,
      }
      registration.value.qualityMetrics = {
        lighting: 'Good',
        sharpness: 'Good',
        facePose: 'Check',
        occlusion: 'Failed',
      }
      registration.value.recaptureAngle = angleId
      registration.value.recaptureReason =
        'Face partly hidden. Remove glasses or hair from the face and try again.'
      registration.value.step = 3.5
      persist()
      return { passed: false }
    }

    registration.value.captures[angleId] = {
      status: 'Done',
      quality: angleId === 'front' ? 93 : angleId === 'left' ? 89 : 87,
      previewUrl,
      capturedAt: nowLabel,
    }
    registration.value.qualityMetrics = {
      lighting: 'Good',
      sharpness: 'Good',
      facePose: 'Good',
      occlusion: 'Good',
    }

    if (angleId === 'front') {
      registration.value.activeAngle = 'left'
      if (registration.value.captures.left.status === 'Pending') {
        registration.value.captures.left.status = 'Current'
      }
    } else if (angleId === 'left') {
      registration.value.activeAngle = 'right'
      if (registration.value.captures.right.status === 'Pending') {
        registration.value.captures.right.status = 'Current'
      }
    } else {
      registration.value.step = 4
    }

    persist()
    return { passed: true }
  }

  function retakeAngle(angleId) {
    registration.value.captures[angleId] = {
      status: 'Current',
      quality: 0,
      previewUrl: '',
      capturedAt: '',
    }
    registration.value.activeAngle = angleId
    registration.value.step = 3
    persist()
  }

  function submitRegistration() {
    const todayStr = formatDisplayDate(new Date().toISOString().slice(0, 10))
    profile.value.registrationStatus = 'Under Review'
    profile.value.lastUpdated = todayStr

    registration.value.step = 5
    registration.value.adminRemarks = 'No recapture requested. Contact the MISD office if you need assistance.'
    registration.value.timeline = [
      { step: 1, label: 'Not started', date: todayStr, state: 'done' },
      { step: 2, label: 'In progress', date: todayStr, state: 'done' },
      { step: 3, label: 'Submitted', date: todayStr, state: 'done' },
      { step: 4, label: 'Under review', date: todayStr, state: 'current' },
      { step: 5, label: 'Approved', date: 'Pending review', state: 'pending' },
    ]

    addNotification({
      title: 'Registration submitted',
      body: 'Your 3-angle facial registration has been submitted for MISD review.',
      category: 'decision',
    })
    persist()
  }

  function applyAdminDecision(decision, remarks = '') {
    const todayStr = formatDisplayDate(new Date().toISOString().slice(0, 10))
    if (decision === 'approved') {
      profile.value.registrationStatus = 'Approved'
      registration.value.adminRemarks = remarks || 'Biometric template approved for campus gate access.'
      registration.value.timeline = [
        { step: 1, label: 'Not started', date: todayStr, state: 'done' },
        { step: 2, label: 'In progress', date: todayStr, state: 'done' },
        { step: 3, label: 'Submitted', date: todayStr, state: 'done' },
        { step: 4, label: 'Under review', date: todayStr, state: 'done' },
        { step: 5, label: 'Approved', date: todayStr, state: 'done' },
      ]
      addNotification({
        title: 'Registration approved',
        body: 'Your facial biometric template is now active at campus gates.',
        category: 'decision',
      })
    } else if (decision === 'recapture') {
      profile.value.registrationStatus = 'Recapture'
      registration.value.adminRemarks = remarks
      registration.value.recaptureReason = remarks
      registration.value.recaptureAngle = 'right'
      registration.value.captures.right.status = 'Failed'
      registration.value.timeline = [
        { step: 1, label: 'Not started', date: todayStr, state: 'done' },
        { step: 2, label: 'In progress', date: todayStr, state: 'done' },
        { step: 3, label: 'Submitted', date: todayStr, state: 'done' },
        { step: 4, label: 'Recapture requested', date: todayStr, state: 'current' },
        { step: 5, label: 'Approved', date: 'Pending recapture', state: 'pending' },
      ]
      addNotification({
        title: 'Recapture requested',
        body: remarks,
        category: 'decision',
      })
    } else if (decision === 'rejected') {
      profile.value.registrationStatus = 'Rejected'
      registration.value.adminRemarks = remarks
      registration.value.timeline = [
        { step: 1, label: 'Not started', date: todayStr, state: 'done' },
        { step: 2, label: 'In progress', date: todayStr, state: 'done' },
        { step: 3, label: 'Submitted', date: todayStr, state: 'done' },
        { step: 4, label: 'Under review', date: todayStr, state: 'done' },
        { step: 5, label: 'Rejected', date: todayStr, state: 'current' },
      ]
      addNotification({
        title: 'Registration rejected',
        body: remarks,
        category: 'decision',
      })
    }
    profile.value.lastUpdated = todayStr
    persist()
  }

  function addNotification({ title, body, category = 'system' }) {
    notifications.value.unshift({
      id: `n-${Date.now()}`,
      title,
      body,
      time: 'Just now',
      unread: true,
      category,
    })
    persist()
  }

  function markNotificationRead(id) {
    const item = notifications.value.find((n) => n.id === id)
    if (item) {
      item.unread = false
      persist()
    }
  }

  function markAllNotificationsRead() {
    for (const item of notifications.value) {
      item.unread = false
    }
    persist()
  }

  return {
    profile,
    registration,
    history,
    notifications,
    unreadCount,
    setRegStep,
    setActiveAngle,
    setCameraLabel,
    captureAngle,
    retakeAngle,
    submitRegistration,
    applyAdminDecision,
    addNotification,
    markNotificationRead,
    markAllNotificationsRead,
  }
})
