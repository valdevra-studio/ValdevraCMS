import React, { useEffect, useState } from 'react';
import { Calculator, CheckCircle2, FileText, Trash2 } from '@/src/valdevra/iconsReact';
import {
  defineValdevraPlugin,
  type ValdevraBlockEditorProps,
  type ValdevraBlockRenderProps,
  type ValdevraPluginAPI,
} from '@cmsvaldevra/sdk';
import { valdevraInvoiceQuoteManifest } from './manifest';
import { invoiceQuoteSettingsConfig, type InvoiceQuoteSettings } from './settings';

export { valdevraInvoiceQuoteManifest, invoiceQuoteSettingsConfig };

export interface QuoteAddon {
  name: string;
  price: number;
}

export interface SavedQuoteRecord {
  code: string;
  company: string;
  email: string;
  units: number;
  addons: string[];
  subtotal: number;
  tax: number;
  total: number;
  currency: string;
  createdAt: string;
}

const QUOTES_KEY = 'saved_quotes_v1';

export function parseQuoteAddons(raw: string): QuoteAddon[] {
  return raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
    .map((item) => {
      const [namePart, pricePart] = item.split(':');
      const price = Number(String(pricePart ?? '0').replace(/[^0-9.]/g, ''));
      return {
        name: (namePart ?? '').trim(),
        price: Number.isFinite(price) && price >= 0 ? Math.round(price * 100) / 100 : 0,
      };
    })
    .filter((a) => a.name.length > 0);
}

export function computeQuoteTotals(
  baseFee: number,
  units: number,
  unitRate: number,
  selectedAddons: QuoteAddon[],
  taxPercent: number
): { subtotal: number; tax: number; total: number } {
  const addonsTotal = selectedAddons.reduce((sum, a) => sum + a.price, 0);
  const subtotal = Math.round((baseFee + units * unitRate + addonsTotal) * 100) / 100;
  const tax = Math.round(subtotal * (taxPercent / 100) * 100) / 100;
  const total = Math.round((subtotal + tax) * 100) / 100;
  return { subtotal, tax, total };
}

