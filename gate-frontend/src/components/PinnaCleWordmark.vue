<script setup lang="ts">
withDefaults(defineProps<{ size?: 'md' | 'lg' }>(), { size: 'md' });
</script>

<template>
  <span :class="['inline-flex items-center select-none shrink-0', size === 'lg' ? 'h-10' : 'h-8']">
    <svg viewBox="0 0 184 44" class="h-full w-auto overflow-visible" role="img" aria-label="PinnaCle">
      <defs>
        <linearGradient id="pinnacle-p-grad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="var(--success)" />
          <stop offset="55%" stop-color="var(--brand-500)" />
          <stop offset="100%" stop-color="var(--brand-600)" />
        </linearGradient>
        <linearGradient id="pinnacle-c-grad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="var(--success)" />
          <stop offset="100%" stop-color="var(--brand-600)" />
        </linearGradient>
      </defs>

      <path
        d="M8 7 H21.5 C29.5 7 34 11.2 34 17.6 C34 24.2 29.2 28.4 21.5 28.4 H15.2 V37 H8 V7 Z M15.2 13.2 V22.2 H21.2 C24.8 22.2 26.8 20.4 26.8 17.7 C26.8 15 24.8 13.2 21.2 13.2 H15.2 Z"
        fill="url(#pinnacle-p-grad)"
      />
      <path
        d="M5 29.5 C12 28.2 21 23.2 33 12.2 C25.5 21.5 16.5 26.8 5 31.8 Z"
        fill="var(--brand-300)"
        opacity="0.95"
      />
      <path
        d="M4.5 27.5 C13.5 25.5 21.5 20.5 31.5 11.8 C22.5 22.2 14 27.8 4.5 29.5 Z"
        fill="var(--surface)"
        opacity="0.9"
      />

      <text
        x="36"
        y="35.5"
        font-family="'Plus Jakarta Sans', system-ui, sans-serif"
        font-size="23"
        font-weight="800"
        letter-spacing="-0.6"
      >
        <tspan fill="var(--wordmark-muted)">in</tspan>
        <tspan fill="var(--brand-500)">n</tspan>
        <tspan fill="var(--wordmark-muted)">a</tspan>
        <tspan font-size="31" font-weight="800" fill="url(#pinnacle-c-grad)">C</tspan>
        <tspan fill="var(--wordmark-muted)">le</tspan>
      </text>
    </svg>
  </span>
</template>
