<script setup>
defineProps({
  title: {
    type: String,
    required: true,
  },
  value: {
    type: [String, Number],
    required: true,
  },
  subtitle: {
    type: String,
    default: '',
  },
  tone: {
    type: String,
    default: 'success',
    validator: (v) => ['success', 'warning', 'danger', 'info'].includes(v),
  },
})
</script>

<template>
  <div class="kpi card">
    <div class="kpi__title">{{ title }}</div>
    <div class="kpi__value font-mono-tabular">{{ value }}</div>
    <div v-if="subtitle" class="kpi__sub">
      <span class="kpi__dot" :style="{ background: `var(--${tone})` }" aria-hidden="true" />
      <span>{{ subtitle }}</span>
    </div>
  </div>
</template>

<style scoped>
.kpi {
  padding: 1.25rem;
}

.kpi__title {
  font-size: 0.75rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--text-muted);
  margin-bottom: 0.5rem;
}

.kpi__value {
  font-size: 1.875rem;
  font-weight: 800;
  margin-bottom: 0.375rem;
  line-height: 1.1;
}

.kpi__sub {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  font-size: 0.75rem;
  color: var(--text-muted);
}

.kpi__dot {
  width: 0.375rem;
  height: 0.375rem;
  border-radius: 9999px;
}
</style>
