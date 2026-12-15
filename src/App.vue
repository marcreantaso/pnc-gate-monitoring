<script setup lang="ts">
import { useGateApp } from './composables/useGateApp';
import EnrollmentView from './components/EnrollmentView.vue';
import GateTerminalView from './components/GateTerminalView.vue';
import LoginView from './components/LoginView.vue';
import MonitoringView from './components/MonitoringView.vue';
import PinnaCleWordmark from './components/PinnaCleWordmark.vue';
import type { AppTab } from './types';

const {
  authUser,
  activeTab,
  loginError,
  loading,
  insideCount,
  entriesToday,
  exitsToday,
  gates,
  logs,
  users,
  login,
  logout,
  refreshMonitoring,
  createUser,
  issueCredential,
  toggleCredential,
  enrollFace,
  exportLogsCsv,
} = useGateApp();

const tabs: { id: AppTab; label: string }[] = [
  { id: 'monitoring', label: 'Monitoring' },
  { id: 'enrollment', label: 'Enrollment' },
  { id: 'terminal', label: 'Gate Terminal' },
];
</script>

<template>
  <LoginView v-if="!authUser" :loading="loading" :error="loginError" @submit="login" />

  <div v-else class="min-h-screen flex flex-col bg-[var(--bg)] text-[var(--text)]">
    <header class="h-[60px] border-b border-[var(--border)] bg-[var(--surface)] px-4 sm:px-6 flex items-center justify-between gap-4">
      <div class="flex items-center gap-6 min-w-0">
        <PinnaCleWordmark size="md" />
        <div class="hidden sm:flex items-center gap-2.5 text-sm min-w-0">
          <span class="font-mono-tabular font-bold text-[var(--text)]">{{ authUser.displayId }}</span>
          <span class="text-[var(--text-muted)]">|</span>
          <span class="font-bold uppercase text-[var(--brand-500)] truncate">{{ authUser.fullName }}</span>
        </div>
      </div>

      <nav class="flex items-center gap-1">
        <button
          v-for="t in tabs"
          :key="t.id"
          type="button"
          :class="[
            'rounded-lg px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap',
            activeTab === t.id ? 'bg-[var(--brand-500)] text-[var(--text)]' : 'text-[var(--text-muted)] hover:text-[var(--text)]',
          ]"
          @click="activeTab = t.id"
        >
          {{ t.label }}
        </button>
        <button
          type="button"
          class="ml-2 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-xs font-semibold text-[var(--text)] cursor-pointer whitespace-nowrap"
          @click="logout"
        >
          Sign Out
        </button>
      </nav>
    </header>

    <main class="flex-1 max-w-6xl w-full mx-auto p-4 sm:p-6">
      <MonitoringView
        v-if="activeTab === 'monitoring'"
        :inside-count="insideCount"
        :entries-today="entriesToday"
        :exits-today="exitsToday"
        :gates="gates"
        :logs="logs"
        @export-csv="exportLogsCsv"
      />
      <EnrollmentView
        v-else-if="activeTab === 'enrollment'"
        :users="users"
        @create-user="createUser"
        @issue-credential="issueCredential"
        @toggle-credential="toggleCredential"
        @enroll-face="enrollFace"
      />
      <GateTerminalView
        v-else
        :gates="gates"
        @committed="refreshMonitoring"
      />
    </main>
  </div>
</template>
