<script setup>
defineProps({
  variant: {
    type: String,
    default: 'secondary',
    validator: (v) => ['primary', 'secondary', 'warning', 'danger', 'ghost'].includes(v),
  },
  size: {
    type: String,
    default: 'md',
    validator: (v) => ['sm', 'md', 'lg'].includes(v),
  },
  type: {
    type: String,
    default: 'button',
  },
  block: {
    type: Boolean,
    default: false,
  },
  disabled: {
    type: Boolean,
    default: false,
  },
})
</script>

<template>
  <button
    :type="type"
    :disabled="disabled"
    class="app-btn"
    :class="[`app-btn--${variant}`, `app-btn--${size}`, { 'app-btn--block': block }]"
  >
    <slot />
  </button>
</template>

<style scoped>
.app-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.4rem;
  border-radius: var(--radius-input);
  font-weight: 700;
  cursor: pointer;
  transition:
    background-color 150ms ease,
    border-color 150ms ease,
    opacity 150ms ease;
  border: 1px solid transparent;
  white-space: nowrap;
}

.app-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.app-btn--sm {
  height: 2rem;
  padding: 0 0.75rem;
  font-size: 0.75rem;
}

.app-btn--md {
  height: 2.35rem;
  padding: 0 1rem;
  font-size: 0.75rem;
}

.app-btn--lg {
  height: 2.625rem;
  padding: 0 1.25rem;
  font-size: 0.75rem;
}

.app-btn--block {
  width: 100%;
}

.app-btn--primary {
  background: var(--brand-500);
  color: var(--on-brand);
  text-transform: uppercase;
  letter-spacing: 0.06em;
}

.app-btn--primary:hover:not(:disabled) {
  background: var(--brand-600);
}

.app-btn--secondary {
  background: var(--surface-2);
  border-color: var(--border);
  color: var(--text);
}

.app-btn--secondary:hover:not(:disabled) {
  border-color: var(--brand-500);
}

.app-btn--warning {
  background: var(--warning-subtle);
  border-color: var(--warning-border);
  color: var(--warning);
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.app-btn--danger {
  background: var(--danger-subtle);
  border-color: var(--danger-border);
  color: var(--danger);
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.app-btn--ghost {
  background: transparent;
  color: var(--text-muted);
}

.app-btn--ghost:hover:not(:disabled) {
  color: var(--text);
  background: var(--surface-2);
}
</style>
