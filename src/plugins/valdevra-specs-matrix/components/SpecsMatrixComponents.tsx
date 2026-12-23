import React, { useMemo, useState } from 'react';
import {
  Check,
  Filter,
  ListChecks,
  Minus,
  Plus,
  Sparkles,
  Trash2,
} from '@/src/valdevra/iconsReact';
import {
  REVIEW_NICHE_PRESETS,
  getLocalizedContent,
  getReviewNichePreset,
  resolveEntryReviewData,
  type ValdevraBlockEditorProps,
  type ValdevraBlockRenderProps,
  type ValdevraReviewNicheId,
  type ValdevraReviewSpec,
  type ValdevraSlotComponentProps,
} from '@cmsvaldevra/sdk';
import type { SpecsMatrixSettings } from '../settings';
import {
  computeProsConsBalance,
  filterSpecsByQuery,
  normalizeBlockSpecs,
  normalizeBlockStringList,
  shouldYieldSpecsSlot,
} from './helpers';

const HEX_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

interface SpecsPanelProps {
  pros: readonly string[];
  cons: readonly string[];
  specs: readonly ValdevraReviewSpec[];
  showProsCons: boolean;
  showSpecs: boolean;
  cfg: SpecsMatrixSettings;
  customSpecsHeading?: string;
}

