<script setup lang="ts">
defineProps<{ open: boolean; title: string }>();
const emit = defineEmits<{ close: [] }>();
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div class="absolute inset-0 bg-black/60" aria-hidden="true" @click="emit('close')" />
      <div
        role="dialog"
        aria-modal="true"
        :aria-label="title"
        class="relative w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5 shadow-xl"
      >
        <div class="mb-4 flex items-center justify-between gap-3">
          <h2 class="text-sm font-bold text-[var(--text)]">{{ title }}</h2>
          <button
            type="button"
            aria-label="Close"
            class="rounded-lg px-2 py-1 text-lg leading-none text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)] cursor-pointer"
            @click="emit('close')"
          >
            ×
          </button>
        </div>
        <slot />
      </div>
    </div>
  </Teleport>
</template>
