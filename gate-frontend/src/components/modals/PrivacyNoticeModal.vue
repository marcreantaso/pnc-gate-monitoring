<script setup>
import AppButton from '@/components/ui/AppButton.vue'
import AppModal from '@/components/ui/AppModal.vue'

defineProps({
  open: {
    type: Boolean,
    default: false,
  },
})

const emit = defineEmits(['close'])
</script>

<template>
  <AppModal :open="open" title="RA 10173 Biometric Data Privacy Notice" @close="emit('close')">
    <div class="stack-sm privacy-copy">
      <p>
        In compliance with the <strong>Data Privacy Act of 2012 (Republic Act No. 10173)</strong>,
        Pamantasan ng Cabuyao (PnC) collects and processes your facial biometric templates solely for
        automated campus gate entry and exit verification.
      </p>
      <ul class="privacy-list">
        <li>
          <strong>Purpose limitation:</strong> Facial templates are used strictly for campus access
          authentication and security incident auditing.
        </li>
        <li>
          <strong>Access control:</strong> Only authorized MISD administrators and security officers
          may review submitted images and detection logs.
        </li>
        <li>
          <strong>Retention &amp; disposal:</strong> Biometric records are retained only for the
          configured institutional retention period and purged securely upon graduation or withdrawal.
        </li>
      </ul>
    </div>
    <template #footer>
      <AppButton variant="primary" @click="emit('close')">Close Notice</AppButton>
    </template>
  </AppModal>
</template>

<style scoped>
.privacy-copy {
  line-height: 1.6;
  color: var(--text-muted);
}

.privacy-copy strong {
  color: var(--text);
}

.privacy-list {
  margin: 0;
  padding-left: 1.2rem;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
</style>
