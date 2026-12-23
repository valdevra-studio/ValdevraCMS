import React, { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  FlaskConical,
  Play,
  RotateCcw,
  ShieldAlert,
} from '@/src/valdevra/iconsReact';
import { z } from '@/src/valdevra/zodCompat';
import {
  API_VERSION,
  ValdevraError,
  ValdevraPermissionError,
  auditThemeTokens,
  computeReadingTime,
  createMockPluginAPI,
  defineTypedHook,
  defineTypedService,
  defineTypedStorageKey,
  defineValdevraPlugin,
  resolvePluginLoadOrder,
  testValdevraPlugin,
  withRetry,
  type ValdevraContentEntry,
  type ValdevraPermission,
} from '@cmsvaldevra/sdk';

interface SdkPlaygroundCardProps {
  copiedKey: string | null;
  onCopy: (key: string, text: string) => void;
}

interface SandboxRunResult {
  ok: boolean;
  durationMs: number;
  errorCode?: string;
  errorName?: string;
  errorMessage?: string;
  output?: unknown;
  logs: Array<{ level: string; message: string; details?: string }>;
  disposedCount: number;
}

interface SandboxRecipe {
  id: string;
  title: string;
  category: string;
  summary: string;
  requiredPermissions: readonly ValdevraPermission[];
  snippet: string;
  run: (grantedPermissions: readonly ValdevraPermission[]) => Promise<{
    output: unknown;
    logs: Array<{ level: string; message: string; details?: string }>;
    disposedCount: number;
  }>;
}

const SAMPLE_ENTRIES: ValdevraContentEntry[] = [
  {
    id: 'post-seed-1',
    typeId: 'post',
    title: 'Introducing ValdevraCMS Pro SDK',
    slug: '/introducing-valdevracms-sdk',
    status: 'published',
    authorId: 'user-sandbox-admin',
    fields: { excerpt: 'Isolated microkernel architecture for themes & plugins.' },
    blocks: [],
    i18n: {},
    revisions: [],
    createdAt: '2026-01-10T09:00:00.000Z',
    updatedAt: '2026-01-10T09:00:00.000Z',
    publishedAt: '2026-01-10T09:00:00.000Z',
  },
  {
    id: 'post-seed-2',
    typeId: 'post',
    title: 'Draft Release Notes',
    slug: '/draft-release-notes',
    status: 'draft',
    authorId: 'user-sandbox-admin',
    fields: { excerpt: 'Upcoming editorial capabilities.' },
    blocks: [],
    i18n: {},
    revisions: [],
    createdAt: '2026-01-12T10:30:00.000Z',
    updatedAt: '2026-01-12T10:30:00.000Z',
  },
];

