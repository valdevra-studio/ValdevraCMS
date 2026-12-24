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

      // 10. Repeated invalid logins trigger HTTP 429 rate limit even when client rotates spoofed X-Forwarded-For
      for (let i = 0; i < 3; i++) {
        const bad = await fetch(`${baseUrl}/api/studio/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': `203.0.113.${i + 10}` },
          body: JSON.stringify({ password: 'wrong-password' }),
        });
        expect(bad.status).toBe(401);
      }
      const rateLimited = await fetch(`${baseUrl}/api/studio/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '203.0.113.99' },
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

  it('supports superadmin-managed member sign-in credentials with RBAC, immediate revocation on reset/disable/delete, and persistence across restart', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'valdevra-member-auth-'));
    const authFile = path.join(tmpDir, 'studio-auth.json');
    const projectsFile = path.join(tmpDir, 'studio-projects.json');
    const sharedSecret = 'test-signing-secret-at-least-32-chars-long!!';
    const prevSecret = process.env.VALDEVRA_SESSION_SECRET;
    process.env.VALDEVRA_SESSION_SECRET = sharedSecret;

    const createApp = () => {
      const app = express();
      const auth = createStudioAuthService({ persistencePath: authFile, maxFailedAttempts: 10 });
      auth.mountRoutes(app);
      const studioRoutes = mountStudioProjectRoutes(app, {
        authService: auth,
        persistencePath: projectsFile,
      });
      return { app, auth, studioRoutes };
    };

    let server1: Server | null = null;
    let server2: Server | null = null;
    try {
      const s1 = createApp();
      const started1 = await startTestServer(s1.app);
      server1 = started1.server;
      const baseUrl1 = started1.baseUrl;

      // Claim admin account
      const setupRes = await fetch(`${baseUrl1}/api/studio/auth/setup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: 'super-admin-password-123' }),
      });
      expect(setupRes.status).toBe(201);
      const adminToken = ((await setupRes.json()) as { token: string }).token;
      const adminHeaders = { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' };

      // Unauthenticated cannot list accounts
      expect((await fetch(`${baseUrl1}/api/studio/auth/accounts`)).status).toBe(401);

      // Reserved superadmin ID is blocked
      const reservedRes = await fetch(`${baseUrl1}/api/studio/auth/accounts`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          userId: 'user-superadmin',
          email: 'root@example.com',
          password: 'member-password-123',
        }),
      });
      expect(reservedRes.status).toBe(409);

      // Create member account
      const memberPassword = 'initial-member-password!';
      const createRes = await fetch(`${baseUrl1}/api/studio/auth/accounts`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          userId: 'user-editor-1',
          email: 'Editor@Example.com',
          displayName: 'Alex Editor',
          password: memberPassword,
        }),
      });
      expect(createRes.status).toBe(201);
      const createdBody = (await createRes.json()) as { account: Record<string, unknown> };
      expect(createdBody.account.email).toBe('editor@example.com');
      expect(createdBody.account.displayName).toBe('Alex Editor');
      expect(createdBody.account.disabled).toBe(false);
      expect(createdBody.account).not.toHaveProperty('saltHex');
      expect(createdBody.account).not.toHaveProperty('hashHex');
      expect(createdBody.account).not.toHaveProperty('password');

      // Plaintext password never written to disk
      const diskRaw = fs.readFileSync(authFile, 'utf-8');
      expect(diskRaw).not.toContain(memberPassword);
      expect(diskRaw).toContain('editor@example.com');

      // Duplicate email rejected with 409
      const dupRes = await fetch(`${baseUrl1}/api/studio/auth/accounts`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          userId: 'user-editor-2',
          email: 'editor@example.com',
          password: 'another-valid-password!',
        }),
      });
      expect(dupRes.status).toBe(409);

      // Assign editor role to default root project
      const assignRes = await fetch(`${baseUrl1}/api/studio/projects/${DEFAULT_ROOT_PROJECT_ID}/members`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ userId: 'user-editor-1', roleId: 'editor' }),
      });
      expect(assignRes.status).toBe(200);

      // Wrong password and unknown email produce identical generic 401
      const wrongPassRes = await fetch(`${baseUrl1}/api/studio/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'editor@example.com', password: 'wrong-password-123' }),
      });
      const unknownEmailRes = await fetch(`${baseUrl1}/api/studio/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'nobody@example.com', password: 'wrong-password-123' }),
      });
      expect(wrongPassRes.status).toBe(401);
      expect(unknownEmailRes.status).toBe(401);
      expect((await wrongPassRes.json()).error).toBe('Invalid email or password.');
      expect((await unknownEmailRes.json()).error).toBe('Invalid email or password.');

      // Member logs in with case-insensitive email
      const memberLoginRes = await fetch(`${baseUrl1}/api/studio/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'EDITOR@example.com', password: memberPassword }),
      });
      expect(memberLoginRes.status).toBe(200);
      const memberLogin = (await memberLoginRes.json()) as {
        token: string;
        user: { id: string; role: string; email: string; displayName: string };
      };
      expect(memberLogin.user).toEqual({
        id: 'user-editor-1',
        role: 'member',
        email: 'editor@example.com',
        displayName: 'Alex Editor',
      });
      const memberHeaders = { Authorization: `Bearer ${memberLogin.token}`, 'Content-Type': 'application/json' };

      // Session reports member identity
      const sessRes = await (
        await fetch(`${baseUrl1}/api/studio/auth/session`, { headers: memberHeaders })
      ).json();
      expect(sessRes.authenticated).toBe(true);
      expect(sessRes.user.email).toBe('editor@example.com');

      // Member can read assigned project but gets 403 on superadmin account management
      expect(
        (await fetch(`${baseUrl1}/api/studio/projects/${DEFAULT_ROOT_PROJECT_ID}`, { headers: memberHeaders })).status
      ).toBe(200);
      expect((await fetch(`${baseUrl1}/api/studio/auth/accounts`, { headers: memberHeaders })).status).toBe(403);

      // Password reset revokes old token immediately; new password works immediately
      const newMemberPassword = 'rotated-member-password!';
      const resetRes = await fetch(`${baseUrl1}/api/studio/auth/accounts/user-editor-1`, {
        method: 'PATCH',
        headers: adminHeaders,
        body: JSON.stringify({ password: newMemberPassword }),
      });
      expect(resetRes.status).toBe(200);
      expect(
        (await fetch(`${baseUrl1}/api/studio/projects/${DEFAULT_ROOT_PROJECT_ID}`, { headers: memberHeaders })).status
      ).toBe(401);

      const reloginRes = await fetch(`${baseUrl1}/api/studio/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'editor@example.com', password: newMemberPassword }),
      });
      expect(reloginRes.status).toBe(200);
      const token2 = ((await reloginRes.json()) as { token: string }).token;
      const headers2 = { Authorization: `Bearer ${token2}`, 'Content-Type': 'application/json' };
      expect(
        (await fetch(`${baseUrl1}/api/studio/projects/${DEFAULT_ROOT_PROJECT_ID}`, { headers: headers2 })).status
      ).toBe(200);

      // Disabling account revokes active token and blocks sign-in immediately
      const disableRes = await fetch(`${baseUrl1}/api/studio/auth/accounts/user-editor-1`, {
        method: 'PATCH',
        headers: adminHeaders,
        body: JSON.stringify({ disabled: true }),
      });
      expect(disableRes.status).toBe(200);
      expect(
        (await fetch(`${baseUrl1}/api/studio/projects/${DEFAULT_ROOT_PROJECT_ID}`, { headers: headers2 })).status
      ).toBe(401);
      expect(
        (
          await fetch(`${baseUrl1}/api/studio/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: 'editor@example.com', password: newMemberPassword }),
          })
        ).status
      ).toBe(401);

      // Re-enable, restart server instance, confirm persistence & token revocation after DELETE
      expect(
        (
          await fetch(`${baseUrl1}/api/studio/auth/accounts/user-editor-1`, {
            method: 'PATCH',
            headers: adminHeaders,
            body: JSON.stringify({ disabled: false }),
          })
        ).status
      ).toBe(200);

      await stopTestServer(server1);
      server1 = null;

      const s2 = createApp();
      const started2 = await startTestServer(s2.app);
      server2 = started2.server;
      const baseUrl2 = started2.baseUrl;

      const persistedLogin = await fetch(`${baseUrl2}/api/studio/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'editor@example.com', password: newMemberPassword }),
      });
      expect(persistedLogin.status).toBe(200);
      const token3 = ((await persistedLogin.json()) as { token: string }).token;
      const headers3 = { Authorization: `Bearer ${token3}`, 'Content-Type': 'application/json' };
      expect(
        (await fetch(`${baseUrl2}/api/studio/projects/${DEFAULT_ROOT_PROJECT_ID}`, { headers: headers3 })).status
      ).toBe(200);

      // Delete account revokes token3 immediately
      const delRes = await fetch(`${baseUrl2}/api/studio/auth/accounts/user-editor-1`, {
        method: 'DELETE',
        headers: adminHeaders,
      });
      expect(delRes.status).toBe(200);
      expect(
        (await fetch(`${baseUrl2}/api/studio/projects/${DEFAULT_ROOT_PROJECT_ID}`, { headers: headers3 })).status
      ).toBe(401);
      expect(
        (
          await fetch(`${baseUrl2}/api/studio/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: 'editor@example.com', password: newMemberPassword }),
          })
        ).status
      ).toBe(401);

      // Re-creating the same userId must NOT resurrect deleted token3
      const recreateRes = await fetch(`${baseUrl2}/api/studio/auth/accounts`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          userId: 'user-editor-1',
          email: 'editor@example.com',
          displayName: 'Alex Recreated',
          password: 'brand-new-password-456',
        }),
      });
      expect(recreateRes.status).toBe(201);
      expect(
        (await fetch(`${baseUrl2}/api/studio/projects/${DEFAULT_ROOT_PROJECT_ID}`, { headers: headers3 })).status
      ).toBe(401);
    } finally {
      if (prevSecret === undefined) {
        delete process.env.VALDEVRA_SESSION_SECRET;
      } else {
        process.env.VALDEVRA_SESSION_SECRET = prevSecret;
      }
      if (server1) await stopTestServer(server1);
      if (server2) await stopTestServer(server2);
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
