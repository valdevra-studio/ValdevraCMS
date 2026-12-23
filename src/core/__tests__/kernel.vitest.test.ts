import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { z } from '@/src/valdevra/zodCompat';
import {
  API_VERSION,
  VALDEVRA_ERROR_CODES,
  ValdevraError,
  ValdevraPermissionError,
  ValdevraSdkContext,
  ValdevraSlot,
  auditPluginSourceCode,
  auditThemeTokens,
  buildExternalPluginPackageJsonSchema,
  createStarterExternalPluginPackage,
  hasCoreBoundaryViolation,
  scanPayloadSecurity,
  signExtensionPackage,
  verifyExtensionBeforeInstall,
  type ValdevraPlugin,
  type ValdevraSdkBridge,
  type ValdevraTheme,
} from '@cmsvaldevra/sdk';
import { checkPluginCompliance, checkThemeCompliance } from '../compliance';
import { ValdevraKernel } from '../kernel';
import { coreContentPlugin } from '../../modules/core-content';
import { sanitizeHtml, sanitizeUrl } from '../security/sanitizer';
import { createSeedState, MemoryDataAdapter } from '../storage/adapter';
import { valdevraNordicSlateTokens } from '../../themes/valdevra-nordic-slate/tokens';

function createDummyTheme(id = 'valdevra-core-theme'): ValdevraTheme {
  const EmptyComp = () => null;
  return {
    manifest: {
      id,
      name: `Theme ${id}`,
      version: '1.0.0',
      apiVersion: API_VERSION,
      author: 'Test',
      description: 'Test theme',
      supports: { darkMode: false, menus: ['primary'], widgetAreas: ['frontend.sidebar'] },
    },
    tokens: {
      colors: {
        background: '#ffffff',
        surface: '#f8fafc',
        surfaceMuted: '#f1f5f9',
        text: '#0f172a',
        textMuted: '#64748b',
        border: '#e2e8f0',
        accent: '#1d4ed8',
        accentText: '#ffffff',
      },
      typography: { displayFont: 'sans-serif', bodyFont: 'sans-serif', monoFont: 'monospace' },
      spacing: { containerMax: '1120px', sectionGap: '2rem' },
      radii: { card: '0.5rem', button: '0.375rem' },
    },
    customizerSchema: z.object({ accentColor: z.string() }),
    customizerDefaults: { accentColor: '#1d4ed8' },
    templates: {
      Shell: EmptyComp,
      Home: EmptyComp,
      Single: EmptyComp,
      Page: EmptyComp,
      Archive: EmptyComp,
      NotFound: EmptyComp,
    },
  };
}

