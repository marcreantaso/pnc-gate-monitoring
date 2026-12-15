import axios from 'axios';
import type { PersonRecord } from '../types';

const http = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '',
  withCredentials: true,
  withXSRFToken: true,
  headers: {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  },
});

http.interceptors.response.use((response) => {
  const contentType = String(response.headers['content-type'] ?? '');
  if (contentType.includes('text/html') || typeof response.data === 'string') {
    throw new axios.AxiosError('Cannot reach the server.', 'ERR_NETWORK');
  }
  return response;
});

export const authService = {
  async login(idNumber: string, password: string): Promise<PersonRecord> {
    await http.get('/sanctum/csrf-cookie');
    const { data } = await http.post<{ user?: PersonRecord }>('/api/login', {
      display_id: idNumber,
      password,
    });
    if (!data?.user) {
      throw new axios.AxiosError('Cannot reach the server.', 'ERR_NETWORK');
    }
    return data.user;
  },

  async me(): Promise<PersonRecord> {
    const { data } = await http.get<{ user?: PersonRecord }>('/api/me');
    if (!data?.user) {
      throw new Error('Unauthenticated');
    }
    return data.user;
  },

  async logout(): Promise<void> {
    await http.post('/api/logout');
  },
};
