export type StaffRole = 'admin' | 'guard';
export type UserStatus = 'active' | 'suspended';
export type CredentialType = 'BARCODE' | 'RFID' | 'QR';
export type Direction = 'IN' | 'OUT';
export type Decision = 'GRANTED' | 'DENIED';
export type AppTab = 'monitoring' | 'enrollment' | 'terminal';

export interface CredentialRecord {
  id: number;
  type: CredentialType;
  value: string;
  active: boolean;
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
}

export interface VerifyResponse {
  decision: Decision | 'RETRY';
  reason: string;
  faceScore: number | null;
  log: AccessLogRecord | null;
}

export const ASSETS = {
  universityCrest: '/assets/aistudio/image_7b24c9b1.png',
  studentFace: '/src/assets/images/student_face_sample_1797299797211.jpg',
  impostorFace: '/src/assets/images/impostor_face_sample_1797299797545.jpg',
} as const;
