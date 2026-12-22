import { onUnmounted, ref } from 'vue';
import { gateApi } from '../services/api';
import type { FaceDetection } from '../types';

/**
 * Live frames from gate-vision for one source, used when no HLS camera
 * gateway is configured. The socket owns the source: closing it lets the
 * service release the camera after its idle delay.
 */
export function useSourceStream() {
  const active = ref(false);
  const connected = ref(false);
  const message = ref('');
  const frameSrc = ref('');
  const frameWidth = ref(640);
  const frameHeight = ref(480);
  const detections = ref<FaceDetection[]>([]);
  const videoFps = ref(0);
  const frameStamps: number[] = [];
  let socket: WebSocket | null = null;

  async function open(cameraId?: number, options?: { faces?: boolean; frames?: boolean }) {
    close();
    message.value = '';
    try {
      const session = await gateApi.getRecognitionToken(cameraId);
      const faces = options?.faces === false ? '0' : '1';
      const frames = options?.frames === false ? '&frames=0' : '';
      const ws = new WebSocket(`${session.wsUrl}&faces=${faces}${frames}&token=${encodeURIComponent(session.token)}`);
      socket = ws;
      active.value = true;
      ws.onopen = () => {
        connected.value = true;
      };
      ws.onerror = () => {
        connected.value = false;
        message.value = 'Stream unavailable. Is gate-vision running?';
      };
      ws.onclose = () => {
        if (socket === ws) {
          connected.value = false;
          active.value = false;
          socket = null;
        }
      };
      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as {
            type?: string; message?: string; frame?: string | null;
            width?: number; height?: number; detections?: FaceDetection[];
          };
          if (msg.type === 'frame') {
            const now = performance.now();
            frameStamps.push(now);
            while (frameStamps.length && frameStamps[0] < now - 2000) frameStamps.shift();
            videoFps.value = Math.round(frameStamps.length / 2);
            if (msg.frame) frameSrc.value = `data:image/jpeg;base64,${msg.frame}`;
            if (msg.width && msg.height) {
              frameWidth.value = msg.width;
              frameHeight.value = msg.height;
            }
            detections.value = msg.detections ?? [];
            connected.value = true;
            message.value = '';
          } else if (msg.message) {
            message.value = msg.message;
          }
        } catch {
          // Ignore malformed frames; the stream keeps running.
        }
      };
    } catch {
      message.value = 'Could not start the stream.';
    }
  }

  function close() {
    socket?.close();
    socket = null;
    active.value = false;
    connected.value = false;
    frameSrc.value = '';
    detections.value = [];
  }

  onUnmounted(close);

  return { active, connected, message, frameSrc, frameWidth, frameHeight, detections, videoFps, open, close };
}
