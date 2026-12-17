import { API_VERSION, MANDATORY_THEME_SLOTS, type ValdevraPermission } from './types';
import { ValdevraPermissionEnum } from './schemas';
import { BUILTIN_NPM_LIBRARIES_META } from './npmLibraries';

export interface StandardFolderEntry {
  path: string;
  required: boolean;
  purpose: string;
}

export const STANDARD_PLUGIN_STRUCTURE: readonly StandardFolderEntry[] = Object.freeze([
  {
    path: 'src/plugins/<plugin-id>/manifest.ts',
    required: true,
    purpose: 'Exports immutable ValdevraPluginManifest metadata & declared permissions via definePluginManifest().',
  },
  {
    path: 'src/plugins/<plugin-id>/types.ts',
    required: false,
    purpose: 'Exports domain interfaces, service payloads, and constants shared cleanly across plugin files.',
  },
  {
    path: 'src/plugins/<plugin-id>/settings.ts',
    required: false,
    purpose: 'Exports Zod schema, defaults, and settingsConfig via definePluginSettings() for auto UI forms.',
  },
  {
    path: 'src/plugins/<plugin-id>/services.ts',
    required: false,
    purpose: 'Exports pure business logic and inter-plugin api.services providers decoupled from UI.',
  },
  {
    path: 'src/plugins/<plugin-id>/hooks.ts',
    required: false,
    purpose: 'Exports strongly typed action and filter hook handlers decoupled from React components.',
  },
  {
    path: 'src/plugins/<plugin-id>/components/',
    required: false,
    purpose: 'Contains React client components for ValdevraSlot zones, Admin pages, Blocks, and Field editors.',
  },
  {
    path: 'src/plugins/<plugin-id>/assets/',
    required: false,
    purpose: 'Self-contained static plugin assets (SVG/PNG icons, sample datasets, scoped CSS helpers).',
  },
  {
    path: 'src/plugins/<plugin-id>/locales/',
    required: false,
    purpose: 'Optional i18n JSON dictionaries scoped to this plugin.',
  },
  {
    path: 'src/plugins/<plugin-id>/index.tsx',
    required: true,
    purpose: 'Canonical entry module with export default assembled via defineValdevraPlugin().',
  },
  {
    path: 'src/plugins/<plugin-id>/README.md',
    required: false,
    purpose: 'Documents permissions, hooks, routes, slots, storage schema, and external registration.',
  },
]);

export const STANDARD_THEME_STRUCTURE: readonly StandardFolderEntry[] = Object.freeze([
  {
    path: 'src/themes/<theme-id>/manifest.ts',
    required: true,
    purpose: 'Exports theme identity, darkMode capability, menus, and slots via defineThemeManifest().',
  },
  {
    path: 'src/themes/<theme-id>/tokens.ts',
    required: true,
    purpose: 'Exports design tokens mapped onto [data-valdevra-surface="frontend"] --valdevra-* CSS variables.',
  },
  {
    path: 'src/themes/<theme-id>/customizer.ts',
    required: true,
    purpose: 'Exports Zod customizer schema and defaults via defineThemeCustomizer() for live Theme Settings.',
  },
  {
    path: 'src/themes/<theme-id>/components/',
    required: false,
    purpose: 'Exports modular UI partials (Header, Footer, EntryCard, LocaleSwitcher, Breadcrumbs).',
  },
  {
    path: 'src/themes/<theme-id>/assets/',
    required: false,
    purpose: 'Self-contained theme assets (logos, preview images, font declarations, decorative patterns).',
  },
  {
    path: 'src/themes/<theme-id>/templates/',
    required: true,
    purpose: 'Exports standard templates: Shell, Home, Single, Page, Archive, Search, NotFound.',
  },
  {
    path: 'src/themes/<theme-id>/index.tsx',
    required: true,
    purpose: 'Canonical entry module with export default assembled via defineValdevraTheme().',
  },
  {
    path: 'src/themes/<theme-id>/README.md',
    required: false,
    purpose: 'Documents design tokens, customizer keys, slot placements, and catalog registration.',
  },
]);

export const STANDARD_CMS_HOOKS = Object.freeze({
  actions: [
    'kernel:booted',
    'plugin:activated',
    'plugin:updated',
    'plugin:deactivated',
    'theme:switched',
    'settings:updated',
    'content:afterSave',
    'content:afterDelete',
    'frontend:routeChanged',
  ] as const,
  filters: [
    'content:beforeSave',
    'frontend:renderMeta',
    'editor:toolbarActions',
  ] as const,
});

export const STANDARD_PLUGIN_SLOTS = Object.freeze({
  frontend: MANDATORY_THEME_SLOTS,
  editor: ['editor.toolbar', 'editor.sidebar'] as const,
  admin: ['admin.dashboard.widgets', 'admin.topbar.actions', 'admin.sidebar.footer'] as const,
});

export interface CssTokenReference {
  variable: string;
  tokenPath: string;
  purpose: string;
}

export const STANDARD_CSS_TOKENS: readonly CssTokenReference[] = Object.freeze([
  { variable: '--valdevra-bg', tokenPath: 'tokens.colors.background', purpose: 'Page canvas background' },
  { variable: '--valdevra-surface', tokenPath: 'tokens.colors.surface', purpose: 'Elevated cards and containers' },
  { variable: '--valdevra-surface-muted', tokenPath: 'tokens.colors.surfaceMuted', purpose: 'Subtle secondary bands & inputs' },
  { variable: '--valdevra-text', tokenPath: 'tokens.colors.text', purpose: 'Primary foreground ink' },
  { variable: '--valdevra-text-muted', tokenPath: 'tokens.colors.textMuted', purpose: 'Secondary captions & metadata' },
  { variable: '--valdevra-border', tokenPath: 'tokens.colors.border', purpose: '1px structural hairline dividers' },
  { variable: '--valdevra-accent', tokenPath: 'tokens.colors.accent', purpose: 'Primary interactive accent (syncs with customizer accentColor)' },
  { variable: '--valdevra-accent-text', tokenPath: 'tokens.colors.accentText', purpose: 'Text color on accent buttons' },
  { variable: '--valdevra-font-display', tokenPath: 'tokens.typography.displayFont', purpose: 'Headings and hero titles' },
  { variable: '--valdevra-font-body', tokenPath: 'tokens.typography.bodyFont', purpose: 'Long-form reading copy' },
  { variable: '--valdevra-font-mono', tokenPath: 'tokens.typography.monoFont', purpose: 'Code blocks & tabular numbers' },
  { variable: '--valdevra-container-max', tokenPath: 'tokens.spacing.containerMax', purpose: 'Content max width (syncs with customizer containerWidth)' },
  { variable: '--valdevra-section-gap', tokenPath: 'tokens.spacing.sectionGap', purpose: 'Vertical section rhythm' },
  { variable: '--valdevra-radius-card', tokenPath: 'tokens.radii.card', purpose: 'Standard card corner radius' },
  { variable: '--valdevra-radius-button', tokenPath: 'tokens.radii.button', purpose: 'Button & control radius' },
]);

export interface ApiNamespaceDoc {
  id: string;
  namespace: string;
  title: string;
  permission: ValdevraPermission | 'none';
  signature: string;
  description: string;
  example: string;
}

