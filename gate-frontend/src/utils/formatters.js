export function getInitials(fullName = '') {
  const parts = String(fullName).trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'PN'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

export function formatScore(value) {
  const num = Number(value)
  if (Number.isNaN(num)) return '0.00'
  return num.toFixed(2)
}

export function formatPercent(value) {
  const num = Number(value)
  if (Number.isNaN(num)) return '0%'
  return `${Math.round(num)}%`
}

export function formatNowTimestamp() {
  const d = new Date()
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  const ss = String(d.getSeconds()).padStart(2, '0')
  return `${months[d.getMonth()]} ${d.getDate()}, ${hh}:${mm}:${ss}`
}

export function formatDisplayDate(isoDate) {
  if (!isoDate) return ''
  const parsed = new Date(`${isoDate}T00:00:00`)
  if (Number.isNaN(parsed.getTime())) return isoDate
  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

export function formatTime12h(date = new Date()) {
  return date.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  })
}

export function statusTone(status) {
  const key = String(status || '').toLowerCase()
  if (['approved', 'enrolled', 'online', 'verified', 'identified', 'passed', 'resolved', 'active', 'good', 'ok'].includes(key)) {
    return 'success'
  }
  if (['under review', 'recapture', 'uncertain', 'warning', 'check', 'low', 'lagging'].includes(key)) {
    return 'warning'
  }
  if (['rejected', 'failed', 'offline', 'unknown', 'investigating', 'inactive'].includes(key)) {
    return 'danger'
  }
  if (['submitted', 'in progress', 'entry', 'exit', 'info'].includes(key)) {
    return 'info'
  }
  return 'neutral'
}
