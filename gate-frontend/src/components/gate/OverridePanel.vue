<script setup lang="ts">
import { computed, ref } from 'vue';
import { extractApiError, gateApi } from '../../services/api';
import { useAuthStore } from '../../stores/auth';
import type { GateRecord, PersonRecord } from '../../types';

const props = defineProps<{
  gates: GateRecord[];
  users: PersonRecord[];
  gateId: number;
  direction: 'IN' | 'OUT';
}>();

const emit = defineEmits<{ completed: [] }>();

const auth = useAuthStore();
const open = ref(false);
const subjectId = ref(0);
const approverId = ref(0);
const reason = ref('');
const approverPassword = ref('');
const busy = ref(false);
const error = ref('');
const done = ref(false);

const approvers = computed(() => props.users.filter((u) => u.role === 'admin' && u.id !== auth.user?.id));

async function submit() {
  if (!subjectId.value || !approverId.value || reason.value.trim().length < 10 || !approverPassword.value) {
    error.value = 'Subject, approver, reason (10+ characters) and approver password are required.';
    return;
  }
  busy.value = true;
  error.value = '';
  try {
    await gateApi.overrideGate({
      gateId: props.gateId,
      direction: props.direction,
      userId: subjectId.value,
      reason: reason.value.trim(),
      approverId: approverId.value,
      approverPassword: approverPassword.value,
    });
    done.value = true;
    approverPassword.value = '';
    emit('completed');
  } catch (err) {
    error.value = extractApiError(err, 'Override failed.');
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-4 space-y-3">
    <button type="button" class="text-xs font-bold uppercase text-[var(--warning)] cursor-pointer" @click="open = !open">
      {{ open ? 'Hide Override' : 'Override (Approver Required)' }}
    </button>
    <form v-if="open" class="space-y-3" @submit.prevent="submit">
      <p class="text-xs text-[var(--text-muted)]">Gate: {{ gates.find((g) => g.id === gateId)?.name ?? gateId }} · Direction: {{ direction }}</p>
      <select v-model.number="subjectId" class="w-full rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)] focus:border-[var(--brand-500)]" required>
        <option :value="0">Select person</option>
        <option v-for="u in users" :key="u.id" :value="u.id">{{ u.fullName }} ({{ u.displayId }})</option>
      </select>
      <input v-model="reason" placeholder="Reason (required)" class="w-full rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)] focus:border-[var(--brand-500)]" required />
      <select v-model.number="approverId" class="w-full rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)] focus:border-[var(--brand-500)]" required>
        <option :value="0">Select approver (different admin)</option>
        <option v-for="u in approvers" :key="u.id" :value="u.id">{{ u.fullName }} ({{ u.displayId }})</option>
      </select>
      <input v-model="approverPassword" type="password" placeholder="Approver password" autocomplete="current-password" class="w-full rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)] focus:border-[var(--brand-500)]" required />
      <p v-if="error" class="text-xs font-semibold text-[var(--danger)]">{{ error }}</p>
      <p v-if="done" class="text-xs font-semibold text-[var(--success)]">Override granted and logged.</p>
      <button type="submit" :disabled="busy" class="rounded-lg bg-[var(--warning)] px-4 py-2 text-xs font-bold uppercase text-[var(--on-brand)] cursor-pointer disabled:opacity-50">
        {{ busy ? '…' : 'Grant Override' }}
      </button>
    </form>
  </div>
</template>
