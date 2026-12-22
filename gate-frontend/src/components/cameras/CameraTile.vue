<script setup lang="ts">
import Hls from 'hls.js';
import { Maximize2, Minimize2 } from 'lucide-vue-next';
import { computed, onUnmounted, ref, watch } from 'vue';
import { useSourceStream } from '../../composables/useSourceStream';
import FaceLabelOverlay from './FaceLabelOverlay.vue';
import { extractApiError, gateApi } from '../../services/api';
import type { CameraRecord } from '../../types';

const props = defineProps<{ camera: CameraRecord; live: boolean; diagnostics?: boolean }>();

const videoRef = ref<HTMLVideoElement | null>(null);
const error = ref('');
const notConnected = ref(false);
const gatewayActive = ref(false);
const maximized = ref(false);
let hls: Hls | null = null;

const stream = useSourceStream();
const showVisionFrames = computed(() => !gatewayActive.value && Boolean(stream.frameSrc.value));
const badge = computed(() => {
  if (gatewayActive.value || stream.connected.value) return 'LIVE';
  if (props.camera.status === 'online') return 'ONLINE';
  return props.camera.status.toUpperCase();
});
const badgeClass = computed(() =>
  gatewayActive.value || stream.connected.value || props.camera.status === 'online'
    ? 'text-[var(--success)]'
    : props.camera.status === 'disabled'
      ? 'text-[var(--text-muted)]'
      : 'text-[var(--danger)]',
);

function destroyStream() {
  hls?.destroy();
  hls = null;
  if (videoRef.value) videoRef.value.removeAttribute('src');
  stream.close();
  gatewayActive.value = false;
}

async function loadStream() {
  destroyStream();
  error.value = '';
  if (!props.live) return;
  try {
    const { streamUrl, connected } = await gateApi.getCameraViewToken(props.camera.id);
    notConnected.value = !connected || !streamUrl;
    if (!streamUrl || !videoRef.value) {
      // No camera gateway configured: gate-vision frames + recognition.
      await stream.open(props.camera.id, { faces: true });
      return;
    }
    if (videoRef.value.canPlayType('application/vnd.apple.mpegurl')) {
      videoRef.value.src = streamUrl;
      gatewayActive.value = true;
    } else if (Hls.isSupported()) {
      hls = new Hls();
      hls.loadSource(streamUrl);
      hls.attachMedia(videoRef.value);
      gatewayActive.value = true;
    } else {
      error.value = 'HLS is not supported on this device.';
    }
    // Recognition runs on every live tile. With gateway video already
    // on screen, subscribe detections-only (frames=0) for the overlay.
    await stream.open(props.camera.id, { faces: true, frames: gatewayActive.value ? false : true });
  } catch (err) {
    error.value = extractApiError(err, 'Failed to load stream.');
    await stream.open(props.camera.id, { faces: true });
  }
}

watch(() => props.live, (live) => {
  if (live) void loadStream();
  else destroyStream();
}, { immediate: true });

onUnmounted(destroyStream);
</script>

<template>
  <div :class="['rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] overflow-hidden', maximized ? 'fixed inset-3 z-50 flex flex-col' : '']">
    <div class="flex items-center justify-between gap-2 px-3 py-2 border-b border-[var(--border)]">
      <span class="min-w-0 truncate text-xs font-bold text-[var(--text)]">{{ camera.name }}</span>
      <span class="flex shrink-0 items-center gap-2">
        <span :class="['text-[10px] font-bold uppercase', badgeClass]">{{ badge }}</span>
        <button
          type="button"
          :aria-label="maximized ? 'Minimize camera' : 'Maximize camera'"
          class="rounded p-0.5 text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)] cursor-pointer"
          @click.stop="maximized = !maximized"
        >
          <Minimize2 v-if="maximized" class="h-3.5 w-3.5" />
          <Maximize2 v-else class="h-3.5 w-3.5" />
        </button>
      </span>
    </div>
    <div :class="['relative bg-[var(--bg)]', maximized ? 'flex-1 min-h-0' : 'aspect-video']">
      <video v-show="gatewayActive && live" ref="videoRef" autoplay muted playsinline class="h-full w-full object-cover" />
      <img v-if="showVisionFrames" :src="stream.frameSrc.value" alt="Camera feed" :class="['h-full w-full', maximized ? 'object-contain' : 'object-cover']" />
      <FaceLabelOverlay
        v-if="stream.active.value"
        :detections="stream.detections.value"
        :frame-width="stream.frameWidth.value"
        :frame-height="stream.frameHeight.value"
        :fit="gatewayActive ? 'cover' : maximized ? 'contain' : 'cover'"
        :diagnostics="diagnostics"
      />
      <div v-if="!live" class="absolute inset-0 flex items-center justify-center text-xs text-[var(--text-muted)]">Not live</div>
      <div v-else-if="!showVisionFrames && notConnected && !gatewayActive" class="absolute inset-0 flex items-center justify-center text-xs text-[var(--text-muted)]">Not connected</div>
      <p v-if="error" class="absolute bottom-2 left-2 right-2 text-xs font-semibold text-[var(--danger)]">{{ error }}</p>
      <p v-else-if="!showVisionFrames && stream.message.value" class="absolute bottom-2 left-2 right-2 text-xs text-[var(--text-muted)]">{{ stream.message.value }}</p>
    </div>
  </div>
</template>
