import {
  ErrorBoundary,
  For,
  Show,
  VALDEVRA_RELEASE,
  h,
  renderValdevraPage,
  renderViewToStream,
  renderViewToString,
  type StreamViewOptions,
  type ViewChild,
  type VwfApplication,
} from '@valdevra/core';
import { definePage, type PageDefinition } from '@valdevra/server';
import type { HeadlessValdevraKernel } from '@valdevra-cms/core';
import { buildArticleJsonLd } from '@valdevra-cms/seo';
import type { ValdevraContentEntry } from '@valdevra-cms/shared';
import {
  findPublishedEntryBySlug,
  renderSsrBlocksView,
  sanitizeSsrUrl,
} from './ssr.js';

export interface CreateCmsPagesOptions {
  appName?: string;
  vwfApp?: VwfApplication;
  getKernel?: () => HeadlessValdevraKernel | null;
}

/**
 * Renders a published CMS entry article using Valdevra.js native View Engine primitives.
 */
export function renderEntryArticleView(
  entry: ValdevraContentEntry,
  siteTitle: string
): ViewChild {
  const category =
    typeof entry.fields.category === 'string' && entry.fields.category.trim()
      ? entry.fields.category.trim()
      : entry.typeId;
  const excerpt =
    typeof entry.fields.excerpt === 'string' && entry.fields.excerpt.trim()
      ? entry.fields.excerpt.trim()
      : '';
  const coverUrl = sanitizeSsrUrl(entry.fields.featuredImage);
  const jsonLd = JSON.stringify(
    buildArticleJsonLd({ entry, siteName: siteTitle })
  ).replace(/</g, '\\u003c');

  return h(
    'main',
    { 'data-vwf-renderer': 'valdevra-view' },
    h(
      'article',
      null,
      h(
        'header',
        null,
        h(
          'p',
          null,
          h('span', null, category),
          ' · ',
          h('time', null, entry.publishedAt ?? entry.updatedAt)
        ),
        h('h1', null, entry.title),
        Show({
          when: Boolean(excerpt),
          children: () => h('p', null, excerpt),
        })
      ),
      Show({
        when: Boolean(coverUrl),
        children: () =>
          h(
            'figure',
            null,
            h('img', {
              src: coverUrl,
              alt: entry.title,
              referrerpolicy: 'no-referrer',
            })
          ),
      }),
      Show({
        when: entry.blocks.length > 0,
        children: () => h('section', null, renderSsrBlocksView(entry.blocks)),
      })
    ),
    h('script', {
      type: 'application/ld+json',
      trustedHtml: jsonLd,
    })
  );
}

function renderEntryListView(items: ReadonlyArray<ValdevraContentEntry>): ViewChild {
  return h(
    'ul',
    null,
    For({
      each: [...items],
      children: (item) =>
        h('li', null, h('a', { href: sanitizeSsrUrl(item.slug) || '#' }, item.title)),
    })
  );
}

function renderWithBoundary(view: ViewChild, label: string): string {
  return renderViewToString(
    h(ErrorBoundary, {
      fallback: (err) =>
        h(
          'main',
          { 'data-vwf-renderer': 'valdevra-view', role: 'alert' },
          h('h1', null, `Render Error (${label})`),
          h('p', null, err.message)
        ),
      children: view,
    })
  ).html;
}

export interface RenderedValdevraCmsPage {
  title: string;
  description: string;
  status: number;
  view: ViewChild;
  data: unknown;
}

/**
 * Resolves a CMS route path into a native Valdevra.js View Engine tree for SSR, streaming, or full HTML documents.
 */
