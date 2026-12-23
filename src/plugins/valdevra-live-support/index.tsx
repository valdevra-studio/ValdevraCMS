import React, { useEffect, useState } from 'react';
import { CheckCircle2, Headphones, Mail, MessageSquare, Phone, Send, X } from '@/src/valdevra/iconsReact';
import {
  defineValdevraPlugin,
  type ValdevraBlockEditorProps,
  type ValdevraBlockRenderProps,
  type ValdevraPluginAPI,
} from '@cmsvaldevra/sdk';
import { valdevraLiveSupportManifest } from './manifest';
import { liveSupportSettingsConfig, type LiveSupportSettings } from './settings';

export { valdevraLiveSupportManifest, liveSupportSettingsConfig };

interface SupportTicket {
  id: string;
  email: string;
  message: string;
  resolved: boolean;
  createdAt: string;
}

const TICKETS_KEY = 'support_tickets_v1';
const OPEN_EVENT = 'valdevra:open-support-widget';

function parseQuickAnswers(raw: string): Array<{ q: string; a: string }> {
  return raw
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const idx = line.indexOf('|');
      if (idx === -1) return { q: line, a: 'Contact our support desk for full details.' };
      return { q: line.slice(0, idx).trim(), a: line.slice(idx + 1).trim() };
    })
    .filter((item) => item.q.length > 0);
}

