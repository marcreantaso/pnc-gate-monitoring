<script setup>
defineProps({
  size: {
    type: String,
    default: 'md',
    validator: (v) => ['sm', 'md', 'lg'].includes(v),
  },
  showSubtitle: {
    type: Boolean,
    default: false,
  },
})
</script>

<template>
  <div class="brand" :class="`brand--${size}`">
    <div v-if="showSubtitle" class="brand__eyebrow">Entry and Exit Monitoring</div>
    <div class="brand__wordmark">
      <span class="brand__acronym">PnCGA</span>
      <span class="brand__sep" aria-hidden="true">-</span>
      <span class="brand__name">PnC Gate Access</span>
    </div>
  </div>
</template>

<style scoped>
.brand {
  line-height: 1.25;
  user-select: none;
  flex-shrink: 0;
}

.brand__eyebrow {
  font-size: 0.625rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.18em;
  color: var(--brand-500);
  margin-bottom: 0.2rem;
}

.brand__wordmark {
  display: inline-flex;
  align-items: center;
  font-weight: 800;
  letter-spacing: -0.02em;
  white-space: nowrap;
}

.brand--sm .brand__wordmark,
.brand--md .brand__wordmark {
  font-size: 0.875rem;
}

.brand--lg .brand__wordmark {
  font-size: 1.125rem;
}

.brand__acronym {
  color: var(--brand-300);
}

.brand__sep {
  color: var(--text-muted);
  font-weight: 400;
  margin: 0 0.375rem;
}

.brand__name {
  color: var(--text);
}
</style>
