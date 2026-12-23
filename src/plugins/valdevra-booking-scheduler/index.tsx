import React, { useEffect, useState } from 'react';
import { Calendar, CheckCircle2, Clock, Trash2 } from '@/src/valdevra/iconsReact';
import {
  defineValdevraPlugin,
  type ValdevraBlockEditorProps,
  type ValdevraBlockRenderProps,
  type ValdevraPluginAPI,
} from '@cmsvaldevra/sdk';
import { valdevraBookingSchedulerManifest } from './manifest';
import { bookingSchedulerSettingsConfig, type BookingSchedulerSettings } from './settings';

export { valdevraBookingSchedulerManifest, bookingSchedulerSettingsConfig };

export interface BookingRecord {
  code: string;
  service: string;
  date: string;
  time: string;
  durationMinutes: number;
  clientName: string;
  clientEmail: string;
  notes?: string;
  status: 'pending' | 'confirmed';
  createdAt: string;
}

const BOOKINGS_KEY = 'bookings_agenda_v1';

function splitCsv(raw: string, fallback: string[]): string[] {
  const items = raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return items.length > 0 ? items : fallback;
}

export function isWeekendDateIso(dateIso: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateIso)) return false;
  const d = new Date(`${dateIso}T12:00:00Z`);
  const day = d.getUTCDay();
  return day === 0 || day === 6;
}

