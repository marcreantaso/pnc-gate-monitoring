import axios from 'axios';
import type {
  CredentialType,
  Direction,
  StudentImportReport,
  MonitoringSummary,
  PersonRecord,
  AccessReportBucket,
  AlertRecord,
  AccessScheduleRecord,
  AuthRates,
  CameraEventRecord,
  CameraRecord,
  CameraUptime,
  DashboardSummary,
  GateFactorRecord,
  GateUtilization,
  PaginationMeta,
  PopulationBucket,
  GateRecord,
  HeartbeatRecord,
  ScanResponse,
  SettingsRecord,
  StaffRole,
  UserStatus,
  VerifyResponse,
} from '../types';

// Same origin by default: the dev server proxies /api to Laravel, and the
// production build is served by Laravel itself. Works from localhost, a LAN
// IP, or any hostname without changing configuration.
export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || window.location.origin;

const http = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  withXSRFToken: true,
  headers: {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  },
});

http.interceptors.response.use((response) => {
  const contentType = String(response.headers['content-type'] ?? '');
  if (contentType.includes('text/html')) {
    throw new Error('Backend API unreachable. Start gate-backend and set VITE_API_BASE_URL.');
  }
  return response;
});

export function extractApiError(err: unknown, fallback: string): string {
  if (axios.isAxiosError(err)) {
    if (!err.response) {
      return 'Backend API unreachable. Start gate-backend and set VITE_API_BASE_URL.';
    }
    const data = err.response.data as { message?: string } | undefined;
    if (data?.message) return data.message;
  }
  return err instanceof Error ? err.message : fallback;
}

