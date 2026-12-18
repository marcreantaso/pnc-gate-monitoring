<script setup>
defineProps({
  tabs: {
    type: Array,
    required: true,
  },
  modelValue: {
    type: String,
    required: true,
  },
})

const emit = defineEmits(['update:modelValue'])
</script>

<template>
  <div class="tab-bar" role="tablist">
    <button
      v-for="tab in tabs"
      :key="tab.id"
      type="button"
      role="tab"
      :aria-selected="modelValue === tab.id"
      class="tab-bar__btn"
      :class="{ 'tab-bar__btn--active': modelValue === tab.id }"
      @click="emit('update:modelValue', tab.id)"
    >
      {{ tab.label }}
    </button>
  </div>
</template>

<style scoped>
.tab-bar {
  display: flex;
  gap: 1.25rem;
  border-bottom: 1px solid var(--border);
  overflow-x: auto;
}

.tab-bar__btn {
  background: transparent;
  border: 0;
  border-bottom: 2px solid transparent;
  padding: 0 0 0.65rem;
  font-size: 0.875rem;
  font-weight: 700;
  color: var(--text-muted);
  cursor: pointer;
  white-space: nowrap;
  transition:
    color 150ms ease,
    border-color 150ms ease;
}

.tab-bar__btn--active {
  color: var(--text);
  border-bottom-color: var(--brand-500);
}
</style>
