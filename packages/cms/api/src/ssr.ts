import { escapeHtml } from '@valdevra/server';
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

export function renderSsrBlockToHtml(block: ValdevraBlockInstance): string {
  const data = block.data ?? {};
  switch (block.type) {
    case 'heading': {
      const rawLevel = typeof data.level === 'number' ? Math.round(data.level) : 2;
      const level = rawLevel >= 1 && rawLevel <= 4 ? rawLevel : 2;
      const text = asString(data.text);
      const id = escapeHtml(`valdevra-h-${block.id}`);
      return `<h${level} id="${id}">${escapeHtml(text)}</h${level}>`;
    }
    case 'paragraph': {
      const text = asString(data.text);
      return `<p>${escapeHtml(text)}</p>`;
    }
    case 'image': {
      const url = sanitizeSsrUrl(data.url);
      if (!url) return '';
      const alt = asString(data.alt, 'Editorial image');
      const caption = asString(data.caption).trim();
      const fig = caption ? `<figcaption>${escapeHtml(caption)}</figcaption>` : '';
      return `<figure><img src="${escapeHtml(url)}" alt="${escapeHtml(alt)}" loading="lazy" referrerpolicy="no-referrer" />${fig}</figure>`;
    }
    case 'list': {
      const tag = data.style === 'ordered' ? 'ol' : 'ul';
      const items = Array.isArray(data.items)
        ? data.items.filter((i): i is string => typeof i === 'string')
        : [];
      const li = items.map((item) => `<li>${escapeHtml(item)}</li>`).join('');
      return `<${tag}>${li}</${tag}>`;
    }
    case 'code': {
      const lang = asString(data.language, 'code').trim() || 'code';
      const code = asString(data.code);
      return `<pre data-language="${escapeHtml(lang)}"><code class="language-${escapeHtml(lang)}">${escapeHtml(code)}</code></pre>`;
    }
    case 'quote': {
      const text = asString(data.text);
      const citation = asString(data.citation).trim();
      const footer = citation ? `<footer>${escapeHtml(citation)}</footer>` : '';
      return `<blockquote><p>${escapeHtml(text)}</p>${footer}</blockquote>`;
    }
    case 'divider':
      return '<hr />';
    case 'admonition':
    case 'callout': {
      const variant = asString(data.variant, 'note').toLowerCase();
      const title = asString(data.title, variant === 'spoiler' ? 'Spoiler Disclosure' : 'Note');
      const text = asString(data.text);
      if (variant === 'spoiler') {
        return `<details data-callout-variant="spoiler"><summary>${escapeHtml(title)}</summary><p>${escapeHtml(text)}</p></details>`;
      }
      return `<aside data-callout-variant="${escapeHtml(variant)}"><strong>${escapeHtml(title)}</strong><p>${escapeHtml(text)}</p></aside>`;
    }
    case 'table': {
      const caption = asString(data.caption).trim();
      const headers = Array.isArray(data.headers) ? data.headers.map((h) => asString(h)) : [];
      const rows = Array.isArray(data.rows)
        ? data.rows.filter((r): r is unknown[] => Array.isArray(r))
        : [];
      const capHtml = caption ? `<caption>${escapeHtml(caption)}</caption>` : '';
      const headHtml =
        headers.length > 0
          ? `<thead><tr>${headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('')}</tr></thead>`
          : '';
      const bodyHtml = rows
        .map((row) => `<tr>${row.map((cell) => `<td>${escapeHtml(asString(cell))}</td>`).join('')}</tr>`)
        .join('');
      return `<table>${capHtml}${headHtml}<tbody>${bodyHtml}</tbody></table>`;
    }
    case 'video': {
      const url = sanitizeSsrUrl(data.url);
      if (!url) return '';
      const title = asString(data.title, asString(data.role, 'Featured Video'));
      const caption = asString(data.caption).trim();
      const fig = caption ? `<figcaption>${escapeHtml(caption)}</figcaption>` : '';
      return `<figure data-block="video"><a href="${escapeHtml(url)}" rel="noopener noreferrer">${escapeHtml(title)}</a>${fig}</figure>`;
    }
    case 'specs-pros-cons': {
      const heading = asString(data.heading, 'Key Specs & Verdict');
      const pros = Array.isArray(data.pros) ? data.pros.filter((p): p is string => typeof p === 'string') : [];
      const cons = Array.isArray(data.cons) ? data.cons.filter((c): c is string => typeof c === 'string') : [];
      const specs = Array.isArray(data.specs)
        ? data.specs.filter(
            (s): s is { label: string; value: string } =>
              Boolean(s && typeof s === 'object' && 'label' in s && 'value' in s)
          )
        : [];
      const prosHtml = pros.length > 0 ? `<ul>${pros.map((p) => `<li>+ ${escapeHtml(p)}</li>`).join('')}</ul>` : '';
      const consHtml = cons.length > 0 ? `<ul>${cons.map((c) => `<li>- ${escapeHtml(c)}</li>`).join('')}</ul>` : '';
      const specsHtml =
        specs.length > 0
          ? `<dl>${specs.map((s) => `<dt>${escapeHtml(asString(s.label))}</dt><dd>${escapeHtml(asString(s.value))}</dd>`).join('')}</dl>`
          : '';
      return `<section data-block="specs-pros-cons"><h3>${escapeHtml(heading)}</h3>${prosHtml}${consHtml}${specsHtml}</section>`;
    }
    default: {
      const text = asString(data.text);
      return text ? `<div data-block="${escapeHtml(block.type)}"><p>${escapeHtml(text)}</p></div>` : '';
    }
  }
}

export function renderSsrBlocksToHtml(blocks: ReadonlyArray<ValdevraBlockInstance>): string {
  return blocks
    .map((block) => renderSsrBlockToHtml(block))
    .filter(Boolean)
    .join('\n');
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
