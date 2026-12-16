import { defineStore } from 'pinia';
import { ref } from 'vue';
import { extractApiError, gateApi } from '../services/api';
import type { AccessLogRecord, GateRecord } from '../types';

export const useMonitoringStore = defineStore('monitoring', () => {
  const insideCount = ref(0);
  const entriesToday = ref(0);
  const exitsToday = ref(0);
  const gates = ref<GateRecord[]>([]);
  const logs = ref<AccessLogRecord[]>([]);
  const loading = ref(false);
  const page = ref(1);
  const lastPage = ref(1);
  const total = ref(0);
  const error = ref('');

  let pollTimer: number | undefined;

  async function refresh(filters?: {
    gateId?: string;
    direction?: string;
    decision?: string;
    search?: string;
    credentialType?: string;
    dateFrom?: string;
    dateTo?: string;
  }, targetPage?: number) {
    loading.value = true;
    try {
      const summary = await gateApi.getMonitoring({ ...filters, page: targetPage ?? page.value });
      insideCount.value = summary.insideCount;
      entriesToday.value = summary.entriesToday;
      exitsToday.value = summary.exitsToday;
      gates.value = summary.gates;
      logs.value = summary.logs.data;
      page.value = summary.logs.currentPage;
      lastPage.value = summary.logs.lastPage;
      total.value = summary.logs.total;
      error.value = '';
    } catch (err) {
      error.value = extractApiError(err, 'Failed to load monitoring data.');
    } finally {
      loading.value = false;
    }
  }

  function startPolling(getFilters?: () => {
    gateId?: string;
    direction?: string;
    decision?: string;
    search?: string;
    credentialType?: string;
    dateFrom?: string;
    dateTo?: string;
  }) {
    stopPolling();
    pollTimer = window.setInterval(() => {
      void refresh(getFilters?.());
    }, 4000);
  }

  function stopPolling() {
    if (pollTimer !== undefined) {
      window.clearInterval(pollTimer);
      pollTimer = undefined;
    }
  }

  async function exportCsv(rows: AccessLogRecord[]) {
    try {
      await gateApi.logExport('access-logs', rows.length);
    } catch (err) {
      error.value = extractApiError(err, 'Export blocked: audit log unavailable.');
      return;
    }
    const header = 'Time,ID,Name,Department,Gate,Direction,Credential,FaceScore,Decision,Reason';
    const csvRows = rows.map((l) =>
      [
        l.scannedAt,
        l.displayId,
        `"${l.personName}"`,
        `"${l.department}"`,
        `"${l.gateName}"`,
        l.direction,
        l.credentialType,
        l.faceScore ?? '',
        l.decision,
        l.reason,
      ].join(',')
    );
    const blob = new Blob([[header, ...csvRows].join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'gate-access-logs.csv';
    link.click();
    URL.revokeObjectURL(url);
  }

  return { insideCount, entriesToday, exitsToday, gates, logs, loading, page, lastPage, total, error, refresh, startPolling, stopPolling, exportCsv };
});
