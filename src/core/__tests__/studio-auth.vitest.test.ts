import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Server } from 'node:http';
import express from 'express';
import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_ROOT_PROJECT_ID } from '@valdevra-cms/projects';
import { createStudioAuthService } from '../../server/studioAuth';
import { mountStudioProjectRoutes } from '../../server/projectRoutes';
import { mountMultiDatabaseRoutes } from '../../server/multiDatabaseRoutes';

async function startTestServer(app: express.Express): Promise<{ server: Server; baseUrl: string }> {
  return new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      resolve({ server, baseUrl: `http://127.0.0.1:${port}` });
    });
  });
}

async function stopTestServer(server: Server): Promise<void> {
  return new Promise((resolve) => {
    server.close(() => resolve());
  });
}

describe('Studio Server Authentication & Verified Actor Propagation', () => {
  const originalEnvPasscode = process.env.VALDEVRA_ADMIN_PASSCODE;

  afterEach(() => {
    if (originalEnvPasscode === undefined) {
      delete process.env.VALDEVRA_ADMIN_PASSCODE;
    } else {
      process.env.VALDEVRA_ADMIN_PASSCODE = originalEnvPasscode;
    }
  });

  it('rejects unauthenticated requests and spoofed role headers, claims scrypt-hashed password once, enforces RBAC, revokes logout tokens, and logs verified actor IDs in Multi-Database', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'valdevra-auth-test-'));
    const authFile = path.join(tmpDir, 'studio-auth.json');
    const projectsFile = path.join(tmpDir, 'studio-projects.json');

    const app = express();
    const studioAuth = createStudioAuthService({
      persistencePath: authFile,
      maxFailedAttempts: 3,
      rateLimitWindowMs: 60_000,
    });
    studioAuth.mountRoutes(app);
    const studioRoutes = mountStudioProjectRoutes(app, {
      authService: studioAuth,
      persistencePath: projectsFile,
    });
    mountMultiDatabaseRoutes(app, {
      getProjects: () => studioRoutes.getProjects(),
      authorizeProjectPermission: studioRoutes.authorizeProjectPermission,
      persistencePath: false,
    });

    const { server, baseUrl } = await startTestServer(app);
    try {
      // 1. Initial session reports first-run setup required
      const s0 = await (await fetch(`${baseUrl}/api/studio/auth/session`)).json();
      expect(s0).toEqual({
        authenticated: false,
        setupRequired: true,
        envConfigured: false,
        user: null,
      });

      // 2. Unauthenticated requests to Studio & Multi-Database fail closed with 401
      const unauthProjects = await fetch(`${baseUrl}/api/studio/projects`);
      expect(unauthProjects.status).toBe(401);
      const unauthDb = await fetch(`${baseUrl}/api/studio/projects/${DEFAULT_ROOT_PROJECT_ID}/databases/overview`);
      expect(unauthDb.status).toBe(401);

      // 3. Spoofed x-valdevra-actor / x-valdevra-role headers MUST be rejected with 401
      const spoofed = await fetch(`${baseUrl}/api/studio/projects`, {
        headers: {
          'x-valdevra-actor': 'user-superadmin',
          'x-valdevra-role': 'superadmin',
        },
      });
      expect(spoofed.status).toBe(401);

      // 4. Short password rejected
      const weak = await fetch(`${baseUrl}/api/studio/auth/setup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: 'short' }),
      });
      expect(weak.status).toBe(400);

      // 5. Claim initial admin password once — stored strictly as scrypt salt+hash
      const setupPassword = 'correct-horse-battery-staple!';
      const claimedRes = await fetch(`${baseUrl}/api/studio/auth/setup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: setupPassword }),
      });
      expect(claimedRes.status).toBe(201);
      const claimed = (await claimedRes.json()) as { token: string; user: { id: string; role: string } };
      expect(claimed.token.length).toBeGreaterThan(20);
      expect(claimed.user.id).toBe('user-superadmin');

      const diskAuthRaw = fs.readFileSync(authFile, 'utf-8');
      expect(diskAuthRaw).not.toContain(setupPassword);
      expect(diskAuthRaw).toContain('saltHex');
      expect(diskAuthRaw).toContain('hashHex');

      // 6. Second setup attempt is locked with 409
      const secondSetup = await fetch(`${baseUrl}/api/studio/auth/setup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: 'another-valid-password' }),
      });
      expect(secondSetup.status).toBe(409);

      // 7. Authenticated superadmin can access Studio & Multi-Database and records verified actor in DB audit logs
      const authHeaders = { Authorization: `Bearer ${claimed.token}`, 'Content-Type': 'application/json' };
      const projectsRes = await fetch(`${baseUrl}/api/studio/projects`, { headers: authHeaders });
      expect(projectsRes.status).toBe(200);

      const installRes = await fetch(
        `${baseUrl}/api/studio/projects/${DEFAULT_ROOT_PROJECT_ID}/databases/providers/valdevra-db-postgres/install`,
        { method: 'POST', headers: authHeaders }
      );
      expect(installRes.status).toBe(200);
      const overview = (await (
        await fetch(`${baseUrl}/api/studio/projects/${DEFAULT_ROOT_PROJECT_ID}/databases/overview`, {
          headers: authHeaders,
        })
      ).json()) as { auditLog: Array<{ actor: string; action: string }> };
      expect(overview.auditLog[0]?.actor).toBe('user-superadmin');
      expect(overview.auditLog[0]?.actor).not.toBe('admin');

      // 8. Member session without write/backup permission gets HTTP 403 on Multi-Database mutations
      const memberToken = studioAuth.issueSessionForUser('user-viewer-1', 'member').token;
      const memberHeaders = { Authorization: `Bearer ${memberToken}`, 'Content-Type': 'application/json' };
      const memberAdd = await fetch(`${baseUrl}/api/studio/projects/${DEFAULT_ROOT_PROJECT_ID}/members`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ userId: 'user-viewer-1', roleId: 'viewer' }),
      });
      expect(memberAdd.status).toBe(200);
      const viewerRead = await fetch(`${baseUrl}/api/studio/projects/${DEFAULT_ROOT_PROJECT_ID}/databases/overview`, {
        headers: memberHeaders,
      });
      expect(viewerRead.status).toBe(403);

      // 9. Logout revokes Bearer token immediately
      const logoutRes = await fetch(`${baseUrl}/api/studio/auth/logout`, {
        method: 'POST',
        headers: authHeaders,
      });
      expect(logoutRes.status).toBe(200);
      const afterLogout = await fetch(`${baseUrl}/api/studio/projects`, { headers: authHeaders });
      expect(afterLogout.status).toBe(401);

      // 10. Repeated invalid logins trigger HTTP 429 rate limit
      for (let i = 0; i < 3; i++) {
        const bad = await fetch(`${baseUrl}/api/studio/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ password: 'wrong-password' }),
        });
        expect(bad.status).toBe(401);
      }
      const rateLimited = await fetch(`${baseUrl}/api/studio/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: setupPassword }),
      });
      expect(rateLimited.status).toBe(429);
    } finally {
      await stopTestServer(server);
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('gives VALDEVRA_ADMIN_PASSCODE env var precedence over claimed fallback hash', async () => {
    const authService = createStudioAuthService({ persistencePath: null });
    const app = express();
    authService.mountRoutes(app);
    const { server, baseUrl } = await startTestServer(app);
    try {
      // Claim fallback password while env is unset
      const setup = await fetch(`${baseUrl}/api/studio/auth/setup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: 'fallback-password-123' }),
      });
      expect(setup.status).toBe(201);

      // Set env passcode override
      process.env.VALDEVRA_ADMIN_PASSCODE = 'env-override-passcode-999';
      const session = await (await fetch(`${baseUrl}/api/studio/auth/session`)).json();
      expect(session.envConfigured).toBe(true);
      expect(session.setupRequired).toBe(false);

      const oldPass = await fetch(`${baseUrl}/api/studio/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: 'fallback-password-123' }),
      });
      expect(oldPass.status).toBe(401);

      const envPass = await fetch(`${baseUrl}/api/studio/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: 'env-override-passcode-999' }),
      });
      expect(envPass.status).toBe(200);
    } finally {
      await stopTestServer(server);
    }
  });
});
