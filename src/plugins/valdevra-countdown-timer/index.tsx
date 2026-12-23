import React, { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Timer } from '@/src/valdevra/iconsReact';
import {
  defineValdevraPlugin,
  navigateValdevra,
  type ValdevraBlockEditorProps,
  type ValdevraBlockRenderProps,
  type ValdevraPluginAPI,
} from '@cmsvaldevra/sdk';
import { valdevraCountdownTimerManifest } from './manifest';
import { countdownTimerSettingsConfig, type CountdownTimerSettings } from './settings';

export { valdevraCountdownTimerManifest, countdownTimerSettingsConfig };

export interface RemainingParts {
  expired: boolean;
  days: string;
  hours: string;
  minutes: string;
  seconds: string;
}

export function splitRemainingMs(ms: number): RemainingParts {
  if (ms <= 0 || !Number.isFinite(ms)) {
    return { expired: true, days: '00', hours: '00', minutes: '00', seconds: '00' };
  }
  const totalSec = Math.floor(ms / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    expired: false,
    days: pad(days),
    hours: pad(hours),
    minutes: pad(minutes),
    seconds: pad(seconds),
  };
}

function CountdownView({
  api,
  cfg,
  titleOverride,
}: {
  api: ValdevraPluginAPI;
  cfg: CountdownTimerSettings;
  titleOverride?: string;
}) {
  const [mountTime] = useState(() => Date.now());
  const targetMs = useMemo(() => {
    const raw = cfg.targetIsoDate.trim();
    if (raw) {
      const parsed = Date.parse(raw);
      if (Number.isFinite(parsed)) return parsed;
    }
    return mountTime + Math.max(1, cfg.evergreenHours) * 3600 * 1000;
  }, [cfg.targetIsoDate, cfg.evergreenHours, mountTime]);

  const [now, setNow] = useState(mountTime);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const parts = splitRemainingMs(targetMs - now);
  const safeHref = cfg.ctaHref.trim() ? api.security.sanitizeUrl(cfg.ctaHref.trim()) : '';
  const isInternal = safeHref.startsWith('/');

  const copyCode = () => {
    if (!cfg.couponCode.trim()) return;
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(cfg.couponCode.trim());
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
    api.ui.notify({
      title: `Copied ${cfg.couponCode.trim()}`,
      description: 'Paste this voucher code inside the shopping bag checkout.',
      variant: 'success',
    });
  };

  return (
    <section
      aria-label={titleOverride || cfg.campaignTitle}
      className="border p-4 sm:p-5 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between"
      style={{
        backgroundColor: 'var(--valdevra-surface)',
        borderColor: 'var(--valdevra-border)',
        color: 'var(--valdevra-text)',
        borderRadius: 'var(--valdevra-radius-card)',
      }}
    >
      <div className="space-y-1 min-w-0">
        <p className="text-sm sm:text-base font-bold flex items-center gap-2">
          <Timer className="h-4 w-4 shrink-0" style={{ color: 'var(--valdevra-accent)' }} aria-hidden="true" />
          <span>{titleOverride || cfg.campaignTitle}</span>
        </p>
        {cfg.campaignSubtitle ? (
          <p className="text-xs leading-relaxed" style={{ color: 'var(--valdevra-text-muted)' }}>
            {cfg.campaignSubtitle}
          </p>
        ) : null}
      </div>

      {parts.expired ? (
        <p className="text-xs font-semibold" style={{ color: 'var(--valdevra-text-muted)' }}>
          {cfg.expiredMessage}
        </p>
      ) : (
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div className="flex items-center gap-1.5 font-mono tabular-nums">
            {[
              { val: parts.days, unit: 'D' },
              { val: parts.hours, unit: 'H' },
              { val: parts.minutes, unit: 'M' },
              { val: parts.seconds, unit: 'S' },
            ].map((cell) => (
              <div
                key={cell.unit}
                className="border px-2.5 py-1.5 text-center min-w-[46px]"
                style={{
                  borderColor: 'var(--valdevra-border)',
                  backgroundColor: 'var(--valdevra-bg)',
                  borderRadius: 'var(--valdevra-radius-button)',
                }}
              >
                <span className="block text-sm font-extrabold leading-none">{cell.val}</span>
                <span className="block text-[9px] mt-0.5" style={{ color: 'var(--valdevra-text-muted)' }}>
                  {cell.unit}
                </span>
              </div>
            ))}
          </div>

          {cfg.couponCode.trim() ? (
            <button
              type="button"
              onClick={copyCode}
              className="inline-flex items-center gap-1.5 border px-2.5 py-2 font-mono text-xs font-semibold cursor-pointer hover:opacity-85"
              style={{
                borderColor: 'var(--valdevra-border)',
                backgroundColor: 'var(--valdevra-surface-muted)',
                borderRadius: 'var(--valdevra-radius-button)',
              }}
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
              {cfg.couponCode.trim()}
            </button>
          ) : null}

          {cfg.ctaLabel.trim() && safeHref && safeHref !== '#' ? (
            <a
              href={safeHref}
              target={isInternal ? undefined : '_blank'}
              rel={isInternal ? undefined : 'noopener noreferrer'}
              onClick={
                isInternal
                  ? (e) => {
                      e.preventDefault();
                      navigateValdevra(safeHref);
                    }
                  : undefined
              }
              className="inline-flex items-center px-3.5 py-2 text-xs font-semibold whitespace-nowrap"
              style={{
                backgroundColor: 'var(--valdevra-accent)',
                color: 'var(--valdevra-accent-text)',
                borderRadius: 'var(--valdevra-radius-button)',
              }}
            >
              {cfg.ctaLabel.trim()}
            </a>
          ) : null}
        </div>
      )}
    </section>
  );
}

