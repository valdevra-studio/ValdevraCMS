import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Server } from 'node:http';
import express from 'express';
import { afterEach, describe, expect, it } from 'vitest';
import { createStudioAuthService } from '../../server/studioAuth';
import { mountStudioProjectRoutes } from '../../server/projectRoutes';
import {
  createRuntimeEnvConfigService,
  setActiveRuntimeEnvService,
} from '../../server/runtimeEnvConfig';
import { getDnsAdapterStatuses } from '../../server/dnsAdapters';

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

describe('Runtime Environment Config Store & Studio/Project Scoping', () => {
  const savedKeys = [
    'VALDEVRA_ROOT_DOMAIN',
    'VALDEVRA_CLOUDFLARE_API_TOKEN',
    'VALDEVRA_CLOUDFLARE_ZONE_ID',
    'OPENAI_API_KEY',
    'OLLAMA_BASE_URL',
  ] as const;

  afterEach(() => {
    setActiveRuntimeEnvService(null);
    for (const k of savedKeys) {
      delete process.env[k];
    }
  });

  it('enforces auth, RBAC, scope isolation, secret write rejection, and zero secret leakage', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'valdevra-env-cfg-'));
    const envPath = path.join(tmpDir, 'studio-env-config.json');
    const authPath = path.join(tmpDir, 'studio-auth.json');
    const projPath = path.join(tmpDir, 'studio-projects.json');

    process.env.OPENAI_API_KEY = 'sk-test-never-echo-openai-secret';
    process.env.VALDEVRA_CLOUDFLARE_API_TOKEN = 'cf-test-never-echo-token';

    const buildApp = () => {
      const app = express();
      const auth = createStudioAuthService({ persistencePath: authPath });
      const envSvc = createRuntimeEnvConfigService({ persistencePath: envPath });
      setActiveRuntimeEnvService(envSvc);
      auth.mountRoutes(app);
      const studio = mountStudioProjectRoutes(app, {
        authService: auth,
        envConfigService: envSvc,
        persistencePath: projPath,
      });
      envSvc.mountRoutes(app, {
        authService: auth,
        projectExists: (projectId) => studio.getProjects().some((p) => p.id === projectId),
        authorizeProjectPermission: studio.authorizeProjectPermission,
      });
      return { app, envSvc };
    };

    let running = await startTestServer(buildApp().app);
    try {
      // Unauthenticated -> 401 before 404
      expect((await fetch(`${running.baseUrl}/api/studio/settings/env`)).status).toBe(401);
      expect(
        (await fetch(`${running.baseUrl}/api/studio/projects/does-not-exist/settings/env`)).status
      ).toBe(401);

      // Claim superadmin
      const setupRes = await fetch(`${running.baseUrl}/api/studio/auth/setup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: 'superadmin-env-password' }),
      });
      const adminToken = ((await setupRes.json()) as { token: string }).token;
      const adminHeaders = {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      };

      // Create member account and assign viewer role on project-default
      const memberCreate = await fetch(`${running.baseUrl}/api/studio/auth/accounts`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          userId: 'user-viewer-1',
          email: 'viewer@example.com',
          displayName: 'Viewer Member',
          password: 'viewer-env-password',
        }),
      });
      expect(memberCreate.status).toBe(201);
      const memberUserId = ((await memberCreate.json()) as { account: { userId: string } }).account
        .userId;

      await fetch(`${running.baseUrl}/api/studio/projects/project-default/members`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ userId: memberUserId, roleId: 'viewer' }),
      });

      const memberLogin = await fetch(`${running.baseUrl}/api/studio/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'viewer@example.com',
          password: 'viewer-env-password',
        }),
      });
      const viewerToken = ((await memberLogin.json()) as { token: string }).token;
      const viewerHeaders = {
        Authorization: `Bearer ${viewerToken}`,
        'Content-Type': 'application/json',
      };

      // Viewer blocked on Studio global env and project env
      expect((await fetch(`${running.baseUrl}/api/studio/settings/env`, { headers: viewerHeaders })).status).toBe(403);
      expect(
        (
          await fetch(`${running.baseUrl}/api/studio/projects/project-default/settings/env`, {
            headers: viewerHeaders,
          })
        ).status
      ).toBe(403);

      // GET Studio env never echoes secret values
      const studioGetRes = await fetch(`${running.baseUrl}/api/studio/settings/env`, {
        headers: adminHeaders,
      });
      expect(studioGetRes.status).toBe(200);
      expect(studioGetRes.headers.get('cache-control')).toBe('no-store');
      const studioGetText = await studioGetRes.text();
      expect(studioGetText).not.toContain('sk-test-never-echo-openai-secret');
      expect(studioGetText).not.toContain('cf-test-never-echo-token');
      const studioGetBody = JSON.parse(studioGetText) as {
        variables: Array<{ name: string; configured: boolean; value: string | null }>;
      };
      const openAiVar = studioGetBody.variables.find((v) => v.name === 'OPENAI_API_KEY');
      expect(openAiVar?.configured).toBe(true);
      expect(openAiVar?.value).toBeNull();

      // Reject writing sensitive keys, boot vars, wrong scope, and invalid formats
      const secretWrite = await fetch(`${running.baseUrl}/api/studio/settings/env`, {
        method: 'PUT',
        headers: adminHeaders,
        body: JSON.stringify({ values: { OPENAI_API_KEY: 'sk-injected' } }),
      });
      expect(secretWrite.status).toBe(400);
      expect((await secretWrite.json()).code).toBe('SECRET_KEY_FORBIDDEN');

      const bootWrite = await fetch(`${running.baseUrl}/api/studio/settings/env`, {
        method: 'PUT',
        headers: adminHeaders,
        body: JSON.stringify({ values: { PORT: '4000' } }),
      });
      expect(bootWrite.status).toBe(400);
      expect((await bootWrite.json()).code).toBe('BOOT_VAR_READ_ONLY');

      const wrongScope = await fetch(`${running.baseUrl}/api/studio/settings/env`, {
        method: 'PUT',
        headers: adminHeaders,
        body: JSON.stringify({ values: { VALDEVRA_CLOUDFLARE_ZONE_ID: '0123456789abcdef0123456789abcdef' } }),
      });
      expect(wrongScope.status).toBe(400);
      expect((await wrongScope.json()).code).toBe('WRONG_SCOPE');

      const projectSecretWrite = await fetch(
        `${running.baseUrl}/api/studio/projects/project-default/settings/env`,
        {
          method: 'PUT',
          headers: adminHeaders,
          body: JSON.stringify({ values: { VALDEVRA_CLOUDFLARE_API_TOKEN: 'cf-injected' } }),
        }
      );
      expect(projectSecretWrite.status).toBe(400);
      expect((await projectSecretWrite.json()).code).toBe('SECRET_KEY_FORBIDDEN');

      const invalidUrl = await fetch(`${running.baseUrl}/api/studio/settings/env`, {
        method: 'PUT',
        headers: adminHeaders,
        body: JSON.stringify({ values: { OLLAMA_BASE_URL: 'javascript:alert(1)' } }),
      });
      expect(invalidUrl.status).toBe(400);

      // Save valid Studio & Project non-secret vars
      const saveStudio = await fetch(`${running.baseUrl}/api/studio/settings/env`, {
        method: 'PUT',
        headers: adminHeaders,
        body: JSON.stringify({
          values: {
            VALDEVRA_ROOT_DOMAIN: 'studio.acme.example',
            OLLAMA_BASE_URL: 'http://127.0.0.1:11434/',
            FIRESTORE_EMULATOR_HOST: '127.0.0.1:8080',
          },
        }),
      });
      expect(saveStudio.status).toBe(200);

      const saveProj = await fetch(
        `${running.baseUrl}/api/studio/projects/project-default/settings/env`,
        {
          method: 'PUT',
          headers: adminHeaders,
          body: JSON.stringify({
            values: {
              VALDEVRA_CLOUDFLARE_ZONE_ID: '0123456789ABCDEF0123456789ABCDEF',
              VALDEVRA_ROUTE53_ZONE_ID: 'z0123456789abcdef',
            },
          }),
        }
      );
      expect(saveProj.status).toBe(200);

      // Per-project DNS adapter status honors dashboard-saved zone ID + server secret token
      expect(getDnsAdapterStatuses('project-default').find((d) => d.id === 'cloudflare')?.configured).toBe(true);
      expect(getDnsAdapterStatuses('other-project').find((d) => d.id === 'cloudflare')?.configured).toBe(false);

      // Verify dynamic root domain reflected by /api/studio/resolve (authenticated)
      const resolved = (
        await (await fetch(`${running.baseUrl}/api/studio/resolve`, { headers: adminHeaders })).json()
      ) as {
        primaryRootDomain: string;
      };
      expect(resolved.primaryRootDomain).toBe('studio.acme.example');

      // Disk file contains zero secrets
      const diskText = fs.readFileSync(envPath, 'utf-8');
      expect(diskText).not.toContain('sk-test-never-echo-openai-secret');
      expect(diskText).not.toContain('cf-test-never-echo-token');
      expect(diskText).toContain('studio.acme.example');

      // Restart server and verify persistence + process.env precedence
      await stopTestServer(running.server);
      const restarted = buildApp();
      running = await startTestServer(restarted.app);

      expect(restarted.envSvc.getEffectiveStudioVar('VALDEVRA_ROOT_DOMAIN')).toBe('studio.acme.example');
      expect(restarted.envSvc.getEffectiveStudioVar('OLLAMA_BASE_URL')).toBe('http://127.0.0.1:11434');
      expect(
        restarted.envSvc.getEffectiveProjectVar('project-default', 'VALDEVRA_CLOUDFLARE_ZONE_ID')
      ).toBe('0123456789abcdef0123456789abcdef');

      // process.env overrides dashboard value
      process.env.VALDEVRA_ROOT_DOMAIN = 'override.example.org';
      expect(restarted.envSvc.getEffectiveStudioVar('VALDEVRA_ROOT_DOMAIN')).toBe('override.example.org');
      const inv = restarted.envSvc.getStudioInventory();
      const rootItem = inv.find((i) => i.name === 'VALDEVRA_ROOT_DOMAIN');
      expect(rootItem?.hasEnvOverride).toBe(true);
      expect(rootItem?.source).toBe('env');
      expect(rootItem?.dashboardValue).toBe('studio.acme.example');
    } finally {
      await stopTestServer(running.server);
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
