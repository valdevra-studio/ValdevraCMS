import React, { useEffect, useState } from 'react';
import { Lock, Mail, Wrench } from '@/src/valdevra/iconsReact';
import { defineValdevraPlugin, navigateValdevra } from '@cmsvaldevra/sdk';
import { resolveScopedDashboardPath } from '@/src/valdevra/navigationScope';
import { valdevraMaintenanceModeManifest } from './manifest';
import { maintenanceModeSettingsConfig, type MaintenanceModeSettings } from './settings';

export { valdevraMaintenanceModeManifest, maintenanceModeSettingsConfig };

const PREVIEW_EVENT = 'valdevra:preview-maintenance';

function MaintenanceOverlaySlot({
  getSettings,
}: {
  getSettings: () => MaintenanceModeSettings;
}) {
  const cfg = getSettings();
  const [previewOpen, setPreviewOpen] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onPreview = () => {
      setDismissed(false);
      setPreviewOpen(true);
    };
    window.addEventListener(PREVIEW_EVENT, onPreview);
    return () => window.removeEventListener(PREVIEW_EVENT, onPreview);
  }, []);

  const visible = (cfg.maintenanceActive && !dismissed) || previewOpen;
  if (!visible) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={cfg.headline}
      className="fixed inset-0 z-50 flex items-center justify-center p-6"
      style={{
        backgroundColor: 'var(--valdevra-bg)',
        color: 'var(--valdevra-text)',
      }}
    >
      <div
        className="w-full max-w-lg border p-7 sm:p-9 text-center space-y-5 shadow-2xl"
        style={{
          backgroundColor: 'var(--valdevra-surface)',
          borderColor: 'var(--valdevra-border)',
          borderRadius: 'var(--valdevra-radius-card)',
        }}
      >
        <div
          className="mx-auto flex h-12 w-12 items-center justify-center border"
          style={{
            backgroundColor: 'var(--valdevra-surface-muted)',
            borderColor: 'var(--valdevra-border)',
            color: 'var(--valdevra-accent)',
            borderRadius: 'var(--valdevra-radius-button)',
          }}
        >
          <Wrench className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="space-y-2">
          <p
            className="font-mono text-[11px] font-bold uppercase tracking-widest"
            style={{ color: 'var(--valdevra-accent)' }}
          >
            {previewOpen && !cfg.maintenanceActive ? 'Standby Preview' : 'Maintenance Mode'}
          </p>
          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">{cfg.headline}</h2>
          <p className="text-sm leading-relaxed" style={{ color: 'var(--valdevra-text-muted)' }}>
            {cfg.message}
          </p>
        </div>

        {cfg.etaLabel.trim() ? (
          <p
            className="font-mono text-xs border-t border-b py-2.5"
            style={{
              borderColor: 'var(--valdevra-border)',
              color: 'var(--valdevra-text-muted)',
            }}
          >
            {cfg.etaLabel}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center justify-center gap-3 text-xs">
          <a
            href={`mailto:${cfg.contactEmail}`}
            className="inline-flex items-center gap-1.5 px-4 py-2 font-semibold"
            style={{
              backgroundColor: 'var(--valdevra-accent)',
              color: 'var(--valdevra-accent-text)',
              borderRadius: 'var(--valdevra-radius-button)',
            }}
          >
            <Mail className="h-3.5 w-3.5" aria-hidden="true" />
            {cfg.contactEmail}
          </a>
          {cfg.showAdminLoginLink ? (
            <button
              type="button"
              onClick={() => {
                setPreviewOpen(false);
                navigateValdevra(resolveScopedDashboardPath());
              }}
              className="inline-flex items-center gap-1.5 border px-4 py-2 font-semibold cursor-pointer"
              style={{
                borderColor: 'var(--valdevra-border)',
                borderRadius: 'var(--valdevra-radius-button)',
              }}
            >
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              Admin Studio
            </button>
          ) : null}
          {previewOpen || cfg.allowPreviewDismiss ? (
            <button
              type="button"
              onClick={() => {
                setPreviewOpen(false);
                setDismissed(true);
              }}
              className="px-2 py-2 font-medium underline cursor-pointer"
              style={{ color: 'var(--valdevra-text-muted)' }}
            >
              {previewOpen ? 'Exit Preview' : 'Preview Site'}
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export const valdevraMaintenanceModePlugin = defineValdevraPlugin<MaintenanceModeSettings>({
  manifest: valdevraMaintenanceModeManifest,
  settings: maintenanceModeSettingsConfig,
  slots: (_api, ctx) => [
    {
      slotName: 'frontend.header',
      priority: 1,
      Component: function MaintenanceOverlayHost() {
        return <MaintenanceOverlaySlot getSettings={ctx.getSettings} />;
      },
    },
  ],
  commands: () => [
    {
      id: 'maintenance-preview-screen',
      label: 'Site Utilities: Preview Maintenance Screen',
      action: () => {
        if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(PREVIEW_EVENT));
      },
    },
  ],
});

export default valdevraMaintenanceModePlugin;
