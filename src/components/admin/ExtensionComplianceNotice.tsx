import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Check,
  Copy,
  Download,
  ShieldCheck,
} from '@/src/valdevra/iconsReact';
import {
  API_VERSION,
  MANDATORY_EXTENSION_NOTICE,
  buildMandatoryComplianceNoticeMarkdown,
} from '@cmsvaldevra/sdk';
import { cmsRoutes } from '@/src/core/routes';

export type ComplianceNoticeVariant = 'full' | 'banner' | 'compact';

interface ExtensionComplianceNoticeProps {
  variant: ComplianceNoticeVariant;
  expectedKind?: 'plugin' | 'theme';
  onNavigate?: (path: string) => void;
  className?: string;
}

function triggerAdminNavigate(path: string, customNavigate?: (path: string) => void) {
  if (customNavigate) {
    customNavigate(path);
    return;
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('valdevra:navigate', { detail: path }));
  }
}

function triggerMarkdownDownload(filename: string, content: string) {
  if (typeof window === 'undefined') return;
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function ExtensionComplianceNotice({
  variant,
  expectedKind,
  onNavigate,
  className = '',
}: ExtensionComplianceNoticeProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(buildMandatoryComplianceNoticeMarkdown());
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked in restricted browser contexts
    }
  };

  if (variant === 'compact') {
    const kindWord = expectedKind === 'theme' ? 'theme' : 'plugin';
    const requiredFiles =
      expectedKind === 'theme'
        ? 'manifest.ts, tokens.ts (15 --valdevra-* variables), customizer.ts, templates/index.tsx (6 slots), index.tsx'
        : 'manifest.ts, index.tsx (export default), and optional package.valdevra.json';

    return (
      <section
        aria-label="Mandatory extension compliance notice"
        data-testid="compliance-notice-compact"
        className={`rounded-lg border border-amber-300 bg-amber-50/75 px-4 py-3 text-xs text-slate-800 ${className}`}
      >
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-2.5 min-w-0">
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0 text-amber-700"
              aria-hidden="true"
            />
            <div className="space-y-1 min-w-0">
              <p className="font-semibold text-slate-900">
                Required Notice — Exact Structure &amp; Local-Only SDK Required
              </p>
              <p className="leading-relaxed text-slate-700">
                Every {kindWord} must keep the official ValdevraCMS Pro layout ({requiredFiles}),
                import only from{' '}
                <code className="font-mono text-[11px] font-medium text-slate-900">
                  @cmsvaldevra/sdk
                </code>{' '}
                v{API_VERSION}, and contain zero raw external API calls. All 6 local security and
                error gates must pass before installation is enabled.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0 sm:pl-3">
            <button
              type="button"
              onClick={() => triggerAdminNavigate('/admin/docs', onNavigate)}
              className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-900 hover:bg-amber-100/60 transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
            >
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Read Docs</span>
            </button>
          </div>
        </div>
      </section>
    );
  }

  if (variant === 'banner') {
    return (
      <section
        aria-label="Mandatory extension compliance notice"
        data-testid="compliance-notice-banner"
        className={`rounded-lg border border-amber-300 bg-amber-50/70 px-5 py-4 text-slate-900 ${className}`}
      >
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3 min-w-0">
            <AlertTriangle
              className="mt-0.5 h-5 w-5 shrink-0 text-amber-700"
              aria-hidden="true"
            />
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-amber-900">
                <span className="font-semibold">Important Notice</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">@cmsvaldevra/sdk v{API_VERSION}</span>
                <span aria-hidden="true">·</span>
                <span>Strict Local-Only Runtime</span>
              </div>
              <h2 className="text-sm font-semibold text-slate-900 [text-wrap:balance]">
                {MANDATORY_EXTENSION_NOTICE.shortHeadline}
              </h2>
              <p className="text-xs leading-relaxed text-slate-700 max-w-3xl">
                To be accepted by ValdevraCMS Pro, user-built plugins and themes must keep the exact
                standard folder layout, use only{' '}
                <code className="font-mono text-[11px] font-medium text-slate-900">
                  @cmsvaldevra/sdk
                </code>{' '}
                with zero built-in external backend API calls, and pass all 6 local security and
                error dry-run gates. Optional external HTTPS endpoints can only be added visually in{' '}
                <span className="font-medium text-slate-900">Settings &amp; Backup</span>.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                  <span>Copied Rules</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Copy Rules</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => triggerAdminNavigate('/admin/docs', onNavigate)}
              className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
            >
              <span>Open Full Docs</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>
    );
  }

  // Full editorial edition rendered at the top of Docs Hub (/admin/docs)
  return (
    <section
      aria-labelledby="mandatory-compliance-heading"
      data-testid="compliance-notice-full"
      className={`rounded-lg border border-amber-300 bg-white overflow-hidden ${className}`}
    >
      <div className="border-b border-amber-200 bg-amber-50/80 px-6 py-6 sm:px-8">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-2.5 max-w-3xl">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-amber-900">
              <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0" aria-hidden="true" />
              <span className="font-semibold">Important Acceptance Requirement</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {MANDATORY_EXTENSION_NOTICE.sdkImport} v{MANDATORY_EXTENSION_NOTICE.apiVersion}
              </span>
              <span aria-hidden="true">·</span>
              <span>4 Mandatory Rules</span>
              <span aria-hidden="true">·</span>
              <span>6 Verification Gates</span>
            </div>
            <h1
              id="mandatory-compliance-heading"
              className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 [text-wrap:balance]"
            >
              {MANDATORY_EXTENSION_NOTICE.headline}
            </h1>
            <p className="text-sm sm:text-[15px] leading-relaxed text-slate-700">
              {MANDATORY_EXTENSION_NOTICE.subheadline}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex items-center gap-2 rounded-md bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                  <span>Copied Full Notice</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" aria-hidden="true" />
                  <span>Copy Mandatory Rules</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() =>
                triggerMarkdownDownload(
                  'CMSVALDEVRA-EXTENSION-COMPLIANCE-NOTICE.md',
                  buildMandatoryComplianceNoticeMarkdown()
                )
              }
              className="inline-flex items-center gap-2 rounded-md border border-slate-300 bg-white px-4 py-2.5 text-xs font-medium text-slate-800 hover:bg-slate-50 transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>Download Notice (.md)</span>
            </button>
          </div>
        </div>
      </div>

      {/* 4 Flat Hairline-Divided Pillars — zero nested cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 border-b border-slate-200">
        {MANDATORY_EXTENSION_NOTICE.pillars.map((pillar, idx) => {
          const borderClasses = [
            idx % 2 === 0 ? 'md:border-r md:border-slate-200' : '',
            idx < 2 ? 'md:border-b md:border-slate-200' : '',
          ]
            .filter(Boolean)
            .join(' ');
          return (
            <div key={pillar.id} className={`px-6 py-5 sm:px-8 space-y-2.5 ${borderClasses}`}>
              <div className="flex items-baseline gap-2.5">
                <span className="font-mono text-xs font-semibold tabular-nums text-amber-700">
                  {pillar.number}.
                </span>
                <h2 className="text-base font-semibold text-slate-900">{pillar.title}</h2>
              </div>
              <p className="text-sm leading-relaxed text-slate-600">{pillar.summary}</p>
              <dl className="pt-1 space-y-1.5 text-xs">
                <div className="flex flex-col sm:flex-row sm:gap-2">
                  <dt className="font-semibold text-emerald-800 shrink-0">Accepted:</dt>
                  <dd className="font-mono text-[11px] text-slate-800 break-words">
                    {pillar.requiredContract}
                  </dd>
                </div>
                <div className="flex flex-col sm:flex-row sm:gap-2">
                  <dt className="font-semibold text-red-800 shrink-0">Blocked:</dt>
                  <dd className="text-slate-600">{pillar.rejectedExample}</dd>
                </div>
              </dl>
            </div>
          );
        })}
      </div>

      {/* Quick Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 px-6 py-3.5 sm:px-8 text-xs">
        <div className="flex items-center gap-2 text-slate-600">
          <ShieldCheck className="h-4 w-4 text-emerald-700 shrink-0" aria-hidden="true" />
          <span>
            Automatic verification runs locally before every install · Failed live activations roll
            back cleanly.
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <button
            type="button"
            onClick={() => triggerAdminNavigate(cmsRoutes.api('builder'), onNavigate)}
            className="font-semibold text-slate-900 hover:underline whitespace-nowrap shrink-0"
          >
            Open Developer API
          </button>
          <span className="text-slate-300" aria-hidden="true">
            /
          </span>
          <button
            type="button"
            onClick={() => triggerAdminNavigate(cmsRoutes.api('validator'), onNavigate)}
            className="font-semibold text-slate-900 hover:underline whitespace-nowrap shrink-0"
          >
            Test &amp; Validate Package
          </button>
          <span className="text-slate-300" aria-hidden="true">
            /
          </span>
          <button
            type="button"
            onClick={() => triggerAdminNavigate('/admin/settings', onNavigate)}
            className="font-semibold text-slate-900 hover:underline whitespace-nowrap shrink-0"
          >
            Visual External APIs
          </button>
        </div>
      </div>
    </section>
  );
}
