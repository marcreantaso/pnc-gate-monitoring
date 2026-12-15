import React, { useState } from 'react';
import { ASSETS, DemoAccount, RoleName } from '../types';

interface LoginScreenProps {
  accounts: DemoAccount[];
  isDark: boolean;
  onToggleTheme: () => void;
  onLogin: (account: DemoAccount) => void;
  onOpenTerminal: () => void;
  onGoogleSignIn?: () => void;
  authLoading?: boolean;
  authError?: string;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  accounts,
  isDark,
  onToggleTheme,
  onLogin,
  onOpenTerminal,
  onGoogleSignIn,
  authLoading = false,
  authError = '',
}) => {
  const [idNumber, setIdNumber] = useState('ADMIN001');
  const [password, setPassword] = useState('Password123!');
  const [error, setError] = useState('');
  const [showHelp, setShowHelp] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const matched = accounts.find(
      (a) =>
        a.displayId.toLowerCase() === idNumber.trim().toLowerCase() ||
        a.email.toLowerCase() === idNumber.trim().toLowerCase()
    );
    if (!matched) {
      setError('ID number or email was not found.');
      return;
    }
    if (matched.status !== 'active') {
      setError(`Account is currently ${matched.status}. Contact Campus Security.`);
      return;
    }
    onLogin(matched);
  };

  const quickLoginRole = (role: RoleName) => {
    const account = accounts.find((a) => a.role === role && a.status === 'active');
    if (account) {
      onLogin(account);
    }
  };

  return (
    <div className="min-h-screen w-full grid grid-cols-1 lg:grid-cols-12 bg-[var(--bg)] text-[var(--text)]">
      {/* Left 60% Campus Architectural Visual with Emerald Gradient Overlay */}
      <div className="relative hidden lg:flex lg:col-span-7 overflow-hidden items-end p-12 bg-[var(--brand-900)]">
        <img
          src={ASSETS.campusBackdrop}
          alt="University of Cabuyao campus building facade"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(135deg, rgba(11,138,87,0.72) 0%, rgba(4,48,31,0.88) 70%, rgba(5,46,26,0.94) 100%)',
          }}
        />
        <svg
          className="absolute inset-0 h-full w-full opacity-25 pointer-events-none"
          viewBox="0 0 800 600"
          fill="none"
          aria-hidden="true"
        >
          <polygon points="480,0 800,0 640,300" stroke="#5fc796" strokeWidth="1.5" />
          <polygon points="300,120 620,60 440,390" stroke="#5fc796" strokeWidth="1" />
          <circle cx="160" cy="140" r="3" fill="#5fc796" />
          <circle cx="230" cy="210" r="2" fill="#5fc796" />
          <circle cx="420" cy="110" r="3" fill="#5fc796" />
          <circle cx="540" cy="270" r="2.5" fill="#5fc796" />
          <circle cx="190" cy="390" r="2" fill="#5fc796" />
        </svg>

        <div className="relative z-10 max-w-xl space-y-4">
          <div className="flex items-center gap-4">
            <div className="h-16 w-16 rounded-full bg-white p-1 shadow-lg ring-2 ring-white/30 shrink-0 overflow-hidden">
              <img
                src={ASSETS.universityCrest}
                alt="University of Cabuyao official seal"
                referrerPolicy="no-referrer"
                className="h-full w-full object-contain"
              />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.22em] text-[var(--brand-300)]">
                University of Cabuyao
              </p>
              <p className="text-sm font-semibold text-white/90 tracking-wider uppercase">
                Pamantasan ng Cabuyao
              </p>
            </div>
          </div>
          <h2 className="text-3xl font-extrabold leading-tight text-white text-balance">
            Campus Gate Access &amp; Monitoring System
          </h2>
          <p className="text-sm text-white/80 leading-relaxed max-w-md">
            Multi-factor Barcode, RFID, and QR credential verification paired with 1:1 facial matching and real-time gate telemetry.
          </p>
        </div>
      </div>

      {/* Right 40% PinnaCle Login Panel */}
      <div className="lg:col-span-5 flex items-center justify-center p-6 sm:p-10 bg-[var(--bg)]">
        <div className="w-full max-w-sm space-y-5 text-center">
          <div className="space-y-2">
            <div className="rounded-[var(--radius-card)] overflow-hidden border border-[var(--border)] bg-white shadow-sm">
              <img
                src={ASSETS.universityBanner}
                alt="University of Cabuyao — Pamantasan ng Cabuyao"
                referrerPolicy="no-referrer"
                className="w-full h-auto object-contain block"
              />
            </div>

            <div className="pt-1 flex items-center justify-center gap-2.5">
              <div className="h-9 w-9 rounded-full bg-white p-0.5 border border-[var(--border)] shrink-0 overflow-hidden lg:hidden">
                <img
                  src={ASSETS.universityCrest}
                  alt="University of Cabuyao official seal"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-contain"
                />
              </div>
              <div className="text-center">
                <h1 className="text-3xl font-extrabold tracking-tight leading-none">
                  <span className="text-[var(--brand-500)]">P</span>
                  <span className="text-[var(--text-muted)]">innaCle</span>
                </h1>
                <p className="mt-1 text-[11px] font-bold uppercase tracking-[0.2em] text-[var(--brand-500)]">
                  Gate Access &amp; Monitoring
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-full border border-[var(--brand-500)] bg-[var(--brand-900)] py-2.5 px-6">
            <span className="text-xs font-bold uppercase tracking-[0.2em] text-[var(--brand-300)]">
              Campus Access Login
            </span>
          </div>

          <p className="text-sm text-[var(--text)]">
            Login using your <span className="font-bold">campus</span> account.
          </p>

          <form className="space-y-3 text-left" onSubmit={handleSubmit}>
            <input
              type="text"
              value={idNumber}
              onChange={(e) => setIdNumber(e.target.value)}
              placeholder="Student / Employee ID or Email"
              aria-label="ID Number or Email"
              className="w-full rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-4 py-3 text-sm text-[var(--text)] placeholder:text-[var(--text-muted)] focus:border-[var(--brand-500)] focus:outline-none"
              required
            />
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password"
              aria-label="Password"
              className="w-full rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-4 py-3 text-sm text-[var(--text)] placeholder:text-[var(--text-muted)] focus:border-[var(--brand-500)] focus:outline-none"
              required
            />

            {error && <p className="text-xs font-semibold text-[var(--danger)]">{error}</p>}

            <div className="text-right">
              <button
                type="button"
                onClick={() => setShowHelp((prev) => !prev)}
                className="text-xs text-[var(--link)] hover:underline cursor-pointer"
              >
                Having problem logging in?
              </button>
            </div>

            {showHelp && (
              <div className="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface)] p-3 text-xs text-[var(--text-muted)]">
                Enter any demo ID (<span className="font-mono-tabular text-[var(--text)]">ADMIN001</span>,{' '}
                <span className="font-mono-tabular text-[var(--text)]">GRD001</span>,{' '}
                <span className="font-mono-tabular text-[var(--text)]">REG001</span>,{' '}
                <span className="font-mono-tabular text-[var(--text)]">2302510</span>) or choose a role shortcut below.
              </div>
            )}

            <div className="pt-2 flex items-center justify-between">
              <button
                type="submit"
                className="rounded-full bg-[var(--brand-500)] hover:bg-[var(--brand-600)] px-8 py-2.5 text-xs font-bold uppercase tracking-[0.22em] text-white transition-colors cursor-pointer"
              >
                Login
              </button>
              <button
                type="button"
                onClick={onToggleTheme}
                aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
                className="p-2 rounded-full hover:bg-[var(--surface-2)] text-[var(--text)] transition-colors cursor-pointer"
              >
                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M12 2a10 10 0 1 0 0 20V2zm0-2a12 12 0 1 1 0 24A12 12 0 0 1 12 0z" />
                </svg>
              </button>
            </div>
          </form>

          <div className="border-t border-[var(--border)] pt-4 space-y-2.5">
            {onGoogleSignIn && (
              <button
                type="button"
                disabled={authLoading}
                onClick={onGoogleSignIn}
                className="w-full flex items-center justify-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface-2)] hover:bg-[var(--surface)] py-2.5 px-4 text-xs font-bold text-[var(--text)] transition-colors cursor-pointer disabled:opacity-50"
              >
                <span>{authLoading ? 'Connecting Google Account...' : 'Sign in with Google (Cloud Sync)'}</span>
              </button>
            )}
            {authError && (
              <p className="text-xs font-semibold text-[var(--danger)]">{authError}</p>
            )}
            <p className="text-xs text-[var(--text-muted)]">Quick Role Preview</p>
            <div className="grid grid-cols-2 gap-2">
              {(['admin', 'guard', 'registrar', 'student'] as RoleName[]).map((role) => (
                <button
                  key={role}
                  type="button"
                  onClick={() => quickLoginRole(role)}
                  className="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-2)] px-3 py-2 text-xs font-semibold capitalize text-[var(--text)] transition-colors cursor-pointer"
                >
                  Enter as {role}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={onOpenTerminal}
              className="w-full rounded-full border border-[var(--brand-500)] bg-[var(--surface)] hover:bg-[var(--brand-900)] py-2 text-xs font-bold text-[var(--brand-300)] transition-colors cursor-pointer"
            >
              Launch Full-Screen Gate Terminal Kiosk
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
