import { computed, onUnmounted, ref, watch } from 'vue';
import { gateApi } from '../services/api';
import type { CameraRecord, FaceDetection } from '../types';

export interface QualityCheck {
  label: string;
  ok: boolean | null;
  detail: string;
}

export function useEnrollmentStream() {
  const cameras = ref<CameraRecord[]>([]);
  const sourceId = ref<string>('webcam');
  const streaming = ref(false);
  const streamError = ref('');
  const frameSrc = ref('');
  const detections = ref<FaceDetection[]>([]);
  const frameWidth = ref(640);
  const frameHeight = ref(480);
  const streamFps = ref(0);
  const framesReceived = ref(false);
  let socket: WebSocket | null = null;

  const bestDetection = computed(() =>
    detections.value.reduce<FaceDetection | null>(
      (best, d) => (!best || d.box[2] * d.box[3] > best.box[2] * best.box[3] ? d : best),
      null,
    ),
  );

  const checks = computed<QualityCheck[]>(() => {
    const q = bestDetection.value?.quality;
    return [
      { label: 'Service connected', ok: streaming.value ? true : null, detail: streaming.value ? 'connected' : streamError.value || 'not started' },
      { label: 'Face detected', ok: detections.value.length ? true : framesReceived.value ? false : null, detail: detections.value.length ? `${detections.value.length} face(s)` : 'no face in frame' },
      { label: 'Lighting good', ok: q?.brightness !== undefined ? q.brightness >= 40 : null, detail: q?.brightness !== undefined ? `${q.brightness} (need ≥40)` : '—' },
      { label: 'Distance optimal', ok: q ? q.width >= 80 : null, detail: q ? `${q.width}px (need ≥80px)` : '—' },
      { label: 'Sharpness high', ok: q ? q.sharpness >= 30 : null, detail: q ? `${q.sharpness} (need ≥30)` : '—' },
    ];
  });

  const faceReady = computed(() => Boolean(framesReceived.value && bestDetection.value?.quality?.ok));

  function stopStream() {
    socket?.close();
    socket = null;
    streaming.value = false;
    frameSrc.value = '';
    detections.value = [];
    framesReceived.value = false;
  }

  async function loadCameras() {
    try {
      cameras.value = (await gateApi.getCameras()).filter((c) => c.enabled);
    } catch {
      cameras.value = [];
    }
  }

  async function startStream() {
    stopStream();
    streamError.value = '';
    try {
      const cameraId = sourceId.value === 'webcam' ? undefined : Number(sourceId.value);
      const session = await gateApi.getRecognitionToken(cameraId);
      const ws = new WebSocket(`${session.wsUrl}&token=${encodeURIComponent(session.token)}`);
      socket = ws;
      ws.onopen = () => {
        streaming.value = true;
      };
      ws.onerror = () => {
        streamError.value = 'Recognition service offline. Start gate-vision and retry.';
        streaming.value = false;
      };
      ws.onclose = () => {
        if (socket === ws) {
          streaming.value = false;
          socket = null;
        }
      };
      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as {
            type?: string; message?: string; frame?: string | null;
            width?: number; height?: number; fps?: number; detections?: FaceDetection[];
          };
          if (msg.type === 'frame') {
            if (msg.frame) frameSrc.value = `data:image/jpeg;base64,${msg.frame}`;
            if (msg.width && msg.height) {
              frameWidth.value = msg.width;
              frameHeight.value = msg.height;
            }
            if (typeof msg.fps === 'number') streamFps.value = msg.fps;
            detections.value = msg.detections ?? [];
            framesReceived.value = true;
            streamError.value = '';
          } else if (msg.message) {
            streamError.value = msg.message;
          }
        } catch {
          // Ignore malformed frames; the stream keeps running.
        }
      };
    } catch {
      streamError.value = 'Could not start a recognition session. Is the backend/OpenCV service running?';
    }
  }

  watch(sourceId, () => {
    if (streaming.value) void startStream();
  });

  onUnmounted(stopStream);

  return {
    cameras, sourceId, streaming, streamError, frameSrc, detections,
    frameWidth, frameHeight, streamFps, framesReceived,
    bestDetection, checks, faceReady,
    loadCameras, startStream, stopStream,
  };
}
