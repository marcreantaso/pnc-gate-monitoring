<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue';
import type { FaceDetection } from '../../types';

const props = defineProps<{
  detections: FaceDetection[];
  frameWidth: number;
  frameHeight: number;
  fit?: 'contain' | 'cover';
  diagnostics?: boolean;
  mirror?: boolean;
}>();

const host = ref<HTMLElement | null>(null);
const size = ref({ w: 0, h: 0 });
let observer: ResizeObserver | null = null;

onMounted(() => {
  if (!host.value) return;
  const measure = () => {
    if (host.value) size.value = { w: host.value.clientWidth, h: host.value.clientHeight };
  };
  measure();
  observer = new ResizeObserver(measure);
  observer.observe(host.value);
});

onUnmounted(() => observer?.disconnect());

function boxStyle(d: FaceDetection): Record<string, string> {
  const fw = Math.max(1, props.frameWidth);
  const fh = Math.max(1, props.frameHeight);
  const cw = size.value.w || fw;
  const ch = size.value.h || fh;
  // The image is letterboxed (contain) or cropped (cover); map frame
  // coordinates onto the part that is actually displayed.
  const scale = props.fit === 'cover' ? Math.max(cw / fw, ch / fh) : Math.min(cw / fw, ch / fh);
  const ox = (cw - fw * scale) / 2;
  const oy = (ch - fh * scale) / 2;
  const [x, y, w, h] = d.box;
  // Mirrored previews (selfie-style front camera) flip the frame horizontally.
  const mx = props.mirror ? fw - x - w : x;
  return {
    left: `${ox + mx * scale}px`,
    top: `${oy + y * scale}px`,
    width: `${w * scale}px`,
    height: `${h * scale}px`,
  };
}

function diagnosticsText(d: FaceDetection): string {
  const bits: string[] = [];
  if (d.match) {
    if (d.match.score !== null) bits.push(`cos ${d.match.score}`);
    if (d.match.margin !== null) bits.push(`gap ${d.match.margin}`);
  }
  if (d.quality) {
    bits.push(`w ${d.quality.width}`, `sharp ${d.quality.sharpness}`, `bright ${d.quality.brightness ?? 'n/a'}`);
  }
  return bits.join(' · ');
}
</script>

<template>
  <div ref="host" class="pointer-events-none absolute inset-0 overflow-hidden">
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
        <p v-if="diagnostics" class="font-mono-tabular text-[9px] text-[var(--text-muted)]">{{ diagnosticsText(d) }}</p>
      </div>
      <div
        v-else
        class="absolute left-full top-0 ml-1 whitespace-nowrap rounded-[var(--radius-input)] bg-[var(--surface)]/90 px-1.5 py-0.5 text-[10px] font-bold text-[var(--text)]"
      >
        <p>{{ d.label ?? (d.tooFar ? `Too far (${d.quality?.width ?? '?'}px)` : d.state === 'checking' ? 'Checking' : 'Unknown') }}</p>
        <p v-if="diagnostics" class="font-mono-tabular text-[9px] font-normal text-[var(--text-muted)]">{{ diagnosticsText(d) }}</p>
      </div>
    </div>
  </div>
</template>