function FullSpecsMatrixSurface({
  pros,
  cons,
  specs,
  showProsCons,
  showSpecs,
  cfg,
  customSpecsHeading,
}: SpecsPanelProps) {
  const [query, setQuery] = useState('');
  const cleanSpecs = useMemo(
    () => specs.filter((s) => s.label.trim() && s.value.trim()),
    [specs]
  );
  const filteredSpecs = useMemo(
    () => filterSpecsByQuery(cleanSpecs, query),
    [cleanSpecs, query]
  );

  const renderProsCons = showProsCons && (pros.length > 0 || cons.length > 0);
  const renderSpecs = showSpecs && cleanSpecs.length > 0;
  if (!renderProsCons && !renderSpecs) return null;

  const prosColor = HEX_RE.test(cfg.prosAccentColor) ? cfg.prosAccentColor : '#10B981';
  const consColor = HEX_RE.test(cfg.consAccentColor) ? cfg.consAccentColor : '#F43F5E';
  const balance = computeProsConsBalance(pros.length, cons.length);
  const specsTitle = (customSpecsHeading && customSpecsHeading.trim()) || cfg.specsHeading;

  return (
    <section
      data-plugin-widget="valdevra-specs-matrix"
      aria-label="Pros, Cons and Technical Specifications"
      className="border overflow-hidden"
      style={{
        borderColor: 'var(--valdevra-border)',
        backgroundColor: 'var(--valdevra-surface)',
        color: 'var(--valdevra-text)',
        borderRadius: 'var(--valdevra-radius-card)',
      }}
    >
      <div className="p-5 sm:p-6 space-y-6">
        {/* Pros & Cons Comparison */}
        {renderProsCons ? (
          <div className="space-y-4">
            {cfg.showBalanceMeter && balance.total > 0 ? (
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="font-semibold" style={{ color: 'var(--valdevra-text)' }}>
                    Editorial Balance · {balance.label}
                  </span>
                  <span className="tabular-nums" style={{ color: 'var(--valdevra-text-muted)' }}>
                    <span style={{ color: prosColor }} className="font-semibold">
                      {pros.length} pros
                    </span>
                    {' · '}
                    <span style={{ color: consColor }} className="font-semibold">
                      {cons.length} cons
                    </span>
                  </span>
                </div>
                <div
                  className="flex h-1.5 w-full overflow-hidden rounded-full"
                  style={{ backgroundColor: 'var(--valdevra-border)' }}
                  aria-hidden="true"
                >
                  {pros.length > 0 ? (
                    <div
                      className="h-full transition-all duration-300"
                      style={{ width: `${balance.prosPercent}%`, backgroundColor: prosColor }}
                    />
                  ) : null}
                  {cons.length > 0 ? (
                    <div
                      className="h-full transition-all duration-300"
                      style={{ width: `${balance.consPercent}%`, backgroundColor: consColor }}
                    />
                  ) : null}
                </div>
              </div>
            ) : null}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              {pros.length > 0 ? (
                <div className="space-y-2.5 min-w-0">
                  <h3
                    className="text-xs font-bold uppercase tracking-wider"
                    style={{ color: prosColor }}
                  >
                    {cfg.prosHeading}
                  </h3>
                  <ul className="space-y-2 text-xs sm:text-sm leading-relaxed">
                    {pros.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2.5">
                        <Check
                          className="h-4 w-4 mt-0.5 shrink-0"
                          style={{ color: prosColor }}
                          aria-hidden="true"
                        />
                        <span style={{ color: 'var(--valdevra-text)' }}>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {cons.length > 0 ? (
                <div className="space-y-2.5 min-w-0">
                  <h3
                    className="text-xs font-bold uppercase tracking-wider"
                    style={{ color: consColor }}
                  >
                    {cfg.consHeading}
                  </h3>
                  <ul className="space-y-2 text-xs sm:text-sm leading-relaxed">
                    {cons.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2.5">
                        <Minus
                          className="h-4 w-4 mt-0.5 shrink-0"
                          style={{ color: consColor }}
                          aria-hidden="true"
                        />
                        <span style={{ color: 'var(--valdevra-text)' }}>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          </div>
        ) : null}

        {/* Key Specifications Matrix */}
        {renderSpecs ? (
          <div
            className={renderProsCons ? 'pt-5 border-t space-y-4' : 'space-y-4'}
            style={{ borderColor: 'var(--valdevra-border)' }}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-baseline gap-2">
                <h3
                  className="text-sm font-bold tracking-tight"
                  style={{ color: 'var(--valdevra-text)', fontFamily: 'var(--valdevra-font-heading)' }}
                >
                  {specsTitle}
                </h3>
                <span
                  className="text-[11px] tabular-nums"
                  style={{ color: 'var(--valdevra-text-muted)' }}
                >
                  {filteredSpecs.length}
                  {query.trim() ? ` / ${cleanSpecs.length}` : ''}
                </span>
              </div>

              {cfg.enableSpecFilter && cleanSpecs.length >= 4 ? (
                <label className="relative flex items-center">
                  <Filter
                    className="pointer-events-none absolute left-2.5 h-3.5 w-3.5"
                    style={{ color: 'var(--valdevra-text-muted)' }}
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Filter specs..."
                    aria-label="Filter technical specifications"
                    className="border pl-8 pr-3 py-1 text-xs outline-none w-44 sm:w-52"
                    style={{
                      borderColor: 'var(--valdevra-border)',
                      backgroundColor: 'var(--valdevra-bg)',
                      color: 'var(--valdevra-text)',
                      borderRadius: 'var(--valdevra-radius-button)',
                    }}
                  />
                </label>
              ) : null}
            </div>

            {filteredSpecs.length === 0 ? (
              <p className="text-xs py-2" style={{ color: 'var(--valdevra-text-muted)' }}>
                No specifications match &ldquo;{query}&rdquo;.
              </p>
            ) : cfg.specsLayout === 'striped-table' ? (
              <div
                className="overflow-x-auto border"
                style={{
                  borderColor: 'var(--valdevra-border)',
                  borderRadius: 'var(--valdevra-radius-button)',
                }}
              >
                <table className="w-full text-left text-xs border-collapse">
                  <tbody>
                    {filteredSpecs.map((spec, idx) => (
                      <tr
                        key={`${spec.label}-${idx}`}
                        className="border-b last:border-b-0"
                        style={{
                          borderColor: 'var(--valdevra-border)',
                          backgroundColor:
                            idx % 2 === 0
                              ? 'var(--valdevra-bg)'
                              : 'color-mix(in srgb, var(--valdevra-border) 22%, var(--valdevra-surface))',
                        }}
                      >
                        <th
                          scope="row"
                          className="w-2/5 px-3.5 py-2.5 font-medium"
                          style={{ color: 'var(--valdevra-text-muted)' }}
                        >
                          {spec.label}
                        </th>
                        <td
                          className="px-3.5 py-2.5 font-semibold tabular-nums"
                          style={{ color: 'var(--valdevra-text)' }}
                        >
                          {spec.value}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : cfg.specsLayout === 'compact-cards' ? (
              <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {filteredSpecs.map((spec, idx) => (
                  <div
                    key={`${spec.label}-${idx}`}
                    className="border px-3 py-2.5 space-y-0.5 min-w-0"
                    style={{
                      borderColor: 'var(--valdevra-border)',
                      backgroundColor: 'var(--valdevra-bg)',
                      borderRadius: 'var(--valdevra-radius-button)',
                    }}
                  >
                    <dt
                      className="text-[10px] font-semibold uppercase tracking-wider truncate"
                      style={{ color: 'var(--valdevra-text-muted)' }}
                    >
                      {spec.label}
                    </dt>
                    <dd
                      className="text-xs font-semibold tabular-nums break-words"
                      style={{ color: 'var(--valdevra-text)' }}
                    >
                      {spec.value}
                    </dd>
                  </div>
                ))}
              </dl>
            ) : (
              <dl className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-5 gap-y-4">
                {filteredSpecs.map((spec, idx) => (
                  <div key={`${spec.label}-${idx}`} className="min-w-0 space-y-0.5">
                    <dt
                      className="text-[11px] truncate"
                      style={{ color: 'var(--valdevra-text-muted)' }}
                    >
                      {spec.label}
                    </dt>
                    <dd
                      className="text-xs sm:text-sm font-semibold tabular-nums break-words"
                      style={{ color: 'var(--valdevra-text)' }}
                    >
                      {spec.value}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
        ) : null}
      </div>
    </section>
  );
}

function resolveEntrySpecsSlot(
  context: ValdevraSlotComponentProps['context'],
  cfg: SpecsMatrixSettings
) {
  if (!context.entry) return null;
  if (context.entry.typeId === 'page' && !cfg.showOnPages) return null;
  if (shouldYieldSpecsSlot(context.themeId, cfg.avoidThemeDuplication)) return null;

  const localized = getLocalizedContent(context.entry, context.locale ?? 'en');
  const review = resolveEntryReviewData(localized.fields);
  const hasProsCons = cfg.showProsCons && (review.pros.length > 0 || review.cons.length > 0);
  const hasSpecs = cfg.showSpecs && review.specs.length > 0;
  if (!hasProsCons && !hasSpecs) return null;

  return { review, hasProsCons, hasSpecs };
}

export function createSpecsBeforeSlot(getSettings: () => SpecsMatrixSettings) {
  return function SpecsBeforeSlot({ context }: ValdevraSlotComponentProps) {
    const cfg = getSettings();
    if (cfg.placement !== 'top') return null;
    const resolved = resolveEntrySpecsSlot(context, cfg);
    if (!resolved) return null;

    return (
      <FullSpecsMatrixSurface
        pros={resolved.review.pros}
        cons={resolved.review.cons}
        specs={resolved.review.specs}
        showProsCons={cfg.showProsCons}
        showSpecs={cfg.showSpecs}
        cfg={cfg}
      />
    );
  };
}

export function createSpecsAfterSlot(getSettings: () => SpecsMatrixSettings) {
  return function SpecsAfterSlot({ context }: ValdevraSlotComponentProps) {
    const cfg = getSettings();
    if (cfg.placement !== 'bottom') return null;
    const resolved = resolveEntrySpecsSlot(context, cfg);
    if (!resolved) return null;

    return (
      <div id="valdevra-specs-matrix-full" className="scroll-mt-24">
        <FullSpecsMatrixSurface
          pros={resolved.review.pros}
          cons={resolved.review.cons}
          specs={resolved.review.specs}
          showProsCons={cfg.showProsCons}
          showSpecs={cfg.showSpecs}
          cfg={cfg}
        />
      </div>
    );
  };
}

export function createSpecsSidebarSlot(getSettings: () => SpecsMatrixSettings) {
  return function SpecsSidebarSlot({ context }: ValdevraSlotComponentProps) {
    const cfg = getSettings();
    if (cfg.placement !== 'sidebar' && !cfg.showSidebarQuickSpecs) return null;
    const resolved = resolveEntrySpecsSlot(context, cfg);
    if (!resolved || !resolved.hasSpecs) return null;

    const specs = resolved.review.specs.slice(0, Math.max(2, cfg.sidebarSpecLimit));
    const prosColor = HEX_RE.test(cfg.prosAccentColor) ? cfg.prosAccentColor : '#10B981';
    const consColor = HEX_RE.test(cfg.consAccentColor) ? cfg.consAccentColor : '#F43F5E';

    return (
      <aside
        data-plugin-widget="valdevra-specs-sidebar"
        aria-label="Quick Specifications"
        className="border p-4 space-y-3"
        style={{
          borderColor: 'var(--valdevra-border)',
          backgroundColor: 'var(--valdevra-surface)',
          color: 'var(--valdevra-text)',
          borderRadius: 'var(--valdevra-radius-card)',
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <h4
            className="text-[11px] font-bold uppercase tracking-wider truncate"
            style={{ color: 'var(--valdevra-text-muted)' }}
          >
            {cfg.specsHeading}
          </h4>
          {cfg.showProsCons &&
          (resolved.review.pros.length > 0 || resolved.review.cons.length > 0) ? (
            <span className="text-[10px] font-semibold tabular-nums shrink-0">
              <span style={{ color: prosColor }}>+{resolved.review.pros.length}</span>
              {' / '}
              <span style={{ color: consColor }}>-{resolved.review.cons.length}</span>
            </span>
          ) : null}
        </div>

        <dl
          className="divide-y text-xs"
          style={{ borderColor: 'var(--valdevra-border)' }}
        >
          {specs.map((spec, idx) => (
            <div
              key={`${spec.label}-${idx}`}
              className="flex items-baseline justify-between gap-3 py-1.5"
              style={{ borderColor: 'var(--valdevra-border)' }}
            >
              <dt className="truncate" style={{ color: 'var(--valdevra-text-muted)' }}>
                {spec.label}
              </dt>
              <dd className="font-semibold text-right tabular-nums">{spec.value}</dd>
            </div>
          ))}
        </dl>

        {resolved.review.specs.length > specs.length && cfg.placement === 'bottom' ? (
          <a
            href="#valdevra-specs-matrix-full"
            onClick={(e) => {
              const target = document.getElementById('valdevra-specs-matrix-full');
              if (target) {
                e.preventDefault();
                target.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }
            }}
            className="block text-center text-[11px] font-medium underline underline-offset-4 cursor-pointer"
            style={{ color: 'var(--valdevra-text-muted)' }}
          >
            View all {resolved.review.specs.length} specs
          </a>
        ) : null}
      </aside>
    );
  };
}

/* -------------------------------------------------------------------------- */
/* Standalone Inline Block: specs-pros-cons                                   */
/* -------------------------------------------------------------------------- */

export function SpecsMatrixBlockEditor({ block, onChange }: ValdevraBlockEditorProps) {
  const data = block.data;
  const mode =
    data.mode === 'pros-cons-only' || data.mode === 'specs-only' ? data.mode : 'combined';
  const niche = (typeof data.niche === 'string' ? data.niche : 'electronics') as ValdevraReviewNicheId;
  const heading = typeof data.heading === 'string' ? data.heading : 'Key Specs & Quick Facts';
  const prosText = Array.isArray(data.pros)
    ? data.pros.filter((v): v is string => typeof v === 'string').join('\n')
    : typeof data.pros === 'string'
      ? data.pros
      : '';
  const consText = Array.isArray(data.cons)
    ? data.cons.filter((v): v is string => typeof v === 'string').join('\n')
    : typeof data.cons === 'string'
      ? data.cons
      : '';
  const specs = normalizeBlockSpecs(data.specs);

  const loadSampleSpecs = () => {
    const preset = getReviewNichePreset(niche);
    const existing = new Set(specs.map((s) => s.label.trim().toLowerCase()));
    const additions = preset.sampleSpecLabels
      .filter((label) => !existing.has(label.toLowerCase()))
      .map((label) => ({ label, value: 'TBD' }));
    if (additions.length > 0) {
      onChange({ ...data, specs: [...specs, ...additions] });
    }
  };

  return (
    <div className="space-y-3 rounded-md border border-slate-200 bg-slate-50/70 p-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
          <ListChecks className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
          Pros, Cons &amp; Specs Block
        </span>
        <div className="flex items-center gap-1.5">
          <select
            value={niche}
            onChange={(e) => onChange({ ...data, niche: e.target.value })}
            aria-label="Sample specs niche preset"
            className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-900"
          >
            {REVIEW_NICHE_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.shortLabel}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={loadSampleSpecs}
            className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            Load Sample Specs
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <label className="space-y-1">
          <span className="font-medium text-slate-600">Display Mode</span>
          <select
            value={mode}
            onChange={(e) => onChange({ ...data, mode: e.target.value })}
            className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
          >
            <option value="combined">Pros, Cons &amp; Specifications</option>
            <option value="pros-cons-only">Pros &amp; Cons Only</option>
            <option value="specs-only">Specifications Table Only</option>
          </select>
        </label>
        <label className="space-y-1">
          <span className="font-medium text-slate-600">Specs Section Heading</span>
          <input
            type="text"
            value={heading}
            onChange={(e) => onChange({ ...data, heading: e.target.value })}
            className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
          />
        </label>
      </div>

      {mode !== 'specs-only' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <label className="space-y-1">
            <span className="font-medium text-emerald-700">Pros (one per line)</span>
            <textarea
              rows={4}
              value={prosText}
              placeholder="Bright OLED display&#10;All-day battery life"
              onChange={(e) => onChange({ ...data, pros: e.target.value.split('\n') })}
              className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
            />
          </label>
          <label className="space-y-1">
            <span className="font-medium text-rose-700">Cons (one per line)</span>
            <textarea
              rows={4}
              value={consText}
              placeholder="Premium launch price&#10;No SD card slot"
              onChange={(e) => onChange({ ...data, cons: e.target.value.split('\n') })}
              className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
            />
          </label>
        </div>
      ) : null}

      {mode !== 'pros-cons-only' ? (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="font-medium text-slate-600">Specification Rows ({specs.length})</span>
            <button
              type="button"
              onClick={() => onChange({ ...data, specs: [...specs, { label: '', value: '' }] })}
              className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <Plus className="h-3 w-3" aria-hidden="true" />
              Add Spec Row
            </button>
          </div>
          {specs.map((spec, idx) => (
            <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
              <input
                type="text"
                value={spec.label}
                placeholder="Label (e.g. Display)"
                onChange={(e) => {
                  const next = [...specs];
                  next[idx] = { ...spec, label: e.target.value };
                  onChange({ ...data, specs: next });
                }}
                className="col-span-5 rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900"
              />
              <input
                type="text"
                value={spec.value}
                placeholder="Value (e.g. 16-inch OLED 120Hz)"
                onChange={(e) => {
                  const next = [...specs];
                  next[idx] = { ...spec, value: e.target.value };
                  onChange({ ...data, specs: next });
                }}
                className="col-span-6 rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900"
              />
              <button
                type="button"
                aria-label={`Remove ${spec.label || 'spec row'}`}
                onClick={() => onChange({ ...data, specs: specs.filter((_, i) => i !== idx) })}
                className="col-span-1 inline-flex items-center justify-center rounded p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function createSpecsMatrixBlockRender(getSettings: () => SpecsMatrixSettings) {
  return function SpecsMatrixBlockRender({ block }: ValdevraBlockRenderProps) {
    const data = block.data;
    const cfg = getSettings();
    const mode =
      data.mode === 'pros-cons-only' || data.mode === 'specs-only' ? data.mode : 'combined';
    const pros = normalizeBlockStringList(data.pros);
    const cons = normalizeBlockStringList(data.cons);
    const specs = normalizeBlockSpecs(data.specs);
    const heading = typeof data.heading === 'string' ? data.heading : undefined;

    return (
      <FullSpecsMatrixSurface
        pros={pros}
        cons={cons}
        specs={specs}
        showProsCons={mode !== 'specs-only'}
        showSpecs={mode !== 'pros-cons-only'}
        cfg={cfg}
        customSpecsHeading={heading}
      />
    );
  };
}
