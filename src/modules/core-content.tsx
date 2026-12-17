import React, { useState } from 'react';
import { z } from 'zod';
import {
  API_VERSION,
  buildAutoplayEmbedUrl,
  parseSocialVideoUrl,
  useValdevraSdk,
  type ValdevraBlockEditorProps,
  type ValdevraBlockRenderProps,
  type ValdevraPlugin,
} from '@cmsvaldevra/sdk';

function HeadingEditor({ block, onChange }: ValdevraBlockEditorProps) {
  const level = typeof block.data.level === 'number' ? block.data.level : 2;
  const text = typeof block.data.text === 'string' ? block.data.text : '';
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <label className="text-xs font-medium text-slate-600">
          Level
          <select
            value={level}
            onChange={(e) => onChange({ ...block.data, level: Number(e.target.value) })}
            className="ml-2 rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900"
          >
            <option value={1}>H1</option>
            <option value={2}>H2</option>
            <option value={3}>H3</option>
            <option value={4}>H4</option>
          </select>
        </label>
      </div>
      <input
        type="text"
        aria-label="Heading text"
        value={text}
        onChange={(e) => onChange({ ...block.data, text: e.target.value })}
        placeholder="Enter heading text..."
        className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-base font-semibold text-slate-900 focus:border-blue-600 focus:outline-none"
      />
    </div>
  );
}

function HeadingRender({ block }: ValdevraBlockRenderProps) {
  const level = typeof block.data.level === 'number' ? block.data.level : 2;
  const text = typeof block.data.text === 'string' ? block.data.text : '';
  const headingId = `valdevra-h-${block.id}`;
  if (level === 1) {
    return (
      <h1 id={headingId} className="scroll-mt-24 text-3xl font-bold tracking-tight mt-6 mb-3">
        {text}
      </h1>
    );
  }
  if (level === 3) {
    return (
      <h3 id={headingId} className="scroll-mt-24 text-xl font-semibold tracking-tight mt-5 mb-2">
        {text}
      </h3>
    );
  }
  if (level === 4) {
    return (
      <h4 id={headingId} className="scroll-mt-24 text-lg font-semibold mt-4 mb-2">
        {text}
      </h4>
    );
  }
  return (
    <h2 id={headingId} className="scroll-mt-24 text-2xl font-bold tracking-tight mt-6 mb-3">
      {text}
    </h2>
  );
}

function ParagraphEditor({ block, onChange }: ValdevraBlockEditorProps) {
  const text = typeof block.data.text === 'string' ? block.data.text : '';
  return (
    <textarea
      aria-label="Paragraph content"
      rows={4}
      value={text}
      onChange={(e) => onChange({ ...block.data, text: e.target.value })}
      placeholder="Write editorial prose..."
      className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm leading-relaxed text-slate-900 focus:border-blue-600 focus:outline-none"
    />
  );
}

function ParagraphRender({ block, sanitizeHtml }: ValdevraBlockRenderProps) {
  const text = typeof block.data.text === 'string' ? block.data.text : '';
  return (
    <p
      className="my-4 leading-relaxed"
      dangerouslySetInnerHTML={{ __html: sanitizeHtml(text) }}
    />
  );
}

