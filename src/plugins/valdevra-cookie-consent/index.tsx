import React, { useEffect, useState } from 'react';
import { Shield, SlidersHorizontal, X } from '@/src/valdevra/iconsReact';
import {
  defineValdevraPlugin,
  navigateValdevra,
  type ValdevraPluginAPI,
} from '@cmsvaldevra/sdk';
import { valdevraCookieConsentManifest } from './manifest';
import { cookieConsentSettingsConfig, type CookieConsentSettings } from './settings';

export { valdevraCookieConsentManifest, cookieConsentSettingsConfig };

export interface ConsentChoice {
  essential: true;
  preferences: boolean;
  statistics: boolean;
  marketing: boolean;
  updatedAt: string;
}

const CONSENT_KEY = 'gdpr_consent_choice_v1';

function CookieConsentSlot({
  api,
  getSettings,
}: {
  api: ValdevraPluginAPI;
  getSettings: () => CookieConsentSettings;
}) {
  const cfg = getSettings();
  const [hydrated, setHydrated] = useState(false);
  const [choice, setChoice] = useState<ConsentChoice | null>(null);
  const [customizing, setCustomizing] = useState(false);
  const [prefs, setPrefs] = useState({ preferences: true, statistics: false, marketing: false });

  useEffect(() => {
    let active = true;
    void api.storage.get<ConsentChoice>(CONSENT_KEY).then((saved) => {
      if (!active) return;
      if (saved && saved.updatedAt) {
        setChoice(saved);
        setPrefs({
          preferences: Boolean(saved.preferences),
          statistics: Boolean(saved.statistics),
          marketing: Boolean(saved.marketing),
        });
      }
      setHydrated(true);
    });
    return () => {
      active = false;
    };
  }, [api]);

  const save = async (next: Omit<ConsentChoice, 'essential' | 'updatedAt'>, label: string) => {
    const rec: ConsentChoice = {
      essential: true,
      ...next,
      updatedAt: new Date().toISOString(),
    };
    setChoice(rec);
    setPrefs(next);
    setCustomizing(false);
    await api.storage.set(CONSENT_KEY, rec);
    api.ui.notify({
      title: 'Privacy preferences saved',
      description: label,
      variant: 'success',
    });
  };

  const safePolicyHref = cfg.policyHref.trim() ? api.security.sanitizeUrl(cfg.policyHref.trim()) : '';
  const isInternal = safePolicyHref.startsWith('/');

  return (
    <>
      {cfg.showFooterReopenLink && hydrated && choice ? (
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] py-1">
          <button
            type="button"
            onClick={() => setCustomizing(true)}
            className="inline-flex items-center gap-1.5 font-medium underline underline-offset-2 cursor-pointer hover:opacity-85"
            style={{ color: 'var(--valdevra-text-muted)' }}
          >
            <Shield className="h-3 w-3" aria-hidden="true" />
            Privacy &amp; Consent Settings
          </button>
          <span className="font-mono text-[10px]" style={{ color: 'var(--valdevra-text-muted)' }}>
            Saved: Essential{choice.preferences ? ' · Prefs' : ''}
            {choice.statistics ? ' · Stats' : ''}
            {choice.marketing ? ' · Marketing' : ''}
          </span>
        </div>
      ) : null}

      {hydrated && (!choice || customizing) ? (
        <div
          role="dialog"
          aria-label={cfg.bannerTitle}
          className="fixed bottom-4 left-4 right-4 sm:left-6 sm:right-auto sm:max-w-lg z-40 border p-4 shadow-2xl space-y-3 text-xs"
          style={{
            backgroundColor: 'var(--valdevra-surface)',
            borderColor: 'var(--valdevra-border)',
            color: 'var(--valdevra-text)',
            borderRadius: 'var(--valdevra-radius-card)',
          }}
        >
          <div className="flex items-start justify-between gap-2">
            <p className="font-bold text-sm flex items-center gap-1.5">
              <Shield className="h-4 w-4 shrink-0" style={{ color: 'var(--valdevra-accent)' }} aria-hidden="true" />
              {cfg.bannerTitle}
            </p>
            {choice ? (
              <button
                type="button"
                aria-label="Close privacy dialog"
                onClick={() => setCustomizing(false)}
                className="p-0.5 opacity-70 hover:opacity-100 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : null}
          </div>

          <p className="leading-relaxed" style={{ color: 'var(--valdevra-text-muted)' }}>
            {cfg.bannerMessage}{' '}
            {cfg.policyLabel.trim() && safePolicyHref && safePolicyHref !== '#' ? (
              <a
                href={safePolicyHref}
                target={isInternal ? undefined : '_blank'}
                rel={isInternal ? undefined : 'noopener noreferrer'}
                onClick={
                  isInternal
                    ? (e) => {
                        e.preventDefault();
                        navigateValdevra(safePolicyHref);
                      }
                    : undefined
                }
                className="font-semibold underline underline-offset-2"
                style={{ color: 'var(--valdevra-accent)' }}
              >
                {cfg.policyLabel}
              </a>
            ) : null}
          </p>

          {customizing && cfg.enableGranularCategories ? (
            <div className="space-y-2 border-t border-b py-2.5" style={{ borderColor: 'var(--valdevra-border)' }}>
              <label className="flex items-center justify-between gap-2 text-[11px] opacity-80">
                <span>
                  <strong>Essential</strong> · Required for cart, security &amp; locale
                </span>
                <input type="checkbox" checked disabled />
              </label>
              {(
                [
                  { key: 'preferences', title: 'Preferences', desc: 'Remember layout & theme choices' },
                  { key: 'statistics', title: 'Statistics', desc: 'Aggregated performance measurement' },
                  { key: 'marketing', title: 'Marketing', desc: 'Campaign vouchers & partner tracking' },
                ] as const
              ).map((cat) => (
                <label
                  key={cat.key}
                  className="flex items-center justify-between gap-2 text-[11px] cursor-pointer"
                >
                  <span>
                    <strong>{cat.title}</strong> · {cat.desc}
                  </span>
                  <input
                    type="checkbox"
                    checked={prefs[cat.key]}
                    onChange={(e) =>
                      setPrefs((prev) => ({ ...prev, [cat.key]: e.target.checked }))
                    }
                  />
                </label>
              ))}
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <button
              type="button"
              onClick={() =>
                void save(
                  { preferences: true, statistics: true, marketing: true },
                  'All consent categories enabled.'
                )
              }
              className="px-3.5 py-1.5 font-semibold cursor-pointer"
              style={{
                backgroundColor: 'var(--valdevra-accent)',
                color: 'var(--valdevra-accent-text)',
                borderRadius: 'var(--valdevra-radius-button)',
              }}
            >
              {cfg.acceptAllLabel}
            </button>
            <button
              type="button"
              onClick={() =>
                void save(
                  { preferences: false, statistics: false, marketing: false },
                  'Restricted to essential storage only.'
                )
              }
              className="border px-3 py-1.5 font-semibold cursor-pointer hover:opacity-85"
              style={{
                borderColor: 'var(--valdevra-border)',
                borderRadius: 'var(--valdevra-radius-button)',
              }}
            >
              {cfg.rejectLabel}
            </button>
            {cfg.enableGranularCategories ? (
              customizing ? (
                <button
                  type="button"
                  onClick={() => void save(prefs, 'Custom consent selection saved.')}
                  className="border px-3 py-1.5 font-semibold cursor-pointer hover:opacity-85"
                  style={{
                    borderColor: 'var(--valdevra-accent)',
                    color: 'var(--valdevra-accent)',
                    borderRadius: 'var(--valdevra-radius-button)',
                  }}
                >
                  Save Choices
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setCustomizing(true)}
                  className="inline-flex items-center gap-1 px-2 py-1.5 font-medium cursor-pointer hover:underline"
                  style={{ color: 'var(--valdevra-text-muted)' }}
                >
                  <SlidersHorizontal className="h-3 w-3" aria-hidden="true" />
                  Customize
                </button>
              )
            ) : null}
          </div>
        </div>
      ) : null}
    </>
  );
}

export const valdevraCookieConsentPlugin = defineValdevraPlugin<CookieConsentSettings>({
  manifest: valdevraCookieConsentManifest,
  settings: cookieConsentSettingsConfig,
  slots: (api, ctx) => [
    {
      slotName: 'frontend.footer',
      priority: 90,
      Component: function GdprFooterHost() {
        return <CookieConsentSlot api={api} getSettings={ctx.getSettings} />;
      },
    },
  ],
});

export default valdevraCookieConsentPlugin;