export const STANDARD_PLUGIN_API_DOCS: readonly ApiNamespaceDoc[] = Object.freeze([
  {
    id: 'hooks',
    namespace: 'api.hooks',
    title: 'Actions & Filters Pipeline',
    permission: 'hooks:read',
    signature: 'addAction(name, fn, priority?) / doAction(name, payload?) / addFilter(name, fn, priority?) / applyFilters / applyFiltersAsync',
    description: 'Subscribe to lifecycle actions or transform entries and head metadata cleanly with isolated error handling and recursion guards (use hooks:write for doAction).',
    example: `api.hooks.addFilter('frontend:renderMeta', (rawMeta) => {
  const meta = rawMeta as { title: string; description: string; tags: { name: string; content: string }[] };
  return { ...meta, title: \`\${meta.title} | My Plugin\` };
}, 10);

api.hooks.addAction('content:afterSave', (entry) => {
  api.logger.info('Content saved', JSON.stringify(entry));
});`,
  },
  {
    id: 'ui-slots',
    namespace: 'api.ui.registerSlot',
    title: 'UI Slot Injection',
    permission: 'ui:slots',
    signature: 'registerSlot(slotName, Component, { priority?, permission? }) => () => void',
    description: 'Mount fault-isolated React components into theme frontend zones, block editor panels, or admin widgets.',
    example: `api.ui.registerSlot('frontend.afterContent', ({ context }) => {
  if (!context.entry) return null;
  return <div className="border p-4 text-xs">Powered by External Plugin</div>;
}, { priority: 20 });`,
  },
  {
    id: 'ui-menus',
    namespace: 'api.ui.registerAdminMenuItem',
    title: 'Admin Submenu Registration',
    permission: 'ui:menus',
    signature: 'registerAdminMenuItem({ id, label, path, group, icon?, order?, permission? }) => () => void',
    description: 'Add a submenu link under Plugins (or System/Content/Appearance) that auto-syncs with both Accordion and External Drawer menus.',
    example: `api.ui.registerAdminMenuItem({
  id: 'my-ext-menu',
  label: 'My Extension',
  path: '/admin/my-extension',
  group: 'Extensions',
  icon: 'Puzzle',
  order: 40,
});`,
  },
  {
    id: 'ui-notify',
    namespace: 'api.ui.notify',
    title: 'Admin Toast Notifications',
    permission: 'ui:notify',
    signature: 'notify({ title, description?, variant?: "default" | "success" | "warning" | "error", durationMs? }) => void',
    description: 'Dispatch crisp toast feedback in the CMS Admin notification stack without browser alert dialogs.',
    example: `api.ui.notify({
  title: 'Sync completed',
  description: 'Updated 12 published documents.',
  variant: 'success',
  durationMs: 3500,
});`,
  },
  {
    id: 'routes-admin',
    namespace: 'api.routes.registerAdminRoute',
    title: 'Admin Custom Routes',
    permission: 'routes:admin',
    signature: 'registerAdminRoute({ id, path, title, priority?, permission?, Component }) => () => void',
    description: 'Register full-page Admin views supporting exact paths, :param segments, and wildcards (*).',
    example: `api.routes.registerAdminRoute({
  id: 'my-ext-page',
  path: '/admin/my-extension/:section',
  title: 'My Extension Console',
  priority: 10,
  Component: ({ pathname, params, query }) => (
    <div className="p-6 bg-white border rounded-lg">
      Route: {pathname} | Section: {params.section} | Tab: {query.tab ?? 'overview'}
    </div>
  ),
});`,
  },
  {
    id: 'routes-public',
    namespace: 'api.routes.registerPublicRoute',
    title: 'Frontend Public Routes & Navigation',
    permission: 'routes:public',
    signature: 'registerPublicRoute({ id, path, title, priority?, Component }) => () => void | navigate(href)',
    description: 'Expose custom public routes inside the active frontend theme shell (supporting :slug and * matching), or navigate safely via api.routes.navigate(href).',
    example: `api.routes.registerPublicRoute({
  id: 'ext-directory',
  path: '/directory/:category',
  title: 'Public Directory',
  priority: 15,
  Component: ({ params }) => (
    <section className="py-8">
      <p>Directory Category: {params.category}</p>
      <button type="button" onClick={() => api.routes.navigate('/')}>Back Home</button>
    </section>
  ),
});`,
  },
  {
    id: 'editor-blocks',
    namespace: 'api.editor.registerBlock',
    title: 'Custom Block Editor & Renderer',
    permission: 'editor:blocks',
    signature: 'registerBlock({ type, label, category, defaultData, EditorComponent, RenderComponent }) => () => void',
    description: 'Extend the visual Block Editor and frontend ThemeBlockRenderer with custom interactive blocks.',
    example: `api.editor.registerBlock({
  type: 'custom-callout',
  label: 'Custom Callout',
  category: 'plugin',
  defaultData: { text: 'Important note' },
  EditorComponent: ({ block, onChange }) => (
    <input
      value={String(block.data.text ?? '')}
      onChange={(e) => onChange({ ...block.data, text: e.target.value })}
    />
  ),
  RenderComponent: ({ block }) => (
    <aside className="border p-4 my-4">{String(block.data.text ?? '')}</aside>
  ),
});`,
  },
  {
    id: 'editor-fields',
    namespace: 'api.editor.registerFieldType',
    title: 'Custom Entry Field Controls',
    permission: 'editor:fields',
    signature: 'registerFieldType({ type, label, Component }) => () => void',
    description: 'Register custom structured field inputs usable inside any ValdevraContentTypeSchema field definition.',
    example: `api.editor.registerFieldType({
  type: 'color-swatch',
  label: 'Color Swatch',
  Component: ({ field, value, onChange }) => (
    <label className="flex items-center gap-2 text-xs">
      <span>{field.label}</span>
      <input type="color" value={String(value ?? '#1E3A8A')} onChange={(e) => onChange(e.target.value)} />
    </label>
  ),
});`,
  },
  {
    id: 'content-query',
    namespace: 'api.content',
    title: 'Content Query, Pagination, Duplicate, Publish & Revisions',
    permission: 'content:read',
    signature: 'listContentTypes() / query() / queryPaginated() / count() / getById() / getBySlug() / save() / batchSave() / duplicate() / publish() / unpublish() / listRevisions() / restoreRevision() / delete()',
    description: 'Inspect content schemas, query or paginate/sort entries, duplicate as draft, save/batchSave, publish/unpublish, inspect or restore revisions, or delete entries (mutations require content:write).',
    example: `const page1 = await api.content.queryPaginated('post', {
  status: 'published',
  page: 1,
  pageSize: 10,
  sortBy: 'updatedAt',
  sortOrder: 'desc',
});
const revisions = page1.items[0] ? await api.content.listRevisions(page1.items[0].id) : [];
// Mutations require 'content:write':
// const copy = await api.content.duplicate(page1.items[0].id, { title: 'Updated Draft' });
// await api.content.restoreRevision(copy.id, revisions[0].id);`,
  },
  {
    id: 'content-schema',
    namespace: 'api.content.registerContentType',
    title: 'Custom Content Types (CPT)',
    permission: 'content:schema',
    signature: 'registerContentType({ id, name, singularName, slugPrefix, supportsBlocks?, supportsI18n?, fields }) => () => void',
    description: 'Declare new structured post/document types (e.g., Docs, Products, Case Studies) with typed custom fields.',
    example: `api.content.registerContentType({
  id: 'case-study',
  name: 'Case Studies',
  singularName: 'Case Study',
  slugPrefix: '/case-studies',
  supportsBlocks: true,
  supportsI18n: true,
  fields: [
    { key: 'client', label: 'Client Name', type: 'text', required: true },
    { key: 'industry', label: 'Industry', type: 'text', localizable: true },
  ],
});`,
  },
  {
    id: 'settings',
    namespace: 'api.settings',
    title: 'Plugin Settings, Live Watch, Site & Theme Config',
    permission: 'settings:read',
    signature: 'registerSettingsSchema({ id, title, schema, defaults }) / get<T>(id?) / update(patch, id?) / watch<T>(cb, id?) / getSiteSettings() / getThemeConfig() / getAllowedExternalApis()',
    description: 'Declare Zod-driven plugin settings forms, read or update settings, subscribe reactively via watch() (auto-disposed, requires hooks:read), and inspect global Site or Theme config.',
    example: `const cfg = await api.settings.get<{ enabled: boolean }>();
api.settings.watch<{ enabled: boolean }>((next) => {
  api.logger.info('Settings updated live', String(next.enabled));
});
const site = api.settings.getSiteSettings();`,
  },
  {
    id: 'services',
    namespace: 'api.services',
    title: 'Inter-Plugin Typed Services & Tokens',
    permission: 'services:register',
    signature: 'register<T>(key, impl) / registerToken(token, impl) / get<T>(key) / getToken(token) / requireToken(token) / has(key) / listKeys()',
    description: 'Expose and consume compile-time typed APIs across plugins via defineTypedService<T>(key), registerToken/getToken/requireToken (throws NOT_FOUND if absent), has(), and listKeys().',
    example: `const SeoToken = defineTypedService<{ scoreText: (t: string) => number }>('seo:helper');
api.services.registerToken(SeoToken, {
  scoreText: (text) => Math.min(100, text.length),
});
// In consumer plugin (with 'services:consume'):
// const helper = api.services.requireToken(SeoToken);`,
  },
  {
    id: 'storage',
    namespace: 'api.storage',
    title: 'Scoped Versioned, Typed & Atomic Plugin Storage',
    permission: 'storage:write',
    signature: 'getSchemaVersion() / getUsageBytes() / has(key) / get<T>(key) / getTyped(token) / getAll() / set<T>(key, val, ver?) / setTyped(token, val) / update<T>(key, fn, default?) / remove(key) / keys() / clear() / migrate(ver, fn)',
    description: 'Persist isolated IndexedDB key-value data scoped strictly to pluginId (2 MB quota) with Zod-validated defineTypedStorageKey() tokens, atomic read-modify-write update(), live byte usage, and schema migrations.',
    example: `const SyncState = defineTypedStorageKey('sync_state', z.object({ count: z.number() }), { count: 0 });
await api.storage.setTyped(SyncState, { count: 1 });
const state = await api.storage.getTyped(SyncState);
const nextRuns = await api.storage.update<number>('runs', (cur) => (cur ?? 0) + 1, 0);
const used = api.storage.getUsageBytes();`,
  },
  {
    id: 'cache',
    namespace: 'api.cache',
    title: 'Scoped TTL Memory Cache',
    permission: 'none',
    signature: 'get<T>(key) / set<T>(key, val, ttlMs?) / has(key) / delete(key) / clear() / getOrSet<T>(key, factory, ttlMs?) / stats()',
    description: 'Bounded per-plugin in-memory cache (max 250 entries) with TTL expiration, LRU eviction, hit/miss telemetry, and automatic cleanup on plugin deactivation.',
    example: `const summary = await api.cache.getOrSet(
  'published-count',
  async () => api.content.count('post', { status: 'published' }),
  30_000
);
const { hits, misses, size } = api.cache.stats();`,
  },
  {
    id: 'events',
    namespace: 'api.events',
    title: 'Cross-Plugin Isolated Event Bus & Typed Tokens',
    permission: 'hooks:read',
    signature: 'on<T>(ev, fn) / once<T>(ev, fn) / emit<T>(ev, payload?) / onToken(token, fn) / onceToken(token, fn) / emitToken(token, payload)',
    description: 'Fault-isolated pub/sub messaging between decoupled plugins with full TypeScript payload inference via defineTypedHook<T>(name). Auto-disposed on deactivation (emitting requires hooks:write).',
    example: `const SyncDone = defineTypedHook<{ count: number }>('acme:sync-done');
api.events.onToken(SyncDone, (payload) => {
  api.logger.info('Synced items', String(payload.count));
});
// Requires hooks:write:
// await api.events.emitToken(SyncDone, { count: 12 });`,
  },
  {
    id: 'scheduler',
    namespace: 'api.scheduler',
    title: 'Scoped Auto-Disposed Timer Scheduler',
    permission: 'none',
    signature: 'setTimeout(fn, delayMs, label?) / setInterval(fn, intervalMs, label?) / activeCount() / clearAll()',
    description: 'Managed plugin timers with error containment, minimum interval floor (100 ms), 25-timer concurrency cap (VALDEVRA_SCHEDULER_LIMIT_EXCEEDED), and guaranteed cancellation on deactivation.',
    example: `const stopHeartbeat = api.scheduler.setInterval(
  () => api.logger.info('Background sync tick'),
  60_000,
  'sync-heartbeat'
);
// Automatically cancelled on deactivate, or call stopHeartbeat() early.`,
  },
  {
    id: 'jobs',
    namespace: 'api.jobs',
    title: 'Scoped Background Job Queue',
    permission: 'none',
    signature: 'enqueue(task, opts?) / list() / cancel(jobId) / cancelAll() / stats()',
    description: 'Bounded-concurrency async task queue (default 2, max 10) with a 50-job cap (VALDEVRA_JOB_QUEUE_FULL), exponential backoff retry, per-job AbortSignal, capped execution history (100 records), and automatic cancellation on deactivation.',
    example: `const job = api.jobs.enqueue(
  async ({ signal, attempt }) => {
    if (signal.aborted) return null;
    return await syncExternalIndex(attempt);
  },
  { label: 'reindex-posts', maxAttempts: 3, baseDelayMs: 50 }
);
const result = await job.promise;`,
  },
  {
    id: 'disposables',
    namespace: 'api.disposables',
    title: 'Automatic Teardown & Resource Tracking',
    permission: 'none',
    signature: 'add(cleanup: () => void, label?: string) => () => void',
    description: 'Attach arbitrary cleanup callbacks (AbortControllers, observers, custom handles) directly to the kernel LIFO DisposalRegistry so deactivated plugins never leak resources.',
    example: `const controller = new AbortController();
api.disposables.add(() => controller.abort(), 'pending-requests');`,
  },
  {
    id: 'commands',
    namespace: 'api.commands.registerCommand',
    title: 'Command Palette Actions (Ctrl+K)',
    permission: 'commands:register',
    signature: 'registerCommand({ id, label, group?, shortcut?, permission?, action }) => () => void',
    description: 'Expose keyboard-accessible quick actions inside the global Admin Command Palette.',
    example: `api.commands.registerCommand({
  id: 'run-ext-sync',
  label: 'External Plugin: Trigger Quick Action',
  group: 'Extensions',
  action: () => api.ui.notify({ title: 'Synced!', variant: 'success' }),
});`,
  },
  {
    id: 'auth',
    namespace: 'api.auth',
    title: 'RBAC Roles, Users & Permissions',
    permission: 'auth:read',
    signature: 'registerPermission(key, desc) / can(perm) / requirePermission(perm) / getCurrentUser() / getCurrentRole() / getRoles() / listUsers()',
    description: 'Check or assert active user capability flags (requirePermission throws VALDEVRA_FORBIDDEN), inspect current user/role, list RBAC roles/users (auth:read), or register custom permissions (auth:manage).',
    example: `api.auth.requirePermission('content:edit'); // throws ValdevraError('VALDEVRA_FORBIDDEN') if denied
const currentRole = api.auth.getCurrentRole();
const roles = api.auth.getRoles(); // requires auth:read or auth:manage
api.logger.info(\`Role \${currentRole?.name ?? 'User'} across \${roles.length} site roles\`);`,
  },
  {
    id: 'media',
    namespace: 'api.media',
    title: 'Media Library Access',
    permission: 'media:read',
    signature: 'list() / add(item) / remove(mediaId)',
    description: 'List uploaded media assets, attach new media entries, or delete items from the Media Library (mutations require media:write).',
    example: `const items = await api.media.list();
// Adding requires 'media:write':
// await api.media.add({ filename: 'banner.jpg', url: 'https://...', mimeType: 'image/jpeg', sizeBytes: 42000, alt: 'Banner', uploadedBy: 'admin' });`,
  },
  {
    id: 'menus',
    namespace: 'api.menus',
    title: 'Navigation Menus API',
    permission: 'menus:read',
    signature: 'list() / save(menu)',
    description: 'Read or update frontend Primary & Footer navigation menus rendered by themes (mutations require menus:write).',
    example: `const menus = await api.menus.list();
const primary = menus.find((m) => m.location === 'primary');`,
  },
  {
    id: 'lifecycle-callbacks',
    namespace: 'ValdevraPlugin Lifecycle',
    title: 'Install, Activate, Update, Deactivate & Uninstall',
    permission: 'none',
    signature: 'onInstall?(api) / onActivate(api) / onUpdate?(api, prevVersion) / onDeactivate?(api) / onUninstall?(api)',
    description: 'Microkernel transactional hooks invoked automatically on first install, SemVer version upgrades (before activation), deactivation disposal, and account removal.',
    example: `defineValdevraPlugin({
  manifest: { id: 'acme-pro', name: 'Acme Pro', version: '1.1.0', author: 'Acme', description: '...', permissions: ['storage:read', 'storage:write'] },
  onInstall: async (api) => api.storage.set('installedAt', new Date().toISOString(), 1),
  onUpdate: async (api, prev) => api.storage.migrate(2, (data) => ({ ...data, upgradedFrom: prev })),
  onUninstall: async (api) => api.storage.clear(),
});`,
  },
  {
    id: 'i18n',
    namespace: 'api.i18n',
    title: 'Internationalization, Translators & Localized Content',
    permission: 'none',
    signature: 'getDefaultLocale() / getSupportedLocales() / getLocalizedContent(entry, locale?) / createTranslator(catalog, fallback?)',
    description: 'Read site default locale, list supported languages ("en" | "fr" | "es" | "de"), resolve localized entries, or create ICU-lite `{{var}}` translators (also auto-bound as ctx.t in defineValdevraPlugin).',
    example: `const t = api.i18n.createTranslator({
  en: { greeting: 'Hello, {{name}} ({{count}} posts)' },
  fr: { greeting: 'Bonjour, {{name}} ({{count}} articles)' },
});
const label = t('greeting', { name: 'Elena', count: 4 }, 'fr');`,
  },
  {
    id: 'runtime',
    namespace: 'api.runtime',
    title: 'Host Runtime, Capabilities & Diagnostics',
    permission: 'none',
    signature: 'getActiveThemeId() / isPluginActive(pluginId) / listActivePluginIds() / isApiCompatible(version) / hasPermission(perm) / getPermissions() / getDiagnostics()',
    description: 'Inspect the active theme, check peer plugins, verify SemVer compatibility, check granted manifest capabilities before running optional features, and pull a live resource diagnostics snapshot.',
    example: `const activeTheme = api.runtime.getActiveThemeId();
if (api.runtime.hasPermission('content:write')) {
  const diag = api.runtime.getDiagnostics();
  api.logger.info(\`Theme \${activeTheme}, timers: \${diag.activeTimerCount}\`);
}`,
  },
  {
    id: 'security-logger',
    namespace: 'api.security & api.logger',
    title: 'XSS/CSS Sanitization, Slugify, Rate Limiter, Webhook HMAC & Diagnostics',
    permission: 'none',
    signature: 'security.sanitizeHtml(html) / sanitizeUrl(url) / isSafeCssValue(val) / isExternalApiAllowed(url) / escapeHtml(text) / slugify(text, opts?) / createRateLimiter(opts) / signWebhookPayload(payload, secret, opts?) / verifyWebhookSignature(payload, header, secret, opts?) / logger.info|warn|error(msg, details?)',
    description: 'Always available without permissions: sanitize HTML/URLs, validate CSS values, escape plain text, generate Unicode URL slugs, enforce sliding-window rate limits, sign/verify HMAC-SHA256 webhooks in constant time, and emit structured diagnostics.',
    example: `const safeHtml = api.security.sanitizeHtml(untrustedHtml);
const slug = api.security.slugify('Café Architecture Guide 2026!', { leadingSlash: true });
const signed = await api.security.signWebhookPayload({ event: 'post.published' }, webhookSecret);
const check = await api.security.verifyWebhookSignature({ event: 'post.published' }, signed.header, webhookSecret);`,
  },
  {
    id: 'npm-libraries',
    namespace: 'api.libs',
    title: 'Verified Local NPM Library Bridge',
    permission: 'none',
    signature: 'has(name) / isDeclared(name) / get<T>(name) / require<T>(name) / load<T>(name) / list() / getMeta(name) / checkCompatibility(reqs)',
    description:
      'Consume verified, offline-safe local npm packages bundled inside ValdevraCMS Core Pro (or registered by the host via kernel.registerNpmLibrary) with SemVer compatibility checks, consumer tracking, and automatic blocking of raw network, Node runtime, or host/AI packages.',
    example: `// Optional manifest declaration: npmDependencies: { zod: '^4.0.0', clsx: '^2.1.0' }
const { z } = api.libs.require<typeof import('zod')>('zod');
const { clsx } = api.libs.require<typeof import('clsx')>('clsx');
const schema = z.object({ label: z.string().min(1) });
const classes = clsx('rounded-md border', schema.safeParse({ label: 'Pro' }).success && 'border-emerald-300');`,
  },
  {
    id: 'testing-harness',
    namespace: 'Testing SDK',
    title: 'Zero-Core Plugin Unit Testing Harness',
    permission: 'none',
    signature: 'createMockPluginAPI(options?) / testValdevraPlugin(plugin, options?)',
    description: 'Exported directly from @cmsvaldevra/sdk so external developers can unit-test activation, permissions, hooks, events, storage quotas, upgrades, and disposal with zero CMS core imports.',
    example: `import { testValdevraPlugin } from '@cmsvaldevra/sdk';
import myPlugin from './index';

const session = await testValdevraPlugin(myPlugin, { runInstall: true });
console.assert(session.validation.valid);
await session.runUpdate('1.0.0');
const disposed = await session.deactivate();`,
  },
]);

export interface ErrorCodeDoc {
  code: string;
  errorClass: string;
  trigger: string;
  recovery: string;
}

export const STANDARD_ERROR_CODES_DOCS: readonly ErrorCodeDoc[] = Object.freeze([
  {
    code: 'VALDEVRA_PERMISSION_DENIED',
    errorClass: 'ValdevraPermissionError',
    trigger: 'Plugin called a guarded ValdevraPluginAPI method without declaring the capability in manifest.permissions.',
    recovery: 'Add the required permission string to manifest.ts and re-activate the plugin.',
  },
  {
    code: 'VALDEVRA_FORBIDDEN',
    errorClass: 'ValdevraError',
    trigger: 'Active signed-in user role failed api.auth.requirePermission(key).',
    recovery: 'Hide or disable the privileged UI action using api.auth.can(key) or assign an elevated role.',
  },
  {
    code: 'VALDEVRA_VALIDATION_ERROR',
    errorClass: 'ValdevraValidationError',
    trigger: 'External package, folder structure, or Zod payload failed strict contract validation.',
    recovery: 'Inspect err.issues for exact path-level schema errors and correct the payload.',
  },
  {
    code: 'INVALID_MANIFEST',
    errorClass: 'ValdevraError',
    trigger: 'Manifest ID is not kebab-case, version is not SemVer, or required metadata fields are missing.',
    recovery: 'Build manifests with definePluginManifest() or defineThemeManifest().',
  },
  {
    code: 'INVALID_SETTINGS',
    errorClass: 'ValdevraError',
    trigger: 'Settings update patch failed the registered Zod schema validation.',
    recovery: 'Verify patch types and ranges against settings.ts defaults and schema.',
  },
  {
    code: 'INCOMPATIBLE_API_VERSION',
    errorClass: 'ValdevraError',
    trigger: 'Extension targets a different major apiVersion or a newer minor version than the host CMS.',
    recovery: `Update manifest.apiVersion to match host SDK v${API_VERSION} and re-verify with isSemVerCompatible().`,
  },
  {
    code: 'DEPENDENCY_MISSING',
    errorClass: 'ValdevraError',
    trigger: 'Plugin declares dependencies in manifest.dependencies that are not installed or enabled.',
    recovery: 'Install required dependency plugins first or guard optional integrations with api.runtime.isPluginActive().',
  },
  {
    code: 'STORAGE_QUOTA_EXCEEDED',
    errorClass: 'ValdevraError',
    trigger: 'Plugin isolated storage bucket exceeded the 2 MB quota (api.storage.maxBytes).',
    recovery: 'Prune stale cache keys via api.storage.remove() / clear() or store large assets in api.media.',
  },
  {
    code: 'STORAGE_MIGRATION_ERROR',
    errorClass: 'ValdevraError',
    trigger: 'Schema migrator callback inside api.storage.migrate() threw an unhandled exception.',
    recovery: 'Keep migrators pure and idempotent; existing bucket state remains untouched on failure.',
  },
  {
    code: 'VALDEVRA_SCHEDULER_LIMIT_EXCEEDED',
    errorClass: 'ValdevraError',
    trigger: 'Plugin attempted to register more than 25 concurrent active timers via api.scheduler.',
    recovery: 'Dispose obsolete timers using the returned cancel function or consolidate periodic work.',
  },
  {
    code: 'VALDEVRA_RATE_LIMITED',
    errorClass: 'ValdevraError',
    trigger: 'Scoped sliding-window limiter.assert() exceeded its configured maxRequests per windowMs.',
    recovery: 'Use limiter.consume() for graceful branching or retry after result.resetInMs.',
  },
  {
    code: 'VALDEVRA_CIRCULAR_DEPENDENCY',
    errorClass: 'Resolver Issue',
    trigger: 'Two or more plugin manifests form a cyclic manifest.dependencies graph.',
    recovery: 'Extract shared contracts into a base plugin or decouple via api.events / defineTypedService().',
  },
  {
    code: 'VALDEVRA_JOB_QUEUE_FULL',
    errorClass: 'ValdevraError',
    trigger: 'Plugin exceeded the maximum of 50 active/queued jobs inside api.jobs.',
    recovery: 'Await or cancel completed/obsolete jobs before enqueueing additional background work.',
  },
  {
    code: 'VALDEVRA_JOB_CANCELLED',
    errorClass: 'ValdevraError',
    trigger: 'A queued or running api.jobs task was cancelled manually or during plugin deactivation.',
    recovery: 'Attach a rejection handler to job.promise and honor ctx.signal inside long-running tasks.',
  },
  {
    code: 'VALDEVRA_INVALID_SIGNATURE',
    errorClass: 'ValdevraError',
    trigger: 'Webhook or extension package HMAC-SHA256 signing received an empty secret or unsupported Web Crypto environment.',
    recovery: 'Supply a non-empty ephemeral/env secret and run verification in a Web Crypto-enabled runtime.',
  },
  {
    code: 'VALDEVRA_EXTERNAL_API_BLOCKED',
    errorClass: 'ValdevraError',
    trigger: 'An extension referenced an external HTTP/HTTPS API endpoint that is not approved and enabled in Admin -> Settings -> External API Connections.',
    recovery: 'Use internal @cmsvaldevra/sdk APIs or ask an administrator to visually add and enable the public HTTPS endpoint in Site Settings.',
  },
  {
    code: 'VALDEVRA_INSTALL_VERIFICATION_FAILED',
    errorClass: 'ValdevraValidationError',
    trigger: 'A plugin or theme package failed mandatory 6-gate local pre-install security, source audit, dependency, or sandbox dry-run verification.',
    recovery: 'Inspect the blocked gate report returned by verifyExtensionBeforeInstall(), fix the listed security or runtime errors, and re-verify.',
  },
  {
    code: 'ROUTE_COLLISION',
    errorClass: 'Kernel Diagnostic',
    trigger: 'Two plugins registered the exact same admin or public route path.',
    recovery: 'Adjust route priority (lower wins) or namespace your route path under your plugin ID.',
  },
]);

