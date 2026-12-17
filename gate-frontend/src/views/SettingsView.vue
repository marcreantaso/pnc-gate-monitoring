<script setup lang="ts">
import { onMounted, ref } from 'vue';
import BaseButton from '../components/ui/BaseButton.vue';
import BaseInput from '../components/ui/BaseInput.vue';
import { useSettingsStore } from '../stores/settings';

const settings = useSettingsStore();
const campusName = ref('');
const faceStrictThreshold = ref('');
const faceLooseThreshold = ref('');
const attemptTokenTtl = ref('');
const accessLogRetentionDays = ref('');
const snapshotRetentionDays = ref('');
const alertRepeatThreshold = ref('');
const alertRepeatWindowMinutes = ref('');
const alertOfflineMinutes = ref('');
const alertEmailTo = ref('');
const backupRetentionDays = ref('');

onMounted(async () => {
  await settings.load();
  if (settings.values) {
    campusName.value = settings.values.campusName;
    faceStrictThreshold.value = String(settings.values.faceStrictThreshold);
    faceLooseThreshold.value = String(settings.values.faceLooseThreshold);
    attemptTokenTtl.value = String(settings.values.attemptTokenTtl);
    accessLogRetentionDays.value = String(settings.values.accessLogRetentionDays);
    snapshotRetentionDays.value = String(settings.values.snapshotRetentionDays);
    alertRepeatThreshold.value = String(settings.values.alertRepeatThreshold);
    alertRepeatWindowMinutes.value = String(settings.values.alertRepeatWindowMinutes);
    alertOfflineMinutes.value = String(settings.values.alertOfflineMinutes);
    alertEmailTo.value = settings.values.alertEmailTo;
    backupRetentionDays.value = String(settings.values.backupRetentionDays);
  }
});

async function submit() {
  await settings.save({
    campusName: campusName.value.trim(),
    faceStrictThreshold: Number(faceStrictThreshold.value),
    faceLooseThreshold: Number(faceLooseThreshold.value),
    attemptTokenTtl: Number(attemptTokenTtl.value),
    accessLogRetentionDays: Number(accessLogRetentionDays.value),
    snapshotRetentionDays: Number(snapshotRetentionDays.value),
    alertRepeatThreshold: Number(alertRepeatThreshold.value),
    alertRepeatWindowMinutes: Number(alertRepeatWindowMinutes.value),
    alertOfflineMinutes: Number(alertOfflineMinutes.value),
    alertEmailTo: alertEmailTo.value.trim(),
    backupRetentionDays: Number(backupRetentionDays.value),
  });
}
</script>

<template>
  <div class="space-y-4">
    <h1 class="text-lg font-extrabold tracking-tight text-[var(--text)]">Settings</h1>

    <p v-if="settings.loading" class="text-sm text-[var(--text-muted)]">Loading…</p>
    <p v-else-if="settings.error" class="text-sm font-semibold text-[var(--danger)]">{{ settings.error }}</p>
    <p v-else-if="settings.saved" class="text-sm font-semibold text-[var(--success)]">Saved.</p>

    <form
      v-else
      class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-4 space-y-4 max-w-xl"
      @submit.prevent="submit"
    >
      <BaseInput v-model="campusName" label="Campus Name" />
      <BaseInput v-model="faceStrictThreshold" label="Face Strict Threshold" type="number" />
      <BaseInput v-model="faceLooseThreshold" label="Face Loose Threshold" type="number" />
      <BaseInput v-model="attemptTokenTtl" label="Attempt Token TTL (seconds)" type="number" />
      <BaseInput v-model="accessLogRetentionDays" label="Access Log Retention (days)" type="number" />
      <BaseInput v-model="snapshotRetentionDays" label="Snapshot Retention (days)" type="number" />
      <BaseInput v-model="alertRepeatThreshold" label="Alert Repeat Threshold" type="number" />
      <BaseInput v-model="alertRepeatWindowMinutes" label="Alert Repeat Window (minutes)" type="number" />
      <BaseInput v-model="alertOfflineMinutes" label="Device Offline Alert (minutes)" type="number" />
      <BaseInput v-model="alertEmailTo" label="Alert Email (critical only)" type="email" />
      <BaseInput v-model="backupRetentionDays" label="Backup Retention (days)" type="number" />
      <BaseButton type="submit" :disabled="settings.saving">
        {{ settings.saving ? 'Saving…' : 'Save' }}
      </BaseButton>
    </form>
  </div>
</template>
