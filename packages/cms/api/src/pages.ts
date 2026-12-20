import { VALDEVRA_RELEASE, type VwfApplication } from '@valdevra/core';
import { definePage, escapeHtml, type PageDefinition } from '@valdevra/server';
import type { HeadlessValdevraKernel } from '@valdevra-cms/core';
import { buildArticleJsonLd } from '@valdevra-cms/seo';
import type { ValdevraContentEntry } from '@valdevra-cms/shared';
import {
  findPublishedEntryBySlug,
  renderSsrBlocksToHtml,
  sanitizeSsrUrl,
} from './ssr.js';

export interface CreateCmsPagesOptions {
  appName?: string;
  vwfApp?: VwfApplication;
  getKernel?: () => HeadlessValdevraKernel | null;
}

function renderEntryArticleHtml(entry: ValdevraContentEntry, siteTitle: string): string {
  const category =
    typeof entry.fields.category === 'string' && entry.fields.category.trim()
      ? entry.fields.category.trim()
      : entry.typeId;
  const excerpt =
    typeof entry.fields.excerpt === 'string' && entry.fields.excerpt.trim()
      ? entry.fields.excerpt.trim()
      : '';
  const coverUrl = sanitizeSsrUrl(entry.fields.featuredImage);
  const blocksHtml = renderSsrBlocksToHtml(entry.blocks);
  const jsonLd = JSON.stringify(
    buildArticleJsonLd({ entry, siteName: siteTitle })
  ).replace(/</g, '\\u003c');

  return [
    '<main>',
    '<article>',
    `<header>`,
    `<p><span>${escapeHtml(category)}</span> · <time>${escapeHtml(entry.publishedAt ?? entry.updatedAt)}</time></p>`,
    `<h1>${escapeHtml(entry.title)}</h1>`,
    excerpt ? `<p>${escapeHtml(excerpt)}</p>` : '',
    `</header>`,
    coverUrl
      ? `<figure><img src="${escapeHtml(coverUrl)}" alt="${escapeHtml(entry.title)}" referrerpolicy="no-referrer" /></figure>`
      : '',
    blocksHtml ? `<section>${blocksHtml}</section>` : '',
    `</article>`,
    `<script type="application/ld+json">${jsonLd}</script>`,
    '</main>',
  ]
    .filter(Boolean)
    .join('\n');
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
      renderBody: (data) => {
        const hero = data.homeEntry
          ? `<section><h2>${escapeHtml(data.homeEntry.title)}</h2>${renderSsrBlocksToHtml(data.homeEntry.blocks)}</section>`
          : '';
        const list =
          data.posts.length > 0
            ? `<section><h2>Latest Publications</h2><ul>${data.posts
                .map(
                  (p: ValdevraContentEntry) =>
                    `<li><a href="${escapeHtml(sanitizeSsrUrl(p.slug) || '#')}">${escapeHtml(p.title)}</a></li>`
                )
                .join('')}</ul></section>`
            : '';
        return `<main><header><h1>${escapeHtml(data.siteTitle)}</h1><p>Powered by ${escapeHtml(data.framework)} v${escapeHtml(data.release)} (${data.publishedCount} published entries).</p></header>${hero}${list}</main>`;
      },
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
      renderBody: (data) => {
        const list =
          data.items.length > 0
            ? `<ul>${data.items
                .map(
                  (item: ValdevraContentEntry) =>
                    `<li><a href="${escapeHtml(sanitizeSsrUrl(item.slug) || '#')}">${escapeHtml(item.title)}</a></li>`
                )
                .join('')}</ul>`
            : '<p>No published entries found.</p>';
        return `<main><h1>Archive: ${escapeHtml(data.type)}</h1><p>Content index rendered by Valdevra.js Pro (${data.count} items).</p>${list}</main>`;
      },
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
      renderBody: (data) => {
        const list =
          data.matches.length > 0
            ? `<ul>${data.matches
                .map(
                  (item: ValdevraContentEntry) =>
                    `<li><a href="${escapeHtml(sanitizeSsrUrl(item.slug) || '#')}">${escapeHtml(item.title)}</a></li>`
                )
                .join('')}</ul>`
            : '';
        return `<main><h1>Search</h1><p>Query: <code>${escapeHtml(data.q)}</code> (${data.matchCount} matches)</p>${list}</main>`;
      },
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
        data.entry
          ? renderEntryArticleHtml(data.entry, data.siteTitle)
          : `<main><h1>About ValdevraCMS Pro</h1><p>Microkernel CMS running on ${escapeHtml(data.framework)}.</p></main>`,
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
        data.entry
          ? renderEntryArticleHtml(data.entry, data.siteTitle)
          : `<main><h1>Entry Not Found</h1><p>No published post matched <code>/posts/${escapeHtml(data.slug)}</code>.</p></main>`,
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
        data.entry
          ? renderEntryArticleHtml(data.entry, data.siteTitle)
          : `<main><h1>Entry Not Found</h1><p>No published post matched <code>/blog/${escapeHtml(data.slug)}</code>.</p></main>`,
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
        data.entry
          ? renderEntryArticleHtml(data.entry, data.siteTitle)
          : `<main><h1>Entry Not Found</h1><p>No published entry matched <code>/${escapeHtml(data.slug)}</code>.</p></main>`,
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
