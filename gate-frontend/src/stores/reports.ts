import { defineStore } from 'pinia';
import { ref } from 'vue';
import { extractApiError, gateApi } from '../services/api';
import type { AccessReportBucket, AuthRates, CameraUptime, GateUtilization, PopulationBucket } from '../types';

export const useReportsStore = defineStore('reports', () => {
  const range = ref('daily');
  const date = ref('');
  const access = ref<AccessReportBucket[]>([]);
  const population = ref<PopulationBucket[]>([]);
  const gates = ref<GateUtilization[]>([]);
  const auth = ref<AuthRates | null>(null);
  const cameras = ref<CameraUptime[]>([]);
  const loading = ref(false);
  const error = ref('');

  async function load() {
    loading.value = true;
    error.value = '';
    try {
      const [a, p, g, au, c] = await Promise.all([
        gateApi.getAccessReport(range.value, date.value),
        gateApi.getPopulationReport(range.value, date.value),
        gateApi.getGateReport(),
        gateApi.getAuthReport(),
        gateApi.getCameraReport(),
      ]);
      access.value = a.buckets;
      population.value = p.buckets;
      gates.value = g;
      auth.value = au;
      cameras.value = c;
    } catch (err) {
      error.value = extractApiError(err, 'Failed to load reports.');
    } finally {
      loading.value = false;
    }
  }

  return { range, date, access, population, gates, auth, cameras, loading, error, load };
});
