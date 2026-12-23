import React, { useEffect, useState } from 'react';
import { z } from '@/src/valdevra/zodCompat';
import {
  AlertTriangle,
  Award,
  Check,
  Copy,
  Eye,
  EyeOff,
  ImageOff,
  Info,
  Lightbulb,
  Link2,
  Maximize2,
  Plus,
  Trash2,
  WrapText,
  X,
} from '@/src/valdevra/iconsReact';
import {
  API_VERSION,
  buildAutoplayEmbedUrl,
  isNumericCellValue,
  normalizeCalloutData,
  normalizeTableData,
  parseSocialVideoUrl,
  tokenizeCodeLine,
  useValdevraSdk,
  type CodeTokenKind,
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
  const [copiedAnchor, setCopiedAnchor] = useState(false);

  const handleCopyAnchor = (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    if (typeof window !== 'undefined') {
      const targetUrl = `${window.location.pathname}${window.location.search}#${headingId}`;
      window.history.replaceState(null, '', targetUrl);
      document.getElementById(headingId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      if (navigator.clipboard?.writeText) {
        void navigator.clipboard.writeText(window.location.href).then(() => {
          setCopiedAnchor(true);
          window.setTimeout(() => setCopiedAnchor(false), 1600);
        });
      }
    }
  };

  const anchorLink = (
    <a
      href={`#${headingId}`}
      onClick={handleCopyAnchor}
      aria-label={`Copy link to section ${text}`}
      title={copiedAnchor ? 'Section link copied' : 'Copy section anchor'}
      className="ml-2 inline-flex align-middle items-center opacity-0 group-hover:opacity-70 focus:opacity-100 transition-opacity hover:opacity-100"
      style={{ color: 'var(--valdevra-text-muted, currentColor)' }}
    >
      {copiedAnchor ? (
        <Check className="h-4 w-4 text-emerald-500" aria-hidden="true" />
      ) : (
        <Link2 className="h-4 w-4" aria-hidden="true" />
      )}
    </a>
  );

  if (level === 1) {
    return (
      <h1 id={headingId} className="group scroll-mt-24 text-3xl font-bold tracking-tight mt-6 mb-3">
        {text}
        {anchorLink}
      </h1>
    );
  }
  if (level === 3) {
    return (
      <h3 id={headingId} className="group scroll-mt-24 text-xl font-semibold tracking-tight mt-5 mb-2">
        {text}
        {anchorLink}
      </h3>
    );
  }
  if (level === 4) {
    return (
      <h4 id={headingId} className="group scroll-mt-24 text-lg font-semibold mt-4 mb-2">
        {text}
        {anchorLink}
      </h4>
    );
  }
  return (
    <h2 id={headingId} className="group scroll-mt-24 text-2xl font-bold tracking-tight mt-6 mb-3">
      {text}
      {anchorLink}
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
  const alt = typeof block.data.alt === 'string' && block.data.alt.trim() ? block.data.alt.trim() : 'Editorial image';
  const caption = typeof block.data.caption === 'string' ? block.data.caption.trim() : '';
  const [prevUrl, setPrevUrl] = useState(url);
  const [imgFailed, setImgFailed] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  if (url !== prevUrl) {
    setPrevUrl(url);
    setImgFailed(false);
    setLightboxOpen(false);
  }

  useEffect(() => {
    if (!lightboxOpen || typeof window === 'undefined') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxOpen]);

  if (!url || url === '#') return null;

  return (
    <>
      <figure className="my-6">
        {imgFailed ? (
          <div
            className="flex flex-col items-center justify-center gap-2 rounded-md border px-6 py-12 text-center"
            style={{
              borderColor: 'var(--valdevra-border, rgba(148, 163, 184, 0.28))',
              backgroundColor: 'var(--valdevra-surface-muted, rgba(148, 163, 184, 0.08))',
              color: 'var(--valdevra-text-muted, currentColor)',
            }}
          >
            <ImageOff className="h-6 w-6 opacity-60" aria-hidden="true" />
            <p className="text-xs font-medium">{alt}</p>
            {caption ? <p className="text-[11px] opacity-75">{caption}</p> : null}
          </div>
        ) : (
          <div
            className="group relative overflow-hidden rounded-md border"
            style={{ borderColor: 'var(--valdevra-border, rgba(148, 163, 184, 0.2))' }}
          >
            <img
              src={url}
              alt={alt}
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              onClick={() => setLightboxOpen(true)}
              className="w-full cursor-zoom-in object-cover max-h-[480px] transition-transform duration-300 group-hover:scale-[1.01]"
            />
            <button
              type="button"
              onClick={() => setLightboxOpen(true)}
              aria-label={`Inspect ${alt} in full view`}
              className="absolute right-3 bottom-3 inline-flex items-center gap-1.5 rounded border border-white/25 bg-black/65 px-2.5 py-1 text-[11px] font-medium text-white opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer backdrop-blur-sm"
            >
              <Maximize2 className="h-3 w-3" aria-hidden="true" />
              <span>Expand</span>
            </button>
          </div>
        )}
        {caption ? (
          <figcaption className="mt-2 text-xs opacity-75">{caption}</figcaption>
        ) : null}
      </figure>

      {lightboxOpen && !imgFailed ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={caption || alt}
          onClick={() => setLightboxOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 sm:p-8 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative flex max-h-[90vh] max-w-5xl flex-col overflow-hidden rounded-lg border border-white/15 bg-slate-950 shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setLightboxOpen(false)}
              aria-label="Close image preview"
              className="absolute right-3 top-3 z-10 inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-black/70 text-white hover:bg-black cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
            <img
              src={url}
              alt={alt}
              referrerPolicy="no-referrer"
              className="max-h-[80vh] w-auto max-w-full object-contain"
            />
            {caption || alt ? (
              <div className="border-t border-white/10 px-4 py-2.5 text-xs text-slate-300">
                {caption || alt}
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </>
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

const CODE_TOKEN_CLASSES: Record<CodeTokenKind, string> = {
  plain: 'text-slate-100',
  keyword: 'text-violet-300 font-medium',
  string: 'text-emerald-300',
  comment: 'text-slate-400 italic',
  number: 'text-amber-300',
  type: 'text-cyan-300',
  function: 'text-sky-300',
};

function CodeRender({ block }: ValdevraBlockRenderProps) {
  const sdk = useValdevraSdk();
  const showLineNumbers = sdk.enableCodeLineNumbers !== false;
  const language = typeof block.data.language === 'string' && block.data.language.trim()
    ? block.data.language.trim()
    : 'code';
  const code = typeof block.data.code === 'string' ? block.data.code : '';
  const lines = code.split('\n');
  const [copied, setCopied] = useState(false);
  const [wrapLines, setWrapLines] = useState(false);

  const handleCopy = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(code).then(() => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1600);
      });
    }
  };

  return (
    <div className="my-5 overflow-hidden rounded-md border border-slate-800 bg-slate-950 text-slate-100 shadow-sm">
      <div className="flex items-center justify-between gap-3 border-b border-white/10 bg-slate-900/70 px-3.5 py-2 font-mono text-[11px] text-slate-400">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="font-semibold text-slate-200 uppercase tracking-wider">{language}</span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span className="tabular-nums text-slate-400">
            {lines.length} {lines.length === 1 ? 'line' : 'lines'}
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setWrapLines((w) => !w)}
            aria-pressed={wrapLines}
            className="inline-flex items-center gap-1 rounded border border-white/15 px-2 py-0.5 text-[10px] font-medium text-slate-300 hover:bg-white/10 cursor-pointer whitespace-nowrap"
          >
            <WrapText className="h-3 w-3" aria-hidden="true" />
            <span>{wrapLines ? 'Unwrap' : 'Wrap'}</span>
          </button>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1 rounded border border-white/15 px-2 py-0.5 text-[10px] font-medium text-slate-200 hover:bg-white/10 cursor-pointer whitespace-nowrap"
          >
            {copied ? (
              <>
                <Check className="h-3 w-3 text-emerald-400" aria-hidden="true" />
                <span className="text-emerald-300">Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3 w-3" aria-hidden="true" />
                <span>Copy</span>
              </>
            )}
          </button>
        </div>
      </div>
      <pre className="overflow-x-auto p-4 font-mono text-xs leading-relaxed">
        {showLineNumbers ? (
          <code className="block min-w-full" data-line-numbers="true">
            {lines.map((line, index) => {
              const tokens = tokenizeCodeLine(line, language);
              return (
                <span key={index} className="flex">
                  <span
                    aria-hidden="true"
                    className="mr-4 inline-block w-8 shrink-0 select-none text-right text-slate-500 tabular-nums"
                  >
                    {index + 1}
                  </span>
                  <span
                    className={`flex-1 ${wrapLines ? 'whitespace-pre-wrap break-words' : 'whitespace-pre'}`}
                  >
                    {tokens.length > 0
                      ? tokens.map((tok, tokIdx) => (
                          <span key={tokIdx} className={CODE_TOKEN_CLASSES[tok.kind]}>
                            {tok.text}
                          </span>
                        ))
                      : '\u200B'}
                  </span>
                </span>
              );
            })}
          </code>
        ) : (
          <code
            data-line-numbers="false"
            className={wrapLines ? 'whitespace-pre-wrap break-words' : 'whitespace-pre'}
          >
            {lines.map((line, index) => {
              const tokens = tokenizeCodeLine(line, language);
              return (
                <React.Fragment key={index}>
                  {tokens.map((tok, tokIdx) => (
                    <span key={tokIdx} className={CODE_TOKEN_CLASSES[tok.kind]}>
                      {tok.text}
                    </span>
                  ))}
                  {index < lines.length - 1 ? '\n' : null}
                </React.Fragment>
              );
            })}
          </code>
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
  const [thumbFailed, setThumbFailed] = useState(false);

  if (parsed.embedUrl !== prevEmbed) {
    setPrevEmbed(parsed.embedUrl);
    setActivated(false);
    setThumbFailed(false);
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
  const posterSrc = parsed.autoThumbnailUrl
    ? sanitizeUrl(parsed.autoThumbnailUrl)
    : '';
  const hasPoster = Boolean(posterSrc && posterSrc !== '#' && !thumbFailed);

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
            className="group relative flex h-full w-full flex-col items-center justify-center gap-3 overflow-hidden bg-gradient-to-br from-slate-900 via-slate-950 to-black text-white cursor-pointer"
            aria-label={`Play ${parsed.platformLabel} video: ${title || role}`}
          >
            {hasPoster ? (
              <img
                src={posterSrc}
                alt={title || `${parsed.platformLabel} video preview`}
                loading="lazy"
                referrerPolicy="no-referrer"
                onError={() => setThumbFailed(true)}
                className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.02]"
              />
            ) : null}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-black/40 to-black/30"
            />
            <span
              className="relative z-10 flex h-14 w-14 items-center justify-center rounded-full text-white shadow-lg transition-transform group-hover:scale-105"
              style={{
                backgroundImage:
                  'var(--valdevra-grad, linear-gradient(135deg, #E11D48 0%, #F59E0B 100%))',
              }}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <polygon points="6,4 20,12 6,20" />
              </svg>
            </span>
            <span className="relative z-10 text-xs font-semibold tracking-wide drop-shadow">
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

function CalloutEditor({ block, onChange }: ValdevraBlockEditorProps) {
  const norm = normalizeCalloutData(block.data);
  return (
    <div className="space-y-2.5">
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="block text-xs font-medium text-slate-700">
          Callout Variant
          <select
            value={norm.variant}
            onChange={(e) => onChange({ ...block.data, variant: e.target.value })}
            className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
          >
            <option value="note">Editorial Note</option>
            <option value="tip">Pro Tip</option>
            <option value="warning">Advisory Warning</option>
            <option value="verdict">Editor Verdict</option>
            <option value="spoiler">Spoiler Disclosure</option>
          </select>
        </label>
        <label className="block text-xs font-medium text-slate-700">
          Heading
          <input
            type="text"
            value={typeof block.data.title === 'string' ? block.data.title : ''}
            onChange={(e) => onChange({ ...block.data, title: e.target.value })}
            placeholder={norm.label}
            className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
          />
        </label>
      </div>
      <textarea
        aria-label="Callout content"
        rows={3}
        value={norm.text}
        onChange={(e) => onChange({ ...block.data, text: e.target.value })}
        placeholder="Write structured note, advisory, or spoiler text..."
        className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
      />
    </div>
  );
}

const CALLOUT_ACCENTS = {
  note: { border: 'rgba(59, 130, 246, 0.35)', tint: 'rgba(59, 130, 246, 0.08)', color: '#60A5FA' },
  tip: { border: 'rgba(16, 185, 129, 0.35)', tint: 'rgba(16, 185, 129, 0.08)', color: '#34D399' },
  warning: { border: 'rgba(245, 158, 11, 0.42)', tint: 'rgba(245, 158, 11, 0.09)', color: '#FBBF24' },
  verdict: { border: 'rgba(225, 29, 72, 0.38)', tint: 'rgba(225, 29, 72, 0.08)', color: '#FB7185' },
  spoiler: { border: 'rgba(168, 85, 247, 0.38)', tint: 'rgba(168, 85, 247, 0.08)', color: '#C084FC' },
} as const;

function CalloutRender({ block, sanitizeHtml }: ValdevraBlockRenderProps) {
  const norm = normalizeCalloutData(block.data);
  const [revealed, setRevealed] = useState(norm.defaultOpen);
  const [prevVariant, setPrevVariant] = useState(norm.variant);

  if (norm.variant !== prevVariant) {
    setPrevVariant(norm.variant);
    setRevealed(norm.defaultOpen);
  }

  const tone = CALLOUT_ACCENTS[norm.variant];
  const IconComp =
    norm.variant === 'tip'
      ? Lightbulb
      : norm.variant === 'warning'
        ? AlertTriangle
        : norm.variant === 'verdict'
          ? Award
          : norm.variant === 'spoiler'
            ? revealed
              ? EyeOff
              : Eye
            : Info;

  return (
    <aside
      aria-label={norm.title}
      className="my-6 rounded-lg border p-4 sm:p-5 space-y-2.5"
      style={{
        borderColor: tone.border,
        backgroundColor: `var(--valdevra-surface-muted, ${tone.tint})`,
        backgroundImage: `linear-gradient(135deg, ${tone.tint}, transparent 75%)`,
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <IconComp className="h-4 w-4 shrink-0" style={{ color: tone.color }} aria-hidden="true" />
          <span className="text-sm font-semibold">{norm.title}</span>
          {norm.title !== norm.label ? (
            <span className="font-mono text-[11px] opacity-70">· {norm.label}</span>
          ) : null}
        </div>
        {norm.variant === 'spoiler' ? (
          <button
            type="button"
            onClick={() => setRevealed((open) => !open)}
            aria-expanded={revealed}
            className="inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-xs font-medium cursor-pointer hover:opacity-85 whitespace-nowrap"
            style={{
              borderColor: tone.border,
              color: 'var(--valdevra-text, currentColor)',
            }}
          >
            {revealed ? (
              <>
                <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Hide Spoiler</span>
              </>
            ) : (
              <>
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Reveal Spoiler</span>
              </>
            )}
          </button>
        ) : null}
      </div>

      {norm.variant === 'spoiler' && !revealed ? (
        <p className="text-xs italic opacity-75">
          Spoiler content hidden by default. Activate “Reveal Spoiler” to read.
        </p>
      ) : (
        <div
          className="text-sm leading-relaxed"
          dangerouslySetInnerHTML={{ __html: sanitizeHtml(norm.text) }}
        />
      )}
    </aside>
  );
}

function TableEditor({ block, onChange }: ValdevraBlockEditorProps) {
  const table = normalizeTableData(block.data);

  const updateHeaders = (nextHeaders: string[]) =>
    onChange({ ...block.data, headers: nextHeaders, rows: table.rows });

  const updateRows = (nextRows: string[][]) =>
    onChange({ ...block.data, headers: table.headers, rows: nextRows });

  const addColumn = () => {
    const nextHeaders = [...table.headers, `Column ${table.headers.length + 1}`];
    const nextRows = table.rows.map((r) => [...r, '']);
    onChange({ ...block.data, headers: nextHeaders, rows: nextRows });
  };

  const removeLastColumn = () => {
    if (table.headers.length <= 1) return;
    const nextHeaders = table.headers.slice(0, -1);
    const nextRows = table.rows.map((r) => r.slice(0, -1));
    onChange({ ...block.data, headers: nextHeaders, rows: nextRows });
  };

  const addRow = () => {
    updateRows([...table.rows, table.headers.map(() => '')]);
  };

  const removeRow = (rowIndex: number) => {
    updateRows(table.rows.filter((_, idx) => idx !== rowIndex));
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <input
          type="text"
          aria-label="Table caption"
          value={table.caption}
          onChange={(e) => onChange({ ...block.data, caption: e.target.value })}
          placeholder="Optional table caption (e.g. Benchmark Results)"
          className="flex-1 min-w-[200px] rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
        />
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={addColumn}
            className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Plus className="h-3 w-3" aria-hidden="true" />
            Column
          </button>
          <button
            type="button"
            onClick={removeLastColumn}
            disabled={table.headers.length <= 1}
            className="rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-600 hover:bg-slate-50 disabled:opacity-40"
          >
            - Col
          </button>
          <button
            type="button"
            onClick={addRow}
            className="inline-flex items-center gap-1 rounded border border-slate-300 bg-slate-900 px-2.5 py-1 text-xs font-medium text-white hover:bg-slate-800"
          >
            <Plus className="h-3 w-3" aria-hidden="true" />
            Row
          </button>
        </div>
      </div>

      <div className="overflow-x-auto rounded border border-slate-200 bg-white">
        <table className="w-full border-collapse text-xs">
          <thead className="bg-slate-50">
            <tr>
              {table.headers.map((h, colIdx) => (
                <th key={colIdx} className="border-b border-slate-200 p-1.5 text-left">
                  <input
                    type="text"
                    aria-label={`Column ${colIdx + 1} header`}
                    value={h}
                    onChange={(e) => {
                      const next = [...table.headers];
                      next[colIdx] = e.target.value;
                      updateHeaders(next);
                    }}
                    className="w-full rounded border border-slate-200 px-2 py-1 font-semibold text-slate-900"
                  />
                </th>
              ))}
              <th className="w-8 border-b border-slate-200" />
            </tr>
          </thead>
          <tbody>
            {table.rows.map((row, rowIdx) => (
              <tr key={rowIdx} className="border-b border-slate-100 last:border-b-0">
                {row.map((cell, colIdx) => (
                  <td key={colIdx} className="p-1.5">
                    <input
                      type="text"
                      aria-label={`Row ${rowIdx + 1} column ${colIdx + 1}`}
                      value={cell}
                      onChange={(e) => {
                        const next = table.rows.map((r, rIdx) =>
                          rIdx === rowIdx
                            ? r.map((c, cIdx) => (cIdx === colIdx ? e.target.value : c))
                            : r
                        );
                        updateRows(next);
                      }}
                      className="w-full rounded border border-slate-200 px-2 py-1 text-slate-800"
                    />
                  </td>
                ))}
                <td className="p-1.5 text-right">
                  <button
                    type="button"
                    aria-label={`Remove row ${rowIdx + 1}`}
                    onClick={() => removeRow(rowIdx)}
                    className="rounded p-1 text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function TableRender({ block }: ValdevraBlockRenderProps) {
  const table = normalizeTableData(block.data);
  if (table.headers.length === 0) return null;

  const numericCols = table.headers.map(
    (_, colIdx) =>
      table.rows.length > 0 &&
      table.rows.every((row) => {
        const val = (row[colIdx] ?? '').trim();
        return val === '' || isNumericCellValue(val);
      })
  );

  return (
    <figure
      className="my-6 overflow-hidden rounded-lg border"
      style={{
        borderColor: 'var(--valdevra-border, rgba(148, 163, 184, 0.28))',
        backgroundColor: 'var(--valdevra-surface, transparent)',
      }}
    >
      {table.caption ? (
        <figcaption
          className="border-b px-4 py-2.5 text-xs font-semibold tracking-wide"
          style={{
            borderColor: 'var(--valdevra-border, rgba(148, 163, 184, 0.2))',
            color: 'var(--valdevra-text-muted, currentColor)',
          }}
        >
          {table.caption}
        </figcaption>
      ) : null}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr
              className="border-b text-xs uppercase tracking-wider"
              style={{
                borderColor: 'var(--valdevra-border, rgba(148, 163, 184, 0.25))',
                backgroundColor: 'var(--valdevra-surface-muted, rgba(148, 163, 184, 0.08))',
              }}
            >
              {table.headers.map((header, idx) => (
                <th
                  key={idx}
                  scope="col"
                  className={`px-4 py-2.5 font-semibold whitespace-nowrap ${
                    numericCols[idx] ? 'text-right' : 'text-left'
                  }`}
                >
                  {header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {table.rows.map((row, rIdx) => (
              <tr
                key={rIdx}
                className="border-b last:border-b-0 transition-colors"
                style={{
                  borderColor: 'var(--valdevra-border, rgba(148, 163, 184, 0.16))',
                  backgroundColor:
                    table.striped && rIdx % 2 === 1
                      ? 'var(--valdevra-surface-muted, rgba(148, 163, 184, 0.04))'
                      : 'transparent',
                }}
              >
                {row.map((cell, cIdx) => {
                  const colIsNumeric = numericCols[cIdx] === true;
                  const cellIsNumeric = isNumericCellValue(cell);
                  return (
                    <td
                      key={cIdx}
                      className={`px-4 ${table.compact ? 'py-2' : 'py-2.5'} ${
                        colIsNumeric
                          ? 'font-mono tabular-nums text-right whitespace-nowrap'
                          : cellIsNumeric
                            ? 'font-mono tabular-nums whitespace-nowrap'
                            : ''
                      }`}
                    >
                      {cell}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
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

    api.editor.registerBlock({
      type: 'admonition',
      label: 'Callout / Spoiler',
      category: 'text',
      description: 'Structured note, tip, warning, verdict, or collapsible spoiler disclosure',
      defaultData: {
        variant: 'note',
        title: 'Editorial Note',
        text: 'Key context or methodology note for readers.',
      },
      EditorComponent: CalloutEditor,
      RenderComponent: CalloutRender,
    });

    api.editor.registerBlock({
      type: 'table',
      label: 'Data Table',
      category: 'layout',
      description: 'Structured comparison & specification table with automatic numeric alignment',
      defaultData: {
        caption: 'Specification Matrix',
        headers: ['Metric', 'Measured', 'Target'],
        rows: [
          ['Latency', '12 ms', '< 20 ms'],
          ['Throughput', '4,800 req/s', '3,500 req/s'],
        ],
        striped: true,
      },
      EditorComponent: TableEditor,
      RenderComponent: TableRender,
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
