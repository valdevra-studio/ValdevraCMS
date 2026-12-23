import test from 'node:test';
import assert from 'node:assert/strict';
import { API_VERSION, ValdevraPermissionError, type ValdevraPlugin, type ValdevraTheme } from '@cmsvaldevra/sdk';
import { ValdevraKernel } from '../kernel';
import { createSeedState, MemoryDataAdapter, migratePersistedState } from '../storage/adapter';
import { sanitizeHtml, sanitizeUrl } from '../security/sanitizer';
import { checkPluginCompliance, checkThemeCompliance } from '../compliance';
import { resolvePluginOrder } from '../semver';
import { z } from '@/src/valdevra/zodCompat';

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

test('Capability-Enforced Frozen API Proxy blocks undeclared permissions and freezes API objects', async () => {
  const kernel = new ValdevraKernel({
    adapter: new MemoryDataAdapter(createSeedState()),
    disableBroadcast: true,
  });
  kernel.registerTheme(createDummyTheme('valdevra-core-theme'));
  kernel.registerTheme(createDummyTheme('valdevra-minimal'));

  let caughtError: unknown = null;
  let apiFrozen = false;
  let hooksFrozen = false;

  const restrictedPlugin: ValdevraPlugin = {
    manifest: {
      id: 'restricted-plugin',
      name: 'Restricted Plugin',
      version: '1.0.0',
      apiVersion: API_VERSION,
      author: 'Tester',
      description: 'Has only hooks:read',
      permissions: ['hooks:read'],
    },
    async onActivate(api) {
      apiFrozen = Object.isFrozen(api);
      hooksFrozen = Object.isFrozen(api.hooks);
      try {
        await api.storage.set('secret', '123');
      } catch (err) {
        caughtError = err;
      }
    },
  };

  kernel.registerPlugin(restrictedPlugin);
  await kernel.boot();
  await kernel.activatePlugin('restricted-plugin');

  assert.equal(apiFrozen, true);
  assert.equal(hooksFrozen, true);
  assert.ok(caughtError instanceof ValdevraPermissionError);
  assert.equal((caughtError as ValdevraPermissionError).requiredPermission, 'storage:write');
});

test('Transactional Rollback purges partial registrations when onActivate throws halfway', async () => {
  const kernel = new ValdevraKernel({
    adapter: new MemoryDataAdapter(createSeedState()),
    disableBroadcast: true,
  });
  kernel.registerTheme(createDummyTheme('valdevra-core-theme'));
  kernel.registerTheme(createDummyTheme('valdevra-minimal'));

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
        id: 'route-1',
        path: '/admin/crash-1',
        title: 'Crash 1',
        Component: () => null,
      });
      api.routes.registerAdminRoute({
        id: 'route-2',
        path: '/admin/crash-2',
        title: 'Crash 2',
        Component: () => null,
      });
      api.hooks.addAction('content:afterSave', () => {});
      api.commands.registerCommand({
        id: 'crash-cmd',
        label: 'Crash Cmd',
        action: () => {},
      });
      throw new Error('Simulated mid-activation failure');
    },
  };

  kernel.registerPlugin(crashingPlugin);
  await kernel.boot();
  const ok = await kernel.activatePlugin('crashing-plugin');

  assert.equal(ok, false);
  const snap = kernel.getSnapshot();
  assert.equal(snap.enabledPlugins.includes('crashing-plugin'), false);
  assert.equal(snap.adminRoutes.some((r) => r.path.startsWith('/admin/crash')), false);
  assert.equal(snap.commands.some((c) => c.id === 'crash-cmd'), false);
  assert.equal(kernel.disposal.getCount('crashing-plugin'), 0);
});

