<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import CameraTile from '../components/cameras/CameraTile.vue';
import FaceLabelOverlay from '../components/cameras/FaceLabelOverlay.vue';
import { extractApiError, gateApi } from '../services/api';
import { useRealtime } from '../composables/useRealtime';
import { useGatesStore } from '../stores/gates';
import { useAuthStore } from '../stores/auth';
import type { CameraEventRecord, CameraRecord, FaceDetection } from '../types';
import { formatDateTime } from '../utils/datetime';

const gatesStore = useGatesStore();
const auth = useAuthStore();
const cameras = ref<CameraRecord[]>([]);
const events = ref<CameraEventRecord[]>([]);
const loading = ref(false);
const error = ref('');
const gridSize = ref(4);
const selectedIndex = ref(0);
const isMobile = ref(false);
let mobileQuery: MediaQueryList | undefined;

useRealtime({
  events: [
    { channel: 'cameras', event: '.camera.event' },
    { channel: 'cameras', event: '.camera.status_changed' },
  ],
  onPoll: () => refresh(),
});

const name = ref('');
const gateId = ref<number | null>(null);
const rtspUrl = ref('');
const streamKey = ref('');
const enabled = ref(true);
const sourceType = ref<'webcam' | 'stream'>('webcam');
const rotation = ref(0);
const mirror = ref(false);
const testBusy = ref(false);
const formOpen = ref(false);

function resetForm() {
  editingId.value = null;
  name.value = '';
  rtspUrl.value = '';
  streamKey.value = '';
  testResult.value = null;
}

function openAddForm() {
  resetForm();
  formOpen.value = true;
}

function closeForm() {
  formOpen.value = false;
  resetForm();
}
const testResult = ref<import('../types').SourceTestResult | null>(null);

async function testConnection() {
  testBusy.value = true;
  testResult.value = null;
  try {
    testResult.value = await gateApi.testCameraConnection({
      sourceType: sourceType.value,
      rtspUrl: rtspUrl.value.trim() || undefined,
      rotation: rotation.value,
      mirror: mirror.value,
    });
  } catch (err) {
    testResult.value = { ok: false, reason: extractApiError(err, 'Test connection failed.'), width: null, height: null, fps: null, previewFrame: null };
  } finally {
    testBusy.value = false;
  }
}
const lineX1 = ref('0');
const lineY1 = ref('0.5');
const lineX2 = ref('1');
const lineY2 = ref('0.5');
const editingId = ref<number | null>(null);
const busy = ref(false);
const snapshotUrls = ref<Record<number, string>>({});
const yoloEnabled = ref(false);
const recogActive = ref(false);
const identify = ref(false);
type RecogState = 'idle' | 'connecting' | 'running' | 'offline' | 'unauthorized' | 'error';
const recogState = ref<RecogState>('idle');
const recogFps = ref(0);
const recogVideoFps = ref(0);
const recogStamps: number[] = [];
const recogDiagnostics = ref(false);
const recogMessage = ref('');
const recogFrameSrc = ref('');
const recogDetections = ref<FaceDetection[]>([]);
const recogFrameWidth = ref(640);
const recogFrameHeight = ref(480);
let recogSocket: WebSocket | null = null;

function toggleRecognition() {
  if (recogActive.value) {
    stopRecognition();
    identify.value = false;
  } else {
    identify.value = true;
    void startRecognition();
  }
}

