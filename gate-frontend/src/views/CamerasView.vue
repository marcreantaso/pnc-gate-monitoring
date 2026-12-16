<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import CameraTile from '../components/cameras/CameraTile.vue';
import { extractApiError, gateApi } from '../services/api';
import { subscribeCameraEvents } from '../services/realtime';
import { useGatesStore } from '../stores/gates';
import type { CameraEventRecord, CameraRecord } from '../types';
import { formatDateTime } from '../utils/datetime';

const gatesStore = useGatesStore();
const cameras = ref<CameraRecord[]>([]);
const events = ref<CameraEventRecord[]>([]);
const loading = ref(false);
const error = ref('');
const gridSize = ref(4);
const selectedIndex = ref(0);
const isMobile = ref(false);
let mobileQuery: MediaQueryList | undefined;
let pollTimer: number | undefined;

const name = ref('');
const gateId = ref<number | null>(null);
const rtspUrl = ref('');
const streamKey = ref('');
const enabled = ref(true);
const lineX1 = ref('0');
const lineY1 = ref('0.5');
const lineX2 = ref('1');
const lineY2 = ref('0.5');
const editingId = ref<number | null>(null);
const busy = ref(false);
const snapshotUrls = ref<Record<number, string>>({});

const visibleCameras = computed(() => cameras.value.slice(0, gridSize.value));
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
  editingId.value = camera.id;
  name.value = camera.name;
  gateId.value = camera.gateId;
  rtspUrl.value = '';
  streamKey.value = camera.gatewayStreamKey;
  enabled.value = camera.enabled;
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
    rtspUrl: rtspUrl.value.trim(),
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
    editingId.value = null;
    name.value = '';
    rtspUrl.value = '';
    streamKey.value = '';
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
  subscribeCameraEvents(() => void refresh());
  pollTimer = window.setInterval(() => void refresh(), 15000);
});

onUnmounted(() => {
  if (pollTimer !== undefined) window.clearInterval(pollTimer);
  mobileQuery?.removeEventListener('change', () => undefined);
});
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h1 class="text-lg font-extrabold tracking-tight text-[var(--text)]">Cameras</h1>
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

    <p v-if="loading" class="text-sm text-[var(--text-muted)]">Loading…</p>
    <p v-else-if="error" class="text-sm font-semibold text-[var(--danger)]">{{ error }}</p>
    <p v-else-if="!cameras.length" class="text-sm text-[var(--text-muted)]">No cameras configured.</p>

    <div v-else :class="['grid gap-4', gridClass]">
      <div v-for="(camera, i) in visibleCameras" :key="camera.id" class="space-y-2">
        <CameraTile :camera="camera" :live="isLive(i)" @click="selectedIndex = i" />
        <div class="flex gap-2">
          <button type="button" class="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-xs font-semibold cursor-pointer" @click="startEdit(camera)">Edit</button>
          <button type="button" class="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-xs font-semibold text-[var(--danger)] cursor-pointer" @click="removeCamera(camera.id)">Delete</button>
        </div>
      </div>
    </div>
    <p v-if="isMobile && cameras.length" class="text-xs text-[var(--text-muted)]">Mobile: tap a tile to view it live (one stream at a time).</p>

    <form class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3 max-w-xl" @submit.prevent="submit">
      <h2 class="text-sm font-bold text-[var(--brand-300)]">{{ editingId ? 'Edit Camera' : 'Add Camera' }}</h2>
      <input v-model="name" placeholder="Name" required class="w-full rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)] focus:border-[var(--brand-500)]" />
      <select v-model.number="gateId" class="w-full rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)] focus:border-[var(--brand-500)]">
        <option :value="null">No gate</option>
        <option v-for="g in gatesStore.gates" :key="g.id" :value="g.id">{{ g.name }}</option>
      </select>
      <input v-model="rtspUrl" type="password" :placeholder="editingId ? 'RTSP URL (leave blank to keep)' : 'RTSP URL'" autocomplete="off" class="w-full rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm font-mono-tabular text-[var(--text)] focus:border-[var(--brand-500)]" />
      <input v-model="streamKey" placeholder="Gateway stream key" required class="w-full rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm font-mono-tabular text-[var(--text)] focus:border-[var(--brand-500)]" />
      <div class="grid grid-cols-4 gap-2">
        <input v-model="lineX1" placeholder="Line X1" type="number" step="0.01" min="0" max="1" class="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)] focus:border-[var(--brand-500)]" />
        <input v-model="lineY1" placeholder="Line Y1" type="number" step="0.01" min="0" max="1" class="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)] focus:border-[var(--brand-500)]" />
        <input v-model="lineX2" placeholder="Line X2" type="number" step="0.01" min="0" max="1" class="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)] focus:border-[var(--brand-500)]" />
        <input v-model="lineY2" placeholder="Line Y2" type="number" step="0.01" min="0" max="1" class="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)] focus:border-[var(--brand-500)]" />
      </div>
      <label class="flex items-center gap-2 text-xs text-[var(--text)] cursor-pointer">
        <input v-model="enabled" type="checkbox" class="accent-[var(--brand-500)]" /> Enabled
      </label>
      <button type="submit" :disabled="busy" class="rounded-lg bg-[var(--brand-500)] px-4 py-2 text-xs font-bold uppercase text-[var(--on-brand)] cursor-pointer disabled:opacity-50">
        {{ editingId ? 'Save Camera' : 'Add Camera' }}
      </button>
    </form>

    <section class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5 space-y-2">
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
