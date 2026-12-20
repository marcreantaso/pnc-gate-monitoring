<script setup lang="ts">
const base = import.meta.env.BASE_URL;
</script>

<template>
  <div
    aria-hidden="true"
    class="relative h-full w-full overflow-hidden bg-[linear-gradient(135deg,var(--hero-from)_0%,var(--hero-to)_100%)]"
  >
    <img
      :src="`${base}images/campus-hero.png`"
      alt=""
      class="h-full w-full object-cover pointer-events-none select-none"
    />
  </div>
</template>
