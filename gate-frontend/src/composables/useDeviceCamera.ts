import * as faceapi from '@vladmandic/face-api';
import { computed, onUnmounted, ref, type Ref } from 'vue';
import type { FaceDetection } from '../types';
import { useCamera } from './useCamera';
import type { QualityCheck } from './useEnrollmentStream';

export type DeviceCameraPermission = 'unknown' | 'prompt' | 'granted' | 'denied' | 'unsupported';

/**
 * What the current pose expects:
 * - front: face looking straight at the camera
 * - turn: head turned to one side; sign 0 accepts either side (the first
 *   profile), 1/-1 requires a specific yaw direction (the opposite side)
 *
 * Yaw is (nose x - eye midpoint x) / eye distance in raw frame pixels, so
 * positive means the nose points toward the image's right side.
 */
export type PoseTarget = { kind: 'front' } | { kind: 'turn'; sign: 1 | -1 | 0; label: 'left' | 'right' };

const DETECT_INTERVAL_MS = 150;
const MAX_CAPTURE_EDGE = 1280;
const MIN_FACE_WIDTH = 80;
const MIN_BRIGHTNESS = 40;
const MIN_SHARPNESS = 30;
const FRONT_MAX_YAW = 0.25;
const TURN_MIN_YAW = 0.3;
const TURN_MAX_YAW = 0.65;

let modelsPromise: Promise<void> | null = null;

function ensureModelsLoaded(): Promise<void> {
  if (!modelsPromise) {
    modelsPromise = Promise.all([
      faceapi.nets.tinyFaceDetector.loadFromUri(`${import.meta.env.BASE_URL}models`),
      faceapi.nets.faceLandmark68TinyNet.loadFromUri(`${import.meta.env.BASE_URL}models`),
    ]).then(() => undefined);
  }
  return modelsPromise;
}

/**
 * Camera of the device the browser runs on (phone, tablet, laptop).
 *
 * Privacy: the camera is NEVER opened automatically - enable() must be
 * called from an explicit user action (a button), and only then does the
 * browser show its permission prompt.
 */
