<script setup lang="ts">
import { Camera, Settings, Trash2 } from 'lucide-vue-next';
import { computed, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import FaceLabelOverlay from '../cameras/FaceLabelOverlay.vue';
import FaceProfileActions from './FaceProfileActions.vue';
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

const consentChecked = ref(Boolean(props.person.faceProfile.consentedAt));
const checklistOpen = ref(false);
const passedChecks = computed(() => checks.value.filter((c) => c.ok === true).length);
const poses = ref<string[]>([]);
const note = ref('');

watch(
  () => props.person.id,
  () => {
    poses.value = [];
    note.value = '';
    consentChecked.value = Boolean(props.person.faceProfile.consentedAt);
  },
);

const poseLabels = ['Front', 'Left', 'Right'];
const progress = computed(() => Math.round((poses.value.length / 3) * 100));

async function capture() {
  if (!consentChecked.value || !faceReady.value || !frameSrc.value) return;
  const frame = await (await fetch(frameSrc.value)).blob();
  await enrollment.enrollFace(props.person.id, true, frame);
  if (enrollment.error) {
    note.value = enrollment.error;
    return;
  }
  if (poses.value.length < 3) poses.value.push(frameSrc.value);
  note.value = `Saved sample #${props.person.faceProfile.samplesCount}`;
  emit('enrolled');
}

function retake() {
  poses.value.pop();
  note.value = '';
}

function complete() {
  stopStream();
  note.value = 'Enrollment complete';
}

void loadCameras();
</script>

<template>
  <section class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
    <div>
      <h2 class="text-sm font-semibold tracking-wide text-[var(--text)]">FACE RECOGNITION ENROLLMENT</h2>
      <p class="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
        <span class="h-1.5 w-1.5 rounded-full bg-[var(--brand-500)]" /> Live Biometric Enrollment Feed
      </p>
    </div>

    <div class="grid grid-cols-1 xl:grid-cols-2 gap-4 items-start">
      <div class="space-y-2">
        <div class="relative aspect-video max-h-[280px] min-h-[180px] overflow-hidden rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--bg)]">
          <img v-if="frameSrc" :src="frameSrc" alt="Camera feed" class="h-full w-full object-cover" />
          <FaceLabelOverlay :detections="detections" :frame-width="frameWidth" :frame-height="frameHeight" />
          <div class="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div class="h-[72%] w-[52%] rounded-[50%] border-2 border-[var(--brand-500)]/70" />
          </div>
          <div class="pointer-events-none absolute inset-3">
            <span class="absolute left-0 top-0 h-5 w-5 border-l-2 border-t-2 border-[var(--brand-300)]" />
            <span class="absolute right-0 top-0 h-5 w-5 border-r-2 border-t-2 border-[var(--brand-300)]" />
            <span class="absolute bottom-0 left-0 h-5 w-5 border-b-2 border-l-2 border-[var(--brand-300)]" />
            <span class="absolute bottom-0 right-0 h-5 w-5 border-b-2 border-r-2 border-[var(--brand-300)]" />
          </div>
          <p class="absolute left-1/2 top-2 -translate-x-1/2 rounded-full bg-black/60 px-3 py-1 text-[10px] font-semibold text-white">
            Center your face inside the oval
          </p>
          <p class="absolute inset-x-0 bottom-0 bg-black/60 py-1 text-center font-mono-tabular text-[10px] text-white">
            {{ frameHeight }}p • {{ streamFps }} FPS • Camera {{ streaming ? 'Live' : 'Off' }}
          </p>
          <div v-if="!frameSrc" class="absolute inset-0 flex items-center justify-center text-xs text-[var(--text-muted)]">
            No stream. Start the camera.
          </div>
        </div>

        <div v-if="poses.length" class="grid grid-cols-3 gap-2">
          <div v-for="(label, i) in poseLabels" :key="label" class="relative overflow-hidden rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)]">
            <img v-if="poses[i]" :src="poses[i]" :alt="`${label} pose`" class="h-14 w-full object-cover" />
            <div v-else class="flex h-14 items-center justify-center text-[10px] text-[var(--text-muted)]">No photo</div>
            <span class="absolute bottom-0 inset-x-0 bg-black/60 py-0.5 text-center text-[9px] font-semibold text-white">{{ label }}</span>
            <span v-if="poses[i]" class="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-[var(--brand-500)] text-[9px] font-bold text-[var(--on-brand)]">✓</span>
          </div>
        </div>
      </div>

      <div class="space-y-3 min-w-0">
        <div class="flex gap-1.5">
          <select v-model="sourceId" class="min-w-0 flex-1 rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-2 text-xs text-[var(--text)]">
            <option value="webcam">Laptop Web Camera</option>
            <option v-for="c in cameras" :key="c.id" :value="String(c.id)">{{ c.name }}{{ c.sourceType === 'stream' ? ' (stream)' : '' }}</option>
          </select>
          <button type="button" aria-label="Camera settings" class="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-2 text-[var(--text-muted)] cursor-pointer" @click="router.push('/cameras')">
            <Settings class="h-4 w-4" />
          </button>
        </div>

        <p v-if="sourceId !== 'webcam'" class="text-[10px] text-[var(--text-muted)]">Enroll facing this camera from about 1.5 to 2.5 m.</p>

        <div class="flex gap-1.5">
          <button type="button" class="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[var(--brand-500)] px-3 py-2 text-xs font-bold text-[var(--on-brand)] cursor-pointer" @click="streaming ? stopStream() : startStream()">
            <Camera class="h-4 w-4" /> {{ streaming ? 'Stop Camera' : 'Start Camera' }}
          </button>
          <button type="button" aria-label="Capture snapshot" :disabled="!faceReady || !consentChecked" class="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 text-[var(--text)] disabled:opacity-40 cursor-pointer" @click="capture">
            <Camera class="h-4 w-4" />
          </button>
          <button type="button" aria-label="Clear poses" class="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 text-[var(--danger)] cursor-pointer" @click="poses = []; note = ''">
            <Trash2 class="h-4 w-4" />
          </button>
        </div>

        <div class="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] p-3">
          <button type="button" class="flex w-full items-center justify-between text-left cursor-pointer" @click="checklistOpen = !checklistOpen">
            <span class="text-[11px] font-bold text-[var(--text)]">Quality</span>
            <span class="font-mono-tabular text-[10px] text-[var(--text-muted)]">{{ passedChecks }}/{{ checks.length }} {{ checklistOpen ? 'Hide' : 'Details' }}</span>
          </button>
          <ul v-if="checklistOpen" class="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5 text-[10px]">
            <li v-for="check in checks" :key="check.label" class="flex items-center gap-1.5" :title="check.detail">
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
        <p v-if="streamError" class="text-[10px] font-semibold text-[var(--danger)]">{{ streamError }}</p>
        <p v-if="bestDetection?.quality?.reason" class="text-[10px] text-[var(--text-muted)]">{{ bestDetection.quality.reason }}</p>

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
  </section>
</template>