const RECIPES: readonly SandboxRecipe[] = [
  {
    id: 'content-lifecycle',
    title: 'Content Query, Publish & Revisions',
    category: 'api.content',
    summary: 'Counts posts, creates a draft, updates & publishes it, and reads revision snapshots.',
    requiredPermissions: ['content:read', 'content:write'],
    snippet: `const beforeCount = await api.content.count('post', { status: 'published' });
const draft = await api.content.save({
  typeId: 'post',
  title: 'SDK v1.0 Guide',
  slug: '/sdk-v1-guide',
  status: 'draft',
});
const published = await api.content.publish(draft.id);
const revisions = await api.content.listRevisions(published.id);`,
    run: async (perms) => {
      const harness = createMockPluginAPI({
        pluginId: 'sandbox-content-demo',
        permissions: perms,
        initialEntries: SAMPLE_ENTRIES,
      });
      const beforePublished = await harness.api.content.count('post', { status: 'published' });
      const draft = await harness.api.content.save({
        typeId: 'post',
        title: 'SDK v1.0 Guide',
        slug: '/sdk-v1-guide',
        status: 'draft',
      });
      const published = await harness.api.content.publish(draft.id);
      const revisions = await harness.api.content.listRevisions(published.id);
      const afterPublished = await harness.api.content.count('post', { status: 'published' });
      harness.api.logger.info('Published entry via api.content.publish', published.slug);
      return {
        output: {
          beforePublished,
          afterPublished,
          entry: { id: published.id, slug: published.slug, status: published.status },
          revisionCount: revisions.length,
        },
        logs: harness.state.logs,
        disposedCount: harness.disposeAll(),
      };
    },
  },
  {
    id: 'scoped-cache',
    title: 'Scoped TTL Cache (getOrSet + Stats)',
    category: 'api.cache',
    summary: 'Demonstrates automatic caching, hit/miss telemetry, bounded capacity, and auto-clear.',
    requiredPermissions: [],
    snippet: `let computations = 0;
const first = await api.cache.getOrSet('nav:tree', async () => {
  computations += 1;
  return { items: 6, generated: true };
}, 30_000);
const second = await api.cache.getOrSet('nav:tree', async () => {
  computations += 1;
  return { items: 99 };
}, 30_000);
const stats = api.cache.stats();`,
    run: async (perms) => {
      const harness = createMockPluginAPI({
        pluginId: 'sandbox-cache-demo',
        permissions: perms,
      });
      let factoryCalls = 0;
      const first = await harness.api.cache.getOrSet(
        'nav:tree',
        async () => {
          factoryCalls += 1;
          return { items: 6, source: 'computed' };
        },
        30_000
      );
      const second = await harness.api.cache.getOrSet(
        'nav:tree',
        async () => {
          factoryCalls += 1;
          return { items: 99, source: 'recomputed' };
        },
        30_000
      );
      const statsBeforeDispose = harness.api.cache.stats();
      const disposed = harness.disposeAll();
      const statsAfterDispose = harness.api.cache.stats();
      return {
        output: {
          factoryCalls,
          first,
          second,
          statsBeforeDispose,
          statsAfterDispose,
        },
        logs: harness.state.logs,
        disposedCount: disposed,
      };
    },
  },
  {
    id: 'storage-quota',
    title: 'Isolated Storage, Migration & Quota',
    category: 'api.storage',
    summary: 'Persists scoped records, migrates schema v1 -> v2, and measures exact byte usage.',
    requiredPermissions: ['storage:read', 'storage:write'],
    snippet: `await api.storage.set('webhooks', ['https://hooks.example.test/cms'], 1);
const migrated = await api.storage.migrate(2, (prev, fromVer) => ({
  ...prev,
  schemaNote: \`upgraded from v\${fromVer}\`,
}));
const usedBytes = api.storage.getUsageBytes();
const all = await api.storage.getAll();`,
    run: async (perms) => {
      const harness = createMockPluginAPI({
        pluginId: 'sandbox-storage-demo',
        permissions: perms,
      });
      await harness.api.storage.set('webhooks', ['https://hooks.example.test/cms'], 1);
      const versionBefore = harness.api.storage.getSchemaVersion();
      await harness.api.storage.migrate(2, (prev, fromVer) => ({
        ...prev,
        schemaNote: `upgraded from v${fromVer}`,
        retries: 3,
      }));
      const versionAfter = harness.api.storage.getSchemaVersion();
      const usageBytes = harness.api.storage.getUsageBytes();
      const snapshot = await harness.api.storage.getAll();
      return {
        output: {
          versionBefore,
          versionAfter,
          usageBytes,
          maxBytes: harness.api.storage.maxBytes,
          utilizationPercent: Number(((usageBytes / harness.api.storage.maxBytes) * 100).toFixed(4)),
          snapshot,
        },
        logs: harness.state.logs,
        disposedCount: harness.disposeAll(),
      };
    },
  },
  {
    id: 'services-events',
    title: 'Typed Services & Cross-Plugin Events',
    category: 'api.services / api.events',
    summary: 'Registers a defineTypedService token, discovers keys, and dispatches pub/sub events.',
    requiredPermissions: ['services:register', 'services:consume', 'hooks:read', 'hooks:write'],
    snippet: `const SeoToken = defineTypedService<{ score: (s: string) => number }>('acme:seo');
const SyncEvent = defineTypedHook<{ count: number }>('acme:synced');

api.services.register(SeoToken.key, { score: (s) => Math.min(100, s.length * 4) });
api.events.once(SyncEvent.name, (p) => api.logger.info('Synced', String(p.count)));
await api.events.emit(SyncEvent.name, { count: 14 });`,
    run: async (perms) => {
      const SeoToken = defineTypedService<{ score: (s: string) => number }>('acme:seo');
      const SyncEvent = defineTypedHook<{ count: number }>('acme:synced');
      const harness = createMockPluginAPI({
        pluginId: 'sandbox-bus-demo',
        permissions: perms,
      });
      harness.api.services.register(SeoToken.key, {
        score: (text: string) => Math.min(100, text.trim().length * 4),
      });
      const received: number[] = [];
      harness.api.events.once<{ count: number }>(SyncEvent.name, (payload) => {
        received.push(payload.count);
        harness.api.logger.info('Received one-shot typed event', `count=${payload.count}`);
      });
      await harness.api.events.emit(SyncEvent.name, { count: 14 });
      await harness.api.events.emit(SyncEvent.name, { count: 99 }); // ignored because once()
      const hasToken = harness.api.services.has(SeoToken.key);
      const keys = harness.api.services.listKeys();
      const svc = harness.api.services.get<{ score: (s: string) => number }>(SeoToken.key);
      return {
        output: {
          hasToken,
          registeredKeys: keys,
          sampleScore: svc?.score('ValdevraCMS Pro'),
          eventsReceivedOnce: received,
        },
        logs: harness.state.logs,
        disposedCount: harness.disposeAll(),
      };
    },
  },
  {
    id: 'i18n-translator',
    title: 'i18n Translator ({{vars}} & Fallback)',
    category: 'api.i18n',
    summary: 'Interpolates named variables with deterministic locale fallback chain.',
    requiredPermissions: [],
    snippet: `const t = api.i18n.createTranslator({
  en: { welcome: 'Welcome, {{name}} ({{count}} articles)' },
  fr: { welcome: 'Bienvenue, {{name}} ({{count}} articles)' },
});
const en = t('welcome', { name: 'Elena', count: 5 }, 'en');
const fr = t('welcome', { name: 'Elena', count: 5 }, 'fr');
const deFallback = t('welcome', { name: 'Elena', count: 5 }, 'de');`,
    run: async (perms) => {
      const harness = createMockPluginAPI({
        pluginId: 'sandbox-i18n-demo',
        permissions: perms,
      });
      const t = harness.api.i18n.createTranslator({
        en: { welcome: 'Welcome, {{name}} ({{count}} articles)' },
        fr: { welcome: 'Bienvenue, {{name}} ({{count}} articles)' },
      });
      return {
        output: {
          defaultLocale: harness.api.i18n.getDefaultLocale(),
          supportedLocales: harness.api.i18n.getSupportedLocales(),
          en: t('welcome', { name: 'Elena', count: 5 }, 'en'),
          fr: t('welcome', { name: 'Elena', count: 5 }, 'fr'),
          deFallback: t('welcome', { name: 'Elena', count: 5 }, 'de'),
          missingKey: t('untranslated.key'),
        },
        logs: harness.state.logs,
        disposedCount: harness.disposeAll(),
      };
    },
  },
  {
    id: 'security-sanitizer',
    title: 'HTML, URL & CSS Injection Sanitizer',
    category: 'api.security',
    summary: 'Runs built-in XSS, URL scheme, HTML entity, and CSS token guards.',
    requiredPermissions: [],
    snippet: `const cleanHtml = api.security.sanitizeHtml('<p onclick="alert(1)">Hello</p><script>x()</script>');
const blockedUrl = api.security.sanitizeUrl('javascript:alert(1)');
const cssSafe = api.security.isSafeCssValue('#0F172A');
const cssUnsafe = api.security.isSafeCssValue('red; position: fixed');
const escaped = api.security.escapeHtml('<Admin & "Team">');`,
    run: async (perms) => {
      const harness = createMockPluginAPI({
        pluginId: 'sandbox-security-demo',
        permissions: perms,
      });
      return {
        output: {
          cleanHtml: harness.api.security.sanitizeHtml(
            '<p onclick="alert(1)">Hello</p><script>x()</script>'
          ),
          safeUrl: harness.api.security.sanitizeUrl('https://example.org/docs'),
          blockedUrl: harness.api.security.sanitizeUrl('javascript:alert(1)'),
          cssSafe: harness.api.security.isSafeCssValue('#0F172A'),
          cssFontSafe: harness.api.security.isSafeCssValue('var(--font-sans), Inter, sans-serif'),
          cssInjectionBlocked: !harness.api.security.isSafeCssValue('red; position: fixed'),
          cssUrlBlocked: !harness.api.security.isSafeCssValue('url(javascript:alert(1))'),
          escapedText: harness.api.security.escapeHtml('<Admin & "Team">'),
        },
        logs: harness.state.logs,
        disposedCount: harness.disposeAll(),
      };
    },
  },
  {
    id: 'unit-test-harness',
    title: 'Full Plugin Unit Test Harness',
    category: 'testValdevraPlugin()',
    summary: 'Validates, installs, activates, updates, and cleanly disposes a real defineValdevraPlugin.',
    requiredPermissions: [
      'settings:read',
      'settings:write',
      'hooks:read',
      'services:register',
      'storage:read',
      'storage:write',
    ],
    snippet: `const plugin = defineValdevraPlugin({
  manifest: { id: 'acme-greeter', name: 'Acme Greeter', version: '1.1.0', author: 'Acme', description: 'Demo', permissions: [...] },
  locales: { en: { hello: 'Hello, {{user}}!' }, fr: { hello: 'Bonjour, {{user}}!' } },
  settings: { title: 'Greeter', schema: z.object({ enabled: z.boolean() }), defaults: { enabled: true } },
  onInstall: async (api) => api.storage.set('installed', true, 1),
  onUpdate: async (api, prev) => api.storage.set('upgradedFrom', prev, 2),
  services: (_api, ctx) => ({ 'acme:greet': (u: string, loc?: string) => ctx.t('hello', { user: u }, loc) }),
});
const session = await testValdevraPlugin(plugin, { runInstall: true });
await session.runUpdate('1.0.0');
const disposed = await session.deactivate();`,
    run: async (perms) => {
      const cleanupEvents: string[] = [];
      const plugin = defineValdevraPlugin({
        manifest: {
          id: 'acme-greeter',
          name: 'Acme Greeter',
          version: '1.1.0',
          apiVersion: API_VERSION,
          author: 'Acme Engineering',
          description: 'End-to-end plugin verified inside testValdevraPlugin harness.',
          permissions: [...perms],
        },
        locales: {
          en: { hello: 'Hello, {{user}}!' },
          fr: { hello: 'Bonjour, {{user}}!' },
        },
        settings: {
          title: 'Greeter Config',
          schema: z.object({ enabled: z.boolean() }),
          defaults: { enabled: true },
        },
        onInstall: async (api) => {
          await api.storage.set('installed', true, 1);
        },
        onUpdate: async (api, prev) => {
          await api.storage.set('upgradedFrom', prev, 2);
        },
        services: (_api, ctx) => ({
          'acme:greet': (user: string, loc?: string) => ctx.t('hello', { user }, loc),
        }),
        onActivate: (api) => {
          api.disposables.add(() => cleanupEvents.push('timer-cleared'), 'heartbeat');
        },
      });

      const session = await testValdevraPlugin(plugin, { runInstall: true });
      const greet = session.state.services.get('acme:greet') as
        | ((u: string, l?: string) => string)
        | undefined;
      const greetingFr = greet ? greet('Elena', 'fr') : null;
      await session.runUpdate('1.0.0');
      const storageAfterUpdate = await session.api.storage.getAll();
      const disposed = await session.deactivate();

      return {
        output: {
          contractValid: session.validation.valid,
          warnings: session.validation.warnings,
          greetingFr,
          storageAfterUpdate,
          customCleanupRan: cleanupEvents,
          servicesRemainingAfterDeactivate: session.state.services.size,
        },
        logs: session.state.logs,
        disposedCount: disposed,
      };
    },
  },
  {
    id: 'scoped-scheduler',
    title: 'Scoped Auto-Disposed Scheduler',
    category: 'api.scheduler',
    summary: 'Schedules managed timeout & interval jobs, checks concurrency stats, and confirms automatic cancellation on deactivate.',
    requiredPermissions: [],
    snippet: `let ranOnce = false;
api.scheduler.setTimeout(() => { ranOnce = true; }, 10, 'warmup');
api.scheduler.setInterval(() => {
  api.logger.info('Background heartbeat');
}, 60_000, 'heartbeat');
const activeBeforeDispose = api.scheduler.activeCount();
// On plugin deactivation, kernel cancels all remaining timers automatically!`,
    run: async (grantedPermissions) => {
      const harness = createMockPluginAPI({
        pluginId: 'sandbox-scheduler-demo',
        permissions: grantedPermissions,
      });
      let warmupRan = false;
      harness.api.scheduler.setTimeout(
        () => {
          warmupRan = true;
          harness.api.logger.info('Warmup task finished cleanly');
        },
        15,
        'warmup-task'
      );
      harness.api.scheduler.setInterval(
        () => {
          harness.api.logger.info('Periodic heartbeat');
        },
        60_000,
        'sync-heartbeat'
      );
      const activeImmediately = harness.api.scheduler.activeCount();
      await new Promise((resolve) => globalThis.setTimeout(resolve, 35));
      const activeAfterWarmup = harness.api.scheduler.activeCount();
      const disposed = harness.disposeAll();
      const activeAfterDispose = harness.api.scheduler.activeCount();
      return {
        output: {
          maxTimers: harness.api.scheduler.maxTimers,
          minIntervalMs: harness.api.scheduler.minIntervalMs,
          warmupRan,
          activeImmediately,
          activeAfterWarmup,
          activeAfterDispose,
        },
        logs: harness.state.logs,
        disposedCount: disposed,
      };
    },
  },
  {
    id: 'pagination-tokens-watch',
    title: 'Pagination, Typed Tokens & Watch',
    category: 'api.content / tokens / watch',
    summary: 'Runs sorted queryPaginated(), duplicate(), slugify(), compile-time typed service/event tokens, and live settings.watch().',
    requiredPermissions: [
      'content:read',
      'content:write',
      'services:register',
      'services:consume',
      'hooks:read',
      'hooks:write',
      'settings:read',
      'settings:write',
    ],
    snippet: `const SlugService = defineTypedService<{ make: (t: string) => string }>('acme:slug');
const DuplicatedEvent = defineTypedHook<{ id: string; slug: string }>('acme:duplicated');
api.services.registerToken(SlugService, {
  make: (t) => api.security.slugify(t, { leadingSlash: true }),
});
const watched: Array<{ label: string }> = [];
api.settings.watch<{ label: string }>((next) => { watched.push(next); });
await api.settings.update({ label: 'Pro Edition' });
const copy = await api.content.duplicate('post-seed-1', {
  slug: api.services.requireToken(SlugService).make('Café Architecture Guide!'),
});
const page1 = await api.content.queryPaginated('post', { page: 1, pageSize: 2, sortBy: 'title', sortOrder: 'asc' });`,
    run: async (grantedPermissions) => {
      const harness = createMockPluginAPI({
        pluginId: 'sandbox-pro-tokens',
        permissions: grantedPermissions,
        initialEntries: SAMPLE_ENTRIES,
      });
      const SlugService = defineTypedService<{ make: (t: string) => string }>('acme:slug');
      const DuplicatedEvent = defineTypedHook<{ id: string; slug: string }>('acme:duplicated');
      const eventsReceived: Array<{ id: string; slug: string }> = [];
      const watchedSettings: Array<{ label: string }> = [];

      harness.api.services.registerToken(SlugService, {
        make: (title) => harness.api.security.slugify(title, { leadingSlash: true }),
      });
      harness.api.events.onToken(DuplicatedEvent, (payload) => {
        eventsReceived.push(payload);
      });
      harness.api.settings.watch<{ label: string }>((next) => {
        watchedSettings.push(next);
      });

      await harness.api.settings.update({ label: 'Pro Edition' });
      const slugger = harness.api.services.requireToken(SlugService);
      const copy = await harness.api.content.duplicate('post-seed-1', {
        title: 'Café Architecture Guide!',
        slug: slugger.make('Café Architecture Guide!'),
      });
      await harness.api.events.emitToken(DuplicatedEvent, { id: copy.id, slug: copy.slug });

      const page1 = await harness.api.content.queryPaginated('post', {
        page: 1,
        pageSize: 2,
        sortBy: 'title',
        sortOrder: 'asc',
      });
      const disposed = harness.disposeAll();
      return {
        output: {
          duplicatedSlug: copy.slug,
          duplicatedStatus: copy.status,
          pageMeta: {
            total: page1.total,
            page: page1.page,
            pageSize: page1.pageSize,
            totalPages: page1.totalPages,
            hasNextPage: page1.hasNextPage,
            titles: page1.items.map((i) => i.title),
          },
          eventsReceived,
          watchedSettings,
        },
        logs: harness.state.logs,
        disposedCount: disposed,
      };
    },
  },
  {
    id: 'typed-storage-diagnostics',
    title: 'Typed Storage Keys & Diagnostics',
    category: 'api.storage / api.runtime',
    summary: 'Uses Zod-validated defineTypedStorageKey(), atomic storage.update(), storage.has(), and api.runtime.getDiagnostics().',
    requiredPermissions: ['storage:read', 'storage:write'],
    snippet: `const CursorKey = defineTypedStorageKey(
  'sync_cursor',
  z.object({ cursor: z.string(), processed: z.number().int().nonnegative() }),
  { cursor: 'init', processed: 0 }
);
const initial = await api.storage.getTyped(CursorKey);
await api.storage.setTyped(CursorKey, { cursor: 'batch-42', processed: 18 });
const runs = await api.storage.update<number>('runs', (cur) => (cur ?? 0) + 1, 0);
const exists = await api.storage.has('sync_cursor');
const diag = api.runtime.getDiagnostics();`,
    run: async (grantedPermissions) => {
      const harness = createMockPluginAPI({
        pluginId: 'sandbox-typed-storage',
        permissions: grantedPermissions,
      });
      const CursorKey = defineTypedStorageKey(
        'sync_cursor',
        z.object({ cursor: z.string(), processed: z.number().int().nonnegative() }),
        { cursor: 'init', processed: 0 }
      );
      const initial = await harness.api.storage.getTyped(CursorKey);
      const saved = await harness.api.storage.setTyped(CursorKey, {
        cursor: 'batch-42',
        processed: 18,
      });
      const firstRun = await harness.api.storage.update<number>('runs', (cur) => (cur ?? 0) + 1, 0);
      const secondRun = await harness.api.storage.update<number>('runs', (cur) => (cur ?? 0) + 1, 0);
      const hasCursor = await harness.api.storage.has('sync_cursor');
      const hasContentWrite = harness.api.runtime.hasPermission('content:write');
      const diagnostics = harness.api.runtime.getDiagnostics();
      harness.api.logger.info('Typed storage validated & updated', `runs=${secondRun}`);
      return {
        output: {
          initialDefault: initial,
          savedTyped: saved,
          atomicRuns: [firstRun, secondRun],
          hasCursor,
          hasContentWrite,
          diagnostics,
        },
        logs: harness.state.logs,
        disposedCount: harness.disposeAll(),
      };
    },
  },
  {
    id: 'resilience-dag-theme',
    title: 'Rate Limiter, Retry & DAG Resolver',
    category: 'api.security / resilience',
    summary: 'Combines sliding-window rate limiting, exponential backoff withRetry(), plugin load-order resolution, reading time, and WCAG theme audit.',
    requiredPermissions: [],
    snippet: `const limiter = api.security.createRateLimiter({ maxRequests: 2, windowMs: 10_000 });
const r1 = limiter.consume('sync');
const r2 = limiter.consume('sync');
const r3 = limiter.consume('sync'); // allowed: false

let attempts = 0;
const retryResult = await withRetry(() => {
  attempts += 1;
  if (attempts < 2) throw new Error('transient');
  return 'ok-on-attempt-' + attempts;
}, { maxAttempts: 3, baseDelayMs: 5 });

const dag = resolvePluginLoadOrder([
  { id: 'acme-stripe', version: '1.0.0', dependencies: { 'acme-core': '^1.0.0' } },
  { id: 'acme-core', version: '1.2.0' },
]);`,
    run: async (grantedPermissions) => {
      const harness = createMockPluginAPI({
        pluginId: 'sandbox-resilience',
        permissions: grantedPermissions,
      });
      const limiter = harness.api.security.createRateLimiter({
        maxRequests: 2,
        windowMs: 10_000,
      });
      const calls = [
        limiter.consume('sync'),
        limiter.consume('sync'),
        limiter.consume('sync'),
      ];
      let attempts = 0;
      const retryValue = await withRetry(
        () => {
          attempts += 1;
          if (attempts < 2) throw new Error('transient network timeout');
          return `recovered-on-attempt-${attempts}`;
        },
        { maxAttempts: 3, baseDelayMs: 5 }
      );
      const validDag = resolvePluginLoadOrder([
        { id: 'acme-invoices', version: '1.0.0', dependencies: { 'acme-stripe': '^1.0.0' } },
        { id: 'acme-stripe', version: '1.0.0', dependencies: { 'acme-core': '^1.0.0' } },
        { id: 'acme-core', version: '1.2.0' },
      ]);
      const cyclicDag = resolvePluginLoadOrder([
        { id: 'plugin-a', version: '1.0.0', dependencies: { 'plugin-b': '^1.0.0' } },
        { id: 'plugin-b', version: '1.0.0', dependencies: { 'plugin-a': '^1.0.0' } },
      ]);
      const reading = computeReadingTime(SAMPLE_ENTRIES[0]!);
      const themeScore = auditThemeTokens({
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
          displayFont: 'Playfair Display, Georgia, serif',
          bodyFont: 'Plus Jakarta Sans, system-ui, sans-serif',
          monoFont: 'JetBrains Mono, monospace',
        },
        spacing: { containerMax: '1200px', sectionGap: '3rem' },
        radii: { card: '0.5rem', button: '0.375rem' },
      });
      return {
        output: {
          rateLimiterAllowed: calls.map((c) => c.allowed),
          retryValue,
          validLoadOrder: validDag.order,
          cyclicDagValid: cyclicDag.valid,
          cyclicIssue: cyclicDag.issues[0]?.code,
          readingTime: { words: reading.words, label: reading.label },
          themeAudit: { score: themeScore.score, grade: themeScore.grade, mode: themeScore.paletteMode },
        },
        logs: harness.state.logs,
        disposedCount: harness.disposeAll(),
      };
    },
  },
  {
    id: 'jobs-and-webhook-signing',
    title: 'Background Job Queue & Webhook HMAC',
    category: 'api.jobs / security',
    summary: 'Runs retried concurrent background jobs, inspects diagnostics.jobStats, and signs/verifies HMAC-SHA256 webhooks.',
    requiredPermissions: [],
    snippet: `const job = api.jobs.enqueue(
  async ({ attempt }) => {
    if (attempt === 1) throw new Error('Transient timeout');
    return { synced: 42, attempt };
  },
  { label: 'sync-search-index', maxAttempts: 3, baseDelayMs: 5 }
);
const result = await job.promise;

const payload = { event: 'post.published', id: 'post-42' };
const signed = await api.security.signWebhookPayload(payload, ephemeralKey);
const verified = await api.security.verifyWebhookSignature(payload, signed.header, ephemeralKey);
const tampered = await api.security.verifyWebhookSignature({ ...payload, id: 'post-99' }, signed.header, ephemeralKey);`,
    run: async (perms) => {
      const harness = createMockPluginAPI({
        pluginId: 'sandbox-jobs-hmac-demo',
        permissions: perms,
      });

      const jobA = harness.api.jobs.enqueue(
        async ({ attempt }) => {
          if (attempt === 1) throw new Error('Transient upstream blip');
          harness.api.logger.info('Search index synced after retry', `attempt=${attempt}`);
          return { synced: 42, attempt };
        },
        { label: 'sync-search-index', maxAttempts: 3, baseDelayMs: 5 }
      );
      const jobB = harness.api.jobs.enqueue(
        async ({ signal }) => {
          await new Promise((resolve) => globalThis.setTimeout(resolve, 60));
          return signal.aborted ? 'aborted' : 'finished';
        },
        { label: 'long-export' }
      );
      // Attach rejection handler before manual cancel so no unhandled rejection fires
      const cancelledErrPromise = jobB.promise.catch((err: unknown) =>
        err instanceof ValdevraError ? err.code : String(err)
      );
      const didCancel = jobB.cancel();
      const [resultA, cancelledCode] = await Promise.all([jobA.promise, cancelledErrPromise]);

      // Generate an ephemeral non-hardcoded key strictly for this sandbox run
      const bytes = new Uint8Array(16);
      globalThis.crypto.getRandomValues(bytes);
      const ephemeralKey = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

      const payload = { event: 'post.published', id: 'post-42' };
      const signed = await harness.api.security.signWebhookPayload(payload, ephemeralKey);
      const verified = await harness.api.security.verifyWebhookSignature(
        payload,
        signed.header,
        ephemeralKey
      );
      const tampered = await harness.api.security.verifyWebhookSignature(
        { event: 'post.published', id: 'post-99' },
        signed.header,
        ephemeralKey
      );
      const expired = await harness.api.security.verifyWebhookSignature(
        payload,
        signed.header,
        ephemeralKey,
        { toleranceSeconds: 60, nowSeconds: signed.timestamp + 600 }
      );

      const diagnostics = harness.api.runtime.getDiagnostics();
      return {
        output: {
          jobResult: resultA,
          cancelledLongJob: didCancel,
          cancelledErrorCode: cancelledCode,
          jobStats: diagnostics.jobStats,
          signatureHeaderPreview: `${signed.header.slice(0, 28)}…`,
          verifiedValid: verified.valid,
          tamperedValid: tampered.valid,
          expiredValid: expired.valid,
          expiredReason: expired.reason,
        },
        logs: harness.state.logs,
        disposedCount: harness.disposeAll(),
      };
    },
  },
];

