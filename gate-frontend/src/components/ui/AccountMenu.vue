<script setup>
import { onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'

defineProps({
  fullName: {
    type: String,
    required: true,
  },
  displayId: {
    type: String,
    required: true,
  },
  subtitle: {
    type: String,
    default: '',
  },
  roleLabel: {
    type: String,
    default: '',
  },
})

const emit = defineEmits(['sign-out'])

const route = useRoute()
const open = ref(false)
const rootRef = ref(null)

watch(
  () => route.fullPath,
  () => {
    open.value = false
  },
)

function handleOutsideClick(event) {
  if (rootRef.value && !rootRef.value.contains(event.target)) {
    open.value = false
  }
}

function handleEscape(event) {
  if (event.key === 'Escape') {
    open.value = false
  }
}

onMounted(() => {
  document.addEventListener('click', handleOutsideClick)
  document.addEventListener('keydown', handleEscape)
})

onUnmounted(() => {
  document.removeEventListener('click', handleOutsideClick)
  document.removeEventListener('keydown', handleEscape)
})

function onSignOut() {
  open.value = false
  emit('sign-out')
}
</script>

<template>
  <div ref="rootRef" class="account-menu">
    <button
      type="button"
      aria-label="Account menu"
      :aria-expanded="open"
      class="account-trigger"
      @click="open = !open"
    >
      <svg viewBox="0 0 24 24" class="account-trigger__icon" fill="currentColor" aria-hidden="true">
        <path
          d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2Zm0 4a3.2 3.2 0 1 1-3.2 3.2A3.2 3.2 0 0 1 12 6Zm0 14a7.6 7.6 0 0 1-5.6-2.45 4.85 4.85 0 0 1 11.2 0A7.6 7.6 0 0 1 12 20Z"
        />
      </svg>
    </button>

    <div v-if="open" class="account-dropdown" role="menu">
      <div class="account-dropdown__meta">
        <p class="account-dropdown__name">{{ fullName }}</p>
        <p class="account-dropdown__sub font-mono-tabular">
          {{ displayId }}<template v-if="subtitle"> · {{ subtitle }}</template>
        </p>
        <p v-if="roleLabel" class="account-dropdown__role">{{ roleLabel }}</p>
      </div>
      <div class="account-dropdown__actions">
        <button type="button" class="account-dropdown__signout" role="menuitem" @click="onSignOut">
          Sign Out
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.account-menu {
  position: relative;
}

.account-trigger {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2.25rem;
  height: 2.25rem;
  border: 0;
  border-radius: 9999px;
  background: transparent;
  color: var(--brand-500);
  cursor: pointer;
  transition:
    background-color 150ms ease,
    color 150ms ease;
}

.account-trigger:hover {
  background: var(--surface-2);
  color: var(--brand-300);
}

.account-trigger__icon {
  width: 1.25rem;
  height: 1.25rem;
}

.account-dropdown {
  position: absolute;
  right: 0;
  top: calc(100% + 0.5rem);
  z-index: 40;
  width: 15rem;
  border-radius: var(--radius-card);
  border: 1px solid var(--border);
  background: var(--surface);
  padding: 0.75rem;
  box-shadow: var(--shadow-md);
  display: flex;
  flex-direction: column;
  gap: 0.625rem;
}

.account-dropdown__meta {
  min-width: 0;
}

.account-dropdown__name {
  margin: 0;
  font-size: 0.875rem;
  font-weight: 700;
  color: var(--text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.account-dropdown__sub {
  margin: 0.15rem 0 0;
  font-size: 0.75rem;
  color: var(--text-muted);
}

.account-dropdown__role {
  margin: 0.25rem 0 0;
  font-size: 0.6875rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--brand-300);
}

.account-dropdown__actions {
  border-top: 1px solid var(--border);
  padding-top: 0.5rem;
}

.account-dropdown__signout {
  width: 100%;
  border: 0;
  border-radius: 0.5rem;
  background: transparent;
  padding: 0.5rem 0.75rem;
  text-align: left;
  font-size: 0.75rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--danger);
  cursor: pointer;
  transition: background-color 150ms ease;
}

.account-dropdown__signout:hover {
  background: var(--surface-2);
}
</style>
