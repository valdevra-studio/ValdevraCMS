import React, { useMemo, useState } from 'react';
import { ValdevraIcon } from '@/src/valdevra/iconElement';
import { createVariants, getVariantMeta } from '@/src/valdevra/variants';
import { cx } from '@/src/valdevra/classes';
import { inspectClassConflicts } from '@/src/valdevra/twStyles';
import type { UiStudioSettings } from '../settings';

const buttonVariants = createVariants(
  'inline-flex items-center justify-center gap-2 font-medium transition focus:outline-none focus:ring-2 focus:ring-offset-1 disabled:opacity-50',
  {
    name: 'Button',
    variants: {
      intent: {
        primary: 'bg-slate-900 text-white hover:bg-slate-800 border border-transparent',
        secondary: 'bg-white text-slate-900 border border-slate-300 hover:bg-slate-50',
        ghost: 'bg-transparent text-slate-700 hover:bg-slate-100 border border-transparent',
        danger: 'bg-red-600 text-white hover:bg-red-700 border border-transparent',
      },
      size: {
        sm: 'text-xs px-2.5 py-1.5 rounded',
        md: 'text-sm px-4 py-2 rounded-md',
        lg: 'text-base px-5 py-2.5 rounded-lg',
      },
      fullWidth: {
        true: 'w-full',
        false: 'w-auto',
      },
    },
    defaultVariants: { intent: 'primary', size: 'md', fullWidth: false },
  }
);

const badgeVariants = createVariants(
  'inline-flex items-center gap-1.5 font-semibold border',
  {
    name: 'Badge',
    variants: {
      tone: {
        neutral: 'bg-slate-100 text-slate-800 border-slate-200',
        success: 'bg-emerald-50 text-emerald-800 border-emerald-200',
        warning: 'bg-amber-50 text-amber-800 border-amber-200',
        info: 'bg-blue-50 text-blue-800 border-blue-200',
      },
      size: {
        sm: 'text-[11px] px-2 py-0.5 rounded',
        md: 'text-xs px-2.5 py-1 rounded-md',
      },
    },
    defaultVariants: { tone: 'neutral', size: 'md' },
  }
);

const cardVariants = createVariants(
  'border transition',
  {
    name: 'Card',
    variants: {
      surface: {
        solid: 'bg-white border-slate-200',
        muted: 'bg-slate-50 border-slate-200',
        elevated: 'bg-white border-slate-200 shadow-md',
      },
      padding: {
        sm: 'p-3 rounded-md',
        md: 'p-5 rounded-lg',
        lg: 'p-7 rounded-xl',
      },
    },
    defaultVariants: { surface: 'solid', padding: 'md' },
  }
);

type CatalogId = 'button' | 'badge' | 'card';
type ViewportMode = 'mobile' | 'tablet' | 'desktop';

const CATALOG_ITEMS: Array<{ id: CatalogId; label: string; category: string; description: string }> = [
  { id: 'button', label: 'Button', category: 'Actions', description: 'Interactive action control with intent, size, and width variants.' },
  { id: 'badge', label: 'Badge', category: 'Status', description: 'Compact semantic indicator with tone and scale variants.' },
  { id: 'card', label: 'Card', category: 'Layout', description: 'Surface container supporting solid, muted, and elevated styles.' },
];