function CountdownEditor({ block, onChange }: ValdevraBlockEditorProps) {
  const data = block.data ?? {};
  const title = typeof data.title === 'string' ? data.title : '';
  return (
    <div className="rounded-md border border-slate-200 bg-slate-50 p-3 text-xs space-y-2">
      <p className="font-semibold text-slate-800">Flash Sale Countdown Block</p>
      <input
        type="text"
        value={title}
        onChange={(e) => onChange({ ...data, title: e.target.value })}
        placeholder="Custom campaign title (optional)"
        className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
      />
    </div>
  );
}

export const valdevraCountdownTimerPlugin = defineValdevraPlugin<CountdownTimerSettings>({
  manifest: valdevraCountdownTimerManifest,
  settings: countdownTimerSettingsConfig,
  blocks: (api, ctx) => [
    {
      type: 'flash-countdown',
      label: 'Flash Sale Countdown',
      category: 'plugin',
      description: 'Live ticking sales campaign timer with copyable voucher code.',
      defaultData: { title: '' },
      EditorComponent: CountdownEditor,
      RenderComponent: function CountdownBlockRender({ block }: ValdevraBlockRenderProps) {
        const data = block.data ?? {};
        const override = typeof data.title === 'string' && data.title.trim() ? data.title.trim() : undefined;
        return <CountdownView api={api} cfg={ctx.getSettings()} titleOverride={override} />;
      },
    },
  ],
  slots: (api, ctx) => [
    {
      slotName: 'frontend.beforeContent',
      priority: 18,
      Component: function CountdownBeforeSlot() {
        const cfg = ctx.getSettings();
        if (cfg.autoPlacement !== 'beforeContent') return null;
        return <CountdownView api={api} cfg={cfg} />;
      },
    },
    {
      slotName: 'frontend.afterContent',
      priority: 18,
      Component: function CountdownAfterSlot() {
        const cfg = ctx.getSettings();
        if (cfg.autoPlacement !== 'afterContent') return null;
        return <CountdownView api={api} cfg={cfg} />;
      },
    },
  ],
});

export default valdevraCountdownTimerPlugin;