test('DisposalRegistry performs zero-leak cleanup on deactivation even if plugin has no onDeactivate', async () => {
  const kernel = new ValdevraKernel({
    adapter: new MemoryDataAdapter(createSeedState()),
    disableBroadcast: true,
  });
  kernel.registerTheme(createDummyTheme('valdevra-core-theme'));
  kernel.registerTheme(createDummyTheme('valdevra-minimal'));

  const leakyPlugin: ValdevraPlugin = {
    manifest: {
      id: 'leaky-plugin',
      name: 'Leaky Plugin',
      version: '1.0.0',
      apiVersion: API_VERSION,
      author: 'Tester',
      description: 'Forgets to clean up manually',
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

  assert.equal(kernel.getSnapshot().adminMenuItems.some((m) => m.id === 'leaky-menu'), true);
  assert.equal(kernel.hooks.applyFilters('test:filter', 'base'), 'base-modified');

  await kernel.deactivatePlugin('leaky-plugin');

  assert.equal(kernel.disposal.getCount('leaky-plugin'), 0);
  assert.equal(kernel.getSnapshot().adminMenuItems.some((m) => m.id === 'leaky-menu'), false);
  assert.equal(kernel.getSnapshot().commands.some((c) => c.id === 'leaky-cmd'), false);
  assert.equal(kernel.hooks.applyFilters('test:filter', 'base'), 'base');
});

test('Isolated Hook Engine isolates throwing handlers and guards against infinite recursion', async () => {
  const kernel = new ValdevraKernel({
    adapter: new MemoryDataAdapter(createSeedState()),
    disableBroadcast: true,
  });
  kernel.registerTheme(createDummyTheme('valdevra-core-theme'));
  kernel.registerTheme(createDummyTheme('valdevra-minimal'));

  const pluginA: ValdevraPlugin = {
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
        throw new Error('Plugin A crashed inside filter');
      }, 5);

      let depthCount = 0;
      api.hooks.addAction('recursive:ping', async () => {
        depthCount += 1;
        await api.hooks.doAction('recursive:ping', depthCount);
      });
    },
  };

  let pluginBRan = false;
  const pluginB: ValdevraPlugin = {
    manifest: {
      id: 'plugin-b',
      name: 'Plugin B',
      version: '1.0.0',
      apiVersion: API_VERSION,
      author: 'Tester',
      description: 'Runs after Plugin A on same hook',
      permissions: ['hooks:read'],
    },
    onActivate(api) {
      api.hooks.addFilter<string>('content:beforeSave', (val) => {
        pluginBRan = true;
        return `${val}:ok`;
      }, 10);
    },
  };

  kernel.registerPlugin(pluginA);
  kernel.registerPlugin(pluginB);
  await kernel.boot();
  await kernel.activatePlugin('plugin-a');
  await kernel.activatePlugin('plugin-b');

  const out = kernel.hooks.applyFilters('content:beforeSave', 'draft');
  assert.equal(pluginBRan, true);
  assert.equal(out, 'draft:ok');

  // Recursion protection must halt cleanly without RangeError
  await kernel.hooks.doAction('recursive:ping');
  assert.equal(
    kernel.getSnapshot().diagnostics.some((d) => d.message.includes('Max recursion depth')),
    true
  );
});

test('Self-Healing Boot prunes missing plugins and falls back from missing theme to valdevra-core-theme', async () => {
  const corrupted = createSeedState();
  corrupted.activeThemeId = 'deleted-corrupted-theme';
  corrupted.enabledPlugins = ['ghost-plugin-1', 'ghost-plugin-2'];

  const kernel = new ValdevraKernel({
    adapter: new MemoryDataAdapter(corrupted),
    disableBroadcast: true,
  });
  kernel.registerTheme(createDummyTheme('valdevra-core-theme'));

  await kernel.boot();
  const snap = kernel.getSnapshot();

  assert.equal(snap.booted, true);
  assert.equal(snap.activeThemeId, 'valdevra-core-theme');
  assert.equal(snap.enabledPlugins.includes('ghost-plugin-1'), false);
  assert.equal(
    snap.diagnostics.some((d) => d.source === 'self-heal'),
    true
  );
});

test('Route Collision Detection deterministically resolves winner by priority and logs collision', async () => {
  const kernel = new ValdevraKernel({
    adapter: new MemoryDataAdapter(createSeedState()),
    disableBroadcast: true,
  });
  kernel.registerTheme(createDummyTheme('valdevra-core-theme'));

  const p1: ValdevraPlugin = {
    manifest: {
      id: 'route-low',
      name: 'Low Priority',
      version: '1.0.0',
      apiVersion: API_VERSION,
      author: 'Test',
      description: 'Priority 20',
      permissions: ['routes:admin'],
    },
    onActivate(api) {
      api.routes.registerAdminRoute({
        id: 'r-low',
        path: '/admin/shared',
        title: 'Low',
        priority: 20,
        Component: () => null,
      });
    },
  };

  const p2: ValdevraPlugin = {
    manifest: {
      id: 'route-high',
      name: 'High Priority',
      version: '1.0.0',
      apiVersion: API_VERSION,
      author: 'Test',
      description: 'Priority 5',
      permissions: ['routes:admin'],
    },
    onActivate(api) {
      api.routes.registerAdminRoute({
        id: 'r-high',
        path: '/admin/shared',
        title: 'High',
        priority: 5,
        Component: () => null,
      });
    },
  };

  kernel.registerPlugin(p1);
  kernel.registerPlugin(p2);
  await kernel.boot();
  await kernel.activatePlugin('route-low');
  await kernel.activatePlugin('route-high');

  const snap = kernel.getSnapshot();
  assert.equal(snap.routeCollisions.length, 1);
  assert.equal(snap.routeCollisions[0]?.winnerPlugin, 'route-high');
});

