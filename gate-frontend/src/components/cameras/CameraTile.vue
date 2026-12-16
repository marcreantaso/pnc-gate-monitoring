<script setup lang="ts">
import Hls from 'hls.js';
import { onUnmounted, ref, watch } from 'vue';
import { extractApiError, gateApi } from '../../services/api';
import type { CameraRecord } from '../../types';

const props = defineProps<{ camera: CameraRecord; live: boolean }>();

const videoRef = ref<HTMLVideoElement | null>(null);
const error = ref('');
const simulated = ref(false);
let hls: Hls | null = null;

function destroyStream() {
  hls?.destroy();
  hls = null;
  if (videoRef.value) videoRef.value.removeAttribute('src');
}

async function loadStream() {
  destroyStream();
  error.value = '';
  if (!props.live || !videoRef.value) return;
  try {
    const { streamUrl, simulated: isSimulated } = await gateApi.getCameraViewToken(props.camera.id);
    simulated.value = isSimulated;
    if (!streamUrl) return;
    if (videoRef.value.canPlayType('application/vnd.apple.mpegurl')) {
      videoRef.value.src = streamUrl;
    } else if (Hls.isSupported()) {
      hls = new Hls();
      hls.loadSource(streamUrl);
      hls.attachMedia(videoRef.value);
    } else {
      error.value = 'HLS is not supported on this device.';
    }
  } catch (err) {
    error.value = extractApiError(err, 'Failed to load stream.');
  }
}

watch(() => props.live, (live) => {
  if (live) void loadStream();
  else destroyStream();
}, { immediate: true });

onUnmounted(destroyStream);
</script>

<template>
  <div class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
    <div class="flex items-center justify-between px-3 py-2 border-b border-[var(--border)]">
      <span class="text-xs font-bold text-[var(--text)]">{{ camera.name }}</span>
      <span :class="['text-[10px] font-bold uppercase', camera.status === 'online' ? 'text-[var(--success)]' : camera.status === 'disabled' ? 'text-[var(--text-muted)]' : 'text-[var(--danger)]']">
        {{ camera.status }}
      </span>
    </div>
    <div class="relative bg-[var(--bg)] aspect-video">
      <video v-show="live && !simulated" ref="videoRef" autoplay muted playsinline class="h-full w-full object-cover" />
      <div v-if="!live" class="absolute inset-0 flex items-center justify-center text-xs text-[var(--text-muted)]">Not live</div>
      <div v-else-if="simulated" class="absolute inset-0 flex items-center justify-center text-xs text-[var(--text-muted)]">Simulated — no stream configured</div>
      <p v-if="error" class="absolute bottom-2 left-2 right-2 text-xs font-semibold text-[var(--danger)]">{{ error }}</p>
    </div>
  </div>
</template>
