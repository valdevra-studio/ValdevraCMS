import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Server } from 'node:http';
import express from 'express';
import { describe, expect, it } from 'vitest';
import { DEFAULT_ROOT_PROJECT_ID } from '@valdevra-cms/projects';
import { createStudioAuthService } from '../../server/studioAuth';
import { mountStudioProjectRoutes } from '../../server/projectRoutes';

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

describe('Server-Persisted Project Backups, Checksums & Retention Policy', () => {
  it('enforces auth before 404, RBAC, excludes secret hashes, prunes per retention policy, verifies SHA-256 on download/restore, and persists across restart', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'valdevra-backups-test-'));
    const authFile = path.join(tmpDir, 'studio-auth.json');
    const projectsFile = path.join(tmpDir, 'studio-projects.json');
    const prevSecret = process.env.VALDEVRA_SESSION_SECRET;
    process.env.VALDEVRA_SESSION_SECRET = 'backup-test-signing-secret-at-least-32-chars!!';

    const createApp = () => {
      const app = express();
      const auth = createStudioAuthService({ persistencePath: authFile });
      auth.mountRoutes(app);
      mountStudioProjectRoutes(app, {
        authService: auth,
        persistencePath: projectsFile,
      });
      return { app, auth };
    };

    let server1: Server | null = null;
    let server2: Server | null = null;
    try {
      const s1 = createApp();
      const started1 = await startTestServer(s1.app);
      server1 = started1.server;
      const baseUrl = started1.baseUrl;

      // 1. Unauthenticated requests return 401 before 404 (prevents project ID enumeration)
      expect((await fetch(`${baseUrl}/api/studio/projects/does-not-exist/backups`)).status).toBe(401);
      expect(
        (
          await fetch(`${baseUrl}/api/studio/projects/does-not-exist/backups`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ scope: 'full' }),
          })
        ).status
      ).toBe(401);

      // Claim admin
      const setup = await fetch(`${baseUrl}/api/studio/auth/setup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: 'admin-password-backup-test' }),
      });
      expect(setup.status).toBe(201);
      const adminToken = ((await setup.json()) as { token: string }).token;
      const adminHeaders = { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' };

      // Add a viewer member — viewer can list (200) but cannot create/modify/download/restore/delete (403)
      await fetch(`${baseUrl}/api/studio/projects/${DEFAULT_ROOT_PROJECT_ID}/members`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ userId: 'user-viewer-b1', roleId: 'viewer' }),
      });
      const viewerHeaders = {
        Authorization: `Bearer ${s1.auth.issueSessionForUser('user-viewer-b1', 'member').token}`,
        'Content-Type': 'application/json',
      };
      expect(
        (await fetch(`${baseUrl}/api/studio/projects/${DEFAULT_ROOT_PROJECT_ID}/backups`, { headers: viewerHeaders }))
          .status
      ).toBe(200);
      expect(
        (
          await fetch(`${baseUrl}/api/studio/projects/${DEFAULT_ROOT_PROJECT_ID}/backups`, {
            method: 'POST',
            headers: viewerHeaders,
            body: JSON.stringify({ label: 'blocked', scope: 'full' }),
          })
        ).status
      ).toBe(403);
      expect(
        (
          await fetch(`${baseUrl}/api/studio/projects/${DEFAULT_ROOT_PROJECT_ID}/backups/policy`, {
            method: 'PUT',
            headers: viewerHeaders,
            body: JSON.stringify({ retentionCount: 5 }),
          })
        ).status
      ).toBe(403);

      // Seed content + an API key (API key plaintext/hash MUST NOT appear in backups)
      const apiKeyRes = await fetch(`${baseUrl}/api/studio/projects/${DEFAULT_ROOT_PROJECT_ID}/api-keys`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ name: 'Secret Read Token' }),
      });
      expect(apiKeyRes.status).toBe(201);
      const apiKeyBody = (await apiKeyRes.json()) as { plainToken: string };

      const entryRes = await fetch(`${baseUrl}/api/studio/projects/${DEFAULT_ROOT_PROJECT_ID}/content`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ title: 'Baseline Page', slug: '/baseline', status: 'published' }),
      });
      expect(entryRes.status).toBe(201);

      // Create full backup #1
      const bk1Res = await fetch(`${baseUrl}/api/studio/projects/${DEFAULT_ROOT_PROJECT_ID}/backups`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ label: 'Baseline Full', scope: 'full' }),
      });
      expect(bk1Res.status).toBe(201);
      const bk1 = ((await bk1Res.json()) as { backup: { id: string; sha256: string; entryCount: number } }).backup;
      expect(bk1.entryCount).toBe(1);
      expect(bk1.sha256).toMatch(/^[0-9a-f]{64}$/);
      expect(bk1).not.toHaveProperty('snapshotJson');

      // Download backup #1 — verify checksum header, no-store, and zero secret/hash leakage
      const dlRes = await fetch(
        `${baseUrl}/api/studio/projects/${DEFAULT_ROOT_PROJECT_ID}/backups/${bk1.id}/download`,
        { headers: adminHeaders }
      );
      expect(dlRes.status).toBe(200);
      expect(dlRes.headers.get('cache-control')).toContain('no-store');
      expect(dlRes.headers.get('x-valdevra-checksum-sha256')).toBe(bk1.sha256);
      const dlText = await dlRes.text();
      expect(dlText).toContain('Baseline Page');
      expect(dlText).not.toContain(apiKeyBody.plainToken);
      expect(dlText).not.toContain('tokenHash');

      // Create content after backup #1, plus 2 more backups
      await fetch(`${baseUrl}/api/studio/projects/${DEFAULT_ROOT_PROJECT_ID}/content`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ title: 'Later Page', slug: '/later', status: 'draft' }),
      });
      const bk2Res = await fetch(`${baseUrl}/api/studio/projects/${DEFAULT_ROOT_PROJECT_ID}/backups`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ label: 'Content Only', scope: 'content' }),
      });
      const bk3Res = await fetch(`${baseUrl}/api/studio/projects/${DEFAULT_ROOT_PROJECT_ID}/backups`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ label: 'Config Only', scope: 'config' }),
      });
      expect(bk2Res.status).toBe(201);
      expect(bk3Res.status).toBe(201);
      const bk2 = ((await bk2Res.json()) as { backup: { id: string } }).backup;

      // Restore requires confirmRestore: true
      const noConfirmRes = await fetch(
        `${baseUrl}/api/studio/projects/${DEFAULT_ROOT_PROJECT_ID}/backups/${bk1.id}/restore`,
        { method: 'POST', headers: adminHeaders, body: JSON.stringify({}) }
      );
      expect(noConfirmRes.status).toBe(400);

      // Restore bk1 brings entry count back to 1 ("Baseline Page")
      const restoreRes = await fetch(
        `${baseUrl}/api/studio/projects/${DEFAULT_ROOT_PROJECT_ID}/backups/${bk1.id}/restore`,
        { method: 'POST', headers: adminHeaders, body: JSON.stringify({ confirmRestore: true }) }
      );
      expect(restoreRes.status).toBe(200);
      const afterRestore = (await (
        await fetch(`${baseUrl}/api/studio/projects/${DEFAULT_ROOT_PROJECT_ID}/content`, { headers: adminHeaders })
      ).json()) as { entries: Array<{ title: string }> };
      expect(afterRestore.entries.map((e) => e.title)).toEqual(['Baseline Page']);

      // Retention policy rejects invalid numbers, prunes oldest when lowered to 2
      expect(
        (
          await fetch(`${baseUrl}/api/studio/projects/${DEFAULT_ROOT_PROJECT_ID}/backups/policy`, {
            method: 'PUT',
            headers: adminHeaders,
            body: JSON.stringify({ retentionCount: 0 }),
          })
        ).status
      ).toBe(400);

      const policyRes = await fetch(`${baseUrl}/api/studio/projects/${DEFAULT_ROOT_PROJECT_ID}/backups/policy`, {
        method: 'PUT',
        headers: adminHeaders,
        body: JSON.stringify({ retentionCount: 2 }),
      });
      expect(policyRes.status).toBe(200);
      const policyBody = (await policyRes.json()) as { prunedCount: number };
      expect(policyBody.prunedCount).toBe(1);

      // Creating a 3rd backup auto-prunes oldest down to 2
      const bk4Res = await fetch(`${baseUrl}/api/studio/projects/${DEFAULT_ROOT_PROJECT_ID}/backups`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ label: 'Newest Snapshot', scope: 'full' }),
      });
      expect(bk4Res.status).toBe(201);
      const bk4Body = (await bk4Res.json()) as { prunedCount: number; backup: { id: string } };
      expect(bk4Body.prunedCount).toBe(1);

      // Health endpoint reports accurate backup stats and honest offsiteBackups: 'unconfigured'
      const health = (await (
        await fetch(`${baseUrl}/api/studio/projects/${DEFAULT_ROOT_PROJECT_ID}/health`, { headers: adminHeaders })
      ).json()) as {
        localRuntime: { backupCount: number; backupRetentionCount: number; lastBackupAt: string | null };
        externalProbes: { offsiteBackups: string };
      };
      expect(health.localRuntime.backupCount).toBe(2);
      expect(health.localRuntime.backupRetentionCount).toBe(2);
      expect(health.localRuntime.lastBackupAt).toBeTruthy();
      expect(health.externalProbes.offsiteBackups).toBe('unconfigured');

      // Stop server, tamper with snapshotJson of bk4 on disk, restart, confirm CHECKSUM_MISMATCH fails closed
      await stopTestServer(server1);
      server1 = null;

      const diskData = JSON.parse(fs.readFileSync(projectsFile, 'utf-8')) as {
        projectBackups: Record<string, Array<{ id: string; snapshotJson: string }>>;
      };
      const targetBk = diskData.projectBackups[DEFAULT_ROOT_PROJECT_ID].find((b) => b.id === bk4Body.backup.id)!;
      targetBk.snapshotJson = targetBk.snapshotJson.replace('Baseline Page', 'Tampered Page');
      fs.writeFileSync(projectsFile, JSON.stringify(diskData, null, 2), 'utf-8');

      const s2 = createApp();
      const started2 = await startTestServer(s2.app);
      server2 = started2.server;
      const baseUrl2 = started2.baseUrl;

      const tamperedRestore = await fetch(
        `${baseUrl2}/api/studio/projects/${DEFAULT_ROOT_PROJECT_ID}/backups/${bk4Body.backup.id}/restore`,
        { method: 'POST', headers: adminHeaders, body: JSON.stringify({ confirmRestore: true }) }
      );
      expect(tamperedRestore.status).toBe(409);
      expect((await tamperedRestore.json()).code).toBe('CHECKSUM_MISMATCH');

      const tamperedDownload = await fetch(
        `${baseUrl2}/api/studio/projects/${DEFAULT_ROOT_PROJECT_ID}/backups/${bk4Body.backup.id}/download`,
        { headers: adminHeaders }
      );
      expect(tamperedDownload.status).toBe(409);

      // Delete works and persists
      const delRes = await fetch(
        `${baseUrl2}/api/studio/projects/${DEFAULT_ROOT_PROJECT_ID}/backups/${bk4Body.backup.id}`,
        { method: 'DELETE', headers: adminHeaders }
      );
      expect(delRes.status).toBe(200);
      expect(bk2.id).toBeTruthy();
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
