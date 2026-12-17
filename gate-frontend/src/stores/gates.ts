import { defineStore } from 'pinia';
import { ref } from 'vue';
import { extractApiError, gateApi } from '../services/api';
import type { GateRecord } from '../types';

export const useGatesStore = defineStore('gates', () => {
  const gates = ref<GateRecord[]>([]);
  const loading = ref(false);
  const error = ref('');

  async function refresh() {
    loading.value = true;
    error.value = '';
    try {
      gates.value = await gateApi.getGates();
    } catch (err) {
      error.value = extractApiError(err, 'Failed to load gates.');
    } finally {
      loading.value = false;
    }
  }

  function replace(gate: GateRecord) {
    gates.value = gates.value.map((g) => (g.id === gate.id ? gate : g));
  }

  return { gates, loading, error, refresh, replace };
});
