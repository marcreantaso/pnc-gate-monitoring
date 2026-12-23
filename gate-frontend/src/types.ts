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
  archivedAt: string | null;
}

export interface StudentImportReport {
  imported: string[];
  errors: { row: number; message: string }[];
}

export interface FaceProfileRecord {
  consentedAt: string | null;
  samplesCount: number;
  model: string | null;
  modelVersion: string | null;
  enrolled: boolean;
  reenrollRequired: boolean;
}

export interface FaceDetection {
  box: [number, number, number, number];
  trackId: number;
  state: 'recognized' | 'unknown' | 'checking';
  identity: { displayId: string | null; name: string | null; program: string | null; department?: string | null } | null;
  label?: string | null;
  quality?: { width: number; height?: number; sharpness: number; frontal: boolean; ok: boolean; reason: string | null; reasonCode?: string; brightness?: number; contrast?: number; score?: number; yaw?: number | null; roll?: number | null; outsideFrame?: boolean; landmarksInside?: boolean };
  match?: { score: number | null; margin: number | null; second: number | null };
  coasted?: boolean;
  tooFar?: boolean;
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

export interface PaginationMeta {
  currentPage: number;
  lastPage: number;
  perPage: number;
  total: number;
}

export interface MonitoringSummary {
  insideCount: number;
  entriesToday: number;
  exitsToday: number;
  gates: GateRecord[];
  logs: {
    data: AccessLogRecord[];
    currentPage: number;
    lastPage: number;
    perPage: number;
    total: number;
  };
}

export interface ScanResponse {
  attemptToken: string;
  person: PersonRecord;
  credentialType: CredentialType;
  faceRequired: boolean;
  livenessRequired: boolean;
}

export interface DashboardSummary {
  insideCount: number;
  entriesToday: number;
  exitsToday: number;
  failedToday: number;
  activeGates: number;
  totalGates: number;
  cameraAvailability: { online: number; total: number; percent: number };
  openAlerts: number;
  entriesPerHour: { hour: string; entries: number; exits: number }[];
  recentTransactions: {
    id: number; personName: string; displayId: string; gateName: string;
    direction: string; decision: string; reason: string; scannedAt: string | null;
  }[];
}

export interface AccessReportBucket {
  label: string; entries: number; exits: number; granted: number; denied: number;
}

export interface PopulationBucket {
  label: string; inside: number | null; entries: number; exits: number;
}

export interface GateUtilization {
  gateId: number; gateName: string; total: number; granted: number; denied: number; successRate: number;
}

export interface AuthRates {
  total: number; granted: number; denied: number; successRate: number;
  byCredential: { credentialType: string; granted: number; denied: number; successRate: number }[];
  topFailureReasons: { reason: string; count: number }[];
}

export interface CameraUptime {
  deviceKey: string; samples: number; uptimePercent: number; currentStatus: string;
}

export interface CameraRecord {
  id: number;
  name: string;
  gateId: number | null;
  gateName: string | null;
  gatewayStreamKey: string;
  enabled: boolean;
  status: string;
  sourceType: 'webcam' | 'stream';
  rotation: number;
  mirror: boolean;
  lineConfig: { x1: number; y1: number; x2: number; y2: number } | null;
  detectWidth?: number | null;
  minFaceWidth?: number | null;
  recognitionConfig?: { roi?: { x: number; y: number; w: number; h: number }; min_sharpness?: number; min_brightness?: number } | null;
  hasRtspUrl: boolean;
}

export interface SourceTestResult {
  ok: boolean;
  reason: string | null;
  width: number | null;
  height: number | null;
  fps: number | null;
  previewFrame: string | null;
}

export interface CameraEventRecord {
  id: number;
  cameraId: number;
  cameraName: string | null;
  trackId: string;
  direction: string;
  eventAt: string | null;
  hasSnapshot: boolean;
}

export interface SettingsRecord {
  campusName: string;
  faceCosineThreshold: number;
  faceMargin: number;
  attemptTokenTtl: number;
  accessLogRetentionDays: number;
  snapshotRetentionDays: number;
  alertRepeatThreshold: number;
  alertRepeatWindowMinutes: number;
  alertOfflineMinutes: number;
  alertEmailTo: string;
  backupRetentionDays: number;
}

export interface AlertRecord {
  id: number;
  type: string;
  severity: string;
  gateId: number | null;
  gateName: string | null;
  message: string;
  status: string;
  resolutionNote: string | null;
  createdAt: string | null;
}

export interface VerifyResponse {
  decision: Decision | 'RETRY';
  reason: string;
  faceScore: number | null;
  log: AccessLogRecord | null;
}
