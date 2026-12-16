import * as faceapi from '@vladmandic/face-api';
import { onUnmounted, ref, type Ref } from 'vue';

function dist(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function eyeAspectRatio(eye: { x: number; y: number }[]): number {
  const horizontal = dist(eye[0], eye[3]);
  if (horizontal === 0) return 1;
  return (dist(eye[1], eye[5]) + dist(eye[2], eye[4])) / (2 * horizontal);
}

export function useLiveness(videoRef: Ref<HTMLVideoElement | null>) {
  const running = ref(false);
  const passed = ref(false);
  const status = ref('');
  let timer: number | undefined;

  function stop() {
    running.value = false;
    if (timer !== undefined) window.clearInterval(timer);
    timer = undefined;
  }

  async function startBlinkChallenge() {
    passed.value = false;
    status.value = 'Blink when ready…';
    running.value = true;
    let sawOpen = false;
    const deadline = Date.now() + 10000;

    timer = window.setInterval(async () => {
      if (!videoRef.value || Date.now() > deadline) {
        status.value = 'Liveness timed out. Try again.';
        stop();
        return;
      }
      const detection = await faceapi
        .detectSingleFace(videoRef.value, new faceapi.TinyFaceDetectorOptions())
        .withFaceLandmarks(true);
      if (!detection) return;

      const landmarks = detection.landmarks.positions;
      const leftEar = eyeAspectRatio(landmarks.slice(36, 42));
      const rightEar = eyeAspectRatio(landmarks.slice(42, 48));
      const ear = (leftEar + rightEar) / 2;

      if (ear > 0.22) sawOpen = true;
      if (sawOpen && ear < 0.14) {
        passed.value = true;
        status.value = 'Blink detected.';
        stop();
      }
    }, 200);
  }

  onUnmounted(stop);

  return { running, passed, status, startBlinkChallenge, stop };
}
