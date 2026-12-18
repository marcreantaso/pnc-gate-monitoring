import { ref } from 'vue'

const toast = ref({
  visible: false,
  message: '',
  tone: 'success',
})

let hideTimer = null

export function useToast() {
  function showToast(message, tone = 'success') {
    toast.value = { visible: true, message, tone }
    if (hideTimer) clearTimeout(hideTimer)
    hideTimer = setTimeout(() => {
      toast.value.visible = false
    }, 2800)
  }

  function dismissToast() {
    if (hideTimer) clearTimeout(hideTimer)
    toast.value.visible = false
  }

  return {
    toast,
    showToast,
    dismissToast,
  }
}
