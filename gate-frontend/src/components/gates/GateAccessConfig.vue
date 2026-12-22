<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { extractApiError, gateApi } from '../../services/api';
import type { AccessScheduleRecord } from '../../types';

const props = defineProps<{ gateId: number }>();

const schedules = ref<AccessScheduleRecord[]>([]);
const userType = ref('student');
const enabled = ref(true);
const requireFace = ref(true);
const livenessRequired = ref(false);
const dayOfWeek = ref(1);
const startTime = ref('07:00:00');
const endTime = ref('18:00:00');
const busy = ref(false);
const error = ref('');
const saved = ref(false);

const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

async function load() {
  try {
    schedules.value = await gateApi.getGateSchedules(props.gateId);
    const factors = await gateApi.getGateFactors(props.gateId);
    const current = factors.find((f) => f.user_type === userType.value);
    if (current) {
      enabled.value = current.enabled;
      requireFace.value = current.require_face;
      livenessRequired.value = current.liveness_required;
    }
  } catch (err) {
    error.value = extractApiError(err, 'Failed to load gate access config.');
  }
}

async function saveFactor() {
  busy.value = true;
  error.value = '';
  saved.value = false;
  try {
    await gateApi.upsertGateFactor(props.gateId, {
      user_type: userType.value,
      enabled: enabled.value,
      require_face: requireFace.value,
      liveness_required: livenessRequired.value,
    });
    saved.value = true;
  } catch (err) {
    error.value = extractApiError(err, 'Failed to save factors.');
  } finally {
    busy.value = false;
  }
}

async function addSchedule() {
  busy.value = true;
  error.value = '';
  try {
    await gateApi.createGateSchedule(props.gateId, {
      user_type: userType.value,
      day_of_week: Number(dayOfWeek.value),
      start_time: startTime.value,
      end_time: endTime.value,
    });
    await load();
  } catch (err) {
    error.value = extractApiError(err, 'Failed to add schedule.');
  } finally {
    busy.value = false;
  }
}

async function removeSchedule(id: number) {
  error.value = '';
  try {
    await gateApi.deleteGateSchedule(props.gateId, id);
    schedules.value = schedules.value.filter((s) => s.id !== id);
  } catch (err) {
    error.value = extractApiError(err, 'Failed to delete schedule.');
  }
}

onMounted(load);
</script>

<template>
  <div class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
    <h3 class="text-xs font-bold uppercase text-[var(--text-muted)]">Access Factors &amp; Schedules</h3>
    <p v-if="error" class="text-xs font-semibold text-[var(--danger)]">{{ error }}</p>
    <p v-else-if="saved" class="text-xs font-semibold text-[var(--success)]">Factors saved.</p>

    <form class="space-y-2" @submit.prevent="saveFactor">
      <select v-model="userType" class="w-full rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)] focus:border-[var(--brand-500)]" @change="load">
        <option value="student">Student</option>
        <option value="admin">Admin</option>
      </select>
      <label class="flex items-center gap-2 text-xs text-[var(--text)] cursor-pointer"><input v-model="enabled" type="checkbox" class="accent-[var(--brand-500)]" /> Enabled</label>
      <label class="flex items-center gap-2 text-xs text-[var(--text)] cursor-pointer"><input v-model="requireFace" type="checkbox" class="accent-[var(--brand-500)]" /> Require face</label>
      <label class="flex items-center gap-2 text-xs text-[var(--text)] cursor-pointer"><input v-model="livenessRequired" type="checkbox" class="accent-[var(--brand-500)]" /> Require liveness</label>
      <button type="submit" :disabled="busy" class="rounded-lg bg-[var(--brand-500)] px-4 py-2 text-xs font-bold uppercase text-[var(--on-brand)] cursor-pointer disabled:opacity-50">Save Factors</button>
    </form>

    <div class="border-t border-[var(--border)] pt-3 space-y-2">
      <div v-for="s in schedules" :key="s.id" class="flex items-center justify-between rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-xs">
        <span class="font-mono-tabular">{{ s.user_type }} · {{ days[s.day_of_week] }} · {{ s.start_time }} to {{ s.end_time }}{{ s.enabled ? '' : ' (disabled)' }}</span>
        <button type="button" class="font-bold text-[var(--danger)] cursor-pointer" @click="removeSchedule(s.id)">Delete</button>
      </div>
      <p v-if="!schedules.length" class="text-xs text-[var(--text-muted)]">No schedules (access allowed any time).</p>
      <form class="flex flex-wrap gap-2" @submit.prevent="addSchedule">
        <select v-model.number="dayOfWeek" class="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-2 py-2 text-xs text-[var(--text)] focus:border-[var(--brand-500)]">
          <option v-for="(d, i) in days" :key="d" :value="i">{{ d }}</option>
        </select>
        <input v-model="startTime" type="time" step="1" required class="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-2 py-2 text-xs text-[var(--text)] focus:border-[var(--brand-500)]" />
        <input v-model="endTime" type="time" step="1" required class="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-2 py-2 text-xs text-[var(--text)] focus:border-[var(--brand-500)]" />
        <button type="submit" :disabled="busy" class="rounded-lg bg-[var(--brand-500)] px-3 py-2 text-xs font-bold uppercase text-[var(--on-brand)] cursor-pointer disabled:opacity-50">Add Schedule</button>
      </form>
    </div>
  </div>
</template>
