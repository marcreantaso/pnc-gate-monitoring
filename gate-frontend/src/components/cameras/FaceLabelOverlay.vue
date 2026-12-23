<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue';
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
const canvas = ref<HTMLCanvasElement | null>(null);
const size = ref({ w: 0, h: 0 });
let observer: ResizeObserver | null = null;

interface PlacedLabel { x: number; y: number; w: number; h: number; fullText: string }
let placedLabels: PlacedLabel[] = [];

function cssVar(el: HTMLElement, name: string, fallback: string): string {
  return getComputedStyle(el).getPropertyValue(name).trim() || fallback;
}

function truncate(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let lo = 0;
  let hi = text.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (ctx.measureText(`${text.slice(0, mid)}…`).width <= maxWidth) lo = mid;
    else hi = mid - 1;
  }
  return lo > 0 ? `${text.slice(0, lo)}…` : '…';
}

function shortenDepartment(ctx: CanvasRenderingContext2D, dept: string, maxWidth: number): string {
  if (ctx.measureText(dept).width <= maxWidth) return dept;
  // Prefer the code before a separator: "CCS - College ..." -> "CCS".
  const code = dept.split(/\s[-–—]\s|\(/)[0]?.trim();
  if (code && ctx.measureText(code).width <= maxWidth) return code;
  return truncate(ctx, dept, maxWidth);
}

function overlaps(a: { x: number; y: number; w: number; h: number }, b: PlacedLabel): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function diagnosticsText(d: FaceDetection): string {
  const bits: string[] = [];
  if (d.match) {
    if (d.match.score !== null) bits.push(`cos ${d.match.score}`);
    if (d.match.margin !== null) bits.push(`gap ${d.match.margin}`);
  }
  if (d.state === 'recognized' && d.identity?.displayId) bits.push(`id ${d.identity.displayId}`);
  if (d.quality) {
    bits.push(`w ${d.quality.width}`, `sharp ${d.quality.sharpness}`, `bright ${d.quality.brightness ?? 'n/a'}`);
  }
  return bits.join(' · ');
}

function draw() {
  const el = host.value;
  const cv = canvas.value;
  if (!el || !cv) return;
  const cw = size.value.w || el.clientWidth;
  const ch = size.value.h || el.clientHeight;
  if (!cw || !ch) return;
  const dpr = window.devicePixelRatio || 1;
  cv.width = Math.round(cw * dpr);
  cv.height = Math.round(ch * dpr);
  const ctx = cv.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cw, ch);

  const fw = Math.max(1, props.frameWidth);
  const fh = Math.max(1, props.frameHeight);
  const scale = props.fit === 'cover' ? Math.max(cw / fw, ch / fh) : Math.min(cw / fw, ch / fh);
  const ox = (cw - fw * scale) / 2;
  const oy = (ch - fh * scale) / 2;

  const success = cssVar(el, '--success', '#16a34a');
  const warning = cssVar(el, '--warning', '#d97706');
  const muted = cssVar(el, '--text-muted', '#6b7280');
  const surface = cssVar(el, '--surface', '#ffffff');
  const textColor = cssVar(el, '--text', '#111827');
  const borderColor = cssVar(el, '--border', '#d1d5db');

  const fontPx = Math.min(15, Math.max(9, 11 * scale));
  const lineH = fontPx * 1.4;
  const padX = fontPx * 0.5;
  const padY = fontPx * 0.35;
  const maxLabelW = Math.min(280, Math.max(110, 240 * scale));
  ctx.font = `${fontPx}px Nunito, sans-serif`;
  placedLabels = [];

  const place = (x0: number, y0: number, labelW: number, labelH: number, fullText: string) => {
    const candidates = [
      { x: x0, y: y0 },
      { x: x0 - labelW - fontPx, y: y0 },
      { x: x0, y: y0 },
    ];
    // Below-box candidate is computed by caller via y0 already adjusted; here
    // candidates 1/2 are right/left, 3 clamps x into view at same y.
    for (const cand of candidates) {
      const clampedX = Math.min(Math.max(cand.x, 0), Math.max(0, cw - labelW));
      let y = Math.min(Math.max(cand.y, 0), Math.max(0, ch - labelH));
      for (let attempt = 0; attempt < 60; attempt += 1) {
        const rect = { x: clampedX, y, w: labelW, h: labelH };
        if (!placedLabels.some((p) => overlaps(rect, p))) {
          placedLabels.push({ ...rect, fullText });
          return rect;
        }
        y += lineH / 2;
        if (y + labelH > ch) break;
      }
    }
    return null;
  };

  for (const d of props.detections) {
    const [bx, by, bw, bh] = d.box;
    // Mirrored previews (selfie-style front camera) flip the frame horizontally.
    const x = ox + (props.mirror ? fw - bx - bw : bx) * scale;
    const y = oy + by * scale;
    const w = bw * scale;
    const h = bh * scale;
    const stroke = d.state === 'recognized' ? success : d.state === 'checking' ? warning : muted;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, h);

    // Profile / looking away: box only, no state text (unless a caller
    // supplied an explicit label, e.g. the enrollment pose hints).
    const profile = d.state !== 'recognized' && d.quality?.frontal === false && !d.label;
    if (profile) continue;

    let lines: { text: string; bold: boolean; mono?: boolean }[] = [];
    let fullText = '';
    if (d.state === 'recognized' && d.identity) {
      const name = truncate(ctx, d.identity.name ?? '', maxLabelW - padX * 2);
      lines.push({ text: name, bold: true });
      fullText = d.identity.name ?? '';
      if (d.identity.program) {
        lines.push({ text: truncate(ctx, d.identity.program, maxLabelW - padX * 2), bold: false });
        fullText += `\n${d.identity.program}`;
      }
      if (d.identity.department) {
        const dept = shortenDepartment(ctx, d.identity.department, maxLabelW - padX * 2);
        lines.push({ text: dept, bold: false });
        fullText += `\n${d.identity.department}`;
      }
    } else {
      const text = d.label ?? (d.tooFar ? `Too far (${d.quality?.width ?? '?'}px)` : d.state === 'checking' ? 'Checking' : 'Unknown');
      lines = [{ text, bold: true }];
      fullText = text;
    }
    if (props.diagnostics) {
      const diag = diagnosticsText(d);
      if (diag) lines.push({ text: truncate(ctx, diag, maxLabelW - padX * 2), bold: false, mono: true });
    }
    if (!lines.length) continue;

    ctx.font = `${fontPx}px Nunito, sans-serif`;
    const textW = Math.max(...lines.map((l) => ctx.measureText(l.text).width));
    const labelW = Math.min(maxLabelW, textW + padX * 2);
    const labelH = lines.length * lineH + padY * 2;

    const right = place(x + w + fontPx / 2, y, labelW, labelH, fullText);
    // If right/left are fully blocked, try below the box.
    let rect = right;
    if (!rect) {
      rect = place(x, y + h + fontPx / 2, labelW, labelH, fullText);
      if (rect) {
        placedLabels[placedLabels.length - 1] = rect;
      }
    }
    if (!rect) continue;

    ctx.save();
    ctx.globalAlpha = 0.92;
    ctx.fillStyle = surface;
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(rect.x, rect.y, rect.w, rect.h, 4);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = textColor;
    lines.forEach((line, i) => {
      ctx.font = line.mono
        ? `${Math.round(fontPx * 0.85)}px "JetBrains Mono", monospace`
        : line.bold ? `700 ${fontPx}px Nunito, sans-serif` : `${fontPx}px Nunito, sans-serif`;
      ctx.fillText(line.text, rect.x + padX, rect.y + padY + lineH * (i + 1) - fontPx * 0.35);
    });
  }
}

function onMouseMove(event: MouseEvent) {
  const el = host.value;
  if (!el) return;
  const rect = el.getBoundingClientRect();
  const x = event.clientX - rect.left;
  const y = event.clientY - rect.top;
  const hit = placedLabels.find((p) => x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.h);
  el.title = hit ? hit.fullText : '';
}

onMounted(() => {
  if (!host.value) return;
  const measure = () => {
    if (host.value) size.value = { w: host.value.clientWidth, h: host.value.clientHeight };
  };
  measure();
  observer = new ResizeObserver(() => { measure(); draw(); });
  observer.observe(host.value);
  window.addEventListener('mousemove', onMouseMove);
  draw();
});

onUnmounted(() => {
  observer?.disconnect();
  window.removeEventListener('mousemove', onMouseMove);
});

watch(() => [props.detections, props.frameWidth, props.frameHeight, props.fit, props.diagnostics, props.mirror, size.value], draw, { deep: true });
</script>

<template>
  <div ref="host" class="pointer-events-none absolute inset-0 overflow-hidden">
    <canvas ref="canvas" class="absolute inset-0 h-full w-full" />
  </div>
</template>