function ImageEditor({ block, onChange, media }: ValdevraBlockEditorProps) {
  const url = typeof block.data.url === 'string' ? block.data.url : '';
  const alt = typeof block.data.alt === 'string' ? block.data.alt : '';
  const caption = typeof block.data.caption === 'string' ? block.data.caption : '';
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        {media && media.length > 0 ? (
          <label className="block text-xs font-medium text-slate-700 sm:col-span-2">
            Pick from Media Library
            <select
              aria-label="Pick image from Media Library"
              value={media.some((m) => m.url === url) ? url : ''}
              onChange={(e) => {
                const chosen = media.find((m) => m.url === e.target.value);
                if (chosen) {
                  onChange({
                    ...block.data,
                    url: chosen.url,
                    alt: alt || chosen.alt,
                    caption: caption || chosen.caption || '',
                  });
                }
              }}
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
            >
              <option value="">Custom URL or choose library asset...</option>
              {media.map((item) => (
                <option key={item.id} value={item.url}>
                  {item.filename} ({item.mimeType})
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <label className="block text-xs font-medium text-slate-700 sm:col-span-2">
          Image URL
          <input
            type="text"
            value={url}
            onChange={(e) => onChange({ ...block.data, url: e.target.value })}
            placeholder="/assets/images/hero_editorial_studio.jpg"
            className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900"
          />
        </label>
        <label className="block text-xs font-medium text-slate-700">
          Alt Text
          <input
            type="text"
            value={alt}
            onChange={(e) => onChange({ ...block.data, alt: e.target.value })}
            placeholder="Descriptive alt text"
            className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900"
          />
        </label>
        <label className="block text-xs font-medium text-slate-700">
          Caption
          <input
            type="text"
            value={caption}
            onChange={(e) => onChange({ ...block.data, caption: e.target.value })}
            placeholder="Optional caption"
            className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900"
          />
        </label>
      </div>
      {url ? (
        <div className="overflow-hidden rounded border border-slate-200 bg-white p-2">
          <img
            src={url}
            alt={alt || 'Preview'}
            referrerPolicy="no-referrer"
            className="h-32 w-full rounded object-cover"
          />
        </div>
      ) : null}
    </div>
  );
}

function ImageRender({ block, sanitizeUrl }: ValdevraBlockRenderProps) {
  const url = sanitizeUrl(typeof block.data.url === 'string' ? block.data.url : '');
  const alt = typeof block.data.alt === 'string' ? block.data.alt : 'Editorial image';
  const caption = typeof block.data.caption === 'string' ? block.data.caption : '';
  if (!url || url === '#') return null;
  return (
    <figure className="my-6">
      <img
        src={url}
        alt={alt}
        referrerPolicy="no-referrer"
        className="w-full rounded-md object-cover max-h-[460px]"
      />
      {caption ? (
        <figcaption className="mt-2 text-xs opacity-75">{caption}</figcaption>
      ) : null}
    </figure>
  );
}

function ListEditor({ block, onChange }: ValdevraBlockEditorProps) {
  const style = block.data.style === 'ordered' ? 'ordered' : 'unordered';
  const items = Array.isArray(block.data.items)
    ? block.data.items.filter((i): i is string => typeof i === 'string')
    : [];
  return (
    <div className="space-y-2">
      <label className="text-xs font-medium text-slate-600">
        List Style
        <select
          value={style}
          onChange={(e) => onChange({ ...block.data, style: e.target.value })}
          className="ml-2 rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900"
        >
          <option value="unordered">Bulleted</option>
          <option value="ordered">Numbered</option>
        </select>
      </label>
      <textarea
        aria-label="List items one per line"
        rows={4}
        value={items.join('\n')}
        onChange={(e) =>
          onChange({
            ...block.data,
            items: e.target.value.split('\n').filter((line) => line.trim().length > 0),
          })
        }
        placeholder="One item per line..."
        className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
      />
    </div>
  );
}

function ListRender({ block }: ValdevraBlockRenderProps) {
  const style = block.data.style === 'ordered' ? 'ordered' : 'unordered';
  const items = Array.isArray(block.data.items)
    ? block.data.items.filter((i): i is string => typeof i === 'string')
    : [];
  if (style === 'ordered') {
    return (
      <ol className="my-4 list-decimal pl-6 space-y-1.5">
        {items.map((item, idx) => (
          <li key={idx}>{item}</li>
        ))}
      </ol>
    );
  }
  return (
    <ul className="my-4 list-disc pl-6 space-y-1.5">
      {items.map((item, idx) => (
        <li key={idx}>{item}</li>
      ))}
    </ul>
  );
}

function CodeEditor({ block, onChange }: ValdevraBlockEditorProps) {
  const language = typeof block.data.language === 'string' ? block.data.language : 'typescript';
  const code = typeof block.data.code === 'string' ? block.data.code : '';
  return (
    <div className="space-y-2">
      <input
        type="text"
        aria-label="Code language"
        value={language}
        onChange={(e) => onChange({ ...block.data, language: e.target.value })}
        placeholder="typescript"
        className="w-40 rounded border border-slate-300 bg-white px-2.5 py-1 font-mono text-xs text-slate-900"
      />
      <textarea
        aria-label="Code snippet"
        rows={6}
        value={code}
        onChange={(e) => onChange({ ...block.data, code: e.target.value })}
        className="w-full rounded-md border border-slate-300 bg-slate-950 p-3 font-mono text-xs text-slate-100"
      />
    </div>
  );
}

function CodeRender({ block }: ValdevraBlockRenderProps) {
  const sdk = useValdevraSdk();
  const showLineNumbers = sdk.enableCodeLineNumbers !== false;
  const language = typeof block.data.language === 'string' ? block.data.language : 'code';
  const code = typeof block.data.code === 'string' ? block.data.code : '';
  const lines = code.split('\n');
  return (
    <div className="my-5 overflow-hidden rounded-md border border-current/15 bg-slate-950 text-slate-100">
      <div className="border-b border-white/10 px-3 py-1.5 font-mono text-[11px] text-slate-400">
        {language}
      </div>
      <pre className="overflow-x-auto p-4 font-mono text-xs leading-relaxed">
        {showLineNumbers ? (
          <code className="block min-w-full" data-line-numbers="true">
            {lines.map((line, index) => (
              <span key={index} className="flex">
                <span
                  aria-hidden="true"
                  className="mr-4 inline-block w-8 shrink-0 select-none text-right text-slate-500 tabular-nums"
                >
                  {index + 1}
                </span>
                <span className="flex-1 whitespace-pre">{line.length > 0 ? line : '\u200B'}</span>
              </span>
            ))}
          </code>
        ) : (
          <code data-line-numbers="false">{code}</code>
        )}
      </pre>
    </div>
  );
}

function QuoteEditor({ block, onChange }: ValdevraBlockEditorProps) {
  const text = typeof block.data.text === 'string' ? block.data.text : '';
  const citation = typeof block.data.citation === 'string' ? block.data.citation : '';
  return (
    <div className="space-y-2">
      <textarea
        aria-label="Quote text"
        rows={2}
        value={text}
        onChange={(e) => onChange({ ...block.data, text: e.target.value })}
        placeholder="Quote text..."
        className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm italic text-slate-900"
      />
      <input
        type="text"
        aria-label="Quote citation"
        value={citation}
        onChange={(e) => onChange({ ...block.data, citation: e.target.value })}
        placeholder="Attribution / Source"
        className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
      />
    </div>
  );
}

function QuoteRender({ block }: ValdevraBlockRenderProps) {
  const text = typeof block.data.text === 'string' ? block.data.text : '';
  const citation = typeof block.data.citation === 'string' ? block.data.citation : '';
  return (
    <blockquote className="my-6 rounded-md border border-current/15 px-5 py-4">
      <p className="text-base italic leading-relaxed">&ldquo;{text}&rdquo;</p>
      {citation ? <footer className="mt-2 text-xs opacity-70">— {citation}</footer> : null}
    </blockquote>
  );
}

function DividerEditor() {
  return <hr className="my-2 border-slate-300" />;
}

function DividerRender() {
  return <hr className="my-8 border-current/15" />;
}

function VideoEditor({ block, onChange }: ValdevraBlockEditorProps) {
  const url = typeof block.data.url === 'string' ? block.data.url : '';
  const title = typeof block.data.title === 'string' ? block.data.title : '';
  const role = typeof block.data.role === 'string' ? block.data.role : 'Featured Video';
  const duration = typeof block.data.duration === 'string' ? block.data.duration : '';
  const caption = typeof block.data.caption === 'string' ? block.data.caption : '';
  const parsed = parseSocialVideoUrl(url);

  return (
    <div className="space-y-2.5">
      <input
        type="url"
        aria-label="Social video URL"
        value={url}
        onChange={(e) => onChange({ ...block.data, url: e.target.value })}
        placeholder="Paste YouTube, Vimeo, Facebook, TikTok, Dailymotion, Twitch, or .mp4 URL..."
        className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900"
      />
      {url ? (
        <p className={`text-[11px] font-medium ${parsed.valid ? 'text-emerald-700' : 'text-amber-700'}`}>
          {parsed.valid
            ? `Detected ${parsed.platformLabel}${parsed.autoThumbnailUrl ? ' · Poster thumbnail supported' : ''}`
            : 'Paste a valid official YouTube, Vimeo, Facebook, TikTok, Dailymotion, Twitch, or .mp4 URL.'}
        </p>
      ) : null}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <input
          type="text"
          aria-label="Video title"
          value={title}
          onChange={(e) => onChange({ ...block.data, title: e.target.value })}
          placeholder="Video title"
          className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
        />
        <input
          type="text"
          aria-label="Video role"
          value={role}
          onChange={(e) => onChange({ ...block.data, role: e.target.value })}
          placeholder="Tutorial / Trailer / Demo"
          className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
        />
        <input
          type="text"
          aria-label="Video duration"
          value={duration}
          onChange={(e) => onChange({ ...block.data, duration: e.target.value })}
          placeholder="Duration (e.g. 08:20)"
          className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900"
        />
      </div>
      <input
        type="text"
        aria-label="Video caption"
        value={caption}
        onChange={(e) => onChange({ ...block.data, caption: e.target.value })}
        placeholder="Optional caption below video"
        className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
      />
    </div>
  );
}

function VideoRender({ block, sanitizeUrl }: ValdevraBlockRenderProps) {
  const url = typeof block.data.url === 'string' ? block.data.url : '';
  const title = typeof block.data.title === 'string' ? block.data.title : '';
  const role = typeof block.data.role === 'string' ? block.data.role : 'Featured Video';
  const duration = typeof block.data.duration === 'string' ? block.data.duration : '';
  const caption = typeof block.data.caption === 'string' ? block.data.caption : '';
  const parsed = parseSocialVideoUrl(url);

  const [prevEmbed, setPrevEmbed] = useState(parsed.embedUrl);
  const [activated, setActivated] = useState(false);

  if (parsed.embedUrl !== prevEmbed) {
    setPrevEmbed(parsed.embedUrl);
    setActivated(false);
  }

  if (!parsed.valid || !parsed.embedUrl) {
    return null;
  }

  const rawEmbed =
    activated && !parsed.isDirectVideo
      ? (buildAutoplayEmbedUrl(parsed) ?? parsed.embedUrl)
      : parsed.embedUrl;
  const safeEmbed = rawEmbed.startsWith('/') ? rawEmbed : sanitizeUrl(rawEmbed);
  const safeExternal = parsed.originalUrl.startsWith('/')
    ? parsed.originalUrl
    : sanitizeUrl(parsed.originalUrl);

  return (
    <figure
      className="my-7 overflow-hidden rounded-lg border"
      style={{
        borderColor: 'var(--valdevra-border, rgba(148, 163, 184, 0.28))',
        backgroundColor: 'var(--valdevra-surface, transparent)',
      }}
    >
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5 text-xs"
        style={{ borderColor: 'var(--valdevra-border, rgba(148, 163, 184, 0.2))' }}
      >
        <span className="font-semibold">
          {title || role}
          <span className="ml-2 font-normal opacity-75">
            · {parsed.platformLabel}
            {duration ? ` · ${duration}` : ''}
          </span>
        </span>
        <div className="flex items-center gap-3">
          {activated ? (
            <button
              type="button"
              onClick={() => setActivated(false)}
              className="text-[11px] font-medium underline opacity-80 hover:opacity-100 cursor-pointer"
            >
              Reset
            </button>
          ) : null}
          {safeExternal && safeExternal !== '#' ? (
            <a
              href={safeExternal}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[11px] underline opacity-80 hover:opacity-100"
            >
              Open on {parsed.platformLabel}
            </a>
          ) : null}
        </div>
      </div>

      <div className="relative aspect-video w-full bg-slate-950">
        {activated ? (
          parsed.isDirectVideo ? (
            <video
              src={safeEmbed}
              controls
              autoPlay
              className="h-full w-full object-contain"
              title={title || 'Embedded video'}
            />
          ) : (
            <iframe
              src={safeEmbed}
              title={title || `${parsed.platformLabel} video`}
              className="h-full w-full border-0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
            />
          )
        ) : (
          <button
            type="button"
            onClick={() => setActivated(true)}
            className="flex h-full w-full flex-col items-center justify-center gap-3 bg-gradient-to-br from-slate-900 via-slate-950 to-black text-white cursor-pointer transition-opacity hover:opacity-95"
            aria-label={`Play ${parsed.platformLabel} video: ${title || role}`}
          >
            <span
              className="flex h-14 w-14 items-center justify-center rounded-full text-white shadow-lg"
              style={{
                backgroundImage:
                  'var(--valdevra-grad, linear-gradient(135deg, #E11D48 0%, #F59E0B 100%))',
              }}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <polygon points="6,4 20,12 6,20" />
              </svg>
            </span>
            <span className="text-xs font-semibold tracking-wide">
              Play {parsed.platformLabel} {role}
              {duration ? ` (${duration})` : ''}
            </span>
          </button>
        )}
      </div>

      {caption ? (
        <figcaption
          className="border-t px-4 py-2 text-xs opacity-75"
          style={{ borderColor: 'var(--valdevra-border, rgba(148, 163, 184, 0.2))' }}
        >
          {caption}
        </figcaption>
      ) : null}
    </figure>
  );
}

export const coreContentPlugin: ValdevraPlugin = {
  manifest: {
    id: 'valdevra-core-content',
    name: 'Core Content & Block Engine',
    version: '1.0.0',
    apiVersion: API_VERSION,
    author: 'ValdevraCMS Pro Core',
    description: 'Registers default Page/Post schemas, modular blocks, Media, and Menu navigation.',
    isCoreModule: true,
    permissions: [
      'content:schema',
      'content:read',
      'content:write',
      'editor:blocks',
      'media:read',
      'ui:menus',
      'commands:register',
      'auth:manage',
      'settings:read',
      'settings:write',
    ],
  },
  onActivate(api) {
    api.content.registerContentType({
      id: 'page',
      name: 'Pages',
      singularName: 'Page',
      slugPrefix: '/',
      description: 'Standalone structural and landing pages.',
      icon: 'FileText',
      supportsBlocks: true,
      supportsI18n: true,
      fields: [
        { key: 'excerpt', label: 'Lead Summary', type: 'textarea', localizable: true },
        { key: 'featuredImage', label: 'Hero Image', type: 'media' },
        { key: 'seoTitle', label: 'SEO Meta Title', type: 'text' },
        { key: 'seoDescription', label: 'SEO Meta Description', type: 'textarea' },
        { key: 'focusKeyword', label: 'Focus Keyword', type: 'text' },
      ],
    });

    api.content.registerContentType({
      id: 'post',
      name: 'Articles',
      singularName: 'Article',
      slugPrefix: '/posts/',
      description: 'Chronological editorial articles and dispatches.',
      icon: 'Newspaper',
      supportsBlocks: true,
      supportsI18n: true,
      fields: [
        {
          key: 'category',
          label: 'Category',
          type: 'select',
          options: [
            { label: 'Games', value: 'Games' },
            { label: 'Movies', value: 'Movies' },
            { label: 'Electronics', value: 'Electronics' },
            { label: 'Audio', value: 'Audio' },
            { label: 'Cameras', value: 'Cameras' },
            { label: 'Products', value: 'Products' },
            { label: 'Software', value: 'Software' },
            { label: 'Reviews', value: 'Reviews' },
            { label: 'Architecture', value: 'Architecture' },
            { label: 'Typography', value: 'Typography' },
            { label: 'Engineering', value: 'Engineering' },
            { label: 'Design Systems', value: 'Design Systems' },
          ],
          defaultValue: 'Reviews',
        },
        { key: 'readTime', label: 'Read Time', type: 'text', defaultValue: '4 min read' },
        { key: 'excerpt', label: 'Excerpt', type: 'textarea', localizable: true },
        { key: 'featuredImage', label: 'Cover Image', type: 'media' },
        { key: 'seoTitle', label: 'SEO Meta Title', type: 'text' },
        { key: 'seoDescription', label: 'SEO Meta Description', type: 'textarea' },
        { key: 'focusKeyword', label: 'Focus Keyword', type: 'text' },
      ],
    });

    api.editor.registerBlock({
      type: 'heading',
      label: 'Heading',
      category: 'text',
      description: 'Section heading (H1–H4)',
      defaultData: { level: 2, text: 'Section Heading' },
      EditorComponent: HeadingEditor,
      RenderComponent: HeadingRender,
    });

    api.editor.registerBlock({
      type: 'paragraph',
      label: 'Paragraph',
      category: 'text',
      description: 'Editorial prose block',
      defaultData: { text: '' },
      EditorComponent: ParagraphEditor,
      RenderComponent: ParagraphRender,
    });

    api.editor.registerBlock({
      type: 'image',
      label: 'Image',
      category: 'media',
      description: 'Sanitized media figure with caption',
      defaultData: { url: '/assets/images/hero_editorial_studio.jpg', alt: '', caption: '' },
      EditorComponent: ImageEditor,
      RenderComponent: ImageRender,
    });

    api.editor.registerBlock({
      type: 'list',
      label: 'List',
      category: 'text',
      description: 'Ordered or bulleted list',
      defaultData: { style: 'unordered', items: ['First item'] },
      EditorComponent: ListEditor,
      RenderComponent: ListRender,
    });

    api.editor.registerBlock({
      type: 'code',
      label: 'Code Snippet',
      category: 'code',
      description: 'Syntax-labeled monospace block',
      defaultData: { language: 'typescript', code: '// TypeScript' },
      EditorComponent: CodeEditor,
      RenderComponent: CodeRender,
    });

    api.editor.registerBlock({
      type: 'quote',
      label: 'Quote',
      category: 'text',
      description: 'Editorial pull quote with attribution',
      defaultData: { text: '', citation: '' },
      EditorComponent: QuoteEditor,
      RenderComponent: QuoteRender,
    });

    api.editor.registerBlock({
      type: 'divider',
      label: 'Divider',
      category: 'layout',
      description: 'Hairline horizontal separator',
      defaultData: {},
      EditorComponent: DividerEditor,
      RenderComponent: DividerRender,
    });

    api.editor.registerBlock({
      type: 'video',
      label: 'Social Video',
      category: 'media',
      description: 'Official YouTube, Vimeo, Facebook, TikTok, Dailymotion, Twitch, or MP4 clip embed',
      defaultData: { url: '', title: '', role: 'Featured Video', duration: '', caption: '' },
      EditorComponent: VideoEditor,
      RenderComponent: VideoRender,
    });

    api.ui.registerAdminMenuItem({
      id: 'dashboard',
      label: 'Dashboard',
      path: '/admin',
      group: 'Content',
      icon: 'LayoutDashboard',
      order: 1,
    });

    api.ui.registerAdminMenuItem({
      id: 'content',
      label: 'Content',
      path: '/admin/content',
      group: 'Content',
      icon: 'Files',
      order: 2,
      permission: 'content:read',
    });

    api.ui.registerAdminMenuItem({
      id: 'media',
      label: 'Media Library',
      path: '/admin/media',
      group: 'Content',
      icon: 'Image',
      order: 3,
      permission: 'media:read',
    });

    api.ui.registerAdminMenuItem({
      id: 'menus',
      label: 'Navigation Menus',
      path: '/admin/menus',
      group: 'Appearance',
      icon: 'Navigation',
      order: 10,
      permission: 'menus:read',
    });

    api.commands.registerCommand({
      id: 'nav-dashboard',
      label: 'Go to Admin Dashboard',
      group: 'Navigation',
      shortcut: 'G D',
      action: () => {
        if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('valdevra:navigate', { detail: '/admin' }));
      },
    });

    api.commands.registerCommand({
      id: 'nav-content',
      label: 'Manage Content & Entries',
      group: 'Content',
      shortcut: 'G C',
      action: () => {
        if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('valdevra:navigate', { detail: '/admin/content' }));
      },
    });

    api.commands.registerCommand({
      id: 'nav-media',
      label: 'Open Media Library',
      group: 'Content',
      action: () => {
        if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('valdevra:navigate', { detail: '/admin/media' }));
      },
    });

    api.settings.registerSettingsSchema({
      id: 'valdevra-core-content',
      title: 'Content & Block Engine Settings',
      description: 'Configure default excerpt rules, slug formatting, and block editor defaults.',
      schema: z.object({
        autoTrimSlugs: z.boolean(),
        defaultExcerptLength: z.number().int().min(60).max(320),
        enableCodeLineNumbers: z.boolean(),
        defaultBlockType: z.enum(['paragraph', 'heading', 'image']),
      }),
      defaults: {
        autoTrimSlugs: true,
        defaultExcerptLength: 160,
        enableCodeLineNumbers: true,
        defaultBlockType: 'paragraph',
      },
    });
  },
};
