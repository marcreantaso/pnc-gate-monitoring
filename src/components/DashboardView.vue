<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  type AccessLogRecord,
  ASSETS,
  type DemoAccount,
  HOURLY_BASELINE,
  type NavSection,
} from '../types';

const props = defineProps<{
  currentUser: DemoAccount;
  insideCount: number;
  todayEntries: number;
  todayDenied: number;
  openAlertsCount: number;
  logs: AccessLogRecord[];
}>();

const emit = defineEmits<{
  navigate: [section: NavSection];
  openTerminal: [];
  simulateLiveScan: [];
}>();

const hoveredHour = ref<string | null>(null);
const maxHourCount = computed(() => Math.max(...HOURLY_BASELINE.map((h) => h.count), 1));
</script>

<template>
  <div class="space-y-6">
    <!-- PinnaCle Hero Welcome Banner -->
    <section class="relative overflow-hidden rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--brand-900)] p-6 sm:p-8">
      <img
        :src="ASSETS.campusBackdrop"
        alt="University campus building"
        referrerPolicy="no-referrer"
        class="absolute inset-0 h-full w-full object-cover opacity-35"
      />
      <div
        class="absolute inset-0"
        style="background: linear-gradient(120deg, rgba(11,138,87,0.88) 0%, rgba(4,48,31,0.92) 75%)"
      />
      <div class="relative z-10 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div class="space-y-1">
          <p class="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--brand-300)]">
            Welcome, {{ currentUser.firstName }}
          </p>
          <h1 class="text-2xl sm:text-3xl font-extrabold text-white text-balance">
            Welcome to PinnaCle Gate
          </h1>
          <p class="text-sm text-white/85">
            University of Cabuyao Campus Gate Access &amp; Monitoring System
          </p>
        </div>
        <div class="flex flex-wrap gap-2 shrink-0">
          <button
            type="button"
            class="rounded-full bg-white px-5 py-2 text-xs font-bold text-[#04301f] hover:opacity-95 transition-opacity whitespace-nowrap cursor-pointer"
            @click="emit('navigate', 'alerts')"
          >
            View today's alerts ({{ openAlertsCount }})
          </button>
          <button
            type="button"
            class="rounded-full border border-white/50 bg-black/25 px-5 py-2 text-xs font-bold text-white hover:bg-black/40 transition-colors whitespace-nowrap cursor-pointer"
            @click="emit('openTerminal')"
          >
            Open Gate Terminal
          </button>
        </div>
      </div>
    </section>

    <!-- 4 KPI Stat Cards -->
    <section class="grid grid-cols-2 lg:grid-cols-4 gap-4">
      <div class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5">
        <p class="text-xs font-medium text-[var(--text-muted)]">Inside Campus</p>
        <p class="mt-2 text-3xl font-extrabold tabular-nums text-[var(--success)]">
          {{ insideCount.toLocaleString() }}
        </p>
      </div>
      <div class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5">
        <p class="text-xs font-medium text-[var(--text-muted)]">Today Entries</p>
        <p class="mt-2 text-3xl font-extrabold tabular-nums text-[var(--text)]">
          {{ todayEntries.toLocaleString() }}
        </p>
      </div>
      <div class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5">
        <p class="text-xs font-medium text-[var(--text-muted)]">Denied Today</p>
        <p class="mt-2 text-3xl font-extrabold tabular-nums text-[var(--danger)]">
          {{ todayDenied }}
        </p>
      </div>
      <div class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5">
        <p class="text-xs font-medium text-[var(--text-muted)]">Open Alerts</p>
        <p class="mt-2 text-3xl font-extrabold tabular-nums text-[var(--warning)]">
          {{ openAlertsCount }}
        </p>
      </div>
    </section>

    <!-- Entries Per Hour Chart -->
    <section class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5">
      <div class="mb-5 flex items-center justify-between gap-4">
        <div>
          <h2 class="text-base font-bold text-[var(--brand-300)]">Entries Per Hour</h2>
          <p class="text-xs text-[var(--text-muted)]">
            Campus gate entry volume from 06:00 to 17:00
          </p>
        </div>
        <span v-if="hoveredHour" class="font-mono-tabular text-xs font-semibold text-[var(--brand-300)]">
          {{ hoveredHour }}
        </span>
      </div>

      <div class="h-48 flex items-end gap-2 sm:gap-3 pt-4 border-b border-[var(--border)] pb-2">
        <div
          v-for="point in HOURLY_BASELINE"
          :key="point.hour"
          class="flex-1 flex flex-col items-center justify-end h-full gap-1.5 group cursor-pointer"
          @mouseenter="hoveredHour = `${point.hour} · ${point.count} entries`"
          @mouseleave="hoveredHour = null"
        >
          <span class="font-mono-tabular text-[10px] text-[var(--text-muted)] opacity-0 group-hover:opacity-100 transition-opacity">
            {{ point.count }}
          </span>
          <div
            class="w-full rounded-t-md bg-[var(--brand-500)] group-hover:bg-[var(--brand-300)] transition-colors"
            :style="{ height: `${Math.max(8, Math.round((point.count / maxHourCount) * 100))}%` }"
          />
        </div>
      </div>
      <div class="mt-2 flex justify-between gap-2 text-[10px] font-mono-tabular text-[var(--text-muted)]">
        <span v-for="point in HOURLY_BASELINE" :key="point.hour" class="flex-1 text-center truncate">
          {{ point.hour.slice(0, 2) }}h
        </span>
      </div>
    </section>

    <!-- Live Access Feed -->
    <section class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5">
      <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 class="text-base font-bold text-[var(--brand-300)]">Live Access Feed</h2>
          <p class="text-xs text-[var(--text-muted)]">
            Real-time event feed across Main Gate &amp; Back Gate
          </p>
        </div>
        <div class="flex items-center gap-3">
          <button
            type="button"
            class="rounded-full border border-[var(--brand-500)] bg-[var(--brand-900)] px-4 py-1.5 text-xs font-bold text-[var(--brand-300)] hover:opacity-90 cursor-pointer"
            @click="emit('simulateLiveScan')"
          >
            Simulate Live Scan
          </button>
          <button
            type="button"
            class="text-xs font-semibold text-[var(--link)] hover:underline cursor-pointer"
            @click="emit('navigate', 'live-monitor')"
          >
            Full Monitor
          </button>
        </div>
      </div>

      <div class="overflow-x-auto">
        <table class="w-full text-left text-sm border-collapse">
          <thead class="border-b border-[var(--border)] text-xs uppercase text-[var(--text-muted)]">
            <tr>
              <th class="py-2.5 pr-4">Time</th>
              <th class="py-2.5 pr-4">Person</th>
              <th class="py-2.5 pr-4">Gate</th>
              <th class="py-2.5 pr-4">Method</th>
              <th class="py-2.5 pr-4 text-right">Score</th>
              <th class="py-2.5 text-right">Decision</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="log in logs.slice(0, 7)"
              :key="log.id"
              :class="['border-b border-[var(--border)] last:border-none', log.decision === 'DENIED' ? 'bg-[var(--danger)]/10' : '']"
            >
              <td class="py-3 pr-4 font-mono-tabular text-xs text-[var(--text-muted)] whitespace-nowrap">
                {{ log.scannedAt }}
              </td>
              <td class="py-3 pr-4">
                <p class="font-semibold text-[var(--text)]">{{ log.personName }}</p>
                <p class="text-xs text-[var(--text-muted)] font-mono-tabular">
                  {{ log.displayId }} · {{ log.department }}
                </p>
              </td>
              <td class="py-3 pr-4 text-xs text-[var(--text)] whitespace-nowrap">
                {{ log.gateName }} · {{ log.direction }}
              </td>
              <td class="py-3 pr-4 font-mono-tabular text-xs text-[var(--text-muted)]">
                {{ log.credentialType }}
              </td>
              <td class="py-3 pr-4 text-right font-mono-tabular text-xs text-[var(--text-muted)]">
                {{ log.faceScore !== null ? log.faceScore.toFixed(4) : '—' }}
              </td>
              <td class="py-3 text-right">
                <span
                  :class="[
                    'text-xs font-bold uppercase',
                    log.decision === 'GRANTED'
                      ? 'text-[var(--success)]'
                      : log.decision === 'OVERRIDE'
                        ? 'text-[var(--brand-300)]'
                        : 'text-[var(--danger)]',
                  ]"
                >
                  {{ log.decision }}
                </span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </div>
</template>
