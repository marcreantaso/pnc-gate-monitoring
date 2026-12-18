<script setup>
defineProps({
  size: {
    type: Number,
    default: 32,
  },
})
</script>

<template>
  <img
    src="/images/university-crest-transparent.png"
    alt="University of Cabuyao"
    class="crest-image"
    :style="{ width: `${size}px`, height: `${size}px` }"
  />
</template>

<style scoped>
.crest-image {
  display: block;
  object-fit: contain;
  flex-shrink: 0;
}
</style>
