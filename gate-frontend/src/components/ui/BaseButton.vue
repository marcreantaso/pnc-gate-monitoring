<script setup lang="ts">
withDefaults(
  defineProps<{
    type?: 'button' | 'submit' | 'reset';
    disabled?: boolean;
  }>(),
  {
    type: 'button',
    disabled: false,
  }
);
</script>

<template>
  <button
    :type="type"
    :disabled="disabled"
    class="inline-flex h-[42px] w-[170px] items-center justify-center rounded-full bg-[var(--brand-500)] text-[13px] font-bold uppercase tracking-[0.35em] text-[var(--on-brand)] transition-opacity cursor-pointer disabled:opacity-70 disabled:cursor-not-allowed"
  >
    <slot />
  </button>
</template>
