<script setup>
import { ref } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppModal from '@/components/ui/AppModal.vue'
import { useToast } from '@/composables/useToast'

const props = defineProps({
  open: {
    type: Boolean,
    default: false,
  },
  role: {
    type: String,
    default: 'student',
  },
})

const emit = defineEmits(['close'])
const { showToast } = useToast()

const accountInput = ref('')
const error = ref('')

function submitReset() {
  if (!accountInput.value.trim()) {
    error.value = 'Please enter your institutional ID or email.'
    return
  }
  error.value = ''
  showToast('Password reset link instructions sent to institutional email.')
  accountInput.value = ''
  emit('close')
}
</script>

<template>
  <AppModal :open="open" title="Password Reset Assistance" max-width="440px" @close="emit('close')">
    <form class="stack-md" @submit.prevent="submitReset">
      <p class="reset-copy">
        Enter your {{ props.role === 'admin' ? 'Staff ID or MISD email' : 'Student ID or school email' }}
        to receive password reset instructions.
      </p>
      <div>
        <label class="field-label">Institutional ID or Email</label>
        <input
          v-model="accountInput"
          type="text"
          class="app-input font-mono-tabular"
          :placeholder="props.role === 'admin' ? 'admin.misd@pnc.edu.ph' : '2022-00123'"
        />
      </div>
      <p v-if="error" class="reset-error">{{ error }}</p>
      <div class="reset-actions">
        <AppButton variant="secondary" @click="emit('close')">Cancel</AppButton>
        <AppButton type="submit" variant="primary">Send Instructions</AppButton>
      </div>
    </form>
  </AppModal>
</template>

<style scoped>
.reset-copy {
  margin: 0;
  color: var(--text-muted);
  line-height: 1.5;
}

.reset-error {
  margin: 0;
  font-size: 0.75rem;
  font-weight: 700;
  color: var(--danger);
}

.reset-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.625rem;
}
</style>
