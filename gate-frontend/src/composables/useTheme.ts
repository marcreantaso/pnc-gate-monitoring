import { computed, ref, watchEffect } from 'vue';

export type ThemeMode = 'auto' | 'light' | 'dark';

const mode = ref<ThemeMode>('auto');
const systemDark = ref(
  typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-color-scheme: dark)').matches
    : true
);

let listenerBound = false;

export function initTheme(): void {
  if (typeof window === 'undefined') return;
  if (!listenerBound && typeof window.matchMedia === 'function') {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    systemDark.value = mq.matches;
    mq.addEventListener('change', (event) => {
      systemDark.value = event.matches;
    });
    listenerBound = true;
  }
}

export function useTheme() {
  initTheme();

  const resolvedTheme = computed<'light' | 'dark'>(() => {
    if (mode.value === 'auto') {
      return systemDark.value ? 'dark' : 'light';
    }
    return mode.value;
  });

  watchEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-theme', resolvedTheme.value);
    }
  });

  function cycleTheme(): void {
    if (mode.value === 'auto') mode.value = 'light';
    else if (mode.value === 'light') mode.value = 'dark';
    else mode.value = 'auto';
  }

  return { mode, resolvedTheme, cycleTheme };
}