test('XSS Security Sanitizer strips scripts, event handlers, and javascript: URLs', () => {
  const dirtyHtml = '<p onclick="alert(1)">Hello</p><script>steal()</script><a href="javascript:alert(2)">Click</a>';
  const cleanHtml = sanitizeHtml(dirtyHtml);

  assert.equal(cleanHtml.includes('<script'), false);
  assert.equal(cleanHtml.includes('onclick'), false);
  assert.equal(cleanHtml.includes('javascript:'), false);
  assert.equal(cleanHtml.includes('<p>Hello</p>'), true);

  assert.equal(sanitizeUrl('javascript:alert(1)'), '#');
  assert.equal(sanitizeUrl('https://valdevracms.dev/docs'), 'https://valdevracms.dev/docs');
});

test('SDK Compliance Checker validates valid and invalid themes/plugins', () => {
  const validTheme = createDummyTheme('valdevra-minimal');
  const themeReport = checkThemeCompliance(validTheme);
  assert.equal(themeReport.valid, true);

  const invalidPlugin = {
    manifest: {
      id: 'Bad_ID',
      name: 'X',
      version: 'bad',
      apiVersion: '9.0.0',
      author: 'Test',
      description: 'Broken',
      permissions: [],
    },
  } as unknown as ValdevraPlugin;

  const pluginReport = checkPluginCompliance(invalidPlugin);
  assert.equal(pluginReport.valid, false);
});

test('Scheduled entries auto-publish when scheduledAt <= now on boot and media/menus APIs enforce permissions', async () => {
  const seed = createSeedState();
  seed.entries.push({
    id: 'entry-due-scheduled',
    typeId: 'post',
    title: 'Due Scheduled Article',
    slug: '/posts/due-scheduled',
    status: 'scheduled',
    scheduledAt: '2025-01-01T00:00:00.000Z',
    authorId: 'user-superadmin',
    fields: { excerpt: 'Should auto publish' },
    blocks: [],
    i18n: {},
    revisions: [],
    createdAt: '2025-01-01T00:00:00.000Z',
    updatedAt: '2025-01-01T00:00:00.000Z',
  });

  const kernel = new ValdevraKernel({
    adapter: new MemoryDataAdapter(seed),
    disableBroadcast: true,
  });
  kernel.registerTheme(createDummyTheme('valdevra-core-theme'));
  kernel.registerTheme(createDummyTheme('valdevra-minimal'));

  let deniedMedia: unknown = null;
  let deniedMenus: unknown = null;
  let listedMediaCount = 0;

  const mediaTester: ValdevraPlugin = {
    manifest: {
      id: 'media-reader',
      name: 'Media Reader',
      version: '1.0.0',
      apiVersion: API_VERSION,
      author: 'Test',
      description: 'Only has media:read',
      permissions: ['media:read'],
    },
    async onActivate(api) {
      const list = await api.media.list();
      listedMediaCount = list.length;
      try {
        await api.media.remove('media-1');
      } catch (err) {
        deniedMedia = err;
      }
      try {
        await api.menus.list();
      } catch (err) {
        deniedMenus = err;
      }
    },
  };

  kernel.registerPlugin(mediaTester);
  await kernel.boot();
  await kernel.activatePlugin('media-reader');

  const promoted = await kernel.getEntryById('entry-due-scheduled');
  assert.equal(promoted?.status, 'published');
  assert.ok(listedMediaCount > 0);
  assert.ok(deniedMedia instanceof ValdevraPermissionError);
  assert.equal((deniedMedia as ValdevraPermissionError).requiredPermission, 'media:write');
  assert.ok(deniedMenus instanceof ValdevraPermissionError);
  assert.equal((deniedMenus as ValdevraPermissionError).requiredPermission, 'menus:read');
});

test('Kernel introspection getters expose registered services, active hook channels, and versioned plugin storage buckets', async () => {
  const kernel = new ValdevraKernel({
    adapter: new MemoryDataAdapter(createSeedState()),
    disableBroadcast: true,
  });
  kernel.registerTheme(createDummyTheme('valdevra-core-theme'));

  const introspectPlugin: ValdevraPlugin = {
    manifest: {
      id: 'introspect-pro',
      name: 'Introspect Pro',
      version: '1.0.0',
      apiVersion: API_VERSION,
      author: 'Test',
      description: 'Registers service, hooks, and schema-versioned storage',
      permissions: ['services:register', 'hooks:read', 'storage:write', 'storage:read'],
    },
    async onActivate(api) {
      api.services.register('analytics:tracker', { track: () => true });
      api.hooks.addAction('content:afterSave', () => {});
      api.hooks.addFilter('frontend:renderMeta', (meta) => meta);
      await api.storage.set('pageviewCount', 42, 3);
    },
  };

  kernel.registerPlugin(introspectPlugin);
  await kernel.boot();
  await kernel.activatePlugin('introspect-pro');

  const services = kernel.listRegisteredServices();
  assert.equal(services.some((s) => s.key === 'analytics:tracker' && s.pluginId === 'introspect-pro'), true);

  const hooks = kernel.getHookSummary();
  assert.equal(hooks.actions.some((a) => a.name === 'content:afterSave' && a.count === 1), true);
  assert.equal(hooks.filters.some((f) => f.name === 'frontend:renderMeta' && f.count === 1), true);

  const storage = kernel.listPluginStorageSummary();
  const bucket = storage.find((b) => b.pluginId === 'introspect-pro');
  assert.ok(bucket);
  assert.equal(bucket.schemaVersion, 3);
  assert.deepEqual(bucket.keys, ['pageviewCount']);

  await kernel.deactivatePlugin('introspect-pro');
  assert.equal(kernel.listRegisteredServices().some((s) => s.key === 'analytics:tracker'), false);
  assert.equal(kernel.getHookSummary().actions.length, 0);
});

