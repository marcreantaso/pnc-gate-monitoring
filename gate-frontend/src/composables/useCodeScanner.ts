import { BrowserMultiFormatReader, type IScannerControls } from '@zxing/browser';
import { onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue';
import { useRoute } from 'vue-router';

export function useCodeScanner(videoRef: Ref<HTMLVideoElement | null>) {
  const scanning = ref(false);
  const error = ref('');
  let controls: IScannerControls | null = null;
  let generation = 0;

  function stopScan(): void {
    generation += 1;
    if (controls) {
      controls.stop();
      controls = null;
    }
    scanning.value = false;
  }

  async function startScan(onDetected: (value: string) => void): Promise<void> {
    stopScan();
    const gen = generation;
    error.value = '';
    if (!videoRef.value) {
      error.value = 'Scanner preview element missing.';
      return;
    }
    try {
      const reader = new BrowserMultiFormatReader();
      scanning.value = true;
      const started = await reader.decodeFromVideoDevice(undefined, videoRef.value, (result) => {
        if (result) {
          const text = result.getText().trim();
          if (text) {
            stopScan();
            onDetected(text);
          }
        }
      });
      if (gen !== generation) {
        // Stopped/unmounted while the scanner was starting: release it.
        started.stop();
        return;
      }
      controls = started;
    } catch (err) {
      if (gen === generation) {
        error.value = err instanceof Error ? err.message : 'Unable to start barcode/QR scanner.';
      }
      stopScan();
    }
  }

  let route: ReturnType<typeof useRoute> | null = null;
  try {
    route = useRoute();
  } catch {
    route = null;
  }
  if (route) {
    watch(
      () => route?.fullPath,
      () => stopScan(),
    );
  }

  onMounted(() => {
    window.addEventListener('pagehide', stopScan);
  });

  onBeforeUnmount(() => {
    window.removeEventListener('pagehide', stopScan);
    stopScan();
  });

  return { scanning, error, startScan, stopScan };
}
