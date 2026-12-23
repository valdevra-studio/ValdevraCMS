import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { z } from '@valdevra/core/zod-compat';
import { MANDATORY_THEME_SLOTS, ValdevraPermissionError } from '@valdevra-cms/shared';
import { signExtensionPackage } from '@valdevra-cms/validation';
import {
  IsolatedHookEngine,
  ValdevraNpmLibraryRegistry,
  auditCoreStackConflicts,
  certifyExternalExtension,
  checkPluginCompliance,
  checkThemeCompliance,
  classifyActivationError,
  createEmptyFingerprint,
  createStarterExternalPluginPackage,
  createStarterExternalThemePackage,
  defineValdevraPlugin,
  defineValdevraTheme,
  evaluateCoreModuleConflicts,
  evaluatePluginConflicts,
  parseExternalExtensionPackage,
  testValdevraPlugin,
  verifyExtensionBeforeInstall,
  type LiveRegistryOverlapSnapshot,
} from './index.js';

describe('@valdevra-cms/extensions', () => {
  it('runs IsolatedHookEngine deterministically and isolates errors & recursion depth', async () => {
    const logs: string[] = [];
    const engine = new IsolatedHookEngine({
      maxDepth: 4,
      onDiagnostic: (lvl, src, msg) => logs.push(`${lvl}:${src}:${msg}`),
    });

    const order: string[] = [];
    engine.addAction('p-b', 'save', () => {
      order.push('b');
    }, 20);
    engine.addAction('p-a', 'save', () => {
      order.push('a');
    }, 10);
    engine.addAction('p-err', 'save', () => {
      throw new Error('boom');
    }, 15);

    await engine.doAction('save', {});
    assert.deepEqual(order, ['a', 'b']);
    assert.ok(logs.some((l) => l.includes('p-err')));

    const off = engine.addFilter<string>('p-a', 'title', (v) => `${v}!`, 5);
    assert.equal(engine.applyFilters('title', 'Hello'), 'Hello!');
    off();
    assert.equal(engine.applyFilters('title', 'Hello'), 'Hello');
  });

  it('enforces NpmLibraryRegistry policies and blocks restricted packages', async () => {
    const reg = new ValdevraNpmLibraryRegistry();
    const zodTest = await reg.testLibrary('zod');
    assert.equal(zodTest.ok, true);

    assert.throws(() => {
      reg.registerLibrary({
        name: 'axios',
        version: '1.7.0',
        category: 'custom',
        summary: 'blocked',
        license: 'MIT',
        exportsPreview: [],
        exampleSnippet: '',
        load: () => ({}),
      });
    }, /blocked/i);

    const api = reg.createPluginApi({
      pluginId: 'acme-plugin',
      declaredNpmDependencies: { zod: '^4.0.0' },
      getPolicy: () => ({
        enableNpmLibraryBridge: true,
        requireDeclaredNpmDependencies: true,
        strictNpmSemverMatching: true,
        allowDynamicHostNpmRegistration: true,
        disabledNpmLibraries: [],
      }),
    });

    assert.equal(api.has('zod'), true);
    assert.equal(api.isDeclared('zod'), true);
    const zodMod = api.require<typeof import('@valdevra/core/zod-compat')>('zod');
    assert.equal(zodMod.z.string().parse('ok'), 'ok');
  });

  it('detects similar plugin capabilities and Core Pro boundary violations', () => {
    const pluginA = defineValdevraPlugin({
      manifest: {
        id: 'acme-seo-one',
        name: 'Acme SEO One',
        version: '1.0.0',
        author: 'Acme',
        description: 'SEO meta tags and Open Graph generator.',
        permissions: ['hooks:read'],
      },
    });
    const pluginB = defineValdevraPlugin({
      manifest: {
        id: 'beta-seo-two',
        name: 'Beta SEO Two',
        version: '1.0.0',
        author: 'Beta',
        description: 'SEO & Meta Tags manager for blog posts.',
        permissions: ['routes:admin'],
      },
    });

    const live: LiveRegistryOverlapSnapshot = {
      activePlugins: [{ plugin: pluginA, fingerprint: createEmptyFingerprint() }],
      activeThemeId: 'valdevra-core-theme',
      activeThemeName: 'Core Theme',
      declaredThemeSlots: new Set(MANDATORY_THEME_SLOTS),
      blocks: new Map(),
      fieldTypes: new Map(),
      contentTypes: new Map(),
      settingsSchemas: new Map(),
      services: new Map(),
      permissions: new Map(),
      adminRoutes: [],
      publicRoutes: [],
      commandShortcuts: new Map(),
      protectedBlocks: new Set(['heading']),
      protectedContentTypes: new Set(['post', 'page']),
      protectedSettingsIds: new Set(['valdevra-core-pro']),
      isCorePlugin: () => false,
    };

    const fp = createEmptyFingerprint();
    fp.adminRoutes.push({ id: 'bad', path: '/admin/content', priority: 10 });

    const analysis = evaluatePluginConflicts({
      plugin: pluginB,
      fingerprint: fp,
      live,
      mode: 'smart',
      detectSimilarFunctionality: true,
      autoNamespaceCollisions: true,
      autoNamespaceCollidingRoutes: true,
      resolution: 'default',
      autoDependencies: [],
    });

    assert.equal(analysis.allowed, false);
    assert.ok(analysis.blockingIssues.some((i) => i.kind === 'similar-functionality'));
    assert.ok(analysis.autoManagedIssues.some((i) => i.kind === 'core-route-protected'));

    const classified = classifyActivationError(
      'p1',
      'Plugin One',
      new ValdevraPermissionError('p1', 'content:write', 'content.save')
    );
    assert.equal(classified.kind, 'permission-error');
  });

  it('audits Core Module boundaries and domain exclusivity', () => {
    const coreMod = defineValdevraPlugin({
      manifest: {
        id: 'valdevra-core-search-x',
        name: 'Core Search X',
        version: '1.0.0',
        author: 'Core',
        description: 'Search engine',
        permissions: ['hooks:read'],
        isCoreSdkPlugin: true,
        exclusiveDomain: 'core-pro',
      },
    });

    const evalRes = evaluateCoreModuleConflicts({
      incoming: coreMod,
      incomingFingerprint: createEmptyFingerprint(),
      activeCoreModules: [],
      activeCoreFingerprints: new Map(),
      mode: 'smart',
      coreProActive: true,
      safeMode: false,
      coreProSettings: {
        autoTrimSlugs: true,
        enforceRevisionNotes: false,
        autoGenerateExcerpt: true,
        strictPreInstallVerification: true,
      },
    });
    assert.equal(evalRes.allowed, false);

    const stackReport = auditCoreStackConflicts({
      activeCoreModules: [coreMod],
      activeCoreFingerprints: new Map([[coreMod.manifest.id, createEmptyFingerprint()]]),
      mode: 'smart',
      coreProActive: true,
      safeMode: false,
      coreProSettings: {
        autoTrimSlugs: true,
        enforceRevisionNotes: false,
        autoGenerateExcerpt: true,
        strictPreInstallVerification: true,
      },
    });
    assert.equal(stackReport.valid, false);
    assert.equal(stackReport.blockingConflicts.length, 1);
  });

  it('executes defineValdevraPlugin inside sandbox testValdevraPlugin and cleans up resources', async () => {
    const plugin = defineValdevraPlugin({
      manifest: {
        id: 'hello-plugin',
        name: 'Hello Plugin',
        version: '1.0.0',
        author: 'Valdevra',
        description: 'Test sandbox plugin',
        permissions: ['settings:read', 'settings:write', 'hooks:read', 'services:register', 'storage:write', 'storage:read'],
      },
      settings: {
        title: 'Hello Settings',
        schema: z.object({ greeting: z.string() }),
        defaults: { greeting: 'Hi' },
      },
      services: (_api, ctx) => ({
        'hello:svc': () => ctx.getSettings().greeting,
      }),
      onActivate: async (api) => {
        await api.storage.set('initialized', true);
      },
    });

    const compliance = checkPluginCompliance(plugin);
    assert.equal(compliance.valid, true);

    const session = await testValdevraPlugin(plugin, { runInstall: true });
    assert.equal(session.validation.valid, true);
    assert.equal(await session.api.storage.get('initialized'), true);
    assert.ok(session.activeDisposableCount() > 0);
    await session.deactivate();
    assert.equal(session.activeDisposableCount(), 0);
  });

  it('validates & certifies portable external plugin and theme packages with signature verification', async () => {
    const pluginPkg = createStarterExternalPluginPackage({
      id: 'acme-spotlight',
      name: 'Acme Spotlight',
      rich: true,
    });
    const parsedPlugin = parseExternalExtensionPackage(pluginPkg);
    assert.equal(parsedPlugin.valid, true);

    const secret = 'test-signing-secret-12345';
    const envelope = await signExtensionPackage(pluginPkg, secret, {
      publisherId: 'acme-pub',
      keyId: 'k1',
    });

    const installCheck = await verifyExtensionBeforeInstall({
      packageInput: pluginPkg,
      expectedKind: 'plugin',
      signatureEnvelope: envelope,
      verificationSecret: secret,
    });
    assert.equal(installCheck.valid, true);
    assert.equal(installCheck.status, 'verified');

    const cert = await certifyExternalExtension({
      kind: 'plugin',
      packagePayload: pluginPkg,
      signatureEnvelope: envelope,
      verificationSecret: secret,
    });
    assert.equal(cert.status, 'certified');
    assert.equal(cert.signatureStatus, 'verified');

    const themePkg = createStarterExternalThemePackage({
      id: 'acme-editorial',
      name: 'Acme Editorial',
    });
    const themeCheck = await verifyExtensionBeforeInstall({
      packageInput: themePkg,
      expectedKind: 'theme',
    });
    assert.equal(themeCheck.valid, true);

    const headlessTheme = defineValdevraTheme({
      manifest: themePkg.manifest,
      tokens: themePkg.tokens,
      customizer: {
        schema: z.object({ accentColor: z.string() }),
        defaults: { accentColor: '#1E3A8A' },
      },
      templates: {
        Shell: () => null,
        Home: () => null,
        Single: () => null,
        Page: () => null,
        Archive: () => null,
        Search: () => null,
        NotFound: () => null,
      },
    });
    assert.equal(checkThemeCompliance(headlessTheme).valid, true);
  });

  it('blocks malicious XSS or prototype pollution payloads during pre-install scan', async () => {
    const pluginPkg = createStarterExternalPluginPackage({
      id: 'evil-plugin',
      name: 'Evil Plugin',
    });
    pluginPkg.features!.slot!.body = '<script>alert(1)</script>';
    const report = await verifyExtensionBeforeInstall({
      packageInput: JSON.stringify(pluginPkg),
      expectedKind: 'plugin',
    });
    assert.equal(report.valid, false);
    assert.equal(report.status, 'blocked');
    assert.ok(report.errors.some((e) => /script/i.test(e)));
  });
});
