import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Server } from 'node:http';
import express from 'express';
import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_ROOT_PROJECT_ID } from '@valdevra-cms/projects';
import { createStudioAuthService } from '../../server/studioAuth';
import { mountStudioProjectRoutes } from '../../server/projectRoutes';
import { createRuntimeEnvConfigService } from '../../server/runtimeEnvConfig';
import { mountMultiDatabaseRoutes } from '../../server/multiDatabaseRoutes';
import { mountAiEngineeringRoutes } from '../../server/aiEngineeringRoutes';
import { mountWebAiRoutes } from '../../server/webAiRoutes';
import { mountServerAiRoutes } from '../../server/aiRoutes';

async function startServer(app: express.Express): Promise<{ server: Server; baseUrl: string }> {
  return new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      resolve({ server, baseUrl: `http://127.0.0.1:${port}` });
    });
  });
}

async function stopServer(server: Server): Promise<void> {
  return new Promise((resolve) => server.close(() => resolve()));
}

describe('Studio Adversarial Security & Multi-Project Isolation Suite', () => {
  const originalMasterKey = process.env.VALDEVRA_CONFIG_MASTER_KEY;
  const cleanupDirs: string[] = [];

  afterEach(() => {
    if (originalMasterKey === undefined) {
      delete process.env.VALDEVRA_CONFIG_MASTER_KEY;
    } else {
      process.env.VALDEVRA_CONFIG_MASTER_KEY = originalMasterKey;
    }
    while (cleanupDirs.length > 0) {
      const dir = cleanupDirs.pop()!;
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  function createFullStack() {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'valdevra-adv-sec-'));
    cleanupDirs.push(tmpDir);
    process.env.VALDEVRA_CONFIG_MASTER_KEY = 'a'.repeat(64);

    const app = express();
    const studioAuth = createStudioAuthService({
      persistencePath: path.join(tmpDir, 'auth.json'),
      maxFailedAttempts: 5,
      rateLimitWindowMs: 60_000,
    });
    const envConfig = createRuntimeEnvConfigService({
      persistencePath: path.join(tmpDir, 'env.json'),
    });
    studioAuth.mountRoutes(app);
    const studioRoutes = mountStudioProjectRoutes(app, {
      authService: studioAuth,
      envConfigService: envConfig,
      persistencePath: path.join(tmpDir, 'projects.json'),
    });
    envConfig.mountRoutes(app, {
      authService: studioAuth,
      projectExists: (id) => studioRoutes.getProjects().some((p) => p.id === id),
      authorizeProjectPermission: studioRoutes.authorizeProjectPermission,
    });
    mountMultiDatabaseRoutes(app, {
      getProjects: () => studioRoutes.getProjects(),
      authorizeProjectPermission: studioRoutes.authorizeProjectPermission,
      getProjectCmsSnapshot: studioRoutes.getProjectCmsSnapshot,
      persistencePath: false,
    });
    mountAiEngineeringRoutes(app, {
      dataDir: path.join(tmpDir, 'ai-eng'),
      authService: studioAuth,
      projectExists: (id) => studioRoutes.getProjects().some((p) => p.id === id),
      authorizeProjectPermission: studioRoutes.authorizeProjectPermission,
    });
    mountWebAiRoutes(app, {
      dataDir: path.join(tmpDir, 'web-ai'),
      authService: studioAuth,
      projectExists: (id) => studioRoutes.getProjects().some((p) => p.id === id),
      authorizeProjectPermission: studioRoutes.authorizeProjectPermission,
    });
    const secretAiKey = 'sk-adversarial-super-secret-value-9988';
    mountServerAiRoutes(app, {
      release: '1.1.0',
      authService: studioAuth,
      env: { OPENAI_API_KEY: secretAiKey } as unknown as NodeJS.ProcessEnv,
    });

    return { app, secretAiKey };
  }

  it('enforces 401 before 404, blocks spoofed headers, isolates projects, prevents privilege escalation, protects /api/ai/*, and revokes sessions immediately', async () => {
    const { app, secretAiKey } = createFullStack();
    const { server, baseUrl } = await startServer(app);
    try {
      const spoofHeaders = {
        'x-valdevra-actor': 'user-superadmin',
        'x-valdevra-role': 'superadmin',
      };

      // 1. Unauthenticated & spoofed requests fail closed with 401 BEFORE 404 across every subsystem
      const mustReturn401: Array<[string, string]> = [
        ['GET', '/api/studio/projects'],
        ['GET', '/api/studio/projects/does-not-exist'],
        ['GET', '/api/studio/resolve?path=/secret-app'],
        ['GET', '/api/studio/projects/does-not-exist/databases/overview'],
        ['GET', '/api/studio/projects/does-not-exist/web-ai/state'],
        ['GET', '/api/ai-engineering/projects/does-not-exist/workspace'],
        ['GET', '/api/studio/projects/does-not-exist/secrets/production'],
        ['GET', '/api/ai/status'],
        ['POST', '/api/ai/turn'],
        ['POST', '/api/ai/turn/stream'],
        ['POST', '/api/ai/approve'],
        ['POST', '/api/ai/mcp'],
        ['POST', '/api/ai/a2a'],
        ['POST', '/api/ai/providers/test'],
        ['GET', '/api/ai/audit'],
      ];
      for (const [method, url] of mustReturn401) {
        const res = await fetch(`${baseUrl}${url}`, {
          method,
          headers: { ...spoofHeaders, ...(method === 'POST' ? { 'Content-Type': 'application/json' } : {}) },
          body: method === 'POST' ? JSON.stringify({ message: 'hi' }) : undefined,
        });
        expect(res.status, `${method} ${url}`).toBe(401);
      }

      // Public A2A discovery card stays readable without leaking secrets
      const cardRes = await fetch(`${baseUrl}/.well-known/agent.json`);
      expect(cardRes.status).toBe(200);
      expect(await cardRes.text()).not.toContain(secretAiKey);

      // 2. Global Multi-Database route is strictly forbidden (403 STUDIO_SCOPE_FORBIDDEN)
      const globalDbRes = await fetch(`${baseUrl}/api/studio/databases/overview`);
      expect(globalDbRes.status).toBe(403);
      expect((await globalDbRes.json()).code).toBe('STUDIO_SCOPE_FORBIDDEN');

      // 3. Setup superadmin & create two isolated projects (Alpha & Beta)
      const setupRes = await fetch(`${baseUrl}/api/studio/auth/setup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: 'admin-strong-passphrase-123!' }),
      });
      expect(setupRes.status).toBe(201);
      const adminToken = (await setupRes.json()).token as string;
      const adminHeaders = {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      };

      const createAlpha = await fetch(`${baseUrl}/api/studio/projects`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          name: 'Alpha App',
          slug: 'alpha-app',
          blueprintId: 'corporate-website',
          domainStrategy: 'path',
        }),
      });
      expect(createAlpha.status).toBe(201);
      const alphaId = (await createAlpha.json()).project.id as string;

      const createBeta = await fetch(`${baseUrl}/api/studio/projects`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          name: 'Beta Secret App',
          slug: 'beta-secret',
          blueprintId: 'saas-application',
          domainStrategy: 'path',
        }),
      });
      expect(createBeta.status).toBe(201);
      const betaId = (await createBeta.json()).project.id as string;

      // Seed encrypted secret & content inside Beta (must never leak to Alpha viewer)
      const betaSecretVal = 'beta-db-secret-token-7766';
      const putSecretRes = await fetch(`${baseUrl}/api/studio/projects/${betaId}/secrets/production/DB_TOKEN`, {
        method: 'PUT',
        headers: adminHeaders,
        body: JSON.stringify({ value: betaSecretVal }),
      });
      expect(putSecretRes.status).toBe(200);
      expect(await putSecretRes.text()).not.toContain(betaSecretVal);

      const betaContentRes = await fetch(`${baseUrl}/api/studio/projects/${betaId}/content`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ title: 'Beta Confidential Spec', slug: '/confidential' }),
      });
      expect(betaContentRes.status).toBe(201);

      // Verify secret listing never exposes plaintext
      const secretListText = await (
        await fetch(`${baseUrl}/api/studio/projects/${betaId}/secrets/production`, { headers: adminHeaders })
      ).text();
      expect(secretListText).toContain('DB_TOKEN');
      expect(secretListText).not.toContain(betaSecretVal);

      // 4. Create a single-project Viewer member account assigned ONLY to Alpha
      const acctRes = await fetch(`${baseUrl}/api/studio/auth/accounts`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          userId: 'user-alpha-viewer',
          email: 'viewer@alpha.local',
          displayName: 'Alpha Viewer',
          password: 'viewer-strong-password-456!',
        }),
      });
      expect(acctRes.status).toBe(201);

      const addMemberRes = await fetch(`${baseUrl}/api/studio/projects/${alphaId}/members`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          userId: 'user-alpha-viewer',
          roleId: 'viewer',
        }),
      });
      expect(addMemberRes.status).toBe(200);

      const viewerLogin = await fetch(`${baseUrl}/api/studio/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'viewer@alpha.local', password: 'viewer-strong-password-456!' }),
      });
      expect(viewerLogin.status).toBe(200);
      const viewerToken = (await viewerLogin.json()).token as string;
      const viewerHeaders = {
        Authorization: `Bearer ${viewerToken}`,
        'Content-Type': 'application/json',
      };

      // 5. Viewer sees ONLY Alpha in project list (not Beta, not root)
      const listRes = await fetch(`${baseUrl}/api/studio/projects`, { headers: viewerHeaders });
      expect(listRes.status).toBe(200);
      const visibleIds = ((await listRes.json()).projects as Array<{ id: string }>).map((p) => p.id);
      expect(visibleIds).toEqual([alphaId]);
      expect(visibleIds).not.toContain(betaId);
      expect(visibleIds).not.toContain(DEFAULT_ROOT_PROJECT_ID);

      // 6. Cross-project reads & writes to Beta fail with 403 across ALL subsystems
      const crossProjectForbidden: Array<[string, string, unknown?]> = [
        ['GET', `/api/studio/projects/${betaId}`],
        ['GET', `/api/studio/projects/${betaId}/content`],
        ['POST', `/api/studio/projects/${betaId}/content`, { title: 'Injected' }],
        ['GET', `/api/studio/projects/${betaId}/secrets/production`],
        ['PUT', `/api/studio/projects/${betaId}/secrets/production/EVIL`, { value: '123' }],
        ['GET', `/api/studio/projects/${betaId}/backups`],
        ['POST', `/api/studio/projects/${betaId}/backups`, { scope: 'full' }],
        ['GET', `/api/studio/projects/${betaId}/databases/overview`],
        ['GET', `/api/studio/projects/${betaId}/web-ai/state`],
        ['POST', `/api/studio/projects/${betaId}/web-ai/knowledge`, { title: 'Steal', content: 'x' }],
        ['GET', `/api/ai-engineering/projects/${betaId}/workspace`],
        ['PUT', `/api/ai-engineering/projects/${betaId}/workspace`, { workspace: { files: [] } }],
      ];
      for (const [method, url, body] of crossProjectForbidden) {
        const res = await fetch(`${baseUrl}${url}`, {
          method,
          headers: viewerHeaders,
          body: body ? JSON.stringify(body) : undefined,
        });
        expect(res.status, `${method} ${url}`).toBe(403);
      }

      // 7. Privilege escalation blocked: Viewer cannot create global projects, touch root, read Studio env/accounts, or run admin AI ops
      const privEscalation: Array<[string, string, unknown?]> = [
        ['POST', '/api/studio/projects', { name: 'Rogue', slug: 'rogue-app' }],
        ['POST', `/api/studio/projects/${alphaId}/set-root`],
        ['POST', `/api/studio/projects/${alphaId}/backups`, { scope: 'full' }],
        ['POST', `/api/studio/projects/${alphaId}/plugins/valdevra-seo-pro/activate`],
        ['GET', '/api/studio/settings/env'],
        ['GET', '/api/studio/auth/accounts'],
        ['GET', '/api/ai/audit'],
        ['POST', '/api/ai/providers/test', { providerType: 'openai' }],
        ['POST', '/api/ai/approve', { sessionId: 's1', ticketId: 't1', approved: true }],
      ];
      for (const [method, url, body] of privEscalation) {
        const res = await fetch(`${baseUrl}${url}`, {
          method,
          headers: viewerHeaders,
          body: body ? JSON.stringify(body) : undefined,
        });
        expect(res.status, `${method} ${url}`).toBe(403);
      }

      // 8. Route resolver does not leak Beta project ID/slug to Alpha viewer
      const resolveRes = await fetch(`${baseUrl}/api/studio/resolve?path=/beta-secret`, {
        headers: viewerHeaders,
      });
      expect(resolveRes.status).toBe(200);
      const resolveText = await resolveRes.text();
      expect(resolveText).not.toContain(betaId);
      expect(resolveText).not.toContain('beta-secret');

      // 9. AI status & spoofed userId attribution check
      const aiStatusRes = await fetch(`${baseUrl}/api/ai/status`, { headers: adminHeaders });
      expect(aiStatusRes.status).toBe(200);
      expect(await aiStatusRes.text()).not.toContain(secretAiKey);

      const spoofTurnRes = await fetch(`${baseUrl}/api/ai/turn`, {
        method: 'POST',
        headers: viewerHeaders,
        body: JSON.stringify({
          userId: 'user-superadmin',
          sessionId: 'sess-adv-1',
          message: 'hello status check',
        }),
      });
      expect(spoofTurnRes.status).toBe(200);

      const auditCheck = await (
        await fetch(`${baseUrl}/api/ai/audit?limit=20`, { headers: adminHeaders })
      ).json();
      const events = (auditCheck.events ?? []) as Array<{ actorId?: string }>;
      // Viewer's spoofed userId must NOT record an audit entry impersonating user-superadmin
      expect(events.some((e) => e.actorId === 'user-superadmin')).toBe(false);

      // 9b. AI Engineering routes reject prototype-pollution keys and filter unsafe file paths
      const protoBuilderRes = await fetch(`${baseUrl}/api/ai-engineering/builder/state`, {
        method: 'PUT',
        headers: adminHeaders,
        body: '{"state":{"__proto__":{"polluted":true}}}',
      });
      expect(protoBuilderRes.status).toBe(400);
      expect((await protoBuilderRes.json()).code).toBe('UNSAFE_PAYLOAD');

      const protoWsRes = await fetch(`${baseUrl}/api/ai-engineering/projects/${alphaId}/workspace`, {
        method: 'PUT',
        headers: adminHeaders,
        body: '{"workspace":{"files":[],"__proto__":{"polluted":true}}}',
      });
      expect(protoWsRes.status).toBe(400);
      expect((await protoWsRes.json()).code).toBe('UNSAFE_PAYLOAD');

      const unsafePathsRes = await fetch(`${baseUrl}/api/ai-engineering/projects/${alphaId}/workspace`, {
        method: 'PUT',
        headers: adminHeaders,
        body: JSON.stringify({
          workspace: {
            activeBranch: 'main',
            files: [
              { path: 'src/ok.ts', content: 'export const ok = true;' },
              { path: '..\\escape.ts', content: 'bad' },
              { path: '/etc/passwd', content: 'bad' },
              { path: 'C:\\Windows\\win.ini', content: 'bad' },
            ],
            commits: [],
            audits: [],
          },
        }),
      });
      expect(unsafePathsRes.status).toBe(200);
      expect((await unsafePathsRes.json()).fileCount).toBe(1);

      // 10. Disabling the member account immediately revokes active Bearer tokens
      const disableRes = await fetch(`${baseUrl}/api/studio/auth/accounts/user-alpha-viewer`, {
        method: 'PATCH',
        headers: adminHeaders,
        body: JSON.stringify({ disabled: true }),
      });
      expect(disableRes.status).toBe(200);

      const revokedRes = await fetch(`${baseUrl}/api/studio/projects/${alphaId}`, {
        headers: viewerHeaders,
      });
      expect(revokedRes.status).toBe(401);
    } finally {
      await stopServer(server);
    }
  });
});
