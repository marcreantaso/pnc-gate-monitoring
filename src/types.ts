export type RoleName = 'admin' | 'guard' | 'registrar' | 'student';

export type NavSection =
  | 'dashboard'
  | 'live-monitor'
  | 'entry-logs'
  | 'users'
  | 'visitors'
  | 'alerts'
  | 'reports'
  | 'gates'
  | 'settings'
  | 'my-access';

export type CredentialType = 'BARCODE' | 'RFID' | 'QR';
export type Direction = 'IN' | 'OUT';
export type Decision = 'GRANTED' | 'DENIED' | 'OVERRIDE';

export interface DemoAccount {
  id: number;
  docId?: string;
  ownerUid?: string;
  displayId: string;
  fullName: string;
  firstName: string;
  email: string;
  role: RoleName;
  userType: 'admin' | 'guard' | 'staff' | 'student' | 'faculty';
  department: string;
  status: 'active' | 'suspended';
  isInside: boolean;
  consented: boolean;
  faceSamples: number;
  credentials: { id: number; docId?: string; type: CredentialType; value: string; active: boolean }[];
}

export interface GateInfo {
  id: number;
  docId?: string;
  name: string;
  location: string;
  directionMode: 'BOTH' | 'IN' | 'OUT';
  online: boolean;
  lastSeen: string;
  tokenPreview: string;
}

