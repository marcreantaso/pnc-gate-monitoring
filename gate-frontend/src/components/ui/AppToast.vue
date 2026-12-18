<script setup>
import { useToast } from '@/composables/useToast'

const { toast, dismissToast } = useToast()
</script>

<template>
  <Transition name="toast-fade">
    <div v-if="toast.visible" class="app-toast card" role="status" aria-live="polite">
      <span class="app-toast__dot" :class="`app-toast__dot--${toast.tone}`" aria-hidden="true" />
      <span class="app-toast__msg">{{ toast.message }}</span>
      <button type="button" class="app-toast__close" aria-label="Dismiss" @click="dismissToast">
        ✕
      </button>
    </div>
  </Transition>
</template>

<style scoped>
.app-toast {
  position: fixed;
  bottom: 1.25rem;
  right: 1.25rem;
  z-index: 70;
  padding: 0.75rem 1rem;
  border-color: var(--brand-500);
  box-shadow: var(--shadow-md);
  display: flex;
  align-items: center;
  gap: 0.625rem;
  font-size: 0.875rem;
  font-weight: 600;
  max-width: min(92vw, 420px);
}

.app-toast__dot {
  width: 0.625rem;
  height: 0.625rem;
  border-radius: 9999px;
  flex-shrink: 0;
}

.app-toast__dot--success {
  background: var(--success);
}

.app-toast__dot--warning {
  background: var(--warning);
}

.app-toast__dot--danger {
  background: var(--danger);
}

.app-toast__dot--info {
  background: var(--info);
}

.app-toast__close {
  background: transparent;
  border: 0;
  color: var(--text-muted);
  cursor: pointer;
  padding: 0.1rem 0.25rem;
  font-size: 0.75rem;
}

.toast-fade-enter-active,
.toast-fade-leave-active {
  transition:
    opacity 150ms ease,
    transform 150ms ease;
}

.toast-fade-enter-from,
.toast-fade-leave-to {
  opacity: 0;
  transform: translateY(8px);
}
</style>