test('Content revision rollback restores prior title, blocks, and i18n snapshot without mutating earlier revisions', async () => {
  const kernel = new ValdevraKernel({
    adapter: new MemoryDataAdapter(createSeedState()),
    disableBroadcast: true,
  });
  kernel.registerTheme(createDummyTheme('valdevra-core-theme'));
  await kernel.boot();

  const v1 = await kernel.saveEntry(
    {
      typeId: 'post',
      title: 'Original Dispatch',
      slug: '/posts/original-dispatch',
      status: 'draft',
      fields: { category: 'Design' },
      blocks: [{ id: 'b-1', type: 'paragraph', data: { text: 'Initial draft body' } }],
      i18n: { fr: { title: 'Dépêche Originale' } },
    },
    'Initial release'
  );

  const v2 = await kernel.saveEntry(
    {
      ...v1,
      title: 'Edited Dispatch v2',
      status: 'published',
      blocks: [{ id: 'b-1', type: 'paragraph', data: { text: 'Edited body v2' } }],
      i18n: { fr: { title: 'Dépêche Modifiée' } },
    },
    'Updated headline'
  );

  const rev1 = v2.revisions.find((r) => r.version === 1);
  assert.ok(rev1);

  const restored = await kernel.rollbackEntryRevision(v2.id, rev1.id);
  assert.ok(restored);
  assert.equal(restored.title, 'Original Dispatch');
  assert.equal(restored.i18n?.fr?.title, 'Dépêche Originale');
  assert.equal(restored.blocks[0]?.data.text, 'Initial draft body');
  assert.equal(restored.revisions[0]?.note, 'Rolled back to v1');
  assert.equal(restored.revisions.length, 3);
});

test('Topological dependency resolver orders dependents after dependencies and flags missing dependencies', () => {
  const plugins = new Map<string, ValdevraPlugin>();
  const makePlugin = (id: string, version: string, dependencies?: Record<string, string>): ValdevraPlugin => ({
    manifest: {
      id,
      name: id,
      version,
      apiVersion: API_VERSION,
      author: 'Test',
      description: 'Dep test',
      permissions: [],
      dependencies,
    },
    onActivate() {},
  });

  plugins.set('core-mail', makePlugin('core-mail', '1.2.0'));
  plugins.set('newsletter', makePlugin('newsletter', '1.0.0', { 'core-mail': '^1.0.0' }));
  plugins.set('broken-addon', makePlugin('broken-addon', '1.0.0', { 'non-existent': '^1.0.0' }));

  const valid = resolvePluginOrder(plugins, ['newsletter', 'core-mail']);
  assert.equal(valid.errors.length, 0);
  assert.deepEqual(valid.orderedIds, ['core-mail', 'newsletter']);

  const invalid = resolvePluginOrder(plugins, ['broken-addon']);
  assert.equal(invalid.errors.some((e) => e.includes('requires missing dependency "non-existent"')), true);
});

test('Admin Governance maxRevisionsPerEntry caps revision history and editor:fields registers & disposes custom field types', async () => {
  const { coreAdminPlugin } = await import('../../modules/core-admin');
  const kernel = new ValdevraKernel({
    adapter: new MemoryDataAdapter(createSeedState()),
    disableBroadcast: true,
  });
  kernel.registerTheme(createDummyTheme('valdevra-core-theme'));
  kernel.registerPlugin(coreAdminPlugin);

  const fieldPlugin: ValdevraPlugin = {
    manifest: {
      id: 'custom-field-plugin',
      name: 'Custom Field Plugin',
      version: '1.0.0',
      apiVersion: API_VERSION,
      author: 'Test',
      description: 'Registers a custom color swatch field type',
      permissions: ['editor:fields'],
    },
    onActivate(api) {
      api.editor.registerFieldType({
        type: 'color-swatch',
        label: 'Color Swatch',
        Component: () => null,
      });
    },
  };
  kernel.registerPlugin(fieldPlugin);
  await kernel.boot();
  await kernel.activatePlugin('custom-field-plugin');

  assert.equal(kernel.getSnapshot().fieldTypes.some((f) => f.type === 'color-swatch'), true);

  await kernel.updatePluginSettings('valdevra-core-admin', { maxRevisionsPerEntry: 5 });

  let entry = await kernel.saveEntry({
    typeId: 'post',
    title: 'Revision Cap Test',
    slug: '/posts/rev-cap-test',
    status: 'draft',
  });
  for (let i = 2; i <= 8; i += 1) {
    entry = await kernel.saveEntry({ ...entry, title: `Revision Cap Test v${i}` }, `Save ${i}`);
  }

  assert.equal(entry.revisions.length, 5);
  assert.equal(entry.revisions[0]?.version, 8);

  await kernel.deactivatePlugin('custom-field-plugin');
  assert.equal(kernel.getSnapshot().fieldTypes.some((f) => f.type === 'color-swatch'), false);
});

