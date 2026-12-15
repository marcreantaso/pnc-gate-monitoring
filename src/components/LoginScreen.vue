<script setup lang="ts">
import { ref } from 'vue';
import { ASSETS, type DemoAccount, type RoleName } from '../types';
import PinnaCleWordmark from './PinnaCleWordmark.vue';

const props = withDefaults(
  defineProps<{
    accounts: DemoAccount[];
    isDark: boolean;
    authLoading?: boolean;
    authError?: string;
  }>(),
  {
    authLoading: false,
    authError: '',
  }
);

const emit = defineEmits<{
  toggleTheme: [];
  login: [account: DemoAccount];
  openTerminal: [];
  googleSignIn: [];
}>();

const idNumber = ref('ADMIN001');
const password = ref('Password123!');
const error = ref('');
const showHelp = ref(false);
const roles: RoleName[] = ['admin', 'guard', 'registrar', 'student'];

const handleSubmit = () => {
  error.value = '';
  const query = idNumber.value.trim().toLowerCase();
  const matched = props.accounts.find(
    (a) => a.displayId.toLowerCase() === query || a.email.toLowerCase() === query
  );
  if (!matched) {
    error.value = 'ID number or email was not found.';
    return;
  }
  if (matched.status !== 'active') {
    error.value = `Account is currently ${matched.status}. Contact Campus Security.`;
    return;
  }
  emit('login', matched);
};

const quickLoginRole = (role: RoleName) => {
  const account = props.accounts.find((a) => a.role === role && a.status === 'active');
  if (account) emit('login', account);
};
</script>