export async function resolveCmsPageView(
  rawPath: string,
  options: CreateCmsPagesOptions = {},
  query: Record<string, string> = {}
): Promise<RenderedValdevraCmsPage> {
  const appName = options.appName ?? 'valdevracms';
  const normalizedPath = rawPath === '/' ? '/' : rawPath.replace(/\/+$/, '') || '/';

  const resolvePhase = (): string => {
    if (options.vwfApp) return options.vwfApp.getPhase();
    const k = options.getKernel?.();
    return k ? k.getValdevraCoreApp().getPhase() : 'ready';
  };

  const resolveEntries = async (): Promise<ValdevraContentEntry[]> => {
    const k = options.getKernel?.();
    if (!k) return [];
    if (!k.getSnapshot().booted) await k.boot();
    return k.queryContent('*', { status: 'published' });
  };

  const resolveSiteTitle = (): string => {
    const k = options.getKernel?.();
    return k?.getSnapshot().siteSettings.siteTitle || appName;
  };

  if (normalizedPath === '/') {
    const entries = await resolveEntries();
    const homeEntry = findPublishedEntryBySlug(entries, ['/']);
    const posts = entries.filter((e) => e.typeId === 'post').slice(0, 10);
    const siteTitle = resolveSiteTitle();
    const data = {
      appName,
      siteTitle,
      framework: 'Valdevra.js Pro',
      release: VALDEVRA_RELEASE,
      publishedCount: entries.length,
      homeEntry,
      posts,
    };
    return {
      title: `${siteTitle} — Modular Microkernel CMS`,
      description: 'Enterprise microkernel Content Management System powered by Valdevra.js Pro.',
      status: 200,
      data,
      view: h(
        'main',
        { 'data-vwf-renderer': 'valdevra-view' },
        h(
          'header',
          null,
          h('h1', null, siteTitle),
          h(
            'p',
            null,
            `Powered by ${data.framework} v${data.release} (${data.publishedCount} published entries).`
          )
        ),
        Show({
          when: Boolean(homeEntry),
          children: () =>
            homeEntry
              ? h('section', null, h('h2', null, homeEntry.title), renderSsrBlocksView(homeEntry.blocks))
              : null,
        }),
        Show({
          when: posts.length > 0,
          children: () =>
            h('section', null, h('h2', null, 'Latest Publications'), renderEntryListView(posts)),
        })
      ),
    };
  }

  if (normalizedPath === '/admin' || normalizedPath.startsWith('/admin/')) {
    const subpath = normalizedPath === '/admin' ? '' : normalizedPath.slice('/admin/'.length);
    const phase = resolvePhase();
    const data = { section: 'admin', ...(subpath ? { subpath } : {}), phase };
    return {
      title: 'ValdevraCMS Pro — Admin Studio',
      description: 'Valdevra.js Pro CMS Administration Workspace.',
      status: 200,
      data,
      view: h(
        'main',
        { 'data-vwf-renderer': 'valdevra-view' },
        h('h1', null, 'Admin Studio'),
        subpath
          ? h('p', null, 'Route: ', h('code', null, `/admin/${subpath}`), ` (${phase})`)
          : h('p', null, 'Kernel phase: ', h('code', null, phase))
      ),
    };
  }

  if (normalizedPath === '/search') {
    const q = query.q ?? '';
    const k = options.getKernel?.();
    const matches = k && q ? await k.queryContent('*', { status: 'published', search: q }) : [];
    const data = { q, matchCount: matches.length, matches };
    return {
      title: 'ValdevraCMS Pro — Search',
      description: 'Full-text editorial and product search powered by Valdevra.js Pro.',
      status: 200,
      data,
      view: h(
        'main',
        { 'data-vwf-renderer': 'valdevra-view' },
        h('h1', null, 'Search'),
        h('p', null, 'Query: ', h('code', null, q), ` (${matches.length} matches)`),
        Show({
          when: matches.length > 0,
          children: () => renderEntryListView(matches),
        })
      ),
    };
  }

  if (normalizedPath.startsWith('/archive/')) {
    const type = normalizedPath.slice('/archive/'.length) || 'post';
    const k = options.getKernel?.();
    const items = k ? await k.queryContent(type, { status: 'published' }) : [];
    const data = { type, count: items.length, items };
    return {
      title: 'ValdevraCMS Pro — Content Archive',
      description: 'Browsable content archive powered by Valdevra.js Pro.',
      status: 200,
      data,
      view: h(
        'main',
        { 'data-vwf-renderer': 'valdevra-view' },
        h('h1', null, `Archive: ${type}`),
        h('p', null, `Content index rendered by Valdevra.js Pro (${items.length} items).`),
        Show({
          when: items.length > 0,
          fallback: () => h('p', null, 'No published entries found.'),
          children: () => renderEntryListView(items),
        })
      ),
    };
  }

  if (normalizedPath === '/about') {
    const entries = await resolveEntries();
    const entry = findPublishedEntryBySlug(entries, ['/about', 'about']);
    const siteTitle = resolveSiteTitle();
    const data = { section: 'about', framework: 'Valdevra.js Pro', siteTitle, entry };
    return {
      title: 'ValdevraCMS Pro — About',
      description: 'Architecture and editorial ethos of ValdevraCMS Pro.',
      status: 200,
      data,
      view: entry
        ? renderEntryArticleView(entry, siteTitle)
        : h(
            'main',
            { 'data-vwf-renderer': 'valdevra-view' },
            h('h1', null, 'About ValdevraCMS Pro'),
            h('p', null, `Microkernel CMS running on ${data.framework}.`)
          ),
    };
  }

  const entries = await resolveEntries();
  const siteTitle = resolveSiteTitle();
  const postMatch = /^\/posts\/([^/]+)$/.exec(normalizedPath);
  if (postMatch) {
    const slug = postMatch[1];
    const entry = findPublishedEntryBySlug(entries, [`/posts/${slug}`, `posts/${slug}`, slug]);
    return {
      title: entry ? `${entry.title} — ${siteTitle}` : 'ValdevraCMS Pro — Article',
      description: 'Published editorial post or review rendered by Valdevra.js Pro.',
      status: entry ? 200 : 404,
      data: { slug, siteTitle, entry },
      view: entry
        ? renderEntryArticleView(entry, siteTitle)
        : h(
            'main',
            { 'data-vwf-renderer': 'valdevra-view' },
            h('h1', null, 'Entry Not Found'),
            h('p', null, 'No published post matched ', h('code', null, `/posts/${slug}`), '.')
          ),
    };
  }

  const blogMatch = /^\/blog\/([^/]+)$/.exec(normalizedPath);
  if (blogMatch) {
    const slug = blogMatch[1];
    const entry = findPublishedEntryBySlug(entries, [
      `/blog/${slug}`,
      `blog/${slug}`,
      `/posts/${slug}`,
      slug,
    ]);
    return {
      title: entry ? `${entry.title} — ${siteTitle}` : 'ValdevraCMS Pro — Article',
      description: 'Published blog post rendered by Valdevra.js Pro.',
      status: entry ? 200 : 404,
      data: { slug, siteTitle, entry },
      view: entry
        ? renderEntryArticleView(entry, siteTitle)
        : h(
            'main',
            { 'data-vwf-renderer': 'valdevra-view' },
            h('h1', null, 'Entry Not Found'),
            h('p', null, 'No published post matched ', h('code', null, `/blog/${slug}`), '.')
          ),
    };
  }

  const slug = normalizedPath.replace(/^\/+/, '');
  const entry = findPublishedEntryBySlug(entries, [`/${slug}`, slug]);
  return {
    title: entry ? `${entry.title} — ${siteTitle}` : 'ValdevraCMS Pro — Entry',
    description: 'Published editorial entry or page rendered by Valdevra.js Pro.',
    status: entry ? 200 : 404,
    data: { slug, siteTitle, entry },
    view: entry
      ? renderEntryArticleView(entry, siteTitle)
      : h(
          'main',
          { 'data-vwf-renderer': 'valdevra-view' },
          h('h1', null, 'Entry Not Found'),
          h('p', null, 'No published entry matched ', h('code', null, `/${slug}`), '.')
        ),
  };
}