async function startRecognition() {
  if (recogActive.value) return;
  recogMessage.value = '';
  recogState.value = 'connecting';
  try {
    const cameraId = onlyCameraId.value ?? visibleCameras.value[0]?.id;
    const session = await gateApi.getRecognitionToken(cameraId);
    if (session.galleryCount === 0) {
      recogMessage.value = 'No enrolled faces yet. Faces show as Unknown.';
    }
    const diagnostics = recogDiagnostics.value && auth.user?.role === 'admin' ? '&diagnostics=1' : '';
    const ws = new WebSocket(`${session.wsUrl}${diagnostics}&token=${encodeURIComponent(session.token)}`);
    recogSocket = ws;
    recogActive.value = true;
    ws.onopen = () => {
      recogState.value = 'running';
    };
    ws.onclose = (event) => {
      if (recogSocket !== ws) return;
      recogActive.value = false;
      recogSocket = null;
      recogState.value = event.code === 4401 ? 'unauthorized' : 'offline';
    };
    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(String(event.data)) as {
          type?: string; message?: string; frame?: string | null;
          width?: number; height?: number; detections?: FaceDetection[]; cameraOpen?: boolean;
        };
        if (msg.type === 'frame') {
          const now = performance.now();
          recogStamps.push(now);
          while (recogStamps.length && recogStamps[0] < now - 2000) recogStamps.shift();
          recogVideoFps.value = Math.round(recogStamps.length / 2);
          if (msg.frame) recogFrameSrc.value = `data:image/jpeg;base64,${msg.frame}`;
          if (msg.width && msg.height) {
            recogFrameWidth.value = msg.width;
            recogFrameHeight.value = msg.height;
          }
          recogDetections.value = msg.detections ?? [];
          if (typeof (msg as { fps?: number }).fps === 'number') recogFps.value = (msg as { fps?: number }).fps ?? 0;
          if (msg.cameraOpen) {
            recogMessage.value = '';
            recogState.value = 'running';
          } else {
            recogState.value = 'offline';
          }
        } else if (msg.message) {
          recogMessage.value = msg.message;
          recogState.value = 'offline';
        }
      } catch {
        // Ignore malformed frames; the stream keeps running.
      }
    };
    ws.onerror = () => {
      recogMessage.value = 'Recognition service offline. Start the OpenCV vision service (gate-vision) and retry.';
    };
    ws.onclose = () => {
      recogActive.value = false;
      recogSocket = null;
    };
  } catch (err) {
    recogMessage.value = extractApiError(err, 'Could not start recognition session.');
  }
}

function stopRecognition() {
  const socket = recogSocket;
  recogSocket = null;
  socket?.close();
  recogActive.value = false;
  recogState.value = 'idle';
  recogFps.value = 0;
  recogFrameSrc.value = '';
  recogDetections.value = [];
}

const onlyCameraId = ref<number | null>(null);

const visibleCameras = computed(() =>
  onlyCameraId.value !== null
    ? cameras.value.filter((camera) => camera.id === onlyCameraId.value)
    : cameras.value.slice(0, gridSize.value),
);
const gridClass = computed(() => {
  if (gridSize.value === 1) return 'grid-cols-1';
  if (gridSize.value === 9) return 'grid-cols-2 lg:grid-cols-3';
  return 'grid-cols-1 sm:grid-cols-2';
});

function isLive(index: number): boolean {
  return !isMobile.value || index === selectedIndex.value;
}

async function refresh() {
  loading.value = true;
  error.value = '';
  try {
    cameras.value = await gateApi.getCameras();
    events.value = await gateApi.getCameraEvents();
  } catch (err) {
    error.value = extractApiError(err, 'Failed to load cameras.');
  } finally {
    loading.value = false;
  }
}

async function loadSnapshot(event: CameraEventRecord) {
  if (snapshotUrls.value[event.id]) return;
  try {
    const blob = await gateApi.getCameraSnapshot(event.id);
    snapshotUrls.value[event.id] = URL.createObjectURL(blob);
  } catch (err) {
    error.value = extractApiError(err, 'Failed to load snapshot.');
  }
}

function startEdit(camera: CameraRecord) {
  formOpen.value = true;
  editingId.value = camera.id;
  name.value = camera.name;
  gateId.value = camera.gateId;
  rtspUrl.value = '';
  streamKey.value = camera.gatewayStreamKey;
  enabled.value = camera.enabled;
  sourceType.value = camera.sourceType ?? 'webcam';
  rotation.value = camera.rotation ?? 0;
  mirror.value = camera.mirror ?? false;
  testResult.value = null;
  if (camera.lineConfig) {
    lineX1.value = String(camera.lineConfig.x1);
    lineY1.value = String(camera.lineConfig.y1);
    lineX2.value = String(camera.lineConfig.x2);
    lineY2.value = String(camera.lineConfig.y2);
  }
}