<template>
  <div class="min-h-screen w-full grid grid-cols-1 lg:grid-cols-12 bg-[var(--bg)] text-[var(--text)]">
    <!-- Left 60% Campus Architectural Visual with Emerald Gradient Overlay -->
    <div class="relative hidden lg:flex lg:col-span-7 overflow-hidden items-end p-12 bg-[var(--brand-900)]">
      <img
        :src="ASSETS.campusBackdrop"
        alt="University of Cabuyao campus building facade"
        referrerPolicy="no-referrer"
        class="absolute inset-0 h-full w-full object-cover"
      />
      <div
        class="absolute inset-0"
        style="background: linear-gradient(135deg, rgba(11,138,87,0.72) 0%, rgba(4,48,31,0.88) 70%, rgba(5,46,26,0.94) 100%)"
      />
      <svg
        class="absolute inset-0 h-full w-full opacity-25 pointer-events-none"
        viewBox="0 0 800 600"
        fill="none"
        aria-hidden="true"
      >
        <polygon points="480,0 800,0 640,300" stroke="#5fc796" stroke-width="1.5" />
        <polygon points="300,120 620,60 440,390" stroke="#5fc796" stroke-width="1" />
        <circle cx="160" cy="140" r="3" fill="#5fc796" />
        <circle cx="230" cy="210" r="2" fill="#5fc796" />
        <circle cx="420" cy="110" r="3" fill="#5fc796" />
        <circle cx="540" cy="270" r="2.5" fill="#5fc796" />
        <circle cx="190" cy="390" r="2" fill="#5fc796" />
      </svg>

      <div class="relative z-10 max-w-xl space-y-4">
        <div class="flex items-center gap-4">
          <div class="h-16 w-16 rounded-full bg-white p-1 shadow-lg ring-2 ring-white/30 shrink-0 overflow-hidden">
            <img
              :src="ASSETS.universityCrest"
              alt="University of Cabuyao official seal"
              referrerPolicy="no-referrer"
              class="h-full w-full object-contain"
            />
          </div>
          <div>
            <p class="text-xs font-bold uppercase tracking-[0.22em] text-[var(--brand-300)]">
              University of Cabuyao
            </p>
            <p class="text-sm font-semibold text-white/90 tracking-wider uppercase">
              Pamantasan ng Cabuyao
            </p>
          </div>
        </div>
        <h2 class="text-3xl font-extrabold leading-tight text-white text-balance">
          Campus Gate Access &amp; Monitoring System
        </h2>
        <p class="text-sm text-white/80 leading-relaxed max-w-md">
          Multi-factor Barcode, RFID, and QR credential verification paired with 1:1 facial matching and real-time gate telemetry.
        </p>
      </div>
    </div>

    <!-- Right 40% PinnaCle Login Panel -->
    <div class="lg:col-span-5 flex items-center justify-center p-6 sm:p-10 bg-[var(--bg)]">
      <div class="w-full max-w-sm space-y-5 text-center">
        <div class="space-y-2">
          <div class="rounded-[var(--radius-card)] overflow-hidden border border-[var(--border)] bg-white shadow-sm">
            <img
              :src="ASSETS.universityBanner"
              alt="University of Cabuyao — Pamantasan ng Cabuyao"
              referrerPolicy="no-referrer"
              class="w-full h-auto object-contain block"
            />
          </div>

          <div class="pt-1 flex items-center justify-center gap-2.5">
            <div class="h-9 w-9 rounded-full bg-white p-0.5 border border-[var(--border)] shrink-0 overflow-hidden lg:hidden">
              <img
                :src="ASSETS.universityCrest"
                alt="University of Cabuyao official seal"
                referrerPolicy="no-referrer"
                class="h-full w-full object-contain"
              />
            </div>
            <div class="text-center flex flex-col items-center">
              <PinnaCleWordmark size="lg" />
              <p class="mt-1 text-[11px] font-bold uppercase tracking-[0.2em] text-[var(--brand-500)]">
                Gate Access &amp; Monitoring
              </p>
            </div>
          </div>
        </div>

        <div class="rounded-full border border-[var(--brand-500)] bg-[var(--brand-900)] py-2.5 px-6">
          <span class="text-xs font-bold uppercase tracking-[0.2em] text-[var(--brand-300)]">
            Campus Access Login
          </span>
        </div>

        <p class="text-sm text-[var(--text)]">
          Login using your <span class="font-bold">campus</span> account.
        </p>

        <form class="space-y-3 text-left" @submit.prevent="handleSubmit">
          <input
            v-model="idNumber"
            type="text"
            placeholder="Student / Employee ID or Email"
            aria-label="ID Number or Email"
            class="w-full rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-4 py-3 text-sm text-[var(--text)] placeholder:text-[var(--text-muted)] focus:border-[var(--brand-500)] focus:outline-none"
            required
          />
          <input
            v-model="password"
            type="password"
            placeholder="Password"
            aria-label="Password"
            class="w-full rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-4 py-3 text-sm text-[var(--text)] placeholder:text-[var(--text-muted)] focus:border-[var(--brand-500)] focus:outline-none"
            required
          />

          <p v-if="error" class="text-xs font-semibold text-[var(--danger)]">{{ error }}</p>

          <div class="text-right">
            <button
              type="button"
              class="text-xs text-[var(--link)] hover:underline cursor-pointer"
              @click="showHelp = !showHelp"
            >
              Having problem logging in?
            </button>
          </div>

          <div
            v-if="showHelp"
            class="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface)] p-3 text-xs text-[var(--text-muted)]"
          >
            Enter any demo ID (<span class="font-mono-tabular text-[var(--text)]">ADMIN001</span>,
            <span class="font-mono-tabular text-[var(--text)]">GRD001</span>,
            <span class="font-mono-tabular text-[var(--text)]">REG001</span>,
            <span class="font-mono-tabular text-[var(--text)]">2302510</span>) or choose a role shortcut below.
          </div>

          <div class="pt-2 flex items-center justify-between">
            <button
              type="submit"
              class="rounded-full bg-[var(--brand-500)] hover:bg-[var(--brand-600)] px-8 py-2.5 text-xs font-bold uppercase tracking-[0.22em] text-white transition-colors cursor-pointer"
            >
              Login
            </button>
            <button
              type="button"
              :aria-label="isDark ? 'Switch to light mode' : 'Switch to dark mode'"
              class="p-2 rounded-full hover:bg-[var(--surface-2)] text-[var(--text)] transition-colors cursor-pointer"
              @click="emit('toggleTheme')"
            >
              <svg class="h-5 w-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M12 2a10 10 0 1 0 0 20V2zm0-2a12 12 0 1 1 0 24A12 12 0 0 1 12 0z" />
              </svg>
            </button>
          </div>
        </form>

        <div class="border-t border-[var(--border)] pt-4 space-y-2.5">
          <button
            type="button"
            :disabled="authLoading"
            class="w-full flex items-center justify-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface-2)] hover:bg-[var(--surface)] py-2.5 px-4 text-xs font-bold text-[var(--text)] transition-colors cursor-pointer disabled:opacity-50"
            @click="emit('googleSignIn')"
          >
            <span>{{ authLoading ? 'Connecting Google Account...' : 'Sign in with Google (Cloud Sync)' }}</span>
          </button>
          <p v-if="authError" class="text-xs font-semibold text-[var(--danger)]">{{ authError }}</p>
          <p class="text-xs text-[var(--text-muted)]">Quick Role Preview</p>
          <div class="grid grid-cols-2 gap-2">
            <button
              v-for="role in roles"
              :key="role"
              type="button"
              class="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-2)] px-3 py-2 text-xs font-semibold capitalize text-[var(--text)] transition-colors cursor-pointer"
              @click="quickLoginRole(role)"
            >
              Enter as {{ role }}
            </button>
          </div>
          <button
            type="button"
            class="w-full rounded-full border border-[var(--brand-500)] bg-[var(--surface)] hover:bg-[var(--brand-900)] py-2 text-xs font-bold text-[var(--brand-300)] transition-colors cursor-pointer"
            @click="emit('openTerminal')"
          >
            Launch Full-Screen Gate Terminal Kiosk
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
