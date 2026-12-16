export type StaffRole = 'admin';
export type UserStatus = 'active' | 'suspended';
export type CredentialType = 'BARCODE' | 'RFID' | 'QR';
export type Direction = 'IN' | 'OUT';
export type Decision = 'GRANTED' | 'DENIED';

export interface CredentialRecord {
  id: number;
  type: CredentialType;
  value: string;
  active: boolean;
  revokedAt: string | null;
  replacedById: number | null;
}

export interface StudentImportReport {
  imported: string[];
  errors: { row: number; message: string }[];
}

export interface FaceProfileRecord {
  consentedAt: string | null;
  samplesCount: number;
}

export interface PersonRecord {
  id: number;
  displayId: string;
  fullName: string;
  email: string;
  role: StaffRole | null;
  department: string;
  program: string | null;
  yearLevel: string | null;
  section: string | null;
  status: UserStatus;
  isInside: boolean;
  credentials: CredentialRecord[];
  faceProfile: FaceProfileRecord;
}

export interface GateRecord {
  id: number;
  name: string;
  location: string;
  online: boolean;
  driver: string;
  controllerHost: string | null;
  controllerPort: number | null;
  relayChannel: number | null;
  maintenanceMode: boolean;
  maintenanceMessage: string | null;
}

export interface HeartbeatRecord {
  id: number;
  deviceType: string;
  deviceKey: string;
  status: string;
  reportedStatus: string;
  lastSeenAt: string | null;
  details: Record<string, unknown> | null;
}

export interface GateFactorRecord {
  id: number;
  gate_id: number;
  user_type: string;
  enabled: boolean;
  require_face: boolean;
  liveness_required: boolean;
}

export interface AccessScheduleRecord {
  id: number;
  gate_id: number;
  user_type: string;
  day_of_week: number;
  start_time: string;
  end_time: string;
  enabled: boolean;
}

export interface AccessLogRecord {
  id: number;
  userId: number | null;
  personName: string;
  displayId: string;
  department: string;
  gateId: number;
  gateName: string;
  direction: Direction;
  credentialType: CredentialType;
  faceScore: number | null;
  durationMs: number | null;
  factors: Record<string, string> | null;
  isOverride: boolean;
  gateCommandStatus: string | null;
  decision: Decision;
  reason: string;
  scannedAt: string;
}

export interface MonitoringSummary {
  insideCount: number;
  entriesToday: number;
  exitsToday: number;
  gates: GateRecord[];
  logs: AccessLogRecord[];
}

export interface ScanResponse {
  attemptToken: string;
  person: PersonRecord;
  credentialType: CredentialType;
  faceRequired: boolean;
  livenessRequired: boolean;
}

export interface SettingsRecord {
  campusName: string;
  faceStrictThreshold: number;
  faceLooseThreshold: number;
  attemptTokenTtl: number;
  accessLogRetentionDays: number;
  snapshotRetentionDays: number;
}

export interface VerifyResponse {
  decision: Decision | 'RETRY';
  reason: string;
  faceScore: number | null;
  log: AccessLogRecord | null;
}