function fmt(amount: number, sym: string): string {
  return `${sym}${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function QuoteEstimatorView({
  api,
  cfg,
  headingOverride,
}: {
  api: ValdevraPluginAPI;
  cfg: InvoiceQuoteSettings;
  headingOverride?: string;
}) {
  const addons = parseQuoteAddons(cfg.addonsList);
  const [units, setUnits] = useState(Math.min(10, cfg.maxUnits));
  const [picked, setPicked] = useState<string[]>([]);
  const [company, setCompany] = useState('');
  const [email, setEmail] = useState('');
  const [savedCode, setSavedCode] = useState<string | null>(null);

  const selectedAddons = addons.filter((a) => picked.includes(a.name));
  const totals = computeQuoteTotals(cfg.baseFee, units, cfg.unitRate, selectedAddons, cfg.taxPercent);

  const toggleAddon = (name: string) => {
    setPicked((prev) => (prev.includes(name) ? prev.filter((x) => x !== name) : [...prev, name]));
  };

  const saveQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.includes('@')) return;
    const created = new Date();
    const code = `QTE-${created.getTime().toString(36).toUpperCase().slice(-5)}`;
    const rec: SavedQuoteRecord = {
      code,
      company: company.trim() || 'Prospective Client',
      email: email.trim(),
      units,
      addons: selectedAddons.map((a) => a.name),
      subtotal: totals.subtotal,
      tax: totals.tax,
      total: totals.total,
      currency: cfg.currencySymbol,
      createdAt: created.toISOString(),
    };
    const prev = (await api.storage.get<SavedQuoteRecord[]>(QUOTES_KEY)) ?? [];
    await api.storage.set(QUOTES_KEY, [rec, ...prev].slice(0, 80));
    setSavedCode(code);
    setCompany('');
    setEmail('');
    api.ui.notify({
      title: `Quote ${code} generated`,
      description: `Estimated total ${fmt(totals.total, cfg.currencySymbol)}.`,
      variant: 'success',
    });
  };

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
          <Calculator className="h-4 w-4" style={{ color: 'var(--valdevra-accent)' }} aria-hidden="true" />
          <h3 className="text-lg font-bold tracking-tight">{headingOverride || cfg.heading}</h3>
        </div>
        {cfg.subheading ? (
          <p className="text-xs" style={{ color: 'var(--valdevra-text-muted)' }}>
            {cfg.subheading}
          </p>
        ) : null}
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        <div className="lg:col-span-7 space-y-4">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="valdevra-quote-units" className="font-semibold">
                {cfg.unitLabel}
              </label>
              <span className="font-mono font-bold tabular-nums">
                {units} × {fmt(cfg.unitRate, cfg.currencySymbol)}
              </span>
            </div>
            <input
              id="valdevra-quote-units"
              type="range"
              min={1}
              max={Math.max(1, cfg.maxUnits)}
              value={units}
              onChange={(e) => setUnits(Number(e.target.value))}
              className="w-full cursor-pointer"
            />
          </div>

          {addons.length > 0 ? (
            <div className="space-y-2">
              <p className="text-xs font-semibold">Optional Add-Ons</p>
              <div className="space-y-1.5">
                {addons.map((addon) => {
                  const active = picked.includes(addon.name);
                  return (
                    <label
                      key={addon.name}
                      className="flex items-center justify-between gap-2 border px-3 py-2 text-xs cursor-pointer"
                      style={{
                        borderColor: active ? 'var(--valdevra-accent)' : 'var(--valdevra-border)',
                        backgroundColor: 'var(--valdevra-bg)',
                        borderRadius: 'var(--valdevra-radius-button)',
                      }}
                    >
                      <span className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={active}
                          onChange={() => toggleAddon(addon.name)}
                        />
                        <span>{addon.name}</span>
                      </span>
                      <span className="font-mono font-semibold tabular-nums">
                        +{fmt(addon.price, cfg.currencySymbol)}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          ) : null}
        </div>

        <div
          className="lg:col-span-5 border p-4 space-y-3 flex flex-col justify-between"
          style={{
            borderColor: 'var(--valdevra-border)',
            backgroundColor: 'var(--valdevra-surface-muted)',
            borderRadius: 'var(--valdevra-radius-button)',
          }}
        >
          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span style={{ color: 'var(--valdevra-text-muted)' }}>Base Engagement Fee</span>
              <span className="font-mono tabular-nums">{fmt(cfg.baseFee, cfg.currencySymbol)}</span>
            </div>
            <div className="flex justify-between">
              <span style={{ color: 'var(--valdevra-text-muted)' }}>
                {units} {cfg.unitLabel}
              </span>
              <span className="font-mono tabular-nums">
                {fmt(units * cfg.unitRate, cfg.currencySymbol)}
              </span>
            </div>
            {selectedAddons.map((a) => (
              <div key={a.name} className="flex justify-between">
                <span style={{ color: 'var(--valdevra-text-muted)' }}>{a.name}</span>
                <span className="font-mono tabular-nums">{fmt(a.price, cfg.currencySymbol)}</span>
              </div>
            ))}
            <div className="border-t pt-2 flex justify-between" style={{ borderColor: 'var(--valdevra-border)' }}>
              <span style={{ color: 'var(--valdevra-text-muted)' }}>Subtotal</span>
              <span className="font-mono tabular-nums">{fmt(totals.subtotal, cfg.currencySymbol)}</span>
            </div>
            {cfg.taxPercent > 0 ? (
              <div className="flex justify-between">
                <span style={{ color: 'var(--valdevra-text-muted)' }}>Est. Tax ({cfg.taxPercent}%)</span>
                <span className="font-mono tabular-nums">{fmt(totals.tax, cfg.currencySymbol)}</span>
              </div>
            ) : null}
            <div className="border-t pt-2 flex justify-between text-sm font-bold" style={{ borderColor: 'var(--valdevra-border)' }}>
              <span>Estimated Total</span>
              <span className="font-mono tabular-nums">{fmt(totals.total, cfg.currencySymbol)}</span>
            </div>
          </div>

          {savedCode ? (
            <div role="status" className="text-xs space-y-1 pt-2 border-t" style={{ borderColor: 'var(--valdevra-border)' }}>
              <p className="font-semibold text-emerald-500 flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                Saved as {savedCode}
              </p>
              <button
                type="button"
                onClick={() => setSavedCode(null)}
                className="underline cursor-pointer"
                style={{ color: 'var(--valdevra-accent)' }}
              >
                Create another estimate
              </button>
            </div>
          ) : (
            <form onSubmit={(e) => void saveQuote(e)} className="space-y-2 pt-2 border-t" style={{ borderColor: 'var(--valdevra-border)' }}>
              <input
                type="text"
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                placeholder="Company name (optional)"
                aria-label="Company name"
                className="w-full border px-2.5 py-1.5 text-xs"
                style={{
                  backgroundColor: 'var(--valdevra-bg)',
                  borderColor: 'var(--valdevra-border)',
                  color: 'var(--valdevra-text)',
                  borderRadius: 'var(--valdevra-radius-button)',
                }}
              />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Work email for quote ref"
                aria-label="Work email for quote"
                className="w-full border px-2.5 py-1.5 text-xs"
                style={{
                  backgroundColor: 'var(--valdevra-bg)',
                  borderColor: 'var(--valdevra-border)',
                  color: 'var(--valdevra-text)',
                  borderRadius: 'var(--valdevra-radius-button)',
                }}
              />
              <button
                type="submit"
                className="w-full px-3 py-2 text-xs font-semibold cursor-pointer"
                style={{
                  backgroundColor: 'var(--valdevra-accent)',
                  color: 'var(--valdevra-accent-text)',
                  borderRadius: 'var(--valdevra-radius-button)',
                }}
              >
                Lock Formal Estimate
              </button>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}

function QuotesPipelineWidget({ api }: { api: ValdevraPluginAPI }) {
  const [quotes, setQuotes] = useState<SavedQuoteRecord[]>([]);

  useEffect(() => {
    let active = true;
    void api.storage.get<SavedQuoteRecord[]>(QUOTES_KEY).then((rows) => {
      if (active && Array.isArray(rows)) setQuotes(rows);
    });
    return () => {
      active = false;
    };
  }, [api]);

  const remove = async (code: string) => {
    const next = quotes.filter((q) => q.code !== code);
    setQuotes(next);
    await api.storage.set(QUOTES_KEY, next);
  };

  const pipeline = quotes.reduce((sum, q) => sum + q.total, 0);

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <FileText className="h-4 w-4 text-slate-700" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-slate-900">Saved Quotes Pipeline</h3>
        </div>
        <span className="font-mono text-[11px] text-slate-600 tabular-nums">
          {quotes.length} · ${pipeline.toLocaleString('en-US', { maximumFractionDigits: 0 })}
        </span>
      </div>
      {quotes.length === 0 ? (
        <p className="text-xs text-slate-500">No client quotes generated yet.</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {quotes.slice(0, 5).map((q) => (
            <li key={q.code} className="flex items-center justify-between gap-2 py-2 text-xs">
              <div className="min-w-0">
                <p className="font-semibold text-slate-900 truncate">
                  <span className="font-mono">{q.code}</span> · {q.company}
                </p>
                <p className="text-[11px] text-slate-500 truncate">{q.email}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="font-mono font-semibold tabular-nums text-slate-900">
                  {fmt(q.total, q.currency)}
                </span>
                <button
                  type="button"
                  aria-label={`Delete quote ${q.code}`}
                  onClick={() => void remove(q.code)}
                  className="text-slate-400 hover:text-rose-600 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function QuoteBlockEditor({ block, onChange }: ValdevraBlockEditorProps) {
  const data = block.data ?? {};
  const heading = typeof data.heading === 'string' ? data.heading : '';
  return (
    <div className="rounded-md border border-slate-200 bg-slate-50 p-3 text-xs space-y-2">
      <p className="font-semibold text-slate-800">Instant Quote & Estimator Block</p>
      <input
        type="text"
        value={heading}
        onChange={(e) => onChange({ ...data, heading: e.target.value })}
        placeholder="Custom estimator heading (optional)"
        className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
      />
    </div>
  );
}

export const valdevraInvoiceQuotePlugin = defineValdevraPlugin<InvoiceQuoteSettings>({
  manifest: valdevraInvoiceQuoteManifest,
  settings: invoiceQuoteSettingsConfig,
  blocks: (api, ctx) => [
    {
      type: 'quote-estimator',
      label: 'Instant Quote Estimator',
      category: 'plugin',
      description: 'Interactive project pricing calculator with formal quote lock.',
      defaultData: { heading: '' },
      EditorComponent: QuoteBlockEditor,
      RenderComponent: function QuoteBlockRender({ block }: ValdevraBlockRenderProps) {
        const data = block.data ?? {};
        const override = typeof data.heading === 'string' && data.heading.trim() ? data.heading.trim() : undefined;
        return <QuoteEstimatorView api={api} cfg={ctx.getSettings()} headingOverride={override} />;
      },
    },
  ],
  slots: (api, ctx) => [
    {
      slotName: 'frontend.afterContent',
      priority: 46,
      Component: function QuoteAfterSlot() {
        const cfg = ctx.getSettings();
        if (!cfg.autoShowAfterContent) return null;
        return <QuoteEstimatorView api={api} cfg={cfg} />;
      },
    },
    {
      slotName: 'admin.dashboard.widgets',
      priority: 28,
      Component: function QuoteAdminWidget() {
        return <QuotesPipelineWidget api={api} />;
      },
    },
  ],
});

export default valdevraInvoiceQuotePlugin;
