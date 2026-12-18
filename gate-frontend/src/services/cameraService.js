export const SIMULATED_CAMERAS = [
  { id: 'sim-hd', label: 'Integrated HD Camera' },
  { id: 'sim-usb', label: 'External USB Webcam' },
]

export async function listAvailableCameras() {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) {
    return SIMULATED_CAMERAS
  }
  try {
    const devices = await navigator.mediaDevices.enumerateDevices()
    const videoInputs = devices
      .filter((d) => d.kind === 'videoinput')
      .map((d, idx) => ({
        id: d.deviceId || `cam-${idx}`,
        label: d.label || `Camera ${idx + 1}`,
      }))
    return videoInputs.length > 0 ? videoInputs : SIMULATED_CAMERAS
  } catch {
    return SIMULATED_CAMERAS
  }
}

export async function startCameraStream(deviceId) {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    return { stream: null, simulated: true }
  }
  try {
    const constraints = {
      video: deviceId && !deviceId.startsWith('sim-') ? { deviceId: { exact: deviceId } } : { facingMode: 'user' },
      audio: false,
    }
    const stream = await navigator.mediaDevices.getUserMedia(constraints)
    return { stream, simulated: false }
  } catch {
    return { stream: null, simulated: true }
  }
}

export function stopCameraStream(stream) {
  if (!stream || typeof stream.getTracks !== 'function') return
  for (const track of stream.getTracks()) {
    track.stop()
  }
}

export function renderSimulatedSnapshot(angleLabel = 'Front', studentName = 'Juan Dela Cruz') {
  if (typeof document === 'undefined') return ''
  const canvas = document.createElement('canvas')
  canvas.width = 480
  canvas.height = 300
  const ctx = canvas.getContext('2d')
  if (!ctx) return ''

  const grad = ctx.createRadialGradient(240, 140, 20, 240, 150, 260)
  grad.addColorStop(0, '#243b31')
  grad.addColorStop(1, '#101417')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, canvas.width, canvas.height)

  // Head silhouette adjusted slightly by angle
  const offsetX = angleLabel === 'Left' ? -18 : angleLabel === 'Right' ? 18 : 0
  ctx.strokeStyle = '#5fc796'
  ctx.lineWidth = 2.5
  ctx.beginPath()
  ctx.ellipse(240 + offsetX, 138, 56, 74, 0, 0, Math.PI * 2)
  ctx.stroke()
  ctx.fillStyle = 'rgba(95, 199, 150, 0.12)'
  ctx.fill()

  ctx.fillStyle = '#e5e7eb'
  ctx.font = 'bold 16px sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText(`${angleLabel.toUpperCase()} CAPTURE`, 240, 250)

  ctx.fillStyle = '#9ca3af'
  ctx.font = '12px monospace'
  ctx.fillText(`${studentName} · ${new Date().toLocaleTimeString()}`, 240, 272)

  return canvas.toDataURL('image/png')
}
