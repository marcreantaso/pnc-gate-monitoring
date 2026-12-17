import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { gateApi } from '../src/services/api';
import { useTerminalStore } from '../src/stores/terminal';

vi.mock('../src/services/api', () => ({
  gateApi: {
    scanGate: vi.fn(),
    verifyGate: vi.fn(),
  },
  extractApiError: (_err: unknown, fallback: string) => fallback,
}));

const person = {
  id: 3, displayId: '2026-0001', fullName: 'Test Student', email: 's@example.com',
  role: null, department: 'BSCS', program: 'BSCS', yearLevel: '3', section: 'A',
  status: 'active', isInside: false, credentials: [],
  faceProfile: { consentedAt: null, samplesCount: 1 },
};

describe('terminal store', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
  });

  it('moves to FACE phase after a successful scan and records liveness requirement', async () => {
    vi.mocked(gateApi.scanGate).mockResolvedValue({
      attemptToken: 'tok',
      person,
      credentialType: 'BARCODE',
      faceRequired: true,
      livenessRequired: true,
    } as never);

    const terminal = useTerminalStore();
    terminal.credentialValue = 'TEST-0001';
    await terminal.scan();

    expect(terminal.phase).toBe('FACE');
    expect(terminal.livenessRequired).toBe(true);
    expect(terminal.scannedPerson?.displayId).toBe('2026-0001');
  });

  it('stays on FACE phase when verification returns RETRY', async () => {
    vi.mocked(gateApi.scanGate).mockResolvedValue({
      attemptToken: 'tok', person, credentialType: 'BARCODE', faceRequired: true, livenessRequired: false,
    } as never);
    vi.mocked(gateApi.verifyGate).mockResolvedValue({
      decision: 'RETRY', reason: 'FACE_RETRY', faceScore: 0.5, log: null,
    } as never);

    const terminal = useTerminalStore();
    terminal.credentialValue = 'TEST-0001';
    await terminal.scan();
    const committed = await terminal.verifyFace(new Array(128).fill(0.05));

    expect(committed).toBe(false);
    expect(terminal.phase).toBe('FACE');
    expect(terminal.errorMessage).toContain('FACE_RETRY');
  });

  it('moves to RESULT on a granted verification', async () => {
    vi.mocked(gateApi.scanGate).mockResolvedValue({
      attemptToken: 'tok', person, credentialType: 'BARCODE', faceRequired: true, livenessRequired: false,
    } as never);
    vi.mocked(gateApi.verifyGate).mockResolvedValue({
      decision: 'GRANTED', reason: 'FACE_MATCHED', faceScore: 0.1, log: null,
    } as never);

    const terminal = useTerminalStore();
    terminal.credentialValue = 'TEST-0001';
    await terminal.scan();
    const committed = await terminal.verifyFace(new Array(128).fill(0.05));

    expect(committed).toBe(true);
    expect(terminal.phase).toBe('RESULT');
    expect(terminal.result?.decision).toBe('GRANTED');
  });
});
