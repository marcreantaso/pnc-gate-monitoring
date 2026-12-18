<script setup>
import { useTheme } from '@/composables/useTheme'

defineProps({
  showLabel: {
    type: Boolean,
    default: true,
  },
})

const { mode, cycleTheme } = useTheme()
</script>

<template>
  <button
    type="button"
    :aria-label="`Theme: ${mode}`"
    :title="`Theme: ${mode}`"
    class="theme-toggle"
    :class="showLabel ? 'theme-toggle--pill' : 'theme-toggle--icon'"
    @click="cycleTheme"
  >
    <svg
      v-if="mode === 'auto'"
      viewBox="0 0 24 24"
      class="theme-toggle__svg"
      :class="showLabel ? 'theme-toggle__svg--sm' : 'theme-toggle__svg--md'"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M12 3a9 9 0 0 0 0 18Z" fill="currentColor" stroke="none" />
    </svg>
    <svg
      v-else-if="mode === 'light'"
      viewBox="0 0 24 24"
      class="theme-toggle__svg"
      :class="showLabel ? 'theme-toggle__svg--sm' : 'theme-toggle__svg--md'"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
    >
      <circle cx="12" cy="12" r="4" />
      <path
        d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"
      />
    </svg>
    <svg
      v-else
      viewBox="0 0 24 24"
      class="theme-toggle__svg"
      :class="showLabel ? 'theme-toggle__svg--sm' : 'theme-toggle__svg--md'"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
    >
      <path d="M21 12.79A9 9 0 1 1 11.21 3a7 7 0 0 0 9.79 9.79Z" />
    </svg>
    <span v-if="showLabel">{{ mode }}</span>
  </button>
</template>

<style scoped>
.theme-toggle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition:
    background-color 150ms ease,
    border-color 150ms ease,
    color 150ms ease;
}

.theme-toggle--pill {
  gap: 0.375rem;
  border-radius: 9999px;
  border: 1px solid var(--border);
  background: var(--surface);
  padding: 0.375rem 0.75rem;
  font-size: 0.6875rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--text);
}

.theme-toggle--pill:hover {
  border-color: var(--brand-500);
}

.theme-toggle--icon {
  width: 2.25rem;
  height: 2.25rem;
  border: 0;
  border-radius: 9999px;
  background: transparent;
  color: var(--brand-500);
}

.theme-toggle--icon:hover {
  background: var(--surface-2);
  color: var(--brand-300);
}

.theme-toggle__svg--sm {
  width: 1rem;
  height: 1rem;
}

.theme-toggle__svg--md {
  width: 1.25rem;
  height: 1.25rem;
}
</style>
