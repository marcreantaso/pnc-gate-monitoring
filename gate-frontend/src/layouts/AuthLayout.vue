<script setup>
import loginBackdrop from '@/assets/Login_Picture.png'
import ThemeToggle from '@/components/ui/ThemeToggle.vue'
</script>

<template>
  <div class="auth-shell">
    <div
      class="auth-shell__backdrop"
      :style="{ backgroundImage: `url(${loginBackdrop})` }"
      aria-hidden="true"
    />
    <div class="auth-shell__overlay" aria-hidden="true" />

    <div class="auth-theme-wrap">
      <ThemeToggle :show-label="true" />
    </div>

    <div class="auth-shell__content">
      <RouterView />
    </div>
  </div>
</template>

<style scoped>
.auth-shell {
  position: relative;
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1.5rem;
  background-color: var(--bg);
  overflow: hidden;
}

.auth-shell__backdrop {
  position: absolute;
  inset: 0;
  background-size: cover;
  background-position: center;
  opacity: 0.16;
  pointer-events: none;
}

.auth-shell__overlay {
  position: absolute;
  inset: 0;
  background: radial-gradient(circle at center, transparent 15%, var(--bg) 85%);
  pointer-events: none;
}

.auth-theme-wrap {
  position: fixed;
  top: 1rem;
  right: 1rem;
  z-index: 20;
}

.auth-shell__content {
  position: relative;
  z-index: 10;
  width: 100%;
  display: flex;
  justify-content: center;
}
</style>