export interface ThemePropDoc {
  prop: string;
  type: string;
  purpose: string;
}

export const STANDARD_THEME_PROPS_DOCS: readonly ThemePropDoc[] = Object.freeze([
  { prop: 'theme', type: 'ValdevraTheme', purpose: 'Active theme instance containing manifest, tokens, and defaults' },
  { prop: 'customizer', type: 'Record<string, unknown>', purpose: 'Live Zod-validated customizer configuration saved in Theme Settings' },
  { prop: 'siteSettings', type: 'ValdevraSiteSettings', purpose: 'Global siteTitle, tagline, defaultLocale, postsPerPage, maintenanceMode' },
  { prop: 'menus', type: 'ValdevraMenu[]', purpose: 'Navigation menus keyed by location ("primary", "footer")' },
  { prop: 'entries', type: 'ValdevraContentEntry[]', purpose: 'Published entries available for Home, Archive, and Search views' },
  { prop: 'entry', type: 'ValdevraContentEntry | undefined', purpose: 'Resolved current entry for Single and Page templates' },
  { prop: 'contentTypes', type: 'ValdevraContentTypeSchema[]', purpose: 'Registered core & plugin custom content type schemas' },
  { prop: 'media', type: 'ValdevraMediaItem[]', purpose: 'Media Library items resolved by ID for featured images & galleries' },
  { prop: 'blocks', type: 'ValdevraBlockDefinition[]', purpose: 'All core + plugin block definitions passed to <ThemeBlockRenderer />' },
  { prop: 'pathname', type: 'string', purpose: 'Current normalized frontend URL pathname' },
  { prop: 'searchQuery', type: 'string | undefined', purpose: 'Active query term passed to the Search template' },
  { prop: 'locale', type: 'ValdevraLocale', purpose: 'Active UI language ("en" | "fr" | "es" | "de")' },
  { prop: 'onNavigate', type: '(href: string) => void', purpose: 'SPA navigation callback bound to theme links & cards' },
  { prop: 'onChangeLocale', type: '(locale: ValdevraLocale) => void', purpose: 'Switches active frontend i18n locale cleanly' },
  { prop: 'sanitizeHtml / sanitizeUrl', type: '(str: string) => string', purpose: 'Required XSS sanitizers forwarded to ThemeBlockRenderer' },
  { prop: 'renderHeadMeta', type: '{ title, description, tags }', purpose: 'Filtered head metadata produced via frontend:renderMeta hook' },
]);

