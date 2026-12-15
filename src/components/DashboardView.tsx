import React, { useState } from 'react';
import {
  AccessLogRecord,
  ASSETS,
  DemoAccount,
  HOURLY_BASELINE,
  NavSection,
} from '../types';

interface DashboardViewProps {
  currentUser: DemoAccount;
  insideCount: number;
  todayEntries: number;
  todayDenied: number;
  openAlertsCount: number;
  logs: AccessLogRecord[];
  onNavigate: (section: NavSection) => void;
  onOpenTerminal: () => void;
  onSimulateLiveScan: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  currentUser,
  insideCount,
  todayEntries,
  todayDenied,
  openAlertsCount,
  logs,
  onNavigate,
  onOpenTerminal,
  onSimulateLiveScan,
}) => {
  const [hoveredHour, setHoveredHour] = useState<string | null>(null);
  const maxHourCount = Math.max(...HOURLY_BASELINE.map((h) => h.count), 1);

  return (
    <div className="space-y-6">
      {/* PinnaCle Hero Welcome Banner */}
      <section className="relative overflow-hidden rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--brand-900)] p-6 sm:p-8">
        <img
          src={ASSETS.campusBackdrop}
          alt="University campus building"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover opacity-35"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(120deg, rgba(11,138,87,0.88) 0%, rgba(4,48,31,0.92) 75%)',
          }}
        />
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--brand-300)]">
              Welcome, {currentUser.firstName}
            </p>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white text-balance">
              Welcome to PinnaCle Gate
            </h1>
            <p className="text-sm text-white/85">
              University of Cabuyao Campus Gate Access &amp; Monitoring System
            </p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('alerts')}
              className="rounded-full bg-white px-5 py-2 text-xs font-bold text-[#04301f] hover:opacity-95 transition-opacity whitespace-nowrap cursor-pointer"
            >
              View today&apos;s alerts ({openAlertsCount})
            </button>
            <button
              type="button"
              onClick={onOpenTerminal}
              className="rounded-full border border-white/50 bg-black/25 px-5 py-2 text-xs font-bold text-white hover:bg-black/40 transition-colors whitespace-nowrap cursor-pointer"
            >
              Open Gate Terminal
            </button>
          </div>
        </div>
      </section>

      {/* 4 KPI Stat Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5">
          <p className="text-xs font-medium text-[var(--text-muted)]">Inside Campus</p>
          <p className="mt-2 text-3xl font-extrabold tabular-nums text-[var(--success)]">
            {insideCount.toLocaleString()}
          </p>
        </div>
        <div className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5">
          <p className="text-xs font-medium text-[var(--text-muted)]">Today Entries</p>
          <p className="mt-2 text-3xl font-extrabold tabular-nums text-[var(--text)]">
            {todayEntries.toLocaleString()}
          </p>
        </div>
        <div className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5">
          <p className="text-xs font-medium text-[var(--text-muted)]">Denied Today</p>
          <p className="mt-2 text-3xl font-extrabold tabular-nums text-[var(--danger)]">
            {todayDenied}
          </p>
        </div>
        <div className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5">
          <p className="text-xs font-medium text-[var(--text-muted)]">Open Alerts</p>
          <p className="mt-2 text-3xl font-extrabold tabular-nums text-[var(--warning)]">
            {openAlertsCount}
          </p>
        </div>
      </section>

      {/* Entries Per Hour Chart */}
      <section className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5">
        <div className="mb-5 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-[var(--brand-300)]">Entries Per Hour</h2>
            <p className="text-xs text-[var(--text-muted)]">
              Campus gate entry volume from 06:00 to 17:00
            </p>
          </div>
          {hoveredHour && (
            <span className="font-mono-tabular text-xs font-semibold text-[var(--brand-300)]">
              {hoveredHour}
            </span>
          )}
        </div>

        <div className="h-48 flex items-end gap-2 sm:gap-3 pt-4 border-b border-[var(--border)] pb-2">
          {HOURLY_BASELINE.map((point) => {
            const pct = Math.max(8, Math.round((point.count / maxHourCount) * 100));
            return (
              <div
                key={point.hour}
                onMouseEnter={() => setHoveredHour(`${point.hour} · ${point.count} entries`)}
                onMouseLeave={() => setHoveredHour(null)}
                className="flex-1 flex flex-col items-center justify-end h-full gap-1.5 group cursor-pointer"
              >
                <span className="font-mono-tabular text-[10px] text-[var(--text-muted)] opacity-0 group-hover:opacity-100 transition-opacity">
                  {point.count}
                </span>
                <div
                  className="w-full rounded-t-md bg-[var(--brand-500)] group-hover:bg-[var(--brand-300)] transition-colors"
                  style={{ height: `${pct}%` }}
                />
              </div>
            );
          })}
        </div>
        <div className="mt-2 flex justify-between gap-2 text-[10px] font-mono-tabular text-[var(--text-muted)]">
          {HOURLY_BASELINE.map((point) => (
            <span key={point.hour} className="flex-1 text-center truncate">
              {point.hour.slice(0, 2)}h
            </span>
          ))}
        </div>
      </section>

      {/* Live Access Feed */}
      <section className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[var(--brand-300)]">Live Access Feed</h2>
            <p className="text-xs text-[var(--text-muted)]">
              Real-time Reverb WebSocket feed across Main Gate &amp; Back Gate
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onSimulateLiveScan}
              className="rounded-full border border-[var(--brand-500)] bg-[var(--brand-900)] px-4 py-1.5 text-xs font-bold text-[var(--brand-300)] hover:opacity-90 cursor-pointer"
            >
              Simulate Live Scan
            </button>
            <button
              type="button"
              onClick={() => onNavigate('live-monitor')}
              className="text-xs font-semibold text-[var(--link)] hover:underline cursor-pointer"
            >
              Full Monitor
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse">
            <thead className="border-b border-[var(--border)] text-xs uppercase text-[var(--text-muted)]">
              <tr>
                <th className="py-2.5 pr-4">Time</th>
                <th className="py-2.5 pr-4">Person</th>
                <th className="py-2.5 pr-4">Gate</th>
                <th className="py-2.5 pr-4">Method</th>
                <th className="py-2.5 pr-4 text-right">Score</th>
                <th className="py-2.5 text-right">Decision</th>
              </tr>
            </thead>
            <tbody>
              {logs.slice(0, 7).map((log) => (
                <tr
                  key={log.id}
                  className={`border-b border-[var(--border)] last:border-none ${
                    log.decision === 'DENIED' ? 'bg-[var(--danger)]/10' : ''
                  }`}
                >
                  <td className="py-3 pr-4 font-mono-tabular text-xs text-[var(--text-muted)] whitespace-nowrap">
                    {log.scannedAt}
                  </td>
                  <td className="py-3 pr-4">
                    <p className="font-semibold text-[var(--text)]">{log.personName}</p>
                    <p className="text-xs text-[var(--text-muted)] font-mono-tabular">
                      {log.displayId} · {log.department}
                    </p>
                  </td>
                  <td className="py-3 pr-4 text-xs text-[var(--text)] whitespace-nowrap">
                    {log.gateName} · {log.direction}
                  </td>
                  <td className="py-3 pr-4 font-mono-tabular text-xs text-[var(--text-muted)]">
                    {log.credentialType}
                  </td>
                  <td className="py-3 pr-4 text-right font-mono-tabular text-xs text-[var(--text-muted)]">
                    {log.faceScore !== null ? log.faceScore.toFixed(4) : '—'}
                  </td>
                  <td className="py-3 text-right">
                    <span
                      className={`text-xs font-bold uppercase ${
                        log.decision === 'GRANTED'
                          ? 'text-[var(--success)]'
                          : log.decision === 'OVERRIDE'
                            ? 'text-[var(--brand-300)]'
                            : 'text-[var(--danger)]'
                      }`}
                    >
                      {log.decision}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
