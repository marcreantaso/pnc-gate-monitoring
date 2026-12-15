<script setup lang="ts">
import { computed, ref } from 'vue';

const props = withDefaults(
  defineProps<{
    modelValue: string;
    label: string;
    type?: string;
    autocomplete?: string;
    error?: string;
    id?: string;
  }>(),
  {
    type: 'text',
    autocomplete: 'off',
    error: '',
    id: undefined,
  }
);

const emit = defineEmits<{
  'update:modelValue': [value: string];
}>();

const focused = ref(false);
const floated = computed(() => focused.value || props.modelValue.length > 0);
const inputId = computed(() => props.id ?? props.label.toLowerCase().replace(/[^a-z0-9]+/g, '-'));
</script>

<template>
  <div>
    <div
      :class="[
        'relative h-[58px] rounded-[8px] border bg-[var(--surface)] transition-colors',
        error ? 'border-[var(--danger)]' : focused ? 'border-[var(--brand-500)]' : 'border-[var(--border)]',
      ]"
    >
      <input
        :id="inputId"
        :value="modelValue"
        :type="type"
        :autocomplete="autocomplete"
        class="floating-input peer h-full w-full rounded-[8px] bg-transparent px-3.5 pt-5 pb-1.5 text-[16px] text-[var(--text)] focus:outline-none"
        @focus="focused = true"
        @blur="focused = false"
        @input="emit('update:modelValue', ($event.target as HTMLInputElement).value)"
      />
      <label
        :for="inputId"
        :class="[
          'pointer-events-none absolute left-3.5 text-[var(--text-muted)] transition-all duration-150',
          floated ? 'top-[7px] translate-y-0 text-[12px]' : 'top-1/2 -translate-y-1/2 text-[15px]',
        ]"
      >
        {{ label }}
      </label>
    </div>
    <p v-if="error" aria-live="polite" class="mt-1.5 text-[13px] text-[var(--danger)]">
      {{ error }}
    </p>
  </div>
</template>

<style scoped>
.floating-input:-webkit-autofill + label {
  top: 7px;
  transform: translateY(0);
  font-size: 12px;
}
</style>
