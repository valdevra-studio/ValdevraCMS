import React, { useEffect, useState } from 'react';
import { CheckCircle2, Inbox, Mail, Send, Trash2 } from '@/src/valdevra/iconsReact';
import {
  defineValdevraPlugin,
  type ValdevraBlockEditorProps,
  type ValdevraBlockRenderProps,
  type ValdevraPluginAPI,
  type ValdevraSlotComponentProps,
} from '@cmsvaldevra/sdk';
import { valdevraContactLeadsManifest } from './manifest';
import { contactLeadsSettingsConfig, type ContactLeadsSettings } from './settings';

export { valdevraContactLeadsManifest, contactLeadsSettingsConfig };

export interface SavedLeadRecord {
  id: string;
  name: string;
  email: string;
  phone?: string;
  topic: string;
  message: string;
  status: 'new' | 'contacted';
  createdAt: string;
  sourcePath: string;
}

const LEADS_STORAGE_KEY = 'leads_inbox_v1';

export function parseTopicOptions(raw: string): string[] {
  const list = raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return list.length > 0 ? list : ['General Inquiry'];
}

function ContactFormView({
  api,
  cfg,
  headingOverride,
  compact = false,
  sourcePath = '/',
}: {
  api: ValdevraPluginAPI;
  cfg: ContactLeadsSettings;
  headingOverride?: string;
  compact?: boolean;
  sourcePath?: string;
}) {
  const topics = parseTopicOptions(cfg.serviceOptions);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [topic, setTopic] = useState(topics[0] ?? 'General Inquiry');
  const [message, setMessage] = useState('');
  const [consent, setConsent] = useState(false);
  const [honeypot, setHoneypot] = useState('');
  const [submittedId, setSubmittedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (honeypot.trim()) return;
    if (!name.trim() || !email.includes('@') || message.trim().length < 8) {
      setError('Please enter your name, a valid email address, and a brief message (8+ characters).');
      return;
    }
    if (cfg.requireConsent && !consent) {
      setError('Please confirm consent before sending your inquiry.');
      return;
    }
    setBusy(true);
    try {
      const existing = (await api.storage.get<SavedLeadRecord[]>(LEADS_STORAGE_KEY)) ?? [];
      const rec: SavedLeadRecord = {
        id: `LD-${Date.now().toString(36).toUpperCase()}`,
        name: name.trim(),
        email: email.trim(),
        ...(cfg.showPhoneField && phone.trim() ? { phone: phone.trim() } : {}),
        topic: topic || topics[0] || 'General Inquiry',
        message: message.trim(),
        status: 'new',
        createdAt: new Date().toISOString(),
        sourcePath,
      };
      await api.storage.set(LEADS_STORAGE_KEY, [rec, ...existing].slice(0, 100));
      setSubmittedId(rec.id);
      setName('');
      setEmail('');
      setPhone('');
      setMessage('');
      setConsent(false);
      api.ui.notify({
        title: 'Inquiry received',
        description: `Reference ${rec.id} routed to ${cfg.recipientEmail}.`,
        variant: 'success',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      aria-label={headingOverride || cfg.heading}
      className={compact ? 'border p-4 space-y-3' : 'border p-5 sm:p-6 space-y-4'}
      style={{
        backgroundColor: 'var(--valdevra-surface)',
        borderColor: 'var(--valdevra-border)',
        color: 'var(--valdevra-text)',
        borderRadius: 'var(--valdevra-radius-card)',
      }}
    >
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <Mail className="h-4 w-4 shrink-0" style={{ color: 'var(--valdevra-accent)' }} aria-hidden="true" />
          <h3 className={compact ? 'text-sm font-bold' : 'text-lg font-bold tracking-tight'}>
            {headingOverride || cfg.heading}
          </h3>
        </div>
        {cfg.subheading ? (
          <p className="text-xs leading-relaxed" style={{ color: 'var(--valdevra-text-muted)' }}>
            {cfg.subheading}
          </p>
        ) : null}
      </div>

      {submittedId ? (
        <div
          role="status"
          className="border p-4 space-y-2 text-xs"
          style={{
            borderColor: 'var(--valdevra-border)',
            backgroundColor: 'var(--valdevra-surface-muted)',
            borderRadius: 'var(--valdevra-radius-button)',
          }}
        >
          <p className="font-semibold flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4 text-emerald-500" aria-hidden="true" />
            {cfg.successMessage}
          </p>
          <p style={{ color: 'var(--valdevra-text-muted)' }}>
            Ref: <span className="font-mono font-semibold">{submittedId}</span> · Destination:{' '}
            <span className="font-mono">{cfg.recipientEmail}</span>
          </p>
          <button
            type="button"
            onClick={() => setSubmittedId(null)}
            className="text-xs font-semibold underline underline-offset-2 cursor-pointer"
            style={{ color: 'var(--valdevra-accent)' }}
          >
            Send another inquiry
          </button>
        </div>
      ) : (
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3" noValidate>
          {/* Honeypot field */}
          <input
            type="text"
            tabIndex={-1}
            autoComplete="off"
            value={honeypot}
            onChange={(e) => setHoneypot(e.target.value)}
            aria-hidden="true"
            className="hidden"
          />

          <div className={compact ? 'space-y-2.5' : 'grid gap-3 sm:grid-cols-2'}>
            <label className="block space-y-1 text-xs">
              <span className="font-medium">Full Name</span>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Jordan Taylor"
                className="w-full border px-3 py-2 text-xs focus:outline-none"
                style={{
                  backgroundColor: 'var(--valdevra-bg)',
                  borderColor: 'var(--valdevra-border)',
                  color: 'var(--valdevra-text)',
                  borderRadius: 'var(--valdevra-radius-button)',
                }}
              />
            </label>
            <label className="block space-y-1 text-xs">
              <span className="font-medium">Work Email</span>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="jordan@company.com"
                className="w-full border px-3 py-2 text-xs focus:outline-none"
                style={{
                  backgroundColor: 'var(--valdevra-bg)',
                  borderColor: 'var(--valdevra-border)',
                  color: 'var(--valdevra-text)',
                  borderRadius: 'var(--valdevra-radius-button)',
                }}
              />
            </label>
          </div>

          <div className={compact ? 'space-y-2.5' : 'grid gap-3 sm:grid-cols-2'}>
            {cfg.showPhoneField ? (
              <label className="block space-y-1 text-xs">
                <span className="font-medium">Phone (optional)</span>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+1 (555) 234-5678"
                  className="w-full border px-3 py-2 text-xs focus:outline-none"
                  style={{
                    backgroundColor: 'var(--valdevra-bg)',
                    borderColor: 'var(--valdevra-border)',
                    color: 'var(--valdevra-text)',
                    borderRadius: 'var(--valdevra-radius-button)',
                  }}
                />
              </label>
            ) : null}
            <label className="block space-y-1 text-xs">
              <span className="font-medium">Topic</span>
              <select
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                className="w-full border px-3 py-2 text-xs focus:outline-none"
                style={{
                  backgroundColor: 'var(--valdevra-bg)',
                  borderColor: 'var(--valdevra-border)',
                  color: 'var(--valdevra-text)',
                  borderRadius: 'var(--valdevra-radius-button)',
                }}
              >
                {topics.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="block space-y-1 text-xs">
            <span className="font-medium">Message</span>
            <textarea
              required
              rows={compact ? 3 : 4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Tell us about your timeline, scope, or question..."
              className="w-full border px-3 py-2 text-xs focus:outline-none resize-y"
              style={{
                backgroundColor: 'var(--valdevra-bg)',
                borderColor: 'var(--valdevra-border)',
                color: 'var(--valdevra-text)',
                borderRadius: 'var(--valdevra-radius-button)',
              }}
            />
          </label>

          {cfg.requireConsent ? (
            <label className="flex items-start gap-2 text-[11px] cursor-pointer">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
                className="mt-0.5"
              />
              <span style={{ color: 'var(--valdevra-text-muted)' }}>{cfg.consentText}</span>
            </label>
          ) : null}

          {error ? (
            <p role="alert" className="text-xs font-medium text-rose-500">
              {error}
            </p>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50"
              style={{
                backgroundColor: 'var(--valdevra-accent)',
                color: 'var(--valdevra-accent-text)',
                borderRadius: 'var(--valdevra-radius-button)',
              }}
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              {busy ? 'Sending...' : cfg.submitLabel}
            </button>
            <span className="font-mono text-[10px]" style={{ color: 'var(--valdevra-text-muted)' }}>
              Direct to {cfg.recipientEmail}
            </span>
          </div>
        </form>
      )}
    </section>
  );
}

function LeadsInboxWidget({
  api,
  getSettings,
}: {
  api: ValdevraPluginAPI;
  getSettings: () => ContactLeadsSettings;
}) {
  const [leads, setLeads] = useState<SavedLeadRecord[]>([]);
  const cfg = getSettings();

  useEffect(() => {
    let active = true;
    void api.storage.get<SavedLeadRecord[]>(LEADS_STORAGE_KEY).then((rows) => {
      if (active && Array.isArray(rows)) setLeads(rows);
    });
    return () => {
      active = false;
    };
  }, [api]);

  const toggleStatus = async (id: string) => {
    const next = leads.map((l) =>
      l.id === id ? { ...l, status: l.status === 'new' ? ('contacted' as const) : ('new' as const) } : l
    );
    setLeads(next);
    await api.storage.set(LEADS_STORAGE_KEY, next);
  };

  const removeLead = async (id: string) => {
    const next = leads.filter((l) => l.id !== id);
    setLeads(next);
    await api.storage.set(LEADS_STORAGE_KEY, next);
  };

  const newCount = leads.filter((l) => l.status === 'new').length;

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Inbox className="h-4 w-4 text-slate-700" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-slate-900">Contact & Lead Inbox</h3>
        </div>
        <span className="font-mono text-[11px] text-slate-500 tabular-nums">
          {newCount} new · {leads.length} total
        </span>
      </div>
      {leads.length === 0 ? (
        <p className="text-xs text-slate-500">
          No inquiries yet. Place a Contact & Lead Form block or enable auto-placement in settings ({cfg.recipientEmail}).
        </p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {leads.slice(0, 5).map((lead) => (
            <li key={lead.id} className="flex items-start justify-between gap-3 py-2 text-xs">
              <div className="min-w-0">
                <p className="font-semibold text-slate-900 truncate">
                  {lead.name} · <span className="font-normal text-slate-500">{lead.topic}</span>
                </p>
                <p className="text-[11px] text-slate-500 truncate">
                  {lead.email}
                  {lead.phone ? ` · ${lead.phone}` : ''}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-600 line-clamp-1">{lead.message}</p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => void toggleStatus(lead.id)}
                  className={`rounded border px-2 py-0.5 text-[10px] font-semibold cursor-pointer ${
                    lead.status === 'new'
                      ? 'border-amber-200 bg-amber-50 text-amber-800'
                      : 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  }`}
                >
                  {lead.status === 'new' ? 'New' : 'Contacted'}
                </button>
                <button
                  type="button"
                  aria-label={`Delete lead ${lead.name}`}
                  onClick={() => void removeLead(lead.id)}
                  className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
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

function ContactBlockEditor({ block, onChange }: ValdevraBlockEditorProps) {
  const data = block.data ?? {};
  const heading = typeof data.heading === 'string' ? data.heading : '';
  return (
    <div className="space-y-2 rounded-md border border-slate-200 bg-slate-50 p-3 text-xs">
      <p className="font-semibold text-slate-800">Contact & Lead Form Block</p>
      <label className="block space-y-1">
        <span className="text-slate-600">Custom Heading (leave blank to use plugin setting)</span>
        <input
          type="text"
          value={heading}
          onChange={(e) => onChange({ ...data, heading: e.target.value })}
          placeholder="Start a Project or Request a Quote"
          className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
        />
      </label>
    </div>
  );
}

export const valdevraContactLeadsPlugin = defineValdevraPlugin<ContactLeadsSettings>({
  manifest: valdevraContactLeadsManifest,
  settings: contactLeadsSettingsConfig,
  blocks: (api, ctx) => [
    {
      type: 'contact-lead-form',
      label: 'Contact & Lead Form',
      category: 'plugin',
      description: 'Embed a validated business inquiry and quote capture form.',
      defaultData: { heading: '' },
      EditorComponent: ContactBlockEditor,
      RenderComponent: function ContactBlockRender({ block }: ValdevraBlockRenderProps) {
        const data = block.data ?? {};
        const override = typeof data.heading === 'string' && data.heading.trim() ? data.heading.trim() : undefined;
        return <ContactFormView api={api} cfg={ctx.getSettings()} headingOverride={override} />;
      },
    },
  ],
  slots: (api, ctx) => [
    {
      slotName: 'frontend.afterContent',
      priority: 42,
      Component: function ContactAfterSlot(props: ValdevraSlotComponentProps) {
        const cfg = ctx.getSettings();
        if (cfg.autoPlacement !== 'afterContent') return null;
        return <ContactFormView api={api} cfg={cfg} sourcePath={props.context.entry?.slug ?? '/'} />;
      },
    },
    {
      slotName: 'frontend.sidebar',
      priority: 38,
      Component: function ContactSidebarSlot(props: ValdevraSlotComponentProps) {
        const cfg = ctx.getSettings();
        if (cfg.autoPlacement !== 'sidebar') return null;
        return <ContactFormView api={api} cfg={cfg} compact sourcePath={props.context.entry?.slug ?? '/'} />;
      },
    },
    {
      slotName: 'admin.dashboard.widgets',
      priority: 22,
      Component: function ContactAdminWidget() {
        return <LeadsInboxWidget api={api} getSettings={ctx.getSettings} />;
      },
    },
  ],
});

export default valdevraContactLeadsPlugin;