async function submit() {
  busy.value = true;
  error.value = '';
  const payload = {
    name: name.value.trim(),
    gateId: gateId.value,
    sourceType: sourceType.value,
    rtspUrl: rtspUrl.value.trim(),
    rotation: rotation.value,
    mirror: mirror.value,
    gatewayStreamKey: streamKey.value.trim(),
    enabled: enabled.value,
    lineConfig: {
      x1: Number(lineX1.value), y1: Number(lineY1.value),
      x2: Number(lineX2.value), y2: Number(lineY2.value),
    },
  };
  try {
    if (editingId.value) await gateApi.updateCamera(editingId.value, payload);
    else await gateApi.createCamera(payload);
    closeForm();
    await refresh();
  } catch (err) {
    error.value = extractApiError(err, 'Failed to save camera.');
  } finally {
    busy.value = false;
  }
}

async function removeCamera(id: number) {
  error.value = '';
  try {
    await gateApi.deleteCamera(id);
    await refresh();
  } catch (err) {
    error.value = extractApiError(err, 'Failed to delete camera.');
  }
}

onMounted(async () => {
  mobileQuery = window.matchMedia('(max-width: 767px)');
  isMobile.value = mobileQuery.matches;
  mobileQuery.addEventListener('change', (e) => { isMobile.value = e.matches; });
  await gatesStore.refresh();
  await refresh();
  try {
    yoloEnabled.value = (await gateApi.getCamerasFeatures()).yoloEnabled;
  } catch {
    yoloEnabled.value = false;
  }
});

onMounted(() => {
  window.addEventListener('pagehide', stopRecognition);
});