describe('ValdevraCMS Pro Microkernel Contracts (Vitest)', () => {
  it('enforces capability permissions on frozen ValdevraPluginAPI proxies including media & menus', async () => {
    const kernel = new ValdevraKernel({
      adapter: new MemoryDataAdapter(createSeedState()),
      disableBroadcast: true,
    });
    kernel.registerTheme(createDummyTheme('valdevra-core-theme'));
    kernel.registerTheme(createDummyTheme('valdevra-minimal'));

    let caughtStorage: unknown = null;
    let caughtMedia: unknown = null;
    let apiFrozen = false;
    let mediaCount = 0;

    const restrictedPlugin: ValdevraPlugin = {
      manifest: {
        id: 'restricted-plugin',
        name: 'Restricted Plugin',
        version: '1.0.0',
        apiVersion: API_VERSION,
        author: 'Tester',
        description: 'Has hooks:read and media:read only',
        permissions: ['hooks:read', 'media:read'],
      },
      async onActivate(api) {
        apiFrozen = Object.isFrozen(api);
        mediaCount = (await api.media.list()).length;
        try {
          await api.storage.set('secret', '123');
        } catch (err) {
          caughtStorage = err;
        }
        try {
          await api.media.remove('media-1');
        } catch (err) {
          caughtMedia = err;
        }
      },
    };

    kernel.registerPlugin(restrictedPlugin);
    await kernel.boot();
    await kernel.activatePlugin('restricted-plugin');

    expect(apiFrozen).toBe(true);
    expect(mediaCount).toBeGreaterThan(0);
    expect(caughtStorage).toBeInstanceOf(ValdevraPermissionError);
    expect((caughtStorage as ValdevraPermissionError).requiredPermission).toBe('storage:write');
    expect(caughtMedia).toBeInstanceOf(ValdevraPermissionError);
    expect((caughtMedia as ValdevraPermissionError).requiredPermission).toBe('media:write');
  });

  it('rolls back partial registrations transactionally when onActivate throws halfway', async () => {
    const kernel = new ValdevraKernel({
      adapter: new MemoryDataAdapter(createSeedState()),
      disableBroadcast: true,
    });
    kernel.registerTheme(createDummyTheme('valdevra-core-theme'));

    const crashingPlugin: ValdevraPlugin = {
      manifest: {
        id: 'crashing-plugin',
        name: 'Crashing Plugin',
        version: '1.0.0',
        apiVersion: API_VERSION,
        author: 'Tester',
        description: 'Registers routes & hooks then throws',
        permissions: ['routes:admin', 'hooks:read', 'commands:register'],
      },
      onActivate(api) {
        api.routes.registerAdminRoute({
          id: 'r-1',
          path: '/admin/crash-1',
          title: 'Crash 1',
          Component: () => null,
        });
        api.commands.registerCommand({ id: 'crash-cmd', label: 'Crash', action: () => {} });
        throw new Error('Simulated crash');
      },
    };

    kernel.registerPlugin(crashingPlugin);
    await kernel.boot();
    const ok = await kernel.activatePlugin('crashing-plugin');

    expect(ok).toBe(false);
    expect(kernel.disposal.getCount('crashing-plugin')).toBe(0);
    expect(kernel.getSnapshot().adminRoutes.some((r) => r.path === '/admin/crash-1')).toBe(false);
    expect(kernel.getSnapshot().commands.some((c) => c.id === 'crash-cmd')).toBe(false);
  });

  it('disposes all plugin registrations automatically with zero leaks on deactivation', async () => {
    const kernel = new ValdevraKernel({
      adapter: new MemoryDataAdapter(createSeedState()),
      disableBroadcast: true,
    });
    kernel.registerTheme(createDummyTheme('valdevra-core-theme'));

    const leakyPlugin: ValdevraPlugin = {
      manifest: {
        id: 'leaky-plugin',
        name: 'Leaky Plugin',
        version: '1.0.0',
        apiVersion: API_VERSION,
        author: 'Tester',
        description: 'Omits onDeactivate cleanup',
        permissions: ['ui:menus', 'commands:register', 'services:register', 'hooks:read'],
      },
      onActivate(api) {
        api.ui.registerAdminMenuItem({
          id: 'leaky-menu',
          label: 'Leaky',
          path: '/admin/leaky',
          group: 'Extensions',
        });
        api.commands.registerCommand({ id: 'leaky-cmd', label: 'Leaky Cmd', action: () => {} });
        api.services.register('leaky:svc', { ping: () => 'pong' });
        api.hooks.addFilter('test:filter', (v) => `${v}-modified`);
      },
    };

    kernel.registerPlugin(leakyPlugin);
    await kernel.boot();
    await kernel.activatePlugin('leaky-plugin');
    expect(kernel.hooks.applyFilters('test:filter', 'base')).toBe('base-modified');

    await kernel.deactivatePlugin('leaky-plugin');
    expect(kernel.disposal.getCount('leaky-plugin')).toBe(0);
    expect(kernel.hooks.applyFilters('test:filter', 'base')).toBe('base');
    expect(kernel.getSnapshot().adminMenuItems.some((m) => m.id === 'leaky-menu')).toBe(false);
  });

  it('isolates throwing hook handlers and guards against infinite hook recursion', async () => {
    const kernel = new ValdevraKernel({
      adapter: new MemoryDataAdapter(createSeedState()),
      disableBroadcast: true,
    });
    kernel.registerTheme(createDummyTheme('valdevra-core-theme'));

    let pluginBRan = false;
    kernel.registerPlugin({
      manifest: {
        id: 'plugin-a',
        name: 'Plugin A',
        version: '1.0.0',
        apiVersion: API_VERSION,
        author: 'Tester',
        description: 'Throws in hook',
        permissions: ['hooks:read', 'hooks:write'],
      },
      onActivate(api) {
        api.hooks.addFilter('content:beforeSave', () => {
          throw new Error('Crash');
        }, 5);
        api.hooks.addAction('recursive:ping', async () => {
          await api.hooks.doAction('recursive:ping');
        });
      },
    });

    kernel.registerPlugin({
      manifest: {
        id: 'plugin-b',
        name: 'Plugin B',
        version: '1.0.0',
        apiVersion: API_VERSION,
        author: 'Tester',
        description: 'Healthy sibling handler',
        permissions: ['hooks:read'],
      },
      onActivate(api) {
        api.hooks.addFilter<string>('content:beforeSave', (val) => {
          pluginBRan = true;
          return `${val}:ok`;
        }, 10);
      },
    });

    await kernel.boot();
    await kernel.activatePlugin('plugin-a');
    await kernel.activatePlugin('plugin-b');

    expect(kernel.hooks.applyFilters('content:beforeSave', 'draft')).toBe('draft:ok');
    expect(pluginBRan).toBe(true);

    await kernel.hooks.doAction('recursive:ping');
    expect(kernel.getSnapshot().diagnostics.some((d) => d.message.includes('Max recursion depth'))).toBe(true);
  });

  it('self-heals missing plugins/theme and auto-promotes due scheduled entries on boot', async () => {
    const corrupted = createSeedState();
    corrupted.activeThemeId = 'deleted-theme';
    corrupted.enabledPlugins = ['ghost-plugin'];
    corrupted.entries.push({
      id: 'due-post',
      typeId: 'post',
      title: 'Scheduled Release',
      slug: '/posts/scheduled-release',
      status: 'scheduled',
      scheduledAt: '2025-01-01T00:00:00.000Z',
      authorId: 'user-superadmin',
      fields: {},
      blocks: [],
      i18n: {},
      revisions: [],
      createdAt: '2025-01-01T00:00:00.000Z',
      updatedAt: '2025-01-01T00:00:00.000Z',
    });

    const kernel = new ValdevraKernel({
      adapter: new MemoryDataAdapter(corrupted),
      disableBroadcast: true,
    });
    kernel.registerTheme(createDummyTheme('valdevra-core-theme'));
    await kernel.boot();

    const snap = kernel.getSnapshot();
    expect(snap.activeThemeId).toBe('valdevra-core-theme');
    expect(snap.enabledPlugins.includes('ghost-plugin')).toBe(false);
    expect((await kernel.getEntryById('due-post'))?.status).toBe('published');
  });

  it('sanitizes XSS payloads and validates SDK compliance contracts', () => {
    const cleaned = sanitizeHtml('<p onclick="alert(1)">Safe</p><script>evil()</script>');
    expect(cleaned).toContain('<p>Safe</p>');
    expect(cleaned).not.toContain('<script');
    expect(cleaned).not.toContain('onclick');
    expect(sanitizeUrl('javascript:alert(1)')).toBe('#');

    expect(checkThemeCompliance(createDummyTheme('valdevra-minimal')).valid).toBe(true);
    expect(
      checkPluginCompliance({
        manifest: {
          id: 'Bad_ID',
          name: 'X',
          version: 'bad',
          apiVersion: '9.0.0',
          author: 'Test',
          description: 'Broken',
          permissions: [],
        },
      } as unknown as ValdevraPlugin).valid
    ).toBe(false);
  });

  it('blocks nested XSS tags, SVG/srcdoc/slash vectors, entity-obfuscated URIs, and backslash redirects', () => {
    const nested = sanitizeHtml('<scr<script>ipt>alert(1)</script><svg onload="alert(1)"><circle /></svg>');
    expect(nested.toLowerCase()).not.toContain('script');
    expect(nested.toLowerCase()).not.toContain('<svg');
    expect(nested.toLowerCase()).not.toContain('onload');

    const slashAndSrcdoc = sanitizeHtml(
      '<img/onerror="alert(1)" src="/ok.png"><iframe srcdoc="<script>1</script>"></iframe>'
    );
    expect(slashAndSrcdoc.toLowerCase()).not.toContain('onerror');
    expect(slashAndSrcdoc.toLowerCase()).not.toContain('srcdoc');

    const entityLink = sanitizeHtml(
      '<a href="&#106;avascript:alert(1)">Bad</a><a href="java&#x09;script:alert(2)">Bad2</a><p style="width:expression(alert(1))">Text</p>'
    );
    expect(entityLink.toLowerCase()).not.toContain('avascript:');
    expect(entityLink.toLowerCase()).not.toContain('expression(');

    expect(sanitizeUrl('&#106;avascript:alert(1)')).toBe('#');
    expect(sanitizeUrl('java\nscript:alert(1)')).toBe('#');
    expect(sanitizeUrl('//evil.example/path')).toBe('#');
    expect(sanitizeUrl('/\\evil.example/path')).toBe('#');
    expect(sanitizeUrl('\\\\evil.example\\share')).toBe('#');
    expect(sanitizeUrl('/posts/release-notes?tab=overview')).toBe('/posts/release-notes?tab=overview');

    const payloadScan = scanPayloadSecurity({
      label: '<img/onerror=alert(1) src=x>',
      link: '&#106;avascript:alert(1)',
      svg: '<svg onload=alert(1)>',
    });
    expect(payloadScan.errors.length).toBeGreaterThanOrEqual(3);
  });

  it('detects declarative settings in generic defineValdevraPlugin<T> and confirms Nordic Slate WCAG AA contrast', () => {
    const audit = auditPluginSourceCode(
      `
        import { defineValdevraPlugin } from '@cmsvaldevra/sdk';
        const mySettingsConfig = { id: 'sample', title: 'Sample', schema: {}, defaults: {} };
        export default defineValdevraPlugin<MySettings>({
          manifest: { id: 'sample', name: 'Sample', version: '1.0.0', apiVersion: '1.0.0', author: 'QA', description: 'Test', permissions: ['settings:read', 'settings:write', 'hooks:read'] },
          settings: mySettingsConfig,
        });
      `,
      ['settings:read', 'settings:write', 'hooks:read']
    );
    expect(audit.missingPermissions).toEqual([]);
    expect(audit.unusedPermissions).toEqual([]);
    expect(audit.valid).toBe(true);

    const themeReport = auditThemeTokens(valdevraNordicSlateTokens);
    expect(themeReport.valid).toBe(true);
    expect(themeReport.score).toBe(100);
    expect(themeReport.grade).toBe('A');
  });

  it('enforces dynamic Core Pro maxPluginStorageQuotaKb in storage writes, migrations, api.storage.maxBytes, and diagnostics', async () => {
    const seed = createSeedState();
    seed.pluginSettings['valdevra-core-pro'] = {
      ...(seed.pluginSettings['valdevra-core-pro'] ?? {}),
      maxPluginStorageQuotaKb: 256,
    };
    const kernel = new ValdevraKernel({
      adapter: new MemoryDataAdapter(seed),
      disableBroadcast: true,
    });
    kernel.registerTheme(createDummyTheme('valdevra-core-theme'));

    let observedMaxBytes = 0;
    let diagStorageMaxBytes = 0;
    let writeErr: unknown = null;
    let migrateErr: unknown = null;
    const oversizedPayload = 'x'.repeat(270 * 1024);

    kernel.registerPlugin({
      manifest: {
        id: 'quota-probe-plugin',
        name: 'Quota Probe Plugin',
        version: '1.0.0',
        apiVersion: API_VERSION,
        author: 'QA',
        description: 'Tests dynamic Core Pro storage quota',
        permissions: ['storage:read', 'storage:write'],
      },
      async onActivate(api) {
        observedMaxBytes = api.storage.maxBytes;
        diagStorageMaxBytes = api.runtime.getDiagnostics().storageMaxBytes;
        await api.storage.set('small', 'ok');
        try {
          await api.storage.set('too-big', oversizedPayload);
        } catch (err) {
          writeErr = err;
        }
        try {
          await api.storage.migrate(2, () => ({ blob: oversizedPayload }));
        } catch (err) {
          migrateErr = err;
        }
      },
    });

    await kernel.boot();
    await kernel.activatePlugin('quota-probe-plugin');

    const expectedBytes = 256 * 1024;
    expect(observedMaxBytes).toBe(expectedBytes);
    expect(diagStorageMaxBytes).toBe(expectedBytes);
    expect(writeErr).toBeInstanceOf(ValdevraError);
    expect((writeErr as ValdevraError).code).toBe(VALDEVRA_ERROR_CODES.STORAGE_QUOTA_EXCEEDED);
    expect(migrateErr).toBeInstanceOf(ValdevraError);
    expect((migrateErr as ValdevraError).code).toBe(VALDEVRA_ERROR_CODES.STORAGE_QUOTA_EXCEEDED);
  });

  it('enforces maxPackageBytes and strict vs non-strict pre-install gates in verifyExtensionBeforeInstall', async () => {
    const starter = createStarterExternalPluginPackage({
      id: 'strict-gate-plugin',
      name: 'Strict Gate Plugin',
    });

    const oversizedReport = await verifyExtensionBeforeInstall({
      packageInput: starter,
      maxPackageBytes: 128,
    });
    expect(oversizedReport.valid).toBe(false);
    expect(oversizedReport.errors.some((e) => e.includes('exceeds the configured Core Pro limit'))).toBe(true);

    const pkgWithHttp = {
      ...starter,
      features: {
        ...starter.features,
        slot: {
          ...starter.features!.slot!,
          ctaUrl: 'http://insecure.example.com/guide',
        },
      },
    };
    const envelopeStarter = await signExtensionPackage(starter, 'test-secret-123', {
      publisherId: 'qa-publisher',
    });
    const envelopeHttp = await signExtensionPackage(pkgWithHttp, 'test-secret-123', {
      publisherId: 'qa-publisher',
    });

    const strictHttpReport = await verifyExtensionBeforeInstall({
      packageInput: pkgWithHttp,
      strict: true,
    });
    expect(strictHttpReport.valid).toBe(false);
    expect(strictHttpReport.errors.some((e) => e.includes('[Strict Pre-Install]'))).toBe(true);

    const strictMissingSecretReport = await verifyExtensionBeforeInstall({
      packageInput: starter,
      signatureEnvelope: envelopeStarter,
      strict: true,
    });
    expect(strictMissingSecretReport.valid).toBe(false);
    expect(strictMissingSecretReport.errors.some((e) => e.includes('no verification secret'))).toBe(true);

    const lenientReport = await verifyExtensionBeforeInstall({
      packageInput: pkgWithHttp,
      signatureEnvelope: envelopeHttp,
      strict: false,
    });
    expect(lenientReport.valid).toBe(true);
    expect(lenientReport.warnings.length).toBeGreaterThanOrEqual(2);
    expect(lenientReport.checks.find((c) => c.id === 'sandbox-dry-run')?.status).toBe('skipped');
  });

  it('honors Core Pro autoRollbackOnActivationError policy during importExternalPackage', async () => {
    const pkgA = createStarterExternalPluginPackage({
      id: 'rollback-on-plugin',
      name: 'Rollback On Plugin',
    });

    const seedRollbackOn = createSeedState();
    seedRollbackOn.pluginSettings['valdevra-core-pro'] = {
      ...(seedRollbackOn.pluginSettings['valdevra-core-pro'] ?? {}),
      autoRollbackOnActivationError: true,
    };
    const kernelOn = new ValdevraKernel({
      adapter: new MemoryDataAdapter(seedRollbackOn),
      disableBroadcast: true,
    });
    kernelOn.registerTheme(createDummyTheme('valdevra-core-theme'));
    await kernelOn.boot();

    vi.spyOn(kernelOn, 'activatePlugin').mockResolvedValueOnce(false);
    const failedImport = await kernelOn.importExternalPackage(pkgA, {
      expectedKind: 'plugin',
      autoActivate: true,
    });
    expect(failedImport.ok).toBe(false);
    expect(kernelOn.exportExternalPackage('plugin', 'rollback-on-plugin')).toBeNull();
    expect(kernelOn.getSnapshot().enabledPlugins).not.toContain('rollback-on-plugin');

    const pkgB = createStarterExternalPluginPackage({
      id: 'rollback-off-plugin',
      name: 'Rollback Off Plugin',
    });
    const seedRollbackOff = createSeedState();
    seedRollbackOff.pluginSettings['valdevra-core-pro'] = {
      ...(seedRollbackOff.pluginSettings['valdevra-core-pro'] ?? {}),
      autoRollbackOnActivationError: false,
    };
    const kernelOff = new ValdevraKernel({
      adapter: new MemoryDataAdapter(seedRollbackOff),
      disableBroadcast: true,
    });
    kernelOff.registerTheme(createDummyTheme('valdevra-core-theme'));
    await kernelOff.boot();

    vi.spyOn(kernelOff, 'activatePlugin').mockResolvedValueOnce(false);
    const softImport = await kernelOff.importExternalPackage(pkgB, {
      expectedKind: 'plugin',
      autoActivate: true,
    });
    expect(softImport.ok).toBe(true);
    if (softImport.ok) {
      expect(softImport.warnings.some((w) => w.includes('auto-rollback is disabled'))).toBe(true);
    }
    expect(kernelOff.exportExternalPackage('plugin', 'rollback-off-plugin')).not.toBeNull();
    expect(kernelOff.getSnapshot().enabledPlugins).not.toContain('rollback-off-plugin');
  });

  it('enforces Core Pro defaultContentStatus and enforceRevisionNotes in saveEntry', async () => {
    const seed = createSeedState();
    seed.pluginSettings['valdevra-core-pro'] = {
      ...(seed.pluginSettings['valdevra-core-pro'] ?? {}),
      defaultContentStatus: 'published',
      enforceRevisionNotes: true,
    };
    const kernel = new ValdevraKernel({
      adapter: new MemoryDataAdapter(seed),
      disableBroadcast: true,
    });
    kernel.registerTheme(createDummyTheme('valdevra-core-theme'));
    await kernel.boot();

    await expect(
      kernel.saveEntry({
        typeId: 'post',
        title: 'Missing Note Post',
        slug: '/posts/missing-note',
      })
    ).rejects.toThrow(/revision note/i);

    const saved = await kernel.saveEntry(
      {
        typeId: 'post',
        title: 'Auto Published Post',
        slug: '  /posts/auto-published  ',
      },
      'Initial governance note'
    );
    expect(saved.status).toBe('published');
    expect(saved.slug).toBe('/posts/auto-published');
    expect(saved.publishedAt).toBeTruthy();
  });

  it('rejects @valdevra/core imports in extension boundaries and exposes real slot names in JSON Schema', () => {
    expect(
      hasCoreBoundaryViolation(`import { createContainer } from '@valdevra/core';`)
    ).toBe(true);
    expect(
      hasCoreBoundaryViolation(`import type { Signal } from '@valdevra/types/signals';`)
    ).toBe(true);
    expect(
      hasCoreBoundaryViolation(`import { defineValdevraPlugin } from '@cmsvaldevra/sdk';`)
    ).toBe(false);

    const schema = buildExternalPluginPackageJsonSchema() as {
      $defs?: {
        slotFeature?: {
          properties?: {
            slotName?: { enum?: string[] };
          };
        };
      };
    };
    const slotEnum = schema.$defs?.slotFeature?.properties?.slotName?.enum ?? [];
    expect(slotEnum).toContain('frontend.head');
    expect(slotEnum).toContain('editor.toolbar');
    expect(slotEnum).not.toContain('frontend.hero');
    expect(slotEnum).not.toContain('admin.settings.tabs');
  });

  it('respects Core Pro enableCodeLineNumbers and enforceSlotIsolation via ValdevraSdkContext', async () => {
    const kernel = new ValdevraKernel({
      adapter: new MemoryDataAdapter(createSeedState()),
      disableBroadcast: true,
    });
    kernel.registerTheme(createDummyTheme('valdevra-core-theme'));
    kernel.registerPlugin(coreContentPlugin);
    await kernel.boot();
    await kernel.activatePlugin('valdevra-core-content');

    const codeBlockDef = kernel.getSnapshot().blocks.find((b) => b.type === 'code');
    expect(codeBlockDef).toBeDefined();
    const CodeRenderComp = codeBlockDef!.RenderComponent;

    const makeBridge = (overrides: Partial<ValdevraSdkBridge>): ValdevraSdkBridge => ({
      getSlotItems: () => [
        {
          id: 'slot-1',
          pluginId: 'sample-plugin',
          slotName: 'frontend.afterContent',
          priority: 10,
          Component: () => React.createElement('span', null, 'Slot content'),
        },
      ],
      disablePlugin: async () => {},
      can: () => true,
      reportError: () => {},
      enforceSlotIsolation: true,
      enableCodeLineNumbers: true,
      ...overrides,
    });

    const codeProps = {
      block: {
        id: 'blk-code-1',
        type: 'code',
        data: { language: 'ts', code: 'const a = 1;\nconst b = 2;' },
      },
      sanitizeHtml,
      sanitizeUrl,
    };

    const htmlWithLines = renderToStaticMarkup(
      React.createElement(
        ValdevraSdkContext.Provider,
        { value: makeBridge({ enableCodeLineNumbers: true }) },
        React.createElement(CodeRenderComp, codeProps)
      )
    );
    expect(htmlWithLines).toContain('data-line-numbers="true"');
    expect(htmlWithLines).toContain('>1<');
    expect(htmlWithLines).toContain('>2<');

    const htmlWithoutLines = renderToStaticMarkup(
      React.createElement(
        ValdevraSdkContext.Provider,
        { value: makeBridge({ enableCodeLineNumbers: false }) },
        React.createElement(CodeRenderComp, codeProps)
      )
    );
    expect(htmlWithoutLines).toContain('data-line-numbers="false"');
    expect(htmlWithoutLines).not.toContain('data-line-numbers="true"');

    const isolatedSlotHtml = renderToStaticMarkup(
      React.createElement(
        ValdevraSdkContext.Provider,
        { value: makeBridge({ enforceSlotIsolation: true }) },
        React.createElement(ValdevraSlot, {
          name: 'frontend.afterContent',
          context: { surface: 'frontend' },
        })
      )
    );
    expect(isolatedSlotHtml).toContain('data-slot-isolated="true"');
    expect(isolatedSlotHtml).toContain('[isolation:isolate]');

    const unisolatedSlotHtml = renderToStaticMarkup(
      React.createElement(
        ValdevraSdkContext.Provider,
        { value: makeBridge({ enforceSlotIsolation: false }) },
        React.createElement(ValdevraSlot, {
          name: 'frontend.afterContent',
          context: { surface: 'frontend' },
        })
      )
    );
    expect(unisolatedSlotHtml).toContain('data-slot-isolated="false"');
    expect(unisolatedSlotHtml).not.toContain('[isolation:isolate]');
  });
});