export function useDeviceCamera(videoRef: Ref<HTMLVideoElement | null>, poseTarget?: Ref<PoseTarget>) {
  const camera = useCamera(videoRef);
  const permission = ref<DeviceCameraPermission>('unknown');
  const facingMode = ref<'user' | 'environment'>('user');
  const detection = ref<FaceDetection | null>(null);
  const error = ref('');
  const framesSeen = ref(false);
  const fps = ref(0);
  const poseYaw = ref<number | null>(null);
  const frameWidth = ref(0);
  const frameHeight = ref(0);

  let detectTimer: number | null = null;
  let detecting = false;
  let fpsFrames = 0;
  let fpsStart = 0;
  const measureCanvas = document.createElement('canvas');

  const target = computed<PoseTarget>(() => poseTarget?.value ?? { kind: 'front' });

  // Front-facing previews are mirrored selfie-style, like modern scanner apps.
  const mirror = computed(() => facingMode.value === 'user');

  const supported = computed(
    () =>
      typeof navigator !== 'undefined' &&
      typeof window !== 'undefined' &&
      !!navigator.mediaDevices?.getUserMedia &&
      window.isSecureContext,
  );

  const secureHint = computed(() =>
    typeof window === 'undefined'
      ? ''
      : `${window.location.protocol === 'https:' ? window.location.href : `https://${window.location.hostname}:5173`}`,
  );

  async function refreshPermission(): Promise<void> {
    if (!supported.value) {
      permission.value = 'unsupported';
      return;
    }
    const permissions = navigator.permissions as Permissions | undefined;
    if (!permissions?.query) return;
    try {
      const status = await permissions.query({ name: 'camera' as PermissionName });
      permission.value = status.state as DeviceCameraPermission;
      status.onchange = () => {
        permission.value = status.state as DeviceCameraPermission;
      };
    } catch {
      // Safari and Firefox do not expose the camera permission here;
      // the state stays 'unknown' until an attempt is made.
    }
  }
  void refreshPermission();

  function measure(box: { x: number; y: number; width: number; height: number }): { brightness: number; sharpness: number } {
    const video = videoRef.value;
    if (!video || !video.videoWidth) return { brightness: 0, sharpness: 0 };
    const w = Math.max(8, Math.round(Math.min(120, box.width)));
    const h = Math.max(8, Math.round(w * (box.height / Math.max(1, box.width))));
    measureCanvas.width = w;
    measureCanvas.height = h;
    const ctx = measureCanvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return { brightness: 0, sharpness: 0 };
    ctx.drawImage(video, box.x, box.y, box.width, box.height, 0, 0, w, h);
    const { data } = ctx.getImageData(0, 0, w, h);

    const gray = new Float32Array(w * h);
    let sum = 0;
    for (let i = 0; i < gray.length; i++) {
      const value = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
      gray[i] = value;
      sum += value;
    }
    const brightness = sum / gray.length;

    // Variance of the Laplacian: low variance = blurry, high = sharp edges.
    const laplacians: number[] = [];
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x;
        laplacians.push(4 * gray[i] - gray[i - 1] - gray[i + 1] - gray[i - w] - gray[i + w]);
      }
    }
    let sharpness = 0;
    if (laplacians.length) {
      const mean = laplacians.reduce((a, b) => a + b, 0) / laplacians.length;
      sharpness = laplacians.reduce((a, b) => a + (b - mean) ** 2, 0) / laplacians.length;
    }
    return { brightness: Math.round(brightness), sharpness: Math.round(sharpness) };
  }

  function poseAssessment(yaw: number): { ok: boolean; hint: string | null } {
    if (target.value.kind === 'front') {
      return { ok: Math.abs(yaw) <= FRONT_MAX_YAW, hint: Math.abs(yaw) <= FRONT_MAX_YAW ? null : 'Look straight at the camera' };
    }
    const side = target.value.sign === 0 ? (yaw >= 0 ? 1 : -1) : target.value.sign;
    if (side * yaw < TURN_MIN_YAW) {
      return { ok: false, hint: `Turn your head to the ${target.value.label}` };
    }
    if (Math.abs(yaw) > TURN_MAX_YAW) {
      return { ok: false, hint: 'Too far - keep your whole face visible' };
    }
    return { ok: true, hint: null };
  }

  function buildDetection(result: faceapi.WithFaceLandmarks<{ detection: faceapi.FaceDetection }, faceapi.FaceLandmarks68>): FaceDetection {
    const { box } = result.detection;
    const points = result.landmarks.positions;
    const average = (from: number, to: number) => {
      let x = 0;
      let y = 0;
      for (let i = from; i <= to; i++) {
        x += points[i].x;
        y += points[i].y;
      }
      const count = to - from + 1;
      return { x: x / count, y: y / count };
    };
    const leftEye = average(36, 41);
    const rightEye = average(42, 47);
    const nose = points[30];

    const eyeDistance = Math.abs(rightEye.x - leftEye.x) || 1;
    const yaw = (nose.x - (leftEye.x + rightEye.x) / 2) / eyeDistance;
    const roll = Math.abs((Math.atan2(rightEye.y - leftEye.y, rightEye.x - leftEye.x) * 180) / Math.PI);
    const frontal = Math.abs(yaw) < 0.35 && roll < 15;
    poseYaw.value = Number(yaw.toFixed(3));

    const { brightness, sharpness } = measure(box);
    const pose = poseAssessment(yaw);

    const reason =
      box.width < MIN_FACE_WIDTH
        ? `Move closer (${Math.round(box.width)}px, need ${MIN_FACE_WIDTH}px)`
        : brightness < MIN_BRIGHTNESS
          ? 'Too dark - find better lighting'
          : sharpness < MIN_SHARPNESS
            ? 'Image is blurry - hold still'
            : pose.hint;

    return {
      box: [box.x, box.y, box.width, box.height],
      trackId: 0,
      state: 'checking',
      identity: null,
      label: reason ?? 'Ready',
      quality: {
        width: Math.round(box.width),
        height: Math.round(box.height),
        sharpness,
        brightness,
        frontal,
        ok: reason === null,
        reason,
      },
    };
  }

  function scheduleDetect(): void {
    if (detectTimer !== null) return;
    const tick = async () => {
      detectTimer = null;
      const video = videoRef.value;
      if (!camera.active.value || !video) return;
      // Background tabs do not need detection; keep the camera but idle.
      if (document.hidden) {
        detectTimer = window.setTimeout(tick, 500);
        return;
      }
      if (video.readyState >= 2 && !detecting) {
        detecting = true;
        try {
          await ensureModelsLoaded();
          const result = await faceapi
            .detectSingleFace(video, new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.4 }))
            .withFaceLandmarks(true);
          frameWidth.value = video.videoWidth;
          frameHeight.value = video.videoHeight;
          detection.value = result ? buildDetection(result) : null;
          framesSeen.value = true;
        } catch (err) {
          // Keep the last detection, but tell the user detection is broken.
          if (!error.value) {
            error.value = `Face detection unavailable: ${err instanceof Error ? err.message : 'unknown error'}`;
          }
        } finally {
          detecting = false;
        }
      }
      // Serial scheduling: the next scan starts only after this one finished.
      if (camera.active.value) detectTimer = window.setTimeout(tick, DETECT_INTERVAL_MS);
    };
    detectTimer = window.setTimeout(tick, 0);
  }

  function stopDetection(): void {
    if (detectTimer !== null) {
      window.clearTimeout(detectTimer);
      detectTimer = null;
    }
    detection.value = null;
    framesSeen.value = false;
    fps.value = 0;
    poseYaw.value = null;
  }

  function friendlyError(message: string): string {
    if (/denied|NotAllowed|Permission/i.test(message)) {
      return 'Camera permission was denied. Allow camera access for this site in the browser settings, then try again.';
    }
    if (/NotFound|Requested device|no camera/i.test(message)) {
      return 'No camera was found on this device.';
    }
    if (/NotReadable|in use|Track start/i.test(message)) {
      return 'The camera is already in use by another app or tab. Close it and try again.';
    }
    return message || 'Could not start the camera.';
  }

  function startFpsCounter(): void {
    const video = videoRef.value as (HTMLVideoElement & { requestVideoFrameCallback?: (cb: () => void) => number }) | null;
    if (!video?.requestVideoFrameCallback) return;
    fpsFrames = 0;
    fpsStart = performance.now();
    const onFrame = () => {
      if (!camera.active.value) return;
      fpsFrames += 1;
      const now = performance.now();
      if (now - fpsStart >= 1000) {
        fps.value = Math.round((fpsFrames * 1000) / (now - fpsStart));
        fpsFrames = 0;
        fpsStart = now;
      }
      video.requestVideoFrameCallback?.(onFrame);
    };
    video.requestVideoFrameCallback(onFrame);
  }

  async function enable(): Promise<boolean> {
    error.value = '';
    if (!supported.value) {
      permission.value = 'unsupported';
      error.value = `Camera access needs an HTTPS connection. Open ${secureHint.value} instead.`;
      return false;
    }
    if (camera.active.value) return true;
    if (videoRef.value) videoRef.value.muted = true;

    const ok = await camera.start({
      video: {
        facingMode: { ideal: facingMode.value },
        width: { ideal: 1280 },
        height: { ideal: 720 },
      },
      audio: false,
    });
    if (!ok) {
      error.value = friendlyError(camera.error.value);
      if (permission.value !== 'granted' && /denied|NotAllowed|Permission/i.test(camera.error.value)) {
        permission.value = 'denied';
      }
      return false;
    }
    permission.value = 'granted';
    scheduleDetect();
    startFpsCounter();
    return true;
  }

  async function flip(): Promise<void> {
    facingMode.value = facingMode.value === 'user' ? 'environment' : 'user';
    if (camera.active.value) {
      stopDetection();
      camera.stop();
      await enable();
    }
  }

  function stop(): void {
    stopDetection();
    camera.stop();
  }

  async function capture(): Promise<{ blob: Blob; preview: string } | null> {
    const video = videoRef.value;
    if (!video || !camera.active.value) {
      error.value = 'Camera is not active.';
      return null;
    }
    const vw = video.videoWidth || 640;
    const vh = video.videoHeight || 480;
    const scale = Math.min(1, MAX_CAPTURE_EDGE / Math.max(vw, vh));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(vw * scale);
    canvas.height = Math.round(vh * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      error.value = 'Could not capture a frame.';
      return null;
    }
    // Captured frames stay unmirrored (raw sensor data) like the embedding input.
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const preview = canvas.toDataURL('image/jpeg', 0.85);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.85));
    return blob ? { blob, preview } : null;
  }

  const checks = computed<QualityCheck[]>(() => {
    const quality = detection.value?.quality;
    const pose = poseAssessment(poseYaw.value ?? 0);
    return [
      {
        label: 'Camera active',
        ok: camera.active.value ? true : null,
        detail: camera.active.value ? (facingMode.value === 'user' ? 'Front camera' : 'Rear camera') : error.value || 'not started',
      },
      {
        label: 'Face detected',
        ok: detection.value ? true : framesSeen.value ? false : null,
        detail: detection.value ? 'face in frame' : 'no face in frame',
      },
      {
        label: 'Lighting good',
        ok: quality?.brightness !== undefined ? quality.brightness >= MIN_BRIGHTNESS : null,
        detail: quality?.brightness !== undefined ? `${quality.brightness} (need >= ${MIN_BRIGHTNESS})` : '',
      },
      {
        label: 'Distance optimal',
        ok: quality ? quality.width >= MIN_FACE_WIDTH : null,
        detail: quality ? `${quality.width}px (need >= ${MIN_FACE_WIDTH}px)` : '',
      },
      {
        label: 'Sharpness high',
        ok: quality ? quality.sharpness >= MIN_SHARPNESS : null,
        detail: quality ? `${quality.sharpness} (need >= ${MIN_SHARPNESS})` : '',
      },
      {
        label: target.value.kind === 'front' ? 'Face frontal' : `Head turned ${target.value.label}`,
        ok: detection.value ? pose.ok : null,
        detail: poseYaw.value !== null ? `yaw ${poseYaw.value}` : '',
      },
    ];
  });

  const faceReady = computed(() => Boolean(detection.value?.quality?.ok));

  onUnmounted(stop);

  return {
    supported, permission, facingMode, mirror, detection, error, framesSeen, fps, poseYaw,
    frameWidth, frameHeight, checks, faceReady,
    cameraActive: camera.active,
    enable, flip, stop, capture,
  };
}
