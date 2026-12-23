import React, { useEffect, useState } from 'react';
import { Accessibility, RotateCcw, X } from '@/src/valdevra/iconsReact';
import { defineValdevraPlugin, type ValdevraPluginAPI } from '@cmsvaldevra/sdk';
import { valdevraAccessibilityKitManifest } from './manifest';
import { accessibilityKitSettingsConfig, type AccessibilityKitSettings } from './settings';

export { valdevraAccessibilityKitManifest, accessibilityKitSettingsConfig };

interface A11yPrefs {
  scale: 100 | 112 | 125;
  underlineLinks: boolean;
  readableSpacing: boolean;
  highContrast: boolean;
}

const DEFAULT_PREFS: A11yPrefs = {
  scale: 100,
  underlineLinks: false,
  readableSpacing: false,
  highContrast: false,
};

const A11Y_KEY = 'a11y_visitor_prefs_v1';

function applyPrefsToRoot(prefs: A11yPrefs) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.style.fontSize = prefs.scale === 100 ? '' : `${prefs.scale}%`;
  root.style.filter = prefs.highContrast ? 'contrast(1.18)' : '';
  root.style.letterSpacing = prefs.readableSpacing ? '0.025em' : '';
  root.dataset.valdevraUnderlineLinks = prefs.underlineLinks ? '1' : '0';
}

function AccessibilityToolbarSlot({
  api,
  getSettings,
}: {
  api: ValdevraPluginAPI;
  getSettings: () => AccessibilityKitSettings;
}) {
  const cfg = getSettings();
  const [open, setOpen] = useState(false);
  const [prefs, setPrefs] = useState<A11yPrefs>(DEFAULT_PREFS);

  useEffect(() => {
    let active = true;
    void api.storage.get<A11yPrefs>(A11Y_KEY).then((saved) => {
      if (!active || !saved) return;
      const merged: A11yPrefs = {
        scale: saved.scale === 112 || saved.scale === 125 ? saved.scale : 100,
        underlineLinks: Boolean(saved.underlineLinks),
        readableSpacing: Boolean(saved.readableSpacing),
        highContrast: Boolean(saved.highContrast),
      };
      setPrefs(merged);
      applyPrefsToRoot(merged);
    });
    return () => {
      active = false;
    };
  }, [api]);

  const update = async (next: A11yPrefs) => {
    setPrefs(next);
    applyPrefsToRoot(next);
    await api.storage.set(A11Y_KEY, next);
  };

  const reset = () => void update(DEFAULT_PREFS);

  const wrapperClass =
    cfg.placement === 'floating-left'
      ? 'fixed bottom-16 left-4 z-30'
      : cfg.placement === 'floating-right'
        ? 'fixed bottom-16 right-4 z-30'
        : 'relative inline-block py-1';

  return (
    <div className={wrapperClass}>
      {prefs.underlineLinks ? (
        <style>{`html[data-valdevra-underline-links="1"] main a { text-decoration: underline !important; text-underline-offset: 3px; }`}</style>
      ) : null}

      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="inline-flex items-center gap-1.5 border px-3 py-1.5 text-xs font-semibold cursor-pointer hover:opacity-85"
        style={{
          backgroundColor: 'var(--valdevra-surface)',
          borderColor: 'var(--valdevra-border)',
          color: 'var(--valdevra-text)',
          borderRadius: 'var(--valdevra-radius-button)',
        }}
      >
        <Accessibility className="h-3.5 w-3.5" style={{ color: 'var(--valdevra-accent)' }} aria-hidden="true" />
        {cfg.buttonLabel}
      </button>

      {open ? (
        <div
          role="dialog"
          aria-label="Accessibility preferences"
          className="fixed bottom-16 left-4 sm:left-6 z-50 w-72 border p-4 shadow-2xl space-y-3 text-xs"
          style={{
            backgroundColor: 'var(--valdevra-surface)',
            borderColor: 'var(--valdevra-border)',
            color: 'var(--valdevra-text)',
            borderRadius: 'var(--valdevra-radius-card)',
          }}
        >
          <div className="flex items-center justify-between border-b pb-2" style={{ borderColor: 'var(--valdevra-border)' }}>
            <span className="font-bold flex items-center gap-1.5">
              <Accessibility className="h-4 w-4" style={{ color: 'var(--valdevra-accent)' }} aria-hidden="true" />
              Reading &amp; Display
            </span>
            <button
              type="button"
              aria-label="Close accessibility menu"
              onClick={() => setOpen(false)}
              className="p-0.5 opacity-70 hover:opacity-100 cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {cfg.enableTextScale ? (
            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold" style={{ color: 'var(--valdevra-text-muted)' }}>
                Text Size
              </p>
              <div className="grid grid-cols-3 gap-1.5 font-mono tabular-nums">
                {([100, 112, 125] as const).map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    aria-pressed={prefs.scale === pct}
                    onClick={() => void update({ ...prefs, scale: pct })}
                    className="border py-1.5 text-xs font-semibold cursor-pointer"
                    style={{
                      backgroundColor: prefs.scale === pct ? 'var(--valdevra-accent)' : 'var(--valdevra-bg)',
                      color: prefs.scale === pct ? 'var(--valdevra-accent-text)' : 'var(--valdevra-text)',
                      borderColor: prefs.scale === pct ? 'var(--valdevra-accent)' : 'var(--valdevra-border)',
                      borderRadius: 'var(--valdevra-radius-button)',
                    }}
                  >
                    {pct}%
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          <div className="space-y-2">
            {cfg.enableHighContrast ? (
              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <span>Boost Contrast</span>
                <input
                  type="checkbox"
                  checked={prefs.highContrast}
                  onChange={(e) => void update({ ...prefs, highContrast: e.target.checked })}
                />
              </label>
            ) : null}
            {cfg.enableReadableSpacing ? (
              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <span>Wider Letter Spacing</span>
                <input
                  type="checkbox"
                  checked={prefs.readableSpacing}
                  onChange={(e) => void update({ ...prefs, readableSpacing: e.target.checked })}
                />
              </label>
            ) : null}
            {cfg.enableUnderlineLinks ? (
              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <span>Underline All Links</span>
                <input
                  type="checkbox"
                  checked={prefs.underlineLinks}
                  onChange={(e) => void update({ ...prefs, underlineLinks: e.target.checked })}
                />
              </label>
            ) : null}
          </div>

          <button
            type="button"
            onClick={reset}
            className="w-full inline-flex items-center justify-center gap-1.5 border py-1.5 text-[11px] font-semibold cursor-pointer hover:opacity-85"
            style={{
              borderColor: 'var(--valdevra-border)',
              borderRadius: 'var(--valdevra-radius-button)',
            }}
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            Reset Display Settings
          </button>
        </div>
      ) : null}
    </div>
  );
}

export const valdevraAccessibilityKitPlugin = defineValdevraPlugin<AccessibilityKitSettings>({
  manifest: valdevraAccessibilityKitManifest,
  settings: accessibilityKitSettingsConfig,
  slots: (api, ctx) => [
    {
      slotName: 'frontend.footer',
      priority: 92,
      Component: function AccessibilityFooterHost() {
        return <AccessibilityToolbarSlot api={api} getSettings={ctx.getSettings} />;
      },
    },
  ],
});

export default valdevraAccessibilityKitPlugin;
