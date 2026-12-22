import * as faceapi from '@vladmandic/face-api';
import { ref, type Ref } from 'vue';
import { useCamera } from './useCamera';

let modelsPromise: Promise<void> | null = null;

async function ensureModelsLoaded(): Promise<void> {
  if (!modelsPromise) {
    modelsPromise = Promise.all([
      faceapi.nets.tinyFaceDetector.loadFromUri(`${import.meta.env.BASE_URL}models`),
      faceapi.nets.faceLandmark68TinyNet.loadFromUri(`${import.meta.env.BASE_URL}models`),
      faceapi.nets.faceRecognitionNet.loadFromUri(`${import.meta.env.BASE_URL}models`),
    ]).then(() => undefined);
  }
  return modelsPromise;
}

export function useFaceApi(videoRef: Ref<HTMLVideoElement | null>) {
  const ready = ref(false);
  const error = ref('');
  const camera = useCamera(videoRef);

  async function startCamera(): Promise<void> {
    error.value = '';
    try {
      // Camera first (owned by useCamera: single stream, released on
      // unmount/route change/pagehide): face-api model loading must
      // never block or crash the camera. Models load lazily in the
      // background and degrade with a readable note if unavailable.
      const ok = await camera.start();
      if (!ok) {
        error.value = camera.error.value || 'Camera or model initialization failed.';
        return;
      }
      void ensureModelsLoaded()
        .then(() => {
          ready.value = true;
        })
        .catch(() => {
          error.value = 'Face models unavailable. Liveness checks are off, camera capture still works.';
        });
    } catch (err) {
      error.value = err instanceof Error ? err.message : 'Camera or model initialization failed.';
      camera.stop();
    }
  }

  function stopCamera(): void {
    camera.stop();
  }

  async function captureFrameBlob(): Promise<Blob | null> {
    if (!videoRef.value || !camera.active.value) {
      error.value = 'Camera is not active.';
      return null;
    }
    const video = videoRef.value;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      error.value = 'Could not capture a frame.';
      return null;
    }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    return new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.85));
  }

  async function captureFrameBase64(): Promise<string | null> {
    const blob = await captureFrameBlob();
    if (!blob) return null;
    const dataUrl = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.readAsDataURL(blob);
    });
    return dataUrl.replace(/^data:image\/jpeg;base64,/, '');
  }

  async function captureEmbedding(): Promise<number[] | null> {
    error.value = '';
    if (!videoRef.value || !camera.active.value) {
      error.value = 'Camera is not active.';
      return null;
    }
    await ensureModelsLoaded();
    const detection = await faceapi
      .detectSingleFace(videoRef.value, new faceapi.TinyFaceDetectorOptions())
      .withFaceLandmarks(true)
      .withFaceDescriptor();

    if (!detection) {
      error.value = 'No face detected. Center face in frame.';
      return null;
    }
    if (detection.detection.score < 0.7 || detection.detection.box.width < 100 || detection.detection.box.height < 100) {
      error.value = 'Face quality too low. Move closer and brighten the frame.';
      return null;
    }

    return Array.from(detection.descriptor);
  }

  return { ready, cameraActive: camera.active, error, startCamera, stopCamera, captureEmbedding, captureFrameBlob, captureFrameBase64 };
}
