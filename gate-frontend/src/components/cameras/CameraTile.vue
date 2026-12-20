<script setup lang="ts">
import Hls from 'hls.js';
import { computed, onUnmounted, ref, watch } from 'vue';
import { useSourceStream } from '../../composables/useSourceStream';
import { extractApiError, gateApi } from '../../services/api';
import type { CameraRecord } from '../../types';

const props = defineProps<{ camera: CameraRecord; live: boolean }>();

const videoRef = ref<HTMLVideoElement | null>(null);
const error = ref('');
const notConnected = ref(false);
const gatewayActive = ref(false);
let hls: Hls | null = null;

const stream = useSourceStream();
const visionActive = computed(() => !gatewayActive.value && Boolean(stream.frameSrc.value));
const badge = computed(() => {
  if (visionActive.value) return 'LIVE';
  if (props.camera.status === 'online') return 'ONLINE';
  return props.camera.status.toUpperCase();
});
const badgeClass = computed(() =>
  visionActive.value || props.camera.status === 'online'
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
      // No camera gateway configured: fall back to gate-vision frames.
      await stream.open(props.camera.id);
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
  } catch (err) {
    error.value = extractApiError(err, 'Failed to load stream.');
    await stream.open(props.camera.id);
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
      <span :class="['text-[10px] font-bold uppercase', badgeClass]">{{ badge }}</span>
    </div>
    <div class="relative bg-[var(--bg)] aspect-video">
      <video v-show="gatewayActive && live" ref="videoRef" autoplay muted playsinline class="h-full w-full object-cover" />
      <img v-if="visionActive" :src="stream.frameSrc.value" alt="Camera feed" class="h-full w-full object-cover" />
      <div v-if="!live" class="absolute inset-0 flex items-center justify-center text-xs text-[var(--text-muted)]">Not live</div>
      <div v-else-if="!visionActive && notConnected && !gatewayActive" class="absolute inset-0 flex items-center justify-center text-xs text-[var(--text-muted)]">Not connected</div>
      <p v-if="error" class="absolute bottom-2 left-2 right-2 text-xs font-semibold text-[var(--danger)]">{{ error }}</p>
      <p v-else-if="!visionActive && stream.message.value" class="absolute bottom-2 left-2 right-2 text-xs text-[var(--text-muted)]">{{ stream.message.value }}</p>
    </div>
  </div>
</template>