function SupportLauncherSlot({
  api,
  getSettings,
}: {
  api: ValdevraPluginAPI;
  getSettings: () => LiveSupportSettings;
}) {
  const cfg = getSettings();
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [sentId, setSentId] = useState<string | null>(null);
  const [expandedIdx, setExpandedIdx] = useState<number | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onOpen = () => setOpen(true);
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_EVENT, onOpen);
  }, []);

  if (!cfg.showFloatingLauncher && !open) return null;

  const qaList = parseQuickAnswers(cfg.quickAnswers);
  const cleanWa = cfg.whatsappNumber.replace(/[^0-9]/g, '');
  const sideClass = cfg.position === 'bottom-left' ? 'left-4 sm:left-6' : 'right-4 sm:right-6';

  const submitTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.includes('@') || message.trim().length < 5) return;
    const rec: SupportTicket = {
      id: `TKT-${Date.now().toString(36).toUpperCase().slice(-5)}`,
      email: email.trim(),
      message: message.trim(),
      resolved: false,
      createdAt: new Date().toISOString(),
    };
    const prev = (await api.storage.get<SupportTicket[]>(TICKETS_KEY)) ?? [];
    await api.storage.set(TICKETS_KEY, [rec, ...prev].slice(0, 80));
    setSentId(rec.id);
    setEmail('');
    setMessage('');
    api.ui.notify({
      title: `Support ticket ${rec.id} logged`,
      description: 'Our team will reply to your email shortly.',
      variant: 'success',
    });
  };

  return (
    <div className={`fixed bottom-4 sm:bottom-6 ${sideClass} z-40`}>
      {open ? (
        <div
          role="dialog"
          aria-label={cfg.brandTitle}
          className="w-[320px] sm:w-[350px] border shadow-2xl overflow-hidden"
          style={{
            backgroundColor: 'var(--valdevra-surface)',
            borderColor: 'var(--valdevra-border)',
            color: 'var(--valdevra-text)',
            borderRadius: 'var(--valdevra-radius-card)',
          }}
        >
          <div
            className="flex items-start justify-between gap-2 px-4 py-3"
            style={{
              backgroundColor: 'var(--valdevra-accent)',
              color: 'var(--valdevra-accent-text)',
            }}
          >
            <div className="min-w-0">
              <p className="text-sm font-bold leading-tight">{cfg.brandTitle}</p>
              {cfg.hoursLabel ? (
                <p className="text-[11px] opacity-90 mt-0.5">{cfg.hoursLabel}</p>
              ) : null}
            </div>
            <button
              type="button"
              aria-label="Close support widget"
              onClick={() => setOpen(false)}
              className="rounded p-1 opacity-85 hover:opacity-100 cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="max-h-[380px] overflow-y-auto p-4 space-y-3 text-xs">
            <p className="leading-relaxed" style={{ color: 'var(--valdevra-text-muted)' }}>
              {cfg.welcomeMessage}
            </p>

            {/* Direct handoff links */}
            <div className="flex flex-wrap gap-1.5">
              <a
                href={`mailto:${cfg.supportEmail}`}
                className="inline-flex items-center gap-1 border px-2.5 py-1 text-[11px] font-medium hover:opacity-80"
                style={{
                  borderColor: 'var(--valdevra-border)',
                  borderRadius: 'var(--valdevra-radius-button)',
                }}
              >
                <Mail className="h-3 w-3" aria-hidden="true" />
                Email
              </a>
              {cfg.supportPhone.trim() ? (
                <a
                  href={`tel:${cfg.supportPhone.replace(/[^0-9+]/g, '')}`}
                  className="inline-flex items-center gap-1 border px-2.5 py-1 text-[11px] font-medium hover:opacity-80"
                  style={{
                    borderColor: 'var(--valdevra-border)',
                    borderRadius: 'var(--valdevra-radius-button)',
                  }}
                >
                  <Phone className="h-3 w-3" aria-hidden="true" />
                  Call
                </a>
              ) : null}
              {cleanWa ? (
                <a
                  href={api.security.sanitizeUrl(`https://wa.me/${cleanWa}`)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 border px-2.5 py-1 text-[11px] font-medium hover:opacity-80"
                  style={{
                    borderColor: 'var(--valdevra-border)',
                    borderRadius: 'var(--valdevra-radius-button)',
                  }}
                >
                  <MessageSquare className="h-3 w-3" aria-hidden="true" />
                  WhatsApp
                </a>
              ) : null}
            </div>

            {qaList.length > 0 ? (
              <div className="space-y-1 border-t pt-2.5" style={{ borderColor: 'var(--valdevra-border)' }}>
                <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--valdevra-text-muted)' }}>
                  Quick Answers
                </p>
                {qaList.map((item, idx) => {
                  const isExp = expandedIdx === idx;
                  return (
                    <div
                      key={item.q}
                      className="border"
                      style={{
                        borderColor: 'var(--valdevra-border)',
                        borderRadius: 'var(--valdevra-radius-button)',
                      }}
                    >
                      <button
                        type="button"
                        aria-expanded={isExp}
                        onClick={() => setExpandedIdx(isExp ? null : idx)}
                        className="w-full px-2.5 py-1.5 text-left text-[11px] font-semibold cursor-pointer"
                      >
                        {item.q}
                      </button>
                      {isExp ? (
                        <p
                          className="px-2.5 pb-2 text-[11px] leading-relaxed"
                          style={{ color: 'var(--valdevra-text-muted)' }}
                        >
                          {item.a}
                        </p>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            ) : null}

            <div className="border-t pt-2.5" style={{ borderColor: 'var(--valdevra-border)' }}>
              {sentId ? (
                <div className="space-y-1 text-[11px]">
                  <p className="font-semibold flex items-center gap-1 text-emerald-500">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Message received ({sentId})
                  </p>
                  <button
                    type="button"
                    onClick={() => setSentId(null)}
                    className="underline cursor-pointer"
                    style={{ color: 'var(--valdevra-accent)' }}
                  >
                    Send another message
                  </button>
                </div>
              ) : (
                <form onSubmit={(e) => void submitTicket(e)} className="space-y-2">
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Your email"
                    aria-label="Support ticket email"
                    className="w-full border px-2.5 py-1.5 text-xs"
                    style={{
                      backgroundColor: 'var(--valdevra-bg)',
                      borderColor: 'var(--valdevra-border)',
                      color: 'var(--valdevra-text)',
                      borderRadius: 'var(--valdevra-radius-button)',
                    }}
                  />
                  <textarea
                    required
                    rows={2}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="How can we help?"
                    aria-label="Support ticket message"
                    className="w-full border px-2.5 py-1.5 text-xs resize-none"
                    style={{
                      backgroundColor: 'var(--valdevra-bg)',
                      borderColor: 'var(--valdevra-border)',
                      color: 'var(--valdevra-text)',
                      borderRadius: 'var(--valdevra-radius-button)',
                    }}
                  />
                  <button
                    type="submit"
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold cursor-pointer"
                    style={{
                      backgroundColor: 'var(--valdevra-accent)',
                      color: 'var(--valdevra-accent-text)',
                      borderRadius: 'var(--valdevra-radius-button)',
                    }}
                  >
                    <Send className="h-3 w-3" aria-hidden="true" />
                    Leave a Message
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={`Open ${cfg.brandTitle}`}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold shadow-lg cursor-pointer hover:opacity-95"
          style={{
            backgroundColor: 'var(--valdevra-accent)',
            color: 'var(--valdevra-accent-text)',
            borderRadius: 'var(--valdevra-radius-button)',
          }}
        >
          <Headphones className="h-4 w-4" aria-hidden="true" />
          <span>{cfg.buttonLabel}</span>
        </button>
      )}
    </div>
  );
}

function SupportTicketsWidget({ api }: { api: ValdevraPluginAPI }) {
  const [tickets, setTickets] = useState<SupportTicket[]>([]);

  useEffect(() => {
    let active = true;
    void api.storage.get<SupportTicket[]>(TICKETS_KEY).then((rows) => {
      if (active && Array.isArray(rows)) setTickets(rows);
    });
    return () => {
      active = false;
    };
  }, [api]);

  const toggleResolved = async (id: string) => {
    const next = tickets.map((t) => (t.id === id ? { ...t, resolved: !t.resolved } : t));
    setTickets(next);
    await api.storage.set(TICKETS_KEY, next);
  };

  const openCount = tickets.filter((t) => !t.resolved).length;

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Headphones className="h-4 w-4 text-slate-700" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-slate-900">Support Tickets Queue</h3>
        </div>
        <span className="font-mono text-[11px] text-slate-500 tabular-nums">
          {openCount} open · {tickets.length} total
        </span>
      </div>
      {tickets.length === 0 ? (
        <p className="text-xs text-slate-500">
          No customer support messages yet. Visitor messages submitted via the live support desk appear here.
        </p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {tickets.slice(0, 5).map((t) => (
            <li key={t.id} className="flex items-center justify-between gap-2 py-2 text-xs">
              <div className="min-w-0">
                <p className="font-semibold text-slate-900 truncate">
                  <span className="font-mono">{t.id}</span> · {t.email}
                </p>
                <p className="text-[11px] text-slate-600 truncate">{t.message}</p>
              </div>
              <button
                type="button"
                onClick={() => void toggleResolved(t.id)}
                className={`rounded border px-2 py-0.5 text-[10px] font-semibold shrink-0 cursor-pointer ${
                  t.resolved
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-amber-200 bg-amber-50 text-amber-800'
                }`}
              >
                {t.resolved ? 'Resolved' : 'Open'}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function SupportCardEditor({ block, onChange }: ValdevraBlockEditorProps) {
  const data = block.data ?? {};
  const title = typeof data.title === 'string' ? data.title : 'Need Assistance?';
  return (
    <div className="rounded-md border border-slate-200 bg-slate-50 p-3 text-xs space-y-2">
      <p className="font-semibold text-slate-800">Support Help Card Block</p>
      <input
        type="text"
        value={title}
        onChange={(e) => onChange({ ...data, title: e.target.value })}
        className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
      />
    </div>
  );
}

export const valdevraLiveSupportPlugin = defineValdevraPlugin<LiveSupportSettings>({
  manifest: valdevraLiveSupportManifest,
  settings: liveSupportSettingsConfig,
  blocks: (_api, ctx) => [
    {
      type: 'support-help-card',
      label: 'Support Help Card',
      category: 'plugin',
      description: 'Inline customer support contact card that launches the chat drawer.',
      defaultData: { title: 'Questions? Talk to our team' },
      EditorComponent: SupportCardEditor,
      RenderComponent: function SupportCardRender({ block }: ValdevraBlockRenderProps) {
        const data = block.data ?? {};
        const cfg = ctx.getSettings();
        const title = typeof data.title === 'string' && data.title.trim() ? data.title : cfg.brandTitle;
        return (
          <div
            className="flex flex-wrap items-center justify-between gap-3 border p-4 text-xs"
            style={{
              backgroundColor: 'var(--valdevra-surface)',
              borderColor: 'var(--valdevra-border)',
              color: 'var(--valdevra-text)',
              borderRadius: 'var(--valdevra-radius-card)',
            }}
          >
            <div>
              <p className="font-bold text-sm">{title}</p>
              <p style={{ color: 'var(--valdevra-text-muted)' }}>
                {cfg.hoursLabel} · {cfg.supportEmail}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(OPEN_EVENT));
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold cursor-pointer"
              style={{
                backgroundColor: 'var(--valdevra-accent)',
                color: 'var(--valdevra-accent-text)',
                borderRadius: 'var(--valdevra-radius-button)',
              }}
            >
              <Headphones className="h-3.5 w-3.5" aria-hidden="true" />
              Open {cfg.buttonLabel}
            </button>
          </div>
        );
      },
    },
  ],
  slots: (api, ctx) => [
    {
      slotName: 'frontend.footer',
      priority: 80,
      Component: function LiveSupportFooterHost() {
        return <SupportLauncherSlot api={api} getSettings={ctx.getSettings} />;
      },
    },
    {
      slotName: 'admin.dashboard.widgets',
      priority: 26,
      Component: function LiveSupportAdminWidget() {
        return <SupportTicketsWidget api={api} />;
      },
    },
  ],
  commands: () => [
    {
      id: 'support-open-widget',
      label: 'Support: Open Live Support Desk',
      action: () => {
        if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(OPEN_EVENT));
      },
    },
  ],
});

export default valdevraLiveSupportPlugin;
