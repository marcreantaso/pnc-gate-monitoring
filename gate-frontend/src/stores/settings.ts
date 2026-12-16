import { defineStore } from 'pinia';
import { ref } from 'vue';
import { extractApiError, gateApi } from '../services/api';
import type { SettingsRecord } from '../types';

export const useSettingsStore = defineStore('settings', () => {
  const values = ref<SettingsRecord | null>(null);
  const loading = ref(false);
  const saving = ref(false);
  const error = ref('');
  const saved = ref(false);

  async function load() {
    loading.value = true;
    error.value = '';
    try {
      values.value = await gateApi.getSettings();
    } catch (err) {
      error.value = extractApiError(err, 'Failed to load settings.');
    } finally {
      loading.value = false;
    }
  }

  async function save(payload: SettingsRecord) {
    saving.value = true;
    saved.value = false;
    error.value = '';
    try {
      values.value = await gateApi.updateSettings(payload);
      saved.value = true;
    } catch (err) {
      error.value = extractApiError(err, 'Failed to save settings.');
    } finally {
      saving.value = false;
    }
  }

  return { values, loading, saving, error, saved, load, save };
});
