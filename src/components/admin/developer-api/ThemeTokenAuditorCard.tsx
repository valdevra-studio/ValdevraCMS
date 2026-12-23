import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Info,
  Palette,
  XCircle,
} from '@/src/valdevra/iconsReact';
import {
  auditThemeTokens,
  formatThemeTokensCssBlock,
  isSafeCssValue,
  type ValdevraThemeTokens,
} from '@cmsvaldevra/sdk';

interface ThemeTokenAuditorCardProps {
  copiedKey: string | null;
  onCopy: (key: string, text: string) => void;
}

interface ThemePreset {
  id: string;
  label: string;
  expectDarkMode: boolean;
  tokens: ValdevraThemeTokens;
}

const THEME_PRESETS: readonly ThemePreset[] = [
  {
    id: 'editorial-light',
    label: 'Editorial Light (AAA)',
    expectDarkMode: false,
    tokens: {
      colors: {
        background: '#FAF9F6',
        surface: '#FFFFFF',
        surfaceMuted: '#F1F5F9',
        text: '#0F172A',
        textMuted: '#475569',
        border: '#CBD5E1',
        accent: '#0F172A',
        accentText: '#FFFFFF',
      },
      typography: {
        displayFont: 'Playfair Display, Georgia, serif',
        bodyFont: 'Plus Jakarta Sans, system-ui, sans-serif',
        monoFont: 'JetBrains Mono, ui-monospace, monospace',
      },
      spacing: {
        containerMax: '1200px',
        sectionGap: '3rem',
      },
      radii: {
        card: '0.5rem',
        button: '0.375rem',
      },
    },
  },
  {
    id: 'midnight-dark',
    label: 'Midnight Studio (Dark)',
    expectDarkMode: true,
    tokens: {
      colors: {
        background: '#0B1120',
        surface: '#111827',
        surfaceMuted: '#1E293B',
        text: '#F8FAFC',
        textMuted: '#CBD5E1',
        border: '#334155',
        accent: '#38BDF8',
        accentText: '#0B1120',
      },
      typography: {
        displayFont: 'Plus Jakarta Sans, system-ui, sans-serif',
        bodyFont: 'Plus Jakarta Sans, system-ui, sans-serif',
        monoFont: 'JetBrains Mono, ui-monospace, monospace',
      },
      spacing: {
        containerMax: '1200px',
        sectionGap: '3.5rem',
      },
      radii: {
        card: '0.625rem',
        button: '0.375rem',
      },
    },
  },
  {
    id: 'low-contrast',
    label: 'Low-Contrast Failure',
    expectDarkMode: false,
    tokens: {
      colors: {
        background: '#F8FAFC',
        surface: '#FFFFFF',
        surfaceMuted: '#F1F5F9',
        text: '#94A3B8',
        textMuted: '#CBD5E1',
        border: '#F1F5F9',
        accent: '#FACC15',
        accentText: '#FFFFFF',
      },
      typography: {
        displayFont: 'CustomBrandFont',
        bodyFont: 'Plus Jakarta Sans, system-ui, sans-serif',
        monoFont: 'JetBrains Mono, ui-monospace, monospace',
      },
      spacing: {
        containerMax: '1200px',
        sectionGap: '2.5rem',
      },
      radii: {
        card: '0.5rem',
        button: '0.375rem',
      },
    },
  },
];

const COLOR_FIELDS: ReadonlyArray<{
  key: keyof ValdevraThemeTokens['colors'];
  label: string;
  cssVar: string;
}> = [
  { key: 'background', label: 'Page Background', cssVar: '--valdevra-bg' },
  { key: 'surface', label: 'Surface Card', cssVar: '--valdevra-surface' },
  { key: 'surfaceMuted', label: 'Surface Muted', cssVar: '--valdevra-surface-muted' },
  { key: 'text', label: 'Primary Text', cssVar: '--valdevra-text' },
  { key: 'textMuted', label: 'Muted Text', cssVar: '--valdevra-text-muted' },
  { key: 'border', label: 'Hairline Border', cssVar: '--valdevra-border' },
  { key: 'accent', label: 'Accent Fill', cssVar: '--valdevra-accent' },
  { key: 'accentText', label: 'Accent Text', cssVar: '--valdevra-accent-text' },
];

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

function buildTokensModuleSnippet(tokens: ValdevraThemeTokens): string {
  return `import type { ValdevraThemeTokens } from '@cmsvaldevra/sdk';

export const tokens: ValdevraThemeTokens = ${JSON.stringify(tokens, null, 2)};
`;
}

