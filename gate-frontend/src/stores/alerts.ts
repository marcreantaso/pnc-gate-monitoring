import { defineStore } from 'pinia';
import { ref } from 'vue';
import { extractApiError, gateApi } from '../services/api';
import { subscribeAlerts } from '../services/realtime';
import type { AlertRecord } from '../types';

export const useAlertsStore = defineStore('alerts', () => {
  const items = ref<AlertRecord[]>([]);
  const openCount = ref(0);
  const page = ref(1);
  const lastPage = ref(1);
  const total = ref(0);
  const loading = ref(false);
  const error = ref('');
  let pollTimer: number | undefined;

  async function load(params?: { status?: string; severity?: string; page?: number }) {
    loading.value = true;
    error.value = '';
    try {
      const result = await gateApi.getAlerts(params);
      items.value = result.items;
      page.value = result.meta.currentPage;
      lastPage.value = result.meta.lastPage;
      total.value = result.meta.total;
      if (!params?.status || params.status === 'open') {
        openCount.value = result.meta.total;
      }
    } catch (err) {
      error.value = extractApiError(err, 'Failed to load alerts.');
    } finally {
      loading.value = false;
    }
  }

  async function refreshOpenCount() {
    try {
      const open = await gateApi.getAlerts({ status: 'open' });
      openCount.value = open.meta.total;
    } catch {
      // Bell is best-effort when realtime/polling is unavailable.
    }
  }

  function startLiveUpdates() {
    subscribeAlerts(() => void refreshOpenCount());
    stopPolling();
    pollTimer = window.setInterval(() => void refreshOpenCount(), 30000);
  }

  function stopPolling() {
    if (pollTimer !== undefined) window.clearInterval(pollTimer);
    pollTimer = undefined;
  }

  async function acknowledge(id: number) {
    error.value = '';
    try {
      const updated = await gateApi.acknowledgeAlert(id);
      items.value = items.value.map((a) => (a.id === id ? updated : a));
      await refreshOpenCount();
    } catch (err) {
      error.value = extractApiError(err, 'Failed to acknowledge alert.');
    }
  }

  async function resolve(id: number, note: string) {
    error.value = '';
    try {
      const updated = await gateApi.resolveAlert(id, note);
      items.value = items.value.map((a) => (a.id === id ? updated : a));
      await refreshOpenCount();
    } catch (err) {
      error.value = extractApiError(err, 'Failed to resolve alert.');
    }
  }

  return { items, openCount, page, lastPage, total, loading, error, load, acknowledge, resolve, startLiveUpdates, stopPolling, refreshOpenCount };
});
