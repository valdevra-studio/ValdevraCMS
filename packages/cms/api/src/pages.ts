import { VALDEVRA_RELEASE, type VwfApplication } from '@valdevra/core';
import { definePage, escapeHtml, type PageDefinition } from '@valdevra/server';
import type { HeadlessValdevraKernel } from '@valdevra-cms/core';

export interface CreateCmsPagesOptions {
  appName?: string;
  vwfApp?: VwfApplication;
  getKernel?: () => HeadlessValdevraKernel | null;
}

export function createCmsPages(options: CreateCmsPagesOptions = {}): PageDefinition<any>[] {
  const appName = options.appName ?? 'valdevracms';

  const resolvePhase = (): string => {
    if (options.vwfApp) return options.vwfApp.getPhase();
    const k = options.getKernel?.();
    return k ? k.getValdevraCoreApp().getPhase() : 'ready';
  };

  const resolveEntries = async () => {
    const k = options.getKernel?.();
    if (!k) return [];
    if (!k.getSnapshot().booted) await k.boot();
    return k.queryContent('*', { status: 'published' });
  };

  return [
    definePage({
      path: '/',
      title: 'ValdevraCMS Pro — Modular Microkernel CMS',
      description: 'Enterprise microkernel Content Management System powered by Valdevra.js Pro.',
      loader: async () => {
        const entries = await resolveEntries();
        return {
          appName,
          framework: 'Valdevra.js Pro',
          release: VALDEVRA_RELEASE,
          publishedCount: entries.length,
        };
      },
      renderBody: (data) =>
        `<main><h1>${escapeHtml(data.appName)}</h1><p>Powered by ${escapeHtml(data.framework)} v${escapeHtml(data.release)} (${data.publishedCount} published entries).</p></main>`,
    }),
    definePage({
      path: '/archive/:type',
      title: 'ValdevraCMS Pro — Content Archive',
      description: 'Browsable content archive powered by Valdevra.js Pro.',
      loader: async ({ params }) => {
        const type = params.type ?? 'post';
        const k = options.getKernel?.();
        const count = k ? (await k.queryContent(type, { status: 'published' })).length : 0;
        return { type, count };
      },
      renderBody: (data) =>
        `<main><h1>Archive: ${escapeHtml(data.type)}</h1><p>Content index rendered by Valdevra.js Pro (${data.count} items).</p></main>`,
    }),
    definePage({
      path: '/search',
      title: 'ValdevraCMS Pro — Search',
      description: 'Full-text editorial and product search powered by Valdevra.js Pro.',
      loader: async ({ query }) => {
        const q = query.q ?? '';
        const k = options.getKernel?.();
        const matches = k && q ? await k.queryContent('*', { status: 'published', search: q }) : [];
        return { q, matchCount: matches.length };
      },
      renderBody: (data) =>
        `<main><h1>Search</h1><p>Query: <code>${escapeHtml(data.q)}</code> (${data.matchCount} matches)</p></main>`,
    }),
    definePage({
      path: '/about',
      title: 'ValdevraCMS Pro — About',
      description: 'Architecture and editorial ethos of ValdevraCMS Pro.',
      loader: () => ({
        section: 'about',
        framework: 'Valdevra.js Pro',
      }),
      renderBody: (data) =>
        `<main><h1>About ValdevraCMS Pro</h1><p>Microkernel CMS running on ${escapeHtml(data.framework)}.</p></main>`,
    }),
    definePage({
      path: '/posts/:slug',
      title: 'ValdevraCMS Pro — Article',
      description: 'Published editorial post or review rendered by Valdevra.js Pro.',
      loader: async ({ params }) => {
        const slug = params.slug ?? '';
        const k = options.getKernel?.();
        const entry = k ? await k.getContentService().getBySlug('post', `/posts/${slug}`) : null;
        return {
          slug,
          title: entry?.title ?? `/posts/${slug}`,
        };
      },
      renderBody: (data) =>
        `<main><h1>${escapeHtml(data.title)}</h1><p>Published editorial entry rendered by Valdevra.js Pro (<code>/posts/${escapeHtml(data.slug)}</code>).</p></main>`,
    }),
    definePage({
      path: '/:slug',
      title: 'ValdevraCMS Pro — Entry',
      description: 'Published editorial entry or page rendered by Valdevra.js Pro.',
      loader: ({ params }) => ({
        slug: params.slug ?? '',
      }),
      renderBody: (data) =>
        `<main><h1>/${escapeHtml(data.slug)}</h1><p>Published CMS entry rendered by Valdevra.js Pro.</p></main>`,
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
        `<main><h1>Admin Studio</h1><p>Kernel phase: <code>${escapeHtml(data.phase)}</code></p></main>`,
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
        `<main><h1>Admin Studio</h1><p>Route: <code>/admin/${escapeHtml(data.subpath)}</code> (${escapeHtml(data.phase)})</p></main>`,
    }),
  ];
}
