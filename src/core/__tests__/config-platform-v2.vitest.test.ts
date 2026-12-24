import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Server } from 'node:http';
import express from 'express';
import { afterEach, describe, expect, it } from 'vitest';
import {
  decryptVaultSecret,
  encryptVaultSecret,
  isConfigVaultMasterKeyConfigured,
} from '../../server/configVaultCrypto';
import { createStudioAuthService } from '../../server/studioAuth';
import { mountStudioProjectRoutes } from '../../server/projectRoutes';
import {
  createRuntimeEnvConfigService,
  setActiveRuntimeEnvService,
} from '../../server/runtimeEnvConfig';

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

describe('Config Vault Crypto (AES-256-GCM)', () => {
  it('encrypts/decrypts round-trip with random IVs, rejects tampering and AAD mismatch', () => {
    const masterKey = 'valdevra-test-master-key-32-bytes!';
    expect(isConfigVaultMasterKeyConfigured(masterKey)).toBe(true);
    expect(isConfigVaultMasterKeyConfigured('short')).toBe(false);
    expect(isConfigVaultMasterKeyConfigured('')).toBe(false);

    const hexKey = '0123456789abcdef'.repeat(4);
    expect(isConfigVaultMasterKeyConfigured(hexKey)).toBe(true);

    const aad = 'project:p1:production:MY_SECRET';
    const env1 = encryptVaultSecret('super-secret-value', aad, { masterKey });
    const env2 = encryptVaultSecret('super-secret-value', aad, { masterKey });

    expect(env1.alg).toBe('aes-256-gcm');
    expect(env1.ivB64).not.toBe(env2.ivB64);
    expect(env1.ciphertextB64).not.toBe('super-secret-value');
    expect(decryptVaultSecret(env1, aad, { masterKey })).toBe('super-secret-value');

    // Scope transplant blocked
    expect(() => decryptVaultSecret(env1, 'project:p2:production:MY_SECRET', { masterKey })).toThrow(
      /mismatch/i
    );

    // Tampered auth tag rejected
    const tampered = { ...env1, ciphertextB64: Buffer.from('tampered').toString('base64') };
    expect(() => decryptVaultSecret(tampered, aad, { masterKey })).toThrow();

    // Missing/short master key rejected
    expect(() => encryptVaultSecret('value', aad, { masterKey: 'too-short' })).toThrow();
    expect(() => encryptVaultSecret('', aad, { masterKey })).toThrow();
  });
});