onUnmounted(() => {
  window.removeEventListener('pagehide', stopRecognition);
  mobileQuery?.removeEventListener('change', () => undefined);
  stopRecognition();
});
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h1 class="text-lg font-semibold tracking-wide text-[var(--text)]">Cameras</h1>
      <div class="flex gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-1">
        <button
          v-for="n in [1, 4, 9]"
          :key="n"
          type="button"
          :class="['rounded-md px-3 py-1 text-xs font-bold cursor-pointer', gridSize === n ? 'bg-[var(--brand-500)] text-[var(--on-brand)]' : 'text-[var(--text-muted)]']"
          @click="gridSize = n; selectedIndex = 0"
        >
          {{ n }}
        </button>
      </div>
    </div>

    <div v-if="cameras.length > 1" class="flex flex-wrap gap-1 border-b border-[var(--border)] pb-1">
      <button
        type="button"
        :class="['rounded-md px-3 py-1 text-xs font-bold cursor-pointer', onlyCameraId === null ? 'bg-[var(--brand-500)] text-[var(--on-brand)]' : 'text-[var(--text-muted)] hover:text-[var(--text)]']"
        @click="onlyCameraId = null"
      >
        All
      </button>
      <button
        v-for="camera in cameras"
        :key="camera.id"
        type="button"
        :class="['rounded-md px-3 py-1 text-xs font-bold cursor-pointer', onlyCameraId === camera.id ? 'bg-[var(--brand-500)] text-[var(--on-brand)]' : 'text-[var(--text-muted)] hover:text-[var(--text)]']"
        @click="onlyCameraId = camera.id"
      >
        {{ camera.name }}
      </button>
    </div>

    <p v-if="loading && !cameras.length" class="text-sm text-[var(--text-muted)]">Loading…</p>
    <p v-else-if="error" class="text-sm font-semibold text-[var(--danger)]">{{ error }}</p>
    <p v-else-if="!cameras.length" class="text-sm text-[var(--text-muted)]">No cameras configured.</p>

    <div v-else :class="['grid gap-4', gridClass]">
      <div v-for="(camera, i) in visibleCameras" :key="camera.id" class="space-y-2">
        <CameraTile :camera="camera" :live="isLive(i)" :identify="identify" @click="selectedIndex = i" />
        <div class="flex gap-2">
          <button type="button" class="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-xs font-semibold cursor-pointer" @click="startEdit(camera)">Edit</button>
          <button type="button" class="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-xs font-semibold text-[var(--danger)] cursor-pointer" @click="removeCamera(camera.id)">Delete</button>
        </div>
      </div>
    </div>
    <p v-if="isMobile && cameras.length" class="text-xs text-[var(--text-muted)]">Mobile: tap a tile to view it live (one stream at a time).</p>

    <section class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <h2 class="text-sm font-bold text-[var(--brand-300)]">Face Recognition <span class="font-normal text-[var(--text-muted)]">(never opens a gate)</span></h2>
        <div class="flex items-center gap-2">
          <span v-if="recogState !== 'idle'" class="rounded-full border border-[var(--border)] px-2 py-0.5 text-[10px] font-bold uppercase" :class="recogState === 'running' ? 'text-[var(--success)]' : recogState === 'connecting' ? 'text-[var(--warning)]' : 'text-[var(--danger)]'">
            {{ recogState === 'running' ? `Running · ${recogVideoFps} fps · faces ${recogFps}/s` : recogState === 'connecting' ? 'Connecting' : recogState === 'offline' ? 'Camera offline' : recogState === 'unauthorized' ? 'Unauthorized' : 'Error' }}
          </span>
          <label v-if="auth.user?.role === 'admin'" class="flex items-center gap-1 text-[10px] text-[var(--text-muted)] cursor-pointer">
            <input v-model="recogDiagnostics" type="checkbox" class="accent-[var(--brand-500)]" />
            Diagnostics
          </label>
          <button
            type="button"
            class="rounded-lg bg-[var(--brand-500)] px-4 py-2 text-xs font-bold uppercase text-[var(--on-brand)] cursor-pointer disabled:opacity-50"
            :disabled="recogState === 'connecting'"
            @click="toggleRecognition"
          >
            {{ recogActive ? 'Stop recognition' : 'Start recognition' }}
          </button>
        </div>
      </div>
      <p class="text-xs text-[var(--text-muted)]">Recognition is on. Names are visible only to users with identity permission; everyone else sees boxes and states.</p>
      <p v-if="recogMessage" class="text-xs font-semibold text-[var(--warning)]">{{ recogMessage }}</p>
      <div v-if="recogActive || recogFrameSrc" class="relative aspect-video overflow-hidden rounded-[var(--radius-input)] bg-[var(--bg)]">
        <img v-if="recogFrameSrc" :src="recogFrameSrc" alt="Recognition feed" class="h-full w-full object-contain" />
        <FaceLabelOverlay :detections="recogDetections" :frame-width="recogFrameWidth" :frame-height="recogFrameHeight" fit="contain" :diagnostics="recogDiagnostics" />
      </div>
      <p v-else class="text-xs text-[var(--text-muted)]">No recognition session. Faces are only labelled after verification; unrecognized faces show “Unknown”.</p>
    </section>

    <div v-if="!formOpen">
      <button type="button" class="rounded-lg bg-[var(--brand-500)] px-4 py-2 text-xs font-bold uppercase text-[var(--on-brand)] cursor-pointer" @click="openAddForm">
        Add Camera
      </button>
    </div>

    <form v-if="formOpen" class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3 max-w-xl" @submit.prevent="submit">
      <h2 class="text-sm font-bold text-[var(--brand-300)]">{{ editingId ? 'Edit Camera' : 'Add Camera' }}</h2>
      <input v-model="name" placeholder="Name" required class="w-full rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)] focus:border-[var(--brand-500)]" />
      <select v-model.number="gateId" class="w-full rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)] focus:border-[var(--brand-500)]">
        <option :value="null">No gate</option>
        <option v-for="g in gatesStore.gates" :key="g.id" :value="g.id">{{ g.name }}</option>
      </select>
      <div class="grid grid-cols-2 gap-2">
        <select v-model="sourceType" class="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)] focus:border-[var(--brand-500)]">
          <option value="webcam">Laptop webcam</option>
          <option value="stream">Stream URL (IP camera or phone)</option>
        </select>
        <select v-model.number="rotation" class="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)] focus:border-[var(--brand-500)]">
          <option :value="0">Rotation 0°</option>
          <option :value="90">Rotation 90°</option>
          <option :value="180">Rotation 180°</option>
          <option :value="270">Rotation 270°</option>
        </select>
      </div>
      <input v-if="sourceType === 'stream'" v-model="rtspUrl" type="password" :placeholder="editingId ? 'Stream URL (leave blank to keep)' : 'Stream URL (rtsp:// or http:// private LAN)'" autocomplete="off" class="w-full rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm font-mono-tabular text-[var(--text)] focus:border-[var(--brand-500)]" />
      <label class="flex items-center gap-2 text-xs text-[var(--text)] cursor-pointer">
        <input v-model="mirror" type="checkbox" class="accent-[var(--brand-500)]" /> Mirror frame
      </label>
      <div class="space-y-2">
        <button type="button" :disabled="testBusy" class="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-50" @click="testConnection">
          {{ testBusy ? 'Testing…' : 'Test connection' }}
        </button>
        <div v-if="testResult" class="space-y-2">
          <p :class="['text-xs font-semibold', testResult.ok ? 'text-[var(--success)]' : 'text-[var(--danger)]']">
            {{ testResult.ok ? `Connected: ${testResult.width}×${testResult.height} @ ${testResult.fps ?? '?'} fps` : `Failed: ${testResult.reason}` }}
          </p>
          <img v-if="testResult.previewFrame" :src="`data:image/jpeg;base64,${testResult.previewFrame}`" alt="Test preview" class="w-full rounded-[var(--radius-input)] border border-[var(--border)]" />
          <p v-if="testResult.previewFrame" class="text-[11px] text-[var(--text-muted)]">Test frame (still image)</p>
        </div>
      </div>
      <input v-model="streamKey" placeholder="Gateway stream key" required class="w-full rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm font-mono-tabular text-[var(--text)] focus:border-[var(--brand-500)]" />
      <div v-if="yoloEnabled" class="grid grid-cols-4 gap-2">
        <input v-model="lineX1" placeholder="Line X1" type="number" step="0.01" min="0" max="1" class="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)] focus:border-[var(--brand-500)]" />
        <input v-model="lineY1" placeholder="Line Y1" type="number" step="0.01" min="0" max="1" class="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)] focus:border-[var(--brand-500)]" />
        <input v-model="lineX2" placeholder="Line X2" type="number" step="0.01" min="0" max="1" class="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)] focus:border-[var(--brand-500)]" />
        <input v-model="lineY2" placeholder="Line Y2" type="number" step="0.01" min="0" max="1" class="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)] focus:border-[var(--brand-500)]" />
      </div>
      <label class="flex items-center gap-2 text-xs text-[var(--text)] cursor-pointer">
        <input v-model="enabled" type="checkbox" class="accent-[var(--brand-500)]" /> Enabled
      </label>
      <div class="flex gap-2">
        <button type="submit" :disabled="busy" class="rounded-lg bg-[var(--brand-500)] px-4 py-2 text-xs font-bold uppercase text-[var(--on-brand)] cursor-pointer disabled:opacity-50">
          {{ editingId ? 'Save Camera' : 'Add Camera' }}
        </button>
        <button type="button" :disabled="busy" class="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-xs font-semibold cursor-pointer" @click="closeForm">
          Cancel
        </button>
      </div>
    </form>

    <section v-if="yoloEnabled" class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5 space-y-2">
      <h2 class="text-sm font-bold text-[var(--text)]">Event Timeline</h2>
      <p v-if="!events.length" class="text-xs text-[var(--text-muted)]">No camera events.</p>
      <div v-for="event in events" :key="event.id" class="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-xs">
        <span class="font-mono-tabular">{{ formatDateTime(event.eventAt) }} · {{ event.cameraName }} · track {{ event.trackId }} · {{ event.direction }}</span>
        <button v-if="event.hasSnapshot && !snapshotUrls[event.id]" type="button" class="font-bold text-[var(--brand-300)] cursor-pointer" @click="loadSnapshot(event)">View snapshot</button>
        <img v-else-if="snapshotUrls[event.id]" :src="snapshotUrls[event.id]" alt="Camera snapshot" class="w-full rounded-[var(--radius-input)] border border-[var(--border)]" />
      </div>
    </section>
  </div>
</template>
