import React, { useMemo, useState } from 'react';
import { ChevronDown, HelpCircle, Search } from '@/src/valdevra/iconsReact';
import {
  defineValdevraPlugin,
  type ValdevraBlockEditorProps,
  type ValdevraBlockRenderProps,
} from '@cmsvaldevra/sdk';
import { valdevraFaqAccordionManifest } from './manifest';
import { faqAccordionSettingsConfig, type FaqAccordionSettings } from './settings';

export { valdevraFaqAccordionManifest, faqAccordionSettingsConfig };

export interface FaqEntry {
  category: string;
  question: string;
  answer: string;
}

export function parseFaqEntries(raw: string): FaqEntry[] {
  return raw
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      const parts = line.split('|');
      if (parts.length >= 3) {
        return {
          category: parts[0]!.trim() || 'General',
          question: parts[1]!.trim(),
          answer: parts.slice(2).join('|').trim(),
        };
      }
      return {
        category: 'General',
        question: (parts[0] ?? '').trim(),
        answer: (parts[1] ?? '').trim(),
      };
    })
    .filter((e) => e.question.length > 0 && e.answer.length > 0);
}

function FaqAccordionView({
  cfg,
  headingOverride,
}: {
  cfg: FaqAccordionSettings;
  headingOverride?: string;
}) {
  const allFaqs = useMemo(() => parseFaqEntries(cfg.faqEntriesText), [cfg.faqEntriesText]);
  const categories = useMemo(
    () => ['All', ...Array.from(new Set(allFaqs.map((f) => f.category)))],
    [allFaqs]
  );
  const [query, setQuery] = useState('');
  const [selectedCat, setSelectedCat] = useState('All');
  const [openKeys, setOpenKeys] = useState<string[]>(() =>
    cfg.expandFirstByDefault && allFaqs[0] ? [allFaqs[0].question] : []
  );

  const visible = allFaqs.filter((item) => {
    if (selectedCat !== 'All' && item.category !== selectedCat) return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      item.question.toLowerCase().includes(q) ||
      item.answer.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q)
    );
  });

  const toggle = (question: string) => {
    setOpenKeys((prev) => {
      const exists = prev.includes(question);
      if (exists) return prev.filter((k) => k !== question);
      return cfg.allowMultipleOpen ? [...prev, question] : [question];
    });
  };

  if (allFaqs.length === 0) return null;

  return (
    <section
      aria-label={headingOverride || cfg.heading}
      className="border p-5 sm:p-6 space-y-4"
      style={{
        backgroundColor: 'var(--valdevra-surface)',
        borderColor: 'var(--valdevra-border)',
        color: 'var(--valdevra-text)',
        borderRadius: 'var(--valdevra-radius-card)',
      }}
    >
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <HelpCircle className="h-4 w-4" style={{ color: 'var(--valdevra-accent)' }} aria-hidden="true" />
          <h3 className="text-lg font-bold tracking-tight">{headingOverride || cfg.heading}</h3>
        </div>
        {cfg.subheading ? (
          <p className="text-xs" style={{ color: 'var(--valdevra-text-muted)' }}>
            {cfg.subheading}
          </p>
        ) : null}
      </div>

      {cfg.enableSearch || (cfg.showCategoryFilter && categories.length > 2) ? (
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          {cfg.showCategoryFilter && categories.length > 2 ? (
            <div className="flex flex-wrap gap-1.5">
              {categories.map((cat) => {
                const active = cat === selectedCat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCat(cat)}
                    className="border px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
                    style={{
                      backgroundColor: active ? 'var(--valdevra-accent)' : 'var(--valdevra-bg)',
                      color: active ? 'var(--valdevra-accent-text)' : 'var(--valdevra-text-muted)',
                      borderColor: active ? 'var(--valdevra-accent)' : 'var(--valdevra-border)',
                      borderRadius: 'var(--valdevra-radius-button)',
                    }}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          ) : null}

          {cfg.enableSearch ? (
            <div className="relative sm:w-60">
              <Search
                className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5"
                style={{ color: 'var(--valdevra-text-muted)' }}
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter questions..."
                aria-label="Filter frequently asked questions"
                className="w-full border py-1.5 pl-8 pr-3 text-xs focus:outline-none"
                style={{
                  backgroundColor: 'var(--valdevra-bg)',
                  borderColor: 'var(--valdevra-border)',
                  color: 'var(--valdevra-text)',
                  borderRadius: 'var(--valdevra-radius-button)',
                }}
              />
            </div>
          ) : null}
        </div>
      ) : null}

      {visible.length === 0 ? (
        <p className="text-xs py-4 text-center" style={{ color: 'var(--valdevra-text-muted)' }}>
          No questions matched your filter.
        </p>
      ) : (
        <div className="divide-y border-t border-b" style={{ borderColor: 'var(--valdevra-border)' }}>
          {visible.map((item) => {
            const isOpen = openKeys.includes(item.question);
            return (
              <div key={item.question} style={{ borderColor: 'var(--valdevra-border)' }}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => toggle(item.question)}
                  className="flex w-full items-center justify-between gap-3 py-3 text-left text-xs sm:text-sm font-semibold cursor-pointer hover:opacity-85"
                >
                  <span>
                    <span
                      className="mr-2 font-mono text-[10px] uppercase tracking-wider"
                      style={{ color: 'var(--valdevra-text-muted)' }}
                    >
                      {item.category}
                    </span>
                    {item.question}
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`}
                    style={{ color: 'var(--valdevra-text-muted)' }}
                    aria-hidden="true"
                  />
                </button>
                {isOpen ? (
                  <p
                    className="pb-3.5 text-xs leading-relaxed max-w-3xl"
                    style={{ color: 'var(--valdevra-text-muted)' }}
                  >
                    {item.answer}
                  </p>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

function FaqEditor({ block, onChange }: ValdevraBlockEditorProps) {
  const data = block.data ?? {};
  const heading = typeof data.heading === 'string' ? data.heading : '';
  return (
    <div className="rounded-md border border-slate-200 bg-slate-50 p-3 text-xs space-y-2">
      <p className="font-semibold text-slate-800">FAQ Accordion Block</p>
      <input
        type="text"
        value={heading}
        onChange={(e) => onChange({ ...data, heading: e.target.value })}
        placeholder="Custom heading override (optional)"
        className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
      />
    </div>
  );
}

export const valdevraFaqAccordionPlugin = defineValdevraPlugin<FaqAccordionSettings>({
  manifest: valdevraFaqAccordionManifest,
  settings: faqAccordionSettingsConfig,
  blocks: (_api, ctx) => [
    {
      type: 'faq-accordion',
      label: 'FAQ Accordion',
      category: 'plugin',
      description: 'Searchable expandable Q&A accordion with category filter.',
      defaultData: { heading: '' },
      EditorComponent: FaqEditor,
      RenderComponent: function FaqBlockRender({ block }: ValdevraBlockRenderProps) {
        const data = block.data ?? {};
        const override = typeof data.heading === 'string' && data.heading.trim() ? data.heading.trim() : undefined;
        return <FaqAccordionView cfg={ctx.getSettings()} headingOverride={override} />;
      },
    },
  ],
  slots: (_api, ctx) => [
    {
      slotName: 'frontend.afterContent',
      priority: 54,
      Component: function FaqAfterSlot() {
        const cfg = ctx.getSettings();
        if (!cfg.autoShowAfterContent) return null;
        return <FaqAccordionView cfg={cfg} />;
      },
    },
  ],
});

export default valdevraFaqAccordionPlugin;