export function UiStudioView({ getSettings }: { getSettings: () => UiStudioSettings }) {
  const settings = getSettings();
  const [selectedId, setSelectedId] = useState<CatalogId>('button');
  const [query, setQuery] = useState('');
  const [viewport, setViewport] = useState<ViewportMode>(settings.defaultViewport);
  const [classOverride, setClassOverride] = useState('');
  const [labelText, setLabelText] = useState('Save Changes');
  const [eventLog, setEventLog] = useState<string[]>([]);

  const [btnIntent, setBtnIntent] = useState<'primary' | 'secondary' | 'ghost' | 'danger'>('primary');
  const [btnSize, setBtnSize] = useState<'sm' | 'md' | 'lg'>('md');
  const [btnFullWidth, setBtnFullWidth] = useState(false);

  const [badgeTone, setBadgeTone] = useState<'neutral' | 'success' | 'warning' | 'info'>('success');
  const [badgeSize, setBadgeSize] = useState<'sm' | 'md'>('md');

  const [cardSurface, setCardSurface] = useState<'solid' | 'muted' | 'elevated'>('elevated');
  const [cardPadding, setCardPadding] = useState<'sm' | 'md' | 'lg'>('md');

  const [copied, setCopied] = useState(false);

  const filtered = useMemo(
    () => CATALOG_ITEMS.filter((item) => item.label.toLowerCase().includes(query.trim().toLowerCase()) || item.category.toLowerCase().includes(query.trim().toLowerCase())),
    [query]
  );

  const activeMeta = useMemo(() => {
    if (selectedId === 'button') return getVariantMeta(buttonVariants);
    if (selectedId === 'badge') return getVariantMeta(badgeVariants);
    return getVariantMeta(cardVariants);
  }, [selectedId]);

  const resolvedClass = useMemo(() => {
    if (selectedId === 'button') {
      return buttonVariants({ intent: btnIntent, size: btnSize, fullWidth: btnFullWidth, className: classOverride });
    }
    if (selectedId === 'badge') {
      return badgeVariants({ tone: badgeTone, size: badgeSize, className: classOverride });
    }
    return cardVariants({ surface: cardSurface, padding: cardPadding, className: classOverride });
  }, [selectedId, btnIntent, btnSize, btnFullWidth, badgeTone, badgeSize, cardSurface, cardPadding, classOverride]);

  const conflictReport = useMemo(() => {
    const raw =
      selectedId === 'button'
        ? cx(activeMeta.base, classOverride)
        : cx(activeMeta.base, classOverride);
    return inspectClassConflicts(raw, resolvedClass);
  }, [activeMeta.base, classOverride, resolvedClass, selectedId]);

  const codeSnippet = useMemo(() => {
    if (selectedId === 'button') {
      return `<button className={buttonVariants({ intent: '${btnIntent}', size: '${btnSize}', fullWidth: ${btnFullWidth}${classOverride.trim() ? `, className: '${classOverride.trim()}'` : ''} })}>\n  ${labelText}\n</button>`;
    }
    if (selectedId === 'badge') {
      return `<span className={badgeVariants({ tone: '${badgeTone}', size: '${badgeSize}'${classOverride.trim() ? `, className: '${classOverride.trim()}'` : ''} })}>\n  ${labelText}\n</span>`;
    }
    return `<div className={cardVariants({ surface: '${cardSurface}', padding: '${cardPadding}'${classOverride.trim() ? `, className: '${classOverride.trim()}'` : ''} })}>\n  <h3>${labelText}</h3>\n</div>`;
  }, [selectedId, btnIntent, btnSize, btnFullWidth, badgeTone, badgeSize, cardSurface, cardPadding, classOverride, labelText]);

  const pushEvent = (msg: string) => {
    setEventLog((prev) => [`${new Date().toLocaleTimeString()} — ${msg}`, ...prev].slice(0, 8));
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(codeSnippet);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
      pushEvent(`Copied ${activeMeta.name} TSX snippet`);
    } catch {
      pushEvent('Clipboard unavailable in this context');
    }
  };

  const previewWidthClass =
    viewport === 'mobile' ? 'max-w-[375px]' : viewport === 'tablet' ? 'max-w-[768px]' : 'max-w-full';

  return (
    <div className="space-y-5 min-w-0">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 pb-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <ValdevraIcon name="component" size={20} className="text-slate-700 shrink-0" />
            <h1 className="text-xl font-bold text-slate-900 truncate">Valdevra UI Studio</h1>
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Live component playground powered by native Valdevra Runtime, Classes, Styles, and Variants.
          </p>
        </div>
        <div className="flex items-center gap-1 rounded-md border border-slate-200 bg-white p-1 self-start sm:self-auto">
          {([
            { id: 'mobile', label: 'Mobile', icon: 'smartphone' },
            { id: 'tablet', label: 'Tablet', icon: 'tablet' },
            { id: 'desktop', label: 'Desktop', icon: 'monitor' },
          ] as const).map((vp) => (
            <button
              key={vp.id}
              type="button"
              onClick={() => setViewport(vp.id)}
              aria-pressed={viewport === vp.id}
              className={cx(
                'inline-flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-medium transition',
                viewport === vp.id
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              )}
            >
              <ValdevraIcon name={vp.icon} size={14} />
              <span className="hidden sm:inline">{vp.label}</span>
            </button>
          ))}
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 min-w-0">
        {/* Component Catalog */}
        <aside className="lg:col-span-3 space-y-3 rounded-lg border border-slate-200 bg-white p-4 min-w-0">
          <div className="relative">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search components..."
              aria-label="Search components"
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-slate-500 focus:outline-none"
            />
          </div>
          <nav aria-label="Component catalog" className="space-y-1">
            {filtered.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSelectedId(item.id);
                  setLabelText(
                    item.id === 'button' ? 'Save Changes' : item.id === 'badge' ? 'Production Ready' : 'Surface Card'
                  );
                  pushEvent(`Selected ${item.label}`);
                }}
                className={cx(
                  'w-full text-left rounded-md px-3 py-2 text-sm transition border',
                  selectedId === item.id
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-700 border-transparent hover:bg-slate-50'
                )}
              >
                <div className="font-semibold">{item.label}</div>
                <div className={cx('text-xs mt-0.5', selectedId === item.id ? 'text-slate-300' : 'text-slate-500')}>
                  {item.category}
                </div>
              </button>
            ))}
          </nav>
          <div className="border-t border-slate-200 pt-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
              Event Inspector
            </h2>
            {eventLog.length === 0 ? (
              <p className="text-xs text-slate-500">Interact with the preview to log events.</p>
            ) : (
              <ul className="space-y-1 text-[11px] font-mono text-slate-600 max-h-36 overflow-y-auto">
                {eventLog.map((entry, idx) => (
                  <li key={idx} className="truncate">{entry}</li>
                ))}
              </ul>
            )}
          </div>
        </aside>

        {/* Live Stage + Code */}
        <section className="lg:col-span-5 space-y-4 min-w-0">
          <div className="rounded-lg border border-slate-200 bg-white p-4 min-w-0">
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Live Preview ({viewport})
              </span>
              <span className="text-xs font-mono text-slate-500">
                {conflictReport.removedCount} conflicts resolved
              </span>
            </div>
            <div className={cx('mx-auto rounded-md border border-dashed border-slate-300 bg-slate-50 p-8 flex items-center justify-center min-h-[180px] transition-all', previewWidthClass)}>
              {selectedId === 'button' && (
                <button
                  type="button"
                  onClick={() => pushEvent(`Button clicked (intent=${btnIntent}, size=${btnSize})`)}
                  className={resolvedClass}
                >
                  <ValdevraIcon name="check" size={16} />
                  {labelText}
                </button>
              )}
              {selectedId === 'badge' && (
                <span className={resolvedClass}>
                  <ValdevraIcon name="shield-check" size={14} />
                  {labelText}
                </span>
              )}
              {selectedId === 'card' && (
                <div className={cx(resolvedClass, 'w-full max-w-sm')}>
                  <h3 className="text-base font-semibold text-slate-900">{labelText}</h3>
                  <p className="mt-1 text-sm text-slate-600">
                    Adaptive container styled through Valdevra Variants and conflict-resolved utilities.
                  </p>
                </div>
              )}
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-2 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Code Example
              </span>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <ValdevraIcon name={copied ? 'check' : 'copy'} size={13} />
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
            <pre className="overflow-x-auto whitespace-pre-wrap break-words rounded-md bg-slate-950 p-3 text-xs font-mono text-slate-100 leading-relaxed">
              <code>{codeSnippet}</code>
            </pre>
            {settings.showResolvedClasses && (
              <div className="pt-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                  Resolved Class String
                </p>
                <p className="rounded border border-slate-200 bg-slate-50 p-2 font-mono text-[11px] text-slate-700 break-words">
                  {resolvedClass}
                </p>
              </div>
            )}
          </div>
        </section>

        {/* Variant & Property Inspector */}
        <aside className="lg:col-span-4 rounded-lg border border-slate-200 bg-white p-4 space-y-4 min-w-0">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Property & Variant Inspector</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {activeMeta.dimensions.length} variant dimensions · live merge resolution
            </p>
          </div>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-700">Display Label</span>
            <input
              type="text"
              value={labelText}
              onChange={(e) => setLabelText(e.target.value)}
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900"
            />
          </label>

          {selectedId === 'button' && (
            <>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">Intent</span>
                <select
                  value={btnIntent}
                  onChange={(e) => setBtnIntent(e.target.value as typeof btnIntent)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900"
                >
                  <option value="primary">primary</option>
                  <option value="secondary">secondary</option>
                  <option value="ghost">ghost</option>
                  <option value="danger">danger</option>
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">Size</span>
                <select
                  value={btnSize}
                  onChange={(e) => setBtnSize(e.target.value as typeof btnSize)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900"
                >
                  <option value="sm">sm</option>
                  <option value="md">md</option>
                  <option value="lg">lg</option>
                </select>
              </label>
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={btnFullWidth}
                  onChange={(e) => setBtnFullWidth(e.target.checked)}
                  className="rounded border-slate-300"
                />
                fullWidth
              </label>
            </>
          )}

          {selectedId === 'badge' && (
            <>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">Tone</span>
                <select
                  value={badgeTone}
                  onChange={(e) => setBadgeTone(e.target.value as typeof badgeTone)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900"
                >
                  <option value="neutral">neutral</option>
                  <option value="success">success</option>
                  <option value="warning">warning</option>
                  <option value="info">info</option>
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">Size</span>
                <select
                  value={badgeSize}
                  onChange={(e) => setBadgeSize(e.target.value as typeof badgeSize)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900"
                >
                  <option value="sm">sm</option>
                  <option value="md">md</option>
                </select>
              </label>
            </>
          )}

          {selectedId === 'card' && (
            <>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">Surface</span>
                <select
                  value={cardSurface}
                  onChange={(e) => setCardSurface(e.target.value as typeof cardSurface)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900"
                >
                  <option value="solid">solid</option>
                  <option value="muted">muted</option>
                  <option value="elevated">elevated</option>
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">Padding</span>
                <select
                  value={cardPadding}
                  onChange={(e) => setCardPadding(e.target.value as typeof cardPadding)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900"
                >
                  <option value="sm">sm</option>
                  <option value="md">md</option>
                  <option value="lg">lg</option>
                </select>
              </label>
            </>
          )}

          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-700">Class Override (test conflict merge)</span>
            <input
              type="text"
              value={classOverride}
              onChange={(e) => setClassOverride(e.target.value)}
              placeholder="e.g. px-8 bg-emerald-700 rounded-full"
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-mono text-slate-900"
            />
          </label>
        </aside>
      </div>
    </div>
  );
}
