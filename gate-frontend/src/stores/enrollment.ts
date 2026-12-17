import { defineStore } from 'pinia';
import { ref } from 'vue';
import { extractApiError, gateApi } from '../services/api';
import type { AccessLogRecord, CredentialType, PersonRecord, StaffRole, UserStatus } from '../types';

export const useEnrollmentStore = defineStore('enrollment', () => {
  const users = ref<PersonRecord[]>([]);
  const history = ref<AccessLogRecord[]>([]);
  const loading = ref(false);
  const page = ref(1);
  const lastPage = ref(1);
  const total = ref(0);
  const busy = ref(false);
  const error = ref('');

  async function fetchUsers(targetPage = 1) {
    loading.value = true;
    error.value = '';
    try {
      const result = await gateApi.getUsers({ page: targetPage });
      users.value = result.users;
      page.value = result.meta.currentPage;
      lastPage.value = result.meta.lastPage;
      total.value = result.meta.total;
    } catch (err) {
      error.value = extractApiError(err, 'Failed to load people.');
    } finally {
      loading.value = false;
    }
  }

  async function createUser(payload: {
    displayId: string;
    fullName: string;
    email: string;
    department: string;
    program?: string | null;
    yearLevel?: string | null;
    section?: string | null;
    role: StaffRole | null;
    status: UserStatus;
  }): Promise<PersonRecord | null> {
    busy.value = true;
    error.value = '';
    try {
      const created = await gateApi.createUser(payload);
      users.value = [created, ...users.value];
      return created;
    } catch (err) {
      error.value = extractApiError(err, 'Unable to enroll person.');
      return null;
    } finally {
      busy.value = false;
    }
  }

  async function issueCredential(userId: number, type: CredentialType, value: string) {
    busy.value = true;
    error.value = '';
    try {
      const updated = await gateApi.issueCredential(userId, type, value);
      users.value = users.value.map((u) => (u.id === userId ? updated : u));
    } catch (err) {
      error.value = extractApiError(err, 'Unable to assign credential.');
    } finally {
      busy.value = false;
    }
  }

  async function toggleCredential(userId: number, credentialId: number) {
    error.value = '';
    try {
      const updated = await gateApi.toggleCredential(userId, credentialId);
      users.value = users.value.map((u) => (u.id === userId ? updated : u));
    } catch (err) {
      error.value = extractApiError(err, 'Unable to toggle credential.');
    }
  }

  async function enrollFace(userId: number, consented: boolean, embedding: number[]) {
    busy.value = true;
    error.value = '';
    try {
      const updated = await gateApi.enrollFace(userId, consented, embedding);
      users.value = users.value.map((u) => (u.id === userId ? updated : u));
    } catch (err) {
      error.value = extractApiError(err, 'Unable to save face profile.');
    } finally {
      busy.value = false;
    }
  }

  async function toggleStatus(userId: number) {
    error.value = '';
    try {
      const updated = await gateApi.toggleUserStatus(userId);
      users.value = users.value.map((u) => (u.id === userId ? updated : u));
    } catch (err) {
      error.value = extractApiError(err, 'Unable to change account status.');
    }
  }

  async function revokeCredential(userId: number, credentialId: number) {
    error.value = '';
    try {
      const updated = await gateApi.revokeCredential(userId, credentialId);
      users.value = users.value.map((u) => (u.id === userId ? updated : u));
    } catch (err) {
      error.value = extractApiError(err, 'Unable to revoke credential.');
    }
  }

  async function replaceCredential(userId: number, credentialId: number, value: string) {
    error.value = '';
    try {
      const updated = await gateApi.replaceCredential(userId, credentialId, value);
      users.value = users.value.map((u) => (u.id === userId ? updated : u));
    } catch (err) {
      error.value = extractApiError(err, 'Unable to replace credential.');
    }
  }

  async function loadHistory(userId: number) {
    try {
      const summary = await gateApi.getMonitoring({ userId });
      history.value = summary.logs.data;
    } catch (err) {
      error.value = extractApiError(err, 'Unable to load access history.');
    }
  }

  return { users, history, loading, page, lastPage, total, busy, error, fetchUsers, createUser, issueCredential, toggleCredential, enrollFace, toggleStatus, revokeCredential, replaceCredential, loadHistory };
});