test('SEO Pro live-updates frontend:renderMeta tags and titleSuffix when settings change via settings:updated', async () => {
  const { valdevraSeoProPlugin } = await import('../../plugins/valdevra-seo-pro');
  const kernel = new ValdevraKernel({
    adapter: new MemoryDataAdapter(createSeedState()),
    disableBroadcast: true,
  });
  kernel.registerTheme(createDummyTheme('valdevra-core-theme'));
  kernel.registerPlugin(valdevraSeoProPlugin);
  await kernel.boot();
  await kernel.activatePlugin('valdevra-seo-pro');

  const initialMeta = kernel.hooks.applyFilters(
    'frontend:renderMeta',
    { title: 'Architecture Notes', description: 'Systems overview', tags: [] as { name: string; content: string }[] },
    { pathname: '/about' }
  );
  assert.equal(initialMeta.title, 'Architecture Notes — Valdevra Editorial');
  assert.equal(initialMeta.tags.some((t) => t.name === 'robots' && t.content === 'index, follow'), true);
  assert.equal(initialMeta.tags.some((t) => t.name === 'og:title'), true);

  await kernel.updatePluginSettings('valdevra-seo-pro', {
    titleSuffix: ' | Studio Press',
    defaultRobots: 'noindex, follow',
    enableOpenGraph: false,
  });

  const updatedMeta = kernel.hooks.applyFilters(
    'frontend:renderMeta',
    { title: 'Architecture Notes', description: 'Systems overview', tags: [] as { name: string; content: string }[] },
    { pathname: '/about' }
  );
  assert.equal(updatedMeta.title, 'Architecture Notes | Studio Press');
  assert.equal(updatedMeta.tags.some((t) => t.name === 'robots' && t.content === 'noindex, follow'), true);
  assert.equal(updatedMeta.tags.some((t) => t.name === 'og:title'), false);
});

test('saveEntry normalizes slugs on both create and update operations', async () => {
  const kernel = new ValdevraKernel({
    adapter: new MemoryDataAdapter(createSeedState()),
    disableBroadcast: true,
  });
  kernel.registerTheme(createDummyTheme('valdevra-core-theme'));
  await kernel.boot();

  const created = await kernel.saveEntry({
    typeId: 'post',
    title: 'Slug Normalization Check',
    slug: '  posts/no-leading-slash  ',
    status: 'draft',
  });
  assert.equal(created.slug, '/posts/no-leading-slash');

  const updated = await kernel.saveEntry({
    ...created,
    slug: '  posts/updated-without-slash  ',
  });
  assert.equal(updated.slug, '/posts/updated-without-slash');
});

test('migratePersistedState restores default roles and users when persisted arrays are empty or corrupted', () => {
  const seed = createSeedState();
  const migrated = migratePersistedState({
    ...seed,
    roles: [],
    users: [],
  });
  assert.ok(migrated);
  assert.equal(migrated.roles.length, seed.roles.length);
  assert.equal(migrated.users.length, seed.users.length);
});

test('All 32 Plugin Catalog (1 unified Core Pro + 31 plugins) and 11 Theme Catalog database entries pass SDK contract compliance', async () => {
  const { PLUGIN_CATALOG_DATABASE } = await import('../../catalog/pluginsCatalog');
  const { THEME_CATALOG_DATABASE } = await import('../../catalog/themesCatalog');

  assert.equal(PLUGIN_CATALOG_DATABASE.length, 32);
  assert.equal(THEME_CATALOG_DATABASE.length, 11);

  const allPluginIds = new Set(PLUGIN_CATALOG_DATABASE.map((p) => p.id));
  for (const entry of PLUGIN_CATALOG_DATABASE) {
    const report = checkPluginCompliance(entry.plugin, allPluginIds);
    assert.equal(
      report.valid,
      true,
      `Catalog plugin "${entry.id}" failed compliance: ${JSON.stringify(report.items)}`
    );
    assert.ok(entry.settingsConfig, `Catalog plugin "${entry.id}" should define settingsConfig`);
  }

  for (const entry of THEME_CATALOG_DATABASE) {
    const report = checkThemeCompliance(entry.theme);
    assert.equal(
      report.valid,
      true,
      `Catalog theme "${entry.id}" failed compliance: ${JSON.stringify(report.items)}`
    );
  }
});

