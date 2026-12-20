<script setup lang="ts">
import { useToast } from '../../composables/useToast';

const { toasts, dismiss } = useToast();
</script>

<template>
  <div class="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-full max-w-xs flex-col gap-2" role="status" aria-live="polite">
    <TransitionGroup
      enter-active-class="transition duration-200"
      enter-from-class="translate-y-2 opacity-0"
      leave-active-class="transition duration-150"
      leave-to-class="opacity-0"
    >
      <div
        v-for="toast in toasts"
        :key="toast.id"
        :class="[
          'pointer-events-auto flex items-start justify-between gap-3 rounded-[var(--radius-input)] border px-3 py-2 text-xs font-semibold shadow-lg',
          toast.variant === 'success'
            ? 'border-[var(--pill-border)] bg-[var(--pill-bg)] text-[var(--pill-text)]'
            : 'border-[var(--danger)] bg-[var(--surface)] text-[var(--danger)]',
        ]"
      >
        <span>{{ toast.message }}</span>
        <button type="button" aria-label="Dismiss" class="shrink-0 opacity-70 hover:opacity-100 cursor-pointer" @click="dismiss(toast.id)">×</button>
      </div>
    </TransitionGroup>
  </div>
</template>
