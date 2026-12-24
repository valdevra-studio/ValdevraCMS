import React, { useMemo, useState } from 'react';
import { motion } from '@/src/valdevra/motionReact';
import {
  BookOpen,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Download,
  FileCode2,
  FolderTree,
  PackagePlus,
  Palette,
  Play,
  Puzzle,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  XCircle,
} from '@/src/valdevra/iconsReact';
import {
  API_VERSION,
  MANDATORY_THEME_SLOTS,
  PluginManifestSchema,
  STANDARD_CSS_TOKENS,
  STANDARD_PLUGIN_API_DOCS,
  STANDARD_PLUGIN_STRUCTURE,
  STANDARD_SDK_REFERENCE,
  STANDARD_THEME_PROPS_DOCS,
  STANDARD_THEME_STRUCTURE,
  ThemeBlockRenderer,
  ThemeManifestSchema,
  VALDEVRA_SDK_TYPE_CONTRACTS,
  ValdevraSlot,
  buildCatalogRegistrationSnippet,
  buildCompleteSdkHandbookMarkdown,
  buildExternalBuilderPromptMarkdown,
  buildExternalPluginPackageJsonSchema,
  buildExternalThemePackageJsonSchema,
  buildFolderStructureSpecMarkdown,
  buildPluginIntegrationGuideMarkdown,
  buildSingleFileExternalPluginSnippet,
  buildSingleFileExternalThemeSnippet,
  buildThemeIntegrationGuideMarkdown,
  buildThemeSlotContext,
  computePackageIntegrity,
  createStarterExternalPluginPackage,
  createStarterExternalThemePackage,
  createZipArchive,
  defineThemeCustomizer,
  defineThemeManifest,
  defineValdevraPlugin,
  defineValdevraTheme,
  formatExtensionBundleAsText,
  generateStarterPluginFiles,
  generateStarterThemeFiles,
  getLocalizedContent,
  isSemVerCompatible,
  resolvePluginStarterPermissions,
  validateExternalPlugin,
  validateExternalTheme,
  type ValdevraThemeShellProps,
  type ValdevraThemeTemplateProps,
} from '@cmsvaldevra/sdk';
import { z } from '@/src/valdevra/zodCompat';
import { navigateWithValdevra } from '@/src/core/navigation';
import { cmsRoutes } from '@/src/core/routes';
import { useValdevraStore } from '@/src/core/store';
import type { WorkspaceExtensionDiscoveryReport } from '@/src/core/discovery';
import { ExternalFolderValidatorCard } from './developer-api/ExternalFolderValidatorCard';
import { PermissionAuditorCard } from './developer-api/PermissionAuditorCard';
import { ReleaseCertificationCard } from './developer-api/ReleaseCertificationCard';
import { SdkPlaygroundCard } from './developer-api/SdkPlaygroundCard';
import { SdkReferenceToolsCard } from './developer-api/SdkReferenceToolsCard';
import { ThemeTokenAuditorCard } from './developer-api/ThemeTokenAuditorCard';
import { ExtensionComplianceNotice } from './ExtensionComplianceNotice';

export type DeveloperApiTab =
  | 'builder'
  | 'plugin-api'
  | 'theme-api'
  | 'structure'
  | 'sdk-types'
  | 'validator';

interface DeveloperApiViewProps {
  initialTab?: DeveloperApiTab;
}

const SAMPLE_PLUGIN_MANIFEST_JSON = JSON.stringify(
  {
    id: 'acme-billing-sync',
    name: 'Acme Billing Sync',
    version: '1.0.0',
    apiVersion: API_VERSION,
    author: 'Acme Engineering',
    description: 'Syncs editorial memberships cleanly via @cmsvaldevra/sdk.',
    permissions: ['ui:slots', 'settings:read', 'settings:write', 'hooks:read'],
  },
  null,
  2
);

const SAMPLE_THEME_MANIFEST_JSON = JSON.stringify(
  {
    id: 'acme-studio-theme',
    name: 'Acme Studio Theme',
    version: '1.0.0',
    apiVersion: API_VERSION,
    author: 'Acme Design',
    description: 'High-contrast editorial theme implementing all 6 standard slot zones.',
    supports: {
      darkMode: true,
      menus: ['primary', 'footer'],
      widgetAreas: [...STANDARD_SDK_REFERENCE.slots.frontend],
    },
  },
  null,
  2
);

const FOLDER_TREE_ASCII = `ValdevraCMS Pro Extension Architecture
├── src/plugins/<plugin-id>/
│   ├── manifest.ts          # Required: definePluginManifest({ id, name, version, permissions })
│   ├── types.ts             # Optional: shared plugin interfaces & service constants
│   ├── settings.ts          # Optional: definePluginSettings({ id, title, schema, defaults })
│   ├── services.ts          # Optional: typed api.services business logic
│   ├── hooks.ts             # Optional: action/filter lifecycle hook bindings
│   ├── components/          # Optional: ValdevraSlot widgets, blocks, and admin routes
│   ├── assets/              # Optional: self-contained static assets, SVG & styles
│   ├── locales/             # Optional: i18n JSON/TS translation dictionaries
│   ├── package.valdevra.json  # Optional: portable external installer bundle
│   ├── index.tsx            # Required: export default defineValdevraPlugin({ ... })
│   └── README.md            # Optional: permissions, hooks & lifecycle documentation
│
└── src/themes/<theme-id>/
    ├── manifest.ts          # Required: defineThemeManifest({ id, name, supports })
    ├── tokens.ts            # Required: scoped --valdevra-* design tokens
    ├── customizer.ts        # Required: defineThemeCustomizer({ schema, defaults })
    ├── components/          # Optional: modular header, footer, and entry card partials
    ├── templates/           # Required: Shell, Home, Single, Page, Archive, Search, NotFound
    ├── assets/              # Optional: theme stylesheets, fonts, and media assets
    ├── locales/             # Optional: theme i18n dictionaries
    ├── index.tsx            # Required: export default defineValdevraTheme({ ... })
    └── README.md            # Optional: slots, tokens & catalog registration guide`;

const RUNTIME_BRIDGE_SNIPPET = `// External Browser Script Integration (Zero Core Modifications)
// Available globally at runtime on window.ValdevraCMS once ValdevraCMS Pro boots:

const sdk = window.ValdevraCMS;
if (sdk) {
  const customPlugin = sdk.defineValdevraPlugin({
    manifest: {
      id: 'external-runtime-addon',
      name: 'External Runtime Addon',
      version: '1.0.0',
      author: 'External Partner',
      description: 'Loaded dynamically at runtime via window.ValdevraCMS.',
      permissions: ['commands:register', 'ui:notify'],
    },
    commands: (api) => [
      {
        id: 'ext-ping',
        label: 'External Addon: Ping',
        group: 'Extensions',
        action: () => api.ui.notify({ title: 'External Plugin Active', variant: 'success' }),
      },
    ],
  });

  await sdk.registerExternalPlugin(customPlugin, {
    category: 'External',
    tags: ['external', 'runtime'],
    autoAddToAccount: true,
    autoActivate: true,
  });
}`;

const THEME_TEMPLATE_SNIPPET = `import {
  ThemeBlockRenderer,
  ValdevraSlot,
  buildThemeSlotContext,
  getLocalizedContent,
  type ValdevraThemeShellProps,
  type ValdevraThemeTemplateProps,
} from '@cmsvaldevra/sdk';

export function Shell(props: ValdevraThemeShellProps) {
  const slotCtx = buildThemeSlotContext(props);
  return (
    <div style={{ backgroundColor: 'var(--valdevra-bg)', color: 'var(--valdevra-text)' }}>
      <ValdevraSlot name="frontend.head" context={slotCtx} />
      <header style={{ borderBottom: '1px solid var(--valdevra-border)' }}>
        <ValdevraSlot name="frontend.header" context={slotCtx} />
      </header>
      <main style={{ maxWidth: 'var(--valdevra-container-max)', margin: '0 auto' }}>
        <ValdevraSlot name="frontend.beforeContent" context={slotCtx} />
        {props.children}
        <aside>
          <ValdevraSlot name="frontend.sidebar" context={slotCtx} />
        </aside>
        <ValdevraSlot name="frontend.afterContent" context={slotCtx} />
      </main>
      <footer style={{ borderTop: '1px solid var(--valdevra-border)' }}>
        <ValdevraSlot name="frontend.footer" context={slotCtx} />
      </footer>
    </div>
  );
}

export function Single(props: ValdevraThemeTemplateProps) {
  const entry = props.entry ?? props.entries[0];
  const localized = entry ? getLocalizedContent(entry, props.locale) : null;
  return (
    <article>
      <h1>{localized?.title}</h1>
      {localized ? (
        <ThemeBlockRenderer
          blocks={localized.blocks}
          definitions={props.blocks}
          sanitizeHtml={props.sanitizeHtml}
          sanitizeUrl={props.sanitizeUrl}
        />
      ) : null}
    </article>
  );
}`;