export const VALDEVRA_SDK_TYPE_CONTRACTS = `// @cmsvaldevra/sdk Core TypeScript Contracts (v${API_VERSION})
import type { ComponentType, ReactNode } from 'react';
import type { z } from 'zod';

export const API_VERSION = '${API_VERSION}' as const;

export type ValdevraLocale = 'en' | 'fr' | 'es' | 'de';

export type ValdevraPermission =
  | 'hooks:read' | 'hooks:write'
  | 'ui:slots' | 'ui:menus' | 'ui:notify'
  | 'commands:register'
  | 'routes:admin' | 'routes:public'
  | 'content:read' | 'content:write' | 'content:schema'
  | 'editor:blocks' | 'editor:fields'
  | 'settings:read' | 'settings:write'
  | 'services:register' | 'services:consume'
  | 'storage:read' | 'storage:write'
  | 'auth:read' | 'auth:manage'
  | 'media:read' | 'media:write'
  | 'menus:read' | 'menus:write';

export type ValdevraSlotName =
  | 'frontend.head' | 'frontend.header' | 'frontend.beforeContent'
  | 'frontend.afterContent' | 'frontend.sidebar' | 'frontend.footer'
  | 'admin.sidebar.footer' | 'admin.topbar.actions' | 'admin.dashboard.widgets'
  | 'editor.sidebar' | 'editor.toolbar';

export interface ValdevraPluginManifest {
  id: string;           // lowercase kebab-case matching folder name
  name: string;         // Human-readable title
  version: string;      // SemVer, e.g. '1.0.0'
  apiVersion: string;   // Must match host major version ('${API_VERSION}')
  author: string;
  description: string;
  permissions: ValdevraPermission[];
  dependencies?: Record<string, string>;
  isCoreModule?: boolean;
}

export interface ValdevraRouteProps {
  pathname: string;
  params: Record<string, string>;
  query: Record<string, string>;
}

export interface ValdevraRole {
  id: string;
  name: string;
  description: string;
  permissions: string[];
  isSystem?: boolean;
}

export interface ValdevraUser {
  id: string;
  name: string;
  email: string;
  roleId: string;
  avatarUrl?: string;
  status: 'active' | 'disabled';
  createdAt: string;
}

export interface ValdevraSiteSettings {
  siteTitle: string;
  tagline: string;
  defaultLocale: ValdevraLocale;
  postsPerPage: number;
  maintenanceMode: boolean;
  submenuLayout?: 'accordion' | 'external';
}

export interface ValdevraPluginAPI {
  readonly pluginId: string;
  readonly apiVersion: typeof API_VERSION;
  readonly hooks: {
    addAction: (name: string, fn: (payload: unknown) => void | Promise<void>, priority?: number) => () => void;
    doAction: (name: string, payload?: unknown) => Promise<void>;
    addFilter: <T = unknown>(name: string, fn: (value: T, context?: Record<string, unknown>) => T | Promise<T>, priority?: number) => () => void;
    applyFilters: <T = unknown>(name: string, value: T, context?: Record<string, unknown>) => T;
    applyFiltersAsync: <T = unknown>(name: string, value: T, context?: Record<string, unknown>) => Promise<T>;
  };
  readonly ui: {
    registerSlot: (slotName: ValdevraSlotName, Component: ComponentType<any>, options?: { priority?: number; permission?: string }) => () => void;
    registerAdminMenuItem: (config: {
      id: string;
      label: string;
      path: string;
      group: 'Content' | 'Appearance' | 'System' | 'Extensions';
      parentId?: string;
      icon?: string;
      order?: number;
      permission?: string;
    }) => () => void;
    notify: (toast: { title: string; description?: string; variant?: 'default' | 'success' | 'warning' | 'error'; durationMs?: number }) => void;
  };
  readonly commands: {
    registerCommand: (config: { id: string; label: string; group?: string; shortcut?: string; action: () => void | Promise<void>; permission?: string }) => () => void;
  };
  readonly routes: {
    registerAdminRoute: (config: { id: string; path: string; title: string; Component: ComponentType<ValdevraRouteProps>; priority?: number; permission?: string }) => () => void;
    registerPublicRoute: (config: { id: string; path: string; title: string; Component: ComponentType<ValdevraRouteProps>; priority?: number; permission?: string }) => () => void;
    navigate: (href: string) => void;
  };
  readonly content: {
    registerContentType: (schema: {
      id: string;
      name: string;
      singularName: string;
      slugPrefix: string;
      description?: string;
      icon?: string;
      supportsBlocks?: boolean;
      supportsI18n?: boolean;
      fields: any[];
    }) => () => void;
    listContentTypes: () => any[];
    query: (typeId: string, filter?: Record<string, unknown>) => Promise<any[]>;
    queryPaginated: (
      typeId: string,
      options?: {
        status?: string;
        slug?: string;
        search?: string;
        authorId?: string;
        page?: number;
        pageSize?: number;
        sortBy?: 'updatedAt' | 'createdAt' | 'publishedAt' | 'title' | 'slug';
        sortOrder?: 'asc' | 'desc';
      }
    ) => Promise<{
      readonly items: any[];
      readonly total: number;
      readonly page: number;
      readonly pageSize: number;
      readonly totalPages: number;
      readonly hasNextPage: boolean;
      readonly hasPrevPage: boolean;
    }>;
    count: (typeId: string, filter?: Record<string, unknown>) => Promise<number>;
    getById: (entryId: string) => Promise<any | null>;
    getBySlug: (typeId: string, slug: string) => Promise<any | null>;
    save: (entry: Record<string, unknown> & { typeId: string; title: string; slug: string }) => Promise<any>;
    batchSave: (entries: Array<Record<string, unknown> & { typeId: string; title: string; slug: string }>) => Promise<any[]>;
    duplicate: (entryId: string, overrides?: { title?: string; slug?: string }) => Promise<any>;
    publish: (entryId: string) => Promise<any>;
    unpublish: (entryId: string) => Promise<any>;
    listRevisions: (entryId: string) => Promise<any[]>;
    restoreRevision: (entryId: string, revisionId: string) => Promise<any>;
    delete: (entryId: string) => Promise<void>;
  };
  readonly editor: {
    registerBlock: (blockDef: {
      type: string;
      label: string;
      category: 'text' | 'media' | 'layout' | 'code' | 'plugin';
      description?: string;
      icon?: string;
      defaultData: Record<string, unknown>;
      EditorComponent: ComponentType<any>;
      RenderComponent: ComponentType<any>;
    }) => () => void;
    registerFieldType: (fieldDef: { type: string; label: string; Component: ComponentType<any> }) => () => void;
  };
  readonly settings: {
    registerSettingsSchema: <T extends z.ZodTypeAny>(config: { id: string; title: string; schema: T; defaults: z.infer<T>; description?: string }) => () => void;
    get: <T = Record<string, unknown>>(schemaId?: string) => Promise<T>;
    update: (patch: Record<string, unknown>, schemaId?: string) => Promise<void>;
    watch: <T = Record<string, unknown>>(callback: (nextSettings: T) => void | Promise<void>, schemaId?: string) => () => void;
    getSiteSettings: () => ValdevraSiteSettings;
    getThemeConfig: () => { themeId: string; name: string; values: Record<string, unknown> };
    getAllowedExternalApis: () => readonly ValdevraExternalApiConfig[];
  };
  readonly services: {
    register: <T = unknown>(serviceKey: string, impl: T) => () => void;
    registerToken: <T>(token: { readonly key: string; readonly __brand?: T }, impl: T) => () => void;
    get: <T = unknown>(serviceKey: string) => T | undefined;
    getToken: <T>(token: { readonly key: string; readonly __brand?: T }) => T | undefined;
    requireToken: <T>(token: { readonly key: string; readonly __brand?: T }) => T;
    has: (serviceKey: string) => boolean;
    listKeys: () => string[];
  };
  readonly storage: {
    readonly schemaVersion: number;
    readonly maxBytes: number; // 2 MB isolated quota per plugin bucket
    getSchemaVersion: () => number;
    getUsageBytes: () => number;
    has: (key: string) => Promise<boolean>;
    get: <T = unknown>(key: string) => Promise<T | null>;
    getTyped: <T>(token: { readonly key: string; readonly schema: z.ZodType<T>; readonly defaultValue: T }) => Promise<T>;
    getAll: () => Promise<Record<string, unknown>>;
    set: <T = unknown>(key: string, value: T, schemaVersion?: number) => Promise<void>;
    setTyped: <T>(token: { readonly key: string; readonly schema: z.ZodType<T>; readonly defaultValue: T }, value: T, schemaVersion?: number) => Promise<T>;
    update: <T = unknown>(key: string, updater: (current: T | null) => T | Promise<T>, defaultValue?: T) => Promise<T>;
    remove: (key: string) => Promise<void>;
    keys: () => Promise<string[]>;
    clear: () => Promise<void>;
    migrate: <T extends Record<string, unknown> = Record<string, unknown>>(
      targetVersion: number,
      migrator: (data: Record<string, unknown>, fromVersion: number) => T | Promise<T>
    ) => Promise<T>;
  };
  readonly cache: {
    get: <T = unknown>(key: string) => T | null;
    set: <T = unknown>(key: string, value: T, ttlMs?: number) => void;
    has: (key: string) => boolean;
    delete: (key: string) => boolean;
    clear: () => void;
    getOrSet: <T = unknown>(key: string, factory: () => T | Promise<T>, ttlMs?: number) => Promise<T>;
    stats: () => { readonly size: number; readonly maxEntries: number; readonly hits: number; readonly misses: number };
  };
  readonly scheduler: {
    readonly maxTimers: number; // 25 concurrent timers max per plugin
    readonly minIntervalMs: number; // 100 ms minimum floor
    setTimeout: (fn: () => void | Promise<void>, delayMs: number, label?: string) => () => void;
    setInterval: (fn: () => void | Promise<void>, intervalMs: number, label?: string) => () => void;
    activeCount: () => number;
    clearAll: () => void;
  };
  readonly jobs: {
    readonly maxQueued: number; // 50 queued/active jobs max per plugin
    readonly concurrency: number; // default 2, max 10
    enqueue: <T>(
      task: (ctx: { signal: AbortSignal; attempt: number; jobId: string }) => Promise<T> | T,
      options?: { label?: string; maxAttempts?: number; baseDelayMs?: number }
    ) => { readonly id: string; readonly promise: Promise<T>; readonly cancel: () => boolean };
    list: () => readonly {
      readonly id: string;
      readonly label: string;
      readonly status: 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';
      readonly attempts: number;
      readonly createdAt: string;
      readonly finishedAt?: string;
      readonly error?: string;
    }[];
    cancel: (jobId: string) => boolean;
    cancelAll: () => number;
    stats: () => {
      readonly concurrency: number;
      readonly maxQueued: number;
      readonly queued: number;
      readonly running: number;
      readonly completed: number;
      readonly failed: number;
      readonly cancelled: number;
    };
  };
  readonly events: {
    on: <T = unknown>(event: string, handler: (payload: T) => void | Promise<void>) => () => void;
    once: <T = unknown>(event: string, handler: (payload: T) => void | Promise<void>) => () => void;
    emit: <T = unknown>(event: string, payload?: T) => Promise<void>;
    onToken: <T>(token: { readonly name: string; readonly __brand?: T }, handler: (payload: T) => void | Promise<void>) => () => void;
    onceToken: <T>(token: { readonly name: string; readonly __brand?: T }, handler: (payload: T) => void | Promise<void>) => () => void;
    emitToken: <T>(token: { readonly name: string; readonly __brand?: T }, payload: T) => Promise<void>;
  };
  readonly disposables: {
    add: (cleanup: () => void, label?: string) => () => void;
  };
  readonly auth: {
    registerPermission: (key: string, description: string) => () => void;
    can: (permission: string) => boolean;
    requirePermission: (permission: string) => void;
    getCurrentUser: () => ValdevraUser | null;
    getCurrentRole: () => ValdevraRole | null;
    getRoles: () => ValdevraRole[];
    listUsers: () => ValdevraUser[];
  };
  readonly i18n: {
    getDefaultLocale: () => ValdevraLocale;
    getSupportedLocales: () => readonly ValdevraLocale[];
    getLocalizedContent: (entry: any, locale?: ValdevraLocale) => { title: string; fields: Record<string, unknown>; blocks: any[] };
    createTranslator: (
      catalog: Record<string, Record<string, string>>,
      defaultLocale?: ValdevraLocale
    ) => (key: string, vars?: Record<string, string | number | boolean | null | undefined>, locale?: ValdevraLocale | string) => string;
  };
  readonly runtime: {
    getActiveThemeId: () => string;
    isPluginActive: (pluginId: string) => boolean;
    listActivePluginIds: () => string[];
    isApiCompatible: (targetApiVersion: string) => boolean;
    hasPermission: (permission: ValdevraPermission) => boolean;
    getPermissions: () => readonly ValdevraPermission[];
    getDiagnostics: () => {
      readonly pluginId: string;
      readonly apiVersion: typeof API_VERSION;
      readonly activeThemeId: string;
      readonly activePluginCount: number;
      readonly grantedPermissions: readonly ValdevraPermission[];
      readonly storageUsedBytes: number | null;
      readonly storageMaxBytes: number;
      readonly cacheStats: { readonly size: number; readonly maxEntries: number; readonly hits: number; readonly misses: number };
      readonly activeTimerCount: number;
      readonly jobStats: {
        readonly concurrency: number;
        readonly maxQueued: number;
        readonly queued: number;
        readonly running: number;
        readonly completed: number;
        readonly failed: number;
        readonly cancelled: number;
      };
    };
  };
  readonly media: {
    list: () => Promise<any[]>;
    add: (item: Record<string, unknown>) => Promise<any>;
    remove: (mediaId: string) => Promise<void>;
  };
  readonly menus: {
    list: () => Promise<any[]>;
    save: (menu: any) => Promise<void>;
  };
  readonly security: {
    sanitizeHtml: (html: string) => string;
    sanitizeUrl: (url: string) => string;
    isSafeCssValue: (value: string) => boolean;
    isExternalApiAllowed: (url: string) => boolean;
    escapeHtml: (input: string) => string;
    slugify: (input: string, options?: { leadingSlash?: boolean; maxLength?: number }) => string;
    createRateLimiter: (options: { maxRequests: number; windowMs: number }) => {
      consume: (bucketKey?: string) => { readonly allowed: boolean; readonly remaining: number; readonly limit: number; readonly resetInMs: number };
      assert: (bucketKey?: string) => { readonly allowed: boolean; readonly remaining: number; readonly limit: number; readonly resetInMs: number };
      remaining: (bucketKey?: string) => number;
      reset: (bucketKey?: string) => void;
      clear: () => void;
    };
    signWebhookPayload: (
      payload: string | Record<string, unknown>,
      secret: string,
      options?: { timestamp?: number }
    ) => Promise<{ readonly timestamp: number; readonly signature: string; readonly header: string }>;
    verifyWebhookSignature: (
      payload: string | Record<string, unknown>,
      headerOrSignature: string,
      secret: string,
      options?: { toleranceSeconds?: number; nowSeconds?: number }
    ) => Promise<{ readonly valid: boolean; readonly timestamp?: number; readonly reason?: string }>;
  };
  readonly logger: {
    info: (message: string, details?: string) => void;
    warn: (message: string, details?: string) => void;
    error: (message: string, details?: string) => void;
  };
}

export declare function isSemVerCompatible(targetApiVersion: string, hostApiVersion?: string): boolean;
export declare function isSafeCssValue(value: string): boolean;
export declare function isSafeExternalApiUrl(rawUrl: string): boolean;
export declare function isUrlAllowedByExternalApis(rawUrl: string, allowlist: readonly ValdevraExternalApiConfig[] | undefined): boolean;
export interface ValdevraExternalApiConfig {
  id: string;
  name: string;
  baseUrl: string;
  allowedMethods: Array<'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'>;
  description?: string;
  enabled: boolean;
  createdAt: string;
}
export declare function escapeHtml(input: string): string;
export declare function slugify(input: string, options?: { leadingSlash?: boolean; maxLength?: number }): string;
export declare function defineTypedService<T>(key: string): { readonly key: string; readonly __brand?: T };
export declare function defineTypedHook<TPayload>(name: string): { readonly name: string; readonly __brand?: TPayload };
export declare function defineTypedStorageKey<T>(key: string, schema: z.ZodType<T>, defaultValue: T, description?: string): { readonly key: string; readonly schema: z.ZodType<T>; readonly defaultValue: T; readonly description?: string };
export declare function createRateLimiter(options: { maxRequests: number; windowMs: number }): any;
export declare function withRetry<T>(fn: (attempt: number) => Promise<T> | T, options?: { maxAttempts?: number; baseDelayMs?: number; maxDelayMs?: number; backoffFactor?: number; shouldRetry?: (error: unknown, attempt: number) => boolean; signal?: AbortSignal }): Promise<T>;
export declare function resolvePluginLoadOrder(manifests: readonly Pick<ValdevraPluginManifest, 'id' | 'version' | 'dependencies'>[]): { readonly valid: boolean; readonly order: readonly string[]; readonly cycles: readonly (readonly string[])[]; readonly issues: readonly any[] };
export declare function extractPlainTextFromBlocks(blocks: readonly any[], maxLength?: number): string;
export declare function computeReadingTime(input: any, options?: { wordsPerMinute?: number; excerptLength?: number }): { readonly words: number; readonly minutes: number; readonly label: string; readonly excerpt: string };
export declare function themeTokensToCssVars(tokens: ValdevraThemeTokens): Readonly<Record<string, string>>;
export declare function formatThemeTokensCssBlock(tokens: ValdevraThemeTokens, selector?: string): string;
export declare function getContrastRatio(foreground: string, background: string): number | null;
export declare function auditThemeTokens(tokens: ValdevraThemeTokens, options?: { expectDarkMode?: boolean }): { readonly valid: boolean; readonly score: number; readonly grade: 'A' | 'B' | 'C' | 'D' | 'F'; readonly paletteMode: 'light' | 'dark' | 'unknown'; readonly checks: readonly any[]; readonly findings: readonly any[]; readonly cssVars: Readonly<Record<string, string>> };
export declare function auditPluginSourceCode(sourceOrFiles: string | readonly { relativePath: string; content: string }[], declaredPermissions: readonly ValdevraPermission[]): any;
export declare function createMockPluginAPI(options?: Record<string, unknown>): {
  readonly api: ValdevraPluginAPI;
  readonly state: Record<string, any>;
  readonly activeDisposableCount: () => number;
  readonly disposeAll: () => number;
  readonly triggerAction: (name: string, payload?: unknown) => Promise<void>;
  readonly runFilter: <T>(name: string, value: T, context?: Record<string, unknown>) => T;
  readonly emitEvent: <T>(event: string, payload?: T) => Promise<void>;
};
export declare function testValdevraPlugin(plugin: ValdevraPlugin, options?: Record<string, unknown>): Promise<any>;
export declare function createScopedTaskQueue(options: { pluginId: string; concurrency?: number; maxQueued?: number; onError?: (label: string, error: unknown) => void }): { readonly api: ValdevraPluginAPI['jobs']; readonly cancelAll: () => number };
export declare function signWebhookPayload(payload: string | Record<string, unknown>, secret: string, options?: { timestamp?: number }): Promise<{ readonly timestamp: number; readonly signature: string; readonly header: string }>;
export declare function verifyWebhookSignature(payload: string | Record<string, unknown>, headerOrSignature: string, secret: string, options?: { toleranceSeconds?: number; nowSeconds?: number }): Promise<{ readonly valid: boolean; readonly timestamp?: number; readonly reason?: string }>;
export declare function signExtensionPackage(pkg: unknown, secret: string, options: { publisherId: string; keyId?: string; signedAt?: string }): Promise<{ readonly algorithm: 'hmac-sha256'; readonly publisherId: string; readonly keyId: string; readonly signedAt: string; readonly digest: string; readonly signature: string }>;
export declare function verifyExtensionPackageSignature(pkg: unknown, envelope: { readonly algorithm: 'hmac-sha256'; readonly publisherId: string; readonly keyId: string; readonly signedAt: string; readonly digest: string; readonly signature: string }, secret: string): Promise<{ readonly valid: boolean; readonly digestMatches: boolean; readonly signatureMatches: boolean; readonly expectedDigest: string; readonly actualDigest: string; readonly reason?: string }>;
export declare function certifyExternalExtension(input: Record<string, unknown>): Promise<any>;
export declare function buildGithubActionsCiWorkflow(options?: { kind?: 'plugin' | 'theme'; packageFile?: string }): string;
export declare const VALDEVRA_ERROR_CODES: Readonly<Record<string, string>>;
export declare const PLUGIN_STORAGE_MAX_BYTES: number;
export declare const PLUGIN_CACHE_MAX_ENTRIES: number;
export declare const PLUGIN_SCHEDULER_MAX_TIMERS: number;
export declare const PLUGIN_JOBS_MAX_QUEUED: number;
export declare const PLUGIN_JOBS_DEFAULT_CONCURRENCY: number;
export declare const PLUGIN_JOBS_MAX_CONCURRENCY: number;

export interface ValdevraPlugin {
  readonly manifest: ValdevraPluginManifest;
  onInstall?: (api: ValdevraPluginAPI) => void | Promise<void>;
  onActivate: (api: ValdevraPluginAPI) => void | Promise<void>;
  onUpdate?: (api: ValdevraPluginAPI, previousVersion: string) => void | Promise<void>;
  onDeactivate?: (api: ValdevraPluginAPI) => void | Promise<void>;
  onUninstall?: (api: ValdevraPluginAPI) => void | Promise<void>;
}

export interface ValdevraThemeManifest {
  id: string;           // lowercase kebab-case matching folder name
  name: string;
  version: string;
  apiVersion: string;   // '${API_VERSION}'
  author: string;
  description: string;
  supports: {
    darkMode: boolean;
    menus: string[];       // ['primary', 'footer']
    widgetAreas: string[]; // Recommended: all 6 MANDATORY_THEME_SLOTS
  };
}

export interface ValdevraThemeTokens {
  colors: {
    background: string; surface: string; surfaceMuted: string;
    text: string; textMuted: string; border: string;
    accent: string; accentText: string;
  };
  typography: { displayFont: string; bodyFont: string; monoFont: string };
  spacing: { containerMax: string; sectionGap: string };
  radii: { card: string; button: string };
}

export interface ValdevraThemeTemplateProps {
  theme: ValdevraTheme;
  customizer: Record<string, unknown>;
  siteSettings: ValdevraSiteSettings;
  menus: any[];
  entries: any[];
  entry?: any;
  contentTypes: any[];
  media: any[];
  blocks: any[];
  pathname: string;
  searchQuery?: string;
  locale: ValdevraLocale;
  onNavigate: (href: string) => void;
  onChangeLocale: (locale: ValdevraLocale) => void;
  sanitizeHtml: (html: string) => string;
  sanitizeUrl: (url: string) => string;
  renderHeadMeta?: { title: string; description: string; tags: { name: string; content: string }[] };
}

export interface ValdevraThemeShellProps extends ValdevraThemeTemplateProps {
  children: ReactNode;
}

export interface ValdevraThemeTemplates {
  Shell: ComponentType<ValdevraThemeShellProps>;
  Home: ComponentType<ValdevraThemeTemplateProps>;
  Single: ComponentType<ValdevraThemeTemplateProps>;
  Page: ComponentType<ValdevraThemeTemplateProps>;
  Archive: ComponentType<ValdevraThemeTemplateProps>;
  Search?: ComponentType<ValdevraThemeTemplateProps>;
  NotFound: ComponentType<ValdevraThemeTemplateProps>;
}

export interface ValdevraTheme<T extends z.ZodTypeAny = z.ZodTypeAny> {
  readonly manifest: ValdevraThemeManifest;
  readonly tokens: ValdevraThemeTokens;
  readonly customizerSchema: T;
  readonly customizerDefaults: z.infer<T>;
  readonly templates: ValdevraThemeTemplates;
}

export interface ValdevraExternalPluginPackage {
  $schema?: string;
  packageFormat: 'valdevra-external-plugin';
  packageVersion?: '1.0' | '1.1';
  category?: string;
  tags?: string[];
  manifest: ValdevraPluginManifest;
  locales?: Record<string, Record<string, string>>;
  settings?: {
    title: string;
    description?: string;
    fields: Array<{
      key: string;
      label: string;
      type: 'boolean' | 'string' | 'number' | 'select';
      defaultValue: boolean | string | number;
      options?: Array<{ label: string; value: string }>;
      description?: string;
    }>;
  };
  features?: {
    slot?: { slotName: ValdevraSlotName; heading: string; body: string; badge?: string; tone?: 'neutral' | 'info' | 'success' | 'warning'; ctaLabel?: string; ctaHref?: string; priority?: number };
    slots?: Array<{ slotName: ValdevraSlotName; heading: string; body: string; badge?: string; tone?: 'neutral' | 'info' | 'success' | 'warning'; ctaLabel?: string; ctaHref?: string; priority?: number }>;
    adminPage?: { route: string; menuLabel: string; heading: string; body: string; highlights?: string[] };
    publicPage?: { route: string; title: string; eyebrow?: string; heading: string; body: string; ctaLabel?: string; ctaHref?: string };
    block?: { type: string; label: string; category?: string; description?: string; defaultHeading: string; defaultBody: string; defaultCtaLabel?: string; defaultCtaHref?: string };
    contentType?: { id: string; name: string; singularName: string; slugPrefix: string; description?: string; supportsBlocks?: boolean; supportsI18n?: boolean; fields: any[] };
    command?: { id: string; label: string; message: string };
    serviceKey?: string;
  };
}

export interface ValdevraExternalThemePackage {
  $schema?: string;
  packageFormat: 'valdevra-external-theme';
  packageVersion?: '1.0' | '1.1';
  category?: string;
  tags?: string[];
  manifest: ValdevraThemeManifest;
  tokens: ValdevraThemeTokens;
  layout?: {
    variant?: 'editorial' | 'minimal' | 'magazine' | 'docs' | 'portfolio';
    headerStyle?: 'classic' | 'centered' | 'split';
    cardColumns?: 1 | 2 | 3;
    showSearch?: boolean;
    showReadingTime?: boolean;
  };
  locales?: Record<string, Record<string, string>>;
  customizerDefaults: {
    accentColor: string;
    containerWidth: '1040px' | '1200px' | '1280px';
    showSidebar: boolean;
    heroEyebrow?: string;
    footerNote?: string;
  };
}

// Static Security Auditor, Slugify & Package Integrity Exports
export declare function slugify(input: string, options?: { leadingSlash?: boolean; maxLength?: number }): string;
export declare function computePackageIntegrity(pkg: unknown): Promise<string>;
export declare function verifyPackageIntegrity(
  pkg: unknown,
  expectedDigest: string
): Promise<{ valid: boolean; expected: string; actual: string }>;
export declare function auditPluginSourceCode(
  sourceOrFiles: string | ReadonlyArray<{ relativePath: string; content: string }>,
  declaredPermissions: readonly ValdevraPermission[]
): {
  readonly valid: boolean;
  readonly score: number;
  readonly grade: 'A' | 'B' | 'C' | 'D' | 'F';
  readonly riskLevel: 'low' | 'medium' | 'high';
  readonly declaredPermissions: ValdevraPermission[];
  readonly detectedPermissions: ValdevraPermission[];
  readonly missingPermissions: ValdevraPermission[];
  readonly unusedPermissions: ValdevraPermission[];
  readonly recommendedPermissions: ValdevraPermission[];
  readonly findings: Array<{
    id: string;
    severity: 'error' | 'warning' | 'info';
    category: 'permission' | 'security' | 'architecture' | 'lifecycle';
    file: string;
    message: string;
    recommendation: string;
  }>;
};
export declare function buildSdkOpenApiSpec(): Record<string, unknown>;
export declare function buildSdkLlmsTxt(): string;`;

