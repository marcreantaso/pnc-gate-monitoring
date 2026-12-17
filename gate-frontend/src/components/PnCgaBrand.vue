<script setup lang="ts">
withDefaults(defineProps<{ size?: 'md' | 'lg' }>(), { size: 'md' });
</script>

<template>
  <span class="inline-flex items-center gap-2.5 select-none shrink-0 whitespace-nowrap">
    <img
      src="/images/university-crest-transparent.png"
      alt="University of Cabuyao"
      :class="['object-contain shrink-0', size === 'lg' ? 'h-10 w-10' : 'h-8 w-8']"
    />
    <span :class="['font-extrabold tracking-tight text-[var(--text)]', size === 'lg' ? 'text-lg' : 'text-sm']">
      <span class="font-serif italic font-black tracking-normal text-[var(--brand-300)]" style="font-family: 'Times New Roman', Times, serif;">𝑷𝒏𝑪𝑮𝑨</span>
      <span class="brand-suffix mx-1.5 text-[var(--text-muted)] font-normal">-</span>
      <span class="brand-suffix">PnC Gate Access</span>
    </span>
  </span>
</template>