export function DeveloperApiView({ initialTab = 'builder' }: DeveloperApiViewProps) {
  const { kernel, snapshot, activeProjectId } = useValdevraStore();
  const [prevInitialTab, setPrevInitialTab] = useState<DeveloperApiTab>(initialTab);
  const [activeTab, setActiveTab] = useState<DeveloperApiTab>(initialTab);

  // Scaffold Builder State
  const [targetKind, setTargetKind] = useState<'plugin' | 'theme'>('plugin');
  const [extId, setExtId] = useState('valdevra-external-addon');
  const [extName, setExtName] = useState('External Custom Addon');
  const [extAuthor, setExtAuthor] = useState('External Developer');
  const [extVersion, setExtVersion] = useState('1.0.0');
  const [extDescription, setExtDescription] = useState(
    'Custom extension crafted with the official @cmsvaldevra/sdk standard structure.'
  );

  // Plugin Feature Toggles
  const [includeSettings, setIncludeSettings] = useState(true);
  const [includeSlot, setIncludeSlot] = useState(true);
  const [includeAdminRoute, setIncludeAdminRoute] = useState(true);
  const [includeBlock, setIncludeBlock] = useState(false);
  const [includeService, setIncludeService] = useState(false);
  const [includeHooks, setIncludeHooks] = useState(false);
  const [includeTypes, setIncludeTypes] = useState(true);
  const [includeReadme, setIncludeReadme] = useState(true);
  const [includeAssets, setIncludeAssets] = useState(false);
  const [includeLocales, setIncludeLocales] = useState(false);

  // Theme Feature Toggles
  const [themeDarkMode, setThemeDarkMode] = useState(false);
  const [themePartials, setThemePartials] = useState(true);
  const [themeReadme, setThemeReadme] = useState(true);

  // File Explorer & Copy State
  const [selectedFileIndex, setSelectedFileIndex] = useState(0);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Plugin API Search State
  const [apiSearch, setApiSearch] = useState('');

  // Local Extension Auto-Discovery State
  const [discoveryTick, setDiscoveryTick] = useState(0);
  const [discoveryLoading, setDiscoveryLoading] = useState(false);
  const [discoveryError, setDiscoveryError] = useState<string | null>(null);

  // Live Catalog Compliance Audit State
  const [auditReport, setAuditReport] = useState<ReturnType<
    NonNullable<typeof kernel>['runCatalogComplianceAudit']
  > | null>(null);

  // Manifest Validator & Package Importer State
  const [validatorKind, setValidatorKind] = useState<'plugin' | 'theme'>('plugin');
  const [manifestJson, setManifestJson] = useState(SAMPLE_PLUGIN_MANIFEST_JSON);
  const [validationResult, setValidationResult] = useState<{
    valid: boolean;
    issues: string[];
    summary: string;
  } | null>(null);
  const [packageJsonInput, setPackageJsonInput] = useState(() =>
    JSON.stringify(
      createStarterExternalPluginPackage({
        id: 'acme-notice-banner',
        name: 'Acme Notice Banner',
        author: 'External Partner',
      }),
      null,
      2
    )
  );
  const [importAutoActivate, setImportAutoActivate] = useState(true);
  const [importStatus, setImportStatus] = useState<{
    ok: boolean;
    message: string;
    details: string[];
  } | null>(null);

  if (initialTab !== prevInitialTab) {
    setPrevInitialTab(initialTab);
    setActiveTab(initialTab);
  }

  const buildLocalDiscoveryReport = (): WorkspaceExtensionDiscoveryReport | null => {
    if (!kernel) return null;
    const semverRe = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
    const seenIds = new Set<string>();
    const duplicateIds: string[] = [];

    const plugins = kernel.getPluginCatalog().map((entry) => {
      const m = entry.plugin.manifest;
      const contract = validateExternalPlugin(entry.plugin);
      const isDuplicate = seenIds.has(m.id);
      if (isDuplicate) duplicateIds.push(m.id);
      seenIds.add(m.id);
      const semverValid = semverRe.test(m.version);
      const apiCompatible = isSemVerCompatible(m.apiVersion, API_VERSION);
      const issues = [...contract.errors];
      if (!semverValid) issues.push(`Invalid SemVer "${m.version}".`);
      if (!apiCompatible) issues.push(`Incompatible apiVersion "${m.apiVersion}" (host ${API_VERSION}).`);
      return {
        kind: 'plugin' as const,
        folderName: m.id,
        id: m.id,
        name: m.name,
        version: m.version,
        apiVersion: m.apiVersion,
        compliant: contract.valid && semverValid && apiCompatible && !isDuplicate,
        isolated: true,
        siblingIsolated: true,
        apiCompatible,
        semverValid,
        hasDefaultExport: true,
        folderIdMatchesManifest: true,
        hasAssetsDir: false,
        hasLocalesDir: false,
        duplicateId: isDuplicate,
        missingRequiredFiles: [],
        presentOptionalFiles: entry.settingsConfig ? ['settings.ts'] : [],
        boundaryViolations: [],
        siblingViolations: [],
        issues,
      };
    });

    const themes = kernel.getThemeCatalog().map((entry) => {
      const m = entry.theme.manifest;
      const contract = validateExternalTheme(entry.theme);
      const isDuplicate = seenIds.has(m.id);
      if (isDuplicate) duplicateIds.push(m.id);
      seenIds.add(m.id);
      const semverValid = semverRe.test(m.version);
      const apiCompatible = isSemVerCompatible(m.apiVersion, API_VERSION);
      const issues = [...contract.errors];
      if (!semverValid) issues.push(`Invalid SemVer "${m.version}".`);
      if (!apiCompatible) issues.push(`Incompatible apiVersion "${m.apiVersion}" (host ${API_VERSION}).`);
      return {
        kind: 'theme' as const,
        folderName: m.id,
        id: m.id,
        name: m.name,
        version: m.version,
        apiVersion: m.apiVersion,
        compliant: contract.valid && semverValid && apiCompatible && !isDuplicate,
        isolated: true,
        siblingIsolated: true,
        apiCompatible,
        semverValid,
        hasDefaultExport: true,
        folderIdMatchesManifest: true,
        hasAssetsDir: false,
        hasLocalesDir: false,
        duplicateId: isDuplicate,
        missingRequiredFiles: [],
        presentOptionalFiles: ['tokens.ts', 'customizer.ts'],
        boundaryViolations: [],
        siblingViolations: [],
        issues,
      };
    });

    return {
      apiVersion: API_VERSION,
      scannedAt: new Date().toISOString(),
      plugins,
      themes,
      duplicateIds: Array.from(new Set(duplicateIds)),
      summary: {
        totalPlugins: plugins.length,
        compliantPlugins: plugins.filter((p) => p.compliant).length,
        totalThemes: themes.length,
        compliantThemes: themes.filter((t) => t.compliant).length,
        duplicateIdCount: duplicateIds.length,
      },
    };
  };

  const discoveryReport = useMemo<WorkspaceExtensionDiscoveryReport | null>(() => {
    if (activeTab !== 'structure' || !kernel) return null;
    void discoveryTick;
    void snapshot?.revision;
    return buildLocalDiscoveryReport();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, kernel, snapshot?.revision, discoveryTick]);

  const runWorkspaceDiscovery = async () => {
    setDiscoveryLoading(true);
    setDiscoveryError(null);
    try {
      if (!kernel) {
        throw new Error('CMS kernel is still booting.');
      }
      setDiscoveryTick((n) => n + 1);
    } catch (err) {
      setDiscoveryError(err instanceof Error ? err.message : 'Unable to audit registered extensions');
    } finally {
      setDiscoveryLoading(false);
    }
  };

  const copyToClipboard = (key: string, text: string) => {
    const fallbackCopy = () => {
      if (typeof document === 'undefined') return;
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand('copy');
      } catch {
        // Clipboard unavailable in restricted sandbox
      }
      document.body.removeChild(textarea);
    };

    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).catch(fallbackCopy);
    } else {
      fallbackCopy();
    }
    setCopiedKey(key);
    setTimeout(() => {
      setCopiedKey((current) => (current === key ? null : current));
    }, 1800);
  };

  const generatedFiles = useMemo(() => {
    if (targetKind === 'plugin') {
      const files = generateStarterPluginFiles({
        id: extId,
        name: extName,
        author: extAuthor,
        version: extVersion,
        description: extDescription,
        includeSettings,
        includeSlot,
        includeAdminRoute,
        includeBlock,
        includeService,
        includeHooks,
        includeTypes,
        includeReadme,
        includeAssets,
        includeLocales,
      });
      return [
        ...files,
        {
          path: 'Portable Package (.valdevra.json)',
          content: JSON.stringify(
            createStarterExternalPluginPackage({
              id: extId,
              name: extName,
              author: extAuthor,
              version: extVersion,
              description: extDescription,
            }),
            null,
            2
          ),
        },
        {
          path: 'Single-File External Drop-In (.tsx)',
          content: buildSingleFileExternalPluginSnippet({
            id: extId,
            name: extName,
            author: extAuthor,
            version: extVersion,
            description: extDescription,
            includeSettings,
            includeSlot,
            includeAdminRoute,
            includeBlock,
            includeService,
            includeHooks,
          }),
        },
        {
          path: 'Catalog Registration (pluginsCatalog.tsx)',
          content: buildCatalogRegistrationSnippet('plugin', { id: extId, name: extName }),
        },
      ];
    }

    const files = generateStarterThemeFiles({
      id: extId,
      name: extName,
      author: extAuthor,
      version: extVersion,
      description: extDescription,
      darkMode: themeDarkMode,
      includePartials: themePartials,
      includeReadme: themeReadme,
      includeAssets,
      includeLocales,
    });
    return [
      ...files,
      {
        path: 'Portable Package (.valdevra.json)',
        content: JSON.stringify(
          createStarterExternalThemePackage({
            id: extId,
            name: extName,
            author: extAuthor,
            version: extVersion,
            description: extDescription,
            darkMode: themeDarkMode,
          }),
          null,
          2
        ),
      },
      {
        path: 'Single-File External Theme (.tsx)',
        content: buildSingleFileExternalThemeSnippet({
          id: extId,
          name: extName,
          author: extAuthor,
          version: extVersion,
          description: extDescription,
          darkMode: themeDarkMode,
        }),
      },
      {
        path: 'Catalog Registration (themesCatalog.tsx)',
        content: buildCatalogRegistrationSnippet('theme', { id: extId, name: extName }),
      },
    ];
  }, [
    extAuthor,
    extDescription,
    extId,
    extName,
    extVersion,
    includeAdminRoute,
    includeAssets,
    includeBlock,
    includeHooks,
    includeLocales,
    includeReadme,
    includeService,
    includeSettings,
    includeSlot,
    includeTypes,
    targetKind,
    themeDarkMode,
    themePartials,
    themeReadme,
  ]);

  const computedPermissions = useMemo(
    () =>
      resolvePluginStarterPermissions({
        id: extId,
        name: extName,
        includeSettings,
        includeSlot,
        includeAdminRoute,
        includeBlock,
        includeService,
        includeHooks,
      }),
    [extId, extName, includeAdminRoute, includeBlock, includeHooks, includeService, includeSettings, includeSlot]
  );

  const safeFileIndex = Math.min(selectedFileIndex, Math.max(0, generatedFiles.length - 1));
  const activeFile = generatedFiles[safeFileIndex];

  const fullBundleText = useMemo(
    () => formatExtensionBundleAsText(generatedFiles),
    [generatedFiles]
  );

  const sdkHandbookMarkdown = useMemo(() => buildCompleteSdkHandbookMarkdown(), []);

  const downloadStarterKit = async () => {
    if (typeof window === 'undefined') return;
    const slug =
      extId
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'valdevra-extension';
    const rootFolder = targetKind === 'plugin' ? `src/plugins/${slug}` : `src/themes/${slug}`;
    const canonicalFiles = generatedFiles.filter((f) => f.path.startsWith('src/'));
    const pkgObj =
      targetKind === 'plugin'
        ? createStarterExternalPluginPackage({
            id: slug,
            name: extName,
            author: extAuthor,
            version: extVersion,
            description: extDescription,
            rich: true,
          })
        : createStarterExternalThemePackage({
            id: slug,
            name: extName,
            author: extAuthor,
            version: extVersion,
            description: extDescription,
            darkMode: themeDarkMode,
          });
    const schemaObj =
      targetKind === 'plugin'
        ? buildExternalPluginPackageJsonSchema()
        : buildExternalThemePackageJsonSchema();
    const extraPluginTestFiles =
      targetKind === 'plugin'
        ? [
            {
              path: `${rootFolder}/plugin.test.ts`,
              content: `import test from 'node:test';
import assert from 'node:assert/strict';
import { testValdevraPlugin } from '@cmsvaldevra/sdk';
import plugin from './index';

test('${slug} activates, updates, and disposes cleanly', async () => {
  const session = await testValdevraPlugin(plugin, { runInstall: true });
  assert.equal(session.validation.valid, true, session.validation.errors.join('; '));
  await session.runUpdate('1.0.0');
  const disposed = await session.deactivate();
  assert.ok(disposed >= 0);
});
`,
            },
          ]
        : [];
    const packageIntegrity = await computePackageIntegrity(pkgObj);
    const zipBytes = createZipArchive([
      ...canonicalFiles.map((f) => ({ path: f.path, content: f.content })),
      {
        path: `${rootFolder}/package.valdevra.json`,
        content: JSON.stringify({ $schema: './package.schema.json', ...pkgObj }, null, 2),
      },
      {
        path: `${rootFolder}/package.schema.json`,
        content: JSON.stringify(schemaObj, null, 2),
      },
      {
        path: `${rootFolder}/integrity.json`,
        content: JSON.stringify(
          {
            packageId: slug,
            kind: targetKind,
            apiVersion: API_VERSION,
            algorithm: packageIntegrity.startsWith('sha256-') ? 'SHA-256' : 'FNV-1a',
            digest: packageIntegrity,
            target: 'package.valdevra.json',
            generatedAt: new Date().toISOString(),
          },
          null,
          2
        ),
      },
      { path: `${rootFolder}/valdevra-sdk.d.ts`, content: VALDEVRA_SDK_TYPE_CONTRACTS },
      ...extraPluginTestFiles,
    ]);
    const zipCopy = new Uint8Array(zipBytes.byteLength);
    zipCopy.set(zipBytes);
    const blob = new Blob([zipCopy], { type: 'application/zip' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${slug}-sdk-v${API_VERSION}.zip`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const downloadTypeDefinitions = () => {
    if (typeof window === 'undefined') return;
    const blob = new Blob([VALDEVRA_SDK_TYPE_CONTRACTS], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `valdevra-sdk-v${API_VERSION}.d.ts`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const downloadPortablePackage = () => {
    if (typeof window === 'undefined') return;
    const slug =
      extId
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, '-') || 'valdevra-extension';
    const pkgObj =
      targetKind === 'plugin'
        ? createStarterExternalPluginPackage({
            id: extId,
            name: extName,
            author: extAuthor,
            version: extVersion,
            description: extDescription,
          })
        : createStarterExternalThemePackage({
            id: extId,
            name: extName,
            author: extAuthor,
            version: extVersion,
            description: extDescription,
            darkMode: themeDarkMode,
          });
    const blob = new Blob([JSON.stringify(pkgObj, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${slug}.valdevra.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const normalizeKebab = (val: string, fallback: string) =>
    val
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '') || fallback;

  const handleTestLivePlugin = async () => {
    if (!kernel) return;
    const cleanId = normalizeKebab(extId, 'valdevra-external-addon');
    const cleanName = extName.trim() || 'External Custom Addon';

    const dynamicPlugin = defineValdevraPlugin({
      manifest: {
        id: cleanId,
        name: cleanName,
        version: /^\d+\.\d+\.\d+/.test(extVersion.trim()) ? extVersion.trim() : '1.0.0',
        author: extAuthor.trim() || 'External Developer',
        description: extDescription.trim() || 'Tested live via Developer API Sandbox.',
        permissions: computedPermissions,
      },
      ...(includeSettings
        ? {
            settings: {
              title: `${cleanName} Settings`,
              schema: z.object({
                enabledBadge: z.boolean(),
                badgeText: z.string().min(1).max(60),
              }),
              defaults: {
                enabledBadge: true,
                badgeText: `${cleanName} Active`,
              },
            },
          }
        : {}),
      commands: () =>
        includeAdminRoute
          ? [
              {
                id: `test-${cleanId}`,
                label: `${cleanName}: Ping Sandbox Command`,
                group: 'Extensions',
                action: () =>
                  kernel.notify({
                    title: cleanName,
                    description: 'External sandbox executed cleanly.',
                    variant: 'success',
                  }),
              },
            ]
          : [],
    });

    const contract = validateExternalPlugin(dynamicPlugin);
    if (!contract.valid) {
      kernel.notify({
        title: 'Contract Validation Failed',
        description: contract.errors[0],
        variant: 'error',
      });
      return;
    }

    await kernel.registerExternalPlugin(dynamicPlugin, {
      category: 'External',
      tags: ['external', 'sandbox'],
      autoAddToAccount: true,
      autoActivate: true,
    });
  };

  const handleTestLiveTheme = async () => {
    if (!kernel) return;
    const cleanId = normalizeKebab(extId, 'valdevra-external-theme');
    const cleanName = extName.trim() || 'External Studio Theme';
    const isDark = themeDarkMode;

    const ShellComp = (props: ValdevraThemeShellProps) => {
      const slotCtx = buildThemeSlotContext(props);
      return (
        <div style={{ backgroundColor: 'var(--valdevra-bg)', color: 'var(--valdevra-text)' }}>
          <ValdevraSlot name="frontend.head" context={slotCtx} />
          <header className="border-b px-6 py-4" style={{ borderColor: 'var(--valdevra-border)' }}>
            <div className="mx-auto flex items-center justify-between" style={{ maxWidth: 'var(--valdevra-container-max)' }}>
              <button type="button" onClick={() => props.onNavigate('/')} className="text-lg font-bold">
                {props.siteSettings.siteTitle}
              </button>
              <ValdevraSlot name="frontend.header" context={slotCtx} />
            </div>
          </header>
          <main className="mx-auto px-6 py-10" style={{ maxWidth: 'var(--valdevra-container-max)' }}>
            <ValdevraSlot name="frontend.beforeContent" context={slotCtx} />
            <div className="grid gap-10 lg:grid-cols-12">
              <div className={props.customizer.showSidebar !== false ? 'lg:col-span-8' : 'lg:col-span-12'}>
                {props.children}
              </div>
              {props.customizer.showSidebar !== false ? (
                <aside className="lg:col-span-4">
                  <ValdevraSlot name="frontend.sidebar" context={slotCtx} />
                </aside>
              ) : null}
            </div>
            <ValdevraSlot name="frontend.afterContent" context={slotCtx} />
          </main>
          <footer className="border-t px-6 py-8" style={{ borderColor: 'var(--valdevra-border)' }}>
            <ValdevraSlot name="frontend.footer" context={slotCtx} />
          </footer>
        </div>
      );
    };

    const ViewComp = (props: ValdevraThemeTemplateProps) => {
      const entry = props.entry ?? props.entries[0];
      const loc = entry ? getLocalizedContent(entry, props.locale) : null;
      return (
        <article className="space-y-4">
          <h1 className="text-4xl font-bold">{loc?.title ?? props.siteSettings.siteTitle}</h1>
          {loc ? (
            <ThemeBlockRenderer
              blocks={loc.blocks}
              definitions={props.blocks}
              sanitizeHtml={props.sanitizeHtml}
              sanitizeUrl={props.sanitizeUrl}
            />
          ) : null}
        </article>
      );
    };

    const dynamicTheme = defineValdevraTheme({
      manifest: defineThemeManifest({
        id: cleanId,
        name: cleanName,
        version: /^\d+\.\d+\.\d+/.test(extVersion.trim()) ? extVersion.trim() : '1.0.0',
        author: extAuthor.trim() || 'External Studio',
        description: extDescription.trim() || 'Tested live via Developer API Sandbox.',
        supports: {
          darkMode: isDark,
          menus: ['primary', 'footer'],
          widgetAreas: [...MANDATORY_THEME_SLOTS],
        },
      }),
      tokens: {
        colors: {
          background: isDark ? '#0F172A' : '#FBF9F5',
          surface: isDark ? '#1E293B' : '#FFFFFF',
          surfaceMuted: isDark ? '#0B1220' : '#F3EFE7',
          text: isDark ? '#F8FAFC' : '#1C1917',
          textMuted: isDark ? '#94A3B8' : '#57534E',
          border: isDark ? '#334155' : '#E5DFD3',
          accent: isDark ? '#38BDF8' : '#1E3A8A',
          accentText: isDark ? '#0F172A' : '#FFFFFF',
        },
        typography: {
          displayFont: 'var(--font-playfair), Georgia, serif',
          bodyFont: 'var(--font-plus-jakarta), sans-serif',
          monoFont: 'var(--font-jetbrains-mono), monospace',
        },
        spacing: { containerMax: '1200px', sectionGap: '2.5rem' },
        radii: { card: '0.5rem', button: '0.375rem' },
      },
      customizer: defineThemeCustomizer({
        schema: z.object({
          accentColor: z.string().min(4),
          containerWidth: z.enum(['1040px', '1200px', '1280px']),
          showSidebar: z.boolean(),
        }),
        defaults: {
          accentColor: isDark ? '#38BDF8' : '#1E3A8A',
          containerWidth: '1200px',
          showSidebar: true,
        },
      }),
      templates: {
        Shell: ShellComp,
        Home: ViewComp,
        Single: ViewComp,
        Page: ViewComp,
        Archive: ViewComp,
        Search: ViewComp,
        NotFound: () => <div className="py-12 text-center text-sm">Not Found (404)</div>,
      },
    });

    const contract = validateExternalTheme(dynamicTheme);
    if (!contract.valid) {
      kernel.notify({
        title: 'Theme Contract Validation Failed',
        description: contract.errors[0],
        variant: 'error',
      });
      return;
    }

    await kernel.registerExternalTheme(dynamicTheme, {
      category: 'Custom',
      tags: ['external', 'sandbox'],
      autoAddToAccount: true,
      autoActivate: true,
    });
  };

  const filteredApiDocs = useMemo(() => {
    const q = apiSearch.trim().toLowerCase();
    if (!q) return STANDARD_PLUGIN_API_DOCS;
    return STANDARD_PLUGIN_API_DOCS.filter(
      (doc) =>
        doc.namespace.toLowerCase().includes(q) ||
        doc.title.toLowerCase().includes(q) ||
        doc.permission.toLowerCase().includes(q) ||
        doc.signature.toLowerCase().includes(q) ||
        doc.description.toLowerCase().includes(q)
    );
  }, [apiSearch]);

  const handleValidateManifest = () => {
    try {
      const parsedJson = JSON.parse(manifestJson) as Record<string, unknown>;
      if (validatorKind === 'plugin') {
        const res = PluginManifestSchema.safeParse(parsedJson);
        if (res.success) {
          const majorOk = res.data.apiVersion.split('.')[0] === API_VERSION.split('.')[0];
          setValidationResult({
            valid: majorOk,
            issues: majorOk
              ? []
              : [`apiVersion "${res.data.apiVersion}" major version does not match host ${API_VERSION}.`],
            summary: majorOk
              ? `Plugin manifest "${res.data.id}" v${res.data.version} passed all @cmsvaldevra/sdk Zod checks.`
              : 'Manifest syntax valid, but apiVersion major version mismatch detected.',
          });
        } else {
          setValidationResult({
            valid: false,
            issues: res.error.issues.map((i) => `${i.path.join('.') || 'manifest'}: ${i.message}`),
            summary: 'Plugin manifest failed @cmsvaldevra/sdk schema validation.',
          });
        }
      } else {
        const res = ThemeManifestSchema.safeParse(parsedJson);
        if (res.success) {
          const majorOk = res.data.apiVersion.split('.')[0] === API_VERSION.split('.')[0];
          const missingSlots = STANDARD_SDK_REFERENCE.slots.frontend.filter(
            (slot) => !res.data.supports.widgetAreas.includes(slot)
          );
          const issues: string[] = [];
          if (!majorOk) {
            issues.push(`apiVersion "${res.data.apiVersion}" major version mismatch.`);
          }
          if (missingSlots.length > 0) {
            issues.push(`Missing recommended mandatory frontend widgetAreas: ${missingSlots.join(', ')}`);
          }
          setValidationResult({
            valid: majorOk,
            issues,
            summary:
              issues.length === 0
                ? `Theme manifest "${res.data.id}" v${res.data.version} is 100% Pro-compliant.`
                : `Theme manifest validated with ${issues.length} notice(s).`,
          });
        } else {
          setValidationResult({
            valid: false,
            issues: res.error.issues.map((i) => `${i.path.join('.') || 'manifest'}: ${i.message}`),
            summary: 'Theme manifest failed @cmsvaldevra/sdk schema validation.',
          });
        }
      }
    } catch (err) {
      setValidationResult({
        valid: false,
        issues: [err instanceof Error ? err.message : 'Invalid JSON syntax'],
        summary: 'Unable to parse JSON input.',
      });
    }
  };

  const handleImportExternalPackage = async () => {
    if (!kernel) return;
    const res = await kernel.importExternalPackage(packageJsonInput, {
      autoAddToAccount: true,
      autoActivate: importAutoActivate,
    });
    if (res.ok) {
      setImportStatus({
        ok: true,
        message: `Verified (${res.verification.score}/100 · Grade ${res.verification.grade}) and imported ${res.kind} package "${res.id}" (${importAutoActivate ? 'installed & active' : 'added to catalog'}).`,
        details: res.warnings,
      });
    } else {
      setImportStatus({
        ok: false,
        message: 'External package blocked by local pre-install security & error verification.',
        details: res.errors,
      });
    }
  };

  const handlePackageFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      setPackageJsonInput(text);
      setImportStatus(null);
    } catch {
      setImportStatus({
        ok: false,
        message: 'Could not read selected package file.',
        details: [],
      });
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-slate-500">
            <span>@cmsvaldevra/sdk</span>
            <span aria-hidden="true">/</span>
            <span>API v{API_VERSION}</span>
            <span aria-hidden="true">·</span>
            <span>External Developer Console</span>
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            Plugin &amp; Theme Developer API
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Copy complete @cmsvaldevra/sdk contracts, folder structures, and starter kits to build external plugins and themes that run seamlessly.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => copyToClipboard('top-sdk-handbook', sdkHandbookMarkdown)}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            {copiedKey === 'top-sdk-handbook' ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                Handbook Copied
              </>
            ) : (
              <>
                <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                Copy SDK Handbook (.md)
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => copyToClipboard('top-full-bundle', fullBundleText)}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            {copiedKey === 'top-full-bundle' ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                Bundle Copied
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                Copy Complete Bundle
              </>
            )}
          </button>
          <button
            type="button"
            onClick={downloadPortablePackage}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <PackagePlus className="h-3.5 w-3.5" aria-hidden="true" />
            Export .valdevra.json
          </button>
          <button
            type="button"
            onClick={downloadStarterKit}
            className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Download .zip Kit
          </button>
        </div>
      </div>

      {/* Mandatory Structure & Local-Only SDK Compliance Notice */}
      <ExtensionComplianceNotice variant="banner" />

      {/* Navigation Tabs */}
      <div
        role="tablist"
        aria-label="Developer API reference sections"
        className="flex w-full flex-col sm:inline-flex sm:w-auto sm:flex-row sm:flex-wrap sm:items-center gap-1 rounded-lg bg-slate-200/70 p-1"
      >
        {(
          [
            { id: 'builder', label: 'Scaffold & Copy Builder', icon: FileCode2 },
            { id: 'plugin-api', label: 'Plugin API Reference', icon: Code2 },
            { id: 'theme-api', label: 'Theme API & Tokens', icon: Palette },
            { id: 'structure', label: 'Folders & Auto-Discovery', icon: FolderTree },
            { id: 'sdk-types', label: 'SDK Types & Runtime', icon: BookOpen },
            { id: 'validator', label: 'Validator & Importer', icon: ShieldCheck },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setActiveTab(tab.id);
                navigateWithValdevra(
                  activeProjectId
                    ? cmsRoutes.projectApi(activeProjectId, tab.id)
                    : cmsRoutes.api(tab.id)
                );
              }}
              className={`inline-flex w-full sm:w-auto items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                active
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: Interactive Scaffold & Copy Builder */}
      {activeTab === 'builder' ? (
        <motion.div
          key="tab-builder"
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.16 }}
          className="grid gap-6 lg:grid-cols-12"
        >
          {/* Configuration Sidebar */}
          <div className="lg:col-span-5 min-w-0 rounded-lg border border-slate-200 bg-white p-5 space-y-5 h-fit">
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">External Target Configuration</h2>
                <p className="text-xs text-slate-500">
                  Customize metadata and modules, then copy or test live.
                </p>
              </div>
              <div className="inline-flex rounded-md bg-slate-100 p-0.5 text-xs shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setTargetKind('plugin');
                    setExtId('valdevra-external-addon');
                    setExtName('External Custom Addon');
                    setSelectedFileIndex(0);
                  }}
                  className={`inline-flex items-center gap-1 rounded px-2.5 py-1 font-semibold transition-colors whitespace-nowrap ${
                    targetKind === 'plugin'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Puzzle className="h-3 w-3" aria-hidden="true" />
                  Plugin
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTargetKind('theme');
                    setExtId('valdevra-external-theme');
                    setExtName('External Studio Theme');
                    setSelectedFileIndex(0);
                  }}
                  className={`inline-flex items-center gap-1 rounded px-2.5 py-1 font-semibold transition-colors whitespace-nowrap ${
                    targetKind === 'theme'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Palette className="h-3 w-3" aria-hidden="true" />
                  Theme
                </button>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 text-xs">
              <label className="space-y-1">
                <span className="block font-medium text-slate-700">ID (kebab-case)</span>
                <input
                  type="text"
                  value={extId}
                  onChange={(e) => setExtId(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-xs text-slate-900"
                />
              </label>
              <label className="space-y-1">
                <span className="block font-medium text-slate-700">SemVer Version</span>
                <input
                  type="text"
                  value={extVersion}
                  onChange={(e) => setExtVersion(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-xs text-slate-900"
                />
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="block font-medium text-slate-700">Display Name</span>
                <input
                  type="text"
                  value={extName}
                  onChange={(e) => setExtName(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs text-slate-900"
                />
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="block font-medium text-slate-700">Author</span>
                <input
                  type="text"
                  value={extAuthor}
                  onChange={(e) => setExtAuthor(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs text-slate-900"
                />
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="block font-medium text-slate-700">Description</span>
                <textarea
                  rows={2}
                  value={extDescription}
                  onChange={(e) => setExtDescription(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs text-slate-900"
                />
              </label>
            </div>

            {targetKind === 'plugin' ? (
              <div className="space-y-3 border-t border-slate-100 pt-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-900">Plugin API Modules</span>
                  <span className="font-mono text-[11px] tabular-nums text-slate-500">
                    {computedPermissions.length} permissions
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  {[
                    {
                      id: 'opt-settings',
                      label: 'Zod Settings UI',
                      checked: includeSettings,
                      onChange: setIncludeSettings,
                    },
                    {
                      id: 'opt-slot',
                      label: 'Frontend UI Slot',
                      checked: includeSlot,
                      onChange: setIncludeSlot,
                    },
                    {
                      id: 'opt-admin',
                      label: 'Admin Route + Menu',
                      checked: includeAdminRoute,
                      onChange: setIncludeAdminRoute,
                    },
                    {
                      id: 'opt-block',
                      label: 'Custom Editor Block',
                      checked: includeBlock,
                      onChange: setIncludeBlock,
                    },
                    {
                      id: 'opt-service',
                      label: 'Inter-Plugin Service',
                      checked: includeService,
                      onChange: setIncludeService,
                    },
                    {
                      id: 'opt-hooks',
                      label: 'Action & Filter Hooks',
                      checked: includeHooks,
                      onChange: setIncludeHooks,
                    },
                    {
                      id: 'opt-types',
                      label: 'Domain types.ts',
                      checked: includeTypes,
                      onChange: setIncludeTypes,
                    },
                    {
                      id: 'opt-readme',
                      label: 'Module README.md',
                      checked: includeReadme,
                      onChange: setIncludeReadme,
                    },
                    {
                      id: 'opt-assets',
                      label: 'Assets (assets/)',
                      checked: includeAssets,
                      onChange: setIncludeAssets,
                    },
                    {
                      id: 'opt-locales',
                      label: 'Locales (locales/)',
                      checked: includeLocales,
                      onChange: setIncludeLocales,
                    },
                  ].map((opt) => (
                    <label
                      key={opt.id}
                      className="flex items-center gap-2 rounded-md border border-slate-200 px-2.5 py-2 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer last:odd:col-span-2"
                    >
                      <input
                        type="checkbox"
                        checked={opt.checked}
                        onChange={(e) => opt.onChange(e.target.checked)}
                        className="h-3.5 w-3.5 rounded border-slate-300 text-slate-900"
                      />
                      <span className="truncate">{opt.label}</span>
                    </label>
                  ))}
                </div>

                <div className="border-t border-slate-100 pt-3 space-y-2">
                  <p className="text-[11px] font-medium text-slate-500">
                    Auto-Resolved Manifest Permissions
                  </p>
                  <p className="font-mono text-[11px] text-slate-700 break-words leading-relaxed">
                    {computedPermissions.join(' · ')}
                  </p>
                  {kernel ? (
                    <button
                      type="button"
                      onClick={() => void handleTestLivePlugin()}
                      className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                    >
                      <Play className="h-3.5 w-3.5" aria-hidden="true" />
                      Test Register &amp; Activate Plugin in Live Sandbox
                    </button>
                  ) : null}
                </div>
              </div>
            ) : (
              <div className="space-y-3 border-t border-slate-100 pt-4 text-xs">
                <span className="block font-semibold text-slate-900">Theme Capabilities &amp; Modules</span>
                <div className="grid grid-cols-1 gap-2">
                  <label className="flex items-center gap-2 rounded-md border border-slate-200 px-3 py-2 text-slate-700 hover:bg-slate-50 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={themeDarkMode}
                      onChange={(e) => setThemeDarkMode(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-slate-900"
                    />
                    <span>Enable Dark Mode Token Defaults</span>
                  </label>
                  <label className="flex items-center gap-2 rounded-md border border-slate-200 px-3 py-2 text-slate-700 hover:bg-slate-50 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={themePartials}
                      onChange={(e) => setThemePartials(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-slate-900"
                    />
                    <span>Include Modular Header &amp; EntryCard Partials</span>
                  </label>
                  <label className="flex items-center gap-2 rounded-md border border-slate-200 px-3 py-2 text-slate-700 hover:bg-slate-50 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={includeAssets}
                      onChange={(e) => setIncludeAssets(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-slate-900"
                    />
                    <span>Include Theme Assets Manifest (assets/theme-assets.json)</span>
                  </label>
                  <label className="flex items-center gap-2 rounded-md border border-slate-200 px-3 py-2 text-slate-700 hover:bg-slate-50 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={includeLocales}
                      onChange={(e) => setIncludeLocales(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-slate-900"
                    />
                    <span>Include Theme Translations (locales/en.json)</span>
                  </label>
                  <label className="flex items-center gap-2 rounded-md border border-slate-200 px-3 py-2 text-slate-700 hover:bg-slate-50 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={themeReadme}
                      onChange={(e) => setThemeReadme(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-slate-900"
                    />
                    <span>Include Theme README.md Documentation</span>
                  </label>
                </div>
                <p className="font-mono text-[11px] text-slate-500 leading-relaxed">
                  Includes: 6 Mandatory Slots · 7 Templates (Shell, Home, Single, Page, Archive, Search, NotFound) · Zod Customizer
                </p>
                {kernel ? (
                  <button
                    type="button"
                    onClick={() => void handleTestLiveTheme()}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                  >
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    Test Register &amp; Activate Theme in Live Sandbox
                  </button>
                ) : null}
              </div>
            )}
          </div>

          {/* Code Viewer & Copy Controls */}
          <div className="lg:col-span-7 min-w-0 rounded-lg border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Generated Standard Files ({generatedFiles.length})
                </h2>
                <p className="text-xs text-slate-500">
                  Zero core dependencies — imports exclusively from <code className="font-mono">@cmsvaldevra/sdk</code>.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() =>
                    copyToClipboard(
                      'builder-spec-md',
                      buildExternalBuilderPromptMarkdown(targetKind, {
                        id: extId,
                        name: extName,
                        author: extAuthor,
                        version: extVersion,
                        description: extDescription,
                        permissions: computedPermissions,
                        darkMode: themeDarkMode,
                      })
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  {copiedKey === 'builder-spec-md' ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                      Copied Spec
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      Copy Builder Spec (.md)
                    </>
                  )}
                </button>
                {activeFile ? (
                  <button
                    type="button"
                    onClick={() => copyToClipboard(`file:${activeFile.path}`, activeFile.content)}
                    className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
                  >
                    {copiedKey === `file:${activeFile.path}` ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                        Copied File
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        Copy File
                      </>
                    )}
                  </button>
                ) : null}
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {generatedFiles.map((file, idx) => (
                <button
                  key={file.path}
                  type="button"
                  onClick={() => setSelectedFileIndex(idx)}
                  className={`rounded-md px-2.5 py-1 font-mono text-[11px] transition-colors ${
                    idx === safeFileIndex
                      ? 'bg-slate-900 text-white'
                      : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {file.path.replace(/^src\/(plugins|themes)\/[^/]+\//, '')}
                </button>
              ))}
            </div>

            {activeFile ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <code className="font-mono text-slate-700 font-medium truncate">{activeFile.path}</code>
                  <span className="font-mono tabular-nums text-[11px] shrink-0">
                    {activeFile.content.split('\n').length} lines
                  </span>
                </div>
                <pre className="max-h-[480px] overflow-auto rounded-lg border border-slate-200 bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100">
                  {activeFile.content}
                </pre>
              </div>
            ) : null}
          </div>
        </motion.div>
      ) : null}

      {/* TAB 2: Complete ValdevraPluginAPI Contract Reference */}
      {activeTab === 'plugin-api' ? (
        <motion.div
          key="tab-plugin-api"
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.16 }}
          className="space-y-6"
        >
          <div className="rounded-lg border border-slate-200 bg-white p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Complete ValdevraPluginAPI Surface ({STANDARD_PLUGIN_API_DOCS.length} Endpoints)
              </h2>
              <p className="text-xs text-slate-500">
                Every protected method checks declared manifest permissions via frozen Proxy and registers automatic cleanups.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-full sm:w-64">
                <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                <input
                  type="search"
                  aria-label="Filter API namespaces"
                  value={apiSearch}
                  onChange={(e) => setApiSearch(e.target.value)}
                  placeholder="Search namespaces, methods, permissions..."
                  className="w-full rounded-md border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900"
                />
              </div>
              <button
                type="button"
                onClick={() =>
                  copyToClipboard('plugin-guide-md', buildPluginIntegrationGuideMarkdown())
                }
                className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
              >
                {copiedKey === 'plugin-guide-md' ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                    Copied Plugin Guide
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    Copy Plugin Guide (.md)
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() =>
                  copyToClipboard(
                    'api-docs-md',
                    [
                      `# ValdevraCMS Pro Plugin API Reference (v${API_VERSION})`,
                      '',
                      ...STANDARD_PLUGIN_API_DOCS.map(
                        (d) =>
                          `## ${d.namespace} — ${d.title}\n- Permission: \`${d.permission}\`\n- Signature: \`${d.signature}\`\n\n${d.description}\n\n\`\`\`ts\n${d.example}\n\`\`\`\n`
                      ),
                    ].join('\n')
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                {copiedKey === 'api-docs-md' ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                    Copied API Spec
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    Copy API Spec (.md)
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="space-y-4">
            {filteredApiDocs.map((doc) => (
              <div
                key={doc.id}
                className="rounded-lg border border-slate-200 bg-white overflow-hidden"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 px-5 py-3.5">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <code className="font-mono text-sm font-semibold text-slate-900">
                        {doc.namespace}
                      </code>
                      <span className="text-slate-400">·</span>
                      <span className="font-medium text-slate-700">{doc.title}</span>
                      <span className="text-slate-400">·</span>
                      <span className="font-mono text-[11px] text-emerald-700">
                        Permission: {doc.permission}
                      </span>
                    </div>
                    <p className="font-mono text-[11px] text-slate-500 break-words">{doc.signature}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyToClipboard(`api:${doc.id}`, doc.example)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 shrink-0 self-start sm:self-auto"
                  >
                    {copiedKey === `api:${doc.id}` ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        Copy Snippet
                      </>
                    )}
                  </button>
                </div>
                <div className="px-5 py-3.5 space-y-3">
                  <p className="text-xs text-slate-600">{doc.description}</p>
                  <pre className="overflow-x-auto rounded-md bg-slate-950 p-3.5 font-mono text-xs text-slate-100">
                    {doc.example}
                  </pre>
                </div>
              </div>
            ))}
          </div>

          {/* Permissions & Hooks Summary Table */}
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="text-sm font-semibold text-slate-900">
                  All {STANDARD_SDK_REFERENCE.permissions.length} Capability Permissions
                </h3>
                <button
                  type="button"
                  onClick={() =>
                    copyToClipboard(
                      'all-perms',
                      JSON.stringify(STANDARD_SDK_REFERENCE.permissions, null, 2)
                    )
                  }
                  className="inline-flex items-center gap-1 rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  {copiedKey === 'all-perms' ? (
                    <Check className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                  ) : (
                    <Copy className="h-3 w-3" aria-hidden="true" />
                  )}
                  Copy JSON
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-1.5 font-mono text-xs text-slate-700">
                {STANDARD_SDK_REFERENCE.permissions.map((perm) => (
                  <div key={perm} className="truncate py-0.5">
                    {perm}
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="text-sm font-semibold text-slate-900">
                  Standard Kernel Hooks &amp; UI Slots
                </h3>
                <button
                  type="button"
                  onClick={() =>
                    copyToClipboard(
                      'all-hooks',
                      JSON.stringify(
                        {
                          hooks: STANDARD_SDK_REFERENCE.hooks,
                          slots: STANDARD_SDK_REFERENCE.slots,
                        },
                        null,
                        2
                      )
                    )
                  }
                  className="inline-flex items-center gap-1 rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  {copiedKey === 'all-hooks' ? (
                    <Check className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                  ) : (
                    <Copy className="h-3 w-3" aria-hidden="true" />
                  )}
                  Copy JSON
                </button>
              </div>
              <div className="grid sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <p className="font-semibold text-slate-800 mb-1.5">Action &amp; Filter Hooks</p>
                  <div className="space-y-1 font-mono text-[11px] text-slate-600">
                    {STANDARD_SDK_REFERENCE.hooks.actions.map((h) => (
                      <div key={h}>action:{h}</div>
                    ))}
                    {STANDARD_SDK_REFERENCE.hooks.filters.map((h) => (
                      <div key={h}>filter:{h}</div>
                    ))}
                  </div>
                </div>
                <div>
                  <p className="font-semibold text-slate-800 mb-1.5">Registered Slot Zones</p>
                  <div className="space-y-1 font-mono text-[11px] text-slate-600">
                    {STANDARD_SDK_REFERENCE.slots.frontend.map((s) => (
                      <div key={s}>{s}</div>
                    ))}
                    {STANDARD_SDK_REFERENCE.slots.editor.map((s) => (
                      <div key={s}>{s}</div>
                    ))}
                    {STANDARD_SDK_REFERENCE.slots.admin.map((s) => (
                      <div key={s}>{s}</div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      ) : null}

      {/* TAB 3: Theme API, Props & Scoped CSS Tokens */}
      {activeTab === 'theme-api' ? (
        <motion.div
          key="tab-theme-api"
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.16 }}
          className="space-y-6"
        >
          {/* Live WCAG 2.1 Theme Token & Contrast Auditor */}
          <ThemeTokenAuditorCard copiedKey={copiedKey} onCopy={copyToClipboard} />

          {/* ValdevraThemeTemplateProps Reference */}
          <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 px-5 py-3.5">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  ValdevraThemeTemplateProps Contract ({STANDARD_THEME_PROPS_DOCS.length} Properties)
                </h2>
                <p className="text-xs text-slate-500">
                  Props automatically injected into every template (<code className="font-mono">Shell, Home, Single, Page, Archive, Search, NotFound</code>).
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  copyToClipboard('theme-guide-md', buildThemeIntegrationGuideMarkdown())
                }
                className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap self-start sm:self-auto"
              >
                {copiedKey === 'theme-guide-md' ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                    Copied Theme Guide
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    Copy Theme Guide (.md)
                  </>
                )}
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
                  <tr>
                    <th className="px-5 py-2.5 font-semibold">Prop Name</th>
                    <th className="px-5 py-2.5 font-semibold">TypeScript Type</th>
                    <th className="px-5 py-2.5 font-semibold">Purpose</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {STANDARD_THEME_PROPS_DOCS.map((item) => (
                    <tr key={item.prop} className="hover:bg-slate-50/70">
                      <td className="px-5 py-2.5 font-mono font-semibold text-slate-900 whitespace-nowrap">
                        {item.prop}
                      </td>
                      <td className="px-5 py-2.5 font-mono text-slate-600 whitespace-nowrap">
                        {item.type}
                      </td>
                      <td className="px-5 py-2.5 text-slate-600">{item.purpose}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* CSS Custom Properties */}
          <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 px-5 py-3.5">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Scoped Frontend CSS Variables ({STANDARD_CSS_TOKENS.length})
                </h2>
                <p className="text-xs text-slate-500">
                  Injected automatically onto <code className="font-mono">[data-valdevra-surface=&quot;frontend&quot;]</code> — admin styles remain isolated.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  copyToClipboard(
                    'css-vars',
                    STANDARD_CSS_TOKENS.map((t) => `${t.variable}: var(${t.variable}); /* ${t.purpose} */`).join('\n')
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 self-start sm:self-auto"
              >
                {copiedKey === 'css-vars' ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                    Copied Variables
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    Copy CSS Reference
                  </>
                )}
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
                  <tr>
                    <th className="px-5 py-2.5 font-semibold">CSS Custom Property</th>
                    <th className="px-5 py-2.5 font-semibold">ThemeToken Path</th>
                    <th className="px-5 py-2.5 font-semibold">Visual Purpose</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {STANDARD_CSS_TOKENS.map((item) => (
                    <tr key={item.variable} className="hover:bg-slate-50/70">
                      <td className="px-5 py-2.5 font-mono font-semibold text-slate-900 whitespace-nowrap">
                        {item.variable}
                      </td>
                      <td className="px-5 py-2.5 font-mono text-slate-600 whitespace-nowrap">
                        {item.tokenPath}
                      </td>
                      <td className="px-5 py-2.5 text-slate-600">{item.purpose}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Shell & Single Pattern */}
          <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Mandatory Shell &amp; Single Template Pattern
                </h3>
                <p className="text-xs text-slate-500">
                  Uses <code className="font-mono">buildThemeSlotContext</code>, <code className="font-mono">ValdevraSlot</code>, <code className="font-mono">getLocalizedContent</code>, and <code className="font-mono">ThemeBlockRenderer</code>.
                </p>
              </div>
              <button
                type="button"
                onClick={() => copyToClipboard('theme-tpl', THEME_TEMPLATE_SNIPPET)}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                {copiedKey === 'theme-tpl' ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    Copy Template
                  </>
                )}
              </button>
            </div>
            <pre className="overflow-x-auto rounded-lg bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100">
              {THEME_TEMPLATE_SNIPPET}
            </pre>
          </div>
        </motion.div>
      ) : null}

      {/* TAB 4: Standard Folder Structure */}
      {activeTab === 'structure' ? (
        <motion.div
          key="tab-structure"
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.16 }}
          className="space-y-6"
        >
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h2 className="text-sm font-semibold text-slate-900">
                  Standard Plugin Folder Layout
                </h2>
                <span className="font-mono text-[11px] text-slate-500">defineValdevraPlugin()</span>
              </div>
              <ul className="divide-y divide-slate-100">
                {STANDARD_PLUGIN_STRUCTURE.map((entry) => (
                  <li key={entry.path} className="py-2.5 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <code className="font-mono font-semibold text-slate-900">{entry.path}</code>
                      <span
                        className={`font-mono text-[11px] shrink-0 ${
                          entry.required ? 'font-semibold text-emerald-700' : 'text-slate-500'
                        }`}
                      >
                        {entry.required ? 'required' : 'optional'}
                      </span>
                    </div>
                    <p className="text-slate-600">{entry.purpose}</p>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h2 className="text-sm font-semibold text-slate-900">
                  Standard Theme Folder Layout
                </h2>
                <span className="font-mono text-[11px] text-slate-500">defineValdevraTheme()</span>
              </div>
              <ul className="divide-y divide-slate-100">
                {STANDARD_THEME_STRUCTURE.map((entry) => (
                  <li key={entry.path} className="py-2.5 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <code className="font-mono font-semibold text-slate-900">{entry.path}</code>
                      <span
                        className={`font-mono text-[11px] shrink-0 ${
                          entry.required ? 'font-semibold text-emerald-700' : 'text-slate-500'
                        }`}
                      >
                        {entry.required ? 'required' : 'optional'}
                      </span>
                    </div>
                    <p className="text-slate-600">{entry.purpose}</p>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-semibold text-slate-900">
                Copyable Directory Tree &amp; Architectural Rules
              </h3>
              <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() =>
                    copyToClipboard('folder-spec-md', buildFolderStructureSpecMarkdown())
                  }
                  className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
                >
                  {copiedKey === 'folder-spec-md' ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                      Copied Folder Spec
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      Copy Folder Spec (.md)
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => copyToClipboard('ascii-tree', FOLDER_TREE_ASCII)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  {copiedKey === 'ascii-tree' ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                      Copied Tree
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      Copy Tree
                    </>
                  )}
                </button>
              </div>
            </div>
            <pre className="overflow-x-auto rounded-lg bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100">
              {FOLDER_TREE_ASCII}
            </pre>
            <div className="grid gap-3 sm:grid-cols-3 pt-2 text-xs text-slate-600">
              <div className="rounded border border-slate-200 p-3">
                <p className="font-semibold text-slate-900">1. Strict SDK Boundary</p>
                <p className="mt-1">
                  Import exclusively from <code className="font-mono">@cmsvaldevra/sdk</code>; never import internal <code className="font-mono">src/core</code> modules.
                </p>
              </div>
              <div className="rounded border border-slate-200 p-3">
                <p className="font-semibold text-slate-900">2. Explicit Least-Privilege</p>
                <p className="mt-1">
                  Declare every required permission in <code className="font-mono">manifest.ts</code> so guarded kernel APIs succeed cleanly.
                </p>
              </div>
              <div className="rounded border border-slate-200 p-3">
                <p className="font-semibold text-slate-900">3. Zero-Edit Registration</p>
                <p className="mt-1">
                  Drop a standard folder into <code className="font-mono">src/plugins/</code> or <code className="font-mono">src/themes/</code> (auto-discovered) or import a portable <code className="font-mono">.valdevra.json</code> package.
                </p>
              </div>
            </div>
          </div>

          {/* Live Workspace Auto-Discovery & Structural Audit */}
          <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Live Workspace Folder Auto-Discovery &amp; Isolation Audit
                </h3>
                <p className="text-xs text-slate-500">
                  Scans <code className="font-mono">src/plugins/*</code> and <code className="font-mono">src/themes/*</code> on disk to verify canonical files, API version alignment, and zero <code className="font-mono">src/core</code> imports.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void runWorkspaceDiscovery()}
                disabled={discoveryLoading}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 self-start sm:self-auto"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${discoveryLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
                Rescan Workspace Folders
              </button>
            </div>

            {discoveryError ? (
              <div className="rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-900">
                {discoveryError}
              </div>
            ) : null}

            {discoveryReport ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 font-mono">
                  <span>
                    Plugins: <strong className="text-slate-900">{discoveryReport.summary.compliantPlugins}/{discoveryReport.summary.totalPlugins}</strong> compliant
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Themes: <strong className="text-slate-900">{discoveryReport.summary.compliantThemes}/{discoveryReport.summary.totalThemes}</strong> compliant
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>Host SDK: v{discoveryReport.apiVersion}</span>
                </div>

                {discoveryReport.summary.duplicateIdCount > 0 ? (
                  <div className="rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-900">
                    Duplicate manifest IDs detected ({discoveryReport.summary.duplicateIdCount}):{' '}
                    <code className="font-mono font-semibold">
                      {discoveryReport.duplicateIds.join(', ')}
                    </code>
                  </div>
                ) : null}

                <div className="grid gap-4 lg:grid-cols-2">
                  {[
                    { title: 'Discovered Plugin Folders', items: discoveryReport.plugins },
                    { title: 'Discovered Theme Folders', items: discoveryReport.themes },
                  ].map((group) => (
                    <div key={group.title} className="rounded-md border border-slate-200 overflow-hidden">
                      <div className="border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-900">
                        {group.title} ({group.items.length})
                      </div>
                      <ul className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                        {group.items.map((item) => (
                          <li key={`${item.kind}-${item.folderName}`} className="px-4 py-2.5 text-xs">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono font-semibold text-slate-900">
                                {item.folderName}
                              </span>
                              <span
                                className={`inline-flex items-center gap-1 font-mono text-[11px] font-semibold ${
                                  item.compliant ? 'text-emerald-700' : 'text-red-700'
                                }`}
                              >
                                {item.compliant ? (
                                  <>
                                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                                    Compliant · v{item.version}
                                  </>
                                ) : (
                                  <>
                                    <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                                    {item.issues.length} issue(s)
                                  </>
                                )}
                              </span>
                            </div>
                            <p className="mt-0.5 text-[11px] text-slate-500 font-mono">
                              {item.isolated ? 'Isolated from core' : 'Core import violation'} ·{' '}
                              {item.siblingIsolated ? 'No sibling imports' : 'Sibling import violation'} ·{' '}
                              {item.hasDefaultExport ? 'export default' : 'missing export default'} ·{' '}
                              {item.folderIdMatchesManifest ? 'ID matches folder' : `ID mismatch (${item.id})`} · API {item.apiVersion}
                              {item.hasAssetsDir ? ' · assets/' : ''}
                              {item.hasLocalesDir ? ' · locales/' : ''}
                              {item.presentOptionalFiles.length > 0
                                ? ` · Modules: ${item.presentOptionalFiles.join(', ')}`
                                : ''}
                            </p>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>
            ) : discoveryLoading ? (
              <p className="text-xs text-slate-500">Scanning plugin and theme workspace directories...</p>
            ) : null}
          </div>
        </motion.div>
      ) : null}

      {/* TAB 5: Full TypeScript SDK Contracts & External Runtime Integration */}
      {activeTab === 'sdk-types' ? (
        <motion.div
          key="tab-sdk-types"
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.16 }}
          className="space-y-6"
        >
          <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Complete @cmsvaldevra/sdk TypeScript Type Contracts
                </h2>
                <p className="text-xs text-slate-500">
                  Copy into any external repository as <code className="font-mono">valdevra-sdk.d.ts</code> for 100% IDE type safety.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                <button
                  type="button"
                  onClick={downloadTypeDefinitions}
                  className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Download .d.ts
                </button>
                <button
                  type="button"
                  onClick={() => copyToClipboard('dts-contracts', VALDEVRA_SDK_TYPE_CONTRACTS)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  {copiedKey === 'dts-contracts' ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                      Copied Types
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      Copy TypeScript Contracts
                    </>
                  )}
                </button>
              </div>
            </div>
            <pre className="max-h-96 overflow-auto rounded-lg bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100">
              {VALDEVRA_SDK_TYPE_CONTRACTS}
            </pre>
          </div>

          <SdkPlaygroundCard copiedKey={copiedKey} onCopy={copyToClipboard} />

          <SdkReferenceToolsCard copiedKey={copiedKey} onCopy={copyToClipboard} />

          <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  External Runtime Registration API (window.ValdevraCMS)
                </h2>
                <p className="text-xs text-slate-500">
                  Register and activate externally built plugins or themes dynamically on the running CMS Pro kernel.
                </p>
              </div>
              <button
                type="button"
                onClick={() => copyToClipboard('runtime-bridge', RUNTIME_BRIDGE_SNIPPET)}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 self-start sm:self-auto"
              >
                {copiedKey === 'runtime-bridge' ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                    Copied Snippet
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    Copy Runtime Loader
                  </>
                )}
              </button>
            </div>
            <pre className="overflow-x-auto rounded-lg bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100">
              {RUNTIME_BRIDGE_SNIPPET}
            </pre>
          </div>
        </motion.div>
      ) : null}

      {/* TAB 6: Live Manifest Contract Validator & External Package Importer */}
      {activeTab === 'validator' ? (
        <motion.div
          key="tab-validator"
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.16 }}
          className="space-y-6"
        >
          {/* Pro SDK Release & Certification Center */}
          <ReleaseCertificationCard copiedKey={copiedKey} onCopy={copyToClipboard} />

          {/* Static Least-Privilege Permission & Security Auditor */}
          <PermissionAuditorCard copiedKey={copiedKey} onCopy={copyToClipboard} />

          {/* External Folder Structure & Isolation Validator */}
          <ExternalFolderValidatorCard />

          {/* Persistent External Package (.valdevra.json) Importer */}
          <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Import External Plugin or Theme Package (.valdevra.json)
                </h2>
                <p className="text-xs text-slate-500">
                  Install validated third-party plugins or themes directly from JSON without touching core code. Persisted cleanly across restarts.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPackageJsonInput(
                      JSON.stringify(
                        createStarterExternalPluginPackage({
                          id: 'acme-notice-banner',
                          name: 'Acme Notice Banner',
                          author: 'External Partner',
                        }),
                        null,
                        2
                      )
                    );
                    setImportStatus(null);
                  }}
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Sample Plugin Pkg
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPackageJsonInput(
                      JSON.stringify(
                        createStarterExternalThemePackage({
                          id: 'external-nordic-theme',
                          name: 'External Nordic Studio',
                          author: 'External Theme Studio',
                        }),
                        null,
                        2
                      )
                    );
                    setImportStatus(null);
                  }}
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Sample Theme Pkg
                </button>
                <label className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer">
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Upload .valdevra.json</span>
                  <input
                    type="file"
                    accept=".json,.valdevra.json"
                    onChange={(e) => void handlePackageFileUpload(e)}
                    className="sr-only"
                  />
                </label>
              </div>
            </div>

            <textarea
              rows={12}
              aria-label="External extension package JSON"
              value={packageJsonInput}
              onChange={(e) => setPackageJsonInput(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-slate-950 p-4 font-mono text-xs text-slate-100"
            />

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={importAutoActivate}
                  onChange={(e) => setImportAutoActivate(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-slate-900"
                />
                <span>Automatically activate immediately after validation &amp; install</span>
              </label>

              {kernel ? (
                <button
                  type="button"
                  onClick={() => void handleImportExternalPackage()}
                  className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  <PackagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                  Validate, Install &amp; Persist Package
                </button>
              ) : null}
            </div>

            {importStatus ? (
              <div
                className={`rounded-lg border p-4 space-y-2 text-xs ${
                  importStatus.ok
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                    : 'border-red-200 bg-red-50 text-red-950'
                }`}
              >
                <div className="flex items-center gap-2 font-semibold">
                  {importStatus.ok ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" aria-hidden="true" />
                  ) : (
                    <XCircle className="h-4 w-4 text-red-600 shrink-0" aria-hidden="true" />
                  )}
                  <span>{importStatus.message}</span>
                </div>
                {importStatus.details.length > 0 ? (
                  <ul className="list-disc pl-5 space-y-1 font-mono text-[11px]">
                    {importStatus.details.map((detail) => (
                      <li key={detail}>{detail}</li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ) : null}

            {(snapshot?.externalPluginPackageIds?.length ?? 0) > 0 ||
            (snapshot?.externalThemePackageIds?.length ?? 0) > 0 ? (
              <div className="border-t border-slate-100 pt-3 space-y-2">
                <p className="text-xs font-semibold text-slate-900">
                  Persisted External Packages Installed on This Site
                </p>
                <div className="flex flex-wrap gap-2">
                  {(snapshot?.externalPluginPackageIds ?? []).map((id) => (
                    <div
                      key={`ext-p-${id}`}
                      className="inline-flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-mono text-slate-800"
                    >
                      <span>plugin:{id}</span>
                      {kernel ? (
                        <button
                          type="button"
                          aria-label={`Remove external plugin ${id}`}
                          onClick={() => void kernel.removeExternalPackage('plugin', id)}
                          className="text-slate-400 hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      ) : null}
                    </div>
                  ))}
                  {(snapshot?.externalThemePackageIds ?? []).map((id) => (
                    <div
                      key={`ext-t-${id}`}
                      className="inline-flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-mono text-slate-800"
                    >
                      <span>theme:{id}</span>
                      {kernel ? (
                        <button
                          type="button"
                          aria-label={`Remove external theme ${id}`}
                          onClick={() => void kernel.removeExternalPackage('theme', id)}
                          className="text-slate-400 hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      ) : null}
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>

          {/* Standalone Manifest JSON Validator */}
          <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  External Manifest Contract Validator
                </h2>
                <p className="text-xs text-slate-500">
                  Paste a plugin or theme JSON manifest to verify SemVer, kebab-case ID, permissions, and SDK compatibility.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setValidatorKind('plugin');
                    setManifestJson(SAMPLE_PLUGIN_MANIFEST_JSON);
                    setValidationResult(null);
                  }}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
                    validatorKind === 'plugin'
                      ? 'bg-slate-900 text-white'
                      : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  Load Plugin Sample
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setValidatorKind('theme');
                    setManifestJson(SAMPLE_THEME_MANIFEST_JSON);
                    setValidationResult(null);
                  }}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
                    validatorKind === 'theme'
                      ? 'bg-slate-900 text-white'
                      : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  Load Theme Sample
                </button>
              </div>
            </div>

            <textarea
              rows={10}
              aria-label="Manifest JSON input"
              value={manifestJson}
              onChange={(e) => setManifestJson(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-slate-950 p-4 font-mono text-xs text-slate-100"
            />

            <div className="flex items-center justify-between gap-4">
              <p className="text-xs text-slate-500">
                Validating against <code className="font-mono">@cmsvaldevra/sdk</code> v{API_VERSION}
              </p>
              <button
                type="button"
                onClick={handleValidateManifest}
                className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Validate Manifest Contract
              </button>
            </div>

            {validationResult ? (
              <div
                className={`rounded-lg border p-4 space-y-2 text-xs ${
                  validationResult.valid
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                    : 'border-red-200 bg-red-50 text-red-950'
                }`}
              >
                <div className="flex items-center gap-2 font-semibold">
                  {validationResult.valid ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" aria-hidden="true" />
                  ) : (
                    <XCircle className="h-4 w-4 text-red-600 shrink-0" aria-hidden="true" />
                  )}
                  <span>{validationResult.summary}</span>
                </div>
                {validationResult.issues.length > 0 ? (
                  <ul className="list-disc pl-5 space-y-1 font-mono text-[11px]">
                    {validationResult.issues.map((issue) => (
                      <li key={issue}>{issue}</li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ) : null}
          </div>

          {/* Live Catalog & Core Compliance Audit */}
          {kernel ? (
            <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    Live Catalog &amp; Core Compliance Audit
                  </h2>
                  <p className="text-xs text-slate-500">
                    Validates every registered plugin and theme instance in the running catalog against strict <code className="font-mono">@cmsvaldevra/sdk</code> v{API_VERSION} contracts.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setAuditReport(kernel.runCatalogComplianceAudit())}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap self-start sm:self-auto"
                >
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  Run Full Compliance Audit
                </button>
              </div>

              {auditReport ? (
                <div className="space-y-4">
                  <div
                    className={`rounded-md border px-4 py-2.5 text-xs font-medium flex items-center gap-2 ${
                      auditReport.allValid
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                        : 'border-amber-200 bg-amber-50 text-amber-900'
                    }`}
                  >
                    {auditReport.allValid ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" aria-hidden="true" />
                    ) : (
                      <XCircle className="h-4 w-4 text-amber-600 shrink-0" aria-hidden="true" />
                    )}
                    <span>
                      Audited {auditReport.plugins.length} catalog plugins and {auditReport.themes.length} themes —{' '}
                      {auditReport.allValid ? 'all extensions passed strict SDK compliance checks.' : 'warnings or issues detected.'}
                    </span>
                  </div>

                  <div className="grid gap-4 lg:grid-cols-2 text-xs">
                    <div className="rounded-md border border-slate-200 overflow-hidden">
                      <div className="border-b border-slate-200 bg-slate-50 px-4 py-2 font-semibold text-slate-900">
                        Plugins ({auditReport.plugins.filter((p) => p.valid).length}/{auditReport.plugins.length} Valid)
                      </div>
                      <ul className="divide-y divide-slate-100 max-h-56 overflow-y-auto">
                        {auditReport.plugins.map((rep) => {
                          const failCount = rep.items.filter((i) => i.status === 'fail').length;
                          return (
                            <li key={rep.targetId} className="flex items-center justify-between px-4 py-2 font-mono text-[11px]">
                              <span className="text-slate-800 truncate">{rep.targetId} · {rep.items.length} checks</span>
                              <span className={rep.valid ? 'text-emerald-700 font-semibold' : 'text-red-700 font-semibold'}>
                                {rep.valid ? 'PASS' : `${failCount} ERR`}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    </div>

                    <div className="rounded-md border border-slate-200 overflow-hidden">
                      <div className="border-b border-slate-200 bg-slate-50 px-4 py-2 font-semibold text-slate-900">
                        Themes ({auditReport.themes.filter((t) => t.valid).length}/{auditReport.themes.length} Valid)
                      </div>
                      <ul className="divide-y divide-slate-100 max-h-56 overflow-y-auto">
                        {auditReport.themes.map((rep) => {
                          const failCount = rep.items.filter((i) => i.status === 'fail').length;
                          return (
                            <li key={rep.targetId} className="flex items-center justify-between px-4 py-2 font-mono text-[11px]">
                              <span className="text-slate-800 truncate">{rep.targetId} · {rep.items.length} checks</span>
                              <span className={rep.valid ? 'text-emerald-700 font-semibold' : 'text-red-700 font-semibold'}>
                                {rep.valid ? 'PASS' : `${failCount} ERR`}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
        </motion.div>
      ) : null}
    </div>
  );
}
