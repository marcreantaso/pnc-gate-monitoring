<script setup>
import AppToast from '@/components/ui/AppToast.vue'
import { useTheme } from '@/composables/useTheme'

useTheme()
</script>

<template>
  <RouterView />
  <AppToast />
</template>