function BookingView({
  api,
  cfg,
  headingOverride,
  compact = false,
}: {
  api: ValdevraPluginAPI;
  cfg: BookingSchedulerSettings;
  headingOverride?: string;
  compact?: boolean;
}) {
  const services = splitCsv(cfg.serviceTypes, ['Discovery Call']);
  const slots = splitCsv(cfg.timeSlots, ['10:00', '14:00']);
  const [service, setService] = useState(services[0] ?? 'Discovery Call');
  const [date, setDate] = useState('2026-12-10');
  const [time, setTime] = useState(slots[0] ?? '10:00');
  const [clientName, setClientName] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState<BookingRecord | null>(null);

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!date) {
      setError('Please pick a date.');
      return;
    }
    if (!cfg.allowWeekendBookings && isWeekendDateIso(date)) {
      setError('Weekend bookings are currently closed. Please choose a weekday (Mon–Fri).');
      return;
    }
    if (!clientName.trim() || !clientEmail.includes('@')) {
      setError('Please enter your name and valid email address.');
      return;
    }
    const prefix = cfg.confirmationPrefix.replace(/[^A-Za-z0-9]/g, '').toUpperCase() || 'BKG';
    const rec: BookingRecord = {
      code: `${prefix}-${Math.floor(1000 + (Date.now() % 9000))}`,
      service,
      date,
      time,
      durationMinutes: cfg.durationMinutes,
      clientName: clientName.trim(),
      clientEmail: clientEmail.trim(),
      ...(notes.trim() ? { notes: notes.trim() } : {}),
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    const prev = (await api.storage.get<BookingRecord[]>(BOOKINGS_KEY)) ?? [];
    await api.storage.set(BOOKINGS_KEY, [rec, ...prev].slice(0, 100));
    setConfirmed(rec);
    setClientName('');
    setClientEmail('');
    setNotes('');
    api.ui.notify({
      title: `Booking ${rec.code} requested`,
      description: `${rec.service} on ${rec.date} at ${rec.time}.`,
      variant: 'success',
    });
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
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4" style={{ color: 'var(--valdevra-accent)' }} aria-hidden="true" />
            <h3 className={compact ? 'text-sm font-bold' : 'text-lg font-bold tracking-tight'}>
              {headingOverride || cfg.heading}
            </h3>
          </div>
          {cfg.subheading ? (
            <p className="text-xs" style={{ color: 'var(--valdevra-text-muted)' }}>
              {cfg.subheading}
            </p>
          ) : null}
        </div>
        <span
          className="inline-flex items-center gap-1 font-mono text-[11px] tabular-nums"
          style={{ color: 'var(--valdevra-text-muted)' }}
        >
          <Clock className="h-3 w-3" aria-hidden="true" />
          {cfg.durationMinutes} min · {cfg.timezoneLabel}
        </span>
      </div>

      {confirmed ? (
        <div
          role="status"
          className="border p-4 space-y-2 text-xs"
          style={{
            borderColor: 'var(--valdevra-border)',
            backgroundColor: 'var(--valdevra-surface-muted)',
            borderRadius: 'var(--valdevra-radius-button)',
          }}
        >
          <p className="font-bold flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4 text-emerald-500" aria-hidden="true" />
            Reservation Recorded · <span className="font-mono">{confirmed.code}</span>
          </p>
          <p style={{ color: 'var(--valdevra-text-muted)' }}>
            {confirmed.service} · {confirmed.date} at {confirmed.time} ({confirmed.durationMinutes} min,{' '}
            {cfg.timezoneLabel})
          </p>
          <button
            type="button"
            onClick={() => setConfirmed(null)}
            className="font-semibold underline underline-offset-2 cursor-pointer"
            style={{ color: 'var(--valdevra-accent)' }}
          >
            Book another slot
          </button>
        </div>
      ) : (
        <form onSubmit={(e) => void handleBook(e)} className="space-y-3" noValidate>
          <div className={compact ? 'space-y-2.5' : 'grid gap-3 sm:grid-cols-2'}>
            <label className="block space-y-1 text-xs">
              <span className="font-medium">Service</span>
              <select
                value={service}
                onChange={(e) => setService(e.target.value)}
                className="w-full border px-3 py-2 text-xs"
                style={{
                  backgroundColor: 'var(--valdevra-bg)',
                  borderColor: 'var(--valdevra-border)',
                  color: 'var(--valdevra-text)',
                  borderRadius: 'var(--valdevra-radius-button)',
                }}
              >
                {services.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1 text-xs">
              <span className="font-medium">
                Preferred Date {!cfg.allowWeekendBookings ? '(Mon–Fri)' : ''}
              </span>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full border px-3 py-2 text-xs tabular-nums"
                style={{
                  backgroundColor: 'var(--valdevra-bg)',
                  borderColor: 'var(--valdevra-border)',
                  color: 'var(--valdevra-text)',
                  borderRadius: 'var(--valdevra-radius-button)',
                }}
              />
            </label>
          </div>

          <div className="space-y-1.5">
            <span className="text-xs font-medium">Available Time Slots</span>
            <div className="flex flex-wrap gap-1.5">
              {slots.map((slot) => {
                const selected = slot === time;
                return (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => setTime(slot)}
                    className="border px-3 py-1.5 font-mono text-xs font-medium tabular-nums cursor-pointer transition-opacity"
                    style={{
                      backgroundColor: selected ? 'var(--valdevra-accent)' : 'var(--valdevra-bg)',
                      color: selected ? 'var(--valdevra-accent-text)' : 'var(--valdevra-text)',
                      borderColor: selected ? 'var(--valdevra-accent)' : 'var(--valdevra-border)',
                      borderRadius: 'var(--valdevra-radius-button)',
                    }}
                  >
                    {slot}
                  </button>
                );
              })}
            </div>
          </div>

          <div className={compact ? 'space-y-2.5' : 'grid gap-3 sm:grid-cols-2'}>
            <label className="block space-y-1 text-xs">
              <span className="font-medium">Your Name</span>
              <input
                type="text"
                required
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                placeholder="Alex Rivera"
                className="w-full border px-3 py-2 text-xs"
                style={{
                  backgroundColor: 'var(--valdevra-bg)',
                  borderColor: 'var(--valdevra-border)',
                  color: 'var(--valdevra-text)',
                  borderRadius: 'var(--valdevra-radius-button)',
                }}
              />
            </label>
            <label className="block space-y-1 text-xs">
              <span className="font-medium">Email Address</span>
              <input
                type="email"
                required
                value={clientEmail}
                onChange={(e) => setClientEmail(e.target.value)}
                placeholder="alex@company.com"
                className="w-full border px-3 py-2 text-xs"
                style={{
                  backgroundColor: 'var(--valdevra-bg)',
                  borderColor: 'var(--valdevra-border)',
                  color: 'var(--valdevra-text)',
                  borderRadius: 'var(--valdevra-radius-button)',
                }}
              />
            </label>
          </div>

          <label className="block space-y-1 text-xs">
            <span className="font-medium">Agenda Notes (optional)</span>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Key questions or links for the call"
              className="w-full border px-3 py-2 text-xs"
              style={{
                backgroundColor: 'var(--valdevra-bg)',
                borderColor: 'var(--valdevra-border)',
                color: 'var(--valdevra-text)',
                borderRadius: 'var(--valdevra-radius-button)',
              }}
            />
          </label>

          {error ? (
            <p role="alert" className="text-xs font-medium text-rose-500">
              {error}
            </p>
          ) : null}

          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold cursor-pointer"
            style={{
              backgroundColor: 'var(--valdevra-accent)',
              color: 'var(--valdevra-accent-text)',
              borderRadius: 'var(--valdevra-radius-button)',
            }}
          >
            <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
            Confirm Appointment
          </button>
        </form>
      )}
    </section>
  );
}