export function ThemeTokenAuditorCard({ copiedKey, onCopy }: ThemeTokenAuditorCardProps) {
  const [activePresetId, setActivePresetId] = useState<string>(THEME_PRESETS[0]!.id);
  const [expectDarkMode, setExpectDarkMode] = useState<boolean>(THEME_PRESETS[0]!.expectDarkMode);
  const [tokens, setTokens] = useState<ValdevraThemeTokens>(() =>
    structuredClone(THEME_PRESETS[0]!.tokens)
  );
  const previewRef = useRef<HTMLDivElement | null>(null);

  const report = useMemo(
    () => auditThemeTokens(tokens, { expectDarkMode }),
    [tokens, expectDarkMode]
  );

  useEffect(() => {
    const el = previewRef.current;
    if (!el) return;
    for (const [cssVar, value] of Object.entries(report.cssVars)) {
      if (isSafeCssValue(value)) {
        el.style.setProperty(cssVar, value);
      }
    }
  }, [report.cssVars]);

  const applyPreset = (preset: ThemePreset) => {
    setActivePresetId(preset.id);
    setExpectDarkMode(preset.expectDarkMode);
    setTokens(structuredClone(preset.tokens));
  };

  const updateColor = (key: keyof ValdevraThemeTokens['colors'], nextVal: string) => {
    setActivePresetId('custom');
    setTokens((prev) => ({
      ...prev,
      colors: {
        ...prev.colors,
        [key]: nextVal,
      },
    }));
  };

  const scoreTone =
    report.score >= 90
      ? 'text-emerald-700'
      : report.score >= 65
        ? 'text-amber-700'
        : 'text-red-700';

  const cssBlock = useMemo(() => formatThemeTokensCssBlock(tokens), [tokens]);

  return (
    <section className="rounded-lg border border-slate-200 bg-white overflow-hidden">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 px-5 py-4">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
            <Palette className="h-4 w-4 text-slate-500 shrink-0" aria-hidden="true" />
            Live WCAG 2.1 Theme Token &amp; Contrast Auditor
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Powered locally by <code className="font-mono">auditThemeTokens()</code>,{' '}
            <code className="font-mono">getContrastRatio()</code>, and{' '}
            <code className="font-mono">themeTokensToCssVars()</code> — runs automatically during pre-install verification with zero backend HTTP calls.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onCopy('theme-audit-css', cssBlock)}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            {copiedKey === 'theme-audit-css' ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                Copied CSS
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                Copy CSS Vars
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => onCopy('theme-audit-ts', buildTokensModuleSnippet(tokens))}
            className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
          >
            {copiedKey === 'theme-audit-ts' ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                Copied tokens.ts
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                Copy tokens.ts
              </>
            )}
          </button>
        </div>
      </div>

      {/* Presets & Live Score Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 bg-slate-50/70 px-5 py-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-500 mr-1">
            Presets:
          </span>
          {THEME_PRESETS.map((preset) => {
            const isSelected = activePresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => applyPreset(preset)}
                className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                  isSelected
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        <div
          className={`inline-flex items-center gap-2 text-xs font-semibold self-start sm:self-auto ${scoreTone}`}
        >
          {report.valid ? (
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
          ) : (
            <XCircle className="h-3.5 w-3.5 text-red-600 shrink-0" aria-hidden="true" />
          )}
          <span className="font-mono tabular-nums">
            {report.score}/100 · Grade {report.grade}
          </span>
          <span className="text-slate-300 font-normal" aria-hidden="true">·</span>
          <span className="text-slate-600 font-normal capitalize">
            {report.paletteMode} mode
          </span>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        {/* Editable Color Tokens */}
        <div className="min-w-0 lg:col-span-5 p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-600">
              Palette Tokens (8 Colors)
            </h3>
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={expectDarkMode}
                onChange={(e) => setExpectDarkMode(e.target.checked)}
                className="rounded border-slate-300 text-slate-900"
              />
              <span>Expect dark mode</span>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {COLOR_FIELDS.map((field) => {
              const current = tokens.colors[field.key];
              const pickerValue = HEX_COLOR_RE.test(current.trim()) ? current.trim() : '#0f172a';
              return (
                <div key={field.key} className="min-w-0 space-y-1">
                  <label
                    htmlFor={`theme-token-${field.key}`}
                    className="block text-[11px] font-medium text-slate-700 truncate"
                  >
                    {field.label}
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="color"
                      aria-label={`${field.label} color picker`}
                      value={pickerValue}
                      onChange={(e) => updateColor(field.key, e.target.value.toUpperCase())}
                      className="h-8 w-8 shrink-0 cursor-pointer rounded border border-slate-300 bg-white p-0.5"
                    />
                    <input
                      id={`theme-token-${field.key}`}
                      type="text"
                      value={current}
                      onChange={(e) => updateColor(field.key, e.target.value)}
                      className="min-w-0 flex-1 rounded-md border border-slate-300 px-2 py-1.5 font-mono text-xs text-slate-900"
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Live Scoped Surface Preview */}
          <div className="space-y-1.5 pt-1">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-600">
              Live Scoped Preview
            </p>
            <div
              ref={previewRef}
              className="rounded-lg border border-slate-300 bg-[var(--valdevra-bg)] p-4 text-[var(--valdevra-text)] transition-colors"
            >
              <div className="rounded-[var(--valdevra-radius-card)] border border-[var(--valdevra-border)] bg-[var(--valdevra-surface)] p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--valdevra-text-muted)]">
                  <span className="font-mono">EDITION 2026</span>
                  <span>4 min read</span>
                </div>
                <p className="text-sm font-bold leading-snug text-[var(--valdevra-text)]">
                  Designing Resilient CMS Themes
                </p>
                <p className="text-xs leading-relaxed text-[var(--valdevra-text-muted)]">
                  Scoped custom properties keep external frontend tokens isolated from the admin shell.
                </p>
                <div className="pt-1 flex items-center gap-2">
                  <span className="inline-block rounded-[var(--valdevra-radius-button)] bg-[var(--valdevra-accent)] px-3 py-1.5 text-xs font-semibold text-[var(--valdevra-accent-text)]">
                    Read Article
                  </span>
                  <span className="inline-block rounded-[var(--valdevra-radius-button)] border border-[var(--valdevra-border)] bg-[var(--valdevra-surface-muted)] px-2.5 py-1.5 text-[11px] text-[var(--valdevra-text)]">
                    Archive
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Contrast Matrix & Findings */}
        <div className="min-w-0 lg:col-span-7 p-5 space-y-4">
          <div className="space-y-2">
            <h3 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-600">
              WCAG 2.1 Contrast Matrix ({report.checks.filter((c) => c.pass).length}/{report.checks.length} Passing AA)
            </h3>
            <div className="overflow-x-auto rounded-md border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Pair</th>
                    <th className="px-3 py-2 font-semibold">Tokens</th>
                    <th className="px-3 py-2 font-semibold text-right">Ratio</th>
                    <th className="px-3 py-2 font-semibold text-right">Level</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {report.checks.map((chk) => {
                    const levelTone =
                      chk.level === 'AAA' || chk.level === 'AA'
                        ? 'text-emerald-700'
                        : chk.level === 'AA-Large'
                          ? 'text-amber-700'
                          : 'text-red-700';
                    return (
                      <tr key={chk.id}>
                        <td className="px-3 py-2 font-medium text-slate-900">{chk.label}</td>
                        <td className="px-3 py-2 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                          {chk.foreground} / {chk.background}
                        </td>
                        <td className="px-3 py-2 font-mono text-right tabular-nums text-slate-900 whitespace-nowrap">
                          {chk.ratio !== null ? `${chk.ratio.toFixed(2)}:1` : 'N/A'}
                        </td>
                        <td className="px-3 py-2 text-right whitespace-nowrap">
                          <span className={`font-mono text-[11px] font-semibold ${levelTone}`}>
                            {chk.level}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Audit Findings */}
          <div className="space-y-2">
            <h3 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-600">
              Audit Findings ({report.findings.length})
            </h3>
            {report.findings.length === 0 ? (
              <div className="rounded-md border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-xs text-emerald-950 flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" aria-hidden="true" />
                <span>
                  All WCAG 2.1 contrast, CSS injection safety, and font fallback checks passed.
                </span>
              </div>
            ) : (
              <ul className="space-y-2 text-xs">
                {report.findings.map((finding) => {
                  const rowTone =
                    finding.severity === 'error'
                      ? 'border-red-200 bg-red-50/70 text-red-950'
                      : finding.severity === 'warning'
                        ? 'border-amber-200 bg-amber-50/70 text-amber-950'
                        : 'border-slate-200 bg-slate-50 text-slate-800';
                  return (
                    <li
                      key={finding.id}
                      className={`rounded-md border px-3.5 py-2.5 flex items-start gap-2.5 ${rowTone}`}
                    >
                      {finding.severity === 'error' ? (
                        <XCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
                      ) : finding.severity === 'warning' ? (
                        <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
                      ) : (
                        <Info className="h-4 w-4 text-slate-500 shrink-0 mt-0.5" aria-hidden="true" />
                      )}
                      <div className="min-w-0 space-y-0.5">
                        <p className="font-medium leading-snug">{finding.message}</p>
                        <p className="text-[11px] opacity-80">{finding.recommendation}</p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
