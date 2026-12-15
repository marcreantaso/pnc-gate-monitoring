import { defineStore } from 'pinia';
import { ref } from 'vue';
import { extractApiError, gateApi } from '../services/api';
import type { CredentialType, PersonRecord, StaffRole, UserStatus } from '../types';

export const useEnrollmentStore = defineStore('enrollment', () => {
  const users = ref<PersonRecord[]>([]);
  const busy = ref(false);
  const error = ref('');

  async function fetchUsers() {
    error.value = '';
    users.value = await gateApi.getUsers();
  }

  async function createUser(payload: {
    displayId: string;
    fullName: string;
    email: string;
    department: string;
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

  return { users, busy, error, fetchUsers, createUser, issueCredential, toggleCredential, enrollFace };
});