test('Per-user Plugin/Theme libraries support inactive install, inactive settings, hide/show, and immutable catalog protection', async () => {
  const { PLUGIN_CATALOG_DATABASE } = await import('../../catalog/pluginsCatalog');
  const { THEME_CATALOG_DATABASE } = await import('../../catalog/themesCatalog');

  const kernel = new ValdevraKernel({
    adapter: new MemoryDataAdapter(createSeedState()),
    disableBroadcast: true,
  });

  for (const t of THEME_CATALOG_DATABASE) {
    kernel.registerCatalogTheme(t);
  }
  for (const p of PLUGIN_CATALOG_DATABASE) {
    kernel.registerCatalogPlugin(p);
  }
  kernel.registerTheme(createDummyTheme('valdevra-core-theme'));
  await kernel.boot();

  // Adding plugin from catalog adds it to personal account as INACTIVE
  const added = await kernel.addPluginToAccount('valdevra-reading-time');
  assert.equal(added, true);
  assert.equal(kernel.getUserPluginIds().includes('valdevra-reading-time'), true);
  assert.equal(kernel.getSnapshot().enabledPlugins.includes('valdevra-reading-time'), false);

  // Settings schema & persistence work even while the plugin is INACTIVE
  const cfg = kernel.getPluginSettingsConfig('valdevra-reading-time');
  assert.ok(cfg);
  await kernel.updatePluginSettings(cfg.id, {
    wordsPerMinute: 260,
    showWordCount: false,
    displayOnPages: true,
  });
  assert.equal(kernel.getPluginSettingsValues('valdevra-reading-time').wordsPerMinute, 260);

  // Hide and Unhide work on an INACTIVE plugin
  await kernel.hidePluginForUser('valdevra-reading-time');
  assert.equal(kernel.getUserHiddenPluginIds().includes('valdevra-reading-time'), true);
  await kernel.unhidePluginForUser('valdevra-reading-time');
  assert.equal(kernel.getUserHiddenPluginIds().includes('valdevra-reading-time'), false);

  // Removing from personal account preserves the immutable catalog database
  const removed = await kernel.removePluginFromAccount('valdevra-reading-time');
  assert.equal(removed, true);
  assert.equal(kernel.getUserPluginIds().includes('valdevra-reading-time'), false);
  assert.equal(kernel.getPluginCatalog().some((c) => c.id === 'valdevra-reading-time'), true);

  // Core plugin cannot be removed
  const coreRemoved = await kernel.removePluginFromAccount('valdevra-core-pro');
  assert.equal(coreRemoved, false);
  assert.equal(kernel.getUserPluginIds().includes('valdevra-core-pro'), true);

  // Theme account add / active protection / remove with immutable catalog
  const addedTheme = await kernel.addThemeToAccount('valdevra-swiss-grid');
  assert.equal(addedTheme, true);
  assert.equal(kernel.getUserThemeIds().includes('valdevra-swiss-grid'), true);

  // Active theme cannot be removed
  const activeRemoved = await kernel.removeThemeFromAccount(kernel.getSnapshot().activeThemeId);
  assert.equal(activeRemoved, false);

  // Non-active theme can be removed from user account while catalog stays intact
  const themeRemoved = await kernel.removeThemeFromAccount('valdevra-swiss-grid');
  assert.equal(themeRemoved, true);
  assert.equal(kernel.getUserThemeIds().includes('valdevra-swiss-grid'), false);
  assert.equal(kernel.getThemeCatalog().some((t) => t.id === 'valdevra-swiss-grid'), true);
});

test('SiteSettings submenuLayout defaults to accordion, persists external mode, and survives migration/backup', async () => {
  const seed = createSeedState();
  assert.equal(seed.siteSettings.submenuLayout, 'accordion');

  const legacyState = structuredClone(seed);
  delete (legacyState.siteSettings as { submenuLayout?: string }).submenuLayout;
  const migrated = migratePersistedState(legacyState);
  assert.ok(migrated);
  assert.equal(migrated.siteSettings.submenuLayout, 'accordion');

  const kernel = new ValdevraKernel({
    adapter: new MemoryDataAdapter(seed),
    disableBroadcast: true,
  });
  kernel.registerTheme(createDummyTheme('valdevra-core-theme'));
  await kernel.boot();

  assert.equal(kernel.getSnapshot().siteSettings.submenuLayout, 'accordion');
  await kernel.updateSiteSettings({ submenuLayout: 'external' });
  assert.equal(kernel.getSnapshot().siteSettings.submenuLayout, 'external');

  const backup = kernel.exportBackup();
  assert.equal(backup.siteSettings.submenuLayout, 'external');
  await kernel.updateSiteSettings({ submenuLayout: 'accordion' });
  await kernel.importBackup(backup);
  assert.equal(kernel.getSnapshot().siteSettings.submenuLayout, 'external');
});