export const gateApi = {
  async login(displayId: string, password: string): Promise<PersonRecord> {
    await http.get('/sanctum/csrf-cookie');
    const { data } = await http.post<{ user?: PersonRecord }>('/api/login', {
      display_id: displayId,
      password,
    });
    if (!data?.user) {
      throw new Error('Invalid login response from backend API.');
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

  async getMonitoring(params?: {
    gateId?: string;
    direction?: string;
    decision?: string;
    search?: string;
    userId?: number;
    credentialType?: string;
    dateFrom?: string;
    dateTo?: string;
    page?: number;
    perPage?: number;
  }): Promise<MonitoringSummary> {
    const { data } = await http.get<MonitoringSummary>('/api/monitoring', {
      params: {
        user_id: params?.userId || undefined,
        credential_type: params?.credentialType || undefined,
        date_from: params?.dateFrom || undefined,
        date_to: params?.dateTo || undefined,
        gate_id: params?.gateId || undefined,
        direction: params?.direction || undefined,
        decision: params?.decision || undefined,
        search: params?.search || undefined,
        page: params?.page || undefined,
        per_page: params?.perPage || undefined,
      },
    });
    return data;
  },

  async getUsers(params?: {
    page?: number;
    perPage?: number;
    search?: string;
    department?: string;
    program?: string;
    yearLevel?: string;
    status?: string;
  }): Promise<{ users: PersonRecord[]; meta: PaginationMeta }> {
    const { data } = await http.get<{ data: PersonRecord[]; meta: { current_page: number; last_page: number; per_page: number; total: number } }>('/api/users', {
      params: {
        page: params?.page || undefined,
        per_page: params?.perPage || undefined,
        search: params?.search || undefined,
        department: params?.department || undefined,
        program: params?.program || undefined,
        year_level: params?.yearLevel || undefined,
        status: params?.status || undefined,
      },
    });
    return {
      users: data.data,
      meta: {
        currentPage: data.meta.current_page,
        lastPage: data.meta.last_page,
        perPage: data.meta.per_page,
        total: data.meta.total,
      },
    };
  },

  async createUser(payload: {
    displayId: string;
    fullName: string;
    email: string;
    department: string;
    program?: string | null;
    yearLevel?: string | null;
    section?: string | null;
    role: StaffRole | null;
    status: UserStatus;
  }): Promise<PersonRecord> {
    const { data } = await http.post<{ data: PersonRecord }>('/api/users', {
      display_id: payload.displayId,
      full_name: payload.fullName,
      email: payload.email,
      department: payload.department,
      program: payload.program || undefined,
      year_level: payload.yearLevel || undefined,
      section: payload.section || undefined,
      role: payload.role,
      status: payload.status,
    });
    return data.data;
  },

  async issueCredential(userId: number, type: CredentialType, value: string): Promise<PersonRecord> {
    const { data } = await http.post<{ data: PersonRecord }>(`/api/users/${userId}/credentials`, {
      type,
      value,
    });
    return data.data;
  },

  async updateUser(
    userId: number,
    payload: {
      displayId?: string;
      fullName?: string;
      email?: string;
      department?: string;
      program?: string | null;
      yearLevel?: string | null;
      section?: string | null;
    }
  ): Promise<PersonRecord> {
    const { data } = await http.patch<{ data: PersonRecord }>(`/api/users/${userId}`, {
      display_id: payload.displayId,
      full_name: payload.fullName,
      email: payload.email,
      department: payload.department,
      program: payload.program,
      year_level: payload.yearLevel,
      section: payload.section,
    });
    return data.data;
  },

  async toggleCredential(userId: number, credentialId: number): Promise<PersonRecord> {
    const { data } = await http.patch<{ data: PersonRecord }>(
      `/api/users/${userId}/credentials/${credentialId}/toggle`
    );
    return data.data;
  },

  async enrollFace(
    userId: number,
    consented: boolean,
    frame: Blob,
    pose: 'front' | 'left' | 'right' = 'front'
  ): Promise<PersonRecord> {
    const form = new FormData();
    form.append('frame', frame, 'frame.jpg');
    form.append('consented', consented ? '1' : '0');
    form.append('pose', pose);
    const { data } = await http.post<{ data: PersonRecord }>(`/api/users/${userId}/face-profile`, form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data.data;
  },

  async deleteFaceProfile(userId: number): Promise<PersonRecord> {
    const { data } = await http.delete<{ data: PersonRecord }>(`/api/users/${userId}/face-profile`);
    return data.data;
  },

  async resetFaceProfiles(confirmation: string): Promise<{ deleted: number }> {
    const { data } = await http.post<{ data: { deleted: number } }>('/api/faces/reset', { confirmation });
    return data.data;
  },

  async getCamerasFeatures(): Promise<{ yoloEnabled: boolean }> {
    const { data } = await http.get<{ data: { yoloEnabled: boolean } }>('/api/cameras/features');
    return data.data;
  },

  async getRecognitionToken(cameraId?: number): Promise<{ token: string; wsUrl: string; expiresAt: string; canSeeIdentities: boolean; galleryCount: number; source: string }> {
    const { data } = await http.post<{ data: { token: string; wsUrl: string; expiresAt: string; canSeeIdentities: boolean; galleryCount: number; source: string } }>('/api/cameras/recognition-token', cameraId ? { camera_id: cameraId } : {});
    return data.data;
  },

  async testCameraConnection(payload: { sourceType: 'webcam' | 'stream'; rtspUrl?: string; rotation: number; mirror: boolean }): Promise<import('../types').SourceTestResult> {
    const { data } = await http.post<{ data: import('../types').SourceTestResult }>('/api/cameras/test-connection', {
      source_type: payload.sourceType,
      rtsp_url: payload.rtspUrl || undefined,
      rotation: payload.rotation,
      mirror: payload.mirror,
    });
    return data.data;
  },

  async scanGate(payload: {
    gateId: number;
    direction: Direction;
    credentialType: CredentialType;
    credentialValue: string;
    idempotencyKey?: string;
  }): Promise<ScanResponse> {
    const { data } = await http.post<ScanResponse>('/api/gate/scan', {
      gate_id: payload.gateId,
      direction: payload.direction,
      credential_type: payload.credentialType,
      credential_value: payload.credentialValue,
    }, payload.idempotencyKey ? { headers: { 'Idempotency-Key': payload.idempotencyKey } } : undefined);
    return data;
  },

  async toggleUserStatus(userId: number): Promise<PersonRecord> {
    const { data } = await http.patch<{ data: PersonRecord }>(`/api/users/${userId}/status`);
    return data.data;
  },

  async archiveCredential(userId: number, credentialId: number): Promise<PersonRecord> {
    const { data } = await http.patch<{ data: PersonRecord }>(
      `/api/users/${userId}/credentials/${credentialId}/archive`
    );
    return data.data;
  },

  async deleteCredential(userId: number, credentialId: number): Promise<PersonRecord> {
    const { data } = await http.delete<{ data: PersonRecord }>(
      `/api/users/${userId}/credentials/${credentialId}`
    );
    return data.data;
  },

  async revokeCredential(userId: number, credentialId: number): Promise<PersonRecord> {
    const { data } = await http.patch<{ data: PersonRecord }>(
      `/api/users/${userId}/credentials/${credentialId}/revoke`
    );
    return data.data;
  },

  async replaceCredential(userId: number, credentialId: number, value: string): Promise<PersonRecord> {
    const { data } = await http.post<{ data: PersonRecord }>(
      `/api/users/${userId}/credentials/${credentialId}/replace`,
      { value: value || undefined }
    );
    return data.data;
  },

  async downloadStudentTemplate(): Promise<Blob> {
    const { data } = await http.get('/api/students/import-template', { responseType: 'blob' });
    return data;
  },

  async exportStudents(): Promise<Blob> {
    const { data } = await http.get('/api/students/export', { responseType: 'blob' });
    return data;
  },

  async importStudents(file: File): Promise<StudentImportReport> {
    const form = new FormData();
    form.append('file', file);
    const { data } = await http.post<{ data: StudentImportReport }>('/api/students/import', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data.data;
  },

  async getGates(): Promise<GateRecord[]> {
    const { data } = await http.get<{ data: GateRecord[] }>('/api/gates');
    return data.data;
  },

  async updateControllerSettings(gateId: number, payload: { driver: string; controllerHost: string; controllerPort: string; relayChannel: string }): Promise<GateRecord> {
    const { data } = await http.put<{ data: GateRecord }>(`/api/gates/${gateId}/controller-settings`, {
      driver: payload.driver,
      controller_host: payload.controllerHost || null,
      controller_port: payload.controllerPort ? Number(payload.controllerPort) : null,
      relay_channel: payload.relayChannel ? Number(payload.relayChannel) : null,
    });
    return data.data;
  },

  async updateMaintenance(gateId: number, maintenanceMode: boolean, maintenanceMessage: string): Promise<GateRecord> {
    const { data } = await http.put<{ data: GateRecord }>(`/api/gates/${gateId}/maintenance`, {
      maintenance_mode: maintenanceMode,
      maintenance_message: maintenanceMessage || null,
    });
    return data.data;
  },

  async getHeartbeats(gateId: number): Promise<HeartbeatRecord[]> {
    const { data } = await http.get<{ data: HeartbeatRecord[] }>(`/api/gates/${gateId}/heartbeats`);
    return data.data;
  },

  async emergencyRelease(gateId: number, password: string, reason: string): Promise<Record<string, unknown>> {
    const { data } = await http.post<{ data: Record<string, unknown> }>(`/api/gates/${gateId}/emergency-release`, { password, reason });
    return data.data;
  },

  async getGateFactors(gateId: number): Promise<GateFactorRecord[]> {
    const { data } = await http.get<{ data: GateFactorRecord[] }>(`/api/gates/${gateId}/factors`);
    return data.data;
  },

  async upsertGateFactor(gateId: number, payload: { user_type: string; enabled: boolean; require_face: boolean; liveness_required: boolean }): Promise<GateFactorRecord> {
    const { data } = await http.put<{ data: GateFactorRecord }>(`/api/gates/${gateId}/factors`, payload);
    return data.data;
  },

  async getGateSchedules(gateId: number): Promise<AccessScheduleRecord[]> {
    const { data } = await http.get<{ data: AccessScheduleRecord[] }>(`/api/gates/${gateId}/schedules`);
    return data.data;
  },

  async createGateSchedule(gateId: number, payload: { user_type: string; day_of_week: number; start_time: string; end_time: string }): Promise<AccessScheduleRecord> {
    const { data } = await http.post<{ data: AccessScheduleRecord }>(`/api/gates/${gateId}/schedules`, { ...payload, enabled: true });
    return data.data;
  },

  async deleteGateSchedule(gateId: number, scheduleId: number): Promise<void> {
    await http.delete(`/api/gates/${gateId}/schedules/${scheduleId}`);
  },

  async getDashboardSummary(): Promise<DashboardSummary> {
    const { data } = await http.get<{ data: DashboardSummary }>('/api/dashboard/summary');
    return data.data;
  },

  async getAccessReport(range: string, date: string): Promise<{ range: string; buckets: AccessReportBucket[] }> {
    const { data } = await http.get<{ data: { range: string; buckets: AccessReportBucket[] } }>('/api/reports/access', { params: { range, date: date || undefined } });
    return data.data;
  },

  async getPopulationReport(range: string, date: string): Promise<{ currentInside: number; buckets: PopulationBucket[] }> {
    const { data } = await http.get<{ data: { currentInside: number; buckets: PopulationBucket[] } }>('/api/reports/population', { params: { range, date: date || undefined } });
    return data.data;
  },

  async getGateReport(): Promise<GateUtilization[]> {
    const { data } = await http.get<{ data: GateUtilization[] }>('/api/reports/gates');
    return data.data;
  },

  async getAuthReport(): Promise<AuthRates> {
    const { data } = await http.get<{ data: AuthRates }>('/api/reports/auth');
    return data.data;
  },

  async getCameraReport(): Promise<CameraUptime[]> {
    const { data } = await http.get<{ data: CameraUptime[] }>('/api/reports/cameras');
    return data.data;
  },

  async exportReport(report: string, format: 'csv' | 'pdf', range: string, date: string): Promise<Blob> {
    const { data } = await http.get(`/api/reports/export.${format}`, {
      responseType: 'blob',
      params: { report, range, date: date || undefined },
    });
    return data;
  },

  async recordHeartbeat(gateId: number, deviceType: string): Promise<void> {
    await http.post(`/api/gates/${gateId}/heartbeats`, {
      device_type: deviceType,
      device_key: `${deviceType}-1`,
      status: 'online',
      details: { simulated: true },
    });
  },

  async terminalHeartbeat(gateId: number): Promise<void> {
    await http.post(`/api/gates/${gateId}/heartbeats`, {
      device_type: 'terminal',
      device_key: 'gate-terminal-web',
      status: 'online',
    });
  },

  async getCameras(): Promise<CameraRecord[]> {
    const { data } = await http.get<{ data: CameraRecord[] }>('/api/cameras');
    return data.data;
  },

  async createCamera(payload: { name: string; gateId: number | null; sourceType: 'webcam' | 'stream'; rtspUrl: string; rotation: number; mirror: boolean; gatewayStreamKey: string; enabled: boolean; lineConfig: CameraRecord['lineConfig'] }): Promise<CameraRecord> {
    const { data } = await http.post<{ data: CameraRecord }>('/api/cameras', {
      name: payload.name,
      gate_id: payload.gateId,
      source_type: payload.sourceType,
      rtsp_url: payload.rtspUrl || undefined,
      rotation: payload.rotation,
      mirror: payload.mirror,
      gateway_stream_key: payload.gatewayStreamKey,
      enabled: payload.enabled,
      line_config: payload.lineConfig,
    });
    return data.data;
  },

  async updateCamera(id: number, payload: { name: string; gateId: number | null; sourceType: 'webcam' | 'stream'; rtspUrl: string; rotation: number; mirror: boolean; gatewayStreamKey: string; enabled: boolean; lineConfig: CameraRecord['lineConfig'] }): Promise<CameraRecord> {
    const { data } = await http.put<{ data: CameraRecord }>(`/api/cameras/${id}`, {
      name: payload.name,
      gate_id: payload.gateId,
      source_type: payload.sourceType,
      rtsp_url: payload.rtspUrl || undefined,
      rotation: payload.rotation,
      mirror: payload.mirror,
      gateway_stream_key: payload.gatewayStreamKey,
      enabled: payload.enabled,
      line_config: payload.lineConfig,
    });
    return data.data;
  },

  async deleteCamera(id: number): Promise<void> {
    await http.delete(`/api/cameras/${id}`);
  },

  async getCameraViewToken(id: number): Promise<{ streamUrl: string | null; connected: boolean }> {
    const { data } = await http.post<{ data: { streamUrl: string | null; connected: boolean } }>(`/api/cameras/${id}/view-token`);
    return data.data;
  },

  async createGate(payload: { name: string; location: string }): Promise<GateRecord> {
    const { data } = await http.post<{ data: GateRecord }>('/api/gates', payload);
    return data.data;
  },

  async getCameraEvents(): Promise<CameraEventRecord[]> {
    const { data } = await http.get<{ data: CameraEventRecord[] }>('/api/cameras/events');
    return data.data;
  },

  async getCameraSnapshot(eventId: number): Promise<Blob> {
    const { data } = await http.get(`/api/camera-events/${eventId}/snapshot`, { responseType: 'blob' });
    return data;
  },

  async getSettings(): Promise<SettingsRecord> {
    const { data } = await http.get<{ data: Record<string, unknown> }>('/api/settings');
    const s = data.data;
    return {
      campusName: String(s.campus_name ?? ''),
      faceCosineThreshold: Number(s.face_cosine_threshold ?? 0),
      faceMargin: Number(s.face_margin ?? 0),
      attemptTokenTtl: Number(s.attempt_token_ttl ?? 0),
      accessLogRetentionDays: Number(s.access_log_retention_days ?? 0),
      snapshotRetentionDays: Number(s.snapshot_retention_days ?? 0),
      alertRepeatThreshold: Number(s.alert_repeat_threshold ?? 0),
      alertRepeatWindowMinutes: Number(s.alert_repeat_window_minutes ?? 0),
      alertOfflineMinutes: Number(s.alert_offline_minutes ?? 0),
      alertEmailTo: String(s.alert_email_to ?? ''),
      backupRetentionDays: Number(s.backup_retention_days ?? 7),
    };
  },

  async updateSettings(payload: SettingsRecord): Promise<SettingsRecord> {
    const { data } = await http.put<{ data: Record<string, unknown> }>('/api/settings', {
      campus_name: payload.campusName,
      face_cosine_threshold: payload.faceCosineThreshold,
      face_margin: payload.faceMargin,
      attempt_token_ttl: payload.attemptTokenTtl,
      access_log_retention_days: payload.accessLogRetentionDays,
      snapshot_retention_days: payload.snapshotRetentionDays,
      alert_repeat_threshold: payload.alertRepeatThreshold,
      alert_repeat_window_minutes: payload.alertRepeatWindowMinutes,
      alert_offline_minutes: payload.alertOfflineMinutes,
      alert_email_to: payload.alertEmailTo || null,
      backup_retention_days: payload.backupRetentionDays,
    });
    const s = data.data;
    return {
      campusName: String(s.campus_name ?? ''),
      faceCosineThreshold: Number(s.face_cosine_threshold ?? 0),
      faceMargin: Number(s.face_margin ?? 0),
      attemptTokenTtl: Number(s.attempt_token_ttl ?? 0),
      accessLogRetentionDays: Number(s.access_log_retention_days ?? 0),
      snapshotRetentionDays: Number(s.snapshot_retention_days ?? 0),
      alertRepeatThreshold: Number(s.alert_repeat_threshold ?? 0),
      alertRepeatWindowMinutes: Number(s.alert_repeat_window_minutes ?? 0),
      alertOfflineMinutes: Number(s.alert_offline_minutes ?? 0),
      alertEmailTo: String(s.alert_email_to ?? ''),
      backupRetentionDays: Number(s.backup_retention_days ?? 7),
    };
  },

  async getAlerts(params?: { status?: string; severity?: string; page?: number }): Promise<{ items: AlertRecord[]; meta: PaginationMeta }> {
    const { data } = await http.get<{ data: AlertRecord[]; meta: { current_page: number; last_page: number; per_page: number; total: number } }>('/api/alerts', {
      params: {
        status: params?.status || undefined,
        severity: params?.severity || undefined,
        page: params?.page || undefined,
      },
    });
    return {
      items: data.data,
      meta: {
        currentPage: data.meta.current_page,
        lastPage: data.meta.last_page,
        perPage: data.meta.per_page,
        total: data.meta.total,
      },
    };
  },

  async acknowledgeAlert(id: number): Promise<AlertRecord> {
    const { data } = await http.post<{ data: AlertRecord }>(`/api/alerts/${id}/acknowledge`);
    return data.data;
  },

  async resolveAlert(id: number, note: string): Promise<AlertRecord> {
    const { data } = await http.post<{ data: AlertRecord }>(`/api/alerts/${id}/resolve`, { note });
    return data.data;
  },

  async logExport(dataset: string, rowCount: number): Promise<void> {
    await http.post('/api/security-logs/export', { dataset, row_count: rowCount });
  },

  async verifyGate(payload: {
    attemptToken: string;
    gateId: number;
    direction: Direction;
    embedding?: number[];
    frameBase64?: string;
    livenessPassed?: boolean;
    idempotencyKey?: string;
  }): Promise<VerifyResponse> {
    const { data } = await http.post<VerifyResponse>('/api/gate/verify', {
      attempt_token: payload.attemptToken,
      gate_id: payload.gateId,
      direction: payload.direction,
      ...(payload.frameBase64 ? { frame_base64: payload.frameBase64 } : { embedding: payload.embedding }),
      liveness_passed: payload.livenessPassed ?? false,
    }, payload.idempotencyKey ? { headers: { 'Idempotency-Key': payload.idempotencyKey } } : undefined);
    return data;
  },

  async overrideGate(payload: {
    gateId: number;
    direction: Direction;
    userId: number;
    reason: string;
    approverId: number;
    approverPassword: string;
  }): Promise<VerifyResponse> {
    const { data } = await http.post<VerifyResponse>('/api/gate/override', {
      gate_id: payload.gateId,
      direction: payload.direction,
      user_id: payload.userId,
      reason: payload.reason,
      approver_id: payload.approverId,
      approver_password: payload.approverPassword,
    });
    return data;
  },

  async exportAccessLogsPdf(params?: {
    gateId?: string;
    direction?: string;
    decision?: string;
    search?: string;
    credentialType?: string;
    dateFrom?: string;
    dateTo?: string;
  }): Promise<Blob> {
    const { data } = await http.get('/api/access-logs/export.pdf', {
      responseType: 'blob',
      params: {
        gate_id: params?.gateId || undefined,
        direction: params?.direction || undefined,
        decision: params?.decision || undefined,
        search: params?.search || undefined,
        credential_type: params?.credentialType || undefined,
        date_from: params?.dateFrom || undefined,
        date_to: params?.dateTo || undefined,
      },
    });
    return data;
  },
};
