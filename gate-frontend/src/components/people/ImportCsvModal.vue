<script setup lang="ts">
import BaseModal from '../ui/BaseModal.vue';
import StudentCsvTools from './StudentCsvTools.vue';

defineProps<{ open: boolean }>();
const emit = defineEmits<{ close: []; imported: [] }>();
</script>

<template>
  <BaseModal :open="open" title="Import CSV" @close="emit('close')">
    <StudentCsvTools @imported="emit('imported')" />
  </BaseModal>
</template>
