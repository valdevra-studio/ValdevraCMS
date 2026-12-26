import crypto from 'node:crypto';
import fs from 'node:fs';
import type { Server } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_ROOT_PROJECT_ID,
  createProjectRecord,
  defaultBlueprintRegistry,
} from '@/packages/cms/projects/src';
import { createStudioAuthService } from '@/src/server/studioAuth';
import { mountStudioProjectRoutes } from '@/src/server/projectRoutes';
import { createRuntimeEnvConfigService } from '@/src/server/runtimeEnvConfig';
import { mountMultiDatabaseRoutes } from '@/src/server/multiDatabaseRoutes';
import { mountAiEngineeringRoutes } from '@/src/server/aiEngineeringRoutes';
import { mountWebAiRoutes } from '@/src/server/webAiRoutes';
import { mountPackageRegistryRoutes } from '@/src/server/packageRegistryRoutes';
import {
  getSocialPresetStorageKey,
  readStoredSocialAppearance,
  writeStoredSocialAppearance,
} from '@/src/themes/valdevra-social-network/presets';
import {
  getLoadingPageStorageKey,
  resolveLoadingPageState,
  syncLoadingPageRuntime,
} from '@/src/plugins/valdevra-loading-page/runtime';
import {
  getPrefsStorageKey,
  loadAiBuilderProPrefs,
  resetAiBuilderProPrefs,
  saveAiBuilderProPrefs,
} from '@/src/catalog/dashboard-themes/ai-web-builder-pro/preferences';
import {
  getDashboardWidgetStylePreset,
  getDashboardWidgetStylePresetKey,
  setDashboardWidgetStylePreset,
} from '@/src/catalog/widgetsCatalog';
import { getScopedStorageId } from '@/src/valdevra/navigationScope';
import {
  getAutoMediaPrefStorageKey,
  getAutoSaveSnapshotsToMediaPref,
  getComponentSnapshot,
  getComponentSnapshotsStorageKey,
  saveComponentSnapshot,
  setAutoSaveSnapshotsToMediaPref,
} from '@/src/core/componentSnapshots';
import { ValdevraKernel } from '@/src/core/kernel';
import { createSeedState, MemoryDataAdapter } from '@/src/core/storage/adapter';
import { CrossTabSync } from '@/src/core/sync/broadcast';

function startTestServer(app: express.Express): Promise<{ server: Server; baseUrl: string }> {
  return new Promise((resolve, reject) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (!addr || typeof addr === 'string') {
        reject(new Error('Failed to bind ephemeral server port'));
        return;
      }
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
    server.on('error', reject);
  });
}

function stopServer(server: Server | null): Promise<void> {
  if (!server) return Promise.resolve();
  return new Promise((resolve) => server.close(() => resolve()));
}

async function apiJson(
  baseUrl: string,
  path: string,
  init?: RequestInit & { token?: string }
): Promise<{ status: number; body: Record<string, unknown> }> {
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    ...((init?.headers as Record<string, string>) ?? {}),
  };
  if (init?.token) {
    headers.authorization = `Bearer ${init.token}`;
  }
  const res = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers,
  });
  let body: Record<string, unknown> = {};
  try {
    body = (await res.json()) as Record<string, unknown>;
  } catch {
    body = {};
  }
  return { status: res.status, body };
}

function installMemoryWindow(initialPathname = '/admin') {
  const store = new Map<string, string>();
  const mockLocalStorage = {
    get length() {
      return store.size;
    },
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, String(value));
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => store.clear(),
  };
  const listeners = new Map<string, Array<() => void>>();
  const mockWindow = {
    location: { pathname: initialPathname },
    localStorage: mockLocalStorage,
    dispatchEvent: (ev: { type?: string }) => {
      const fns = listeners.get(ev?.type ?? '') ?? [];
      fns.forEach((fn) => fn());
      return true;
    },
    addEventListener: (type: string, fn: () => void) => {
      const arr = listeners.get(type) ?? [];
      arr.push(fn);
      listeners.set(type, arr);
    },
  };
  (globalThis as unknown as { window?: unknown }).window = mockWindow;
  return {
    store,
    setPathname: (p: string) => {
      mockWindow.location.pathname = p;
    },
  };
}

