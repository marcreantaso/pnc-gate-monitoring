<script setup>
defineProps({
  label: {
    type: String,
    required: true,
  },
  modelValue: {
    type: Boolean,
    required: true,
  },
})

const emit = defineEmits(['update:modelValue'])
</script>

<template>
  <div class="toggle-row">
    <span class="toggle-row__label">{{ label }}</span>
    <button
      type="button"
      role="switch"
      :aria-checked="modelValue"
      class="toggle-switch"
      :class="{ 'toggle-switch--on': modelValue }"
      @click="emit('update:modelValue', !modelValue)"
    >
      <span class="toggle-switch__thumb" />
    </button>
  </div>
</template>

<style scoped>
.toggle-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 0.625rem 0;
  border-bottom: 1px solid var(--border);
}

.toggle-row:last-child {
  border-bottom: 0;
}

.toggle-row__label {
  font-size: 0.875rem;
  font-weight: 600;
}

.toggle-switch {
  width: 2.75rem;
  height: 1.5rem;
  border-radius: 9999px;
  border: 0;
  padding: 2px;
  background: var(--border);
  display: flex;
  align-items: center;
  justify-content: flex-start;
  cursor: pointer;
  transition: background-color 150ms ease;
  flex-shrink: 0;
}

.toggle-switch--on {
  background: var(--brand-500);
  justify-content: flex-end;
}

.toggle-switch__thumb {
  width: 1.25rem;
  height: 1.25rem;
  border-radius: 9999px;
  background: #ffffff;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.25);
}
</style>
