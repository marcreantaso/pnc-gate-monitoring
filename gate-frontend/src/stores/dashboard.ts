import { defineStore } from 'pinia';
import { ref } from 'vue';
import { extractApiError, gateApi } from '../services/api';
import type { DashboardSummary } from '../types';

export const useDashboardStore = defineStore('dashboard', () => {
  const summary = ref<DashboardSummary | null>(null);
  const loading = ref(false);
  const error = ref('');

  async function load() {
    loading.value = true;
    error.value = '';
    try {
      summary.value = await gateApi.getDashboardSummary();
    } catch (err) {
      error.value = extractApiError(err, 'Failed to load dashboard.');
    } finally {
      loading.value = false;
    }
  }

  return { summary, loading, error, load };
});
