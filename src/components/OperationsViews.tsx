import React, { useState } from 'react';
import {
  AccessLogRecord,
  AccessRuleRecord,
  AlertRecord,
  ASSETS,
  CredentialType,
  DemoAccount,
  GateInfo,
  VisitorRecord,
} from '../types';

/* ---------------- LIVE MONITOR ---------------- */
export const LiveMonitorView: React.FC<{
  logs: AccessLogRecord[];
  gates: GateInfo[];
}> = ({ logs, gates }) => {
  const [gateFilter, setGateFilter] = useState('');
  const [dirFilter, setDirFilter] = useState('');
  const [decFilter, setDecFilter] = useState('');

  const filtered = logs.filter((l) => {
    if (gateFilter && String(l.gateId) !== gateFilter) return false;
    if (dirFilter && l.direction !== dirFilter) return false;
    if (decFilter && l.decision !== decFilter) return false;
    return true;
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[var(--brand-300)]">Live Gate Monitor</h1>
          <p className="text-sm text-[var(--text-muted)]">
            Streaming campus entry and exit events over Laravel Reverb WebSockets.
          </p>
        </div>
        <span className="text-xs font-bold uppercase text-[var(--success)]">Channel Connected</span>
      </div>

      <div className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <select
          value={gateFilter}
          onChange={(e) => setGateFilter(e.target.value)}
          className="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)]"
        >
          <option value="">All Gates</option>
          {gates.map((g) => (
            <option key={g.id} value={String(g.id)}>
              {g.name}
            </option>
          ))}
        </select>
        <select
          value={dirFilter}
          onChange={(e) => setDirFilter(e.target.value)}
          className="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)]"
        >
          <option value="">All Directions</option>
          <option value="IN">IN</option>
          <option value="OUT">OUT</option>
        </select>
        <select
          value={decFilter}
          onChange={(e) => setDecFilter(e.target.value)}
          className="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)]"
        >
          <option value="">All Decisions</option>
          <option value="GRANTED">GRANTED</option>
          <option value="DENIED">DENIED</option>
          <option value="OVERRIDE">OVERRIDE</option>
        </select>
      </div>

      <div className="overflow-x-auto rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)]">
        <table className="w-full text-left text-sm border-collapse">
          <thead className="border-b border-[var(--border)] bg-[var(--surface-2)] text-xs uppercase text-[var(--text-muted)]">
            <tr>
              <th className="px-4 py-3">Time</th>
              <th className="px-4 py-3">Person</th>
              <th className="px-4 py-3">Gate / Dir</th>
              <th className="px-4 py-3">Method</th>
              <th className="px-4 py-3">Reason</th>
              <th className="px-4 py-3 text-right">Decision</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((row) => (
              <tr
                key={row.id}
                className={`border-b border-[var(--border)] last:border-none ${
                  row.decision === 'DENIED' ? 'bg-[var(--danger)]/15' : ''
                }`}
              >
                <td className="px-4 py-3 font-mono-tabular text-xs text-[var(--text-muted)]">{row.scannedAt}</td>
                <td className="px-4 py-3 font-semibold">
                  {row.personName}{' '}
                  <span className="text-xs font-mono-tabular text-[var(--text-muted)]">({row.displayId})</span>
                </td>
                <td className="px-4 py-3 text-xs">{row.gateName} · {row.direction}</td>
                <td className="px-4 py-3 font-mono-tabular text-xs text-[var(--text-muted)]">{row.credentialType}</td>
                <td className="px-4 py-3 text-xs text-[var(--text-muted)]">{row.reason}</td>
                <td className="px-4 py-3 text-right text-xs font-bold uppercase">
                  <span
                    className={
                      row.decision === 'GRANTED'
                        ? 'text-[var(--success)]'
                        : row.decision === 'OVERRIDE'
                          ? 'text-[var(--brand-300)]'
                          : 'text-[var(--danger)]'
                    }
                  >
                    {row.decision}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

/* ---------------- ENTRY LOGS ---------------- */
export const EntryLogsView: React.FC<{ logs: AccessLogRecord[] }> = ({ logs }) => {
  const [search, setSearch] = useState('');
  const filtered = logs.filter((l) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      l.personName.toLowerCase().includes(q) ||
      l.displayId.toLowerCase().includes(q) ||
      l.reason.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-[var(--brand-300)]">Entry &amp; Exit Logs</h1>
        <p className="text-sm text-[var(--text-muted)]">
          Indexed transaction history across <span className="font-mono-tabular">access_logs</span>.
        </p>
      </div>
      <div className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-4">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by ID number, person name, or reason..."
          className="w-full rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-4 py-2.5 text-sm text-[var(--text)]"
        />
      </div>
      <div className="overflow-x-auto rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)]">
        <table className="w-full text-left text-sm border-collapse">
          <thead className="border-b border-[var(--border)] bg-[var(--surface-2)] text-xs uppercase text-[var(--text-muted)]">
            <tr>
              <th className="px-4 py-3">Time</th>
              <th className="px-4 py-3">ID</th>
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Gate</th>
              <th className="px-4 py-3">Method</th>
              <th className="px-4 py-3 text-right">Face Score</th>
              <th className="px-4 py-3 text-right">Decision</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((row) => (
              <tr key={row.id} className="border-b border-[var(--border)] last:border-none">
                <td className="px-4 py-3 font-mono-tabular text-xs text-[var(--text-muted)]">{row.scannedAt}</td>
                <td className="px-4 py-3 font-mono-tabular text-xs">{row.displayId}</td>
                <td className="px-4 py-3 font-semibold">{row.personName}</td>
                <td className="px-4 py-3 text-xs">{row.gateName} · {row.direction}</td>
                <td className="px-4 py-3 font-mono-tabular text-xs">{row.credentialType}</td>
                <td className="px-4 py-3 text-right font-mono-tabular text-xs">
                  {row.faceScore !== null ? row.faceScore.toFixed(4) : '—'}
                </td>
                <td className="px-4 py-3 text-right text-xs font-bold uppercase">
                  <span
                    className={
                      row.decision === 'GRANTED'
                        ? 'text-[var(--success)]'
                        : row.decision === 'OVERRIDE'
                          ? 'text-[var(--brand-300)]'
                          : 'text-[var(--danger)]'
                    }
                  >
                    {row.decision}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

/* ---------------- USERS & FACE ENROLLMENT ---------------- */
export const UsersView: React.FC<{
  accounts: DemoAccount[];
  onToggleCredential: (userId: number, credId: number) => void;
  onIssueCredential: (userId: number, type: CredentialType, value: string) => void;
  onRecordConsent: (userId: number) => void;
  onEnrollSample: (userId: number) => void;
}> = ({ accounts, onToggleCredential, onIssueCredential, onRecordConsent, onEnrollSample }) => {
  const [selectedId, setSelectedId] = useState<number>(4);
  const [newCredType, setNewCredType] = useState<CredentialType>('BARCODE');
  const [newCredValue, setNewCredValue] = useState('');

  const selected = accounts.find((a) => a.id === selectedId) ?? accounts[0];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-[var(--brand-300)]">Users &amp; Biometric Enrollment</h1>
        <p className="text-sm text-[var(--text-muted)]">
          Manage credentials, RA 10173 privacy consent, and encrypted 128-D face samples.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-5 rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
          {accounts.map((acc) => (
            <button
              key={acc.id}
              type="button"
              onClick={() => setSelectedId(acc.id)}
              className={`w-full text-left px-4 py-3.5 border-b border-[var(--border)] last:border-none flex items-center justify-between transition-colors cursor-pointer ${
                selected.id === acc.id ? 'bg-[var(--brand-900)]' : 'hover:bg-[var(--surface-2)]'
              }`}
            >
              <div>
                <p className="text-sm font-bold text-[var(--text)]">{acc.fullName}</p>
                <p className="text-xs text-[var(--text-muted)] font-mono-tabular">
                  {acc.displayId} · {acc.userType}
                </p>
              </div>
              <span
                className={`text-xs font-bold uppercase ${
                  acc.status === 'active' ? 'text-[var(--success)]' : 'text-[var(--danger)]'
                }`}
              >
                {acc.status}
              </span>
            </button>
          ))}
        </div>

        <div className="lg:col-span-7 space-y-4">
          <div className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-[var(--brand-300)]">{selected.fullName}</h2>
                <p className="text-xs text-[var(--text-muted)]">
                  {selected.displayId} · {selected.department}
                </p>
              </div>
              <span className="text-xs font-bold uppercase text-[var(--text-muted)]">
                {selected.isInside ? 'Inside Campus' : 'Outside'}
              </span>
            </div>

            <div className="border-t border-[var(--border)] pt-4 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Issued Credentials
              </h3>
              <div className="space-y-2">
                {selected.credentials.map((cred) => (
                  <div
                    key={cred.id}
                    className="flex items-center justify-between rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-xs"
                  >
                    <div>
                      <span className="font-bold text-[var(--brand-300)]">{cred.type}</span>{' '}
                      <span className="font-mono-tabular text-[var(--text)]">{cred.value}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onToggleCredential(selected.id, cred.id)}
                      className={`font-bold cursor-pointer ${
                        cred.active ? 'text-[var(--danger)]' : 'text-[var(--success)]'
                      }`}
                    >
                      {cred.active ? 'Deactivate' : 'Reactivate'}
                    </button>
                  </div>
                ))}
              </div>
              <form
                className="flex flex-wrap gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  const val =
                    newCredType === 'QR' && !newCredValue.trim()
                      ? `PNC-U${selected.id}-${Math.random().toString(36).slice(2, 10).toUpperCase()}`
                      : newCredValue.trim();
                  if (!val) return;
                  onIssueCredential(selected.id, newCredType, val);
                  setNewCredValue('');
                }}
              >
                <select
                  value={newCredType}
                  onChange={(e) => setNewCredType(e.target.value as CredentialType)}
                  className="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-xs text-[var(--text)]"
                >
                  <option value="BARCODE">BARCODE</option>
                  <option value="RFID">RFID</option>
                  <option value="QR">QR</option>
                </select>
                <input
                  type="text"
                  value={newCredValue}
                  onChange={(e) => setNewCredValue(e.target.value)}
                  placeholder="Card code or blank for QR"
                  className="flex-1 rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-xs text-[var(--text)]"
                />
                <button
                  type="submit"
                  className="rounded-full bg-[var(--brand-500)] px-4 py-2 text-xs font-bold uppercase text-white cursor-pointer"
                >
                  Issue
                </button>
              </form>
            </div>

            <div className="border-t border-[var(--border)] pt-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  Face Embeddings (Encrypted at Rest)
                </h3>
                <span
                  className={`text-xs font-bold ${
                    selected.consented ? 'text-[var(--success)]' : 'text-[var(--warning)]'
                  }`}
                >
                  {selected.consented ? 'RA 10173 Consent Recorded' : 'Consent Required'}
                </span>
              </div>

              {!selected.consented ? (
                <button
                  type="button"
                  onClick={() => onRecordConsent(selected.id)}
                  className="rounded-full bg-[var(--brand-500)] px-5 py-2 text-xs font-bold uppercase text-white cursor-pointer"
                >
                  Record Biometric Consent
                </button>
              ) : (
                <div className="flex items-center gap-4">
                  <img
                    src={ASSETS.studentFace}
                    alt="Enrollment camera preview"
                    referrerPolicy="no-referrer"
                    className="h-20 w-20 rounded-[var(--radius-input)] object-cover border border-[var(--border)]"
                  />
                  <div className="space-y-2">
                    <p className="text-sm font-semibold text-[var(--text)] tabular-nums">
                      Enrolled Samples: {selected.faceSamples} / 5
                    </p>
                    <button
                      type="button"
                      disabled={selected.faceSamples >= 5}
                      onClick={() => onEnrollSample(selected.id)}
                      className="rounded-full border border-[var(--brand-500)] bg-[var(--brand-900)] px-4 py-1.5 text-xs font-bold text-[var(--brand-300)] disabled:opacity-40 cursor-pointer"
                    >
                      Capture &amp; Encrypt Sample
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

/* ---------------- VISITORS & QR PASS ---------------- */
export const VisitorsView: React.FC<{
  visitors: VisitorRecord[];
  onCreateVisitor: (payload: Omit<VisitorRecord, 'id' | 'qrToken' | 'status'>) => void;
}> = ({ visitors, onCreateVisitor }) => {
  const [createOpen, setCreateOpen] = useState(false);
  const [activePass, setActivePass] = useState<VisitorRecord | null>(null);
  const [fullName, setFullName] = useState('');
  const [contactNo, setContactNo] = useState('');
  const [idPresented, setIdPresented] = useState('');
  const [purpose, setPurpose] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onCreateVisitor({
      fullName,
      contactNo,
      idPresented,
      purpose,
      validFrom: 'Now',
      validUntil: 'Today 06:00 PM',
    });
    setFullName('');
    setContactNo('');
    setIdPresented('');
    setPurpose('');
    setCreateOpen(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[var(--brand-300)]">Visitors &amp; QR Passes</h1>
          <p className="text-sm text-[var(--text-muted)]">
            Pre-register campus visitors with single-cycle signed QR passes.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="rounded-full bg-[var(--brand-500)] px-5 py-2 text-xs font-bold uppercase tracking-wider text-white cursor-pointer"
        >
          Pre-Register Visitor
        </button>
      </div>

      <div className="overflow-x-auto rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)]">
        <table className="w-full text-left text-sm border-collapse">
          <thead className="border-b border-[var(--border)] bg-[var(--surface-2)] text-xs uppercase text-[var(--text-muted)]">
            <tr>
              <th className="px-4 py-3">Visitor</th>
              <th className="px-4 py-3">Purpose</th>
              <th className="px-4 py-3">Valid Window</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Pass</th>
            </tr>
          </thead>
          <tbody>
            {visitors.map((v) => (
              <tr key={v.id} className="border-b border-[var(--border)] last:border-none">
                <td className="px-4 py-3 font-semibold">{v.fullName}</td>
                <td className="px-4 py-3 text-xs text-[var(--text-muted)]">{v.purpose}</td>
                <td className="px-4 py-3 text-xs font-mono-tabular">{v.validFrom} – {v.validUntil}</td>
                <td className="px-4 py-3 text-xs font-bold uppercase text-[var(--brand-300)]">{v.status}</td>
                <td className="px-4 py-3 text-right">
                  <button
                    type="button"
                    onClick={() => setActivePass(v)}
                    className="rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-4 py-1 text-xs font-semibold cursor-pointer"
                  >
                    View QR Pass
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <form
            onSubmit={handleSubmit}
            className="w-full max-w-md rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-6 space-y-3"
          >
            <h3 className="text-base font-bold text-[var(--brand-300)]">Pre-Register Visitor</h3>
            <input
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Visitor Full Name"
              className="w-full rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm"
              required
            />
            <input
              value={contactNo}
              onChange={(e) => setContactNo(e.target.value)}
              placeholder="Contact Number"
              className="w-full rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm"
              required
            />
            <input
              value={idPresented}
              onChange={(e) => setIdPresented(e.target.value)}
              placeholder="Valid ID Presented"
              className="w-full rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm"
              required
            />
            <input
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
              placeholder="Purpose of Visit"
              className="w-full rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm"
              required
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-full border border-[var(--border)] px-4 py-2 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-full bg-[var(--brand-500)] px-5 py-2 text-xs font-bold uppercase text-white cursor-pointer"
              >
                Issue Pass
              </button>
            </div>
          </form>
        </div>
      )}

      {activePass && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-sm rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-6 text-center space-y-4">
            <h3 className="text-base font-bold text-[var(--brand-300)]">Printable Visitor QR Pass</h3>
            <div className="mx-auto inline-block rounded-[var(--radius-input)] bg-white p-4">
              <svg viewBox="0 0 100 100" className="h-36 w-36" aria-label="Visitor QR Pass">
                <rect x="8" y="8" width="24" height="24" fill="#052e1a" />
                <rect x="13" y="13" width="14" height="14" fill="#fff" />
                <rect x="17" y="17" width="6" height="6" fill="#052e1a" />
                <rect x="68" y="8" width="24" height="24" fill="#052e1a" />
                <rect x="73" y="13" width="14" height="14" fill="#fff" />
                <rect x="77" y="17" width="6" height="6" fill="#052e1a" />
                <rect x="8" y="68" width="24" height="24" fill="#052e1a" />
                <rect x="13" y="73" width="14" height="14" fill="#fff" />
                <rect x="17" y="77" width="6" height="6" fill="#052e1a" />
                <rect x="40" y="14" width="18" height="8" fill="#0b8a57" />
                <rect x="40" y="38" width="20" height="20" fill="#052e1a" />
                <rect x="68" y="42" width="20" height="12" fill="#0b8a57" />
                <rect x="44" y="68" width="16" height="20" fill="#052e1a" />
                <rect x="68" y="68" width="22" height="22" fill="#0b8a57" />
              </svg>
            </div>
            <div>
              <p className="font-bold text-[var(--text)]">{activePass.fullName}</p>
              <p className="text-xs text-[var(--text-muted)]">{activePass.purpose}</p>
              <p className="mt-1 font-mono-tabular text-[11px] text-[var(--brand-300)] break-all">
                {activePass.qrToken}
              </p>
            </div>
            <div className="flex justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => window.print()}
                className="rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-5 py-2 text-xs font-bold uppercase text-[var(--text)] cursor-pointer"
              >
                Print Pass
              </button>
              <button
                type="button"
                onClick={() => setActivePass(null)}
                className="rounded-full bg-[var(--brand-500)] px-6 py-2 text-xs font-bold uppercase text-white cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/* ---------------- ALERTS ---------------- */
export const AlertsView: React.FC<{
  alerts: AlertRecord[];
  onResolveAlert: (id: number, note: string) => void;
}> = ({ alerts, onResolveAlert }) => {
  const [resolvingId, setResolvingId] = useState<number | null>(null);
  const [note, setNote] = useState('');

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-[var(--brand-300)]">Security Alerts</h1>
        <p className="text-sm text-[var(--text-muted)]">
          Denied access attempts, anti-passback triggers, and guard resolutions.
        </p>
      </div>

      <div className="overflow-x-auto rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)]">
        <table className="w-full text-left text-sm border-collapse">
          <thead className="border-b border-[var(--border)] bg-[var(--surface-2)] text-xs uppercase text-[var(--text-muted)]">
            <tr>
              <th className="px-4 py-3">Time</th>
              <th className="px-4 py-3">Alert</th>
              <th className="px-4 py-3">Subject / Gate</th>
              <th className="px-4 py-3">Severity</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody>
            {alerts.map((a) => (
              <tr key={a.id} className="border-b border-[var(--border)] last:border-none">
                <td className="px-4 py-3 font-mono-tabular text-xs text-[var(--text-muted)]">{a.createdAt}</td>
                <td className="px-4 py-3 font-bold text-xs">{a.type}</td>
                <td className="px-4 py-3 text-xs">{a.personName} · {a.gateName}</td>
                <td className="px-4 py-3 text-xs font-bold uppercase">
                  <span
                    className={
                      a.severity === 'high'
                        ? 'text-[var(--danger)]'
                        : a.severity === 'medium'
                          ? 'text-[var(--warning)]'
                          : 'text-[var(--text-muted)]'
                    }
                  >
                    {a.severity}
                  </span>
                </td>
                <td className="px-4 py-3 text-right">
                  {a.status === 'open' ? (
                    <button
                      type="button"
                      onClick={() => {
                        setResolvingId(a.id);
                        setNote('');
                      }}
                      className="rounded-full bg-[var(--brand-500)] px-4 py-1 text-xs font-bold text-white cursor-pointer"
                    >
                      Resolve
                    </button>
                  ) : (
                    <span className="text-xs text-[var(--success)]">{a.resolutionNote}</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {resolvingId !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (note.trim().length < 3) return;
              onResolveAlert(resolvingId, note.trim());
              setResolvingId(null);
            }}
            className="w-full max-w-md rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-6 space-y-4"
          >
            <h3 className="text-base font-bold text-[var(--brand-300)]">Resolve Security Alert</h3>
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Resolution note (e.g. Checked ID at guard station)"
              className="w-full rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2.5 text-sm"
              required
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setResolvingId(null)}
                className="rounded-full border border-[var(--border)] px-4 py-2 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-full bg-[var(--brand-500)] px-5 py-2 text-xs font-bold uppercase text-white cursor-pointer"
              >
                Mark Resolved
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

/* ---------------- REPORTS ---------------- */
export const ReportsView: React.FC<{ logs: AccessLogRecord[] }> = ({ logs }) => {
  const exportCsv = () => {
    const header = 'Time,ID,Name,Gate,Direction,Method,FaceScore,Decision,Reason';
    const rows = logs.map((l) =>
      [
        l.scannedAt,
        l.displayId,
        `"${l.personName}"`,
        l.gateName,
        l.direction,
        l.credentialType,
        l.faceScore ?? '',
        l.decision,
        l.reason,
      ].join(',')
    );
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'campus-gate-access-report.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[var(--brand-300)]">Reports &amp; Thesis Metrics</h1>
          <p className="text-sm text-[var(--text-muted)]">
            Daily attendance summary, denial breakdown, and CSV export.
          </p>
        </div>
        <button
          type="button"
          onClick={exportCsv}
          className="rounded-full bg-[var(--brand-500)] px-5 py-2 text-xs font-bold uppercase tracking-wider text-white cursor-pointer"
        >
          Export CSV
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5">
          <p className="text-xs text-[var(--text-muted)]">Logged Transactions</p>
          <p className="mt-2 text-2xl font-extrabold tabular-nums">{logs.length}</p>
        </div>
        <div className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5">
          <p className="text-xs text-[var(--text-muted)]">Granted</p>
          <p className="mt-2 text-2xl font-extrabold tabular-nums text-[var(--success)]">
            {logs.filter((l) => l.decision === 'GRANTED').length}
          </p>
        </div>
        <div className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5">
          <p className="text-xs text-[var(--text-muted)]">Denied</p>
          <p className="mt-2 text-2xl font-extrabold tabular-nums text-[var(--danger)]">
            {logs.filter((l) => l.decision === 'DENIED').length}
          </p>
        </div>
        <div className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5">
          <p className="text-xs text-[var(--text-muted)]">Overrides</p>
          <p className="mt-2 text-2xl font-extrabold tabular-nums text-[var(--warning)]">
            {logs.filter((l) => l.decision === 'OVERRIDE').length}
          </p>
        </div>
      </div>
    </div>
  );
};

/* ---------------- GATES & SETTINGS ---------------- */
export const GatesAndSettingsView: React.FC<{
  gates: GateInfo[];
  rules: AccessRuleRecord[];
  strictThreshold: number;
  looseThreshold: number;
  onUpdateThresholds: (strict: number, loose: number) => void;
  onToggleRule: (ruleId: number) => void;
  onOpenTerminal: () => void;
}> = ({ gates, rules, strictThreshold, looseThreshold, onUpdateThresholds, onToggleRule, onOpenTerminal }) => {
  const [strictVal, setStrictVal] = useState(String(strictThreshold));
  const [looseVal, setLooseVal] = useState(String(looseThreshold));
  const [saved, setSaved] = useState(false);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-[var(--brand-300)]">Gates &amp; System Thresholds</h1>
          <p className="text-sm text-[var(--text-muted)]">
            Configure gate device tokens, face matching thresholds, and access schedules.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenTerminal}
          className="rounded-full bg-[var(--brand-500)] px-5 py-2 text-xs font-bold uppercase text-white cursor-pointer"
        >
          Open Terminal
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {gates.map((g) => (
          <div
            key={g.id}
            className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5 space-y-2"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-[var(--text)]">{g.name}</h3>
              <span className="text-xs font-bold text-[var(--success)]">Online</span>
            </div>
            <p className="text-xs text-[var(--text-muted)]">{g.location} · Mode: {g.directionMode}</p>
            <p className="font-mono-tabular text-xs text-[var(--brand-300)]">
              Token: {g.tokenPreview}
            </p>
          </div>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          onUpdateThresholds(Number(strictVal) || 0.45, Number(looseVal) || 0.6);
          setSaved(true);
          window.setTimeout(() => setSaved(false), 2000);
        }}
        className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4"
      >
        <h2 className="text-base font-bold text-[var(--brand-300)]">1:1 Face Verification Thresholds</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-[var(--text-muted)]">Strict Match (face.strict)</label>
            <input
              value={strictVal}
              onChange={(e) => setStrictVal(e.target.value)}
              className="w-full rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm font-mono-tabular"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-[var(--text-muted)]">Loose Retry (face.loose)</label>
            <input
              value={looseVal}
              onChange={(e) => setLooseVal(e.target.value)}
              className="w-full rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm font-mono-tabular"
            />
          </div>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-xs text-[var(--success)]">{saved ? 'Thresholds saved.' : ''}</span>
          <button
            type="submit"
            className="rounded-full bg-[var(--brand-500)] px-5 py-2 text-xs font-bold uppercase text-white cursor-pointer"
          >
            Save Thresholds
          </button>
        </div>
      </form>

      <div className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
        <h2 className="text-base font-bold text-[var(--brand-300)]">Campus Access Rules</h2>
        {rules.map((r) => (
          <div
            key={r.id}
            className="flex items-center justify-between border-b border-[var(--border)] pb-2.5 last:border-none text-sm"
          >
            <div>
              <span className="font-bold uppercase">{r.userType}</span>{' '}
              <span className="text-xs text-[var(--text-muted)]">
                · {r.daysLabel} ({r.startTime} – {r.endTime})
              </span>
            </div>
            <button
              type="button"
              onClick={() => onToggleRule(r.id)}
              className={`rounded-full px-4 py-1 text-xs font-bold cursor-pointer ${
                r.active
                  ? 'bg-[var(--brand-900)] text-[var(--success)]'
                  : 'bg-[var(--surface-2)] text-[var(--danger)]'
              }`}
            >
              {r.active ? 'Active' : 'Disabled'}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};

/* ---------------- STUDENT MY ACCESS ---------------- */
export const MyAccessView: React.FC<{
  account: DemoAccount;
  logs: AccessLogRecord[];
  onRecordConsent: (userId: number) => void;
}> = ({ account, logs, onRecordConsent }) => {
  const myLogs = logs.filter((l) => l.displayId === account.displayId);

  return (
    <div className="space-y-5">
      <div className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[var(--brand-300)]">My Campus Access</h1>
          <p className="text-sm text-[var(--text-muted)]">
            {account.displayId} · {account.fullName} · {account.department}
          </p>
        </div>
        <span
          className={`text-xs font-bold uppercase ${
            account.isInside ? 'text-[var(--success)]' : 'text-[var(--text-muted)]'
          }`}
        >
          {account.isInside ? 'Inside Campus' : 'Outside Campus'}
        </span>
      </div>

      <div className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-[var(--brand-300)]">Digital Campus Credentials</h2>
          <p className="text-xs text-[var(--text-muted)]">
            Active gate tokens linked to your student profile
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {account.credentials.map((c) => (
              <span
                key={c.id}
                className="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-xs font-mono-tabular"
              >
                <span className="font-bold text-[var(--brand-300)]">{c.type}</span> · {c.value}
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-[var(--brand-300)]">RA 10173 Biometric Privacy</h2>
          <p className="text-xs text-[var(--text-muted)]">
            {account.consented
              ? `Consent recorded · ${account.faceSamples} encrypted embeddings stored (no photos).`
              : 'Consent required before facial verification enrollment.'}
          </p>
        </div>
        {!account.consented && (
          <button
            type="button"
            onClick={() => onRecordConsent(account.id)}
            className="rounded-full bg-[var(--brand-500)] px-5 py-2 text-xs font-bold uppercase text-white cursor-pointer"
          >
            Accept Consent
          </button>
        )}
      </div>

      <div className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5">
        <h2 className="text-base font-bold text-[var(--brand-300)] mb-3">My Recent Gate Activity</h2>
        {myLogs.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">No personal scans recorded yet. Try scanning 2302510 in the Gate Terminal.</p>
        ) : (
          <div className="space-y-2 text-sm">
            {myLogs.map((l) => (
              <div key={l.id} className="flex justify-between border-b border-[var(--border)] pb-2 last:border-none">
                <span>{l.gateName} · {l.direction} ({l.credentialType})</span>
                <span className="font-mono-tabular text-xs text-[var(--success)]">{l.decision} · {l.scannedAt}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
