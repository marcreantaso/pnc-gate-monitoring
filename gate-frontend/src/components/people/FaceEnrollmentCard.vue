<script setup lang="ts">
import { Camera, Eye, EyeOff, Power, RefreshCw, Settings, Trash2 } from 'lucide-vue-next';
import { computed, onUnmounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import FaceLabelOverlay from '../cameras/FaceLabelOverlay.vue';
import FaceProfileActions from './FaceProfileActions.vue';
import { useDeviceCamera, type PoseTarget } from '../../composables/useDeviceCamera';
import { useEnrollmentStream } from '../../composables/useEnrollmentStream';
import { useEnrollmentStore } from '../../stores/enrollment';
import type { PersonRecord } from '../../types';

const props = defineProps<{ person: PersonRecord }>();
const emit = defineEmits<{ enrolled: [] }>();

const enrollment = useEnrollmentStore();
const router = useRouter();
const {
  cameras, sourceId, streaming, streamError, frameSrc, detections, frameWidth, frameHeight,
  streamFps, bestDetection, checks, faceReady, loadCameras, startStream, stopStream,
} = useEnrollmentStream();

const videoRef = ref<HTMLVideoElement | null>(null);
const poses = ref<string[]>([]);
const capturedYaws = ref<number[]>([]);

// Pose 2 accepts either side; pose 3 must be the opposite side of pose 2,
// so the saved samples can never be two views of the same side.
const poseTarget = computed<PoseTarget>(() => {
  if (poses.value.length === 0) return { kind: 'front' };
  if (poses.value.length === 1) return { kind: 'turn', sign: 0, label: 'left' };
  const firstSide = (capturedYaws.value[0] ?? 0) >= 0 ? 1 : -1;
  return { kind: 'turn', sign: firstSide === 1 ? -1 : 1, label: 'right' };
});

const {
  supported: deviceCameraSupported, permission: devicePermission, facingMode: deviceFacingMode,
  mirror: deviceMirror, detection: deviceDetection, error: deviceError, fps: deviceFps, poseYaw: deviceYaw,
  frameWidth: deviceWidth, frameHeight: deviceHeight,
  checks: deviceChecks, faceReady: deviceFaceReady, cameraActive: deviceActive,
  enable: enableDeviceCamera, flip: flipDeviceCamera, stop: stopDeviceCamera, capture: captureDeviceFrame,
} = useDeviceCamera(videoRef, poseTarget);

// Phones/tablets default to their own camera; desktop keeps the service stream.
const isCoarsePointer = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;
if (isCoarsePointer) sourceId.value = 'device';

const isDeviceSource = computed(() => sourceId.value === 'device');
const cameraRunning = computed(() => (isDeviceSource.value ? deviceActive.value : streaming.value));
const displayDetections = computed(() => (isDeviceSource.value ? (deviceDetection.value ? [deviceDetection.value] : []) : detections.value));
const displayWidth = computed(() => (isDeviceSource.value ? deviceWidth.value || 640 : frameWidth.value));
const displayHeight = computed(() => (isDeviceSource.value ? deviceHeight.value || 480 : frameHeight.value));
const displayFps = computed(() => (isDeviceSource.value ? deviceFps.value : streamFps.value));
const displayChecks = computed(() => (isDeviceSource.value ? deviceChecks.value : checks.value));
const checklistOpen = ref(false);
const passedChecks = computed(() => displayChecks.value.filter((c) => c.ok === true).length);
const secureUrlHint = computed(() =>
  typeof window === 'undefined' ? '' : window.location.protocol === 'https:' ? window.location.href : `https://${window.location.hostname}:5173`,
);

const consentChecked = ref(Boolean(props.person.faceProfile.consentedAt));
const note = ref('');

const captureReady = computed(() => consentChecked.value && (isDeviceSource.value ? deviceFaceReady.value : faceReady.value));

watch(
  () => props.person.id,
  () => {
    poses.value = [];
    capturedYaws.value = [];
    note.value = '';
    consentChecked.value = Boolean(props.person.faceProfile.consentedAt);
  },
);

const poseLabels = ['Front', 'Left', 'Right'];
const progress = computed(() => Math.round((poses.value.length / 3) * 100));
const poseInstructions = ['Look straight at the camera', 'Turn your head to the LEFT', 'Turn your head to the RIGHT'];
const poseInstruction = computed(() =>
  poses.value.length >= 3 ? 'All 3 poses captured' : `Pose ${poses.value.length + 1} of 3 - ${poseInstructions[poses.value.length]}`,
);

function clearPoses() {
  poses.value = [];
  capturedYaws.value = [];
  note.value = '';
}

// Full-screen scanner for the phone camera. The capture block stays mounted
// and only changes layout, so the camera stream and poses survive toggling.
const cameraExpanded = ref(false);
const menuVisible = ref(true);
const modalTitle = computed(() => `Face Enrollment - ${props.person.fullName}`);

function onCameraKey(event: KeyboardEvent) {
  if (event.key === 'Escape') closeCamera();
}

function openCamera() {
  if (cameraExpanded.value) return;
  cameraExpanded.value = true;
  document.body.style.overflow = 'hidden';
  window.addEventListener('keydown', onCameraKey);
}

function closeCamera() {
  if (!cameraExpanded.value) return;
  cameraExpanded.value = false;
  document.body.style.overflow = '';
  window.removeEventListener('keydown', onCameraKey);
  stopDeviceCamera();
  stopStream();
}

onUnmounted(() => {
  document.body.style.overflow = '';
  window.removeEventListener('keydown', onCameraKey);
});

function changeSource(event: Event) {
  const value = (event.target as HTMLSelectElement).value;
  stopStream();
  stopDeviceCamera();
  sourceId.value = value;
}

async function toggleCamera() {
  if (isDeviceSource.value && isCoarsePointer) {
    if (cameraExpanded.value && deviceActive.value) {
      closeCamera();
    } else {
      openCamera();
      await enableDeviceCamera();
    }
    return;
  }
  if (isDeviceSource.value) {
    if (deviceActive.value) {
      stopDeviceCamera();
    } else {
      await enableDeviceCamera();
    }
    return;
  }
  if (streaming.value) {
    stopStream();
  } else {
    await startStream();
  }
}

async function capture() {
  if (!captureReady.value) return;
  let blob: Blob | null = null;
  let preview = '';
  if (isDeviceSource.value) {
    const shot = await captureDeviceFrame();
    if (!shot) return;
    blob = shot.blob;
    preview = shot.preview;
  } else {
    if (!frameSrc.value) return;
    blob = await (await fetch(frameSrc.value)).blob();
    preview = frameSrc.value;
  }
  const pose = isDeviceSource.value ? (poses.value.length === 0 ? 'front' : poses.value.length === 1 ? 'left' : 'right') : 'front';
  await enrollment.enrollFace(props.person.id, true, blob, pose);
  if (enrollment.error) {
    note.value = enrollment.error;
    return;
  }
  if (isDeviceSource.value) capturedYaws.value.push(deviceYaw.value ?? 0);
  if (poses.value.length < 3) poses.value.push(preview);
  note.value = `Saved sample #${props.person.faceProfile.samplesCount}`;
  emit('enrolled');
}

function retake() {
  poses.value.pop();
  capturedYaws.value.pop();
  note.value = '';
}

function complete() {
  note.value = 'Enrollment complete';
  void closeCamera();
}

void loadCameras();
</script>

<template>
  <section class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
    <div class="min-w-0">
      <h2 class="text-sm font-semibold tracking-wide text-[var(--text)]">FACE RECOGNITION ENROLLMENT</h2>
      <p class="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
        <span class="h-1.5 w-1.5 rounded-full bg-[var(--brand-500)]" /> Live Biometric Enrollment Feed
      </p>
    </div>

    <div :class="cameraExpanded ? 'fixed inset-0 z-50 flex flex-col bg-black' : ''" @click.self="closeCamera">
      <div
        :class="cameraExpanded ? 'flex min-h-0 flex-1 flex-col' : ''"
        :role="cameraExpanded ? 'dialog' : null"
        :aria-modal="cameraExpanded ? 'true' : null"
        :aria-label="cameraExpanded ? modalTitle : null"
      >
        <div v-if="cameraExpanded" class="flex shrink-0 items-center justify-between gap-2 px-4 py-2 text-white">
          <h2 class="truncate text-sm font-bold">{{ modalTitle }}</h2>
          <div class="flex shrink-0 items-center gap-1">
            <button
              type="button"
              :aria-label="menuVisible ? 'Hide menu' : 'Show menu'"
              :aria-pressed="menuVisible"
              class="rounded-full p-2 hover:bg-white/10 cursor-pointer"
              @click="menuVisible = !menuVisible"
            >
              <EyeOff v-if="menuVisible" class="h-5 w-5" />
              <Eye v-else class="h-5 w-5" />
            </button>
            <button type="button" aria-label="Close camera" class="rounded-full p-2 text-xl leading-none hover:bg-white/10 cursor-pointer" @click="closeCamera">
              ×
            </button>
          </div>
        </div>

        <div :class="cameraExpanded ? 'flex min-h-0 flex-1 flex-col' : 'grid grid-cols-1 items-start gap-4 xl:grid-cols-2'">
          <div :class="cameraExpanded ? 'relative min-h-0 flex-1' : 'min-w-0 space-y-2'">
            <div
              class="relative overflow-hidden bg-[var(--bg)]"
              :class="cameraExpanded ? 'h-full w-full' : 'aspect-video max-h-[280px] min-h-[180px] rounded-[var(--radius-input)] border border-[var(--border)]'"
            >
              <video v-if="isDeviceSource" ref="videoRef" autoplay muted playsinline class="h-full w-full object-cover" :class="deviceMirror && deviceActive ? 'scale-x-[-1]' : ''" />
              <img v-else-if="frameSrc" :src="frameSrc" alt="Camera feed" class="h-full w-full object-cover" />
              <FaceLabelOverlay :detections="displayDetections" :frame-width="displayWidth" :frame-height="displayHeight" :mirror="isDeviceSource && deviceMirror" />
              <div v-if="cameraExpanded" class="scanner-vignette pointer-events-none absolute inset-0" />
              <div class="pointer-events-none absolute inset-0 flex items-center justify-center" :class="cameraExpanded ? 'px-10 py-14' : ''">
                <div
                  :class="
                    cameraExpanded
                      ? 'h-full max-h-[420px] w-full max-w-[280px] rounded-[50%] border-2 border-[var(--brand-500)]/80'
                      : 'h-[72%] w-[52%] rounded-[50%] border-2 border-[var(--brand-500)]/70'
                  "
                />
              </div>
              <div v-if="cameraExpanded" class="scan-line pointer-events-none absolute left-1/2 h-px w-[56%] max-w-[240px] -translate-x-1/2 bg-[var(--brand-500)]/70" />
              <div v-if="!cameraExpanded" class="pointer-events-none absolute inset-3">
                <span class="absolute left-0 top-0 h-5 w-5 border-l-2 border-t-2 border-[var(--brand-300)]" />
                <span class="absolute right-0 top-0 h-5 w-5 border-r-2 border-t-2 border-[var(--brand-300)]" />
                <span class="absolute bottom-0 left-0 h-5 w-5 border-b-2 border-l-2 border-[var(--brand-300)]" />
                <span class="absolute bottom-0 right-0 h-5 w-5 border-b-2 border-r-2 border-[var(--brand-300)]" />
              </div>
              <p v-if="cameraExpanded" class="absolute left-1/2 top-3 max-w-[90%] -translate-x-1/2 truncate rounded-full bg-black/60 px-3 py-1 text-[11px] font-semibold text-white">
                {{ deviceDetection?.quality?.ok ? 'Ready - hold still' : deviceDetection?.quality?.reason || (deviceActive ? 'Position your face in the oval' : 'Enable the camera') }}
              </p>
              <p v-else class="absolute left-1/2 top-2 -translate-x-1/2 rounded-full bg-black/60 px-3 py-1 text-[10px] font-semibold text-white">
                Center your face inside the oval
              </p>
              <p v-if="!cameraExpanded" class="absolute inset-x-0 bottom-0 bg-black/60 py-1 text-center font-mono-tabular text-[10px] text-white">
                {{ displayHeight }}p • {{ displayFps }} FPS • Camera {{ cameraRunning ? 'Live' : 'Off' }}
              </p>
              <div
                v-if="isDeviceSource ? !deviceActive : !frameSrc"
                class="absolute inset-0 flex items-center justify-center text-xs"
                :class="cameraExpanded ? 'text-white/70' : 'text-[var(--text-muted)]'"
              >
                {{ isDeviceSource ? 'No camera preview. Enable the camera.' : 'No stream. Start the camera.' }}
              </div>
            </div>

            <div v-if="!cameraExpanded && poses.length" class="grid grid-cols-3 gap-2">
              <div v-for="(label, i) in poseLabels" :key="label" class="relative overflow-hidden rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)]">
                <img v-if="poses[i]" :src="poses[i]" :alt="`${label} pose`" class="h-14 w-full object-cover" />
                <div v-else class="flex h-14 items-center justify-center text-[10px] text-[var(--text-muted)]">No photo</div>
                <span class="absolute bottom-0 inset-x-0 bg-black/60 py-0.5 text-center text-[9px] font-semibold text-white">{{ label }}</span>
                <span v-if="poses[i]" class="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-[var(--brand-500)] text-[9px] font-bold text-[var(--on-brand)]">✓</span>
              </div>
            </div>
          </div>

          <div :class="cameraExpanded ? 'shrink-0 border-t border-[var(--border)] bg-[var(--surface)] px-4 pb-4 pt-3' : 'min-w-0 space-y-3'">
            <div class="flex gap-1.5" :class="cameraExpanded ? 'items-center justify-center gap-5' : ''">
              <button
                type="button"
                v-show="!cameraExpanded || menuVisible"
                :aria-label="cameraExpanded ? (cameraRunning ? 'Stop camera' : 'Enable camera') : null"
                :class="
                  cameraExpanded
                    ? 'flex h-12 w-12 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] cursor-pointer'
                    : 'flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[var(--brand-500)] px-3 py-2 text-xs font-bold text-[var(--on-brand)] cursor-pointer'
                "
                @click="toggleCamera"
              >
                <Power v-if="cameraExpanded" class="h-5 w-5" />
                <template v-else><Camera class="h-4 w-4" /> {{ cameraRunning ? 'Stop Camera' : isDeviceSource ? 'Enable Camera' : 'Start Camera' }}</template>
              </button>
              <button
                v-if="isDeviceSource && deviceActive"
                v-show="!cameraExpanded || menuVisible"
                type="button"
                aria-label="Switch front/back camera"
                :class="
                  cameraExpanded
                    ? 'flex h-12 w-12 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] cursor-pointer'
                    : 'rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 text-[10px] font-bold text-[var(--text)] cursor-pointer'
                "
                @click="flipDeviceCamera"
              >
                <RefreshCw v-if="cameraExpanded" class="h-5 w-5" />
                <template v-else>Flip</template>
              </button>
              <button
                type="button"
                aria-label="Capture snapshot"
                :disabled="!captureReady"
                :class="
                  cameraExpanded
                    ? 'flex h-16 w-16 items-center justify-center rounded-full bg-[var(--brand-500)] text-[var(--on-brand)] disabled:opacity-40 cursor-pointer'
                    : 'rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 text-[var(--text)] disabled:opacity-40 cursor-pointer'
                "
                @click="capture"
              >
                <Camera :class="cameraExpanded ? 'h-7 w-7' : 'h-4 w-4'" />
              </button>
              <button
                type="button"
                v-show="!cameraExpanded || menuVisible"
                aria-label="Clear poses"
                :class="
                  cameraExpanded
                    ? 'flex h-12 w-12 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface-2)] text-[var(--danger)] cursor-pointer'
                    : 'rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 text-[var(--danger)] cursor-pointer'
                "
                @click="clearPoses"
              >
                <Trash2 class="h-4 w-4" />
              </button>
            </div>

            <div v-show="!cameraExpanded || menuVisible" class="flex gap-1.5" :class="cameraExpanded ? 'mt-3' : ''">
              <select :value="sourceId" class="min-w-0 flex-1 rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-2 text-xs text-[var(--text)]" @change="changeSource">
                <option value="device">This device (phone camera)</option>
                <option value="webcam">Laptop Web Camera</option>
                <option v-for="c in cameras" :key="c.id" :value="String(c.id)">{{ c.name }}{{ c.sourceType === 'stream' ? ' (stream)' : '' }}</option>
              </select>
              <button type="button" aria-label="Camera settings" class="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-2 text-[var(--text-muted)] cursor-pointer" @click="router.push('/cameras')">
                <Settings class="h-4 w-4" />
              </button>
            </div>

            <p v-if="!isDeviceSource && sourceId !== 'webcam'" class="text-[10px] text-[var(--text-muted)]">Enroll facing this camera from about 1.5 to 2.5 m.</p>

            <div v-show="!cameraExpanded || menuVisible" :class="cameraExpanded ? 'mt-3 max-h-[32vh] space-y-3 overflow-y-auto' : 'mt-3 space-y-3'">
              <p class="text-[11px] font-bold text-[var(--text)]">{{ poseInstruction }}</p>
              <p v-if="isDeviceSource && !deviceCameraSupported" class="text-[10px] font-semibold text-[var(--danger)]">
                Camera access needs HTTPS. Open {{ secureUrlHint }}
              </p>
              <p v-else-if="isDeviceSource && devicePermission === 'denied'" class="text-[10px] font-semibold text-[var(--danger)]">
                Camera is blocked. Allow camera access for this site in the browser settings, then reload.
              </p>

              <div class="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] p-3">
                <button type="button" class="flex w-full items-center justify-between text-left cursor-pointer" @click="checklistOpen = !checklistOpen">
                  <span class="text-[11px] font-bold text-[var(--text)]">Quality</span>
                  <span class="font-mono-tabular text-[10px] text-[var(--text-muted)]">{{ passedChecks }}/{{ displayChecks.length }} {{ checklistOpen ? 'Hide' : 'Details' }}</span>
                </button>
                <ul v-if="checklistOpen" class="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5 text-[10px]">
                  <li v-for="check in displayChecks" :key="check.label" class="flex items-center gap-1.5" :title="check.detail">
                    <span :class="['font-bold', check.ok === true ? 'text-[var(--success)]' : check.ok === false ? 'text-[var(--danger)]' : 'text-[var(--text-muted)]']">
                      {{ check.ok === true ? '✓' : check.ok === false ? '✗' : '○' }}
                    </span>
                    <span class="text-[var(--text-muted)]">{{ check.label }}</span>
                  </li>
                </ul>
              </div>

              <label class="flex items-center justify-between gap-3 rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-[10px] text-[var(--text)] cursor-pointer">
                <span title="Biometric Consent and Data Privacy Agreement Signed">Consent signed</span>
                <span class="relative inline-flex h-4 w-8 shrink-0 items-center rounded-full transition-colors" :class="consentChecked ? 'bg-[var(--brand-500)]' : 'bg-[var(--border)]'">
                  <input v-model="consentChecked" type="checkbox" class="peer sr-only" />
                  <span class="absolute h-3 w-3 rounded-full bg-white transition-transform" :class="consentChecked ? 'translate-x-4' : 'translate-x-0.5'" />
                </span>
              </label>

              <div class="space-y-1">
                <div class="flex justify-between text-[10px] text-[var(--text-muted)]">
                  <span>Capture completeness</span>
                  <span class="font-mono-tabular">{{ progress }}% • {{ poses.length }} of 3 angles captured</span>
                </div>
                <div class="h-1.5 overflow-hidden rounded-full bg-[var(--border)]">
                  <div class="h-full rounded-full bg-[var(--brand-500)] transition-all" :style="{ width: `${progress}%` }" />
                </div>
              </div>

              <p v-if="note" class="text-[10px] font-semibold" :class="enrollment.error ? 'text-[var(--danger)]' : 'text-[var(--success)]'">{{ note }}</p>
              <p v-if="isDeviceSource && deviceError" class="text-[10px] font-semibold text-[var(--danger)]">{{ deviceError }}</p>
              <p v-if="!isDeviceSource && streamError" class="text-[10px] font-semibold text-[var(--danger)]">{{ streamError }}</p>
              <p v-if="isDeviceSource && deviceDetection?.quality?.reason" class="text-[10px] text-[var(--text-muted)]">{{ deviceDetection.quality?.reason }}</p>
              <p v-if="!isDeviceSource && bestDetection?.quality?.reason" class="text-[10px] text-[var(--text-muted)]">{{ bestDetection.quality.reason }}</p>

              <div v-if="cameraExpanded && poses.length" class="grid grid-cols-3 gap-2">
                <div v-for="(label, i) in poseLabels" :key="label" class="relative overflow-hidden rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)]">
                  <img v-if="poses[i]" :src="poses[i]" :alt="`${label} pose`" class="h-14 w-full object-cover" />
                  <div v-else class="flex h-14 items-center justify-center text-[10px] text-[var(--text-muted)]">No photo</div>
                  <span class="absolute bottom-0 inset-x-0 bg-black/60 py-0.5 text-center text-[9px] font-semibold text-white">{{ label }}</span>
                  <span v-if="poses[i]" class="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-[var(--brand-500)] text-[9px] font-bold text-[var(--on-brand)]">✓</span>
                </div>
              </div>

              <div class="flex justify-end gap-2">
                <button type="button" :disabled="!poses.length" class="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-xs font-semibold text-[var(--text)] disabled:opacity-40 cursor-pointer" @click="retake">
                  Retake Pose
                </button>
                <button type="button" :disabled="poses.length < 3 || !consentChecked" class="rounded-lg bg-[var(--brand-500)] px-3 py-2 text-xs font-bold text-[var(--on-brand)] disabled:opacity-40 cursor-pointer" @click="complete">
                  Complete Enrollment
                </button>
              </div>

              <FaceProfileActions :person="person" />
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.scanner-vignette {
  background: radial-gradient(ellipse 62% 58% at 50% 45%, transparent 52%, rgba(0, 0, 0, 0.62) 100%);
}

@keyframes scan {
  0%,
  100% {
    top: 16%;
    opacity: 0.25;
  }
  50% {
    top: 68%;
    opacity: 0.85;
  }
}

.scan-line {
  animation: scan 3.6s ease-in-out infinite;
}
</style>