export function SdkPlaygroundCard({ copiedKey, onCopy }: SdkPlaygroundCardProps) {
  const [selectedId, setSelectedId] = useState<string>(RECIPES[0]!.id);
  const [grantedPerms, setGrantedPerms] = useState<ValdevraPermission[]>([
    ...RECIPES[0]!.requiredPermissions,
  ]);
  const [result, setResult] = useState<SandboxRunResult | null>(null);
  const [running, setRunning] = useState(false);

  const activeRecipe = useMemo(
    () => RECIPES.find((r) => r.id === selectedId) ?? RECIPES[0]!,
    [selectedId]
  );

  const handleSelectRecipe = (recipe: SandboxRecipe) => {
    setSelectedId(recipe.id);
    setGrantedPerms([...recipe.requiredPermissions]);
    setResult(null);
  };

  const togglePermission = (perm: ValdevraPermission) => {
    setGrantedPerms((prev) =>
      prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm]
    );
  };

  const handleRun = async () => {
    setRunning(true);
    const start = typeof performance !== 'undefined' ? performance.now() : Date.now();
    try {
      const res = await activeRecipe.run(grantedPerms);
      const end = typeof performance !== 'undefined' ? performance.now() : Date.now();
      setResult({
        ok: true,
        durationMs: Math.max(0.1, Number((end - start).toFixed(2))),
        output: res.output,
        logs: res.logs,
        disposedCount: res.disposedCount,
      });
    } catch (err) {
      const end = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (err instanceof ValdevraPermissionError) {
        setResult({
          ok: false,
          durationMs: Math.max(0.1, Number((end - start).toFixed(2))),
          errorName: err.name,
          errorCode: err.code,
          errorMessage: err.message,
          logs: [],
          disposedCount: 0,
        });
      } else if (err instanceof ValdevraError) {
        setResult({
          ok: false,
          durationMs: Math.max(0.1, Number((end - start).toFixed(2))),
          errorName: err.name,
          errorCode: err.code,
          errorMessage: err.message,
          logs: [],
          disposedCount: 0,
        });
      } else {
        setResult({
          ok: false,
          durationMs: Math.max(0.1, Number((end - start).toFixed(2))),
          errorName: err instanceof Error ? err.name : 'Error',
          errorCode: 'VALDEVRA_ERROR',
          errorMessage: err instanceof Error ? err.message : String(err),
          logs: [],
          disposedCount: 0,
        });
      }
    } finally {
      setRunning(false);
    }
  };

  return (
    <section className="rounded-lg border border-slate-200 bg-white overflow-hidden">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 px-5 py-4">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
            <FlaskConical className="h-4 w-4 text-slate-500 shrink-0" aria-hidden="true" />
            Interactive Live SDK Sandbox
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Execute real <code className="font-mono">@cmsvaldevra/sdk</code> recipes inside an isolated{' '}
            <code className="font-mono">createMockPluginAPI()</code> harness — toggle permissions off to verify{' '}
            <code className="font-mono">ValdevraPermissionError</code> enforcement without touching site data.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onCopy(`sandbox-${activeRecipe.id}`, activeRecipe.snippet)}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            {copiedKey === `sandbox-${activeRecipe.id}` ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                Copied Snippet
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                Copy Snippet
              </>
            )}
          </button>
          <button
            type="button"
            disabled={running}
            onClick={() => void handleRun()}
            className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
          >
            <Play className="h-3.5 w-3.5" aria-hidden="true" />
            {running ? 'Running…' : 'Run in Sandbox'}
          </button>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        {/* Recipe List */}
        <div className="min-w-0 lg:col-span-4 p-3 space-y-1 bg-slate-50/60">
          <p className="px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            SDK Recipes ({RECIPES.length})
          </p>
          {RECIPES.map((recipe) => {
            const isSelected = recipe.id === activeRecipe.id;
            return (
              <button
                key={recipe.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => handleSelectRecipe(recipe)}
                className={`w-full rounded-md px-3 py-2.5 text-left transition-colors ${
                  isSelected
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-700 hover:bg-white hover:text-slate-900'
                }`}
              >
                <p className="text-xs font-semibold leading-snug">{recipe.title}</p>
                <p
                  className={`mt-0.5 font-mono text-[10px] ${
                    isSelected ? 'text-slate-300' : 'text-slate-500'
                  }`}
                >
                  {recipe.category}
                </p>
              </button>
            );
          })}
        </div>

        {/* Runner & Output */}
        <div className="min-w-0 lg:col-span-8 p-5 space-y-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-slate-600">{activeRecipe.summary}</p>
              {activeRecipe.requiredPermissions.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setGrantedPerms([...activeRecipe.requiredPermissions])}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-900"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  Reset permissions
                </button>
              ) : null}
            </div>

            <div className="rounded-md border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-500 block mb-1.5">
                Simulated manifest.permissions
              </span>
              {activeRecipe.requiredPermissions.length === 0 ? (
                <p className="font-mono text-[11px] text-slate-600">
                  No manifest permissions required — always available on every plugin API proxy.
                </p>
              ) : (
                <div className="flex flex-wrap gap-3">
                  {activeRecipe.requiredPermissions.map((perm) => {
                    const checked = grantedPerms.includes(perm);
                    return (
                      <label
                        key={perm}
                        className="inline-flex items-center gap-1.5 cursor-pointer select-none font-mono text-[11px] text-slate-800"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => togglePermission(perm)}
                          className="h-3.5 w-3.5 rounded border-slate-300 text-slate-900"
                        />
                        <span className={checked ? '' : 'line-through text-red-700'}>{perm}</span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <pre className="overflow-x-auto rounded-lg bg-slate-950 p-3.5 font-mono text-[11px] leading-relaxed text-slate-100">
            {activeRecipe.snippet}
          </pre>

          {result ? (
            <div
              className={`rounded-lg border p-4 space-y-2.5 text-xs ${
                result.ok
                  ? 'border-emerald-200 bg-emerald-50/70'
                  : 'border-red-200 bg-red-50'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 font-semibold ${
                    result.ok ? 'text-emerald-900' : 'text-red-900'
                  }`}
                >
                  {result.ok ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" aria-hidden="true" />
                  ) : (
                    <ShieldAlert className="h-4 w-4 text-red-600 shrink-0" aria-hidden="true" />
                  )}
                  {result.ok
                    ? 'Execution Succeeded (Isolated Mock Kernel)'
                    : `${result.errorName ?? 'Error'} · ${result.errorCode ?? 'VALDEVRA_ERROR'}`}
                </span>
                <span className="font-mono text-[11px] tabular-nums text-slate-600">
                  {result.durationMs} ms · {result.disposedCount} disposed
                </span>
              </div>

              {result.ok ? (
                <pre className="max-h-60 overflow-auto rounded-md bg-slate-950 p-3 font-mono text-[11px] leading-relaxed text-emerald-200">
                  {JSON.stringify(result.output, null, 2)}
                </pre>
              ) : (
                <p className="rounded-md border border-red-200 bg-white px-3 py-2 font-mono text-[11px] text-red-900 break-words">
                  {result.errorMessage}
                </p>
              )}

              {result.logs.length > 0 ? (
                <div className="space-y-1 pt-1">
                  <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-emerald-900/70">
                    Captured api.logger entries ({result.logs.length})
                  </p>
                  <ul className="space-y-0.5 font-mono text-[11px] text-emerald-950">
                    {result.logs.map((entry, idx) => (
                      <li key={`${entry.message}-${idx}`}>
                        [{entry.level}] {entry.message}
                        {entry.details ? ` — ${entry.details}` : ''}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          ) : (
            <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-4 py-5 text-center text-xs text-slate-500">
              Click <strong className="text-slate-800">Run in Sandbox</strong> to execute this recipe live against{' '}
              <code className="font-mono">createMockPluginAPI()</code>.
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
