<script setup lang="ts">
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import HeroPanel from '../../components/auth/HeroPanel.vue';
import BaseButton from '../../components/ui/BaseButton.vue';
import BaseInput from '../../components/ui/BaseInput.vue';
import ThemeToggle from '../../components/ui/ThemeToggle.vue';
import { useTheme } from '../../composables/useTheme';
import AuthLayout from '../../layouts/AuthLayout.vue';
import { useAuthStore } from '../../stores/auth';

const auth = useAuthStore();
const router = useRouter();
const { resolvedTheme } = useTheme();
const base = import.meta.env.BASE_URL;

const idNumber = ref('');
const password = ref('');

async function submit() {
  const ok = await auth.login(idNumber.value.trim(), password.value);
  if (ok) {
    await router.push('/dashboard');
  }
}
</script>

<template>
  <AuthLayout>
    <template #hero>
      <HeroPanel />
    </template>

    <template #corner>
      <ThemeToggle :show-label="false" class="absolute right-4 top-4 h-7! w-7!" />
    </template>

    <form class="flex flex-col" @submit.prevent="submit">
      <div class="mx-auto mb-5 w-full max-w-[320px] rounded-lg border border-[var(--border)] bg-[var(--logo-surface)] px-4 py-3">
        <img
          :src="`${base}${resolvedTheme === 'light' ? 'images/uc-logo-light.png' : 'images/uc-logo.png'}`"
          alt="University of Cabuyao"
          class="w-full h-auto object-contain"
        />
      </div>

      <div class="mb-4 text-center">
        <p class="text-[21px] font-semibold leading-tight tracking-wide text-[var(--text)] whitespace-nowrap">
          <span class="font-serif italic font-black tracking-normal text-[var(--brand-300)]" style="font-family: 'Times New Roman', Times, serif;">𝑷𝒏𝑪𝑮𝑨</span>
          <span class="mx-1.5 font-normal text-[var(--text-muted)]">-</span>
          <span>PnC Gate Access</span>
        </p>
        <p class="mt-1 text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--brand-500)]">
          ENTRY AND EXIT MONITORING
        </p>
      </div>

      <div class="mb-[10px] inline-flex items-center self-center rounded-full border border-[var(--pill-border)] bg-[var(--pill-bg)] px-4 py-1.5 text-[18px] font-semibold uppercase text-[var(--pill-text)]">
        ADMIN LOGIN
      </div>

      <p class="mb-[20px] text-center text-[14px] text-[var(--text)]">
        Sign in with your admin account.
      </p>

      <div class="mb-[14px] flex flex-col gap-[16px]">
        <BaseInput
          v-model="idNumber"
          label="ID Number"
          type="text"
          autocomplete="username"
        />
        <BaseInput
          v-model="password"
          label="Password"
          type="password"
          autocomplete="current-password"
          :error="auth.error"
        />
      </div>

      <div class="mb-[28px] text-right">
        <a href="mailto:mis@pnc.edu.ph" class="text-[13px] text-[var(--link)] hover:underline">
          Having problem logging in?
        </a>
      </div>

      <div class="flex">
        <BaseButton type="submit" :disabled="auth.loading" class="w-full!">
          {{ auth.loading ? 'SIGNING IN' : 'LOGIN' }}
        </BaseButton>
      </div>
    </form>
  </AuthLayout>
</template>