function BookingsAgendaWidget({ api }: { api: ValdevraPluginAPI }) {
  const [rows, setRows] = useState<BookingRecord[]>([]);

  useEffect(() => {
    let active = true;
    void api.storage.get<BookingRecord[]>(BOOKINGS_KEY).then((data) => {
      if (active && Array.isArray(data)) setRows(data);
    });
    return () => {
      active = false;
    };
  }, [api]);

  const toggleConfirm = async (code: string) => {
    const next = rows.map((r) =>
      r.code === code
        ? { ...r, status: r.status === 'pending' ? ('confirmed' as const) : ('pending' as const) }
        : r
    );
    setRows(next);
    await api.storage.set(BOOKINGS_KEY, next);
  };

  const remove = async (code: string) => {
    const next = rows.filter((r) => r.code !== code);
    setRows(next);
    await api.storage.set(BOOKINGS_KEY, next);
  };

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Calendar className="h-4 w-4 text-slate-700" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-slate-900">Appointments Agenda</h3>
        </div>
        <span className="font-mono text-[11px] text-slate-500 tabular-nums">{rows.length} booked</span>
      </div>
      {rows.length === 0 ? (
        <p className="text-xs text-slate-500">
          No appointments yet. Insert the Appointment Booking block or enable auto-placement in settings.
        </p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {rows.slice(0, 5).map((r) => (
            <li key={r.code} className="flex items-center justify-between gap-2 py-2 text-xs">
              <div className="min-w-0">
                <p className="font-semibold text-slate-900 truncate">
                  <span className="font-mono">{r.code}</span> · {r.clientName}
                </p>
                <p className="text-[11px] text-slate-500 tabular-nums truncate">
                  {r.service} · {r.date} {r.time} ({r.durationMinutes}m)
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => void toggleConfirm(r.code)}
                  className={`rounded border px-2 py-0.5 text-[10px] font-semibold cursor-pointer ${
                    r.status === 'confirmed'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : 'border-amber-200 bg-amber-50 text-amber-800'
                  }`}
                >
                  {r.status === 'confirmed' ? 'Confirmed' : 'Pending'}
                </button>
                <button
                  type="button"
                  aria-label={`Remove booking ${r.code}`}
                  onClick={() => void remove(r.code)}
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

function BookingEditor({ block, onChange }: ValdevraBlockEditorProps) {
  const data = block.data ?? {};
  const heading = typeof data.heading === 'string' ? data.heading : '';
  return (
    <div className="space-y-2 rounded-md border border-slate-200 bg-slate-50 p-3 text-xs">
      <p className="font-semibold text-slate-800">Appointment Booking Block</p>
      <input
        type="text"
        value={heading}
        onChange={(e) => onChange({ ...data, heading: e.target.value })}
        placeholder="Custom heading (optional)"
        className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
      />
    </div>
  );
}

export const valdevraBookingSchedulerPlugin = defineValdevraPlugin<BookingSchedulerSettings>({
  manifest: valdevraBookingSchedulerManifest,
  settings: bookingSchedulerSettingsConfig,
  blocks: (api, ctx) => [
    {
      type: 'booking-scheduler',
      label: 'Appointment Booking',
      category: 'plugin',
      description: 'Interactive date, time-slot, and service reservation scheduler.',
      defaultData: { heading: '' },
      EditorComponent: BookingEditor,
      RenderComponent: function BookingBlockRender({ block }: ValdevraBlockRenderProps) {
        const data = block.data ?? {};
        const override = typeof data.heading === 'string' && data.heading.trim() ? data.heading.trim() : undefined;
        return <BookingView api={api} cfg={ctx.getSettings()} headingOverride={override} />;
      },
    },
  ],
  slots: (api, ctx) => [
    {
      slotName: 'frontend.afterContent',
      priority: 44,
      Component: function BookingAfterSlot() {
        const cfg = ctx.getSettings();
        if (cfg.autoPlacement !== 'afterContent') return null;
        return <BookingView api={api} cfg={cfg} />;
      },
    },
    {
      slotName: 'frontend.sidebar',
      priority: 40,
      Component: function BookingSidebarSlot() {
        const cfg = ctx.getSettings();
        if (cfg.autoPlacement !== 'sidebar') return null;
        return <BookingView api={api} cfg={cfg} compact />;
      },
    },
    {
      slotName: 'admin.dashboard.widgets',
      priority: 24,
      Component: function BookingAdminWidget() {
        return <BookingsAgendaWidget api={api} />;
      },
    },
  ],
});

export default valdevraBookingSchedulerPlugin;
