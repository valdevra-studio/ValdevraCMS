import {
  ErrorBoundary,
  For,
  Fragment,
  Show,
  h,
  renderViewToStream,
  renderViewToString,
  type StreamViewOptions,
  type ViewChild,
} from '@valdevra/core';
import type { ValdevraBlockInstance, ValdevraContentEntry } from '@valdevra-cms/shared';

export function sanitizeSsrUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;
  if (trimmed.startsWith('#')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol === 'http:' ||
      parsed.protocol === 'https:' ||
      parsed.protocol === 'mailto:'
    ) {
      return trimmed;
    }
  } catch {
    return '';
  }
  return '';
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

/**
 * Builds a native Valdevra.js View Engine node for a single CMS block.
 */
export function renderSsrBlockView(block: ValdevraBlockInstance): ViewChild {
  const data = block.data ?? {};
  switch (block.type) {
    case 'heading': {
      const rawLevel = typeof data.level === 'number' ? Math.round(data.level) : 2;
      const level = rawLevel >= 1 && rawLevel <= 4 ? rawLevel : 2;
      const text = asString(data.text);
      return h(`h${level}`, { id: `valdevra-h-${block.id}` }, text);
    }
    case 'paragraph': {
      return h('p', null, asString(data.text));
    }
    case 'image': {
      const url = sanitizeSsrUrl(data.url);
      if (!url) return null;
      const alt = asString(data.alt, 'Editorial image');
      const caption = asString(data.caption).trim();
      return h(
        'figure',
        null,
        h('img', {
          src: url,
          alt,
          loading: 'lazy',
          referrerpolicy: 'no-referrer',
        }),
        Show({
          when: Boolean(caption),
          children: () => h('figcaption', null, caption),
        })
      );
    }
    case 'list': {
      const tag = data.style === 'ordered' ? 'ol' : 'ul';
      const items = Array.isArray(data.items)
        ? data.items.filter((i): i is string => typeof i === 'string')
        : [];
      return h(
        tag,
        null,
        For({
          each: items,
          children: (item) => h('li', null, item),
        })
      );
    }
    case 'code': {
      const lang = asString(data.language, 'code').trim() || 'code';
      const code = asString(data.code);
      return h(
        'pre',
        { 'data-language': lang },
        h('code', { className: `language-${lang}` }, code)
      );
    }
    case 'quote': {
      const text = asString(data.text);
      const citation = asString(data.citation).trim();
      return h(
        'blockquote',
        null,
        h('p', null, text),
        Show({
          when: Boolean(citation),
          children: () => h('footer', null, citation),
        })
      );
    }
    case 'divider':
      return h('hr', null);
    case 'admonition':
    case 'callout': {
      const variant = asString(data.variant, 'note').toLowerCase();
      const title = asString(data.title, variant === 'spoiler' ? 'Spoiler Disclosure' : 'Note');
      const text = asString(data.text);
      if (variant === 'spoiler') {
        return h(
          'details',
          { 'data-callout-variant': 'spoiler' },
          h('summary', null, title),
          h('p', null, text)
        );
      }
      return h(
        'aside',
        { 'data-callout-variant': variant },
        h('strong', null, title),
        h('p', null, text)
      );
    }
    case 'table': {
      const caption = asString(data.caption).trim();
      const headers = Array.isArray(data.headers) ? data.headers.map((hItem) => asString(hItem)) : [];
      const rows = Array.isArray(data.rows)
        ? data.rows.filter((r): r is unknown[] => Array.isArray(r))
        : [];
      return h(
        'table',
        null,
        Show({
          when: Boolean(caption),
          children: () => h('caption', null, caption),
        }),
        Show({
          when: headers.length > 0,
          children: () =>
            h(
              'thead',
              null,
              h(
                'tr',
                null,
                For({
                  each: headers,
                  children: (header) => h('th', null, header),
                })
              )
            ),
        }),
        h(
          'tbody',
          null,
          For({
            each: rows,
            children: (row) =>
              h(
                'tr',
                null,
                For({
                  each: row,
                  children: (cell) => h('td', null, asString(cell)),
                })
              ),
          })
        )
      );
    }
    case 'video': {
      const url = sanitizeSsrUrl(data.url);
      if (!url) return null;
      const title = asString(data.title, asString(data.role, 'Featured Video'));
      const caption = asString(data.caption).trim();
      return h(
        'figure',
        { 'data-block': 'video' },
        h('a', { href: url, rel: 'noopener noreferrer' }, title),
        Show({
          when: Boolean(caption),
          children: () => h('figcaption', null, caption),
        })
      );
    }
    case 'specs-pros-cons': {
      const heading = asString(data.heading, 'Key Specs & Verdict');
      const pros = Array.isArray(data.pros)
        ? data.pros.filter((p): p is string => typeof p === 'string')
        : [];
      const cons = Array.isArray(data.cons)
        ? data.cons.filter((c): c is string => typeof c === 'string')
        : [];
      const specs = Array.isArray(data.specs)
        ? data.specs.filter(
            (s): s is { label: string; value: string } =>
              Boolean(s && typeof s === 'object' && 'label' in s && 'value' in s)
          )
        : [];
      return h(
        'section',
        { 'data-block': 'specs-pros-cons' },
        h('h3', null, heading),
        Show({
          when: pros.length > 0,
          children: () =>
            h(
              'ul',
              null,
              For({
                each: pros,
                children: (p) => h('li', null, `+ ${p}`),
              })
            ),
        }),
        Show({
          when: cons.length > 0,
          children: () =>
            h(
              'ul',
              null,
              For({
                each: cons,
                children: (c) => h('li', null, `- ${c}`),
              })
            ),
        }),
        Show({
          when: specs.length > 0,
          children: () =>
            h(
              'dl',
              null,
              For({
                each: specs,
                children: (s) =>
                  h(
                    Fragment,
                    null,
                    h('dt', null, asString(s.label)),
                    h('dd', null, asString(s.value))
                  ),
              })
            ),
        })
      );
    }
    default: {
      const text = asString(data.text);
      return text ? h('div', { 'data-block': block.type }, h('p', null, text)) : null;
    }
  }
}