export const STANDARD_SDK_REFERENCE = Object.freeze({
  apiVersion: API_VERSION,
  permissions: ValdevraPermissionEnum,
  hooks: STANDARD_CMS_HOOKS,
  slots: STANDARD_PLUGIN_SLOTS,
  menuLocations: ['primary', 'footer'] as const,
  requiredThemeTemplates: ['Shell', 'Home', 'Single', 'Page', 'Archive', 'NotFound'] as const,
  recommendedThemeTemplates: ['Search'] as const,
  cssTokens: STANDARD_CSS_TOKENS,
  apiDocs: STANDARD_PLUGIN_API_DOCS,
  themePropsDocs: STANDARD_THEME_PROPS_DOCS,
});

function toIdentifierBase(rawId: string): string {
  const clean = rawId
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return clean || 'valdevra-custom-extension';
}

function toCamelPrefix(kebab: string): string {
  return kebab
    .split('-')
    .filter(Boolean)
    .map((part, idx) => (idx === 0 ? part : part.charAt(0).toUpperCase() + part.slice(1)))
    .join('');
}

function toPascalPrefix(kebab: string): string {
  const camel = toCamelPrefix(kebab);
  return camel.charAt(0).toUpperCase() + camel.slice(1);
}

export interface GeneratedFileSpec {
  path: string;
  content: string;
}

export interface StarterPluginOptions {
  id: string;
  name: string;
  author?: string;
  description?: string;
  version?: string;
  includeSettings?: boolean;
  includeSlot?: boolean;
  includeAdminRoute?: boolean;
  includeBlock?: boolean;
  includeService?: boolean;
  includeHooks?: boolean;
  includeTypes?: boolean;
  includeReadme?: boolean;
  includeAssets?: boolean;
  includeLocales?: boolean;
}

export function resolvePluginStarterPermissions(options: StarterPluginOptions): ValdevraPermission[] {
  const perms = new Set<ValdevraPermission>();
  if (options.includeSettings !== false) {
    perms.add('settings:read');
    perms.add('settings:write');
    perms.add('hooks:read');
  }
  if (options.includeSlot !== false) {
    perms.add('ui:slots');
  }
  if (options.includeAdminRoute) {
    perms.add('routes:admin');
    perms.add('ui:menus');
    perms.add('commands:register');
    perms.add('ui:notify');
  }
  if (options.includeBlock) {
    perms.add('editor:blocks');
  }
  if (options.includeService) {
    perms.add('services:register');
  }
  if (options.includeHooks) {
    perms.add('hooks:read');
  }
  if (perms.size === 0) {
    perms.add('ui:notify');
  }
  return Array.from(perms);
}

export function generateStarterPluginFiles(options: StarterPluginOptions): GeneratedFileSpec[] {
  const pluginId = toIdentifierBase(options.id);
  const pluginName = options.name.trim() || 'Custom Valdevra Plugin';
  const author = options.author?.trim() || 'Valdevra Developer';
  const description =
    options.description?.trim() || 'Standard ValdevraCMS Pro plugin built cleanly on @cmsvaldevra/sdk.';
  const version = options.version?.trim() || '1.0.0';
  const symbolBase = toCamelPrefix(pluginId);
  const pascalBase = toPascalPrefix(pluginId);

  const includeSettings = options.includeSettings !== false;
  const includeSlot = options.includeSlot !== false;
  const includeAdminRoute = Boolean(options.includeAdminRoute);
  const includeBlock = Boolean(options.includeBlock);
  const includeService = Boolean(options.includeService);
  const includeHooks = Boolean(options.includeHooks);
  const includeTypes = Boolean(options.includeTypes);
  const includeReadme = Boolean(options.includeReadme);

  const permissions = resolvePluginStarterPermissions(options);
  const files: GeneratedFileSpec[] = [];

  files.push({
    path: `src/plugins/${pluginId}/manifest.ts`,
    content: `import { definePluginManifest, type ValdevraPluginManifest } from '@cmsvaldevra/sdk';

export const ${symbolBase}Manifest: ValdevraPluginManifest = definePluginManifest({
  id: '${pluginId}',
  name: '${pluginName}',
  version: '${version}',
  author: '${author}',
  description: '${description.replace(/'/g, "\\'")}',
  permissions: [${permissions.map((p) => `'${p}'`).join(', ')}],
});
`,
  });

  if (includeTypes) {
    files.push({
      path: `src/plugins/${pluginId}/types.ts`,
      content: `export interface ${pascalBase}Summary {
  length: number;
  badge: string;
  timestamp: string;
}

export const ${symbolBase.toUpperCase().replace(/[^A-Z0-9]/g, '_')}_SERVICE_KEY = '${pluginId}:service' as const;
`,
    });
  }

  if (includeSettings) {
    files.push({
      path: `src/plugins/${pluginId}/settings.ts`,
      content: `import { z } from 'zod';
import { definePluginSettings } from '@cmsvaldevra/sdk';
import { ${symbolBase}Manifest } from './manifest';

export const ${symbolBase}SettingsSchema = z.object({
  enabledBadge: z.boolean(),
  badgeText: z.string().min(1).max(60),
});

export type ${pascalBase}Settings = z.infer<typeof ${symbolBase}SettingsSchema>;

export const ${symbolBase}SettingsDefaults: ${pascalBase}Settings = {
  enabledBadge: true,
  badgeText: '${pluginName} Active',
};

export const ${symbolBase}SettingsConfig = definePluginSettings({
  id: ${symbolBase}Manifest.id,
  title: '${pluginName} Settings',
  description: 'Configure plugin output and runtime behavior.',
  schema: ${symbolBase}SettingsSchema,
  defaults: ${symbolBase}SettingsDefaults,
});
`,
    });
  }

  if (includeService) {
    files.push({
      path: `src/plugins/${pluginId}/services.ts`,
      content: `${
        includeTypes ? `import type { ${pascalBase}Summary } from './types';\n\n` : ''
      }export interface ${pascalBase}Service {
  getSummary: (input: string) => ${includeTypes ? `${pascalBase}Summary` : '{ length: number; badge: string }'};
}

export function create${pascalBase}Service(getBadge: () => string): ${pascalBase}Service {
  return {
    getSummary: (input: string) => ({
      length: input.trim().length,
      badge: getBadge(),${includeTypes ? '\n      timestamp: new Date().toISOString(),' : ''}
    }),
  };
}
`,
    });
  }

  if (includeHooks) {
    files.push({
      path: `src/plugins/${pluginId}/hooks.ts`,
      content: `import type { ValdevraPluginHookBindings } from '@cmsvaldevra/sdk';

export function create${pascalBase}Hooks(getLabel: () => string): ValdevraPluginHookBindings {
  return {
    filters: [
      {
        hook: 'frontend:renderMeta',
        priority: 25,
        handler: (rawMeta) => {
          const meta = rawMeta as {
            title: string;
            description: string;
            tags: { name: string; content: string }[];
          };
          return {
            ...meta,
            tags: [...meta.tags, { name: 'generator-plugin', content: getLabel() }],
          };
        },
      },
    ],
  };
}
`,
    });
  }

  if (includeSlot || includeAdminRoute || includeBlock) {
    const imports: string[] = ["import React from 'react';"];
    const sdkTypes: string[] = [];
    if (includeSlot) sdkTypes.push('type ValdevraSlotComponentProps');
    if (includeAdminRoute) sdkTypes.push('type ValdevraPluginAPI', 'type ValdevraRouteProps');
    if (includeBlock) sdkTypes.push('type ValdevraBlockEditorProps', 'type ValdevraBlockRenderProps');
    imports.push(`import { ${sdkTypes.join(', ')} } from '@cmsvaldevra/sdk';`);

    const blocks: string[] = [];

    if (includeSlot) {
      blocks.push(`export function createNoticeSlot(getText: () => string, isEnabled: () => boolean) {
  return function PluginNoticeSlot({ context }: ValdevraSlotComponentProps) {
    if (!isEnabled() || !context.entry) return null;
    return (
      <div
        className="border px-4 py-3 text-xs"
        style={{
          borderColor: 'var(--valdevra-border)',
          backgroundColor: 'var(--valdevra-surface)',
          borderRadius: 'var(--valdevra-radius-card)',
        }}
      >
        {getText()}
      </div>
    );
  };
}`);
    }

    if (includeAdminRoute) {
      blocks.push(`export function create${pascalBase}AdminPage(api: ValdevraPluginAPI) {
  return function ${pascalBase}AdminView({ pathname }: ValdevraRouteProps) {
    return (
      <div className="space-y-4 rounded-lg border border-slate-200 bg-white p-6">
        <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-3">
          <div>
            <h1 className="text-lg font-semibold text-slate-900">${pluginName}</h1>
            <p className="font-mono text-xs text-slate-500">Mounted at {pathname}</p>
          </div>
          <button
            type="button"
            onClick={() => api.ui.notify({ title: '${pluginName}', description: 'Action triggered cleanly.', variant: 'success' })}
            className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
          >
            Trigger Action
          </button>
        </div>
        <p className="text-sm text-slate-600">
          Custom admin console powered cleanly by @cmsvaldevra/sdk.
        </p>
      </div>
    );
  };
}`);
    }

    if (includeBlock) {
      blocks.push(`export function ${pascalBase}BlockEditor({ block, onChange }: ValdevraBlockEditorProps) {
  return (
    <input
      type="text"
      value={String(block.data.headline ?? '')}
      onChange={(e) => onChange({ ...block.data, headline: e.target.value })}
      placeholder="Enter callout headline..."
      className="w-full rounded border border-slate-300 px-3 py-1.5 text-xs text-slate-900"
    />
  );
}

export function ${pascalBase}BlockRender({ block }: ValdevraBlockRenderProps) {
  return (
    <div
      className="my-4 border p-4 text-sm"
      style={{
        borderColor: 'var(--valdevra-border)',
        backgroundColor: 'var(--valdevra-surface)',
        borderRadius: 'var(--valdevra-radius-card)',
      }}
    >
      {String(block.data.headline ?? 'Custom Block')}
    </div>
  );
}`);
    }

    files.push({
      path: `src/plugins/${pluginId}/components/NoticeSlot.tsx`,
      content: `${imports.join('\n')}\n\n${blocks.join('\n\n')}\n`,
    });
  }

  const indexImports: string[] = ["import { defineValdevraPlugin"];
  if (includeAdminRoute) indexImports[0] += ', navigateValdevra';
  indexImports[0] += " } from '@cmsvaldevra/sdk';";
  indexImports.push(`import { ${symbolBase}Manifest } from './manifest';`);
  if (includeSettings) indexImports.push(`import { ${symbolBase}SettingsConfig, type ${pascalBase}Settings } from './settings';`);
  if (includeService) indexImports.push(`import { create${pascalBase}Service } from './services';`);
  if (includeHooks) indexImports.push(`import { create${pascalBase}Hooks } from './hooks';`);

  const compImports: string[] = [];
  if (includeSlot) compImports.push('createNoticeSlot');
  if (includeAdminRoute) compImports.push(`create${pascalBase}AdminPage`);
  if (includeBlock) compImports.push(`${pascalBase}BlockEditor`, `${pascalBase}BlockRender`);
  if (compImports.length > 0) {
    indexImports.push(`import { ${compImports.join(', ')} } from './components/NoticeSlot';`);
  }

  const defFields: string[] = [`  manifest: ${symbolBase}Manifest,`];
  if (includeSettings) {
    defFields.push(`  settings: ${symbolBase}SettingsConfig,`);
  }
  if (includeService) {
    defFields.push(`  services: (_api${includeSettings ? ', ctx' : ''}) => ({
    '${pluginId}:service': create${pascalBase}Service(${
      includeSettings ? '() => ctx.getSettings().badgeText' : `() => '${pluginName}'`
    }),
  }),`);
  }
  if (includeBlock) {
    defFields.push(`  blocks: () => [
    {
      type: '${pluginId}-callout',
      label: '${pluginName} Callout',
      category: 'plugin',
      defaultData: { headline: '${pluginName}' },
      EditorComponent: ${pascalBase}BlockEditor,
      RenderComponent: ${pascalBase}BlockRender,
    },
  ],`);
  }
  if (includeSlot) {
    defFields.push(`  slots: (_api${includeSettings ? ', ctx' : ''}) => [
    {
      slotName: 'frontend.afterContent',
      priority: 20,
      Component: createNoticeSlot(
        ${includeSettings ? '() => ctx.getSettings().badgeText' : `() => '${pluginName}'`},
        ${includeSettings ? '() => ctx.getSettings().enabledBadge' : '() => true'}
      ),
    },
  ],`);
  }
  if (includeAdminRoute) {
    defFields.push(`  adminRoutes: (api) => [
    {
      id: '${pluginId}-route',
      path: '/admin/${pluginId}',
      title: '${pluginName}',
      priority: 10,
      Component: create${pascalBase}AdminPage(api),
    },
  ],
  adminMenus: [
    {
      id: '${pluginId}-menu',
      label: '${pluginName}',
      path: '/admin/${pluginId}',
      group: 'Extensions',
      icon: 'Puzzle',
      order: 45,
    },
  ],
  commands: () => [
    {
      id: 'open-${pluginId}',
      label: 'Open ${pluginName}',
      group: 'Extensions',
      action: () => navigateValdevra('/admin/${pluginId}'),
    },
  ],`);
  }
  if (includeHooks) {
    defFields.push(`  hooks: (_api${includeSettings ? ', ctx' : ''}) =>
    create${pascalBase}Hooks(${
      includeSettings ? '() => ctx.getSettings().badgeText' : `() => '${pluginName}'`
    }),`);
  }

  const genericArg = includeSettings ? `<${pascalBase}Settings>` : '';

  files.push({
    path: `src/plugins/${pluginId}/index.tsx`,
    content: `${indexImports.join('\n')}

export const ${symbolBase}Plugin = defineValdevraPlugin${genericArg}({
${defFields.join('\n')}
});

export default ${symbolBase}Plugin;
`,
  });

  if (includeReadme) {
    files.push({
      path: `src/plugins/${pluginId}/README.md`,
      content: `# ${pluginName} (\`${pluginId}\`)

Version \`${version}\` · \`@cmsvaldevra/sdk\` v${API_VERSION}

## Declared Permissions
${permissions.map((p) => `- \`${p}\``).join('\n')}

## Installation
1. Copy \`src/plugins/${pluginId}/\` into your ValdevraCMS Pro workspace and register it in \`src/catalog/pluginsCatalog.tsx\`.
2. Or register at runtime via \`window.ValdevraCMS?.registerExternalPlugin(${symbolBase}Plugin, { autoAddToAccount: true, autoActivate: true })\`.
`,
    });
  }

  if (options.includeAssets) {
    files.push({
      path: `src/plugins/${pluginId}/assets/meta.json`,
      content: JSON.stringify(
        {
          pluginId,
          version,
          assetsConvention: 'Store self-contained SVGs, icons, stylesheets, and static data in assets/.',
        },
        null,
        2
      ),
    });
  }

  if (options.includeLocales) {
    files.push({
      path: `src/plugins/${pluginId}/locales/en.json`,
      content: JSON.stringify(
        {
          extensionName: pluginName,
          greeting: `${pluginName} is active.`,
          settingsSaved: 'Configuration saved cleanly.',
        },
        null,
        2
      ),
    });
  }

  return files;
}