export interface AccessLogRecord {
  id: number;
  docId?: string;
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

export interface AlertRecord {
  id: number;
  docId?: string;
  accessLogId: number;
  type: string;
  personName: string;
  gateName: string;
  severity: 'high' | 'medium' | 'low';
  status: 'open' | 'resolved';
  resolutionNote: string | null;
  createdAt: string;
}

export interface VisitorRecord {
  id: number;
  docId?: string;
  fullName: string;
  contactNo: string;
  idPresented: string;
  purpose: string;
  qrToken: string;
  validFrom: string;
  validUntil: string;
  status: 'pending' | 'checked_in' | 'completed' | 'cancelled';
}

export interface AccessRuleRecord {
  id: number;
  docId?: string;
  userType: string;
  daysLabel: string;
  startTime: string;
  endTime: string;
  active: boolean;
}

export const ASSETS = {
  campusBackdrop: '/src/assets/images/campus_emerald_backdrop_1797299796792.jpg',
  universityCrest: '/assets/aistudio/image_7b24c9b1.png',
  universityBanner: '/assets/aistudio/image_654dfaba.png',
  studentFace: '/src/assets/images/student_face_sample_1797299797211.jpg',
  impostorFace: '/src/assets/images/impostor_face_sample_1797299797545.jpg',
};

export const INITIAL_ACCOUNTS: DemoAccount[] = [
  {
    id: 1,
    displayId: 'ADMIN001',
    fullName: 'System Administrator',
    firstName: 'Admin',
    email: 'admin@pnc.edu.ph',
    role: 'admin',
    userType: 'admin',
    department: 'MIS / CCS',
    status: 'active',
    isInside: true,
    consented: true,
    faceSamples: 4,
    credentials: [{ id: 1, type: 'RFID', value: 'RFID-ADMIN001', active: true }],
  },
  {
    id: 2,
    displayId: 'GRD001',
    fullName: 'Juan Dela Cruz',
    firstName: 'Juan',
    email: 'guard@pnc.edu.ph',
    role: 'guard',
    userType: 'guard',
    department: 'Campus Security',
    status: 'active',
    isInside: true,
    consented: true,
    faceSamples: 3,
    credentials: [{ id: 2, type: 'RFID', value: 'RFID-GRD001', active: true }],
  },
  {
    id: 3,
    displayId: 'REG001',
    fullName: 'Maria Santos',
    firstName: 'Maria',
    email: 'registrar@pnc.edu.ph',
    role: 'registrar',
    userType: 'staff',
    department: 'Registrar Office',
    status: 'active',
    isInside: true,
    consented: true,
    faceSamples: 3,
    credentials: [{ id: 3, type: 'BARCODE', value: 'REG001', active: true }],
  },
  {
    id: 4,
    displayId: '2302510',
    fullName: 'Marc Gian R. Reantaso',
    firstName: 'Marc Gian',
    email: 'student@pnc.edu.ph',
    role: 'student',
    userType: 'student',
    department: 'BSCS - 4CS-C',
    status: 'active',
    isInside: false,
    consented: true,
    faceSamples: 4,
    credentials: [
      { id: 4, type: 'BARCODE', value: '2302510', active: true },
      { id: 5, type: 'RFID', value: 'RFID-2302510', active: true },
      { id: 6, type: 'QR', value: 'PNC-U4-98A7F2C1', active: true },
    ],
  },
  {
    id: 5,
    displayId: '2301842',
    fullName: 'Angela Mae Villanueva',
    firstName: 'Angela Mae',
    email: 'avillanueva@pnc.edu.ph',
    role: 'student',
    userType: 'student',
    department: 'BSIT - 3IT-A',
    status: 'active',
    isInside: true,
    consented: true,
    faceSamples: 3,
    credentials: [{ id: 7, type: 'BARCODE', value: '2301842', active: true }],
  },
  {
    id: 6,
    displayId: 'FAC104',
    fullName: 'Prof. Carlo Mendoza',
    firstName: 'Carlo',
    email: 'cmendoza@pnc.edu.ph',
    role: 'student',
    userType: 'faculty',
    department: 'CCS Faculty',
    status: 'suspended',
    isInside: false,
    consented: false,
    faceSamples: 0,
    credentials: [{ id: 8, type: 'RFID', value: 'RFID-FAC104', active: true }],
  },
];

export const INITIAL_GATES: GateInfo[] = [
  {
    id: 1,
    name: 'Main Gate',
    location: 'Katapatan Main Entrance',
    directionMode: 'BOTH',
    online: true,
    lastSeen: 'Just now',
    tokenPreview: 'main-gate-dev-token',
  },
  {
    id: 2,
    name: 'Back Gate',
    location: 'Rear Parking & Exit Lane',
    directionMode: 'BOTH',
    online: true,
    lastSeen: '18s ago',
    tokenPreview: 'back-gate-dev-token',
  },
];

export const INITIAL_LOGS: AccessLogRecord[] = [
  {
    id: 105,
    personName: 'Angela Mae Villanueva',
    displayId: '2301842',
    department: 'CCS',
    gateId: 1,
    gateName: 'Main Gate',
    direction: 'IN',
    credentialType: 'BARCODE',
    faceScore: 0.3124,
    decision: 'GRANTED',
    reason: 'FACE_MATCHED',
    scannedAt: '09:42:11 AM',
  },
  {
    id: 104,
    personName: 'Prof. Carlo Mendoza',
    displayId: 'FAC104',
    department: 'CCS',
    gateId: 1,
    gateName: 'Main Gate',
    direction: 'IN',
    credentialType: 'RFID',
    faceScore: null,
    decision: 'DENIED',
    reason: 'USER_INACTIVE',
    scannedAt: '09:38:04 AM',
  },
  {
    id: 103,
    personName: 'Maria Santos',
    displayId: 'REG001',
    department: 'REG',
    gateId: 2,
    gateName: 'Back Gate',
    direction: 'IN',
    credentialType: 'BARCODE',
    faceScore: 0.289,
    decision: 'GRANTED',
    reason: 'FACE_MATCHED',
    scannedAt: '08:55:19 AM',
  },
  {
    id: 102,
    personName: 'Juan Dela Cruz',
    displayId: 'GRD001',
    department: 'SEC',
    gateId: 1,
    gateName: 'Main Gate',
    direction: 'IN',
    credentialType: 'RFID',
    faceScore: 0.3411,
    decision: 'GRANTED',
    reason: 'FACE_MATCHED',
    scannedAt: '07:12:40 AM',
  },
];

export const INITIAL_ALERTS: AlertRecord[] = [
  {
    id: 12,
    accessLogId: 104,
    type: 'USER_INACTIVE',
    personName: 'Prof. Carlo Mendoza (FAC104)',
    gateName: 'Main Gate',
    severity: 'high',
    status: 'open',
    resolutionNote: null,
    createdAt: '09:38:04 AM',
  },
  {
    id: 11,
    accessLogId: 99,
    type: 'FACE_MISMATCH',
    personName: 'Unknown Probe on 2301842',
    gateName: 'Back Gate',
    severity: 'high',
    status: 'resolved',
    resolutionNote: 'Student borrowed sibling card; confiscated at booth.',
    createdAt: '08:15:22 AM',
  },
];

export const INITIAL_VISITORS: VisitorRecord[] = [
  {
    id: 21,
    fullName: 'Ana Liza Reyes',
    contactNo: '0917-555-0142',
    idPresented: 'Driver License',
    purpose: 'Registrar Transcript Claim',
    qrToken: 'PNC-V.8F2A91C0B4E7.4D91E2A7F0C1882B',
    validFrom: '08:00 AM',
    validUntil: '05:00 PM',
    status: 'pending',
  },
  {
    id: 20,
    fullName: 'Engr. Paolo Bautista',
    contactNo: '0918-442-8810',
    idPresented: 'PRC License',
    purpose: 'Network Cabling Inspection',
    qrToken: 'PNC-V.3C11D9E2A8F0.9A01BC44E2178D90',
    validFrom: '07:30 AM',
    validUntil: '04:00 PM',
    status: 'checked_in',
  },
];

export const INITIAL_RULES: AccessRuleRecord[] = [
  { id: 1, userType: 'student', daysLabel: 'Mon – Sat', startTime: '06:00:00', endTime: '21:30:00', active: true },
  { id: 2, userType: 'faculty', daysLabel: 'Mon – Sun', startTime: '05:00:00', endTime: '22:30:00', active: true },
  { id: 3, userType: 'staff', daysLabel: 'Mon – Sun', startTime: '00:00:00', endTime: '23:59:59', active: true },
  { id: 4, userType: 'guard', daysLabel: 'Mon – Sun', startTime: '00:00:00', endTime: '23:59:59', active: true },
];

export const HOURLY_BASELINE = [
  { hour: '06:00', count: 48 },
  { hour: '07:00', count: 312 },
  { hour: '08:00', count: 428 },
  { hour: '09:00', count: 215 },
  { hour: '10:00', count: 142 },
  { hour: '11:00', count: 98 },
  { hour: '12:00', count: 134 },
  { hour: '13:00', count: 196 },
  { hour: '14:00', count: 118 },
  { hour: '15:00', count: 74 },
  { hour: '16:00', count: 52 },
  { hour: '17:00', count: 36 },
];
