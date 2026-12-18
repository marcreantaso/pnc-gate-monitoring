import { computed, ref, watchEffect } from 'vue'
import { loadState, saveState } from '@/services/storageService'

const storedTheme = loadState('theme', 'auto')
const mode = ref(['auto', 'light', 'dark'].includes(storedTheme) ? storedTheme : 'auto')
const systemDark = ref(
  typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-color-scheme: dark)').matches
    : true,
)

let listenerBound = false

function initThemeListener() {
  if (typeof window === 'undefined' || listenerBound) return
  if (typeof window.matchMedia === 'function') {
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    systemDark.value = mq.matches
    mq.addEventListener('change', (event) => {
      systemDark.value = event.matches
    })
    listenerBound = true
  }
}

export function useTheme() {
  initThemeListener()

  const resolvedTheme = computed(() => {
    if (mode.value === 'auto') {
      return systemDark.value ? 'dark' : 'light'
    }
    return mode.value
  })

  watchEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-theme', resolvedTheme.value)
    }
  })

  function setTheme(nextTheme) {
    mode.value = ['auto', 'light', 'dark'].includes(nextTheme) ? nextTheme : 'dark'
    saveState('theme', mode.value)
  }

  function toggleTheme() {
    setTheme(resolvedTheme.value === 'dark' ? 'light' : 'dark')
  }

  function cycleTheme() {
    if (mode.value === 'auto') setTheme('light')
    else if (mode.value === 'light') setTheme('dark')
    else setTheme('auto')
  }

  return {
    mode,
    theme: resolvedTheme,
    resolvedTheme,
    setTheme,
    toggleTheme,
    cycleTheme,
  }
}
