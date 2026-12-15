import type {
  CredentialType,
  Direction,
  MonitoringSummary,
  PersonRecord,
  ScanResponse,
  StaffRole,
  UserStatus,
  VerifyResponse,
} from '../types';

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '');
let authToken = '';

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    ...((options?.headers as Record<string, string>) ?? {}),
  };
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }

  const res = await fetch(`${API_BASE}${url}`, {
    ...options,
    headers,
  });
  const payload = (await res.json().catch(() => ({}))) as T & { message?: string };
  if (!res.ok) {
    throw new Error(payload.message ?? `Request failed (${res.status})`);
  }
  return payload;
}

export const gateApi = {
  async login(displayId: string, password: string): Promise<{ user: PersonRecord }> {
    const res = await request<{ token?: string; user: PersonRecord }>('/api/v1/login', {
      method: 'POST',
      body: JSON.stringify({ display_id: displayId, password }),
    });
    authToken = res.token ?? '';
    return { user: res.user };
  },

  async logout(): Promise<void> {
    try {
      if (authToken) {
        await request('/api/v1/logout', { method: 'POST' });
      }
    } finally {
      authToken = '';
    }
  },

  getMonitoring(params?: {
    gateId?: string;
    direction?: string;
    decision?: string;
    search?: string;
  }): Promise<MonitoringSummary> {
    const query = new URLSearchParams();
    if (params?.gateId) query.set('gate_id', params.gateId);
    if (params?.direction) query.set('direction', params.direction);
    if (params?.decision) query.set('decision', params.decision);
    if (params?.search) query.set('search', params.search);
    const qs = query.toString();
    return request(`/api/v1/monitoring${qs ? `?${qs}` : ''}`);
  },

  getUsers(): Promise<{ data: PersonRecord[] }> {
    return request('/api/v1/users');
  },

  createUser(payload: {
    displayId: string;
    fullName: string;
    email: string;
    department: string;
    role: StaffRole | null;
    status: UserStatus;
  }): Promise<{ data: PersonRecord }> {
    return request('/api/v1/users', {
      method: 'POST',
      body: JSON.stringify({
        display_id: payload.displayId,
        full_name: payload.fullName,
        email: payload.email,
        department: payload.department,
        role: payload.role,
        status: payload.status,
      }),
    });
  },

  issueCredential(
    userId: number,
    type: CredentialType,
    value: string
  ): Promise<{ data: PersonRecord }> {
    return request(`/api/v1/users/${userId}/credentials`, {
      method: 'POST',
      body: JSON.stringify({ type, value }),
    });
  },

  toggleCredential(userId: number, credentialId: number): Promise<{ data: PersonRecord }> {
    return request(`/api/v1/users/${userId}/credentials/${credentialId}/toggle`, {
      method: 'PATCH',
    });
  },

  enrollFace(userId: number, consented: boolean): Promise<{ data: PersonRecord }> {
    return request(`/api/v1/users/${userId}/face-profile`, {
      method: 'POST',
      body: JSON.stringify({ consented }),
    });
  },

  scanGate(payload: {
    gateId: number;
    direction: Direction;
    credentialType: CredentialType;
    credentialValue: string;
  }): Promise<ScanResponse> {
    return request('/api/v1/gate/scan', {
      method: 'POST',
      body: JSON.stringify({
        gate_id: payload.gateId,
        direction: payload.direction,
        credential_type: payload.credentialType,
        credential_value: payload.credentialValue,
      }),
    });
  },

  verifyGate(payload: {
    attemptToken: string;
    gateId: number;
    direction: Direction;
    distance: number;
  }): Promise<VerifyResponse> {
    return request('/api/v1/gate/verify', {
      method: 'POST',
      body: JSON.stringify({
        attempt_token: payload.attemptToken,
        gate_id: payload.gateId,
        direction: payload.direction,
        distance: payload.distance,
      }),
    });
  },
};
