<script setup lang="ts">
import { useTheme } from '../../composables/useTheme';

withDefaults(defineProps<{ showLabel?: boolean }>(), { showLabel: true });

const { mode, cycleTheme } = useTheme();
</script>

<template>
  <button
    type="button"
    :aria-label="`Theme: ${mode}`"
    :title="`Theme: ${mode}`"
    :class="[
      'inline-flex items-center justify-center transition-colors cursor-pointer',
      showLabel
        ? 'gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--text)] hover:border-[var(--brand-500)]'
        : 'h-9 w-9 rounded-full text-[var(--brand-500)] hover:bg-[var(--surface-2)] hover:text-[var(--brand-300)]',
    ]"
    @click="cycleTheme"
  >
    <svg v-if="mode === 'auto'" viewBox="0 0 24 24" :class="showLabel ? 'h-4 w-4' : 'h-5 w-5'" fill="none" stroke="currentColor" stroke-width="2">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 3a9 9 0 0 0 0 18Z" fill="currentColor" stroke="none" />
    </svg>
    <svg v-else-if="mode === 'light'" viewBox="0 0 24 24" :class="showLabel ? 'h-4 w-4' : 'h-5 w-5'" fill="none" stroke="currentColor" stroke-width="2">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
    </svg>
    <svg v-else viewBox="0 0 24 24" :class="showLabel ? 'h-4 w-4' : 'h-5 w-5'" fill="none" stroke="currentColor" stroke-width="2">
      <path d="M21 12.79A9 9 0 1 1 11.21 3a7 7 0 0 0 9.79 9.79Z" />
    </svg>
    <span v-if="showLabel">{{ mode }}</span>
  </button>
</template>
