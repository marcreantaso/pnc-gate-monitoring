import React, { useEffect, useState } from 'react';
import {
  ASSETS,
  CredentialType,
  Decision,
  DemoAccount,
  Direction,
  GateInfo,
  VisitorRecord,
} from '../types';

type KioskPhase = 'IDLE' | 'CREDENTIAL_OK' | 'GRANTED' | 'OVERRIDE' | 'RETRY' | 'DENIED';

interface PipelineStep {
  label: string;
  status: 'pending' | 'pass' | 'fail';
  detail: string;
}

interface GateTerminalProps {
  gates: GateInfo[];
  accounts: DemoAccount[];
  visitors: VisitorRecord[];
  strictThreshold: number;
  looseThreshold: number;
  onExitTerminal: () => void;
  onCommitDecision: (payload: {
    gate: GateInfo;
    direction: Direction;
    credentialType: CredentialType;
    account: DemoAccount | null;
    visitor: VisitorRecord | null;
    decision: Decision;
    faceScore: number | null;
    reason: string;
  }) => void;
}

export const GateTerminal: React.FC<GateTerminalProps> = ({
  gates,
  accounts,
  visitors,
  strictThreshold,
  looseThreshold,
  onExitTerminal,
  onCommitDecision,
}) => {
  const [selectedGateId, setSelectedGateId] = useState<number>(gates[0]?.id ?? 1);
  const [direction, setDirection] = useState<Direction>('IN');
  const [credType, setCredType] = useState<CredentialType>('BARCODE');
  const [codeInput, setCodeInput] = useState('2302510');
  const [phase, setPhase] = useState<KioskPhase>('IDLE');
  const [matchedAccount, setMatchedAccount] = useState<DemoAccount | null>(null);
  const [matchedVisitor, setMatchedVisitor] = useState<VisitorRecord | null>(null);
  const [probeType, setProbeType] = useState<'genuine' | 'impostor'>('genuine');
  const [faceScore, setFaceScore] = useState<number | null>(null);
  const [message, setMessage] = useState('');
  const [clock, setClock] = useState(new Date().toLocaleTimeString());
  const [overrideOpen, setOverrideOpen] = useState(false);
  const [overrideReason, setOverrideReason] = useState('');
  const [pipeline, setPipeline] = useState<PipelineStep[]>([
    { label: '1. Attempt Token', status: 'pending', detail: 'Waiting for scan' },
    { label: '2. Credential Check', status: 'pending', detail: 'BARCODE / RFID / QR' },
    { label: '3. Person Status', status: 'pending', detail: 'Active check' },
    { label: '4. Access Rule', status: 'pending', detail: 'Day & time window' },
    { label: '5. Anti-Passback', status: 'pending', detail: 'Presence check' },
    { label: '6. 1:1 Face Match', status: 'pending', detail: `Strict <= ${strictThreshold}` },
    { label: '7. DB Log & Broadcast', status: 'pending', detail: 'Atomic transaction' },
  ]);

  const activeGate = gates.find((g) => g.id === selectedGateId) ?? gates[0];

  useEffect(() => {
    const timer = window.setInterval(() => setClock(new Date().toLocaleTimeString()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const resetTerminal = () => {
    setPhase('IDLE');
    setMatchedAccount(null);
    setMatchedVisitor(null);
    setFaceScore(null);
    setMessage('');
    setOverrideOpen(false);
    setOverrideReason('');
    setPipeline([
      { label: '1. Attempt Token', status: 'pending', detail: 'Waiting for scan' },
      { label: '2. Credential Check', status: 'pending', detail: 'BARCODE / RFID / QR' },
      { label: '3. Person Status', status: 'pending', detail: 'Active check' },
      { label: '4. Access Rule', status: 'pending', detail: 'Day & time window' },
      { label: '5. Anti-Passback', status: 'pending', detail: 'Presence check' },
      { label: '6. 1:1 Face Match', status: 'pending', detail: `Strict <= ${strictThreshold}` },
      { label: '7. DB Log & Broadcast', status: 'pending', detail: 'Atomic transaction' },
    ]);
  };

  const handleStep1Scan = (customValue?: string, customType?: CredentialType) => {
    const value = (customValue ?? codeInput).trim();
    const type = customType ?? credType;
    if (!value) return;

    // Visitor QR check
    if (type === 'QR' && value.startsWith('PNC-V.')) {
      const visitor = visitors.find((v) => v.qrToken === value);
      if (!visitor) {
        setPhase('DENIED');
        setMessage('Visitor QR signature not found.');
        return;
      }
      if (visitor.status === 'completed' || visitor.status === 'cancelled') {
        setPhase('DENIED');
        setMessage(`Visitor QR pass is ${visitor.status} and cannot be reused.`);
        onCommitDecision({
          gate: activeGate,
          direction,
          credentialType: type,
          account: null,
          visitor,
          decision: 'DENIED',
          faceScore: null,
          reason: 'VISITOR_QR_REUSED',
        });
        return;
      }
      if (direction === 'IN' && visitor.status !== 'pending') {
        setPhase('DENIED');
        setMessage('Visitor has already checked in.');
        return;
      }
      if (direction === 'OUT' && visitor.status !== 'checked_in') {
        setPhase('DENIED');
        setMessage('Visitor has not checked in yet.');
        return;
      }

      setMatchedVisitor(visitor);
      setMatchedAccount(null);
      setPhase('GRANTED');
      setMessage('Visitor QR pass verified. Gate relay opened.');
      setPipeline([
        { label: '1. Attempt Token', status: 'pass', detail: 'Single-use 60s token issued' },
        { label: '2. Credential Check', status: 'pass', detail: 'HMAC-SHA256 QR valid' },
        { label: '3. Person Status', status: 'pass', detail: 'Within valid time window' },
        { label: '4. Access Rule', status: 'pass', detail: 'Visitor pass allowed' },
        { label: '5. Anti-Passback', status: 'pass', detail: `Visitor ${direction} valid` },
        { label: '6. 1:1 Face Match', status: 'pass', detail: 'Skipped (visitor rule)' },
        { label: '7. DB Log & Broadcast', status: 'pass', detail: 'Visitor status & log committed' },
      ]);
      onCommitDecision({
        gate: activeGate,
        direction,
        credentialType: type,
        account: null,
        visitor,
        decision: 'GRANTED',
        faceScore: null,
        reason: 'VISITOR_PASS_VALID',
      });
      return;
    }

    // Regular student/faculty/staff credential lookup
    const account = accounts.find((a) =>
      a.credentials.some((c) => c.active && c.type === type && c.value === value)
    );

    if (!account) {
      setPhase('DENIED');
      setMessage(`No active ${type} credential matches "${value}".`);
      setPipeline((prev) =>
        prev.map((s, idx) =>
          idx === 1 ? { ...s, status: 'fail', detail: 'Credential not found' } : s
        )
      );
      return;
    }

    if (account.status !== 'active') {
      setMatchedAccount(account);
      setPhase('DENIED');
      setMessage(`Account status is ${account.status}. Entry denied.`);
      setPipeline([
        { label: '1. Attempt Token', status: 'pass', detail: 'Token generated' },
        { label: '2. Credential Check', status: 'pass', detail: `${type} active` },
        { label: '3. Person Status', status: 'fail', detail: `Status: ${account.status}` },
        { label: '4. Access Rule', status: 'pending', detail: 'Halted' },
        { label: '5. Anti-Passback', status: 'pending', detail: 'Halted' },
        { label: '6. 1:1 Face Match', status: 'pending', detail: 'Halted' },
        { label: '7. DB Log & Broadcast', status: 'fail', detail: 'Denial logged & alert raised' },
      ]);
      onCommitDecision({
        gate: activeGate,
        direction,
        credentialType: type,
        account,
        visitor: null,
        decision: 'DENIED',
        faceScore: null,
        reason: 'USER_INACTIVE',
      });
      return;
    }

    setMatchedAccount(account);
    setMatchedVisitor(null);
    setPhase('CREDENTIAL_OK');
    setMessage('Credential verified. Look at camera and blink to complete 1:1 verification.');
    setPipeline([
      { label: '1. Attempt Token', status: 'pass', detail: 'Token active (60s TTL)' },
      { label: '2. Credential Check', status: 'pass', detail: `${type} valid` },
      { label: '3. Person Status', status: 'pass', detail: 'Active' },
      { label: '4. Access Rule', status: 'pending', detail: 'Checked on verify' },
      { label: '5. Anti-Passback', status: 'pending', detail: 'Checked on verify' },
      { label: '6. 1:1 Face Match', status: 'pending', detail: 'Awaiting face probe' },
      { label: '7. DB Log & Broadcast', status: 'pending', detail: 'Waiting' },
    ]);
  };

  const runStep2Decision = (mode: 'match' | 'retry' | 'mismatch' | 'outside_hours') => {
    if (!matchedAccount) return;

    // Step 4: Access rule check
    if (mode === 'outside_hours') {
      setPhase('DENIED');
      setMessage('Access rule: Students are not permitted outside 06:00–21:30.');
      setPipeline([
        { label: '1. Attempt Token', status: 'pass', detail: 'Valid' },
        { label: '2. Credential Check', status: 'pass', detail: 'Valid' },
        { label: '3. Person Status', status: 'pass', detail: 'Active' },
        { label: '4. Access Rule', status: 'fail', detail: 'Outside allowed hours' },
        { label: '5. Anti-Passback', status: 'pending', detail: 'Halted' },
        { label: '6. 1:1 Face Match', status: 'pending', detail: 'Halted' },
        { label: '7. DB Log & Broadcast', status: 'fail', detail: 'Denial logged & alert raised' },
      ]);
      onCommitDecision({
        gate: activeGate,
        direction,
        credentialType: credType,
        account: matchedAccount,
        visitor: null,
        decision: 'DENIED',
        faceScore: null,
        reason: 'OUTSIDE_ACCESS_HOURS',
      });
      return;
    }

    // Step 5: Anti-passback check
    const antiPassbackValid =
      (direction === 'IN' && !matchedAccount.isInside) ||
      (direction === 'OUT' && matchedAccount.isInside);

    if (!antiPassbackValid) {
      const msg =
        direction === 'IN'
          ? 'Anti-passback: User is already marked INSIDE campus.'
          : 'Anti-passback: User has no active campus ENTRY.';
      setPhase('DENIED');
      setMessage(msg);
      setPipeline([
        { label: '1. Attempt Token', status: 'pass', detail: 'Valid' },
        { label: '2. Credential Check', status: 'pass', detail: 'Valid' },
        { label: '3. Person Status', status: 'pass', detail: 'Active' },
        { label: '4. Access Rule', status: 'pass', detail: 'Within hours' },
        { label: '5. Anti-Passback', status: 'fail', detail: msg },
        { label: '6. 1:1 Face Match', status: 'pending', detail: 'Halted' },
        { label: '7. DB Log & Broadcast', status: 'fail', detail: 'Alert raised' },
      ]);
      onCommitDecision({
        gate: activeGate,
        direction,
        credentialType: credType,
        account: matchedAccount,
        visitor: null,
        decision: 'DENIED',
        faceScore: null,
        reason: 'ANTI_PASSBACK_VIOLATION',
      });
      return;
    }

    // Step 6: 1:1 Face Match
    if (mode === 'retry') {
      const score = Number(((strictThreshold + looseThreshold) / 2).toFixed(4));
      setProbeType('genuine');
      setFaceScore(score);
      setPhase('RETRY');
      setMessage(`Face distance ${score} is in retry zone (${strictThreshold}–${looseThreshold}). Adjust lighting.`);
      return;
    }

    if (mode === 'mismatch') {
      const score = 0.8412;
      setProbeType('impostor');
      setFaceScore(score);
      setPhase('DENIED');
      setMessage(`Face mismatch (distance ${score} > loose ${looseThreshold}). High-severity alert raised.`);
      setPipeline([
        { label: '1. Attempt Token', status: 'pass', detail: 'Valid' },
        { label: '2. Credential Check', status: 'pass', detail: 'Valid' },
        { label: '3. Person Status', status: 'pass', detail: 'Active' },
        { label: '4. Access Rule', status: 'pass', detail: 'Within hours' },
        { label: '5. Anti-Passback', status: 'pass', detail: `${direction} allowed` },
        { label: '6. 1:1 Face Match', status: 'fail', detail: `Distance ${score} > ${looseThreshold}` },
        { label: '7. DB Log & Broadcast', status: 'fail', detail: 'DENIED logged + High Alert' },
      ]);
      onCommitDecision({
        gate: activeGate,
        direction,
        credentialType: credType,
        account: matchedAccount,
        visitor: null,
        decision: 'DENIED',
        faceScore: score,
        reason: 'FACE_MISMATCH',
      });
      return;
    }

    // Match Granted!
    const score = 0.2841;
    setProbeType('genuine');
    setFaceScore(score);
    setPhase('GRANTED');
    setMessage(`Identity verified (1:1 distance ${score} <= ${strictThreshold}). Gate relay opened.`);
    setPipeline([
      { label: '1. Attempt Token', status: 'pass', detail: 'Consumed' },
      { label: '2. Credential Check', status: 'pass', detail: `${credType} active` },
      { label: '3. Person Status', status: 'pass', detail: 'Active' },
      { label: '4. Access Rule', status: 'pass', detail: 'Within schedule' },
      { label: '5. Anti-Passback', status: 'pass', detail: `${direction} allowed` },
      { label: '6. 1:1 Face Match', status: 'pass', detail: `Distance ${score} <= ${strictThreshold}` },
      { label: '7. DB Log & Broadcast', status: 'pass', detail: 'Presence updated & AccessLogged sent' },
    ]);
    onCommitDecision({
      gate: activeGate,
      direction,
      credentialType: credType,
      account: matchedAccount,
      visitor: null,
      decision: 'GRANTED',
      faceScore: score,
      reason: 'FACE_MATCHED',
    });
  };

  const confirmOverride = (e: React.FormEvent) => {
    e.preventDefault();
    if (!matchedAccount || overrideReason.trim().length < 5) return;
    setOverrideOpen(false);
    setPhase('OVERRIDE');
    setMessage(`Guard override approved: ${overrideReason.trim()}`);
    setPipeline((prev) =>
      prev.map((s, idx) =>
        idx === 6 ? { ...s, status: 'pass', detail: 'OVERRIDE logged & Presence updated' } : s
      )
    );
    onCommitDecision({
      gate: activeGate,
      direction,
      credentialType: credType,
      account: matchedAccount,
      visitor: null,
      decision: 'OVERRIDE',
      faceScore: null,
      reason: overrideReason.trim(),
    });
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg)] text-[var(--text)]">
      {/* Kiosk Header */}
      <header className="h-[68px] border-b border-[var(--border)] bg-[var(--surface)] px-6 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 sm:gap-4">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-full bg-white p-0.5 border border-[var(--border)] shrink-0 overflow-hidden">
              <img
                src={ASSETS.universityCrest}
                alt="University of Cabuyao official seal"
                referrerPolicy="no-referrer"
                className="h-full w-full object-contain"
              />
            </div>
            <span className="text-lg font-extrabold whitespace-nowrap">
              <span className="text-[var(--brand-500)]">P</span>innaCle Gate
            </span>
          </div>
          <span className="text-[var(--text-muted)]">|</span>
          <select
            value={selectedGateId}
            onChange={(e) => {
              setSelectedGateId(Number(e.target.value));
              resetTerminal();
            }}
            aria-label="Select gate terminal"
            className="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-sm font-bold text-[var(--brand-300)]"
          >
            {gates.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
          <div className="flex rounded-full border border-[var(--border)] bg-[var(--surface-2)] p-0.5">
            {(['IN', 'OUT'] as Direction[]).map((dir) => (
              <button
                key={dir}
                type="button"
                onClick={() => {
                  setDirection(dir);
                  resetTerminal();
                }}
                className={`rounded-full px-3.5 py-1 text-xs font-bold transition-colors cursor-pointer ${
                  direction === dir
                    ? 'bg-[var(--brand-500)] text-white'
                    : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                }`}
              >
                {dir}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-4">
          <span className="font-mono-tabular text-sm font-semibold text-[var(--text)]">{clock}</span>
          <span className="text-xs font-bold text-[var(--success)]">Online</span>
          <button
            type="button"
            onClick={onExitTerminal}
            className="rounded-full border border-[var(--border)] bg-[var(--surface-2)] hover:bg-[var(--surface)] px-4 py-1.5 text-xs font-semibold text-[var(--text)] cursor-pointer"
          >
            Back to Dashboard
          </button>
        </div>
      </header>

      {/* Main Kiosk Stage + 7-Step Pipeline Visual */}
      <main className="flex-1 p-6 max-w-6xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-5">
          {phase === 'IDLE' && (
            <div className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8 text-center space-y-6">
              <div className="flex flex-col items-center gap-3">
                <div className="h-16 w-16 rounded-full bg-white p-1 border border-[var(--border)] shadow-sm overflow-hidden">
                  <img
                    src={ASSETS.universityCrest}
                    alt="University of Cabuyao official seal"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-contain"
                  />
                </div>
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.2em] text-[var(--brand-300)]">
                    Step 1 · Credential Authentication
                  </p>
                  <h1 className="mt-1.5 text-2xl font-extrabold text-[var(--text)]">
                    Tap RFID Card, Scan Barcode, or Present QR Pass
                  </h1>
                  <p className="mt-1 text-sm text-[var(--text-muted)]">
                    {activeGate.name} · {direction === 'IN' ? 'Campus Entry Lane' : 'Campus Exit Lane'}
                  </p>
                </div>
              </div>

              <div className="flex justify-center gap-2">
                {(['BARCODE', 'RFID', 'QR'] as CredentialType[]).map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setCredType(type)}
                    className={`rounded-full px-5 py-2 text-xs font-bold transition-colors cursor-pointer ${
                      credType === type
                        ? 'bg-[var(--brand-500)] text-white'
                        : 'border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-muted)]'
                    }`}
                  >
                    {type}
                  </button>
                ))}
              </div>

              <form
                className="max-w-md mx-auto flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  handleStep1Scan();
                }}
              >
                <input
                  type="text"
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value)}
                  placeholder="Scan or type credential value..."
                  className="flex-1 rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-4 py-2.5 text-sm font-mono-tabular text-[var(--text)] focus:border-[var(--brand-500)] focus:outline-none"
                />
                <button
                  type="submit"
                  className="rounded-full bg-[var(--brand-500)] hover:bg-[var(--brand-600)] px-6 py-2.5 text-xs font-bold uppercase tracking-widest text-white cursor-pointer"
                >
                  Scan
                </button>
              </form>

              <div className="border-t border-[var(--border)] pt-5 space-y-2">
                <p className="text-xs text-[var(--text-muted)]">Interactive Thesis Demo Presets</p>
                <div className="flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setCredType('BARCODE');
                      setCodeInput('2302510');
                      handleStep1Scan('2302510', 'BARCODE');
                    }}
                    className="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] hover:border-[var(--brand-500)] px-3 py-1.5 text-xs font-semibold cursor-pointer"
                  >
                    Student Barcode (2302510)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCredType('RFID');
                      setCodeInput('RFID-FAC104');
                      handleStep1Scan('RFID-FAC104', 'RFID');
                    }}
                    className="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] hover:border-[var(--danger)] px-3 py-1.5 text-xs font-semibold cursor-pointer"
                  >
                    Suspended Faculty (FAC104)
                  </button>
                  {visitors[0] && (
                    <button
                      type="button"
                      onClick={() => {
                        setCredType('QR');
                        setCodeInput(visitors[0].qrToken);
                        handleStep1Scan(visitors[0].qrToken, 'QR');
                      }}
                      className="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] hover:border-[var(--brand-500)] px-3 py-1.5 text-xs font-semibold cursor-pointer"
                    >
                      Visitor QR ({visitors[0].fullName})
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {(phase === 'CREDENTIAL_OK' || phase === 'RETRY') && matchedAccount && (
            <div className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-widest text-[var(--brand-300)]">
                    Step 2 · 1:1 Facial Verification
                  </p>
                  <h2 className="text-2xl font-extrabold text-[var(--text)]">
                    {matchedAccount.fullName}
                  </h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    {matchedAccount.displayId} · {matchedAccount.department} · Enrolled samples:{' '}
                    <span className="tabular-nums">{matchedAccount.faceSamples}</span>
                  </p>
                </div>
                <span className="text-xs font-bold text-[var(--brand-300)]">
                  Blink Liveness: Ready
                </span>
              </div>

              {phase === 'RETRY' && (
                <div className="rounded-[var(--radius-input)] border border-[var(--warning)] bg-[var(--warning)]/15 p-3 text-xs font-semibold text-[var(--warning)]">
                  {message}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                <div className="relative rounded-[var(--radius-card)] overflow-hidden border border-[var(--brand-500)] bg-[var(--surface-2)] aspect-square max-h-64 mx-auto w-full">
                  <img
                    src={probeType === 'genuine' ? ASSETS.studentFace : ASSETS.impostorFace}
                    alt="Live gate camera face probe"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                  <div className="absolute inset-x-3 bottom-3 rounded-[var(--radius-input)] bg-black/75 px-3 py-1.5 text-[11px] font-mono-tabular text-white flex justify-between">
                    <span>128-D Vector Extracted</span>
                    <span>EAR: 0.28</span>
                  </div>
                </div>

                <div className="space-y-2.5 text-left">
                  <p className="text-xs font-semibold text-[var(--text-muted)]">
                    Simulate 1:1 Face Probe Outcome
                  </p>
                  <button
                    type="button"
                    onClick={() => runStep2Decision('match')}
                    className="w-full rounded-full bg-[var(--brand-500)] hover:bg-[var(--brand-600)] px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-white cursor-pointer"
                  >
                    Genuine Student Match (0.28)
                  </button>
                  <button
                    type="button"
                    onClick={() => runStep2Decision('retry')}
                    className="w-full rounded-full border border-[var(--warning)] bg-[var(--surface-2)] hover:bg-[var(--warning)]/15 px-4 py-2 text-xs font-bold text-[var(--warning)] cursor-pointer"
                  >
                    Grey-Zone Retry (0.52)
                  </button>
                  <button
                    type="button"
                    onClick={() => runStep2Decision('mismatch')}
                    className="w-full rounded-full border border-[var(--danger)] bg-[var(--surface-2)] hover:bg-[var(--danger)]/15 px-4 py-2 text-xs font-bold text-[var(--danger)] cursor-pointer"
                  >
                    Impostor Mismatch (0.84)
                  </button>
                  <button
                    type="button"
                    onClick={() => runStep2Decision('outside_hours')}
                    className="w-full rounded-full border border-[var(--border)] bg-[var(--surface-2)] hover:bg-[var(--surface)] px-4 py-2 text-xs font-semibold text-[var(--text-muted)] cursor-pointer"
                  >
                    Simulate Outside Access Hours
                  </button>
                </div>
              </div>

              <div className="flex justify-between items-center pt-2 border-t border-[var(--border)]">
                <button
                  type="button"
                  onClick={() => setOverrideOpen(true)}
                  className="text-xs font-semibold text-[var(--link)] hover:underline cursor-pointer"
                >
                  Guard Manual Override
                </button>
                <button
                  type="button"
                  onClick={resetTerminal}
                  className="rounded-full border border-[var(--border)] px-4 py-1.5 text-xs font-semibold text-[var(--text-muted)] cursor-pointer"
                >
                  Cancel Scan
                </button>
              </div>
            </div>
          )}

          {(phase === 'GRANTED' || phase === 'OVERRIDE' || phase === 'DENIED') && (
            <div
              className="rounded-[var(--radius-card)] p-10 text-center text-white space-y-3"
              style={{
                backgroundColor:
                  phase === 'GRANTED'
                    ? 'var(--success)'
                    : phase === 'OVERRIDE'
                      ? 'var(--brand-600)'
                      : 'var(--danger)',
              }}
            >
              <p className="text-xs font-bold uppercase tracking-[0.25em] opacity-90">
                Gate Relay: {phase === 'DENIED' ? 'LOCKED' : 'OPENED (Simulated 4s)'}
              </p>
              <h2 className="text-4xl font-extrabold uppercase tracking-wider">{phase}</h2>
              <p className="text-xl font-bold">
                {matchedAccount
                  ? `${matchedAccount.fullName} (${matchedAccount.displayId})`
                  : matchedVisitor
                    ? `${matchedVisitor.fullName} (Visitor)`
                    : 'Unrecognized Credential'}
              </p>
              <p className="text-sm font-medium opacity-95">{message}</p>
              {faceScore !== null && (
                <p className="font-mono-tabular text-xs opacity-90">
                  Euclidean distance score: {faceScore}
                </p>
              )}
              <div className="pt-4 flex justify-center gap-3">
                <button
                  type="button"
                  onClick={resetTerminal}
                  className="rounded-full bg-[var(--surface)] px-6 py-2.5 text-xs font-bold uppercase tracking-wider text-[var(--text)] cursor-pointer"
                >
                  Next Person
                </button>
                {phase === 'DENIED' && matchedAccount && (
                  <button
                    type="button"
                    onClick={() => setOverrideOpen(true)}
                    className="rounded-full border border-white/60 px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-white cursor-pointer"
                  >
                    Guard Override
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Right Panel: Institutional Banner + Live 7-Step Decision Pipeline */}
        <aside className="lg:col-span-4 space-y-4">
          <div className="rounded-[var(--radius-card)] border border-[var(--border)] bg-white overflow-hidden shadow-sm">
            <img
              src={ASSETS.universityBanner}
              alt="University of Cabuyao — Pamantasan ng Cabuyao"
              referrerPolicy="no-referrer"
              className="w-full h-auto object-contain block"
            />
          </div>
          <div className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
            <div>
              <h3 className="text-sm font-bold text-[var(--brand-300)]">
                AccessDecisionService Pipeline
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                Server execution order &amp; anti-passback state
              </p>
            </div>
          <div className="space-y-2.5">
            {pipeline.map((step) => (
              <div
                key={step.label}
                className="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] p-3 flex items-start justify-between gap-3"
              >
                <div>
                  <p className="text-xs font-bold text-[var(--text)]">{step.label}</p>
                  <p className="text-[11px] text-[var(--text-muted)]">{step.detail}</p>
                </div>
                <span
                  className={`text-[11px] font-bold uppercase shrink-0 ${
                    step.status === 'pass'
                      ? 'text-[var(--success)]'
                      : step.status === 'fail'
                        ? 'text-[var(--danger)]'
                        : 'text-[var(--text-muted)]'
                  }`}
                >
                  {step.status}
                </span>
              </div>
            ))}
          </div>
          </div>
        </aside>
      </main>

      {/* Guard Override Modal */}
      {overrideOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <form
            onSubmit={confirmOverride}
            className="w-full max-w-md rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-6 space-y-4"
          >
            <h3 className="text-base font-bold text-[var(--brand-300)]">Manual Guard Override</h3>
            <p className="text-xs text-[var(--text-muted)]">
              Logged to <span className="font-mono-tabular">access_logs</span> and{' '}
              <span className="font-mono-tabular">activity_log</span> with your staff ID.
            </p>
            <input
              type="text"
              value={overrideReason}
              onChange={(e) => setOverrideReason(e.target.value)}
              placeholder="Mandatory reason (e.g. Verified physical ID manually)"
              className="w-full rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3.5 py-2.5 text-sm text-[var(--text)]"
              required
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setOverrideOpen(false)}
                className="rounded-full border border-[var(--border)] px-4 py-2 text-xs font-semibold text-[var(--text-muted)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-full bg-[var(--brand-500)] px-5 py-2 text-xs font-bold uppercase tracking-wider text-white cursor-pointer"
              >
                Approve Override
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
