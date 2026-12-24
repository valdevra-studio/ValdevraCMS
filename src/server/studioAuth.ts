import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type Express, type Request, type Response } from 'express';

export interface StudioAuthenticatedActor {
  id: string;
  role: 'superadmin' | 'member';
  isSuperAdmin: boolean;
  authSource: 'session-token';
  tokenId: string;
}

export interface StudioAuthOptions {
  /** Path for persisting the scrypt-hashed claimed admin credential. Pass `null` to keep in memory only (tests). */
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

interface StoredAdminCredential {
  version: 1;
  userId: string;
  saltHex: string;
  hashHex: string;
  claimedAt: string;
}

interface SessionPayload {
  sub: string;
  role: 'superadmin' | 'member';
  jti: string;
  iat: number;
  exp: number;
}

const DEFAULT_AUTH_STORE_PATH = path.resolve(process.cwd(), '.valdevra-data', 'studio-auth.json');
const SUPERADMIN_USER_ID = 'user-superadmin';
const DEFAULT_SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const DEFAULT_RATE_WINDOW_MS = 15 * 60 * 1000;
const DEFAULT_MAX_FAILED_ATTEMPTS = 10;
const MIN_PASSWORD_LENGTH = 8;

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

async function verifyPasswordScrypt(password: string, stored: StoredAdminCredential): Promise<boolean> {
  const derivedHex = await hashPasswordScrypt(password, stored.saltHex);
  const a = Buffer.from(derivedHex, 'hex');
  const b = Buffer.from(stored.hashHex, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function loadStoredCredential(filePath: string): StoredAdminCredential | null {
  try {
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<StoredAdminCredential>;
    if (
      parsed &&
      parsed.version === 1 &&
      typeof parsed.userId === 'string' &&
      typeof parsed.saltHex === 'string' &&
      typeof parsed.hashHex === 'string' &&
      parsed.saltHex.length >= 32 &&
      parsed.hashHex.length >= 64
    ) {
      return {
        version: 1,
        userId: parsed.userId,
        saltHex: parsed.saltHex,
        hashHex: parsed.hashHex,
        claimedAt: typeof parsed.claimedAt === 'string' ? parsed.claimedAt : new Date().toISOString(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

function saveStoredCredential(filePath: string, cred: StoredAdminCredential): void {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(cred, null, 2), { encoding: 'utf-8', mode: 0o600 });
  fs.renameSync(tmpPath, filePath);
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

  let storedCredential: StoredAdminCredential | null = persistencePath ? loadStoredCredential(persistencePath) : null;
  const revokedTokenIds = new Map<string, number>();
  const failedAttemptsByIp = new Map<string, { count: number; windowStart: number }>();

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

  const getClientKey = (req: Request): string => {
    const fwd = req.headers['x-forwarded-for'];
    if (typeof fwd === 'string' && fwd.trim()) {
      return fwd.split(',')[0].trim();
    }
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
      failedAttemptsByIp.set(ip, { count: 1, windowStart: now });
      return;
    }
    rec.count += 1;
  };

  const clearFailedAttempts = (ip: string) => {
    failedAttemptsByIp.delete(ip);
  };

  const signToken = (userId: string, role: 'superadmin' | 'member'): { token: string; expiresAt: string; jti: string } => {
    const now = Date.now();
    const exp = now + sessionTtlMs;
    const jti = crypto.randomBytes(16).toString('hex');
    const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
    const payload: SessionPayload = { sub: userId, role, jti, iat: now, exp };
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
      version: 1,
      userId: SUPERADMIN_USER_ID,
      saltHex,
      hashHex,
      claimedAt: new Date().toISOString(),
    };
    storedCredential = cred;
    if (persistencePath) {
      saveStoredCredential(persistencePath, cred);
    }
    return cred;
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
        user: actor ? { id: actor.id, role: actor.role } : null,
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
      if (password.length < MIN_PASSWORD_LENGTH || password.length > 256) {
        res.status(400).json({
          code: 'WEAK_PASSWORD',
          error: `Choose an admin password between ${MIN_PASSWORD_LENGTH} and 256 characters.`,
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
      const status = getStatus();
      if (status.setupRequired) {
        res.status(409).json({
          code: 'SETUP_REQUIRED',
          error: 'Studio admin password has not been set up yet.',
        });
        return;
      }
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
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

    return [
      'GET /api/studio/auth/session',
      'POST /api/studio/auth/setup',
      'POST /api/studio/auth/login',
      'POST /api/studio/auth/logout',
    ];
  };

  return {
    getStatus,
    resolveRequestActor,
    issueSessionForUser,
    revokeToken,
    mountRoutes,
  };
}

export type StudioAuthService = ReturnType<typeof createStudioAuthService>;
