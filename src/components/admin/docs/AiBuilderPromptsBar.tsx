import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Eye,
  FileCode2,
  Palette,
  Plug,
  X,
} from '@/src/valdevra/iconsReact';
import {
  AI_BUILDER_PROMPTS,
  type AiPromptKind,
  copyTextToClipboard,
} from './aiPromptBuilders';

interface AiBuilderPromptsBarProps {
  onDownload: (filename: string, content: string) => void;
}

function getPromptIcon(id: AiPromptKind) {
  if (id === 'plugin') return Plug;
  if (id === 'theme') return Palette;
  return FileCode2;
}

export function AiBuilderPromptsBar({ onDownload }: AiBuilderPromptsBarProps) {
  const [copiedId, setCopiedId] = useState<AiPromptKind | null>(null);
  const [previewId, setPreviewId] = useState<AiPromptKind | null>(null);
  const [copyFeedbackError, setCopyFeedbackError] = useState<string | null>(null);

  const builtPrompts = useMemo(() => {
    const map = {} as Record<AiPromptKind, { text: string; lines: number; kb: string }>;
    for (const item of AI_BUILDER_PROMPTS) {
      const text = item.build();
      const lines = text.split('\n').length;
      const kb = (new TextEncoder().encode(text).length / 1024).toFixed(1);
      map[item.id] = { text, lines, kb };
    }
    return map;
  }, []);

  const handleCopyPrompt = async (id: AiPromptKind) => {
    setCopyFeedbackError(null);
    const content = builtPrompts[id].text;
    const ok = await copyTextToClipboard(content);
    if (ok) {
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2200);
    } else {
      setPreviewId(id);
      setCopyFeedbackError(
        'Clipboard access was blocked by the browser. The full prompt is opened below so you can select and copy or download it.'
      );
    }
  };

  const activeDescriptor = previewId
    ? AI_BUILDER_PROMPTS.find((p) => p.id === previewId) ?? null
    : null;
  const activeBuilt = previewId ? builtPrompts[previewId] : null;

  return (
    <section
      aria-labelledby="docs-ai-prompts-heading"
      className="rounded-lg border border-slate-200 bg-white overflow-hidden"
    >
      {/* Top General Bar + 3 Primary Copy Buttons */}
      <div className="flex flex-col gap-4 px-6 py-5 border-b border-slate-200 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1 max-w-2xl">
          <p className="font-mono text-[11px] text-slate-500">
            External AI Builder Ready · Copy Once &amp; Paste · Zero External Calls
          </p>
          <h2 id="docs-ai-prompts-heading" className="text-base font-bold text-slate-900">
            One-Click SDK API Prompts for External AI Builders
          </h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            Copy a single prompt below and paste it once into your external AI builder. It supplies
            the exact ValdevraCMS Pro folder structure, live{' '}
            <code className="font-mono text-[11px] text-slate-900">@cmsvaldevra/sdk</code>{' '}
            signatures, portable{' '}
            <code className="font-mono text-[11px] text-slate-900">.valdevra.json</code> schemas,
            and all 6 security verification gates so generated extensions install cleanly.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {AI_BUILDER_PROMPTS.map((item) => {
            const Icon = getPromptIcon(item.id);
            const isPrimary = item.id === 'all-in-one';
            const isCopied = copiedId === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => void handleCopyPrompt(item.id)}
                className={
                  isPrimary
                    ? 'inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900'
                    : 'inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-50 transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900'
                }
              >
                {isCopied ? (
                  <>
                    <Check
                      className={`h-3.5 w-3.5 ${isPrimary ? 'text-emerald-400' : 'text-emerald-700'}`}
                      aria-hidden="true"
                    />
                    <span>Copied {item.buttonLabel}</span>
                  </>
                ) : (
                  <>
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{item.buttonLabel}</span>
                  </>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* 3-Column Flat Hairline Breakdown (All-in-One vs Plugin Special Mode vs Theme Special Mode) */}
      <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-slate-200 bg-slate-50/50">
        {AI_BUILDER_PROMPTS.map((item) => {
          const stats = builtPrompts[item.id];
          const isPreviewing = previewId === item.id;
          const isCopied = copiedId === item.id;
          return (
            <div key={item.id} className="px-6 py-4 flex flex-col justify-between gap-3">
              <div className="space-y-1">
                <p className="font-mono text-[11px] font-medium text-slate-500">
                  {item.modeLabel}
                </p>
                <p className="text-xs font-semibold text-slate-900">{item.title}</p>
                <p className="text-xs text-slate-600 leading-relaxed">{item.summary}</p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/80 text-[11px]">
                <span className="font-mono tabular-nums text-slate-500">
                  {stats.lines} lines · {stats.kb} KB
                </span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => void handleCopyPrompt(item.id)}
                    className="inline-flex items-center gap-1 font-medium text-slate-800 hover:text-slate-950 transition-colors whitespace-nowrap"
                  >
                    {isCopied ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-700" aria-hidden="true" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" aria-hidden="true" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewId(isPreviewing ? null : item.id)}
                    aria-expanded={isPreviewing}
                    className="inline-flex items-center gap-1 font-medium text-slate-700 hover:text-slate-950 transition-colors whitespace-nowrap"
                  >
                    <Eye className="h-3 w-3" aria-hidden="true" />
                    <span>{isPreviewing ? 'Hide' : 'Preview'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDownload(item.filename, stats.text)}
                    className="inline-flex items-center gap-1 font-medium text-slate-700 hover:text-slate-950 transition-colors whitespace-nowrap"
                  >
                    <Download className="h-3 w-3" aria-hidden="true" />
                    <span>.md</span>
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Expandable Inline Full Prompt Preview */}
      {activeDescriptor && activeBuilt ? (
        <div className="border-t border-slate-200 bg-slate-950 text-slate-100">
          {copyFeedbackError ? (
            <div className="border-b border-amber-800 bg-amber-950/70 px-6 py-2.5 text-xs text-amber-200">
              {copyFeedbackError}
            </div>
          ) : null}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-slate-900 px-6 py-2.5 text-[11px] text-slate-300">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <span className="font-mono font-semibold text-slate-100 truncate">
                {activeDescriptor.filename}
              </span>
              <span className="text-slate-600" aria-hidden="true">
                ·
              </span>
              <span className="font-mono tabular-nums text-slate-400">
                {activeBuilt.lines} lines · {activeBuilt.kb} KB
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void handleCopyPrompt(activeDescriptor.id)}
                className="inline-flex items-center gap-1 rounded bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-900 hover:bg-slate-200 transition-colors whitespace-nowrap"
              >
                {copiedId === activeDescriptor.id ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-700" aria-hidden="true" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" aria-hidden="true" />
                    <span>Copy Full Prompt</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => onDownload(activeDescriptor.filename, activeBuilt.text)}
                className="inline-flex items-center gap-1 rounded border border-slate-700 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                <Download className="h-3 w-3" aria-hidden="true" />
                <span>Download .md</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setPreviewId(null);
                  setCopyFeedbackError(null);
                }}
                aria-label="Close prompt preview"
                className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-slate-300 hover:bg-slate-800 hover:text-white transition-colors whitespace-nowrap"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Close</span>
              </button>
            </div>
          </div>
          <pre className="max-h-96 overflow-auto px-6 py-4 font-mono text-[12px] leading-relaxed text-slate-100 whitespace-pre-wrap break-words">
            <code>{activeBuilt.text}</code>
          </pre>
        </div>
      ) : null}
    </section>
  );
}