describe('Configuration Platform v2 API', () => {
  const savedKeys = ['OPENAI_API_KEY', 'VALDEVRA_CONFIG_MASTER_KEY', 'VALDEVRA_CLOUDFLARE_API_TOKEN'] as const;

  afterEach(() => {
    setActiveRuntimeEnvService(null);
    for (const k of savedKeys) delete process.env[k];
  });

  it('supports variable CRUD, profiles, compare/copy, production guard, rollback, safe export/import, and extensions', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'valdevra-cfg-v2-'));
    const envPath = path.join(tmpDir, 'studio-env-config.json');
    const authPath = path.join(tmpDir, 'studio-auth.json');
    const projPath = path.join(tmpDir, 'studio-projects.json');

    process.env.OPENAI_API_KEY = 'sk-openai-never-leak-v2';
    process.env.VALDEVRA_CONFIG_MASTER_KEY = 'a'.repeat(64);
    process.env.VALDEVRA_CLOUDFLARE_API_TOKEN = 'cf-never-leak-v2';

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
      // Unauthenticated 401 before 404
      expect((await fetch(`${running.baseUrl}/api/studio/settings/config`)).status).toBe(401);
      expect(
        (await fetch(`${running.baseUrl}/api/studio/projects/missing-proj/settings/config`)).status
      ).toBe(401);

      // Setup superadmin
      const setupRes = await fetch(`${running.baseUrl}/api/studio/auth/setup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: 'superadmin-v2-password' }),
      });
      const adminToken = ((await setupRes.json()) as { token: string }).token;
      const adminHeaders = {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      };

      // Create viewer and verify 403
      await fetch(`${running.baseUrl}/api/studio/auth/accounts`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          userId: 'user-v2-viewer',
          email: 'v2viewer@example.com',
          displayName: 'V2 Viewer',
          password: 'viewer-v2-password',
        }),
      });
      await fetch(`${running.baseUrl}/api/studio/projects/project-default/members`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ userId: 'user-v2-viewer', roleId: 'viewer' }),
      });
      const viewerLogin = await fetch(`${running.baseUrl}/api/studio/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'v2viewer@example.com', password: 'viewer-v2-password' }),
      });
      const viewerHeaders = {
        Authorization: `Bearer ${((await viewerLogin.json()) as { token: string }).token}`,
        'Content-Type': 'application/json',
      };
      expect((await fetch(`${running.baseUrl}/api/studio/settings/config`, { headers: viewerHeaders })).status).toBe(403);
      expect(
        (await fetch(`${running.baseUrl}/api/studio/projects/project-default/settings/config`, { headers: viewerHeaders })).status
      ).toBe(403);

      // Snapshot contains vault readiness, zero secrets leaked
      const snapRes = await fetch(`${running.baseUrl}/api/studio/settings/config`, { headers: adminHeaders });
      expect(snapRes.status).toBe(200);
      const snapText = await snapRes.text();
      expect(snapText).not.toContain('sk-openai-never-leak-v2');
      expect(snapText).not.toContain('cf-never-leak-v2');
      expect(snapText).not.toContain('a'.repeat(64));
      const snap = JSON.parse(snapText) as {
        vaultMasterKeyConfigured: boolean;
        activeProfileId: string;
        integrations: Array<{ id: string; configured: boolean }>;
      };
      expect(snap.vaultMasterKeyConfigured).toBe(true);
      expect(snap.activeProfileId).toBe('development');
      expect(snap.integrations.find((i) => i.id === 'openai')?.configured).toBe(true);

      // Reject secret plaintext value on custom variable (both sensitive type and key name heuristic)
      const secretTypeRes = await fetch(`${running.baseUrl}/api/studio/settings/config/variables`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ key: 'CUSTOM_KEY', type: 'api-key', value: 'sk-injected' }),
      });
      expect(secretTypeRes.status).toBe(400);
      expect((await secretTypeRes.json()).code).toBe('SECRET_KEY_FORBIDDEN');

      const secretNameRes = await fetch(`${running.baseUrl}/api/studio/settings/config/variables`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ key: 'STRIPE_SECRET_TOKEN', type: 'string', value: 'whsec_test' }),
      });
      expect(secretNameRes.status).toBe(400);
      expect((await secretNameRes.json()).code).toBe('SECRET_KEY_FORBIDDEN');

      // Create valid non-secret variable in development
      const createRes = await fetch(`${running.baseUrl}/api/studio/settings/config/variables`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          key: 'PUBLIC_APP_LABEL',
          type: 'string',
          category: 'Application',
          description: 'Display label',
          value: 'Valdevra Dev',
          required: true,
        }),
      });
      expect(createRes.status).toBe(201);
      const createdId = ((await createRes.json()) as { data: { id: string } }).data.id;

      // Update variable (creates rollback snapshot)
      const updateRes = await fetch(`${running.baseUrl}/api/studio/settings/config/variables/${createdId}`, {
        method: 'PATCH',
        headers: adminHeaders,
        body: JSON.stringify({ value: 'Valdevra Dev v2' }),
      });
      expect(updateRes.status).toBe(200);

      // Duplicate variable
      const dupRes = await fetch(
        `${running.baseUrl}/api/studio/settings/config/variables/${createdId}/duplicate`,
        {
          method: 'POST',
          headers: adminHeaders,
          body: JSON.stringify({ newKey: 'PUBLIC_APP_LABEL_ALT' }),
        }
      );
      expect(dupRes.status).toBe(201);

      // Rollback update entry
      const afterUpdateSnap = (await (
        await fetch(`${running.baseUrl}/api/studio/settings/config`, { headers: adminHeaders })
      ).json()) as { history: Array<{ id: string; action: string; variableKey?: string }> };
      const updateHist = afterUpdateSnap.history.find(
        (h) => h.action === 'variable:updated' && h.variableKey === 'PUBLIC_APP_LABEL'
      );
      expect(updateHist).toBeDefined();
      const rollbackRes = await fetch(
        `${running.baseUrl}/api/studio/settings/config/history/${updateHist!.id}/rollback`,
        { method: 'POST', headers: adminHeaders, body: JSON.stringify({}) }
      );
      expect(rollbackRes.status).toBe(200);

      const postRollback = (await (
        await fetch(`${running.baseUrl}/api/studio/settings/config`, { headers: adminHeaders })
      ).json()) as { variables: Array<{ key: string; value: string | null }> };
      expect(postRollback.variables.find((v) => v.key === 'PUBLIC_APP_LABEL')?.value).toBe('Valdevra Dev');

      // Production confirmation guard
      const prodBlocked = await fetch(`${running.baseUrl}/api/studio/settings/config/variables`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          key: 'PUBLIC_APP_LABEL',
          type: 'string',
          value: 'Valdevra Prod',
          profileId: 'production',
        }),
      });
      expect(prodBlocked.status).toBe(409);
      expect((await prodBlocked.json()).code).toBe('PRODUCTION_CONFIRM_REQUIRED');

      const prodAllowed = await fetch(`${running.baseUrl}/api/studio/settings/config/variables`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          key: 'PUBLIC_APP_LABEL',
          type: 'string',
          value: 'Valdevra Prod',
          profileId: 'production',
          confirmProduction: true,
        }),
      });
      expect(prodAllowed.status).toBe(201);

      // Compare development vs production
      const cmp = (await (
        await fetch(
          `${running.baseUrl}/api/studio/settings/config/profiles/compare?left=development&right=production`,
          { headers: adminHeaders }
        )
      ).json()) as { entries: Array<{ key: string; status: string; leftValue: string; rightValue: string }> };
      const labelDiff = cmp.entries.find((e) => e.key === 'PUBLIC_APP_LABEL');
      expect(labelDiff?.status).toBe('changed');
      expect(labelDiff?.leftValue).toBe('Valdevra Dev');
      expect(labelDiff?.rightValue).toBe('Valdevra Prod');

      // Create custom profile duplicating non-secrets, rename, then delete
      const profCreate = await fetch(`${running.baseUrl}/api/studio/settings/config/profiles`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ name: 'QA Preview', duplicateFromId: 'development' }),
      });
      expect(profCreate.status).toBe(201);
      const profId = ((await profCreate.json()) as { data: { id: string } }).data.id;
      expect(
        (
          await fetch(`${running.baseUrl}/api/studio/settings/config/profiles/${profId}`, {
            method: 'PATCH',
            headers: adminHeaders,
            body: JSON.stringify({ name: 'QA Renamed' }),
          })
        ).status
      ).toBe(200);
      expect(
        (
          await fetch(`${running.baseUrl}/api/studio/settings/config/profiles/${profId}`, {
            method: 'DELETE',
            headers: adminHeaders,
          })
        ).status
      ).toBe(200);

      // Copy non-secret vars dev -> staging
      const copyRes = await fetch(`${running.baseUrl}/api/studio/settings/config/profiles/copy`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ sourceProfileId: 'development', targetProfileId: 'staging' }),
      });
      expect(copyRes.status).toBe(200);
      expect(((await copyRes.json()) as { data: { copiedCount: number } }).data.copiedCount).toBe(2);

      // Safe export strips secrets
      const exportPayload = (await (
        await fetch(`${running.baseUrl}/api/studio/settings/config/export?profileId=development`, {
          headers: adminHeaders,
        })
      ).json()) as {
        schemaVersion: number;
        scope: string;
        variables: Array<{ key: string; sensitive: boolean }>;
        secretReferences: Array<{ key: string }>;
      };
      expect(exportPayload.schemaVersion).toBe(1);
      expect(exportPayload.variables.every((v) => !v.sensitive)).toBe(true);
      expect(exportPayload.secretReferences.some((s) => s.key === 'OPENAI_API_KEY')).toBe(true);
      expect(JSON.stringify(exportPayload)).not.toContain('sk-openai-never-leak-v2');

      // Import preview rejects wrong scope
      const wrongScopePreview = (await (
        await fetch(`${running.baseUrl}/api/studio/projects/project-default/settings/config/import/preview`, {
          method: 'POST',
          headers: adminHeaders,
          body: JSON.stringify({ payload: exportPayload }),
        })
      ).json()) as { valid: boolean };
      expect(wrongScopePreview.valid).toBe(false);

      // Import commit into testing profile
      const importRes = await fetch(`${running.baseUrl}/api/studio/settings/config/import`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ payload: exportPayload, profileId: 'testing' }),
      });
      expect(importRes.status).toBe(200);

      // Extension declarations: theme secrets rejected, plugin accepted
      const badThemeExt = await fetch(`${running.baseUrl}/api/studio/settings/config/extensions`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          id: 'bad-theme',
          name: 'Bad Theme',
          scope: 'theme',
          variables: [{ key: 'THEME_SECRET', type: 'secret' }],
        }),
      });
      expect(badThemeExt.status).toBe(400);

      const goodPluginExt = await fetch(`${running.baseUrl}/api/studio/settings/config/extensions`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          id: 'analytics-plugin',
          name: 'Analytics Plugin',
          scope: 'plugin',
          variables: [{ key: 'ANALYTICS_ENDPOINT', type: 'url', required: false }],
        }),
      });
      expect(goodPluginExt.status).toBe(201);

      // Persistence across restart
      await stopTestServer(running.server);
      const restarted = buildApp();
      running = await startTestServer(restarted.app);
      const persistedSnap = restarted.envSvc.getConfigSnapshot('studio', undefined, 'testing');
      expect(persistedSnap.variables.some((v) => v.key === 'PUBLIC_APP_LABEL')).toBe(true);
      expect(persistedSnap.extensions.some((e) => e.id === 'analytics-plugin')).toBe(true);

      // Disk file contains zero secrets
      const diskText = fs.readFileSync(envPath, 'utf-8');
      expect(diskText).not.toContain('sk-openai-never-leak-v2');
      expect(diskText).not.toContain('cf-never-leak-v2');
      expect(diskText).not.toContain('a'.repeat(64));
    } finally {
      await stopTestServer(running.server);
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