describe('Complete Project Isolation — 3 Accounts, Normalized Default Projects & Browser Scoping', () => {
  const originalVaultKey = process.env.VALDEVRA_CONFIG_MASTER_KEY;
  let server: Server | null = null;
  let baseUrl = '';
  let superAdminToken = '';

  const createdAccounts: Record<'A' | 'B' | 'C', { userId: string; email: string; token: string }> = {
    A: { userId: 'acct-alpha', email: 'alpha@isolation.test', token: '' },
    B: { userId: 'acct-beta', email: 'beta@isolation.test', token: '' },
    C: { userId: 'acct-gamma', email: 'gamma@isolation.test', token: '' },
  };

  beforeEach(async () => {
    process.env.VALDEVRA_CONFIG_MASTER_KEY = crypto.randomBytes(32).toString('base64');

    const app = express();
    const authService = createStudioAuthService({ persistencePath: null });
    authService.mountRoutes(app);

    mountStudioProjectRoutes(app, {
      persistencePath: null,
      authService,
      allowLegacyHeaderActor: false,
      getKernel: () => ({
        getSnapshot: () => ({
          activeThemeId: 'should-not-leak-into-default-root',
          enabledPlugins: ['should-not-leak-plugin'],
          siteSettings: { siteTitle: 'Root Showcase', tagline: 'Platform Root' },
          entries: [],
        }),
      }),
    });

    const started = await startTestServer(app);
    server = started.server;
    baseUrl = started.baseUrl;

    // Claim superadmin via real auth setup route
    const setupRes = await apiJson(baseUrl, '/api/studio/auth/setup', {
      method: 'POST',
      body: JSON.stringify({ password: 'SuperAdminPassword!123' }),
    });
    expect(setupRes.status).toBe(201);
    superAdminToken = String(setupRes.body.token);

    // Create 3 distinct accounts (A, B, C) and sign each in with its own Bearer token
    for (const key of ['A', 'B', 'C'] as const) {
      const acct = createdAccounts[key];
      const pw = `AccountPass!${key}9999`;
      const createRes = await apiJson(baseUrl, '/api/studio/auth/accounts', {
        method: 'POST',
        token: superAdminToken,
        body: JSON.stringify({
          userId: acct.userId,
          email: acct.email,
          displayName: `Account ${key}`,
          password: pw,
        }),
      });
      expect(createRes.status).toBe(201);

      const loginRes = await apiJson(baseUrl, '/api/studio/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: acct.email, password: pw }),
      });
      expect(loginRes.status).toBe(200);
      acct.token = String(loginRes.body.token);
    }
  });

  afterEach(async () => {
    await stopServer(server);
    server = null;
    if (originalVaultKey === undefined) {
      delete process.env.VALDEVRA_CONFIG_MASTER_KEY;
    } else {
      process.env.VALDEVRA_CONFIG_MASTER_KEY = originalVaultKey;
    }
    delete (globalThis as unknown as { window?: unknown }).window;
  });

  it('normalizes platform Root Project initialization without inheriting mutable global kernel theme/plugin state', async () => {
    const rootRes = await apiJson(baseUrl, `/api/studio/projects/${DEFAULT_ROOT_PROJECT_ID}`, {
      token: superAdminToken,
    });
    expect(rootRes.status).toBe(200);

    const runtime = rootRes.body.runtime as Record<string, unknown>;
    const bp =
      defaultBlueprintRegistry.get(String((rootRes.body.project as Record<string, unknown>).blueprintId)) ??
      defaultBlueprintRegistry.get('custom-application')!;
    const expectedTheme = bp.recommendedThemeId || 'valdevra-core-theme';

    expect(runtime.activeThemeId).toBe(expectedTheme);
    expect(runtime.activeThemeId).not.toBe('should-not-leak-into-default-root');
    expect(runtime.enabledPlugins).not.toContain('should-not-leak-plugin');
    expect(Array.isArray(runtime.installedThemes)).toBe(true);
    expect(runtime.installedThemes).toContain(expectedTheme);
    expect(Array.isArray(runtime.installedPlugins)).toBe(true);
    expect(runtime.pluginSettings).toEqual({});
    expect(runtime.themeCustomizers).toEqual({});
  });

  it('provisions isolated, uniquely-identified Default Projects + secondary projects across 3 accounts and blocks cross-account access', async () => {
    // Unauthenticated callers must get 401 before 404 on new endpoints
    const unauthMyDef = await apiJson(baseUrl, '/api/studio/projects/my-default');
    expect(unauthMyDef.status).toBe(401);
    const unauthProv = await apiJson(
      baseUrl,
      `/api/studio/auth/accounts/${createdAccounts.A.userId}/default-project`,
      { method: 'POST' }
    );
    expect(unauthProv.status).toBe(401);

    // Non-superadmin cannot provision another account's Default Project or create projects
    const forbiddenProv = await apiJson(
      baseUrl,
      `/api/studio/auth/accounts/${createdAccounts.B.userId}/default-project`,
      { method: 'POST', token: createdAccounts.A.token }
    );
    expect(forbiddenProv.status).toBe(403);

    const forbiddenCreate = await apiJson(baseUrl, '/api/studio/projects', {
      method: 'POST',
      token: createdAccounts.A.token,
      body: JSON.stringify({ name: 'Sneaky', slug: 'sneaky', blueprintId: 'custom-application' }),
    });
    expect(forbiddenCreate.status).toBe(403);

    // Before provisioning, my-default MUST return 404 (never fall back to platform Root Project)
    const missingDef = await apiJson(baseUrl, '/api/studio/projects/my-default', {
      token: createdAccounts.A.token,
    });
    expect(missingDef.status).toBe(404);
    expect(missingDef.body.code).toBe('NO_DEFAULT_PROJECT');

    // Invalid ownerId is rejected cleanly
    const badOwner = await apiJson(baseUrl, '/api/studio/projects', {
      method: 'POST',
      token: superAdminToken,
      body: JSON.stringify({
        name: 'Bad Owner',
        slug: 'bad-owner',
        blueprintId: 'custom-application',
        ownerId: '../evil',
      }),
    });
    expect(badOwner.status).toBe(400);

    // Nonexistent ownerId is rejected cleanly
    const missingOwner = await apiJson(baseUrl, '/api/studio/projects', {
      method: 'POST',
      token: superAdminToken,
      body: JSON.stringify({
        name: 'Ghost Owner',
        slug: 'ghost-owner',
        blueprintId: 'custom-application',
        ownerId: 'acct-does-not-exist',
      }),
    });
    expect(missingOwner.status).toBe(404);

    // Provision Account A, B, C Default Projects + Project 2 for each account
    const defaultIds: Record<'A' | 'B' | 'C', string> = { A: '', B: '', C: '' };
    const secondIds: Record<'A' | 'B' | 'C', string> = { A: '', B: '', C: '' };

    for (const key of ['A', 'B', 'C'] as const) {
      const acct = createdAccounts[key];
      const prov1 = await apiJson(
        baseUrl,
        `/api/studio/auth/accounts/${acct.userId}/default-project`,
        { method: 'POST', token: superAdminToken }
      );
      expect(prov1.status).toBe(201);
      expect(prov1.body.created).toBe(true);
      const proj = prov1.body.project as Record<string, unknown>;
      expect(proj.name).toBe('Default Project');
      expect(proj.ownerId).toBe(acct.userId);
      expect(proj.isAccountDefault).toBe(true);
      expect(proj.isRootProject).toBe(false);
      expect(proj.id).not.toBe('default');
      expect(proj.id).not.toBe(DEFAULT_ROOT_PROJECT_ID);
      defaultIds[key] = String(proj.id);

      // Idempotent second call returns existing project with 200
      const prov2 = await apiJson(
        baseUrl,
        `/api/studio/auth/accounts/${acct.userId}/default-project`,
        { method: 'POST', token: superAdminToken }
      );
      expect(prov2.status).toBe(200);
      expect(prov2.body.created).toBe(false);
      expect((prov2.body.project as Record<string, unknown>).id).toBe(defaultIds[key]);

      // Secondary project owned by the same account
      const p2Res = await apiJson(baseUrl, '/api/studio/projects', {
        method: 'POST',
        token: superAdminToken,
        body: JSON.stringify({
          name: `Project ${key}2`,
          slug: `proj-${key.toLowerCase()}-two`,
          blueprintId: 'corporate-website',
          ownerId: acct.userId,
        }),
      });
      expect(p2Res.status).toBe(201);
      secondIds[key] = String((p2Res.body.project as Record<string, unknown>).id);
    }

    // All 3 Default Project IDs and all 3 Secondary Project IDs must be strictly unique
    const allIds = [
      DEFAULT_ROOT_PROJECT_ID,
      defaultIds.A,
      defaultIds.B,
      defaultIds.C,
      secondIds.A,
      secondIds.B,
      secondIds.C,
    ];
    expect(new Set(allIds).size).toBe(7);

    // Each account sees ONLY its own Default Project on /my-default and ONLY its own 2 projects on list
    for (const key of ['A', 'B', 'C'] as const) {
      const acct = createdAccounts[key];
      const myDef = await apiJson(baseUrl, '/api/studio/projects/my-default', {
        token: acct.token,
      });
      expect(myDef.status).toBe(200);
      expect((myDef.body.project as Record<string, unknown>).id).toBe(defaultIds[key]);

      const listRes = await apiJson(baseUrl, '/api/studio/projects', { token: acct.token });
      expect(listRes.status).toBe(200);
      const listedIds = ((listRes.body.projects as Array<Record<string, unknown>>) ?? []).map((p) =>
        String(p.id)
      );
      expect(listedIds.sort()).toEqual([defaultIds[key], secondIds[key]].sort());
    }

    // Give each account's Default Project distinct theme, plugin, config, content, and secret
    const pluginPerAcct = { A: 'valdevra-seo-pro', B: 'valdevra-analytics', C: 'valdevra-forms' } as const;
    const themePerAcct = { A: 'theme-alpha', B: 'theme-beta', C: 'theme-gamma' } as const;

    for (const key of ['A', 'B', 'C'] as const) {
      const acct = createdAccounts[key];
      const pid = defaultIds[key];

      expect(
        (
          await apiJson(baseUrl, `/api/studio/projects/${pid}/plugins/${pluginPerAcct[key]}/install`, {
            method: 'POST',
            token: acct.token,
          })
        ).status
      ).toBe(200);
      expect(
        (
          await apiJson(baseUrl, `/api/studio/projects/${pid}/plugins/${pluginPerAcct[key]}/activate`, {
            method: 'POST',
            token: acct.token,
          })
        ).status
      ).toBe(200);
      expect(
        (
          await apiJson(baseUrl, `/api/studio/projects/${pid}/plugins/${pluginPerAcct[key]}/config`, {
            method: 'PUT',
            token: acct.token,
            body: JSON.stringify({ settings: { tenantMarker: `MARKER_${key}` } }),
          })
        ).status
      ).toBe(200);

      expect(
        (
          await apiJson(baseUrl, `/api/studio/projects/${pid}/themes/${themePerAcct[key]}/install`, {
            method: 'POST',
            token: acct.token,
          })
        ).status
      ).toBe(200);
      expect(
        (
          await apiJson(baseUrl, `/api/studio/projects/${pid}/themes/${themePerAcct[key]}/activate`, {
            method: 'PUT',
            token: acct.token,
          })
        ).status
      ).toBe(200);

      expect(
        (
          await apiJson(baseUrl, `/api/studio/projects/${pid}/content`, {
            method: 'POST',
            token: acct.token,
            body: JSON.stringify({ title: `Private Doc ${key}`, slug: `/doc-${key.toLowerCase()}` }),
          })
        ).status
      ).toBe(201);

      expect(
        (
          await apiJson(baseUrl, `/api/studio/projects/${pid}/secrets/production/API_SECRET`, {
            method: 'PUT',
            token: acct.token,
            body: JSON.stringify({ value: `super-secret-${key}` }),
          })
        ).status
      ).toBe(200);
    }

    // Verify complete cross-account isolation: B cannot read/write/plugin/theme/secret/delete A's Default Project
    expect(
      (await apiJson(baseUrl, `/api/studio/projects/${defaultIds.A}`, { token: createdAccounts.B.token })).status
    ).toBe(403);
    expect(
      (
        await apiJson(baseUrl, `/api/studio/projects/${defaultIds.A}/content`, {
          method: 'POST',
          token: createdAccounts.B.token,
          body: JSON.stringify({ title: 'Intrusion' }),
        })
      ).status
    ).toBe(403);
    expect(
      (
        await apiJson(baseUrl, `/api/studio/projects/${defaultIds.A}/plugins/valdevra-seo-pro/config`, {
          token: createdAccounts.C.token,
        })
      ).status
    ).toBe(403);
    expect(
      (
        await apiJson(baseUrl, `/api/studio/projects/${defaultIds.A}/secrets/production`, {
          token: createdAccounts.C.token,
        })
      ).status
    ).toBe(403);
    expect(
      (
        await apiJson(baseUrl, `/api/studio/projects/${defaultIds.A}`, {
          method: 'DELETE',
          token: createdAccounts.B.token,
        })
      ).status
    ).toBe(403);

    // Verify Account A's secondary project does NOT inherit Account A's Default Project theme/plugin/config
    const a2Ext = await apiJson(baseUrl, `/api/studio/projects/${secondIds.A}/extensions`, {
      token: createdAccounts.A.token,
    });
    expect(a2Ext.status).toBe(200);
    expect(a2Ext.body.activeThemeId).not.toBe('theme-alpha');
    expect(a2Ext.body.enabledPlugins).not.toContain('valdevra-seo-pro');

    // Verify deleting Account A's Default Project leaves B, C, A2, and Root Project untouched
    const delA = await apiJson(baseUrl, `/api/studio/projects/${defaultIds.A}`, {
      method: 'DELETE',
      token: createdAccounts.A.token,
    });
    expect(delA.status).toBe(200);

    const checkB = await apiJson(baseUrl, `/api/studio/projects/${defaultIds.B}/extensions`, {
      token: createdAccounts.B.token,
    });
    expect(checkB.status).toBe(200);
    expect(checkB.body.activeThemeId).toBe('theme-beta');
    expect(checkB.body.enabledPlugins).toContain('valdevra-analytics');

    const checkC = await apiJson(baseUrl, `/api/studio/projects/${defaultIds.C}/extensions`, {
      token: createdAccounts.C.token,
    });
    expect(checkC.status).toBe(200);
    expect(checkC.body.activeThemeId).toBe('theme-gamma');
    expect(checkC.body.enabledPlugins).toContain('valdevra-forms');

    const checkRoot = await apiJson(baseUrl, `/api/studio/projects/${DEFAULT_ROOT_PROJECT_ID}`, {
      token: superAdminToken,
    });
    expect(checkRoot.status).toBe(200);
  });

  it('blocks mutations on paused and archived projects while preserving read, reactivation, and deletion', async () => {
    const pRes = await apiJson(baseUrl, '/api/studio/projects', {
      method: 'POST',
      token: superAdminToken,
      body: JSON.stringify({
        name: 'Lifecycle Guard Project',
        slug: 'lifecycle-guard',
        blueprintId: 'custom-application',
        ownerId: createdAccounts.A.userId,
      }),
    });
    expect(pRes.status).toBe(201);
    const pid = String((pRes.body.project as Record<string, unknown>).id);

    // Pause project via PATCH
    const pauseRes = await apiJson(baseUrl, `/api/studio/projects/${pid}`, {
      method: 'PATCH',
      token: createdAccounts.A.token,
      body: JSON.stringify({ status: 'paused' }),
    });
    expect(pauseRes.status).toBe(200);
    expect((pauseRes.body.project as Record<string, unknown>).status).toBe('paused');

    // Reads stay allowed
    expect(
      (await apiJson(baseUrl, `/api/studio/projects/${pid}/content`, { token: createdAccounts.A.token })).status
    ).toBe(200);

    // All mutating operations are blocked with 403 PROJECT_PAUSED
    const blockContent = await apiJson(baseUrl, `/api/studio/projects/${pid}/content`, {
      method: 'POST',
      token: createdAccounts.A.token,
      body: JSON.stringify({ title: 'Should Fail' }),
    });
    expect(blockContent.status).toBe(403);
    expect(blockContent.body.code).toBe('PROJECT_PAUSED');

    const blockPlugin = await apiJson(
      baseUrl,
      `/api/studio/projects/${pid}/plugins/valdevra-seo-pro/install`,
      { method: 'POST', token: createdAccounts.A.token }
    );
    expect(blockPlugin.status).toBe(403);
    expect(blockPlugin.body.code).toBe('PROJECT_PAUSED');

    const blockTheme = await apiJson(
      baseUrl,
      `/api/studio/projects/${pid}/themes/theme-x/install`,
      { method: 'POST', token: createdAccounts.A.token }
    );
    expect(blockTheme.status).toBe(403);
    expect(blockTheme.body.code).toBe('PROJECT_PAUSED');

    const blockSecret = await apiJson(
      baseUrl,
      `/api/studio/projects/${pid}/secrets/production/FOO`,
      { method: 'PUT', token: createdAccounts.A.token, body: JSON.stringify({ value: 'bar' }) }
    );
    expect(blockSecret.status).toBe(403);
    expect(blockSecret.body.code).toBe('PROJECT_PAUSED');

    // Root project cannot be paused
    const pauseRoot = await apiJson(baseUrl, `/api/studio/projects/${DEFAULT_ROOT_PROJECT_ID}`, {
      method: 'PATCH',
      token: superAdminToken,
      body: JSON.stringify({ status: 'paused' }),
    });
    expect(pauseRoot.status).toBe(409);
    expect(pauseRoot.body.code).toBe('ROOT_PROTECTED');

    // Reactivate paused project -> mutations succeed again
    const reactivate = await apiJson(baseUrl, `/api/studio/projects/${pid}`, {
      method: 'PATCH',
      token: createdAccounts.A.token,
      body: JSON.stringify({ status: 'active' }),
    });
    expect(reactivate.status).toBe(200);
    expect(
      (
        await apiJson(baseUrl, `/api/studio/projects/${pid}/content`, {
          method: 'POST',
          token: createdAccounts.A.token,
          body: JSON.stringify({ title: 'Allowed Again' }),
        })
      ).status
    ).toBe(201);

    // Archive project -> mutations blocked with 409 PROJECT_ARCHIVED, deletion & restore still allowed
    const archRes = await apiJson(baseUrl, `/api/studio/projects/${pid}/archive`, {
      method: 'POST',
      token: createdAccounts.A.token,
    });
    expect(archRes.status).toBe(200);
    const blockArchWrite = await apiJson(baseUrl, `/api/studio/projects/${pid}/content`, {
      method: 'POST',
      token: createdAccounts.A.token,
      body: JSON.stringify({ title: 'Blocked While Archived' }),
    });
    expect(blockArchWrite.status).toBe(409);
    expect(blockArchWrite.body.code).toBe('PROJECT_ARCHIVED');

    // PATCH cannot bypass /archive restoration
    const bypassArch = await apiJson(baseUrl, `/api/studio/projects/${pid}`, {
      method: 'PATCH',
      token: createdAccounts.A.token,
      body: JSON.stringify({ status: 'active' }),
    });
    expect(bypassArch.status).toBe(409);
    expect(bypassArch.body.code).toBe('PROJECT_ARCHIVED');

    // Deleting archived project works cleanly
    const delArch = await apiJson(baseUrl, `/api/studio/projects/${pid}`, {
      method: 'DELETE',
      token: createdAccounts.A.token,
    });
    expect(delArch.status).toBe(200);
  });

  it('scopes browser persistence and in-memory plugin runtime caches strictly per project', () => {
    const win = installMemoryWindow('/admin');

    expect(getScopedStorageId('../escape')).toBe('studio-global');
    expect(getScopedStorageId('new')).toBe('studio-global');
    expect(getScopedStorageId('proj-a')).toBe('proj-a');

    // 1. Social Network appearance presets
    writeStoredSocialAppearance(
      { colorMode: 'snow', accentColor: '#111111', compactCards: true, showRightRail: false },
      'proj-a'
    );
    writeStoredSocialAppearance(
      { colorMode: 'midnight', accentColor: '#ff0055', compactCards: false, showRightRail: true },
      'proj-b'
    );
    expect(getSocialPresetStorageKey('proj-a')).not.toBe(getSocialPresetStorageKey('proj-b'));
    expect(readStoredSocialAppearance('proj-a')?.accentColor).toBe('#111111');
    expect(readStoredSocialAppearance('proj-b')?.accentColor).toBe('#ff0055');
    expect(readStoredSocialAppearance('studio-global')).toBeNull();

    // Route-driven fallback follows active /admin/projects/:id path
    win.setPathname('/admin/projects/proj-a/settings');
    expect(readStoredSocialAppearance()?.accentColor).toBe('#111111');
    win.setPathname('/admin/projects/proj-b/settings');
    expect(readStoredSocialAppearance()?.accentColor).toBe('#ff0055');

    // 2. Loading Page plugin runtime (both localStorage and in-memory Map)
    expect(getLoadingPageStorageKey('proj-a')).not.toBe(getLoadingPageStorageKey('proj-b'));
    syncLoadingPageRuntime({ active: false }, 'proj-a');
    syncLoadingPageRuntime({ active: true }, 'proj-b');
    expect(resolveLoadingPageState('proj-a').active).toBe(false);
    expect(resolveLoadingPageState('proj-b').active).toBe(true);

    // 3. AI Web Builder Pro preferences
    expect(getPrefsStorageKey('proj-a')).not.toBe(getPrefsStorageKey('proj-b'));
    saveAiBuilderProPrefs(
      {
        secondaryAccent: '#10b981',
        surfaceTone: 'deep-indigo',
        sidebarWidth: 'wide',
        compactNav: true,
        cardDensity: 'compact',
        typographyPreset: 'technical-mono',
        sidebarCollapsed: true,
      },
      'proj-a'
    );
    expect(loadAiBuilderProPrefs('proj-a').surfaceTone).toBe('deep-indigo');
    expect(loadAiBuilderProPrefs('proj-b').surfaceTone).toBe('obsidian-navy');
    resetAiBuilderProPrefs('proj-a');
    expect(loadAiBuilderProPrefs('proj-a').surfaceTone).toBe('obsidian-navy');

    // 4. Dashboard widget style presets
    expect(getDashboardWidgetStylePresetKey('classic-cms', 'proj-a')).not.toBe(
      getDashboardWidgetStylePresetKey('classic-cms', 'proj-b')
    );
    setDashboardWidgetStylePreset('classic-cms', 'elevated', 'proj-a');
    setDashboardWidgetStylePreset('classic-cms', 'accent-rail', 'proj-b');
    expect(getDashboardWidgetStylePreset('classic-cms', 'proj-a')).toBe('elevated');
    expect(getDashboardWidgetStylePreset('classic-cms', 'proj-b')).toBe('accent-rail');
    expect(getDashboardWidgetStylePreset('classic-cms', 'studio-global')).toBe('theme-default');
  });

  it('produces unique project IDs even on rapid collision creates in registry helper', () => {
    const first = createProjectRecord(
      { name: 'Dup Test', slug: 'dup-test', ownerId: 'acct-a', blueprintId: 'custom-application' },
      []
    );
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(first.project.isAccountDefault).toBeUndefined();

    const acctDefault = createProjectRecord(
      {
        name: 'Default Project',
        slug: 'acct-test-default',
        ownerId: 'acct-a',
        isAccountDefault: true,
        blueprintId: 'custom-application',
      },
      [first.project]
    );
    expect(acctDefault.ok).toBe(true);
    if (!acctDefault.ok) return;
    expect(acctDefault.project.isAccountDefault).toBe(true);
    expect(acctDefault.project.isRootProject).toBe(false);
    expect(acctDefault.project.id).not.toBe(first.project.id);
  });

  it('isolates component snapshot caches/prefs, tags CrossTabSync messages, prevents submenuLayout bleed, and guards kernel pause lifecycle', async () => {
    installMemoryWindow('/admin');

    const tinyPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
    expect(getComponentSnapshotsStorageKey('proj-a')).not.toBe(
      getComponentSnapshotsStorageKey('proj-b')
    );
    expect(getAutoMediaPrefStorageKey('proj-a')).not.toBe(
      getAutoMediaPrefStorageKey('proj-b')
    );

    saveComponentSnapshot(
      {
        key: 'plugin:sample',
        kind: 'plugin',
        id: 'sample',
        title: 'Sample A',
        dataUrl: tinyPng,
        mimeType: 'image/png',
        width: 1,
        height: 1,
        sizeBytes: 68,
        source: 'auto-ui',
        capturedAt: new Date().toISOString(),
      },
      'proj-a'
    );
    setAutoSaveSnapshotsToMediaPref(true, 'proj-a');

    expect(getComponentSnapshot('plugin', 'sample', 'proj-a')?.title).toBe('Sample A');
    expect(getComponentSnapshot('plugin', 'sample', 'proj-b')).toBeUndefined();
    expect(getAutoSaveSnapshotsToMediaPref('proj-a')).toBe(true);
    expect(getAutoSaveSnapshotsToMediaPref('proj-b')).toBe(false);

    // CrossTabSync includes projectId on published messages
    const posted: Array<Record<string, unknown>> = [];
    const origBC = (globalThis as unknown as { BroadcastChannel?: unknown }).BroadcastChannel;
    class FakeBroadcastChannel {
      onmessage: ((ev: { data: unknown }) => void) | null = null;
      postMessage(msg: Record<string, unknown>) {
        posted.push(msg);
      }
      close() {
        /* noop */
      }
    }
    (globalThis as unknown as { BroadcastChannel?: unknown }).BroadcastChannel = FakeBroadcastChannel;
    try {
      const sync = new CrossTabSync();
      sync.publish('STATE_UPDATED', 'save', 'proj-a');
      sync.close();
      expect(posted[0]?.projectId).toBe('proj-a');
    } finally {
      (globalThis as unknown as { BroadcastChannel?: unknown }).BroadcastChannel = origBC;
    }

    // Kernel createProject does not inherit submenuLayout and enforces pause/resume/root guards
    const seed = createSeedState();
    seed.siteSettings.submenuLayout = 'external';
    const kernel = new ValdevraKernel({
      adapter: new MemoryDataAdapter(seed),
      disableBroadcast: true,
    });
    await kernel.boot();

    const created = await kernel.createProject({
      name: 'Clean Submenu Project',
      slug: 'clean-submenu-proj',
      blueprintId: 'custom-application',
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    expect(kernel.getProjectState(created.project.id)?.siteSettings.submenuLayout).toBe('accordion');

    // Cannot pause Root Project
    const pauseRoot = await kernel.togglePauseProject(DEFAULT_ROOT_PROJECT_ID);
    expect(pauseRoot.ok).toBe(false);
    expect(pauseRoot.code).toBe('ROOT_PROTECTED');

    // Pause -> Resume regular project
    const pauseRes = await kernel.togglePauseProject(created.project.id);
    expect(pauseRes.ok).toBe(true);
    expect(kernel.getProjectById(created.project.id)?.status).toBe('paused');
    const resumeRes = await kernel.togglePauseProject(created.project.id);
    expect(resumeRes.ok).toBe(true);
    expect(kernel.getProjectById(created.project.id)?.status).toBe('active');

    // Cannot change active/paused status while archived
    await kernel.archiveProject(created.project.id);
    const archivedPause = await kernel.updateProject(created.project.id, { status: 'paused' });
    expect(archivedPause.ok).toBe(false);
    expect(archivedPause.code).toBe('INVALID_STATE');
  });

  it('preserves inactive installedThemes across project switches and purges browser storage on project deletion', async () => {
    installMemoryWindow('/admin');

    const seed = createSeedState();
    const kernel = new ValdevraKernel({
      adapter: new MemoryDataAdapter(seed),
      disableBroadcast: true,
    });
    await kernel.boot();

    const pA = await kernel.createProject({
      name: 'Theme Library A',
      slug: 'theme-lib-a',
      blueprintId: 'custom-application',
    });
    const pB = await kernel.createProject({
      name: 'Theme Library B',
      slug: 'theme-lib-b',
      blueprintId: 'custom-application',
    });
    expect(pA.ok && pB.ok).toBe(true);
    if (!pA.ok || !pB.ok) return;

    // Seed an inactive, uncustomized installed theme on Project A
    const bucketA = kernel.getProjectState(pA.project.id)!;
    bucketA.installedThemes = Array.from(new Set([...(bucketA.installedThemes ?? []), 'custom-inactive-theme']));

    // Enter Project A, switch to Project B, then return to Project A
    await kernel.switchProjectContext(pA.project.id);
    await kernel.switchProjectContext(pB.project.id);
    await kernel.switchProjectContext(pA.project.id);

    expect(kernel.getProjectState(pA.project.id)?.installedThemes).toContain('custom-inactive-theme');
    expect(kernel.getProjectState(pB.project.id)?.installedThemes).not.toContain('custom-inactive-theme');

    // Populate browser storage + snapshot cache for Project A, Project B, and studio-global
    const tinyPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
    writeStoredSocialAppearance(
      { colorMode: 'snow', accentColor: '#123456', compactCards: false, showRightRail: true },
      pA.project.id
    );
    writeStoredSocialAppearance(
      { colorMode: 'midnight', accentColor: '#654321', compactCards: true, showRightRail: false },
      pB.project.id
    );
    writeStoredSocialAppearance(
      { colorMode: 'paper', accentColor: '#abcdef', compactCards: false, showRightRail: true },
      'studio-global'
    );
    setDashboardWidgetStylePreset('classic-cms', 'elevated', pA.project.id);
    setDashboardWidgetStylePreset('classic-cms', 'accent-rail', pB.project.id);
    saveComponentSnapshot(
      {
        key: 'plugin:del-test',
        kind: 'plugin',
        id: 'del-test',
        title: 'Deleted Project Snap',
        dataUrl: tinyPng,
        mimeType: 'image/png',
        width: 1,
        height: 1,
        sizeBytes: 68,
        source: 'auto-ui',
        capturedAt: new Date().toISOString(),
      },
      pA.project.id
    );

    // Deleting Project A must purge all Project A browser keys + snapshot cache without touching B or studio-global
    const del = await kernel.deleteProject(pA.project.id);
    expect(del.ok).toBe(true);

    expect(readStoredSocialAppearance(pA.project.id)).toBeNull();
    expect(getDashboardWidgetStylePreset('classic-cms', pA.project.id)).toBe('theme-default');
    expect(getComponentSnapshot('plugin', 'del-test', pA.project.id)).toBeUndefined();

    expect(readStoredSocialAppearance(pB.project.id)?.accentColor).toBe('#654321');
    expect(getDashboardWidgetStylePreset('classic-cms', pB.project.id)).toBe('accent-rail');
    expect(readStoredSocialAppearance('studio-global')?.accentColor).toBe('#abcdef');
  });

  it('cascades DELETE /api/studio/projects/:id across envConfig, multiDatabase, aiEngineering, webAi, and packageRegistry without affecting sibling projects or Studio globals', async () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'valdevra-cascade-test-'));
    let srv: Server | null = null;
    try {
      const app = express();
      app.use(express.json());
      const authService = createStudioAuthService({ persistencePath: null });
      authService.mountRoutes(app);

      const envPath = path.join(tmpRoot, 'runtime-env.json');
      const dbPath = path.join(tmpRoot, 'multi-db.json');
      const aiEngDir = path.join(tmpRoot, 'ai-eng');
      const webAiDir = path.join(tmpRoot, 'web-ai');
      const pkgDir = path.join(tmpRoot, 'packages');

      const runtimeEnvConfig = createRuntimeEnvConfigService({ persistencePath: envPath });
      const studioRoutes = mountStudioProjectRoutes(app, {
        authService,
        envConfigService: runtimeEnvConfig,
        persistencePath: null,
      });
      runtimeEnvConfig.mountRoutes(app, {
        authService,
        projectExists: (id) => studioRoutes.getProjects().some((p) => p.id === id),
        authorizeProjectPermission: studioRoutes.authorizeProjectPermission,
      });
      const multiDb = mountMultiDatabaseRoutes(app, {
        persistencePath: dbPath,
        getProjects: () => studioRoutes.getProjects(),
        authorizeProjectPermission: studioRoutes.authorizeProjectPermission,
        getProjectCmsSnapshot: studioRoutes.getProjectCmsSnapshot,
      });
      const aiEng = mountAiEngineeringRoutes(app, {
        dataDir: aiEngDir,
        authService,
        projectExists: (id) => studioRoutes.getProjects().some((p) => p.id === id),
        authorizeProjectPermission: studioRoutes.authorizeProjectPermission,
      });
      const webAi = mountWebAiRoutes(app, {
        dataDir: webAiDir,
        authService,
        projectExists: (id) => studioRoutes.getProjects().some((p) => p.id === id),
        authorizeProjectPermission: studioRoutes.authorizeProjectPermission,
      });
      const pkgReg = mountPackageRegistryRoutes(app, {
        dataDir: pkgDir,
        authService,
        projectExists: (id) => studioRoutes.getProjects().some((p) => p.id === id),
        authorizeProjectPermission: studioRoutes.authorizeProjectPermission,
      });

      const unsub = studioRoutes.onProjectDeleted((deletedId) => {
        runtimeEnvConfig.purgeProjectData(deletedId);
        multiDb.purgeProjectData(deletedId);
        aiEng.purgeProjectData(deletedId);
        webAi.purgeProjectData(deletedId);
        pkgReg.purgeProjectData(deletedId);
      });

      const started = await startTestServer(app);
      srv = started.server;
      const base = started.baseUrl;

      // Setup superadmin session
      const setupRes = await apiJson(base, '/api/studio/auth/setup', {
        method: 'POST',
        body: JSON.stringify({
          email: 'admin@cascade.test',
          password: 'StrongPassword!12345',
          displayName: 'Cascade Admin',
        }),
      });
      expect(setupRes.status).toBe(201);
      const token = String(setupRes.body.token);

      // Create two sibling projects
      const createA = await apiJson(base, '/api/studio/projects', {
        method: 'POST',
        token,
        body: JSON.stringify({
          name: 'Cascade A',
          slug: 'cascade-a',
          blueprintId: 'custom-application',
        }),
      });
      const createB = await apiJson(base, '/api/studio/projects', {
        method: 'POST',
        token,
        body: JSON.stringify({
          name: 'Cascade B',
          slug: 'cascade-b',
          blueprintId: 'custom-application',
        }),
      });
      expect(createA.status).toBe(201);
      expect(createB.status).toBe(201);
      const idA = (createA.body.project as { id: string }).id;
      const idB = (createB.body.project as { id: string }).id;

      // Seed Studio global env var + per-project env vars for A and B
      const envStudio = runtimeEnvConfig.updateStudioVars({ OLLAMA_BASE_URL: 'http://127.0.0.1:11434' }, 'admin');
      const envA = runtimeEnvConfig.updateProjectVars(idA, { VALDEVRA_CLOUDFLARE_ZONE_ID: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' }, 'admin');
      const envB = runtimeEnvConfig.updateProjectVars(idB, { VALDEVRA_CLOUDFLARE_ZONE_ID: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb' }, 'admin');
      expect(envStudio.ok).toBe(true);
      expect(envA.ok).toBe(true);
      expect(envB.ok).toBe(true);

      // Seed multi-database state on A and B via provider install
      await apiJson(base, `/api/studio/projects/${idA}/databases/providers/postgres/install`, {
        method: 'POST',
        token,
        body: JSON.stringify({}),
      });
      await apiJson(base, `/api/studio/projects/${idB}/databases/providers/postgres/install`, {
        method: 'POST',
        token,
        body: JSON.stringify({}),
      });

      // Seed AI Engineering workspace files on A and B
      const wsA = await apiJson(base, `/api/ai-engineering/projects/${idA}/workspace`, {
        method: 'PUT',
        token,
        body: JSON.stringify({
          workspace: { projectId: idA, activeBranch: 'main', files: [], commits: [], audits: [] },
        }),
      });
      const wsB = await apiJson(base, `/api/ai-engineering/projects/${idB}/workspace`, {
        method: 'PUT',
        token,
        body: JSON.stringify({
          workspace: { projectId: idB, activeBranch: 'main', files: [], commits: [], audits: [] },
        }),
      });
      expect(wsA.status).toBe(200);
      expect(wsB.status).toBe(200);

      // Seed Web AI knowledge notes on A and B
      const waiA = await apiJson(base, `/api/studio/projects/${idA}/web-ai/knowledge`, {
        method: 'POST',
        token,
        body: JSON.stringify({
          title: 'Note A',
          kind: 'architecture',
          content: 'Private to A',
        }),
      });
      const waiB = await apiJson(base, `/api/studio/projects/${idB}/web-ai/knowledge`, {
        method: 'POST',
        token,
        body: JSON.stringify({
          title: 'Note B',
          kind: 'architecture',
          content: 'Private to B',
        }),
      });
      expect(waiA.status).toBe(201);
      expect(waiB.status).toBe(201);

      // Seed Package Registry project folders + repositories for A and B
      const repoA = await apiJson(base, `/api/studio/projects/${idA}/packages/repositories`, {
        method: 'POST',
        token,
        body: JSON.stringify({
          name: 'Repo A',
          url: 'https://registry.example.test/a',
          authMode: 'none',
        }),
      });
      const repoB = await apiJson(base, `/api/studio/projects/${idB}/packages/repositories`, {
        method: 'POST',
        token,
        body: JSON.stringify({
          name: 'Repo B',
          url: 'https://registry.example.test/b',
          authMode: 'none',
        }),
      });
      expect(repoA.status).toBe(201);
      expect(repoB.status).toBe(201);

      const aiEngFileA = path.join(aiEngDir, 'projects', `${idA}.json`);
      const aiEngFileB = path.join(aiEngDir, 'projects', `${idB}.json`);
      const webAiFileA = path.join(webAiDir, 'projects', `${idA}.json`);
      const webAiFileB = path.join(webAiDir, 'projects', `${idB}.json`);
      const pkgDirA = path.join(pkgReg.projectsDataDir, idA);
      const pkgDirB = path.join(pkgReg.projectsDataDir, idB);
      fs.mkdirSync(pkgDirA, { recursive: true });
      fs.mkdirSync(pkgDirB, { recursive: true });

      expect(fs.existsSync(aiEngFileA)).toBe(true);
      expect(fs.existsSync(webAiFileA)).toBe(true);
      expect(fs.existsSync(pkgDirA)).toBe(true);

      // Delete Project A
      const delA = await apiJson(base, `/api/studio/projects/${idA}`, {
        method: 'DELETE',
        token,
      });
      expect(delA.status).toBe(200);

      // Project A must be purged from all 5 subsystems (disk + memory)
      const persistedEnv = JSON.parse(fs.readFileSync(envPath, 'utf8')) as {
        studio: Record<string, string>;
        projects: Record<string, Record<string, string>>;
        scopes: { projects: Record<string, unknown> };
      };
      expect(persistedEnv.projects[idA]).toBeUndefined();
      expect(persistedEnv.scopes.projects[idA]).toBeUndefined();
      expect(persistedEnv.projects[idB]?.VALDEVRA_CLOUDFLARE_ZONE_ID).toBe('bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb');
      expect(persistedEnv.studio.OLLAMA_BASE_URL).toBe('http://127.0.0.1:11434');

      const persistedDb = JSON.parse(fs.readFileSync(dbPath, 'utf8')) as {
        projects: Array<{ projectId: string }>;
      };
      expect(persistedDb.projects.some((p) => p.projectId === idA)).toBe(false);
      expect(persistedDb.projects.some((p) => p.projectId === idB)).toBe(true);

      expect(fs.existsSync(aiEngFileA)).toBe(false);
      expect(fs.existsSync(aiEngFileB)).toBe(true);
      expect(fs.existsSync(webAiFileA)).toBe(false);
      expect(fs.existsSync(webAiFileB)).toBe(true);
      expect(fs.existsSync(pkgDirA)).toBe(false);
      expect(fs.existsSync(pkgDirB)).toBe(true);

      const persistedPkg = JSON.parse(
        fs.readFileSync(path.join(pkgReg.registryDir, 'state.json'), 'utf8')
      ) as {
        repositories: Record<string, unknown>;
        projectPackages: Record<string, unknown>;
        projectHistory: Record<string, unknown>;
      };
      expect(persistedPkg.repositories[idA]).toBeUndefined();
      expect(persistedPkg.repositories[idB]).toBeDefined();

      // Verify unsubscribe removes hook cleanly
      unsub();
    } finally {
      await stopServer(srv);
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });

  it('blocks inactive PATCH edits, prevents admin-to-owner escalation, removes deleted account memberships, and resets deleted cross-tab active context', async () => {
    let srv: Server | null = null;
    try {
      const app = express();
      app.use(express.json());
      const authService = createStudioAuthService({ persistencePath: null });
      authService.mountRoutes(app);

      const studioRoutes = mountStudioProjectRoutes(app, {
        authService,
        persistencePath: null,
      });
      authService.onAccountDeleted((userId) => {
        studioRoutes.removeUserMemberships(userId);
      });

      const started = await startTestServer(app);
      srv = started.server;
      const base = started.baseUrl;

      // Setup superadmin
      const setupRes = await apiJson(base, '/api/studio/auth/setup', {
        method: 'POST',
        body: JSON.stringify({
          email: 'root@guard.test',
          password: 'StrongPassword!12345',
          displayName: 'Root Admin',
        }),
      });
      expect(setupRes.status).toBe(201);
      const superToken = String(setupRes.body.token);

      // Create project
      const createRes = await apiJson(base, '/api/studio/projects', {
        method: 'POST',
        token: superToken,
        body: JSON.stringify({
          name: 'Guarded Project',
          slug: 'guarded-project',
          blueprintId: 'custom-application',
        }),
      });
      expect(createRes.status).toBe(201);
      const projectId = (createRes.body.project as { id: string }).id;

      // 1. Paused project rejects non-reactivating PATCH, allows reactivation
      const pauseRes = await apiJson(base, `/api/studio/projects/${projectId}`, {
        method: 'PATCH',
        token: superToken,
        body: JSON.stringify({ status: 'paused' }),
      });
      expect(pauseRes.status).toBe(200);
      const renameWhilePaused = await apiJson(base, `/api/studio/projects/${projectId}`, {
        method: 'PATCH',
        token: superToken,
        body: JSON.stringify({ name: 'Should Fail' }),
      });
      expect(renameWhilePaused.status).toBe(403);
      expect(renameWhilePaused.body.code).toBe('PROJECT_PAUSED');
      const resumeRes = await apiJson(base, `/api/studio/projects/${projectId}`, {
        method: 'PATCH',
        token: superToken,
        body: JSON.stringify({ status: 'active' }),
      });
      expect(resumeRes.status).toBe(200);

      // 2. Archived project rejects PATCH edits outright
      await apiJson(base, `/api/studio/projects/${projectId}/archive`, {
        method: 'POST',
        token: superToken,
        body: JSON.stringify({}),
      });
      const editWhileArchived = await apiJson(base, `/api/studio/projects/${projectId}`, {
        method: 'PATCH',
        token: superToken,
        body: JSON.stringify({ name: 'Archived Edit' }),
      });
      expect(editWhileArchived.status).toBe(409);
      expect(editWhileArchived.body.code).toBe('PROJECT_ARCHIVED');
      await apiJson(base, `/api/studio/projects/${projectId}/archive`, {
        method: 'POST',
        token: superToken,
        body: JSON.stringify({ restore: true }),
      });

      // 3. Admin cannot escalate self to owner or demote real owner
      const acctRes = await apiJson(base, '/api/studio/auth/accounts', {
        method: 'POST',
        token: superToken,
        body: JSON.stringify({
          userId: 'acct-eve',
          email: 'eve@guard.test',
          displayName: 'Eve',
          password: 'EveStrongPassword!123',
        }),
      });
      expect(acctRes.status).toBe(201);
      const assignAdmin = await apiJson(base, `/api/studio/projects/${projectId}/members`, {
        method: 'POST',
        token: superToken,
        body: JSON.stringify({ userId: 'acct-eve', roleId: 'admin' }),
      });
      expect(assignAdmin.status).toBe(200);
      const eveLogin = await apiJson(base, '/api/studio/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: 'eve@guard.test', password: 'EveStrongPassword!123' }),
      });
      expect(eveLogin.status).toBe(200);
      const eveToken = String(eveLogin.body.token);

      const escalate = await apiJson(base, `/api/studio/projects/${projectId}/members`, {
        method: 'POST',
        token: eveToken,
        body: JSON.stringify({ userId: 'acct-eve', roleId: 'owner' }),
      });
      expect(escalate.status).toBe(403);
      expect(escalate.body.code).toBe('OWNER_REQUIRED');

      const demoteOwner = await apiJson(base, `/api/studio/projects/${projectId}/members`, {
        method: 'POST',
        token: eveToken,
        body: JSON.stringify({ userId: 'user-superadmin', roleId: 'viewer' }),
      });
      expect(demoteOwner.status).toBe(403);
      expect(demoteOwner.body.code).toBe('OWNER_REQUIRED');

      // 4. Deleting member account removes stale memberships so re-creating same userId inherits nothing
      const delAcct = await apiJson(base, '/api/studio/auth/accounts/acct-eve', {
        method: 'DELETE',
        token: superToken,
      });
      expect(delAcct.status).toBe(200);

      await apiJson(base, '/api/studio/auth/accounts', {
        method: 'POST',
        token: superToken,
        body: JSON.stringify({
          userId: 'acct-eve',
          email: 'eve2@guard.test',
          displayName: 'Eve Reborn',
          password: 'NewEvePassword!1234',
        }),
      });
      const eve2Login = await apiJson(base, '/api/studio/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: 'eve2@guard.test', password: 'NewEvePassword!1234' }),
      });
      const eve2Token = String(eve2Login.body.token);
      const staleRead = await apiJson(base, `/api/studio/projects/${projectId}`, {
        token: eve2Token,
      });
      expect(staleRead.status).toBe(403);

      // 5. Cross-tab sync resets activeProjectContextId when another tab deletes the active project
      const sharedAdapter = new MemoryDataAdapter(createSeedState());
      const tab1 = new ValdevraKernel({ adapter: sharedAdapter, disableBroadcast: true });
      const tab2 = new ValdevraKernel({ adapter: sharedAdapter, disableBroadcast: true });
      await tab1.boot();
      await tab2.boot();

      const p = await tab1.createProject({
        name: 'Sync Delete Test',
        slug: 'sync-delete-test',
        blueprintId: 'custom-application',
      });
      expect(p.ok).toBe(true);
      if (!p.ok) return;

      await (tab2 as unknown as { reloadFromAdapter: () => Promise<void> }).reloadFromAdapter();
      await tab2.switchProjectContext(p.project.id);
      expect(tab2.getSnapshot().activeProjectContextId).toBe(p.project.id);

      await tab1.deleteProject(p.project.id);
      // Invoke private reloadFromAdapter to simulate receiving the cross-tab broadcast
      await (tab2 as unknown as { reloadFromAdapter: () => Promise<void> }).reloadFromAdapter();
      expect(tab2.getSnapshot().activeProjectContextId).toBeNull();
    } finally {
      await stopServer(srv);
    }
  });

  it('rejects forbidden prototype-pollution keys on project settings, plugin config, and theme config endpoints', async () => {
    let srv: Server | null = null;
    try {
      const app = express();
      app.use(express.json());
      const authService = createStudioAuthService({ persistencePath: null });
      authService.mountRoutes(app);
      mountStudioProjectRoutes(app, { authService, persistencePath: null });

      const started = await startTestServer(app);
      srv = started.server;
      const base = started.baseUrl;

      const setupRes = await apiJson(base, '/api/studio/auth/setup', {
        method: 'POST',
        body: JSON.stringify({
          email: 'proto@guard.test',
          password: 'StrongPassword!12345',
          displayName: 'Proto Admin',
        }),
      });
      const token = String(setupRes.body.token);

      const createRes = await apiJson(base, '/api/studio/projects', {
        method: 'POST',
        token,
        body: JSON.stringify({
          name: 'Proto Project',
          slug: 'proto-project',
          blueprintId: 'custom-application',
        }),
      });
      const id = (createRes.body.project as { id: string }).id;

      // Raw JSON strings (JSON.stringify strips own __proto__ keys if created via literal)
      const patchRes = await apiJson(base, `/api/studio/projects/${id}`, {
        method: 'PATCH',
        token,
        body: '{"name":"Safe","__proto__":{"polluted":true}}',
      });
      expect(patchRes.status).toBe(400);
      expect(patchRes.body.code).toBe('UNSAFE_PAYLOAD');

      const pluginRes = await apiJson(base, `/api/studio/projects/${id}/plugins/valdevra-seo/config`, {
        method: 'PUT',
        token,
        body: '{"nested":{"constructor":{"prototype":{"x":1}}}}',
      });
      expect(pluginRes.status).toBe(400);
      expect(pluginRes.body.code).toBe('UNSAFE_PAYLOAD');

      const themeRes = await apiJson(base, `/api/studio/projects/${id}/themes/valdevra-core-theme/config`, {
        method: 'PUT',
        token,
        body: '{"prototype":{"evil":true}}',
      });
      expect(themeRes.status).toBe(400);
      expect(themeRes.body.code).toBe('UNSAFE_PAYLOAD');

      // Valid payload still saves normally
      const validPluginRes = await apiJson(base, `/api/studio/projects/${id}/plugins/valdevra-seo/config`, {
        method: 'PUT',
        token,
        body: JSON.stringify({ titleTemplate: '%s | Proto' }),
      });
      expect(validPluginRes.status).toBe(200);
      expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    } finally {
      await stopServer(srv);
    }
  });
});
