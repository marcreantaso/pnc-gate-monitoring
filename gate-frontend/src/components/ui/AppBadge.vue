<script setup>
defineProps({
  tone: {
    type: String,
    default: 'neutral',
    validator: (v) => ['success', 'warning', 'danger', 'info', 'neutral'].includes(v),
  },
  dot: {
    type: Boolean,
    default: true,
  },
})
</script>

<template>
  <span class="app-badge" :class="`app-badge--${tone}`">
    <span v-if="dot" class="app-badge__dot" aria-hidden="true" />
    <slot />
  </span>
</template>

<style scoped>
.app-badge {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  height: 1.5rem;
  padding: 0 0.625rem;
  border-radius: 9999px;
  font-size: 0.6875rem;
  font-weight: 700;
  letter-spacing: 0.02em;
  border: 1px solid var(--border);
  white-space: nowrap;
}

.app-badge__dot {
  width: 0.375rem;
  height: 0.375rem;
  border-radius: 9999px;
  background: currentColor;
}

.app-badge--success {
  background: var(--success-subtle);
  border-color: var(--success-border);
  color: var(--success);
}

.app-badge--warning {
  background: var(--warning-subtle);
  border-color: var(--warning-border);
  color: var(--warning);
}

.app-badge--danger {
  background: var(--danger-subtle);
  border-color: var(--danger-border);
  color: var(--danger);
}

.app-badge--info {
  background: var(--info-subtle);
  border-color: var(--info-border);
  color: var(--info);
}

.app-badge--neutral {
  background: var(--surface-2);
  border-color: var(--border);
  color: var(--text-muted);
}
</style>
