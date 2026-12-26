import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type Express, type Request, type Response } from 'express';

export interface StudioAuthenticatedActor {
  id: string;
  role: 'superadmin' | 'member';
  email?: string;
  displayName?: string;
  isSuperAdmin: boolean;
  authSource: 'session-token';
  tokenId: string;
}

export interface StudioPublicMemberAccount {
  userId: string;
  email: string;
  displayName: string;
  role: 'member';
  disabled: boolean;
  createdAt: string;
  updatedAt: string;
  lastLoginAt?: string;
}

export interface StudioAuthOptions {
  /** Path for persisting the scrypt-hashed admin and member credentials. Pass `null` to keep in memory only (tests). */
  persistencePath?: string | null;
  /** Override session TTL in milliseconds (default 24h). */
  sessionTtlMs?: number;
  /** Override max failed login attempts per IP window (default 10). */
  maxFailedAttempts?: number;
  /** Override failed-attempt window in milliseconds (default 15m). */
  rateLimitWindowMs?: number;
  logger?: {
    info: (msg: string, meta?: Record<string, unknown>) => void;
    warn: (msg: string, meta?: Record<string, unknown>) => void;
  };
}

interface StoredMemberCredential {
  userId: string;
  email: string;
  displayName: string;
  saltHex: string;
  hashHex: string;
  disabled: boolean;
  tokenVersion: number;
  tokensValidAfter: number;
  createdAt: string;
  updatedAt: string;
  lastLoginAt?: string;
}

interface RevokedMemberRecord {
  revokedAt: number;
  lastVersion: number;
}

interface StoredAdminCredential {
  version: 1 | 2;
  userId: string;
  saltHex: string;
  hashHex: string;
  claimedAt: string;
  users?: StoredMemberCredential[];
  revokedUsers?: Record<string, RevokedMemberRecord>;
}

interface SessionPayload {
  sub: string;
  role: 'superadmin' | 'member';
  jti: string;
  iat: number;
  exp: number;
  tv?: number;
}

const DEFAULT_AUTH_STORE_PATH = path.resolve(process.cwd(), '.valdevra-data', 'studio-auth.json');
const SUPERADMIN_USER_ID = 'user-superadmin';
const DEFAULT_SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const DEFAULT_RATE_WINDOW_MS = 15 * 60 * 1000;
const DEFAULT_MAX_FAILED_ATTEMPTS = 10;
const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 256;
const SAFE_USER_ID = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,95}$/;
const SIMPLE_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function normalizeEmail(raw: unknown): string {
  return typeof raw === 'string' ? raw.trim().toLowerCase().slice(0, 254) : '';
}

function sanitizeDisplayName(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim().slice(0, 120);
  return trimmed || fallback;
}

function toPublicAccount(member: StoredMemberCredential): StudioPublicMemberAccount {
  return {
    userId: member.userId,
    email: member.email,
    displayName: member.displayName,
    role: 'member',
    disabled: Boolean(member.disabled),
    createdAt: member.createdAt,
    updatedAt: member.updatedAt,
    lastLoginAt: member.lastLoginAt,
  };
}

function sha256Digest(value: string): Buffer {
  return crypto.createHash('sha256').update(value, 'utf8').digest();
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const hashA = sha256Digest(a);
  const hashB = sha256Digest(b);
  return crypto.timingSafeEqual(hashA, hashB);
}

function hashPasswordScrypt(password: string, saltHex: string): Promise<string> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, Buffer.from(saltHex, 'hex'), 64, { N: 16384, r: 8, p: 1 }, (err, key) => {
      if (err) {
        reject(err);
        return;
      }
      resolve(key.toString('hex'));
    });
  });
}

