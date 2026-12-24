import React, { useEffect, useState } from 'react';
import { ArrowRight, Lock, ShieldCheck, Users } from '@/src/valdevra/iconsReact';
import {
  getStudioAuthState,
  loginStudioAdmin,
  loginStudioMember,
  logoutStudioAdmin,
  refreshStudioAuthSession,
  setupStudioAdmin,
  subscribeStudioAuth,
  type StudioAuthSessionState,
} from '@/src/core/studioAuthClient';

interface StudioAuthPanelProps {
  compact?: boolean;
  title?: string;
  onAuthenticated?: () => void;
}

export function StudioAuthPanel({
  compact = false,
  title = 'Studio Server Authentication',
  onAuthenticated,
}: StudioAuthPanelProps) {
  const [auth, setAuth] = useState<StudioAuthSessionState>(getStudioAuthState());
  const [mode, setMode] = useState<'admin' | 'member'>('admin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const unsub = subscribeStudioAuth(setAuth);
    void refreshStudioAuthSession();
    return unsub;
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (auth.setupRequired) {
      if (password.length < 8) {
        setError('Choose a password of at least 8 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
      setBusy(true);
      const res = await setupStudioAdmin(password);
      setBusy(false);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setPassword('');
      setConfirmPassword('');
      onAuthenticated?.();
      return;
    }

    if (mode === 'member') {
      const trimmedEmail = email.trim();
      if (!trimmedEmail || !password) {
        setError('Enter your member email address and password.');
        return;
      }
      setBusy(true);
      const res = await loginStudioMember(trimmedEmail, password);
      setBusy(false);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setPassword('');
      onAuthenticated?.();
      return;
    }

    if (!password) {
      setError('Enter the Studio admin password.');
      return;
    }
    setBusy(true);
    const res = await loginStudioAdmin(password);
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setPassword('');
    onAuthenticated?.();
  };

  if (auth.authenticated) {
    const label = auth.user?.displayName || auth.user?.email || auth.user?.id || 'user-superadmin';
    const role = auth.user?.role ?? 'superadmin';
    return (
      <div
        className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50/80 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200 ${
          compact ? 'px-3 py-1.5 text-xs' : 'px-4 py-2.5 text-xs'
        }`}
      >
        <span className="inline-flex min-w-0 flex-wrap items-center gap-1.5 font-medium">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-700 dark:text-emerald-400" />
          <span className="truncate">Authenticated ({label})</span>
          <span className="rounded bg-emerald-200/80 px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-emerald-900 dark:bg-emerald-900 dark:text-emerald-100">
            {role}
          </span>
        </span>
        <button
          type="button"
          onClick={() => void logoutStudioAdmin()}
          className="inline-flex shrink-0 items-center gap-1 rounded-md border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-medium text-emerald-800 hover:bg-emerald-100 dark:border-emerald-700 dark:bg-emerald-950 dark:text-emerald-200 cursor-pointer"
        >
          <ArrowRight className="h-3 w-3" />
          Sign Out
        </button>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-4 text-slate-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-slate-100">
      <div className="flex items-start gap-2.5">
        {mode === 'member' && !auth.setupRequired ? (
          <Users className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" />
        ) : (
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" />
        )}
        <div className="min-w-0 flex-1 space-y-2.5">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 flex-1">
              <h3 className="text-sm font-semibold">{title}</h3>
              <p className="mt-0.5 text-xs text-slate-700 dark:text-slate-300">
                {auth.setupRequired
                  ? 'First-run setup: claim your Studio admin password (stored as a salted scrypt hash on the server).'
                  : mode === 'member'
                    ? 'Sign in with your project member email and password issued by a Studio superadmin.'
                    : auth.envConfigured
                      ? 'Sign in with the VALDEVRA_ADMIN_PASSCODE configured in your server environment.'
                      : 'Sign in with your Studio admin password to access protected project and database APIs.'}
              </p>
            </div>
            {!auth.setupRequired ? (
              <div
                role="tablist"
                aria-label="Sign-in mode"
                className="inline-flex shrink-0 self-start rounded-lg border border-amber-300/80 bg-white/80 p-0.5 dark:border-amber-700 dark:bg-slate-900"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'admin'}
                  onClick={() => {
                    setMode('admin');
                    setError(null);
                  }}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                    mode === 'admin'
                      ? 'bg-slate-900 text-white dark:bg-indigo-600'
                      : 'text-slate-700 hover:bg-amber-100/70 dark:text-slate-300'
                  }`}
                >
                  Studio Admin
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'member'}
                  onClick={() => {
                    setMode('member');
                    setError(null);
                  }}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                    mode === 'member'
                      ? 'bg-slate-900 text-white dark:bg-indigo-600'
                      : 'text-slate-700 hover:bg-amber-100/70 dark:text-slate-300'
                  }`}
                >
                  Member Account
                </button>
              </div>
            ) : null}
          </div>
          <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-wrap items-center gap-2">
            {!auth.setupRequired && mode === 'member' ? (
              <input
                type="email"
                aria-label="Member email address"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="member@company.com"
                autoComplete="username"
                className="min-w-[180px] flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            ) : null}
            <input
              type="password"
              aria-label={
                auth.setupRequired
                  ? 'New admin password'
                  : mode === 'member'
                    ? 'Member password'
                    : 'Studio admin password'
              }
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={
                auth.setupRequired
                  ? 'Choose admin password (8+ chars)'
                  : mode === 'member'
                    ? 'Member password'
                    : 'Admin password'
              }
              autoComplete={auth.setupRequired ? 'new-password' : 'current-password'}
              className="min-w-[180px] flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
            {auth.setupRequired && (
              <input
                type="password"
                aria-label="Confirm admin password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Confirm password"
                autoComplete="new-password"
                className="min-w-[180px] flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            )}
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60 dark:bg-indigo-600 dark:hover:bg-indigo-500 cursor-pointer"
            >
              <Lock className="h-3.5 w-3.5" />
              {busy ? 'Verifying…' : auth.setupRequired ? 'Claim Admin Password' : 'Sign In'}
            </button>
          </form>
          {error && <p className="text-xs font-medium text-rose-700 dark:text-rose-300">{error}</p>}
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Session tokens are kept strictly in browser memory and revoked on sign-out.
          </p>
        </div>
      </div>
    </div>
  );
}
