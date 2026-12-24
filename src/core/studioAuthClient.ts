/**
 * Browser-safe in-memory Studio authentication client.
 * Session tokens stay strictly in JS memory (never written to localStorage or sessionStorage).
 */
import { registerStudioAuthHeaderProvider } from '@/src/valdevra/authBridge';

export interface StudioAuthUser {
  id: string;
  role: 'superadmin' | 'member';
  email?: string;
  displayName?: string;
}

export interface StudioAuthSessionState {
  authenticated: boolean;
  setupRequired: boolean;
  envConfigured: boolean;
  user: StudioAuthUser | null;
}

export interface StudioMemberAccountRecord {
  userId: string;
  email: string;
  displayName: string;
  role: 'member';
  disabled: boolean;
  createdAt: string;
  updatedAt: string;
  lastLoginAt?: string;
}

type AuthListener = (state: StudioAuthSessionState) => void;

let inMemoryToken: string | null = null;
let currentState: StudioAuthSessionState = {
  authenticated: false,
  setupRequired: false,
  envConfigured: false,
  user: null,
};
const listeners = new Set<AuthListener>();

function emit() {
  for (const listener of listeners) {
    listener(currentState);
  }
}

export function getStudioAuthToken(): string | null {
  return inMemoryToken;
}

export function getStudioAuthState(): StudioAuthSessionState {
  return currentState;
}

export function getStudioAuthHeaders(): Record<string, string> {
  return inMemoryToken ? { Authorization: `Bearer ${inMemoryToken}` } : {};
}

registerStudioAuthHeaderProvider(getStudioAuthHeaders);

export function subscribeStudioAuth(listener: AuthListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function clearStudioAuthToken(): void {
  inMemoryToken = null;
  currentState = {
    ...currentState,
    authenticated: false,
    user: null,
  };
  emit();
}

export async function refreshStudioAuthSession(): Promise<StudioAuthSessionState> {
  const res = await fetch('/api/studio/auth/session', {
    headers: getStudioAuthHeaders(),
    cache: 'no-store',
  });
  if (!res.ok) {
    return currentState;
  }
  const data = (await res.json()) as Partial<StudioAuthSessionState>;
  currentState = {
    authenticated: Boolean(data.authenticated),
    setupRequired: Boolean(data.setupRequired),
    envConfigured: Boolean(data.envConfigured),
    user: data.user ?? null,
  };
  if (!currentState.authenticated && inMemoryToken) {
    inMemoryToken = null;
  }
  emit();
  return currentState;
}

export async function setupStudioAdmin(password: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const res = await fetch('/api/studio/auth/setup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    token?: string;
    user?: StudioAuthUser;
    error?: string;
  };
  if (!res.ok || !data.token) {
    return { ok: false, error: data.error || 'Could not claim admin password.' };
  }
  inMemoryToken = data.token;
  currentState = {
    authenticated: true,
    setupRequired: false,
    envConfigured: false,
    user: data.user ?? { id: 'user-superadmin', role: 'superadmin' },
  };
  emit();
  return { ok: true };
}

export async function loginStudioAdmin(password: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const res = await fetch('/api/studio/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    token?: string;
    user?: StudioAuthUser;
    error?: string;
  };
  if (!res.ok || !data.token) {
    return { ok: false, error: data.error || 'Sign-in failed.' };
  }
  inMemoryToken = data.token;
  currentState = {
    authenticated: true,
    setupRequired: false,
    envConfigured: currentState.envConfigured,
    user: data.user ?? { id: 'user-superadmin', role: 'superadmin' },
  };
  emit();
  return { ok: true };
}

export async function loginStudioMember(
  email: string,
  password: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const res = await fetch('/api/studio/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    token?: string;
    user?: StudioAuthUser;
    error?: string;
  };
  if (!res.ok || !data.token) {
    return { ok: false, error: data.error || 'Sign-in failed.' };
  }
  inMemoryToken = data.token;
  currentState = {
    authenticated: true,
    setupRequired: false,
    envConfigured: currentState.envConfigured,
    user: data.user ?? null,
  };
  emit();
  return { ok: true };
}

export async function logoutStudioAdmin(): Promise<void> {
  const headers = getStudioAuthHeaders();
  clearStudioAuthToken();
  try {
    await fetch('/api/studio/auth/logout', { method: 'POST', headers });
  } catch {
    // Token is already cleared locally
  }
  await refreshStudioAuthSession().catch(() => undefined);
}

export async function listStudioMemberAccounts(): Promise<
  { ok: true; accounts: StudioMemberAccountRecord[] } | { ok: false; error: string }
> {
  const res = await fetch('/api/studio/auth/accounts', {
    headers: getStudioAuthHeaders(),
    cache: 'no-store',
  });
  const data = (await res.json().catch(() => ({}))) as { accounts?: StudioMemberAccountRecord[]; error?: string };
  if (!res.ok) {
    return { ok: false, error: data.error || 'Could not load member accounts.' };
  }
  return { ok: true, accounts: data.accounts ?? [] };
}

export async function createStudioMemberAccount(input: {
  userId: string;
  email: string;
  displayName?: string;
  password: string;
}): Promise<{ ok: true; account: StudioMemberAccountRecord } | { ok: false; error: string }> {
  const res = await fetch('/api/studio/auth/accounts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...getStudioAuthHeaders() },
    body: JSON.stringify(input),
  });
  const data = (await res.json().catch(() => ({}))) as { account?: StudioMemberAccountRecord; error?: string };
  if (!res.ok || !data.account) {
    return { ok: false, error: data.error || 'Could not create member account.' };
  }
  return { ok: true, account: data.account };
}

export async function updateStudioMemberAccount(
  userId: string,
  patch: { email?: string; displayName?: string; password?: string; disabled?: boolean }
): Promise<{ ok: true; account: StudioMemberAccountRecord } | { ok: false; error: string }> {
  const res = await fetch(`/api/studio/auth/accounts/${encodeURIComponent(userId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', ...getStudioAuthHeaders() },
    body: JSON.stringify(patch),
  });
  const data = (await res.json().catch(() => ({}))) as { account?: StudioMemberAccountRecord; error?: string };
  if (!res.ok || !data.account) {
    return { ok: false, error: data.error || 'Could not update member account.' };
  }
  return { ok: true, account: data.account };
}

export async function deleteStudioMemberAccount(
  userId: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const res = await fetch(`/api/studio/auth/accounts/${encodeURIComponent(userId)}`, {
    method: 'DELETE',
    headers: getStudioAuthHeaders(),
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) {
    return { ok: false, error: data.error || 'Could not remove member account.' };
  }
  return { ok: true };
}
