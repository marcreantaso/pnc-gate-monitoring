import axios from 'axios';
import { defineStore } from 'pinia';
import { ref } from 'vue';
import { authService } from '../services/auth';
import type { PersonRecord } from '../types';

export const useAuthStore = defineStore('auth', () => {
  const user = ref<PersonRecord | null>(null);
  const initialized = ref(false);
  const loading = ref(false);
  const error = ref('');

  async function ensureSession(): Promise<PersonRecord | null> {
    if (initialized.value) return user.value;
    try {
      user.value = await authService.me();
    } catch {
      user.value = null;
    } finally {
      initialized.value = true;
    }
    return user.value;
  }

  async function login(idNumber: string, password: string): Promise<boolean> {
    error.value = '';
    loading.value = true;
    try {
      user.value = await authService.login(idNumber, password);
      initialized.value = true;
      return true;
    } catch (err) {
      if (axios.isAxiosError(err)) {
        const status = err.response?.status;
        if (status === 401 || status === 422) {
          error.value = 'ID number or password is incorrect.';
        } else if (status === 429) {
          const retryHeader = err.response?.headers?.['retry-after'];
          const retryData = (err.response?.data as { retry_after?: number } | undefined)?.retry_after;
          const seconds = Number(retryHeader ?? retryData) || 60;
          error.value = `Too many attempts. Try again in ${seconds} seconds.`;
        } else {
          error.value = 'Cannot reach the server.';
        }
      } else {
        error.value = 'Cannot reach the server.';
      }
      return false;
    } finally {
      loading.value = false;
    }
  }

  async function logout(): Promise<void> {
    try {
      await authService.logout();
    } finally {
      user.value = null;
      initialized.value = true;
    }
  }

  return { user, initialized, loading, error, ensureSession, login, logout };
});