export interface StarterThemeOptions {
  id: string;
  name: string;
  author?: string;
  description?: string;
  version?: string;
  darkMode?: boolean;
  includePartials?: boolean;
  includeReadme?: boolean;
  includeAssets?: boolean;
  includeLocales?: boolean;
}

export function generateStarterThemeFiles(options: StarterThemeOptions): GeneratedFileSpec[] {
  const themeId = toIdentifierBase(options.id);
  const themeName = options.name.trim() || 'Custom Valdevra Theme';
  const author = options.author?.trim() || 'Theme Studio';
  const description =
    options.description?.trim() || 'Standard ValdevraCMS Pro theme built cleanly against @cmsvaldevra/sdk.';
  const version = options.version?.trim() || '1.0.0';
  const darkMode = Boolean(options.darkMode);
  const includePartials = options.includePartials !== false;
  const includeReadme = Boolean(options.includeReadme);
  const symbolBase = toCamelPrefix(themeId);

  const files: GeneratedFileSpec[] = [
    {
      path: `src/themes/${themeId}/manifest.ts`,
      content: `import { defineThemeManifest, MANDATORY_THEME_SLOTS, type ValdevraThemeManifest } from '@cmsvaldevra/sdk';

export const ${symbolBase}Manifest: ValdevraThemeManifest = defineThemeManifest({
  id: '${themeId}',
  name: '${themeName}',
  version: '${version}',
  author: '${author}',
  description: '${description.replace(/'/g, "\\'")}',
  supports: {
    darkMode: ${darkMode},
    menus: ['primary', 'footer'],
    widgetAreas: [...MANDATORY_THEME_SLOTS],
  },
});
`,
    },
    {
      path: `src/themes/${themeId}/tokens.ts`,
      content: `import type { ValdevraThemeTokens } from '@cmsvaldevra/sdk';

export const ${symbolBase}Tokens: ValdevraThemeTokens = {
  colors: {
    background: '${darkMode ? '#0F172A' : '#FBF9F5'}',
    surface: '${darkMode ? '#1E293B' : '#FFFFFF'}',
    surfaceMuted: '${darkMode ? '#0B1220' : '#F3EFE7'}',
    text: '${darkMode ? '#F8FAFC' : '#1C1917'}',
    textMuted: '${darkMode ? '#94A3B8' : '#57534E'}',
    border: '${darkMode ? '#334155' : '#E5DFD3'}',
    accent: '${darkMode ? '#38BDF8' : '#1E3A8A'}',
    accentText: '${darkMode ? '#0F172A' : '#FFFFFF'}',
  },
  typography: {
    displayFont: 'var(--font-playfair), Georgia, serif',
    bodyFont: 'var(--font-plus-jakarta), sans-serif',
    monoFont: 'var(--font-jetbrains-mono), monospace',
  },
  spacing: {
    containerMax: '1200px',
    sectionGap: '2.5rem',
  },
  radii: {
    card: '0.5rem',
    button: '0.375rem',
  },
};
`,
    },
    {
      path: `src/themes/${themeId}/customizer.ts`,
      content: `import { z } from 'zod';
import { defineThemeCustomizer } from '@cmsvaldevra/sdk';

export const ${symbolBase}CustomizerSchema = z.object({
  accentColor: z.string().min(4),
  containerWidth: z.enum(['1040px', '1200px', '1280px']),
  showSidebar: z.boolean(),
});

export const ${symbolBase}CustomizerDefaults: z.infer<typeof ${symbolBase}CustomizerSchema> = {
  accentColor: '${darkMode ? '#38BDF8' : '#1E3A8A'}',
  containerWidth: '1200px',
  showSidebar: true,
};

export const ${symbolBase}Customizer = defineThemeCustomizer({
  schema: ${symbolBase}CustomizerSchema,
  defaults: ${symbolBase}CustomizerDefaults,
});
`,
    },
  ];

  if (includePartials) {
    files.push({
      path: `src/themes/${themeId}/components/ThemePartials.tsx`,
      content: `import React from 'react';
import {
  getLocalizedContent,
  type ValdevraContentEntry,
  type ValdevraLocale,
  type ValdevraThemeTemplateProps,
} from '@cmsvaldevra/sdk';

export function ThemeHeader({ props }: { props: ValdevraThemeTemplateProps }) {
  const primaryMenu = props.menus.find((m) => m.location === 'primary')?.items ?? [];
  const locales: ValdevraLocale[] = ['en', 'fr', 'es', 'de'];

  return (
    <div
      className="mx-auto flex flex-wrap items-center justify-between gap-4"
      style={{ maxWidth: 'var(--valdevra-container-max)' }}
    >
      <button
        type="button"
        onClick={() => props.onNavigate('/')}
        className="text-lg font-bold tracking-tight whitespace-nowrap"
        style={{ fontFamily: 'var(--valdevra-font-display)' }}
      >
        {props.siteSettings.siteTitle}
      </button>

      <nav className="flex flex-wrap items-center gap-5 text-sm">
        {primaryMenu.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => props.onNavigate(item.href)}
            className="hover:underline whitespace-nowrap"
          >
            {item.label}
          </button>
        ))}
        <select
          aria-label="Language switcher"
          value={props.locale}
          onChange={(e) => props.onChangeLocale(e.target.value as ValdevraLocale)}
          className="border px-2 py-1 text-xs"
          style={{
            borderColor: 'var(--valdevra-border)',
            backgroundColor: 'var(--valdevra-surface)',
            borderRadius: 'var(--valdevra-radius-button)',
          }}
        >
          {locales.map((loc) => (
            <option key={loc} value={loc}>
              {loc.toUpperCase()}
            </option>
          ))}
        </select>
      </nav>
    </div>
  );
}

export function EntrySummaryCard({
  entry,
  locale,
  onNavigate,
}: {
  entry: ValdevraContentEntry;
  locale: ValdevraLocale;
  onNavigate: (href: string) => void;
}) {
  const loc = getLocalizedContent(entry, locale);
  const excerpt = typeof loc.fields.excerpt === 'string' ? loc.fields.excerpt : '';
  return (
    <article
      className="border p-5 space-y-2"
      style={{
        borderColor: 'var(--valdevra-border)',
        backgroundColor: 'var(--valdevra-surface)',
        borderRadius: 'var(--valdevra-radius-card)',
      }}
    >
      <h2 className="text-lg font-semibold" style={{ fontFamily: 'var(--valdevra-font-display)' }}>
        <button type="button" onClick={() => onNavigate(entry.slug)} className="text-left hover:underline">
          {loc.title}
        </button>
      </h2>
      {excerpt ? (
        <p className="text-sm" style={{ color: 'var(--valdevra-text-muted)' }}>
          {excerpt}
        </p>
      ) : null}
    </article>
  );
}
`,
    });
  }

  files.push({
    path: `src/themes/${themeId}/templates/index.tsx`,
    content: `import React from 'react';
import {
  ThemeBlockRenderer,
  ValdevraSlot,
  buildThemeSlotContext,
  getLocalizedContent,
  type ValdevraThemeShellProps,
  type ValdevraThemeTemplateProps,
  type ValdevraThemeTemplates,
} from '@cmsvaldevra/sdk';
${includePartials ? "import { EntrySummaryCard, ThemeHeader } from '../components/ThemePartials';" : ''}

function Shell(props: ValdevraThemeShellProps) {
  const slotCtx = buildThemeSlotContext(props);
  const showSidebar = props.customizer.showSidebar !== false;
  const footerMenu = props.menus.find((m) => m.location === 'footer')?.items ?? [];

  return (
    <div style={{ backgroundColor: 'var(--valdevra-bg)', color: 'var(--valdevra-text)' }}>
      <ValdevraSlot name="frontend.head" context={slotCtx} />
      <header className="border-b px-6 py-4" style={{ borderColor: 'var(--valdevra-border)' }}>
        ${
          includePartials
            ? '<ThemeHeader props={props} />'
            : `<div className="mx-auto flex items-center justify-between gap-4" style={{ maxWidth: 'var(--valdevra-container-max)' }}>
          <button type="button" onClick={() => props.onNavigate('/')} className="text-lg font-bold">{props.siteSettings.siteTitle}</button>
        </div>`
        }
        <ValdevraSlot name="frontend.header" context={slotCtx} />
      </header>

      <main className="mx-auto px-6 py-10" style={{ maxWidth: 'var(--valdevra-container-max)' }}>
        <ValdevraSlot name="frontend.beforeContent" context={slotCtx} />
        <div className="grid gap-10 lg:grid-cols-12">
          <div className={showSidebar ? 'lg:col-span-8 min-w-0' : 'lg:col-span-12 min-w-0'}>{props.children}</div>
          {showSidebar ? (
            <aside className="lg:col-span-4 space-y-6">
              <ValdevraSlot name="frontend.sidebar" context={slotCtx} />
            </aside>
          ) : null}
        </div>
        <ValdevraSlot name="frontend.afterContent" context={slotCtx} />
      </main>

      <footer className="border-t px-6 py-8" style={{ borderColor: 'var(--valdevra-border)' }}>
        <div
          className="mx-auto flex flex-wrap items-center justify-between gap-4 text-xs"
          style={{ maxWidth: 'var(--valdevra-container-max)', color: 'var(--valdevra-text-muted)' }}
        >
          <span>{props.siteSettings.siteTitle}</span>
          <div className="flex flex-wrap gap-4">
            {footerMenu.map((item) => (
              <button key={item.id} type="button" onClick={() => props.onNavigate(item.href)} className="hover:underline">
                {item.label}
              </button>
            ))}
          </div>
        </div>
        <ValdevraSlot name="frontend.footer" context={slotCtx} />
      </footer>
    </div>
  );
}

function ArticleView(props: ValdevraThemeTemplateProps) {
  const entry = props.entry ?? props.entries[0];
  const loc = entry ? getLocalizedContent(entry, props.locale) : null;
  return (
    <article className="space-y-6">
      <h1 className="text-4xl font-bold" style={{ fontFamily: 'var(--valdevra-font-display)' }}>
        {loc?.title ?? props.siteSettings.siteTitle}
      </h1>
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
}

function ArchiveView(props: ValdevraThemeTemplateProps) {
  return (
    <section className="space-y-6">
      <h1 className="text-3xl font-bold" style={{ fontFamily: 'var(--valdevra-font-display)' }}>
        {props.searchQuery ? \`Search: "\${props.searchQuery}"\` : \`Archive (\${props.entries.length})\`}
      </h1>
      <div className="grid gap-4">
        {props.entries.map((item) =>
          ${
            includePartials
              ? '<EntrySummaryCard key={item.id} entry={item} locale={props.locale} onNavigate={props.onNavigate} />'
              : '<button key={item.id} type="button" onClick={() => props.onNavigate(item.slug)}>{item.title}</button>'
          }
        )}
      </div>
    </section>
  );
}

export const ${symbolBase}Templates: ValdevraThemeTemplates = {
  Shell,
  Home: ArticleView,
  Single: ArticleView,
  Page: ArticleView,
  Archive: ArchiveView,
  Search: ArchiveView,
  NotFound: () => <div className="py-12 text-center text-sm">Content not found (404)</div>,
};
`,
  });

  files.push({
    path: `src/themes/${themeId}/index.tsx`,
    content: `import { defineValdevraTheme } from '@cmsvaldevra/sdk';
import { ${symbolBase}Manifest } from './manifest';
import { ${symbolBase}Tokens } from './tokens';
import { ${symbolBase}Customizer } from './customizer';
import { ${symbolBase}Templates } from './templates';

export const ${symbolBase}Theme = defineValdevraTheme({
  manifest: ${symbolBase}Manifest,
  tokens: ${symbolBase}Tokens,
  customizer: ${symbolBase}Customizer,
  templates: ${symbolBase}Templates,
});

export default ${symbolBase}Theme;
`,
  });

  if (includeReadme) {
    files.push({
      path: `src/themes/${themeId}/README.md`,
      content: `# ${themeName} (\`${themeId}\`)

Version \`${version}\` · Author: ${author} · \`@cmsvaldevra/sdk\` v${API_VERSION}

## Supported Contract
- Dark Mode: \`${darkMode}\`
- Menus: \`primary\`, \`footer\`
- Mandatory 6 Frontend Slots: \`frontend.head\`, \`frontend.header\`, \`frontend.beforeContent\`, \`frontend.afterContent\`, \`frontend.sidebar\`, \`frontend.footer\`
- Templates: \`Shell\`, \`Home\`, \`Single\`, \`Page\`, \`Archive\`, \`Search\`, \`NotFound\`

## Registration
Register via \`src/catalog/themesCatalog.tsx\` or dynamically with \`window.ValdevraCMS?.registerExternalTheme(${symbolBase}Theme, { autoActivate: true })\`.
`,
    });
  }

  if (options.includeAssets) {
    files.push({
      path: `src/themes/${themeId}/assets/theme-assets.json`,
      content: JSON.stringify(
        {
          themeId,
          version,
          assetsConvention: 'Place local logos, preview thumbnails, and scoped styles inside assets/.',
        },
        null,
        2
      ),
    });
  }

  if (options.includeLocales) {
    files.push({
      path: `src/themes/${themeId}/locales/en.json`,
      content: JSON.stringify(
        {
          themeName,
          readMore: 'Read article',
          searchPlaceholder: 'Search stories...',
          notFoundTitle: 'Page not found',
        },
        null,
        2
      ),
    });
  }

  return files;
}

export function buildCatalogRegistrationSnippet(
  kind: 'plugin' | 'theme',
  options: { id: string; name: string }
): string {
  const id = toIdentifierBase(options.id);
  const symbol = toCamelPrefix(id);
  if (kind === 'plugin') {
    return `// Option A: Register in workspace src/catalog/pluginsCatalog.tsx
import { ${symbol}Plugin } from '@/src/plugins/${id}';

// Add inside PLUGIN_CATALOG_DATABASE array:
{
  id: ${symbol}Plugin.manifest.id,
  category: 'Extensions',
  tags: ['custom', 'external'],
  settingsConfig: ${symbol}Plugin.settingsConfig,
  plugin: ${symbol}Plugin,
}

// Option B: Dynamic Runtime Registration (no core edits needed)
// window.ValdevraCMS?.registerExternalPlugin(${symbol}Plugin, {
//   category: 'External',
//   autoAddToAccount: true,
//   autoActivate: true,
// });`;
  }

  return `// Option A: Register in workspace src/catalog/themesCatalog.tsx
import { ${symbol}Theme } from '@/src/themes/${id}';

// Add inside THEME_CATALOG_DATABASE array:
{
  id: ${symbol}Theme.manifest.id,
  category: 'Custom',
  tags: ['custom', 'theme'],
  theme: ${symbol}Theme,
}

// Option B: Dynamic Runtime Registration (no core edits needed)
// window.ValdevraCMS?.registerExternalTheme(${symbol}Theme, {
//   category: 'Custom',
//   autoAddToAccount: true,
//   autoActivate: true,
// });`;
}

