<script setup>
import AppButton from '@/components/ui/AppButton.vue'
import AppModal from '@/components/ui/AppModal.vue'

defineProps({
  open: {
    type: Boolean,
    default: false,
  },
  initialTab: {
    type: String,
    default: 'help',
  },
})

const emit = defineEmits(['close'])
</script>

<template>
  <AppModal
    :open="open"
    :title="initialTab === 'contact' ? 'Contact MISD Office' : 'PnCGA Help Center'"
    @close="emit('close')"
  >
    <div class="stack-md help-copy">
      <div class="card-muted help-box">
        <div class="help-box__title">Face Registration Assistance</div>
        <p>
          Ensure even front lighting, remove eyeglasses or face coverings, and keep your head centered
          inside the oval guide for Front, Left, and Right captures.
        </p>
      </div>
      <div class="card-muted help-box">
        <div class="help-box__title">MISD Support Desk</div>
        <p>Email: <strong class="font-mono-tabular">misd@pnc.edu.ph</strong></p>
        <p>Office Hours: Monday – Friday, 8:00 AM – 5:00 PM · Room 204 MISD Wing</p>
      </div>
    </div>
    <template #footer>
      <AppButton variant="primary" @click="emit('close')">Got it</AppButton>
    </template>
  </AppModal>
</template>

<style scoped>
.help-copy {
  color: var(--text-muted);
  line-height: 1.55;
}

.help-box {
  padding: 0.875rem 1rem;
}

.help-box__title {
  font-weight: 800;
  color: var(--text);
  margin-bottom: 0.35rem;
}

.help-box p {
  margin: 0.2rem 0;
}
</style>