test('RBAC deleteUser and deleteRole enforce system/active safeguards and allow custom removals', async () => {
  const kernel = new ValdevraKernel({
    adapter: new MemoryDataAdapter(createSeedState()),
    disableBroadcast: true,
  });
  kernel.registerTheme(createDummyTheme('valdevra-core-theme'));
  await kernel.boot();

  // Cannot delete active session user or system role
  assert.equal(await kernel.deleteUser('user-superadmin'), false);
  assert.equal(await kernel.deleteRole('role-editor'), false);

  // Create custom role and user assigned to it
  await kernel.saveRole({
    id: 'role-reviewer',
    name: 'Reviewer',
    description: 'Custom reviewer role',
    permissions: ['content:read'],
    isSystem: false,
  });
  await kernel.saveUser({
    id: 'user-reviewer',
    name: 'Alex Reviewer',
    email: 'alex@valdevracms.dev',
    roleId: 'role-reviewer',
    status: 'active',
    createdAt: new Date().toISOString(),
  });

  // Cannot delete role while assigned to a user
  assert.equal(await kernel.deleteRole('role-reviewer'), false);

  // Deleting user frees the role for deletion
  assert.equal(await kernel.deleteUser('user-reviewer'), true);
  assert.equal(await kernel.deleteRole('role-reviewer'), true);
});

test('Content Guardrails plugin live-honors requireExcerptOnPublish setting via content:beforeSave', async () => {
  const { PLUGIN_CATALOG_DATABASE } = await import('../../catalog/pluginsCatalog');
  const guardPlugin = PLUGIN_CATALOG_DATABASE.find((p) => p.id === 'valdevra-content-guard')?.plugin;
  assert.ok(guardPlugin);

  const kernel = new ValdevraKernel({
    adapter: new MemoryDataAdapter(createSeedState()),
    disableBroadcast: true,
  });
  kernel.registerTheme(createDummyTheme('valdevra-core-theme'));
  kernel.registerPlugin(guardPlugin);
  await kernel.boot();
  await kernel.activatePlugin('valdevra-content-guard');

  await kernel.updatePluginSettings('valdevra-content-guard', {
    enforceUniqueHeadline: true,
    requireExcerptOnPublish: true,
    calloutLabel: 'Compliance Note',
  });

  const withoutExcerpt = await kernel.saveEntry({
    typeId: 'post',
    title: 'Guarded Draft Check',
    slug: '/posts/guarded-draft-check',
    status: 'published',
    fields: {},
  });
  assert.equal(withoutExcerpt.status, 'draft');

  const withExcerpt = await kernel.saveEntry({
    ...withoutExcerpt,
    status: 'published',
    fields: { excerpt: 'Verified editorial summary.' },
  });
  assert.equal(withExcerpt.status, 'published');
});

test('Valdevra Editorial Pro theme is default active theme, passes SDK compliance, and exposes full utilities', async () => {
  const { valdevraEditorialProTheme } = await import('../../themes/valdevra-editorial-pro');
  const {
    estimateReadTime,
    extractCategoriesWithCounts,
    filterAndSortEntries,
    getPaletteOverrides,
    resolveCustomizer,
  } = await import('../../themes/valdevra-editorial-pro/utils');

  const seed = createSeedState();
  assert.equal(seed.activeThemeId, 'valdevra-cine-review');
  assert.equal(seed.userThemeLibrary?.['user-superadmin']?.includes('valdevra-cine-review'), true);
  assert.equal(seed.userThemeLibrary?.['user-superadmin']?.includes('valdevra-editorial-pro'), true);
  assert.ok(seed.themeCustomizers['valdevra-cine-review']);
  assert.ok(seed.themeCustomizers['valdevra-editorial-pro']);

  // Ensure legacy persisted user library without valdevra-editorial-pro or valdevra-cine-review receives both on migration without altering activeThemeId
  const legacySeed = structuredClone(seed);
  legacySeed.activeThemeId = 'valdevra-minimal';
  legacySeed.userThemeLibrary = { 'user-superadmin': ['valdevra-core-theme', 'valdevra-minimal'] };
  const migrated = migratePersistedState(legacySeed);
  assert.ok(migrated);
  assert.equal(migrated.activeThemeId, 'valdevra-minimal');
  assert.equal(migrated.userThemeLibrary?.['user-superadmin']?.includes('valdevra-cine-review'), true);
  assert.equal(migrated.userThemeLibrary?.['user-superadmin']?.includes('valdevra-editorial-pro'), true);

  // Full SDK compliance check
  const report = checkThemeCompliance(valdevraEditorialProTheme);
  assert.equal(report.valid, true, JSON.stringify(report.items));
  assert.equal(valdevraEditorialProTheme.manifest.supports.darkMode, true);
  assert.equal(valdevraEditorialProTheme.manifest.supports.widgetAreas.length, 6);
  assert.ok(valdevraEditorialProTheme.templates.Search);

  // Palette mode overrides & customizer defaults
  const cfgPaper = resolveCustomizer(undefined);
  assert.equal(cfgPaper.colorMode, 'paper');
  const inkVars = getPaletteOverrides({ ...cfgPaper, colorMode: 'ink' }) as Record<string, string>;
  assert.equal(inkVars['--valdevra-bg'], '#111316');
  assert.equal(inkVars['--valdevra-text'], '#F4F1EA');
  const galleryVars = getPaletteOverrides({ ...cfgPaper, colorMode: 'gallery' }) as Record<string, string>;
  assert.equal(galleryVars['--valdevra-bg'], '#FFFFFF');

  // Category extraction & archive filter/sort utilities
  const posts = seed.entries.filter((e) => e.typeId === 'post');
  const cats = extractCategoriesWithCounts(posts);
  assert.ok(cats.some((c) => c.category === 'Typography' && c.count === 1));
  assert.ok(cats.some((c) => c.category === 'Engineering' && c.count === 1));

  const filteredTypo = filterAndSortEntries(posts, { category: 'Typography' });
  assert.equal(filteredTypo.length, 1);
  assert.equal(filteredTypo[0]?.id, 'entry-post-1');

  const sortedAlpha = filterAndSortEntries(posts, { sortBy: 'title' });
  assert.equal(sortedAlpha[0]?.title.startsWith('AetherBook'), true);

  assert.equal(estimateReadTime(posts[0]!), '4 min read');
});

