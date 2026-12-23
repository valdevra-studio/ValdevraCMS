import React, { useMemo, useState } from 'react';
import { ValdevraIcon } from '@/src/valdevra/iconElement';
import { inspectClassConflicts } from '@/src/valdevra/twStyles';
import { createVariants } from '@/src/valdevra/variants';
import { cx } from '@/src/valdevra/classes';
import { defineDesignTokens } from '@/src/valdevra/styles';
import type { DesignSystemStudioSettings } from '../settings';

const TOKENS = defineDesignTokens({
  prefix: 'dash',
  tokens: {
    bg: '#f8fafc',
    surface: '#ffffff',
    border: '#e2e8f0',
    text: '#0f172a',
    'text-muted': '#475569',
    accent: '#0f172a',
    'accent-text': '#ffffff',
    'radius-card': '0.5rem',
    'radius-control': '0.375rem',
  },
});

const SPACING_SCALE = [
  { name: 'space-1', value: '0.25rem', px: 4 },
  { name: 'space-2', value: '0.5rem', px: 8 },
  { name: 'space-3', value: '0.75rem', px: 12 },
  { name: 'space-4', value: '1rem', px: 16 },
  { name: 'space-6', value: '1.5rem', px: 24 },
  { name: 'space-8', value: '2rem', px: 32 },
];

export function DesignSystemStudioView({
  getSettings,
}: {
  getSettings: () => DesignSystemStudioSettings;
}) {
  const settings = getSettings();
  const [mergeInput, setMergeInput] = useState(settings.defaultMergeSample);
  const [baseClasses, setBaseClasses] = useState('inline-flex items-center font-semibold rounded-md border');
  const [variantPrimary, setVariantPrimary] = useState('bg-slate-900 text-white border-transparent px-4 py-2');
  const [variantOutline, setVariantOutline] = useState('bg-white text-slate-900 border-slate-300 px-4 py-2');
  const [activeVariant, setActiveVariant] = useState<'primary' | 'outline'>('primary');

  const conflictReport = useMemo(() => inspectClassConflicts(mergeInput), [mergeInput]);

  const builtVariant = useMemo(() => {
    const fn = createVariants(baseClasses, {
      name: 'StudioSample',
      variants: {
        tone: {
          primary: variantPrimary,
          outline: variantOutline,
        },
      },
      defaultVariants: { tone: 'primary' },
    });
    return fn({ tone: activeVariant });
  }, [baseClasses, variantPrimary, variantOutline, activeVariant]);

  return (
    <div className="space-y-5 min-w-0">
      <header className="border-b border-slate-200 pb-4">
        <div className="flex items-center gap-2">
          <ValdevraIcon name="layers" size={20} className="text-slate-700 shrink-0" />
          <h1 className="text-xl font-bold text-slate-900">Valdevra Design System Studio</h1>
        </div>
        <p className="mt-1 text-sm text-slate-600">
          Explore design tokens, inspect utility-class conflict resolution, and compose variants with native Valdevra Styles, Classes, and Variants.
        </p>
      </header>

      {/* Utility Conflict Inspector */}
      <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Utility Class Conflict Inspector</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Type conflicting classes (directional padding, font size vs color, hover modifiers, arbitrary values) to inspect live resolution.
          </p>
        </div>
        <textarea
          rows={2}
          value={mergeInput}
          onChange={(e) => setMergeInput(e.target.value)}
          aria-label="Class list to inspect"
          className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-mono text-slate-900"
        />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-md border border-slate-200 bg-slate-50 p-3 space-y-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Merged Output ({conflictReport.removedCount} removed)
            </span>
            <p className="font-mono text-xs text-slate-900 break-words">
              {conflictReport.output || '(empty)'}
            </p>
          </div>
          <div className="rounded-md border border-slate-200 bg-slate-50 p-3 space-y-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Resolved Conflicts ({conflictReport.conflicts.length})
            </span>
            {conflictReport.conflicts.length === 0 ? (
              <p className="text-xs text-slate-500">No conflicting groups detected.</p>
            ) : (
              <ul className="space-y-1 text-xs font-mono">
                {conflictReport.conflicts.map((c, idx) => (
                  <li key={idx} className="text-slate-700">
                    <span className="font-semibold text-slate-900">{c.group}</span>: {c.overridden.join(', ')} → <span className="text-emerald-700 font-semibold">{c.winner}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>

      {/* Variant Builder */}
      <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Variant Composer</h2>
            <p className="text-xs text-slate-500">Powered by Valdevra Variants (`createVariants`)</p>
          </div>
          <div className="flex gap-1">
            {(['primary', 'outline'] as const).map((tone) => (
              <button
                key={tone}
                type="button"
                onClick={() => setActiveVariant(tone)}
                className={cx(
                  'rounded px-3 py-1 text-xs font-medium capitalize',
                  activeVariant === tone ? 'bg-slate-900 text-white' : 'border border-slate-200 text-slate-700'
                )}
              >
                {tone}
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <label className="space-y-1">
            <span className="text-xs font-medium text-slate-700">Base Classes</span>
            <input type="text" value={baseClasses} onChange={(e) => setBaseClasses(e.target.value)} className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs font-mono" />
          </label>
          <label className="space-y-1">
            <span className="text-xs font-medium text-slate-700">Primary Variant</span>
            <input type="text" value={variantPrimary} onChange={(e) => setVariantPrimary(e.target.value)} className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs font-mono" />
          </label>
          <label className="space-y-1">
            <span className="text-xs font-medium text-slate-700">Outline Variant</span>
            <input type="text" value={variantOutline} onChange={(e) => setVariantOutline(e.target.value)} className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs font-mono" />
          </label>
        </div>
        <div className="flex flex-col sm:flex-row sm:items-center gap-4 rounded-md border border-dashed border-slate-300 bg-slate-50 p-4">
          <button type="button" className={builtVariant}>Preview Button</button>
          <code className="text-[11px] font-mono text-slate-600 break-words">{builtVariant}</code>
        </div>
      </section>

      {/* Design Tokens & Spacing */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900">Active Design Tokens (CSS Vars)</h2>
          <pre className="overflow-x-auto rounded-md bg-slate-950 p-3 text-xs font-mono text-slate-100 leading-relaxed">
            <code>{TOKENS.css}</code>
          </pre>
        </section>
        <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900">Spacing Scale</h2>
          <div className="space-y-2">
            {SPACING_SCALE.map((item) => (
              <div key={item.name} className="flex items-center gap-3 text-xs font-mono">
                <span className="w-20 text-slate-600">{item.name}</span>
                <div className="h-3 rounded bg-slate-900" style={{ width: `${item.px * 4}px` }} />
                <span className="text-slate-500">{item.value} ({item.px}px)</span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