export function buildSingleFileExternalPluginSnippet(options: StarterPluginOptions): string {
  const pluginId = toIdentifierBase(options.id);
  const pluginName = options.name.trim() || 'External Valdevra Plugin';
  const author = options.author?.trim() || 'External Author';
  const description =
    options.description?.trim() || 'Standalone external plugin ready to register with ValdevraCMS Pro.';
  const version = options.version?.trim() || '1.0.0';
  const symbolBase = toCamelPrefix(pluginId);
  const permissions = resolvePluginStarterPermissions(options);

  return `import React from 'react';
import { z } from 'zod';
import { API_VERSION, defineValdevraPlugin } from '@cmsvaldevra/sdk';

const settingsSchema = z.object({
  enabled: z.boolean(),
  label: z.string().min(1).max(60),
});

export const ${symbolBase}Plugin = defineValdevraPlugin({
  manifest: {
    id: '${pluginId}',
    name: '${pluginName}',
    version: '${version}',
    apiVersion: API_VERSION,
    author: '${author}',
    description: '${description.replace(/'/g, "\\'")}',
    permissions: [${permissions.map((p) => `'${p}'`).join(', ')}],
  },
  settings: {
    title: '${pluginName} Settings',
    schema: settingsSchema,
    defaults: { enabled: true, label: '${pluginName}' },
  },
  slots: (_api, ctx) => [
    {
      slotName: 'frontend.afterContent',
      priority: 20,
      Component: ({ context }) => {
        if (!ctx.getSettings().enabled || !context.entry) return null;
        return (
          <div className="border px-4 py-3 text-xs" style={{ borderColor: 'var(--valdevra-border)' }}>
            {ctx.getSettings().label}
          </div>
        );
      },
    },
  ],
});

// Register dynamically from any external script:
// window.ValdevraCMS?.registerExternalPlugin(${symbolBase}Plugin, {
//   category: 'External',
//   autoAddToAccount: true,
//   autoActivate: true,
// });
`;
}

export function buildSingleFileExternalThemeSnippet(options: StarterThemeOptions): string {
  const themeId = toIdentifierBase(options.id);
  const themeName = options.name.trim() || 'External Valdevra Theme';
  const author = options.author?.trim() || 'Theme Studio';
  const description =
    options.description?.trim() || 'Standalone external theme compliant with @cmsvaldevra/sdk.';
  const version = options.version?.trim() || '1.0.0';
  const darkMode = Boolean(options.darkMode);
  const symbolBase = toCamelPrefix(themeId);

  return `import React from 'react';
import { z } from 'zod';
import {
  MANDATORY_THEME_SLOTS,
  ThemeBlockRenderer,
  ValdevraSlot,
  buildThemeSlotContext,
  defineValdevraTheme,
  getLocalizedContent,
  type ValdevraThemeShellProps,
  type ValdevraThemeTemplateProps,
} from '@cmsvaldevra/sdk';

const customizerSchema = z.object({
  accentColor: z.string().min(4),
  containerWidth: z.enum(['1040px', '1200px', '1280px']),
  showSidebar: z.boolean(),
});

function Shell(props: ValdevraThemeShellProps) {
  const slotCtx = buildThemeSlotContext(props);
  return (
    <div style={{ backgroundColor: 'var(--valdevra-bg)', color: 'var(--valdevra-text)' }}>
      <ValdevraSlot name="frontend.head" context={slotCtx} />
      <header className="border-b px-6 py-4" style={{ borderColor: 'var(--valdevra-border)' }}>
        <ValdevraSlot name="frontend.header" context={slotCtx} />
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
}

function View(props: ValdevraThemeTemplateProps) {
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
}

export const ${symbolBase}Theme = defineValdevraTheme({
  manifest: {
    id: '${themeId}',
    name: '${themeName}',
    version: '${version}',
    author: '${author}',
    description: '${description.replace(/'/g, "\\'")}',
    supports: { darkMode: ${darkMode}, menus: ['primary', 'footer'], widgetAreas: [...MANDATORY_THEME_SLOTS] },
  },
  tokens: {
    colors: {
      background: '${darkMode ? '#0F172A' : '#FFFFFF'}',
      surface: '${darkMode ? '#1E293B' : '#F8FAFC'}',
      surfaceMuted: '${darkMode ? '#0B1220' : '#F1F5F9'}',
      text: '${darkMode ? '#F8FAFC' : '#0F172A'}',
      textMuted: '${darkMode ? '#94A3B8' : '#64748B'}',
      border: '${darkMode ? '#334155' : '#E2E8F0'}',
      accent: '${darkMode ? '#38BDF8' : '#1E3A8A'}',
      accentText: '${darkMode ? '#0F172A' : '#FFFFFF'}',
    },
    typography: { displayFont: 'serif', bodyFont: 'sans-serif', monoFont: 'monospace' },
    spacing: { containerMax: '1200px', sectionGap: '2.5rem' },
    radii: { card: '0.5rem', button: '0.375rem' },
  },
  customizer: {
    schema: customizerSchema,
    defaults: { accentColor: '${darkMode ? '#38BDF8' : '#1E3A8A'}', containerWidth: '1200px', showSidebar: true },
  },
  templates: { Shell, Home: View, Single: View, Page: View, Archive: View, Search: View, NotFound: () => <div>Not Found</div> },
});

// Register dynamically from any external script:
// window.ValdevraCMS?.registerExternalTheme(${symbolBase}Theme, { autoAddToAccount: true, autoActivate: true });
`;
}

export function buildCompleteSdkHandbookMarkdown(): string {
  const apiSections = STANDARD_PLUGIN_API_DOCS.map(
    (doc) =>
      `### ${doc.namespace} (${doc.title})\n- **Permission**: \`${doc.permission}\`\n- **Signature**: \`${doc.signature}\`\n- ${doc.description}\n\n\`\`\`ts\n${doc.example}\n\`\`\``
  ).join('\n\n');

  const cssVars = STANDARD_CSS_TOKENS.map(
    (t) => `- \`${t.variable}\` -> \`${t.tokenPath}\`: ${t.purpose}`
  ).join('\n');

  return `# ValdevraCMS Pro External Developer SDK Handbook (@cmsvaldevra/sdk v${API_VERSION})

> **IMPORTANT — MANDATORY ACCEPTANCE NOTICE**
> ${MANDATORY_EXTENSION_NOTICE.subheadline}
>
> - **Structure**: Keep the exact canonical folder & file layout (\`src/plugins/<id>/\` or \`src/themes/<id>/\`, plus \`.valdevra.json\` for browser uploads) with \`manifest.id\` matching the folder name verbatim.
> - **SDK Boundary**: Use **only** the official \`@cmsvaldevra/sdk\` v${API_VERSION} API. Core, app, and sibling imports are rejected.
> - **No External Backend APIs**: Direct \`fetch()\`, \`XMLHttpRequest\`, \`WebSocket\`, \`EventSource\`, \`sendBeacon()\`, and \`axios\` calls are blocked. Optional public \`https://\` APIs may only be added visually by an administrator in **Admin → Settings & Backup → External API Connections**.
> - **Security & Error Verification**: Every upload must pass all 6 local pre-install verification gates (including an isolated dry-run) before ValdevraCMS Pro accepts it.

## 1. Architectural Rules
1. Import all types and builders exclusively from \`@cmsvaldevra/sdk\`. Never import internal \`@valdevra/core\`, \`@valdevra/types\`, \`src/core/*\`, or \`src/modules/*\` files.
2. Folder names under \`src/plugins/<id>/\` and \`src/themes/<id>/\` must match \`manifest.id\` (kebab-case) and export \`default\` from \`index.tsx\`.
3. Declare least-privilege permissions in \`manifest.ts\` for every protected \`ValdevraPluginAPI\` call.
4. Store static assets inside each extension's own \`assets/\` folder for 100% self-containment.
5. Themes must scope all custom CSS tokens to \`[data-valdevra-surface="frontend"]\` and implement all 7 required templates (\`Shell\`, \`Home\`, \`Single\`, \`Page\`, \`Archive\`, \`Search\`, \`NotFound\`) + 6 mandatory \`frontend.*\` \`<ValdevraSlot />\` zones.
6. Never include external backend API calls or hardcoded secrets. Verify allowlisted URLs via \`api.settings.getAllowedExternalApis()\` and \`api.security.isExternalApiAllowed(url)\`.

## 2. Standard Plugin Folder Layout
${STANDARD_PLUGIN_STRUCTURE.map((e) => `- \`${e.path}\` (${e.required ? 'required' : 'optional'}): ${e.purpose}`).join('\n')}

## 3. Standard Theme Folder Layout
${STANDARD_THEME_STRUCTURE.map((e) => `- \`${e.path}\` (${e.required ? 'required' : 'optional'}): ${e.purpose}`).join('\n')}

## 4. Complete TypeScript Contracts
\`\`\`ts
${VALDEVRA_SDK_TYPE_CONTRACTS}
\`\`\`

## 5. ValdevraPluginAPI Reference (${STANDARD_PLUGIN_API_DOCS.length} Endpoints)
${apiSections}

## 6. Scoped Theme CSS Variables
${cssVars}

## 7. Zero-Edit Auto-Discovery, Portable Packages & Runtime Registration
- **Workspace Drop-In Auto-Discovery**: Place a compliant folder in \`src/plugins/<id>/\` or \`src/themes/<id>/\` with \`export default\` in \`index.tsx\` — discovered and validated automatically.
- **Portable External Package (\`.valdevra.json\`)**: Import JSON packages directly inside Admin -> Plugins -> Developer API (\`Validator & Importer\`) with IndexedDB persistence across reloads.
- **Runtime JavaScript Bridge**: Call \`window.ValdevraCMS.registerExternalPlugin(plugin, { category, tags, autoAddToAccount, autoActivate })\` or \`window.ValdevraCMS.registerExternalTheme(theme, { category, tags, autoAddToAccount, autoActivate })\`.
- **Local Offline SDK Exports**: Download or copy JSON, Markdown, \`.d.ts\`, and Draft 2020-12 JSON Schemas directly inside **Admin -> Plugins -> Developer API -> SDK Types & Runtime** (zero external backend HTTP API routes).
- **Visual External API Allowlist**: Optional external HTTPS endpoints are blocked by default and may only be added visually inside **Admin -> Settings -> External API Connections**.
- **Mandatory Pre-Install Verification**: Every plugin or theme runs through 6 local security & error gates (\`verifyExtensionBeforeInstall()\`) with automatic rollback if live activation fails.

## 8. Standard Error Codes
${STANDARD_ERROR_CODES_DOCS.map((e) => `- \`${e.code}\` (${e.errorClass}): ${e.trigger} _Recovery:_ ${e.recovery}`).join('\n')}
`;
}

export function buildFolderStructureSpecMarkdown(): string {
  return `# ValdevraCMS Pro Standard Folder & Isolation Specification (SDK v${API_VERSION})

## Mandatory Rules
1. Folder name MUST be lowercase \`kebab-case\` and match \`manifest.id\` verbatim.
2. Entry file \`index.tsx\` MUST export \`default\` built via \`defineValdevraPlugin()\` or \`defineValdevraTheme()\`.
3. Import exclusively from \`@cmsvaldevra/sdk\` — never import \`@valdevra/core\`, \`@valdevra/types\`, \`src/core/*\`, \`src/modules/*\`, or \`src/server/*\`.
4. Never import directly from sibling \`src/plugins/<other>\` or \`src/themes/<other>\` folders; use \`api.services\` or \`api.hooks\`.
5. Keep static files in \`assets/\` and translation JSON files in \`locales/\`.
6. Pin valid SemVer (\`X.Y.Z\`) on \`manifest.version\` and compatible \`manifest.apiVersion\` (\`${API_VERSION}\`).

## Plugin Directory (\`src/plugins/<plugin-id>/\`)
${STANDARD_PLUGIN_STRUCTURE.map((e) => `- \`${e.path}\` (**${e.required ? 'required' : 'optional'}**): ${e.purpose}`).join('\n')}

## Theme Directory (\`src/themes/<theme-id>/\`)
${STANDARD_THEME_STRUCTURE.map((e) => `- \`${e.path}\` (**${e.required ? 'required' : 'optional'}**): ${e.purpose}`).join('\n')}

## Pre-Import Automated Verification (100% Local)
- Audit registered extensions locally inside **Admin -> Plugins -> Developer API -> Folders & Auto-Discovery** (zero backend HTTP requests).
- Validate external folders & source code before upload: **Admin -> Plugins -> Developer API -> Validator & Importer -> External Folder Structure Validator** or programmatically via \`verifyExtensionBeforeInstall()\`.
`;
}

export function buildPluginIntegrationGuideMarkdown(): string {
  const apiList = STANDARD_PLUGIN_API_DOCS.map(
    (doc) =>
      `### ${doc.namespace} — ${doc.title}\n- Permission: \`${doc.permission}\`\n- Signature: \`${doc.signature}\`\n\n${doc.description}\n\n\`\`\`ts\n${doc.example}\n\`\`\``
  ).join('\n\n');

  return `# ValdevraCMS Pro Plugin Integration Guide (@cmsvaldevra/sdk v${API_VERSION})

## Lifecycle & Isolation Guarantees
- \`onInstall(api)\`: Runs once on first installation.
- \`onUpdate(api, previousVersion)\`: Runs automatically before activation when \`manifest.version\` changes.
- \`onActivate(api)\`: Main registration hook; every slot, route, hook, block, service, and command is tracked for zero-leak automatic disposal and rolled back transactionally if an error is thrown.
- \`onDeactivate(api)\`: Optional teardown hook executed before registry disposal.
- \`onUninstall(api)\`: Invoked when the plugin is removed from an account or purged.
- **Scoped Storage Quota**: 2 MB isolated bucket per plugin (\`api.storage.maxBytes\`), throwing \`STORAGE_QUOTA_EXCEEDED\` if exceeded.

## Available Permissions (${ValdevraPermissionEnum.length})
\`${ValdevraPermissionEnum.join('`, `')}\`

## ValdevraPluginAPI Reference (${STANDARD_PLUGIN_API_DOCS.length} Endpoints)
${apiList}

## Error Codes
${STANDARD_ERROR_CODES_DOCS.map((e) => `- \`${e.code}\`: ${e.trigger} (${e.recovery})`).join('\n')}
`;
}

export function buildThemeIntegrationGuideMarkdown(): string {
  return `# ValdevraCMS Pro Theme Integration Guide (@cmsvaldevra/sdk v${API_VERSION})

## Required Templates
Every theme MUST implement \`Shell\`, \`Home\`, \`Single\`, \`Page\`, \`Archive\`, and \`NotFound\` (plus recommended \`Search\`) in \`src/themes/<theme-id>/templates/index.tsx\`.

## Mandatory Frontend UI Slot Zones (${STANDARD_PLUGIN_SLOTS.frontend.length})
Render \`<ValdevraSlot name="..." context={slotCtx} />\` inside \`Shell\` for all 6 zones:
${STANDARD_PLUGIN_SLOTS.frontend.map((s) => `- \`${s}\``).join('\n')}

## Injected Template Props (${STANDARD_THEME_PROPS_DOCS.length})
${STANDARD_THEME_PROPS_DOCS.map((p) => `- \`${p.prop}\` (\`${p.type}\`): ${p.purpose}`).join('\n')}

## Scoped Frontend CSS Variables (${STANDARD_CSS_TOKENS.length})
Automatically injected onto \`[data-valdevra-surface="frontend"]\` so admin dashboard styles stay isolated:
${STANDARD_CSS_TOKENS.map((t) => `- \`${t.variable}\` -> \`${t.tokenPath}\`: ${t.purpose}`).join('\n')}

## Customizer & Dark Mode Rules
1. Define live Theme Settings using \`defineThemeCustomizer({ schema, defaults })\` with Zod validation.
2. Always pass \`props.sanitizeHtml\` and \`props.sanitizeUrl\` to \`<ThemeBlockRenderer />\`.
3. Resolve translated entry titles, fields, and blocks via \`getLocalizedContent(entry, props.locale)\`.
4. Navigate internally via \`props.onNavigate(href)\` (never full page reloads for internal slugs).
`;
}

