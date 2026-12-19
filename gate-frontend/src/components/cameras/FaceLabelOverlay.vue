<script setup lang="ts">
import type { FaceDetection } from '../../types';

const props = defineProps<{
  detections: FaceDetection[];
  frameWidth: number;
  frameHeight: number;
}>();

function boxStyle(d: FaceDetection): Record<string, string> {
  const [x, y, w, h] = d.box;
  const fw = Math.max(1, props.frameWidth);
  const fh = Math.max(1, props.frameHeight);
  return {
    left: `${(x / fw) * 100}%`,
    top: `${(y / fh) * 100}%`,
    width: `${(w / fw) * 100}%`,
    height: `${(h / fh) * 100}%`,
  };
}
</script>

<template>
  <div class="pointer-events-none absolute inset-0">
    <div
      v-for="d in detections"
      :key="d.trackId"
      class="absolute border-2"
      :class="d.state === 'recognized' ? 'border-[var(--success)]' : d.state === 'checking' ? 'border-[var(--warning)]' : 'border-[var(--text-muted)]'"
      :style="boxStyle(d)"
    >
      <div
        v-if="d.state === 'recognized' && d.identity"
        class="absolute left-full top-0 ml-1 whitespace-nowrap rounded-[var(--radius-input)] bg-[var(--surface)]/90 px-2 py-1 text-[10px] leading-tight text-[var(--text)]"
      >
        <p class="font-mono-tabular font-bold">{{ d.identity.displayId }}</p>
        <p>{{ d.identity.name }}</p>
        <p class="text-[var(--text-muted)]">{{ d.identity.program }}</p>
      </div>
      <div
        v-else
        class="absolute left-full top-0 ml-1 whitespace-nowrap rounded-[var(--radius-input)] bg-[var(--surface)]/90 px-1.5 py-0.5 text-[10px] font-bold text-[var(--text)]"
      >
        {{ d.state === 'checking' ? 'Checking' : 'Unknown' }}
      </div>
    </div>
  </div>
</template>
