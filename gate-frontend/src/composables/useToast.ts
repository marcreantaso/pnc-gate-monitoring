import { ref } from 'vue';

export interface Toast {
  id: number;
  message: string;
  variant: 'success' | 'error';
}

const toasts = ref<Toast[]>([]);
let nextId = 1;

export function useToast() {
  function dismiss(id: number) {
    toasts.value = toasts.value.filter((t) => t.id !== id);
  }

  function push(message: string, variant: Toast['variant'] = 'success') {
    const id = nextId++;
    toasts.value = [...toasts.value.slice(-3), { id, message, variant }];
    window.setTimeout(() => dismiss(id), 3200);
  }

  return { toasts, push, dismiss };
}