async function verifyPasswordScrypt(
  password: string,
  cred: { saltHex: string; hashHex: string }
): Promise<boolean> {
  const derivedHex = await hashPasswordScrypt(password, cred.saltHex);
  const a = Buffer.from(derivedHex, 'hex');
  const b = Buffer.from(cred.hashHex, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function isValidMemberRecord(raw: unknown): raw is StoredMemberCredential {
  if (!raw || typeof raw !== 'object') return false;
  const rec = raw as Partial<StoredMemberCredential>;
  return (
    typeof rec.userId === 'string' &&
    SAFE_USER_ID.test(rec.userId) &&
    typeof rec.email === 'string' &&
    SIMPLE_EMAIL_RE.test(rec.email) &&
    typeof rec.saltHex === 'string' &&
    rec.saltHex.length >= 32 &&
    typeof rec.hashHex === 'string' &&
    rec.hashHex.length >= 64
  );
}

interface LoadedAuthStore {
  admin: StoredAdminCredential | null;
  users: StoredMemberCredential[];
  revokedUsers: Map<string, RevokedMemberRecord>;
}

const DUMMY_SALT_HEX = '00112233445566778899aabbccddeeff';
const DUMMY_HASH_HEX = '00'.repeat(64);

function loadAuthStore(filePath: string): LoadedAuthStore {
  try {
    if (!fs.existsSync(filePath)) return { admin: null, users: [], revokedUsers: new Map() };
    const raw = fs.readFileSync(filePath, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<StoredAdminCredential>;
    if (!parsed || typeof parsed !== 'object') return { admin: null, users: [], revokedUsers: new Map() };
    const users = Array.isArray(parsed.users)
      ? parsed.users.filter(isValidMemberRecord).map((u) => ({
          ...u,
          email: normalizeEmail(u.email),
          displayName: sanitizeDisplayName(u.displayName, u.email),
          disabled: Boolean(u.disabled),
          tokenVersion: typeof u.tokenVersion === 'number' && u.tokenVersion >= 1 ? Math.floor(u.tokenVersion) : 1,
          tokensValidAfter: typeof u.tokensValidAfter === 'number' ? u.tokensValidAfter : 0,
          createdAt: typeof u.createdAt === 'string' ? u.createdAt : new Date().toISOString(),
          updatedAt: typeof u.updatedAt === 'string' ? u.updatedAt : new Date().toISOString(),
        }))
      : [];
    const revokedUsers = new Map<string, RevokedMemberRecord>();
    if (parsed.revokedUsers && typeof parsed.revokedUsers === 'object' && !Array.isArray(parsed.revokedUsers)) {
      for (const [userId, rec] of Object.entries(parsed.revokedUsers)) {
        if (
          SAFE_USER_ID.test(userId) &&
          rec &&
          typeof rec === 'object' &&
          typeof rec.revokedAt === 'number' &&
          typeof rec.lastVersion === 'number'
        ) {
          revokedUsers.set(userId, {
            revokedAt: rec.revokedAt,
            lastVersion: Math.max(1, Math.floor(rec.lastVersion)),
          });
        }
      }
    }
    const hasAdmin =
      (parsed.version === 1 || parsed.version === 2) &&
      typeof parsed.userId === 'string' &&
      typeof parsed.saltHex === 'string' &&
      typeof parsed.hashHex === 'string' &&
      parsed.saltHex.length >= 32 &&
      parsed.hashHex.length >= 64;
    if (!hasAdmin) {
      return { admin: null, users, revokedUsers };
    }
    return {
      admin: {
        version: parsed.version === 2 ? 2 : 1,
        userId: parsed.userId!,
        saltHex: parsed.saltHex!,
        hashHex: parsed.hashHex!,
        claimedAt: typeof parsed.claimedAt === 'string' ? parsed.claimedAt : new Date().toISOString(),
      },
      users,
      revokedUsers,
    };
  } catch {
    return { admin: null, users: [], revokedUsers: new Map() };
  }
}

function saveAuthStore(
  filePath: string,
  admin: StoredAdminCredential | null,
  users: StoredMemberCredential[],
  revokedUsers: Map<string, RevokedMemberRecord>
): void {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  const revokedObj = Object.fromEntries(revokedUsers.entries());
  const hasExtended = users.length > 0 || revokedUsers.size > 0;
  const payload = admin
    ? {
        ...admin,
        version: hasExtended ? 2 : admin.version,
        users,
        ...(revokedUsers.size > 0 ? { revokedUsers: revokedObj } : {}),
      }
    : {
        version: 2,
        userId: '',
        saltHex: '',
        hashHex: '',
        claimedAt: '',
        users,
        ...(revokedUsers.size > 0 ? { revokedUsers: revokedObj } : {}),
      };
  try {
    fs.writeFileSync(tmpPath, JSON.stringify(payload, null, 2), { encoding: 'utf-8', mode: 0o600 });
    fs.renameSync(tmpPath, filePath);
  } catch (err) {
    try {
      fs.unlinkSync(tmpPath);
    } catch {
      // ignore cleanup failure
    }
    throw err;
  }
}

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input).toString('base64url');
}

function base64UrlDecode(input: string): string {
  return Buffer.from(input, 'base64url').toString('utf8');
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (typeof header !== 'string') return null;
  const trimmed = header.trim();
  if (!trimmed.toLowerCase().startsWith('bearer ')) return null;
  const token = trimmed.slice(7).trim();
  return token.length > 0 ? token : null;
}

export function createStudioAuthService(options: StudioAuthOptions = {}) {
  const persistencePath = options.persistencePath === undefined ? DEFAULT_AUTH_STORE_PATH : options.persistencePath;
  const sessionTtlMs = options.sessionTtlMs ?? DEFAULT_SESSION_TTL_MS;
  const maxFailedAttempts = options.maxFailedAttempts ?? DEFAULT_MAX_FAILED_ATTEMPTS;
  const rateLimitWindowMs = options.rateLimitWindowMs ?? DEFAULT_RATE_WINDOW_MS;

  // Signing key comes from env when set, otherwise an ephemeral cryptographically random key in memory.
  const signingSecret =
    typeof process.env.VALDEVRA_SESSION_SECRET === 'string' && process.env.VALDEVRA_SESSION_SECRET.trim().length >= 16
      ? process.env.VALDEVRA_SESSION_SECRET.trim()
      : crypto.randomBytes(32).toString('hex');

  const loaded = persistencePath
    ? loadAuthStore(persistencePath)
    : { admin: null, users: [], revokedUsers: new Map<string, RevokedMemberRecord>() };
  let storedCredential: StoredAdminCredential | null = loaded.admin;
  let memberAccounts: StoredMemberCredential[] = loaded.users;
  const revokedUsers = loaded.revokedUsers;
  const revokedTokenIds = new Map<string, number>();
  const failedAttemptsByIp = new Map<string, { count: number; windowStart: number }>();
  const accountDeletedHooks: Array<(userId: string) => void> = [];

  const persistStore = () => {
    if (!persistencePath) return;
    saveAuthStore(persistencePath, storedCredential, memberAccounts, revokedUsers);
  };

  const getEnvPasscode = (): string => {
    const raw = process.env.VALDEVRA_ADMIN_PASSCODE;
    return typeof raw === 'string' ? raw.trim() : '';
  };

  const getStatus = () => {
    const envConfigured = getEnvPasscode().length > 0;
    const claimed = Boolean(storedCredential);
    return {
      envConfigured,
      claimed,
      setupRequired: !envConfigured && !claimed,
      memberAccountCount: memberAccounts.length,
    };
  };

  const pruneExpiredState = () => {
    const now = Date.now();
    for (const [jti, exp] of revokedTokenIds.entries()) {
      if (exp <= now) revokedTokenIds.delete(jti);
    }
    for (const [ip, entry] of failedAttemptsByIp.entries()) {
      if (now - entry.windowStart >= rateLimitWindowMs) failedAttemptsByIp.delete(ip);
    }
  };

  const MAX_TRACKED_IPS = 5000;

  const getClientKey = (req: Request): string => {
    // Use Express proxy-aware req.ip (never trust the spoofable leftmost X-Forwarded-For entry directly).
    return req.ip || req.socket?.remoteAddress || 'unknown';
  };

  const isRateLimited = (ip: string): boolean => {
    pruneExpiredState();
    const rec = failedAttemptsByIp.get(ip);
    if (!rec) return false;
    return rec.count >= maxFailedAttempts && Date.now() - rec.windowStart < rateLimitWindowMs;
  };

  const recordFailedAttempt = (ip: string) => {
    const now = Date.now();
    const rec = failedAttemptsByIp.get(ip);
    if (!rec || now - rec.windowStart >= rateLimitWindowMs) {
      if (!rec && failedAttemptsByIp.size >= MAX_TRACKED_IPS) {
        const oldestKey = failedAttemptsByIp.keys().next().value;
        if (oldestKey !== undefined) failedAttemptsByIp.delete(oldestKey);
      }
      failedAttemptsByIp.set(ip, { count: 1, windowStart: now });
      return;
    }
    rec.count += 1;
  };

  const clearFailedAttempts = (ip: string) => {
    failedAttemptsByIp.delete(ip);
  };

  const signToken = (
    userId: string,
    role: 'superadmin' | 'member',
    tokenVersion?: number
  ): { token: string; expiresAt: string; jti: string } => {
    const now = Date.now();
    const exp = now + sessionTtlMs;
    const jti = crypto.randomBytes(16).toString('hex');
    const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
    const payload: SessionPayload = {
      sub: userId,
      role,
      jti,
      iat: now,
      exp,
      ...(typeof tokenVersion === 'number' ? { tv: tokenVersion } : {}),
    };
    const body = base64UrlEncode(JSON.stringify(payload));
    const sig = crypto.createHmac('sha256', signingSecret).update(`${header}.${body}`).digest('base64url');
    return {
      token: `${header}.${body}.${sig}`,
      expiresAt: new Date(exp).toISOString(),
      jti,
    };
  };

  const verifyBearerToken = (token: string): StudioAuthenticatedActor | null => {
    pruneExpiredState();
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [header, body, sig] = parts;
    if (!header || !body || !sig) return null;
    const expectedSig = crypto.createHmac('sha256', signingSecret).update(`${header}.${body}`).digest('base64url');
    const sigBuf = Buffer.from(sig, 'utf8');
    const expectedBuf = Buffer.from(expectedSig, 'utf8');
    if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
      return null;
    }
    try {
      const parsed = JSON.parse(base64UrlDecode(body)) as Partial<SessionPayload>;
      if (
        !parsed ||
        typeof parsed.sub !== 'string' ||
        typeof parsed.jti !== 'string' ||
        typeof parsed.exp !== 'number' ||
        (parsed.role !== 'superadmin' && parsed.role !== 'member')
      ) {
        return null;
      }
      if (parsed.exp <= Date.now()) return null;
      if (revokedTokenIds.has(parsed.jti)) return null;

      if (parsed.role === 'member') {
        const account = memberAccounts.find((m) => m.userId === parsed.sub);
        if (account) {
          if (account.disabled) return null;
          if (typeof parsed.tv !== 'number' || parsed.tv !== account.tokenVersion) return null;
          if (typeof parsed.iat === 'number' && parsed.iat < account.tokensValidAfter) return null;
          return {
            id: account.userId,
            role: 'member',
            email: account.email,
            displayName: account.displayName,
            isSuperAdmin: false,
            authSource: 'session-token',
            tokenId: parsed.jti,
          };
        }
        // Reject tokens belonging to deleted managed member accounts immediately.
        const revoked = revokedUsers.get(parsed.sub);
        if (revoked) {
          if (typeof parsed.tv === 'number' && parsed.tv <= revoked.lastVersion) return null;
          if (typeof parsed.iat !== 'number' || parsed.iat <= revoked.revokedAt) return null;
        }
      }

      return {
        id: parsed.sub,
        role: parsed.role,
        isSuperAdmin: parsed.role === 'superadmin',
        authSource: 'session-token',
        tokenId: parsed.jti,
      };
    } catch {
      return null;
    }
  };

  const resolveRequestActor = (req: Request): StudioAuthenticatedActor | null => {
    const token = extractBearerToken(req);
    if (!token) return null;
    return verifyBearerToken(token);
  };

  const requireSuperAdmin = (req: Request, res: Response): StudioAuthenticatedActor | null => {
    const actor = resolveRequestActor(req);
    if (!actor) {
      res.status(401).json({
        code: 'AUTH_REQUIRED',
        error: 'Studio authentication required. Sign in to continue.',
      });
      return null;
    }
    if (!actor.isSuperAdmin) {
      res.status(403).json({
        code: 'FORBIDDEN',
        error: 'Only Studio superadmin accounts can manage member sign-in credentials.',
      });
      return null;
    }
    return actor;
  };

  const revokeToken = (token: string): boolean => {
    const actor = verifyBearerToken(token);
    if (!actor) return false;
    revokedTokenIds.set(actor.tokenId, Date.now() + sessionTtlMs);
    return true;
  };

  const issueSessionForUser = (userId: string, role: 'superadmin' | 'member') => signToken(userId, role);

  const verifyAdminPassword = async (password: string): Promise<boolean> => {
    const envPasscode = getEnvPasscode();
    // Configured environment passcode always takes precedence over any claimed fallback hash.
    if (envPasscode.length > 0) {
      return timingSafeStringEqual(password, envPasscode);
    }
    if (!storedCredential) return false;
    return verifyPasswordScrypt(password, storedCredential);
  };

  const claimInitialAdminPassword = async (password: string): Promise<StoredAdminCredential> => {
    const saltHex = crypto.randomBytes(16).toString('hex');
    const hashHex = await hashPasswordScrypt(password, saltHex);
    const cred: StoredAdminCredential = {
      version: memberAccounts.length > 0 ? 2 : 1,
      userId: SUPERADMIN_USER_ID,
      saltHex,
      hashHex,
      claimedAt: new Date().toISOString(),
    };
    storedCredential = cred;
    persistStore();
    return cred;
  };

  const listMemberAccounts = (): StudioPublicMemberAccount[] => memberAccounts.map(toPublicAccount);

  const upsertMemberAccount = async (input: {
    userId: string;
    email: string;
    displayName?: string;
    password: string;
    disabled?: boolean;
  }): Promise<StudioPublicMemberAccount> => {
    const email = normalizeEmail(input.email);
    const saltHex = crypto.randomBytes(16).toString('hex');
    const hashHex = await hashPasswordScrypt(input.password, saltHex);
    const nowIso = new Date().toISOString();
    const nowMs = Date.now();
    const existing = memberAccounts.find((m) => m.userId === input.userId);
    const previousRevoked = revokedUsers.get(input.userId);
    const nextVersion = Math.max(existing?.tokenVersion ?? 0, previousRevoked?.lastVersion ?? 0) + 1;
    const record: StoredMemberCredential = {
      userId: input.userId,
      email,
      displayName: sanitizeDisplayName(input.displayName, existing?.displayName ?? email),
      saltHex,
      hashHex,
      disabled: typeof input.disabled === 'boolean' ? input.disabled : false,
      tokenVersion: nextVersion,
      tokensValidAfter: nowMs,
      createdAt: existing?.createdAt ?? nowIso,
      updatedAt: nowIso,
      lastLoginAt: existing?.lastLoginAt,
    };
    revokedUsers.delete(input.userId);
    memberAccounts = [...memberAccounts.filter((m) => m.userId !== input.userId), record];
    persistStore();
    return toPublicAccount(record);
  };

  const mountRoutes = (app: Express) => {
    const jsonBody = express.json({ limit: '16kb' });

    app.get('/api/studio/auth/session', (req: Request, res: Response) => {
      const status = getStatus();
      const actor = resolveRequestActor(req);
      res.setHeader('Cache-Control', 'no-store');
      res.json({
        authenticated: Boolean(actor),
        setupRequired: status.setupRequired,
        envConfigured: status.envConfigured,
        user: actor
          ? {
              id: actor.id,
              role: actor.role,
              ...(actor.email ? { email: actor.email } : {}),
              ...(actor.displayName ? { displayName: actor.displayName } : {}),
            }
          : null,
      });
    });

    app.post('/api/studio/auth/setup', jsonBody, async (req: Request, res: Response) => {
      res.setHeader('Cache-Control', 'no-store');
      const status = getStatus();
      if (!status.setupRequired) {
        res.status(409).json({
          code: 'SETUP_LOCKED',
          error: status.envConfigured
            ? 'Studio admin authentication is managed by VALDEVRA_ADMIN_PASSCODE.'
            : 'Studio admin password has already been claimed. Please sign in.',
        });
        return;
      }
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      if (password.length < MIN_PASSWORD_LENGTH || password.length > MAX_PASSWORD_LENGTH) {
        res.status(400).json({
          code: 'WEAK_PASSWORD',
          error: `Choose an admin password between ${MIN_PASSWORD_LENGTH} and ${MAX_PASSWORD_LENGTH} characters.`,
        });
        return;
      }
      try {
        const cred = await claimInitialAdminPassword(password);
        const session = signToken(cred.userId, 'superadmin');
        options.logger?.info('Initial Studio admin credential claimed', { userId: cred.userId });
        res.status(201).json({
          authenticated: true,
          token: session.token,
          expiresAt: session.expiresAt,
          user: { id: cred.userId, role: 'superadmin' },
        });
      } catch (err) {
        options.logger?.warn('Failed to claim initial Studio admin password', {
          error: err instanceof Error ? err.message : String(err),
        });
        res.status(500).json({ code: 'SETUP_FAILED', error: 'Could not save admin credential.' });
      }
    });

    app.post('/api/studio/auth/login', jsonBody, async (req: Request, res: Response) => {
      res.setHeader('Cache-Control', 'no-store');
      const ip = getClientKey(req);
      if (isRateLimited(ip)) {
        res.status(429).json({
          code: 'RATE_LIMITED',
          error: 'Too many failed sign-in attempts. Please wait and try again.',
        });
        return;
      }

      const rawEmail = req.body?.email;
      const hasEmail = typeof rawEmail === 'string' && rawEmail.trim().length > 0;
      const password = typeof req.body?.password === 'string' ? req.body.password : '';

      if (hasEmail) {
        const email = normalizeEmail(rawEmail);
        if (!password) {
          res.status(400).json({ code: 'MISSING_PASSWORD', error: 'Password is required.' });
          return;
        }
        try {
          const account = memberAccounts.find((m) => m.email === email);
          if (!account || account.disabled) {
            await verifyPasswordScrypt(password, { saltHex: DUMMY_SALT_HEX, hashHex: DUMMY_HASH_HEX });
            recordFailedAttempt(ip);
            res.status(401).json({ code: 'INVALID_CREDENTIALS', error: 'Invalid email or password.' });
            return;
          }
          const valid = await verifyPasswordScrypt(password, account);
          if (!valid) {
            recordFailedAttempt(ip);
            res.status(401).json({ code: 'INVALID_CREDENTIALS', error: 'Invalid email or password.' });
            return;
          }
          clearFailedAttempts(ip);
          const nowIso = new Date().toISOString();
          memberAccounts = memberAccounts.map((m) =>
            m.userId === account.userId ? { ...m, lastLoginAt: nowIso } : m
          );
          persistStore();
          const session = signToken(account.userId, 'member', account.tokenVersion);
          res.json({
            authenticated: true,
            token: session.token,
            expiresAt: session.expiresAt,
            user: {
              id: account.userId,
              role: 'member',
              email: account.email,
              displayName: account.displayName,
            },
          });
        } catch (err) {
          options.logger?.warn('Studio member sign-in verification error', {
            error: err instanceof Error ? err.message : String(err),
          });
          res.status(500).json({ code: 'AUTH_ERROR', error: 'Authentication check failed.' });
        }
        return;
      }

      const status = getStatus();
      if (status.setupRequired) {
        res.status(409).json({
          code: 'SETUP_REQUIRED',
          error: 'Studio admin password has not been set up yet.',
        });
        return;
      }
      if (!password) {
        res.status(400).json({ code: 'MISSING_PASSWORD', error: 'Admin password is required.' });
        return;
      }
      try {
        const valid = await verifyAdminPassword(password);
        if (!valid) {
          recordFailedAttempt(ip);
          res.status(401).json({ code: 'INVALID_CREDENTIALS', error: 'Invalid admin password.' });
          return;
        }
        clearFailedAttempts(ip);
        const session = signToken(SUPERADMIN_USER_ID, 'superadmin');
        res.json({
          authenticated: true,
          token: session.token,
          expiresAt: session.expiresAt,
          user: { id: SUPERADMIN_USER_ID, role: 'superadmin' },
        });
      } catch (err) {
        options.logger?.warn('Studio sign-in verification error', {
          error: err instanceof Error ? err.message : String(err),
        });
        res.status(500).json({ code: 'AUTH_ERROR', error: 'Authentication check failed.' });
      }
    });

    app.post('/api/studio/auth/logout', (req: Request, res: Response) => {
      res.setHeader('Cache-Control', 'no-store');
      const token = extractBearerToken(req);
      if (token) revokeToken(token);
      res.json({ ok: true, authenticated: false });
    });

    app.get('/api/studio/auth/accounts', (req: Request, res: Response) => {
      res.setHeader('Cache-Control', 'no-store');
      if (!requireSuperAdmin(req, res)) return;
      res.json({ accounts: listMemberAccounts() });
    });

    app.post('/api/studio/auth/accounts', jsonBody, async (req: Request, res: Response) => {
      res.setHeader('Cache-Control', 'no-store');
      if (!requireSuperAdmin(req, res)) return;
      const userId = typeof req.body?.userId === 'string' ? req.body.userId.trim() : '';
      const email = normalizeEmail(req.body?.email);
      const displayName = typeof req.body?.displayName === 'string' ? req.body.displayName : undefined;
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      const disabled = typeof req.body?.disabled === 'boolean' ? req.body.disabled : undefined;

      if (!SAFE_USER_ID.test(userId)) {
        res.status(400).json({ code: 'INVALID_USER_ID', error: 'A valid userId is required.' });
        return;
      }
      if (userId === SUPERADMIN_USER_ID) {
        res.status(409).json({
          code: 'RESERVED_ACCOUNT',
          error: 'The primary Studio superadmin account cannot be managed as a member account.',
        });
        return;
      }
      if (!SIMPLE_EMAIL_RE.test(email)) {
        res.status(400).json({ code: 'INVALID_EMAIL', error: 'A valid email address is required.' });
        return;
      }
      if (password.length < MIN_PASSWORD_LENGTH || password.length > MAX_PASSWORD_LENGTH) {
        res.status(400).json({
          code: 'WEAK_PASSWORD',
          error: `Choose a password between ${MIN_PASSWORD_LENGTH} and ${MAX_PASSWORD_LENGTH} characters.`,
        });
        return;
      }
      const duplicateEmail = memberAccounts.find((m) => m.email === email && m.userId !== userId);
      if (duplicateEmail) {
        res.status(409).json({ code: 'EMAIL_EXISTS', error: 'That email address is already assigned to another member.' });
        return;
      }
      try {
        const account = await upsertMemberAccount({ userId, email, displayName, password, disabled });
        res.status(201).json({ account });
      } catch (err) {
        options.logger?.warn('Failed to save Studio member account', {
          error: err instanceof Error ? err.message : String(err),
        });
        res.status(500).json({ code: 'ACCOUNT_SAVE_FAILED', error: 'Could not save member account.' });
      }
    });

    app.patch('/api/studio/auth/accounts/:userId', jsonBody, async (req: Request, res: Response) => {
      res.setHeader('Cache-Control', 'no-store');
      if (!requireSuperAdmin(req, res)) return;
      const userId = typeof req.params.userId === 'string' ? req.params.userId.trim() : '';
      const existing = memberAccounts.find((m) => m.userId === userId);
      if (!existing) {
        res.status(404).json({ code: 'NOT_FOUND', error: 'Member sign-in account not found.' });
        return;
      }
      const nextEmail = req.body?.email !== undefined ? normalizeEmail(req.body.email) : existing.email;
      if (!SIMPLE_EMAIL_RE.test(nextEmail)) {
        res.status(400).json({ code: 'INVALID_EMAIL', error: 'A valid email address is required.' });
        return;
      }
      if (memberAccounts.some((m) => m.email === nextEmail && m.userId !== userId)) {
        res.status(409).json({ code: 'EMAIL_EXISTS', error: 'That email address is already assigned to another member.' });
        return;
      }
      let nextSaltHex = existing.saltHex;
      let nextHashHex = existing.hashHex;
      let tokensValidAfter = existing.tokensValidAfter;
      let nextTokenVersion = existing.tokenVersion;

      if (typeof req.body?.password === 'string' && req.body.password.length > 0) {
        if (req.body.password.length < MIN_PASSWORD_LENGTH || req.body.password.length > MAX_PASSWORD_LENGTH) {
          res.status(400).json({
            code: 'WEAK_PASSWORD',
            error: `Choose a password between ${MIN_PASSWORD_LENGTH} and ${MAX_PASSWORD_LENGTH} characters.`,
          });
          return;
        }
        nextSaltHex = crypto.randomBytes(16).toString('hex');
        nextHashHex = await hashPasswordScrypt(req.body.password, nextSaltHex);
        tokensValidAfter = Date.now();
        nextTokenVersion += 1;
      }
      const nextDisabled = typeof req.body?.disabled === 'boolean' ? req.body.disabled : existing.disabled;
      if (nextDisabled && !existing.disabled) {
        tokensValidAfter = Date.now();
        nextTokenVersion += 1;
      }
      const updated: StoredMemberCredential = {
        ...existing,
        email: nextEmail,
        displayName: sanitizeDisplayName(req.body?.displayName, existing.displayName),
        saltHex: nextSaltHex,
        hashHex: nextHashHex,
        disabled: nextDisabled,
        tokenVersion: nextTokenVersion,
        tokensValidAfter,
        updatedAt: new Date().toISOString(),
      };
      memberAccounts = memberAccounts.map((m) => (m.userId === userId ? updated : m));
      persistStore();
      res.json({ account: toPublicAccount(updated) });
    });

    app.delete('/api/studio/auth/accounts/:userId', (req: Request, res: Response) => {
      res.setHeader('Cache-Control', 'no-store');
      if (!requireSuperAdmin(req, res)) return;
      const userId = typeof req.params.userId === 'string' ? req.params.userId.trim() : '';
      const existing = memberAccounts.find((m) => m.userId === userId);
      if (!existing) {
        res.status(404).json({ code: 'NOT_FOUND', error: 'Member sign-in account not found.' });
        return;
      }
      revokedUsers.set(userId, { revokedAt: Date.now(), lastVersion: existing.tokenVersion });
      memberAccounts = memberAccounts.filter((m) => m.userId !== userId);
      persistStore();
      for (const hook of accountDeletedHooks) {
        try {
          hook(userId);
        } catch (err) {
          options.logger?.warn('Account deletion cleanup hook failed', {
            userId,
            error: err instanceof Error ? err.message : String(err),
          });
        }
      }
      res.json({ ok: true, deletedUserId: userId });
    });

    return [
      'GET /api/studio/auth/session',
      'POST /api/studio/auth/setup',
      'POST /api/studio/auth/login',
      'POST /api/studio/auth/logout',
      'GET /api/studio/auth/accounts',
      'POST /api/studio/auth/accounts',
      'PATCH /api/studio/auth/accounts/:userId',
      'DELETE /api/studio/auth/accounts/:userId',
    ];
  };

  return {
    getStatus,
    resolveRequestActor,
    issueSessionForUser,
    revokeToken,
    listMemberAccounts,
    onAccountDeleted: (handler: (userId: string) => void): (() => void) => {
      accountDeletedHooks.push(handler);
      return () => {
        const idx = accountDeletedHooks.indexOf(handler);
        if (idx >= 0) accountDeletedHooks.splice(idx, 1);
      };
    },
    mountRoutes,
  };
}

export type StudioAuthService = ReturnType<typeof createStudioAuthService>;
