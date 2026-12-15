import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type {
  AccessLogRecord,
  CredentialType,
  Decision,
  Direction,
  GateRecord,
  PersonRecord,
} from './src/types';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const STRICT_THRESHOLD = Number(process.env.FACE_STRICT_THRESHOLD ?? 0.45);
const LOOSE_THRESHOLD = Number(process.env.FACE_LOOSE_THRESHOLD ?? 0.6);
const ATTEMPT_TTL_MS = 60_000;

interface AttemptToken {
  credentialId: number;
  userId: number;
  gateId: number;
  direction: Direction;
  credentialType: CredentialType;
  expiresAt: number;
}

async function startServer() {
  const app = express();
  app.use(express.json());

  const gates: GateRecord[] = [
    { id: 1, name: 'Main Gate', location: 'Katapatan Main Entrance', online: true },
    { id: 2, name: 'Back Gate', location: 'Rear Parking Exit', online: true },
  ];

  const users: PersonRecord[] = [
    {
      id: 1,
      displayId: 'ADMIN001',
      fullName: 'System Administrator',
      email: 'admin@pnc.edu.ph',
      role: 'admin',
      department: 'MIS / CCS',
      status: 'active',
      isInside: true,
      credentials: [{ id: 1, type: 'RFID', value: 'RFID-ADMIN001', active: true }],
      faceProfile: { consentedAt: '2026-01-10T08:00:00Z', samplesCount: 4 },
    },
    {
      id: 2,
      displayId: 'GRD001',
      fullName: 'Juan Dela Cruz',
      email: 'guard@pnc.edu.ph',
      role: 'guard',
      department: 'Campus Security',
      status: 'active',
      isInside: true,
      credentials: [{ id: 2, type: 'RFID', value: 'RFID-GRD001', active: true }],
      faceProfile: { consentedAt: '2026-01-10T08:00:00Z', samplesCount: 3 },
    },
    {
      id: 3,
      displayId: '2302510',
      fullName: 'Marc Gian R. Reantaso',
      email: '2302510@pnc.edu.ph',
      role: null,
      department: 'BSCS - 4CS-C',
      status: 'active',
      isInside: false,
      credentials: [
        { id: 3, type: 'BARCODE', value: '2302510', active: true },
        { id: 4, type: 'RFID', value: 'RFID-2302510', active: true },
        { id: 5, type: 'QR', value: 'PNC-QR-2302510', active: true },
      ],
      faceProfile: { consentedAt: '2026-01-12T09:15:00Z', samplesCount: 4 },
    },
    {
      id: 4,
      displayId: 'FAC104',
      fullName: 'Prof. Carlo Mendoza',
      email: 'cmendoza@pnc.edu.ph',
      role: null,
      department: 'CCS Faculty',
      status: 'suspended',
      isInside: false,
      credentials: [{ id: 6, type: 'RFID', value: 'RFID-FAC104', active: true }],
      faceProfile: { consentedAt: null, samplesCount: 0 },
    },
  ];

  let logs: AccessLogRecord[] = [
    {
      id: 102,
      userId: 2,
      personName: 'Juan Dela Cruz',
      displayId: 'GRD001',
      department: 'Campus Security',
      gateId: 1,
      gateName: 'Main Gate',
      direction: 'IN',
      credentialType: 'RFID',
      faceScore: 0.312,
      decision: 'GRANTED',
      reason: 'FACE_MATCHED',
      scannedAt: '07:12:40 AM',
    },
    {
      id: 101,
      userId: 4,
      personName: 'Prof. Carlo Mendoza',
      displayId: 'FAC104',
      department: 'CCS Faculty',
      gateId: 1,
      gateName: 'Main Gate',
      direction: 'IN',
      credentialType: 'RFID',
      faceScore: null,
      decision: 'DENIED',
      reason: 'USER_INACTIVE',
      scannedAt: '09:38:04 AM',
    },
  ];

  const attemptTokens = new Map<string, AttemptToken>();
  let nextUserId = 5;
  let nextCredId = 7;
  let nextLogId = 103;

  const writeLog = (
    user: PersonRecord | null,
    gate: GateRecord,
    direction: Direction,
    credentialType: CredentialType,
    faceScore: number | null,
    decision: Decision,
    reason: string
  ): AccessLogRecord => {
    const entry: AccessLogRecord = {
      id: nextLogId++,
      userId: user?.id ?? null,
      personName: user?.fullName ?? 'Unknown',
      displayId: user?.displayId ?? 'UNKNOWN',
      department: user?.department ?? 'N/A',
      gateId: gate.id,
      gateName: gate.name,
      direction,
      credentialType,
      faceScore,
      decision,
      reason,
      scannedAt: new Date().toLocaleTimeString(),
    };
    logs = [entry, ...logs.slice(0, 199)];
    if (user && decision === 'GRANTED') {
      user.isInside = direction === 'IN';
    }
    return entry;
  };

  app.post('/api/v1/login', (req, res) => {
    const { display_id, password } = req.body as { display_id?: string; password?: string };
    const found = users.find(
      (u) =>
        u.displayId.toLowerCase() === String(display_id ?? '').trim().toLowerCase() &&
        (u.role === 'admin' || u.role === 'guard')
    );
    if (!found || password !== 'Password123!') {
      res.status(401).json({ message: 'Invalid admin or guard credentials.' });
      return;
    }
    res.json({ token: crypto.randomBytes(16).toString('hex'), user: found });
  });

  app.post('/api/v1/logout', (_req, res) => {
    res.json({ status: 'logged_out' });
  });

  app.get('/api/v1/monitoring', (req, res) => {
    const gateId = String(req.query.gate_id ?? '');
    const direction = String(req.query.direction ?? '');
    const decision = String(req.query.decision ?? '');
    const search = String(req.query.search ?? '').trim().toLowerCase();

    const filtered = logs.filter((l) => {
      if (gateId && String(l.gateId) !== gateId) return false;
      if (direction && l.direction !== direction) return false;
      if (decision && l.decision !== decision) return false;
      if (
        search &&
        !l.personName.toLowerCase().includes(search) &&
        !l.displayId.toLowerCase().includes(search)
      ) {
        return false;
      }
      return true;
    });

    res.json({
      insideCount: users.filter((u) => u.isInside).length,
      entriesToday: logs.filter((l) => l.direction === 'IN' && l.decision === 'GRANTED').length,
      exitsToday: logs.filter((l) => l.direction === 'OUT' && l.decision === 'GRANTED').length,
      gates,
      logs: filtered,
    });
  });

  app.get('/api/v1/users', (_req, res) => {
    res.json({ data: users });
  });

  app.post('/api/v1/users', (req, res) => {
    const body = req.body as Partial<PersonRecord> & { display_id?: string; full_name?: string };
    const displayId = (body.display_id ?? body.displayId ?? '').trim();
    const fullName = (body.full_name ?? body.fullName ?? '').trim();
    const email = (body.email ?? '').trim();
    if (!displayId || !fullName || !email) {
      res.status(422).json({ message: 'display_id, full_name, and email are required.' });
      return;
    }
    const created: PersonRecord = {
      id: nextUserId++,
      displayId,
      fullName,
      email,
      role: body.role === 'admin' || body.role === 'guard' ? body.role : null,
      department: (body.department ?? 'General').trim(),
      status: body.status === 'suspended' ? 'suspended' : 'active',
      isInside: false,
      credentials: [],
      faceProfile: { consentedAt: null, samplesCount: 0 },
    };
    users.unshift(created);
    res.status(201).json({ data: created });
  });

  app.post('/api/v1/users/:id/credentials', (req, res) => {
    const user = users.find((u) => u.id === Number(req.params.id));
    if (!user) {
      res.status(404).json({ message: 'Person not found.' });
      return;
    }
    const { type, value } = req.body as { type?: CredentialType; value?: string };
    if (!type || !value?.trim()) {
      res.status(422).json({ message: 'Credential type and value are required.' });
      return;
    }
    user.credentials.push({ id: nextCredId++, type, value: value.trim(), active: true });
    res.status(201).json({ data: user });
  });

  app.patch('/api/v1/users/:id/credentials/:credId/toggle', (req, res) => {
    const user = users.find((u) => u.id === Number(req.params.id));
    const cred = user?.credentials.find((c) => c.id === Number(req.params.credId));
    if (!user || !cred) {
      res.status(404).json({ message: 'Credential not found.' });
      return;
    }
    cred.active = !cred.active;
    res.json({ data: user });
  });

  app.post('/api/v1/users/:id/face-profile', (req, res) => {
    const user = users.find((u) => u.id === Number(req.params.id));
    if (!user) {
      res.status(404).json({ message: 'Person not found.' });
      return;
    }
    const { consented } = req.body as { consented?: boolean };
    if (!consented) {
      res.status(422).json({ message: 'Consent is required before capturing a face profile.' });
      return;
    }
    user.faceProfile.consentedAt ??= new Date().toISOString();
    user.faceProfile.samplesCount += 1;
    res.json({ data: user });
  });

  app.post('/api/v1/gate/scan', (req, res) => {
    const { gate_id, direction, credential_type, credential_value } = req.body as {
      gate_id?: number;
      direction?: Direction;
      credential_type?: CredentialType;
      credential_value?: string;
    };
    const gate = gates.find((g) => g.id === Number(gate_id));
    if (!gate || !direction || !credential_type || !credential_value) {
      res.status(422).json({ message: 'Invalid scan request.' });
      return;
    }

    const person = users.find((u) =>
      u.credentials.some(
        (c) => c.active && c.type === credential_type && c.value === credential_value.trim()
      )
    );
    const cred = person?.credentials.find(
      (c) => c.active && c.type === credential_type && c.value === credential_value.trim()
    );

    if (!person || !cred) {
      writeLog(null, gate, direction, credential_type, null, 'DENIED', 'CREDENTIAL_NOT_FOUND');
      res.status(404).json({ message: 'CREDENTIAL_NOT_FOUND' });
      return;
    }

    const token = crypto.randomBytes(16).toString('hex');
    attemptTokens.set(token, {
      credentialId: cred.id,
      userId: person.id,
      gateId: gate.id,
      direction,
      credentialType: credential_type,
      expiresAt: Date.now() + ATTEMPT_TTL_MS,
    });

    res.json({ attemptToken: token, person, credentialType: credential_type });
  });

  app.post('/api/v1/gate/verify', (req, res) => {
    const { attempt_token, gate_id, direction, distance } = req.body as {
      attempt_token?: string;
      gate_id?: number;
      direction?: Direction;
      distance?: number;
    };
    const gate = gates.find((g) => g.id === Number(gate_id));
    if (!gate || !attempt_token || !direction || typeof distance !== 'number') {
      res.status(422).json({ message: 'Invalid verification payload.' });
      return;
    }

    // 1. Attempt token valid (60s TTL)
    const tokenRecord = attemptTokens.get(attempt_token);
    if (!tokenRecord || tokenRecord.expiresAt < Date.now() || tokenRecord.gateId !== gate.id) {
      attemptTokens.delete(attempt_token);
      const log = writeLog(null, gate, direction, 'BARCODE', null, 'DENIED', 'ATTEMPT_TOKEN_INVALID');
      res.json({ decision: 'DENIED', reason: 'ATTEMPT_TOKEN_INVALID', faceScore: null, log });
      return;
    }

    // 2. Credential valid
    const person = users.find((u) => u.id === tokenRecord.userId);
    const cred = person?.credentials.find((c) => c.id === tokenRecord.credentialId && c.active);
    if (!person || !cred) {
      attemptTokens.delete(attempt_token);
      const log = writeLog(person ?? null, gate, direction, tokenRecord.credentialType, null, 'DENIED', 'CREDENTIAL_INVALID');
      res.json({ decision: 'DENIED', reason: 'CREDENTIAL_INVALID', faceScore: null, log });
      return;
    }

    // 3. Person active
    if (person.status !== 'active') {
      attemptTokens.delete(attempt_token);
      const log = writeLog(person, gate, direction, cred.type, null, 'DENIED', 'USER_INACTIVE');
      res.json({ decision: 'DENIED', reason: 'USER_INACTIVE', faceScore: null, log });
      return;
    }

    // 4. Direction matches presence
    const presenceValid =
      (direction === 'IN' && !person.isInside) || (direction === 'OUT' && person.isInside);
    if (!presenceValid) {
      attemptTokens.delete(attempt_token);
      const log = writeLog(person, gate, direction, cred.type, null, 'DENIED', 'PRESENCE_MISMATCH');
      res.json({ decision: 'DENIED', reason: 'PRESENCE_MISMATCH', faceScore: null, log });
      return;
    }

    // 5. Face match
    if (person.faceProfile.samplesCount === 0 || !person.faceProfile.consentedAt) {
      attemptTokens.delete(attempt_token);
      const log = writeLog(person, gate, direction, cred.type, null, 'DENIED', 'FACE_NOT_ENROLLED');
      res.json({ decision: 'DENIED', reason: 'FACE_NOT_ENROLLED', faceScore: null, log });
      return;
    }

    if (distance <= STRICT_THRESHOLD) {
      attemptTokens.delete(attempt_token);
      const log = writeLog(person, gate, direction, cred.type, distance, 'GRANTED', 'FACE_MATCHED');
      res.json({ decision: 'GRANTED', reason: 'FACE_MATCHED', faceScore: distance, log });
      return;
    }

    if (distance <= LOOSE_THRESHOLD) {
      res.json({ decision: 'RETRY', reason: 'FACE_RETRY', faceScore: distance, log: null });
      return;
    }

    attemptTokens.delete(attempt_token);
    const log = writeLog(person, gate, direction, cred.type, distance, 'DENIED', 'FACE_MISMATCH');
    res.json({ decision: 'DENIED', reason: 'FACE_MISMATCH', faceScore: distance, log });
  });

  if (process.env.NODE_ENV !== 'production') {
    app.get('/@vite/client', (_req, res) => {
      res.type('application/javascript').send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return { data: {}, accept() {}, acceptExports() {}, dispose() {}, prune() {}, invalidate() {}, decline() {}, on() {}, off() {}, send() {} };
}
export function injectQuery(url) { return url; }
export class ErrorOverlay {}
`);
    });

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distPath, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`PinnaCle Gate API server listening on port ${port}`);
  });
}

void startServer();
