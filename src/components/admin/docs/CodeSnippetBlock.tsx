import React, { useState } from 'react';
import { Check, Copy } from '@/src/valdevra/iconsReact';

interface CodeSnippetBlockProps {
  title: string;
  language?: string;
  code: string;
  tone?: 'dark' | 'light';
}

export function CodeSnippetBlock({
  title,
  language,
  code,
  tone = 'dark',
}: CodeSnippetBlockProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked in restricted browser context
    }
  };

  if (tone === 'light') {
    return (
      <div className="border-t border-b border-slate-200 bg-slate-50">
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-2 text-[11px] text-slate-600">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-mono font-medium text-slate-900 truncate">{title}</span>
            {language ? (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-slate-500">{language}</span>
              </>
            ) : null}
          </div>
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex items-center gap-1 text-slate-700 hover:text-slate-950 font-medium transition-colors duration-150 whitespace-nowrap shrink-0"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Copy</span>
              </>
            )}
          </button>
        </div>
        <pre className="overflow-x-auto px-4 py-3.5 font-mono text-[12px] leading-relaxed text-slate-800">
          <code>{code}</code>
        </pre>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-md border border-slate-800 bg-slate-950 text-slate-100">
      <div className="flex items-center justify-between gap-3 border-b border-slate-800 bg-slate-900 px-4 py-2 text-[11px] text-slate-300">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-mono font-medium text-slate-100 truncate">{title}</span>
          {language ? (
            <>
              <span className="text-slate-600" aria-hidden="true">
                ·
              </span>
              <span className="font-mono text-slate-400">{language}</span>
            </>
          ) : null}
        </div>
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-slate-200 hover:bg-slate-800 hover:text-white font-medium transition-colors duration-150 whitespace-nowrap shrink-0"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="overflow-x-auto px-4 py-3.5 font-mono text-[12px] leading-relaxed text-slate-100">
        <code>{code}</code>
      </pre>
    </div>
  );
}
