<script setup lang="ts">
import { ref } from 'vue';
import { extractApiError, gateApi } from '../../services/api';
import type { StudentImportReport } from '../../types';

const emit = defineEmits<{ imported: [] }>();

const busy = ref(false);
const error = ref('');
const report = ref<StudentImportReport | null>(null);
const fileInput = ref<HTMLInputElement | null>(null);

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

async function run(action: () => Promise<void>) {
  busy.value = true;
  error.value = '';
  try {
    await action();
  } catch (err) {
    error.value = extractApiError(err, 'CSV action failed.');
  } finally {
    busy.value = false;
  }
}

async function onFile(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0];
  if (!file) return;
  await run(async () => {
    report.value = await gateApi.importStudents(file);
    emit('imported');
  });
  (event.target as HTMLInputElement).value = '';
}
</script>

<template>
  <div class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-4 space-y-3">
    <h3 class="text-xs font-bold uppercase text-[var(--text-muted)]">Students CSV</h3>
    <div class="flex flex-wrap gap-2">
      <button
        type="button"
        :disabled="busy"
        class="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50"
        @click="run(async () => download(await gateApi.downloadStudentTemplate(), 'students-import.csv'))"
      >
        Download Template
      </button>
      <button
        type="button"
        :disabled="busy"
        class="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50"
        @click="run(async () => download(await gateApi.exportStudents(), 'students-export.csv'))"
      >
        Export CSV
      </button>
      <button
        type="button"
        :disabled="busy"
        class="rounded-lg bg-[var(--brand-500)] px-3 py-2 text-xs font-bold uppercase text-[var(--on-brand)] cursor-pointer disabled:opacity-50"
        @click="fileInput?.click()"
      >
        Import CSV
      </button>
      <input ref="fileInput" type="file" accept=".csv,text/csv" class="hidden" @change="onFile" />
    </div>
    <p v-if="error" class="text-xs font-semibold text-[var(--danger)]">{{ error }}</p>
    <div v-if="report" class="text-xs space-y-1">
      <p class="font-semibold" :class="report.errors.length ? 'text-[var(--warning)]' : 'text-[var(--success)]'">
        Imported {{ report.imported.length }} student(s)
        <span v-if="report.errors.length">, {{ report.errors.length }} row(s) failed</span>
      </p>
      <p v-for="e in report.errors" :key="e.row" class="font-mono-tabular text-[var(--danger)]">
        Row {{ e.row }}: {{ e.message }}
      </p>
    </div>
  </div>
</template>