/**
 * Renders a complete HTML document using Valdevra.js native View Engine (`renderValdevraPage`).
 */
export async function renderCmsNativePageDocument(
  rawPath: string,
  options: CreateCmsPagesOptions = {},
  query: Record<string, string> = {}
): Promise<{ html: string; status: number; title: string; data: unknown }> {
  const resolved = await resolveCmsPageView(rawPath, options, query);
  const html = renderValdevraPage({
    title: resolved.title,
    description: resolved.description,
    body: resolved.view,
    state: resolved.data,
    hydrationMarkers: true,
  });
  return {
    html,
    status: resolved.status,
    title: resolved.title,
    data: resolved.data,
  };
}

/**
 * Streams a CMS page fragment using Valdevra.js native View Engine (`renderViewToStream`).
 */
export async function streamCmsPageView(
  rawPath: string,
  options: CreateCmsPagesOptions = {},
  query: Record<string, string> = {},
  streamOptions?: StreamViewOptions
): Promise<{ stream: ReadableStream<Uint8Array>; status: number; title: string }> {
  const resolved = await resolveCmsPageView(rawPath, options, query);
  return {
    stream: renderViewToStream(resolved.view, streamOptions),
    status: resolved.status,
    title: resolved.title,
  };
}

export function createCmsPages(options: CreateCmsPagesOptions = {}): PageDefinition<any>[] {
  const appName = options.appName ?? 'valdevracms';

  const resolvePhase = (): string => {
    if (options.vwfApp) return options.vwfApp.getPhase();
    const k = options.getKernel?.();
    return k ? k.getValdevraCoreApp().getPhase() : 'ready';
  };

  const resolveEntries = async (): Promise<ValdevraContentEntry[]> => {
    const k = options.getKernel?.();
    if (!k) return [];
    if (!k.getSnapshot().booted) await k.boot();
    return k.queryContent('*', { status: 'published' });
  };

  const resolveSiteTitle = (): string => {
    const k = options.getKernel?.();
    return k?.getSnapshot().siteSettings.siteTitle || appName;
  };

  return [
    definePage({
      path: '/',
      title: 'ValdevraCMS Pro — Modular Microkernel CMS',
      description: 'Enterprise microkernel Content Management System powered by Valdevra.js Pro.',
      loader: async () => {
        const entries = await resolveEntries();
        const homeEntry = findPublishedEntryBySlug(entries, ['/']);
        const posts = entries.filter((e) => e.typeId === 'post').slice(0, 10);
        return {
          appName,
          siteTitle: resolveSiteTitle(),
          framework: 'Valdevra.js Pro',
          release: VALDEVRA_RELEASE,
          publishedCount: entries.length,
          homeEntry,
          posts,
        };
      },
      renderBody: (data) =>
        renderWithBoundary(
          h(
            'main',
            { 'data-vwf-renderer': 'valdevra-view' },
            h(
              'header',
              null,
              h('h1', null, data.siteTitle),
              h(
                'p',
                null,
                `Powered by ${data.framework} v${data.release} (${data.publishedCount} published entries).`
              )
            ),
            Show({
              when: Boolean(data.homeEntry),
              children: () =>
                data.homeEntry
                  ? h(
                      'section',
                      null,
                      h('h2', null, data.homeEntry.title),
                      renderSsrBlocksView(data.homeEntry.blocks)
                    )
                  : null,
            }),
            Show({
              when: data.posts.length > 0,
              children: () =>
                h(
                  'section',
                  null,
                  h('h2', null, 'Latest Publications'),
                  renderEntryListView(data.posts)
                ),
            })
          ),
          'home'
        ),
    }),
    definePage({
      path: '/archive/:type',
      title: 'ValdevraCMS Pro — Content Archive',
      description: 'Browsable content archive powered by Valdevra.js Pro.',
      loader: async ({ params }) => {
        const type = params.type ?? 'post';
        const k = options.getKernel?.();
        const items = k ? await k.queryContent(type, { status: 'published' }) : [];
        return { type, count: items.length, items };
      },
      renderBody: (data) =>
        renderWithBoundary(
          h(
            'main',
            { 'data-vwf-renderer': 'valdevra-view' },
            h('h1', null, `Archive: ${data.type}`),
            h('p', null, `Content index rendered by Valdevra.js Pro (${data.count} items).`),
            Show({
              when: data.items.length > 0,
              fallback: () => h('p', null, 'No published entries found.'),
              children: () => renderEntryListView(data.items),
            })
          ),
          'archive'
        ),
    }),
    definePage({
      path: '/search',
      title: 'ValdevraCMS Pro — Search',
      description: 'Full-text editorial and product search powered by Valdevra.js Pro.',
      loader: async ({ query }) => {
        const q = query.q ?? '';
        const k = options.getKernel?.();
        const matches = k && q ? await k.queryContent('*', { status: 'published', search: q }) : [];
        return { q, matchCount: matches.length, matches };
      },
      renderBody: (data) =>
        renderWithBoundary(
          h(
            'main',
            { 'data-vwf-renderer': 'valdevra-view' },
            h('h1', null, 'Search'),
            h('p', null, 'Query: ', h('code', null, data.q), ` (${data.matchCount} matches)`),
            Show({
              when: data.matches.length > 0,
              children: () => renderEntryListView(data.matches),
            })
          ),
          'search'
        ),
    }),
    definePage({
      path: '/about',
      title: 'ValdevraCMS Pro — About',
      description: 'Architecture and editorial ethos of ValdevraCMS Pro.',
      loader: async () => {
        const entries = await resolveEntries();
        const entry = findPublishedEntryBySlug(entries, ['/about', 'about']);
        return {
          section: 'about',
          framework: 'Valdevra.js Pro',
          siteTitle: resolveSiteTitle(),
          entry,
        };
      },
      renderBody: (data) =>
        renderWithBoundary(
          data.entry
            ? renderEntryArticleView(data.entry, data.siteTitle)
            : h(
                'main',
                { 'data-vwf-renderer': 'valdevra-view' },
                h('h1', null, 'About ValdevraCMS Pro'),
                h('p', null, `Microkernel CMS running on ${data.framework}.`)
              ),
          'about'
        ),
    }),
    definePage({
      path: '/posts/:slug',
      title: 'ValdevraCMS Pro — Article',
      description: 'Published editorial post or review rendered by Valdevra.js Pro.',
      loader: async ({ params }) => {
        const slug = params.slug ?? '';
        const entries = await resolveEntries();
        const entry = findPublishedEntryBySlug(entries, [`/posts/${slug}`, `posts/${slug}`, slug]);
        return {
          slug,
          siteTitle: resolveSiteTitle(),
          entry,
        };
      },
      renderBody: (data) =>
        renderWithBoundary(
          data.entry
            ? renderEntryArticleView(data.entry, data.siteTitle)
            : h(
                'main',
                { 'data-vwf-renderer': 'valdevra-view' },
                h('h1', null, 'Entry Not Found'),
                h('p', null, 'No published post matched ', h('code', null, `/posts/${data.slug}`), '.')
              ),
          'post'
        ),
    }),
    definePage({
      path: '/blog/:slug',
      title: 'ValdevraCMS Pro — Article',
      description: 'Published blog post rendered by Valdevra.js Pro.',
      loader: async ({ params }) => {
        const slug = params.slug ?? '';
        const entries = await resolveEntries();
        const entry = findPublishedEntryBySlug(entries, [
          `/blog/${slug}`,
          `blog/${slug}`,
          `/posts/${slug}`,
          slug,
        ]);
        return {
          slug,
          siteTitle: resolveSiteTitle(),
          entry,
        };
      },
      renderBody: (data) =>
        renderWithBoundary(
          data.entry
            ? renderEntryArticleView(data.entry, data.siteTitle)
            : h(
                'main',
                { 'data-vwf-renderer': 'valdevra-view' },
                h('h1', null, 'Entry Not Found'),
                h('p', null, 'No published post matched ', h('code', null, `/blog/${data.slug}`), '.')
              ),
          'blog'
        ),
    }),
    definePage({
      path: '/:slug',
      title: 'ValdevraCMS Pro — Entry',
      description: 'Published editorial entry or page rendered by Valdevra.js Pro.',
      loader: async ({ params }) => {
        const slug = params.slug ?? '';
        const entries = await resolveEntries();
        const entry = findPublishedEntryBySlug(entries, [`/${slug}`, slug]);
        return {
          slug,
          siteTitle: resolveSiteTitle(),
          entry,
        };
      },
      renderBody: (data) =>
        renderWithBoundary(
          data.entry
            ? renderEntryArticleView(data.entry, data.siteTitle)
            : h(
                'main',
                { 'data-vwf-renderer': 'valdevra-view' },
                h('h1', null, 'Entry Not Found'),
                h('p', null, 'No published entry matched ', h('code', null, `/${data.slug}`), '.')
              ),
          'entry'
        ),
    }),
    definePage({
      path: '/admin',
      title: 'ValdevraCMS Pro — Admin Studio',
      description: 'Valdevra.js Pro CMS Administration Workspace.',
      loader: () => ({
        section: 'admin',
        phase: resolvePhase(),
      }),
      renderBody: (data) =>
        renderWithBoundary(
          h(
            'main',
            { 'data-vwf-renderer': 'valdevra-view' },
            h('h1', null, 'Admin Studio'),
            h('p', null, 'Kernel phase: ', h('code', null, data.phase))
          ),
          'admin'
        ),
    }),
    definePage({
      path: '/admin/*rest',
      title: 'ValdevraCMS Pro — Admin Studio',
      description: 'Valdevra.js Pro CMS Administration Workspace.',
      loader: ({ params }) => ({
        section: 'admin',
        subpath: params.rest ?? '',
        phase: resolvePhase(),
      }),
      renderBody: (data) =>
        renderWithBoundary(
          h(
            'main',
            { 'data-vwf-renderer': 'valdevra-view' },
            h('h1', null, 'Admin Studio'),
            h('p', null, 'Route: ', h('code', null, `/admin/${data.subpath}`), ` (${data.phase})`)
          ),
          'admin-subpath'
        ),
    }),
  ];
}
