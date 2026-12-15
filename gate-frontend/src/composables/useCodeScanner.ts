import { BrowserMultiFormatReader, type IScannerControls } from '@zxing/browser';
import { onUnmounted, ref, type Ref } from 'vue';

export function useCodeScanner(videoRef: Ref<HTMLVideoElement | null>) {
  const scanning = ref(false);
  const error = ref('');
  let controls: IScannerControls | null = null;

  async function startScan(onDetected: (value: string) => void): Promise<void> {
    stopScan();
    error.value = '';
    if (!videoRef.value) {
      error.value = 'Scanner preview element missing.';
      return;
    }
    try {
      const reader = new BrowserMultiFormatReader();
      scanning.value = true;
      controls = await reader.decodeFromVideoDevice(undefined, videoRef.value, (result) => {
        if (result) {
          const text = result.getText().trim();
          if (text) {
            stopScan();
            onDetected(text);
          }
        }
      });
    } catch (err) {
      error.value = err instanceof Error ? err.message : 'Unable to start barcode/QR scanner.';
      stopScan();
    }
  }

  function stopScan(): void {
    if (controls) {
      controls.stop();
      controls = null;
    }
    scanning.value = false;
  }

  onUnmounted(() => {
    stopScan();
  });

  return { scanning, error, startScan, stopScan };
}
