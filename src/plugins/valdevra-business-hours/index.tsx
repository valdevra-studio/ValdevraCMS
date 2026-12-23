import React, { useState } from 'react';
import { Check, Clock, Copy, Mail, MapPin, Phone } from '@/src/valdevra/iconsReact';
import {
  defineValdevraPlugin,
  type ValdevraBlockEditorProps,
  type ValdevraBlockRenderProps,
  type ValdevraPluginAPI,
} from '@cmsvaldevra/sdk';
import { valdevraBusinessHoursManifest } from './manifest';
import { businessHoursSettingsConfig, type BusinessHoursSettings } from './settings';

export { valdevraBusinessHoursManifest, businessHoursSettingsConfig };

export function evaluateIsOpenNow(
  rangeStr: string,
  currentMinutes: number
): boolean {
  const m = rangeStr.trim().match(/^(\d{1,2}):(\d{2})\s*[-–]\s*(\d{1,2}):(\d{2})$/);
  if (!m) return false;
  const openMin = Number(m[1]) * 60 + Number(m[2]);
  const closeMin = Number(m[3]) * 60 + Number(m[4]);
  return currentMinutes >= openMin && currentMinutes < closeMin;
}

function BusinessHoursView({
  api,
  cfg,
  compact = false,
}: {
  api: ValdevraPluginAPI;
  cfg: BusinessHoursSettings;
  compact?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const now = new Date();
  const day = now.getDay();
  const todayRange = day === 0 ? cfg.sundayHours : day === 6 ? cfg.saturdayHours : cfg.weekdayHours;
  const isOpen = evaluateIsOpenNow(todayRange, now.getHours() * 60 + now.getMinutes());
  const fullAddr = `${cfg.streetAddress}, ${cfg.cityCountry}`;

  const copyAddress = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(fullAddr);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
    api.ui.notify({
      title: 'Address copied',
      description: fullAddr,
      variant: 'success',
    });
  };

  return (
    <section
      aria-label={cfg.locationName}
      className={compact ? 'border p-4 space-y-3 text-xs' : 'border p-5 grid gap-4 md:grid-cols-2 text-xs'}
      style={{
        backgroundColor: 'var(--valdevra-surface)',
        borderColor: 'var(--valdevra-border)',
        color: 'var(--valdevra-text)',
        borderRadius: 'var(--valdevra-radius-card)',
      }}
    >
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold flex items-center gap-1.5">
            <MapPin className="h-4 w-4 shrink-0" style={{ color: 'var(--valdevra-accent)' }} aria-hidden="true" />
            {cfg.locationName}
          </h3>
          <span
            className={`font-mono text-[10px] font-bold uppercase tracking-wider ${
              isOpen ? 'text-emerald-500' : 'text-amber-500'
            }`}
          >
            {isOpen ? 'Open Now' : 'Closed Now'}
          </span>
        </div>
        <p style={{ color: 'var(--valdevra-text-muted)' }}>
          {cfg.streetAddress}
          <br />
          {cfg.cityCountry}
        </p>
        <div className="flex flex-wrap items-center gap-3 pt-1">
          {cfg.phone.trim() ? (
            <a
              href={`tel:${cfg.phone.replace(/[^0-9+]/g, '')}`}
              className="inline-flex items-center gap-1 hover:underline tabular-nums"
            >
              <Phone className="h-3 w-3" aria-hidden="true" />
              {cfg.phone}
            </a>
          ) : null}
          <a href={`mailto:${cfg.email}`} className="inline-flex items-center gap-1 hover:underline">
            <Mail className="h-3 w-3" aria-hidden="true" />
            {cfg.email}
          </a>
          <button
            type="button"
            onClick={copyAddress}
            className="inline-flex items-center gap-1 font-semibold cursor-pointer hover:underline"
            style={{ color: 'var(--valdevra-accent)' }}
          >
            {copied ? <Check className="h-3 w-3" aria-hidden="true" /> : <Copy className="h-3 w-3" aria-hidden="true" />}
            {copied ? 'Copied' : 'Copy Address'}
          </button>
        </div>
      </div>

      <div
        className={compact ? 'border-t pt-3 space-y-1.5' : 'border-t md:border-t-0 md:border-l pt-3 md:pt-0 md:pl-4 space-y-1.5'}
        style={{ borderColor: 'var(--valdevra-border)' }}
      >
        <p className="font-semibold flex items-center gap-1.5">
          <Clock className="h-3.5 w-3.5" style={{ color: 'var(--valdevra-accent)' }} aria-hidden="true" />
          Operating Hours · <span className="font-normal opacity-75">{cfg.timezoneLabel}</span>
        </p>
        <dl className="space-y-1 font-mono text-[11px] tabular-nums">
          <div className="flex justify-between gap-2">
            <dt style={{ color: 'var(--valdevra-text-muted)' }}>Mon – Fri</dt>
            <dd>{cfg.weekdayHours}</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt style={{ color: 'var(--valdevra-text-muted)' }}>Saturday</dt>
            <dd>{cfg.saturdayHours}</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt style={{ color: 'var(--valdevra-text-muted)' }}>Sunday</dt>
            <dd>{cfg.sundayHours}</dd>
          </div>
        </dl>
      </div>
    </section>
  );
}

function HoursEditor({ block, onChange }: ValdevraBlockEditorProps) {
  const data = block.data ?? {};
  const note = typeof data.note === 'string' ? data.note : '';
  return (
    <div className="rounded-md border border-slate-200 bg-slate-50 p-3 text-xs space-y-2">
      <p className="font-semibold text-slate-800">Locations & Business Hours Block</p>
      <input
        type="text"
        value={note}
        onChange={(e) => onChange({ ...data, note: e.target.value })}
        placeholder="Optional showroom caption"
        className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
      />
    </div>
  );
}

export const valdevraBusinessHoursPlugin = defineValdevraPlugin<BusinessHoursSettings>({
  manifest: valdevraBusinessHoursManifest,
  settings: businessHoursSettingsConfig,
  blocks: (api, ctx) => [
    {
      type: 'business-hours-card',
      label: 'Business Hours & Location',
      category: 'plugin',
      description: 'Address, phone, email, and live Open/Closed operating hours.',
      defaultData: { note: '' },
      EditorComponent: HoursEditor,
      RenderComponent: function HoursBlockRender({ block }: ValdevraBlockRenderProps) {
        const data = block.data ?? {};
        const note = typeof data.note === 'string' && data.note.trim() ? data.note.trim() : '';
        return (
          <div className="space-y-1.5">
            <BusinessHoursView api={api} cfg={ctx.getSettings()} />
            {note ? (
              <p className="text-[11px]" style={{ color: 'var(--valdevra-text-muted)' }}>
                {note}
              </p>
            ) : null}
          </div>
        );
      },
    },
  ],
  slots: (api, ctx) => [
    {
      slotName: 'frontend.sidebar',
      priority: 44,
      Component: function HoursSidebarSlot() {
        const cfg = ctx.getSettings();
        if (cfg.placement !== 'sidebar') return null;
        return <BusinessHoursView api={api} cfg={cfg} compact />;
      },
    },
    {
      slotName: 'frontend.footer',
      priority: 24,
      Component: function HoursFooterSlot() {
        const cfg = ctx.getSettings();
        if (cfg.placement !== 'footer') return null;
        return <BusinessHoursView api={api} cfg={cfg} />;
      },
    },
  ],
});

export default valdevraBusinessHoursPlugin;
