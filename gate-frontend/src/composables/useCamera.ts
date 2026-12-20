import { onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue';
import { useRoute } from 'vue-router';

/**
 * Single owner of a local MediaStream for a view.
 *
 * Guarantees:
 * - Never opens a second stream while one is live or starting.
 * - Stops every track on stop(), before any restart/switch, on
 *   onBeforeUnmount, on route change, and on pagehide.
 * - If stop() happens while getUserMedia() is still pending, the
 *   late stream is stopped immediately and never attached.
 */
export function useCamera(videoRef: Ref<HTMLVideoElement | null>) {
  const active = ref(false);
  const error = ref('');
  let stream: MediaStream | null = null;
  let starting: Promise<void> | null = null;
  let generation = 0;

  function clearTracks(): void {
    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
      stream = null;
    }
    if (videoRef.value) {
      videoRef.value.srcObject = null;
    }
    active.value = false;
  }

  function stop(): void {
    generation += 1;
    starting = null;
    clearTracks();
  }

  async function start(constraints: MediaStreamConstraints = {
    video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
    audio: false,
  }): Promise<boolean> {
    if (stream || starting) {
      if (starting) await starting;
      return stream !== null;
    }

    error.value = '';
    const gen = ++generation;
    starting = (async () => {
      const acquired = await navigator.mediaDevices.getUserMedia(constraints);
      if (gen !== generation) {
        // Stopped (or superseded) while waiting: release immediately.
        acquired.getTracks().forEach((track) => track.stop());
        return;
      }
      stream = acquired;
      if (videoRef.value) {
        videoRef.value.srcObject = stream;
        await videoRef.value.play();
      }
      if (gen !== generation) {
        clearTracks();
        return;
      }
      active.value = true;
    })();

    try {
      await starting;
      return stream !== null;
    } catch (err) {
      if (gen === generation) {
        error.value = err instanceof Error ? err.message : 'Camera initialization failed.';
        clearTracks();
      }
      return false;
    } finally {
      if (gen === generation) {
        starting = null;
      }
    }
  }

  // Route change: views normally unmount, but stop explicitly so a
  // kept-alive view can never retain a live stream.
  let route: ReturnType<typeof useRoute> | null = null;
  try {
    route = useRoute();
  } catch {
    route = null;
  }
  if (route) {
    watch(
      () => route?.fullPath,
      () => stop(),
    );
  }

  onMounted(() => {
    window.addEventListener('pagehide', stop);
  });

  onBeforeUnmount(() => {
    window.removeEventListener('pagehide', stop);
    stop();
  });

  return { active, error, start, stop };
}