export function buildExternalBuilderPromptMarkdown(
  kind: 'plugin' | 'theme',
  options: {
    id: string;
    name: string;
    author?: string;
    version?: string;
    description?: string;
    permissions?: readonly string[];
    darkMode?: boolean;
  }
): string {
  const cleanId = toIdentifierBase(options.id);
  const version = options.version?.trim() || '1.0.0';
  const author = options.author?.trim() || 'External Developer';
  const description = options.description?.trim() || 'Custom ValdevraCMS Pro extension.';

  if (kind === 'plugin') {
    const perms = options.permissions?.length
      ? options.permissions.join(', ')
      : 'settings:read, settings:write, ui:slots';
    return `# External Plugin Specification — ${options.name}

Build a standalone, zero-core-dependency ValdevraCMS Pro **plugin** following \`@cmsvaldevra/sdk\` v${API_VERSION}.

## Target Metadata
- **Folder**: \`src/plugins/${cleanId}/\`
- **Manifest ID**: \`${cleanId}\` (must match folder name)
- **Display Name**: ${options.name}
- **Version**: \`${version}\` (SemVer)
- **API Version**: \`${API_VERSION}\`
- **Author**: ${author}
- **Description**: ${description}
- **Declared Permissions**: \`${perms}\`

## Required Files & Strict Constraints
1. \`manifest.ts\` using \`definePluginManifest(...)\`
2. \`index.tsx\` with \`export default defineValdevraPlugin({ ... })\`
3. Optional modules: \`types.ts\`, \`settings.ts\`, \`services.ts\`, \`hooks.ts\`, \`components/\`, \`assets/\`, \`locales/\`, \`README.md\`
4. **NEVER** import from \`@valdevra/core\`, \`@valdevra/types\`, \`src/core/*\`, \`src/modules/*\`, \`src/server/*\`, or sibling \`src/plugins/*\` folders.
5. Import all types, components, and builders exclusively from \`@cmsvaldevra/sdk\`.
6. Use \`api.security.sanitizeHtml\` / \`api.security.sanitizeUrl\` for any untrusted content.
7. Respect the 2 MB isolated storage quota (\`api.storage\`) and implement \`onUpdate(api, prevVersion)\` for versioned schema migrations.
8. **Verified Local NPM Libraries**: You may declare optional \`npmDependencies\` in \`manifest.ts\` and resolve bundled offline-safe packages via \`api.libs.require(name)\` or \`await api.libs.load(name)\` (${BUILTIN_NPM_LIBRARIES_META.map((l) => `\`${l.name}@${l.version}\``).join(', ')}). Never import raw HTTP/WebSocket clients (\`axios\`, \`node-fetch\`, \`ws\`, \`got\`, \`ky\`), Node runtime modules (\`fs\`, \`child_process\`, \`node:*\`), or host/AI internals (\`next\`, \`@google/genai\`, \`openai\`), and never load packages from remote CDNs.

## Delivery
Output either:
- The complete \`src/plugins/${cleanId}/\` folder (ready for zero-edit auto-discovery or folder validation), OR
- A portable \`${cleanId}.valdevra.json\` package (\`packageFormat: "valdevra-external-plugin"\`) ready to upload in Admin -> Plugins -> Developer API -> Validator & Importer.
`;
  }

  return `# External Theme Specification — ${options.name}

Build a standalone, zero-core-dependency ValdevraCMS Pro **theme** following \`@cmsvaldevra/sdk\` v${API_VERSION}.

## Target Metadata
- **Folder**: \`src/themes/${cleanId}/\`
- **Manifest ID**: \`${cleanId}\` (must match folder name)
- **Display Name**: ${options.name}
- **Version**: \`${version}\` (SemVer)
- **API Version**: \`${API_VERSION}\`
- **Author**: ${author}
- **Dark Mode Default**: ${Boolean(options.darkMode)}
- **Description**: ${description}

## Required Files & Strict Constraints
1. \`manifest.ts\` using \`defineThemeManifest(...)\` declaring all 6 \`MANDATORY_THEME_SLOTS\`
2. \`tokens.ts\` supplying all 15 scoped \`--valdevra-*\` token values
3. \`customizer.ts\` using \`defineThemeCustomizer({ schema, defaults })\`
4. \`templates/index.tsx\` exporting \`Shell\`, \`Home\`, \`Single\`, \`Page\`, \`Archive\`, \`Search\`, and \`NotFound\`
5. \`index.tsx\` with \`export default defineValdevraTheme({ ... })\`
6. Optional modules: \`components/\`, \`assets/\`, \`locales/\`, \`README.md\`
7. **NEVER** import from \`@valdevra/core\`, \`@valdevra/types\`, \`src/core/*\`, \`src/modules/*\`, \`src/server/*\`, or sibling theme folders.
8. Render all 6 \`<ValdevraSlot />\` zones in \`Shell\` (\`${STANDARD_PLUGIN_SLOTS.frontend.join('`, `')}\`), render blocks via \`<ThemeBlockRenderer />\`, and resolve i18n via \`getLocalizedContent(entry, props.locale)\`.

## Delivery
Output either the complete \`src/themes/${cleanId}/\` folder or a portable \`${cleanId}.valdevra.json\` (\`packageFormat: "valdevra-external-theme"\`).
`;
}

export function formatExtensionBundleAsText(files: GeneratedFileSpec[]): string {
  return files
    .map((f) => `/* === FILE: ${f.path} === */\n${f.content.trimEnd()}`)
    .join('\n\n');
}

export interface ComplianceRulePillar {
  id: string;
  number: string;
  title: string;
  summary: string;
  requiredContract: string;
  rejectedExample: string;
}

export interface PreInstallGateDoc {
  id: string;
  step: string;
  title: string;
  description: string;
  blocksOn: string;
}

export interface CommonRejectionDoc {
  id: string;
  issue: string;
  whyBlocked: string;
  fix: string;
}

export const MANDATORY_EXTENSION_NOTICE: {
  readonly headline: string;
  readonly shortHeadline: string;
  readonly subheadline: string;
  readonly packageExtension: string;
  readonly sdkImport: string;
  readonly apiVersion: string;
  readonly pillars: readonly ComplianceRulePillar[];
  readonly gates: readonly PreInstallGateDoc[];
  readonly commonRejections: readonly CommonRejectionDoc[];
} = {
  headline: 'Mandatory Notice: Keep the Exact ValdevraCMS Pro Structure & SDK API',
  shortHeadline: 'Required Extension Structure & Local-Only SDK Contract',
  subheadline:
    'Every user-built plugin and theme must keep the exact ValdevraCMS Pro folder structure, import exclusively from @cmsvaldevra/sdk (v1.0.0), and operate strictly locally with zero external backend APIs. Packages that alter required files, bypass the SDK, invoke unapproved network requests, or raise runtime errors are blocked automatically before installation.',
  packageExtension: '.valdevra.json',
  sdkImport: '@cmsvaldevra/sdk',
  apiVersion: API_VERSION,
  pillars: [
    {
      id: 'exact-structure',
      number: '01',
      title: 'Exact Folder & File Structure',
      summary:
        'Keep the canonical plugin or theme directory layout unchanged. The folder name must be lowercase kebab-case and match manifest.id verbatim, with a default export in index.tsx.',
      requiredContract:
        'Plugins: manifest.ts + index.tsx · Themes: manifest.ts + tokens.ts + customizer.ts + templates/index.tsx + index.tsx · Portable uploads: package.valdevra.json',
      rejectedExample:
        'Mismatched folder name vs manifest.id, missing export default, or omitted theme templates/slots.',
    },
    {
      id: 'official-sdk-only',
      number: '02',
      title: 'Official @cmsvaldevra/sdk API Only',
      summary:
        'Communicate with the CMS exclusively through @cmsvaldevra/sdk (or window.ValdevraCMS at runtime) and declare every required capability inside manifest.permissions.',
      requiredContract:
        'import { defineValdevraPlugin, defineValdevraTheme, ValdevraSlot, API_VERSION } from "@cmsvaldevra/sdk"',
      rejectedExample:
        'Direct imports from @valdevra/core, @valdevra/types, src/core/*, src/modules/*, src/server/*, or sibling plugins/themes, or calling undeclared api.* methods.',
    },
    {
      id: 'no-external-backend',
      number: '03',
      title: 'Zero External Backend APIs',
      summary:
        'ValdevraCMS Pro contains zero external backend HTTP API routes. Optional external HTTPS endpoints may only be added visually by an administrator in Admin → Settings & Backup → External API Connections.',
      requiredContract:
        'Check visual allowlist via api.settings.getAllowedExternalApis() and api.security.isExternalApiAllowed(url). Store zero secrets or API keys.',
      rejectedExample:
        'Raw fetch(), XMLHttpRequest, WebSocket, EventSource, navigator.sendBeacon(), axios, http:// URLs, localhost/private IPs, or hardcoded credentials.',
    },
    {
      id: 'pre-install-guard',
      number: '04',
      title: 'Mandatory Security & Error Verification',
      summary:
        'Every uploaded package passes a 6-gate local verification check and an isolated runtime dry-run before installation is enabled. Live activation errors trigger automatic transactional rollback.',
      requiredContract:
        '100% pass across Schema, Payload Security, Source Audit, Dependency/Theme Tokens, Sandbox Dry-Run, and Integrity checks.',
      rejectedExample:
        'Inline <script> tags, javascript: URLs, prototype pollution keys, dynamic eval/Function, circular dependencies, or throwing onActivate() hooks.',
    },
  ],
  gates: [
    {
      id: 'schema-manifest',
      step: '01',
      title: 'Manifest & Package Schema',
      description:
        'Validates packageFormat, kebab-case ID, strict SemVer version (X.Y.Z), compatible apiVersion (1.0.0), declared permissions, and expected plugin/theme kind.',
      blocksOn: 'Missing required fields, malformed IDs, incompatible API major version, or wrong package kind.',
    },
    {
      id: 'security-payload',
      step: '02',
      title: 'Payload Security & External API Scan',
      description:
        'Recursively inspects the entire package payload (with depth and node caps) for XSS scripts, unsafe URLs, prototype keys, and external URLs outside the visual Settings allowlist.',
      blocksOn: 'Script injection, event handler attributes, javascript:/data: links, __proto__ keys, or unapproved external URLs.',
    },
    {
      id: 'source-audit',
      step: '03',
      title: 'Static Source Code Audit',
      description:
        'When inspecting folders or .zip archives, scans source files for forbidden core/sibling imports, dynamic code execution, and raw network calls.',
      blocksOn: 'fetch(), XMLHttpRequest, WebSocket, EventSource, sendBeacon(), axios, eval(), new Function(), or innerHTML.',
    },
    {
      id: 'deps-or-theme',
      step: '04',
      title: 'Dependencies or Theme Token Audit',
      description:
        'For plugins, checks dependency declarations and circular graphs. For themes, validates all 15 scoped --valdevra-* CSS variables, safe CSS values, and all 6 mandatory frontend slot zones.',
      blocksOn: 'Circular plugin dependencies, unsafe CSS tokens (url()/expression()), or missing mandatory theme slots.',
    },
    {
      id: 'sandbox-dry-run',
      step: '05',
      title: 'Isolated Sandbox Dry-Run',
      description:
        'Executes the candidate extension inside a disposable in-memory kernel harness without touching live site state, verifying activation, rendering, and clean disposal.',
      blocksOn: 'Any uncaught exception, permission violation, invalid block/slot registration, or template crash.',
    },
    {
      id: 'integrity',
      step: '06',
      title: 'Integrity & Checksum Verification',
      description:
        'Computes and verifies the deterministic SHA-256 package checksum and checks any attached publisher signature metadata.',
      blocksOn: 'Tampered package content, mismatched checksum digest, or invalid signature envelope.',
    },
  ],
  commonRejections: [
    {
      id: 'rej-folder-id',
      issue: 'Folder name does not match manifest.id',
      whyBlocked: 'Auto-discovery and folder validation require identical lowercase kebab-case identifiers.',
      fix: 'Rename either the folder or manifest.id so both match exactly (for example, acme-reading-guide).',
    },
    {
      id: 'rej-core-import',
      issue: 'Importing from @valdevra/core, src/core/*, or another extension',
      whyBlocked: 'Breaks microkernel isolation and causes compatibility failures across CMS updates.',
      fix: 'Replace internal imports with @cmsvaldevra/sdk and use api.services / api.hooks for cross-plugin features.',
    },
    {
      id: 'rej-raw-fetch',
      issue: 'Calling fetch(), axios, or WebSocket directly',
      whyBlocked: 'ValdevraCMS Pro forbids hidden external backend calls inside plugins and themes.',
      fix: 'Remove raw network clients. For approved public HTTPS services, add the endpoint visually in Admin → Settings → External API Connections.',
    },
    {
      id: 'rej-missing-perm',
      issue: 'Calling an api.* method without manifest permission',
      whyBlocked: 'The frozen API proxy enforces least-privilege permissions and throws VALDEVRA_PERMISSION_DENIED.',
      fix: 'Declare the exact permission (such as ui:slots or settings:read) inside manifest.permissions.',
    },
    {
      id: 'rej-theme-slots',
      issue: 'Theme omits required slots or CSS tokens',
      whyBlocked: 'Active plugins depend on all 6 mandatory frontend.* ValdevraSlot zones and 15 --valdevra-* variables.',
      fix: 'Render all 6 <ValdevraSlot /> zones in Shell and export all 15 scoped tokens inside tokens.ts.',
    },
    {
      id: 'rej-unsafe-html',
      issue: 'Inline <script> tags or unescaped HTML in package JSON',
      whyBlocked: 'Blocked by Gate 2 Payload Security Scan to protect both the storefront and admin panel.',
      fix: 'Remove script tags/event handlers and sanitize dynamic markup with api.security.sanitizeHtml().',
    },
  ],
};

export function buildMandatoryComplianceNoticeMarkdown(): string {
  const pillarLines = MANDATORY_EXTENSION_NOTICE.pillars
    .map(
      (p) =>
        `### ${p.number}. ${p.title}\n${p.summary}\n- **Required**: \`${p.requiredContract}\`\n- **Rejected**: ${p.rejectedExample}`
    )
    .join('\n\n');

  const gateLines = MANDATORY_EXTENSION_NOTICE.gates
    .map(
      (g) => `| ${g.step} | ${g.title} | ${g.description} | ${g.blocksOn} |`
    )
    .join('\n');

  const pluginRows = STANDARD_PLUGIN_STRUCTURE.map(
    (e) => `| \`${e.path}\` | ${e.required ? 'Required' : 'Optional'} | ${e.purpose} |`
  ).join('\n');

  const themeRows = STANDARD_THEME_STRUCTURE.map(
    (e) => `| \`${e.path}\` | ${e.required ? 'Required' : 'Optional'} | ${e.purpose} |`
  ).join('\n');

  const rejectionRows = MANDATORY_EXTENSION_NOTICE.commonRejections
    .map((r) => `- **${r.issue}**: ${r.whyBlocked} *Fix*: ${r.fix}`)
    .join('\n');

  return `# ${MANDATORY_EXTENSION_NOTICE.headline}

> **ValdevraCMS Pro · Official SDK \`${MANDATORY_EXTENSION_NOTICE.sdkImport}\` v${MANDATORY_EXTENSION_NOTICE.apiVersion} · Local-Only Runtime**
>
> ${MANDATORY_EXTENSION_NOTICE.subheadline}

---

## Mandatory Acceptance Rules

${pillarLines}

---

## Standard Plugin Folder Structure (\`src/plugins/<plugin-id>/\`)

| Path | Requirement | Purpose |
| --- | --- | --- |
${pluginRows}

## Standard Theme Folder Structure (\`src/themes/<theme-id>/\`)

| Path | Requirement | Purpose |
| --- | --- | --- |
${themeRows}

---

## 6-Gate Local Pre-Install Verification Pipeline

| Step | Verification Gate | What Is Checked | Automatically Blocked When |
| --- | --- | --- | --- |
${gateLines}

---

## External API Policy (Visual Settings Only)

- ValdevraCMS Pro ships with **zero backend HTTP API routes** and **zero active external APIs** by default.
- Administrators with \`settings:write\` permission may optionally add public \`https://\` API base URLs visually inside **Admin → Settings & Backup → External API Connections**.
- \`http://\`, embedded credentials, \`localhost\`, \`127.*\`, private RFC 1918 networks, link-local addresses, \`*.local\`, and \`*.internal\` hostnames are always rejected.
- Never store API keys, tokens, or passwords inside a theme, plugin, or \`.valdevra.json\` package.

---

## Common Rejection Errors & How to Fix Them

${rejectionRows}
`;
}