/**
 * Builds a fault-isolated Valdevra.js View Engine fragment for a list of CMS blocks.
 */
export function renderSsrBlocksView(blocks: ReadonlyArray<ValdevraBlockInstance>): ViewChild {
  return h(
    Fragment,
    null,
    For({
      each: [...blocks],
      children: (block) =>
        h(ErrorBoundary, {
          fallback: () =>
            h(
              'div',
              { 'data-block-error': block.type, role: 'note' },
              h('p', null, `Unable to render block "${block.type}".`)
            ),
          children: renderSsrBlockView(block),
        }),
    })
  );
}

/**
 * Renders a single CMS block to HTML via Valdevra.js native View Engine (`renderViewToString`).
 */
export function renderSsrBlockToHtml(block: ValdevraBlockInstance): string {
  return renderViewToString(renderSsrBlockView(block)).html;
}

/**
 * Renders a list of CMS blocks to HTML via Valdevra.js native View Engine (`renderViewToString`).
 */
export function renderSsrBlocksToHtml(blocks: ReadonlyArray<ValdevraBlockInstance>): string {
  return blocks
    .map((block) =>
      renderViewToString(
        h(ErrorBoundary, {
          fallback: () => h('div', { 'data-block-error': block.type, role: 'note' }),
          children: renderSsrBlockView(block),
        })
      ).html
    )
    .filter(Boolean)
    .join('\n');
}

/**
 * Streams rendered CMS blocks via Valdevra.js native View Engine (`renderViewToStream`).
 */
export function renderSsrBlocksToStream(
  blocks: ReadonlyArray<ValdevraBlockInstance>,
  options?: StreamViewOptions
): ReadableStream<Uint8Array> {
  return renderViewToStream(renderSsrBlocksView(blocks), options);
}

export function findPublishedEntryBySlug(
  entries: ReadonlyArray<ValdevraContentEntry>,
  candidates: ReadonlyArray<string>
): ValdevraContentEntry | null {
  const normalized = new Set(candidates.map((c) => c.trim()).filter(Boolean));
  for (const entry of entries) {
    if (entry.status !== 'published') continue;
    const slug = entry.slug.trim();
    if (normalized.has(slug)) {
      return entry;
    }
  }
  return null;
}
