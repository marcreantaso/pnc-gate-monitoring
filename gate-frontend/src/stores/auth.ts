import { defineStore } from 'pinia';
import { ref } from 'vue';
import { extractApiError, gateApi } from '../services/api';
import type { PersonRecord } from '../types';

export const useAuthStore = defineStore('auth', () => {
  const user = ref<PersonRecord | null>(null);
  const initialized = ref(false);
  const loading = ref(false);
  const error = ref('');

  async function ensureSession(): Promise<PersonRecord | null> {
    if (initialized.value) return user.value;
    try {
      user.value = await gateApi.me();
    } catch {
      user.value = null;
    } finally {
      initialized.value = true;
    }
    return user.value;
  }

  async function login(displayId: string, password: string): Promise<boolean> {
    error.value = '';
    loading.value = true;
    try {
      user.value = await gateApi.login(displayId, password);
      initialized.value = true;
      return true;
    } catch (err) {
      error.value = extractApiError(err, 'Login failed.');
      return false;
    } finally {
      loading.value = false;
    }
  }

  async function logout(): Promise<void> {
    try {
      await gateApi.logout();
    } finally {
      user.value = null;
      initialized.value = true;
    }
  }

  return { user, initialized, loading, error, ensureSession, login, logout };
});
