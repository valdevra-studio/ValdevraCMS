import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, KeyRound, Lock, ShieldCheck, Trash2 } from '@/src/valdevra/iconsReact';
import {
  createStudioMemberAccount,
  deleteStudioMemberAccount,
  getStudioAuthState,
  listStudioMemberAccounts,
  provisionAccountDefaultProject,
  refreshStudioAuthSession,
  subscribeStudioAuth,
  updateStudioMemberAccount,
  type StudioAuthSessionState,
  type StudioMemberAccountRecord,
} from '@/src/core/studioAuthClient';
import { StudioAuthPanel } from '../StudioAuthPanel';

interface PlatformUserOption {
  id: string;
  name: string;
  email: string;
}

interface MemberCredentialsPanelProps {
  users: PlatformUserOption[];
}

export function MemberCredentialsPanel({ users }: MemberCredentialsPanelProps) {
  const [auth, setAuth] = useState<StudioAuthSessionState>(getStudioAuthState());
  const [accounts, setAccounts] = useState<StudioMemberAccountRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [selectedPlatformUserId, setSelectedPlatformUserId] = useState('');
  const [userId, setUserId] = useState('');
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [saving, setSaving] = useState(false);

  const [resetUserId, setResetUserId] = useState<string | null>(null);
  const [resetPassword, setResetPassword] = useState('');
  const [confirmDeleteUserId, setConfirmDeleteUserId] = useState<string | null>(null);
  const [provisioningUserId, setProvisioningUserId] = useState<string | null>(null);

  useEffect(() => {
    const unsub = subscribeStudioAuth(setAuth);
    void refreshStudioAuthSession();
    return unsub;
  }, []);

  const isSuperAdmin = auth.authenticated && auth.user?.role === 'superadmin';

  const loadAccounts = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await listStudioMemberAccounts();
    setLoading(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setAccounts(res.accounts);
  }, []);

  useEffect(() => {
    if (!isSuperAdmin) return;
    let cancelled = false;
    void listStudioMemberAccounts().then((res) => {
      if (cancelled) return;
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setAccounts(res.accounts);
    });
    return () => {
      cancelled = true;
    };
  }, [isSuperAdmin]);

  const visibleAccounts = isSuperAdmin ? accounts : [];

  const handleSelectPlatformUser = (nextId: string) => {
    setSelectedPlatformUserId(nextId);
    const found = users.find((u) => u.id === nextId);
    if (found) {
      setUserId(found.id);
      setEmail(found.email);
      setDisplayName(found.name);
    }
  };

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const trimmedUserId = userId.trim();
    const trimmedEmail = email.trim();
    if (!trimmedUserId || !trimmedEmail) {
      setError('Enter a user ID and valid email address.');
      return;
    }
    if (password.length < 8) {
      setError('Choose a password of at least 8 characters.');
      return;
    }
    setSaving(true);
    const res = await createStudioMemberAccount({
      userId: trimmedUserId,
      email: trimmedEmail,
      displayName: displayName.trim() || undefined,
      password,
    });
    setSaving(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setPassword('');
    setSelectedPlatformUserId('');
    setUserId('');
    setEmail('');
    setDisplayName('');
    setNotice(`Sign-in credentials saved for ${res.account.email}.`);
    await loadAccounts();
  };

  const handleResetPassword = async (targetUserId: string) => {
    setError(null);
    setNotice(null);
    if (resetPassword.length < 8) {
      setError('New password must be at least 8 characters.');
      return;
    }
    const res = await updateStudioMemberAccount(targetUserId, { password: resetPassword });
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setResetUserId(null);
    setResetPassword('');
    setNotice(`Password reset for ${res.account.email}. Existing sessions were revoked.`);
    await loadAccounts();
  };

  const handleToggleDisabled = async (account: StudioMemberAccountRecord) => {
    setError(null);
    setNotice(null);
    const res = await updateStudioMemberAccount(account.userId, { disabled: !account.disabled });
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setNotice(
      res.account.disabled
        ? `Disabled sign-in access for ${res.account.email} and revoked active sessions.`
        : `Re-enabled sign-in access for ${res.account.email}.`
    );
    await loadAccounts();
  };

  const handleDelete = async (targetUserId: string) => {
    setError(null);
    setNotice(null);
    const res = await deleteStudioMemberAccount(targetUserId);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setConfirmDeleteUserId(null);
    setNotice(`Removed sign-in credentials for ${targetUserId} and revoked active sessions.`);
    await loadAccounts();
  };

  const handleProvisionDefaultProject = async (account: StudioMemberAccountRecord) => {
    setError(null);
    setNotice(null);
    setProvisioningUserId(account.userId);
    const res = await provisionAccountDefaultProject(account.userId);
    setProvisioningUserId(null);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setNotice(
      res.created
        ? `Provisioned isolated Default Project "${res.project.id}" for ${account.email}.`
        : `Account ${account.email} already owns isolated Default Project "${res.project.id}".`
    );
  };

  return (
    <div
      className="mt-6 space-y-4 border-t pt-5"
      style={{ borderColor: 'var(--dash-border, #e2e8f0)' }}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="inline-flex items-center gap-1.5 text-sm font-bold">
            <KeyRound className="h-4 w-4 text-indigo-600" />
            Studio Member Sign-In Credentials
          </h3>
          <p className="mt-0.5 text-xs opacity-70">
            Issue server-managed email and password credentials so assigned project members can sign in directly with RBAC enforcement.
          </p>
        </div>
        {isSuperAdmin ? (
          <span className="inline-flex items-center gap-1 rounded bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-800">
            <ShieldCheck className="h-3 w-3" />
            Superadmin
          </span>
        ) : null}
      </div>

      {!auth.authenticated ? (
        <StudioAuthPanel
          compact
          title="Sign in as Studio Admin to manage member credentials"
          onAuthenticated={() => void loadAccounts()}
        />
      ) : !isSuperAdmin ? (
        <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
          You are signed in as <strong>{auth.user?.displayName || auth.user?.email || auth.user?.id}</strong> ({auth.user?.role}). Only Studio superadmin accounts can create, reset, disable, or remove member sign-in credentials.
        </div>
      ) : (
        <div className="space-y-4">
          {error ? (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-900 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200">
              {error}
            </div>
          ) : null}
          {notice ? (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">
              {notice}
            </div>
          ) : null}

          <form
            onSubmit={(e) => void handleCreateAccount(e)}
            className="space-y-3 rounded-xl border p-4"
            style={{ borderColor: 'var(--dash-border, #e2e8f0)', backgroundColor: 'var(--dash-card-bg, #f8fafc)' }}
          >
            <p className="text-xs font-semibold">Create or update member credentials</p>
            <div className="grid gap-2 sm:grid-cols-2">
              <label className="text-xs space-y-1">
                <span className="opacity-75">Pre-fill from platform user</span>
                <select
                  aria-label="Pre-fill member credential from platform user"
                  value={selectedPlatformUserId}
                  onChange={(e) => handleSelectPlatformUser(e.target.value)}
                  className="w-full rounded-lg border bg-white px-2.5 py-1.5 text-xs dark:bg-slate-900 dark:text-slate-100"
                  style={{ borderColor: 'var(--dash-border, #cbd5e1)' }}
                >
                  <option value="">Choose user (optional)…</option>
                  {users
                    .filter((u) => u.id !== 'user-superadmin')
                    .map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name} ({u.email})
                      </option>
                    ))}
                </select>
              </label>
              <label className="text-xs space-y-1">
                <span className="opacity-75">Member User ID</span>
                <input
                  type="text"
                  aria-label="Member user ID"
                  value={userId}
                  onChange={(e) => setUserId(e.target.value)}
                  placeholder="user-editor-1"
                  className="w-full rounded-lg border bg-white px-2.5 py-1.5 font-mono text-xs dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-400"
                  style={{ borderColor: 'var(--dash-border, #cbd5e1)' }}
                />
              </label>
              <label className="text-xs space-y-1">
                <span className="opacity-75">Sign-In Email</span>
                <input
                  type="email"
                  aria-label="Member sign-in email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="editor@company.com"
                  autoComplete="off"
                  className="w-full rounded-lg border bg-white px-2.5 py-1.5 text-xs dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-400"
                  style={{ borderColor: 'var(--dash-border, #cbd5e1)' }}
                />
              </label>
              <label className="text-xs space-y-1">
                <span className="opacity-75">Display Name</span>
                <input
                  type="text"
                  aria-label="Member display name"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Alex Rivera"
                  className="w-full rounded-lg border bg-white px-2.5 py-1.5 text-xs dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-400"
                  style={{ borderColor: 'var(--dash-border, #cbd5e1)' }}
                />
              </label>
            </div>
            <div className="flex flex-wrap items-end gap-2">
              <label className="min-w-[200px] flex-1 text-xs space-y-1">
                <span className="opacity-75">Password (8+ characters, hashed with scrypt)</span>
                <input
                  type="password"
                  aria-label="Member initial password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  autoComplete="new-password"
                  className="w-full rounded-lg border bg-white px-2.5 py-1.5 text-xs dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-400"
                  style={{ borderColor: 'var(--dash-border, #cbd5e1)' }}
                />
              </label>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-indigo-600 dark:hover:bg-indigo-500 cursor-pointer"
              >
                {saving ? 'Saving…' : 'Save Member Account'}
              </button>
            </div>
          </form>

          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {loading ? (
              <p className="py-3 text-xs opacity-65">Loading member sign-in accounts…</p>
            ) : visibleAccounts.length === 0 ? (
              <p className="py-3 text-xs opacity-65">
                No member sign-in accounts have been created yet.
              </p>
            ) : (
              visibleAccounts.map((acc) => (
                <div key={acc.userId} className="space-y-2 py-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold">{acc.displayName}</span>
                        <span className="font-mono text-[10px] opacity-60">{acc.userId}</span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                            acc.disabled
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {acc.disabled ? 'Disabled' : 'Active'}
                        </span>
                      </div>
                      <p className="opacity-70">
                        {acc.email}
                        {acc.lastLoginAt
                          ? ` · Last sign-in ${new Date(acc.lastLoginAt).toLocaleString()}`
                          : ' · Never signed in'}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={provisioningUserId === acc.userId}
                        aria-label={`Provision Default Project for ${acc.email}`}
                        onClick={() => void handleProvisionDefaultProject(acc)}
                        className="rounded border px-2 py-1 text-[11px] font-semibold hover:bg-slate-50 disabled:opacity-50 dark:hover:bg-slate-800 cursor-pointer"
                        style={{ borderColor: 'var(--dash-border, #cbd5e1)' }}
                      >
                        {provisioningUserId === acc.userId ? 'Provisioning…' : 'Default Project'}
                      </button>
                      <button
                        type="button"
                        aria-label={`Reset password for ${acc.email}`}
                        onClick={() => {
                          setResetUserId(resetUserId === acc.userId ? null : acc.userId);
                          setResetPassword('');
                          setConfirmDeleteUserId(null);
                        }}
                        className="rounded border px-2 py-1 text-[11px] font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                        style={{ borderColor: 'var(--dash-border, #cbd5e1)' }}
                      >
                        Reset Password
                      </button>
                      <button
                        type="button"
                        aria-label={
                          acc.disabled ? `Enable sign-in for ${acc.email}` : `Disable sign-in for ${acc.email}`
                        }
                        onClick={() => void handleToggleDisabled(acc)}
                        className="inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-semibold hover:bg-slate-50 cursor-pointer"
                        style={{ borderColor: 'var(--dash-border, #cbd5e1)' }}
                      >
                        {acc.disabled ? <CheckCircle2 className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
                        {acc.disabled ? 'Enable' : 'Disable'}
                      </button>
                      {confirmDeleteUserId === acc.userId ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteUserId(null)}
                            className="rounded border px-2 py-1 text-[11px] cursor-pointer"
                            style={{ borderColor: 'var(--dash-border, #cbd5e1)' }}
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            aria-label={`Confirm remove sign-in for ${acc.email}`}
                            onClick={() => void handleDelete(acc.userId)}
                            className="rounded bg-rose-600 px-2 py-1 text-[11px] font-semibold text-white cursor-pointer"
                          >
                            Confirm
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          aria-label={`Remove sign-in access for ${acc.email}`}
                          onClick={() => {
                            setConfirmDeleteUserId(acc.userId);
                            setResetUserId(null);
                          }}
                          className="rounded p-1 text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  {resetUserId === acc.userId ? (
                    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-700 dark:bg-slate-900">
                      <input
                        type="password"
                        aria-label={`New password for ${acc.email}`}
                        value={resetPassword}
                        onChange={(e) => setResetPassword(e.target.value)}
                        placeholder="New password (8+ characters)"
                        autoComplete="new-password"
                        className="min-w-[180px] flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setResetUserId(null);
                          setResetPassword('');
                        }}
                        className="rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleResetPassword(acc.userId)}
                        className="rounded bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer"
                      >
                        Save New Password
                      </button>
                    </div>
                  ) : null}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