test('VyeronKernel alias, deepFrozen settings/themeConfig, boot() self-healing, and npm consumer rollback cleanup work cleanly', async () => {
  const { VyeronKernel } = await import('../kernel');
  const { MemoryDataAdapter: MemAdapter, createSeedState: seedFn } = await import('../storage/adapter');

  // 1. Corrupt loadState adapter triggers self-healing boot() instead of crashing
  const brokenAdapter = new MemAdapter(seedFn());
  brokenAdapter.loadState = async () => {
    throw new Error('Simulated IndexedDB corruption');
  };
  const healedKernel = new VyeronKernel({
    adapter: brokenAdapter,
    disableBroadcast: true,
  });
  healedKernel.registerTheme(createDummyTheme('valdevra-core-theme'));
  await healedKernel.boot();

  assert.equal(healedKernel.getSnapshot().booted, true);
  assert.equal(
    healedKernel.getSnapshot().diagnostics.some((d) => d.source === 'self-heal'),
    true
  );

  // 2. Frozen settings & themeConfig returned from Capability Proxy + rollback clears npmRegistry consumption
  let frozenSite = false;
  let frozenTheme = false;
  const kernel = new VyeronKernel({
    adapter: new MemAdapter(seedFn()),
    disableBroadcast: true,
  });
  kernel.registerTheme(createDummyTheme('valdevra-core-theme'));
  await kernel.boot();

  const inspector: ValdevraPlugin = {
    manifest: {
      id: 'vyeron-frozen-inspector',
      name: 'Vyeron Frozen Inspector',
      version: '1.0.0',
      apiVersion: API_VERSION,
      author: 'QA',
      description: 'Checks frozen settings & themeConfig.',
      permissions: ['settings:read'],
    },
    onActivate(api) {
      const s = api.settings.getSiteSettings();
      const apis = api.settings.getAllowedExternalApis();
      const t = api.settings.getThemeConfig();
      frozenSite = Object.isFrozen(s) && Object.isFrozen(apis);
      frozenTheme = Object.isFrozen(t);
    },
  };
  kernel.registerPlugin(inspector);
  assert.equal(await kernel.activatePlugin(inspector.manifest.id), true);
  assert.equal(frozenSite, true);
  assert.equal(frozenTheme, true);

  // Rollback cleanup on failed activation clears npmRegistry consumption
  const faultyNpmConsumer: ValdevraPlugin = {
    manifest: {
      id: 'vyeron-faulty-npm-consumer',
      name: 'Faulty NPM Consumer',
      version: '1.0.0',
      apiVersion: API_VERSION,
      author: 'QA',
      description: 'Consumes zod then throws.',
      permissions: [],
      npmDependencies: { zod: '^4.0.0' },
    },
    onActivate(api) {
      assert.ok(api.libs.has('zod'));
      throw new Error('Activation failure after npm consumption');
    },
  };
  kernel.registerPlugin(faultyNpmConsumer);
  assert.equal(await kernel.activatePlugin(faultyNpmConsumer.manifest.id), false);
  const npmUsageAfter = kernel.getNpmLibrariesReport();
  assert.equal(
    npmUsageAfter.libraries.some((lib) => lib.consumers.includes(faultyNpmConsumer.manifest.id)),
    false
  );
});
