import React, { useEffect, useState } from 'react';
import type { ValdevraPluginAPI } from '@cmsvaldevra/sdk';
import { Check, Eye, Loader2, RotateCcw, Save, X } from '@/src/valdevra/iconsReact';
import { cx } from '@/src/valdevra/classes';
import {
  DEFAULT_LOADING_PAGE_SETTINGS,
  MATTE_COLOR_PRESETS,
  SPINNER_PRESETS,
  type LoadingPageSettings,
} from '../settings';
import {
  normalizeLoadingPageSettings,
  syncLoadingPageRuntime,
  useLoadingPageState,
} from '../runtime';
import { MatteSpinner, ValdevraLoadingPage } from './LoadingSpinner';

type SettingsTab = 'style' | 'text' | 'backdrop' | 'surfaces';
type PreviewBg = 'transparent-light' | 'transparent-dark' | 'white' | 'slate';

export function LoadingPageView({
  api,
  getSettings,
}: {
  api: ValdevraPluginAPI;
  getSettings: () => LoadingPageSettings;
}) {
  const runtimeState = useLoadingPageState();
  const [draft, setDraft] = useState<LoadingPageSettings>(() =>
    normalizeLoadingPageSettings(getSettings())
  );
  const [activeTab, setActiveTab] = useState<SettingsTab>('style');
  const [previewBg, setPreviewBg] = useState<PreviewBg>('transparent-light');
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [fullscreenPreview, setFullscreenPreview] = useState(false);

  useEffect(() => {
    if (!fullscreenPreview) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFullscreenPreview(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fullscreenPreview]);

  const patch = <K extends keyof LoadingPageSettings>(key: K, value: LoadingPageSettings[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
    setSavedNotice(false);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const normalized = normalizeLoadingPageSettings(draft);
      await api.settings.update(normalized as unknown as Record<string, unknown>);
      syncLoadingPageRuntime({
        active: runtimeState.active,
        settings: normalized,
      });
      setDraft(normalized);
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 2500);
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    setDraft({ ...DEFAULT_LOADING_PAGE_SETTINGS });
    setSavedNotice(false);
  };

  const previewStageClass =
    previewBg === 'transparent-dark'
      ? 'bg-slate-900 border-slate-800'
      : previewBg === 'white'
        ? 'bg-white border-slate-200'
        : previewBg === 'slate'
          ? 'bg-slate-100 border-slate-200'
          : 'border-slate-200 bg-[repeating-conic-gradient(#f1f5f9_0%_25%,#ffffff_0%_50%)] bg-[length:16px_16px]';

  return (
    <div className="space-y-5 min-w-0">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 pb-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <Loader2 className="h-5 w-5 text-slate-700 shrink-0" aria-hidden="true" />
            <h1 className="text-xl font-bold text-slate-900">Loading Page</h1>
            <span
              className={cx(
                'inline-flex items-center rounded px-2 py-0.5 text-[11px] font-medium border whitespace-nowrap',
                draft.enabled && runtimeState.active
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-slate-100 text-slate-600 border-slate-200'
              )}
            >
              {draft.enabled && runtimeState.active ? 'Active Native Loader' : 'Disabled'}
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Controls every native loading screen across boot, admin views, and storefront.
            Deactivating this plugin disables loading screens completely.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap sm:flex-nowrap">
          <button
            type="button"
            onClick={() => setFullscreenPreview(true)}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <Eye className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            Preview Fullscreen
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            Reset
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap"
          >
            {savedNotice ? (
              <>
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                Saved
              </>
            ) : (
              <>
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                {saving ? 'Saving…' : 'Save Settings'}
              </>
            )}
          </button>
        </div>
      </header>

      {/* Live Preview Stage */}
      <section className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 px-4 py-2.5 bg-slate-50">
          <div className="flex items-center gap-x-3 gap-y-1 flex-wrap">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-600 whitespace-nowrap">
              Live Preview
            </h2>
            <span className="text-xs font-mono text-slate-500">
              {draft.spinnerStyle} · {draft.sizePx}px · {draft.color} · {draft.trackMode}
            </span>
          </div>
          <div className="flex items-center gap-1">
            {(
              [
                { id: 'transparent-light', label: 'Transparent' },
                { id: 'white', label: 'White' },
                { id: 'slate', label: 'Slate' },
                { id: 'transparent-dark', label: 'Dark' },
              ] as const
            ).map((bg) => (
              <button
                key={bg.id}
                type="button"
                onClick={() => setPreviewBg(bg.id)}
                className={cx(
                  'rounded px-2 py-1 text-[11px] font-medium border transition-colors',
                  previewBg === bg.id
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                )}
              >
                {bg.label}
              </button>
            ))}
          </div>
        </div>
        <div className={cx('min-h-[168px] flex items-center justify-center border-t-0', previewStageClass)}>
          {draft.enabled ? (
            <ValdevraLoadingPage
              scope="workspace"
              settingsOverride={draft}
              forceShow
              className="py-8"
            />
          ) : (
            <p className="text-xs text-slate-500">
              Loading screens are turned off — pages render directly without a loader.
            </p>
          )}
        </div>
      </section>

      {/* Master Enable Toggle */}
      <section className="rounded-lg border border-slate-200 bg-white px-4 py-3.5 flex items-center justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-slate-900">Enable Native Loading Page</p>
          <p className="text-xs text-slate-500">
            Turn off to suppress all native loading spinners and text screens without uninstalling the plugin.
          </p>
        </div>
        <input
          type="checkbox"
          aria-label="Enable Native Loading Page"
          checked={draft.enabled}
          onChange={(e) => patch('enabled', e.target.checked)}
          className="h-4 w-4 accent-slate-900 cursor-pointer shrink-0"
        />
      </section>

      {/* Settings Tabs */}
      <div className="flex items-center gap-1 border-b border-slate-200 overflow-x-auto">
        {(
          [
            { id: 'style', label: 'Spinner & Matte Color' },
            { id: 'text', label: 'Text & Messages' },
            { id: 'backdrop', label: 'Backdrop & Timing' },
            { id: 'surfaces', label: 'Where to Apply' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={cx(
              'px-3.5 py-2 text-xs font-semibold whitespace-nowrap border-b-2 transition-colors',
              activeTab === tab.id
                ? 'border-slate-900 text-slate-900'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab 1: Spinner Styles & Matte Color */}
      {activeTab === 'style' && (
        <div className="space-y-5">
          <section className="space-y-2.5">
            <h2 className="text-sm font-semibold text-slate-900">Choose Spinning Circle Style</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {SPINNER_PRESETS.map((preset) => {
                const selected = draft.spinnerStyle === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      patch('spinnerStyle', preset.id);
                      patch('strokeWidth', preset.defaultStroke);
                    }}
                    className={cx(
                      'rounded-lg border p-4 text-left transition-all flex flex-col gap-3',
                      selected
                        ? 'border-slate-900 bg-slate-50 ring-1 ring-slate-900'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    )}
                  >
                    <div className="h-12 flex items-center justify-center rounded-md bg-[repeating-conic-gradient(#f8fafc_0%_25%,#ffffff_0%_50%)] bg-[length:12px_12px] border border-slate-100">
                      <MatteSpinner
                        styleId={preset.id}
                        sizePx={26}
                        strokeWidth={preset.defaultStroke}
                        color={draft.color}
                        trackMode={draft.trackMode}
                        trackOpacity={draft.trackOpacity}
                        speedMs={draft.speedMs}
                      />
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-slate-900">{preset.name}</p>
                      <p className="mt-0.5 text-[11px] text-slate-500 leading-snug">
                        {preset.description}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="rounded-lg border border-slate-200 bg-white p-4 grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="space-y-4">
              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <label htmlFor="lp-size" className="font-medium text-slate-700">
                    Circle Size
                  </label>
                  <span className="font-mono text-slate-500">{draft.sizePx}px</span>
                </div>
                <input
                  id="lp-size"
                  type="range"
                  min={14}
                  max={96}
                  step={1}
                  value={draft.sizePx}
                  onChange={(e) => patch('sizePx', Number(e.target.value))}
                  className="w-full accent-slate-900"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <label htmlFor="lp-stroke" className="font-medium text-slate-700">
                    Stroke Thickness
                  </label>
                  <span className="font-mono text-slate-500">{draft.strokeWidth}px</span>
                </div>
                <input
                  id="lp-stroke"
                  type="range"
                  min={1.5}
                  max={8}
                  step={0.25}
                  value={draft.strokeWidth}
                  onChange={(e) => patch('strokeWidth', Number(e.target.value))}
                  className="w-full accent-slate-900"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <label htmlFor="lp-speed" className="font-medium text-slate-700">
                    Rotation Speed
                  </label>
                  <span className="font-mono text-slate-500">{draft.speedMs}ms / turn</span>
                </div>
                <input
                  id="lp-speed"
                  type="range"
                  min={350}
                  max={2400}
                  step={50}
                  value={draft.speedMs}
                  onChange={(e) => patch('speedMs', Number(e.target.value))}
                  className="w-full accent-slate-900"
                />
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-2">
                  Matte Color
                </label>
                <div className="flex flex-wrap gap-2 mb-2.5">
                  {MATTE_COLOR_PRESETS.map((preset) => (
                    <button
                      key={preset.hex}
                      type="button"
                      title={preset.name}
                      onClick={() => patch('color', preset.hex)}
                      className={cx(
                        'h-7 w-7 rounded-full border-2 transition-transform',
                        draft.color.toLowerCase() === preset.hex.toLowerCase()
                          ? 'border-slate-900 scale-110'
                          : 'border-white ring-1 ring-slate-300'
                      )}
                      style={{ backgroundColor: preset.hex }}
                      aria-label={preset.name}
                    />
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    aria-label="Custom matte color"
                    value={draft.color}
                    onChange={(e) => patch('color', e.target.value)}
                    className="h-8 w-10 rounded border border-slate-300 bg-white cursor-pointer"
                  />
                  <input
                    type="text"
                    value={draft.color}
                    onChange={(e) => patch('color', e.target.value)}
                    className="w-28 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-mono text-slate-800"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="lp-track-mode" className="block text-xs font-medium text-slate-700 mb-1">
                    Track Ring
                  </label>
                  <select
                    id="lp-track-mode"
                    value={draft.trackMode}
                    onChange={(e) => {
                      const next = e.target.value as LoadingPageSettings['trackMode'];
                      patch('trackMode', next);
                      if (next === 'transparent') patch('trackOpacity', 0);
                      else if (draft.trackOpacity === 0) patch('trackOpacity', 0.18);
                    }}
                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800"
                  >
                    <option value="transparent">Transparent</option>
                    <option value="subtle">Subtle Neutral</option>
                    <option value="tinted">Tinted Matte</option>
                  </select>
                </div>
                <div>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <label htmlFor="lp-track-op" className="font-medium text-slate-700">
                      Track Opacity
                    </label>
                    <span className="font-mono text-slate-500">
                      {Math.round(draft.trackOpacity * 100)}%
                    </span>
                  </div>
                  <input
                    id="lp-track-op"
                    type="range"
                    min={0}
                    max={0.4}
                    step={0.02}
                    disabled={draft.trackMode === 'transparent'}
                    value={draft.trackOpacity}
                    onChange={(e) => patch('trackOpacity', Number(e.target.value))}
                    className="w-full accent-slate-900 disabled:opacity-40"
                  />
                </div>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* Tab 2: Text & Messages */}
      {activeTab === 'text' && (
        <section className="rounded-lg border border-slate-200 bg-white p-4 space-y-5">
          <div className="flex items-center justify-between gap-4 pb-3 border-b border-slate-100">
            <div>
              <p className="text-sm font-semibold text-slate-900">Show Loading Text</p>
              <p className="text-xs text-slate-500">
                Off by default so only the clean matte spinning circle appears.
              </p>
            </div>
            <input
              type="checkbox"
              aria-label="Show Loading Text"
              checked={draft.showText}
              onChange={(e) => patch('showText', e.target.checked)}
              className="h-4 w-4 accent-slate-900 cursor-pointer"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Default Label</label>
              <input
                type="text"
                value={draft.loadingText}
                onChange={(e) => patch('loadingText', e.target.value)}
                className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs text-slate-800"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Subtitle (optional)</label>
              <input
                type="text"
                value={draft.subtitleText}
                onChange={(e) => patch('subtitleText', e.target.value)}
                placeholder="e.g. Preparing workspace…"
                className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs text-slate-800"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Text Position</label>
              <select
                value={draft.textPosition}
                onChange={(e) =>
                  patch('textPosition', e.target.value as LoadingPageSettings['textPosition'])
                }
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800"
              >
                <option value="bottom">Below circle</option>
                <option value="right">Right of circle</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Text Size</label>
                <select
                  value={draft.textSize}
                  onChange={(e) =>
                    patch('textSize', e.target.value as LoadingPageSettings['textSize'])
                  }
                  className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800"
                >
                  <option value="xs">Small (12px)</option>
                  <option value="sm">Medium (14px)</option>
                  <option value="base">Large (16px)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Text Color</label>
                <input
                  type="color"
                  value={draft.textColor}
                  onChange={(e) => patch('textColor', e.target.value)}
                  className="h-8 w-full rounded border border-slate-300 bg-white cursor-pointer"
                />
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Native Surface Messages (Moved Into This Plugin)
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {(
                [
                  { key: 'overrideBootText', label: 'Microkernel Boot' },
                  { key: 'overrideAdminStudioText', label: 'Admin Studio Load' },
                  { key: 'overrideWorkspaceText', label: 'Admin Workspace View' },
                  { key: 'overrideFrontendText', label: 'Frontend Site Load' },
                  { key: 'overrideHydrationText', label: 'SSR Hydration' },
                ] as const
              ).map((field) => (
                <div key={field.key}>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {field.label}
                  </label>
                  <input
                    type="text"
                    value={draft[field.key]}
                    onChange={(e) => patch(field.key, e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs text-slate-800"
                  />
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Tab 3: Backdrop & Timing */}
      {activeTab === 'backdrop' && (
        <section className="rounded-lg border border-slate-200 bg-white p-4 grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="space-y-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Backdrop Surface
            </h3>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Backdrop Mode</label>
              <select
                value={draft.backdropMode}
                onChange={(e) => {
                  const next = e.target.value as LoadingPageSettings['backdropMode'];
                  patch('backdropMode', next);
                  if (next === 'transparent') patch('backdropOpacity', 0);
                  else if (next === 'solid' && draft.backdropOpacity < 0.85) patch('backdropOpacity', 1);
                  else if (draft.backdropOpacity === 0) patch('backdropOpacity', 0.45);
                }}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800"
              >
                <option value="transparent">Transparent</option>
                <option value="subtle">Subtle Tint</option>
                <option value="blur">Frosted Blur</option>
                <option value="solid">Solid Fill</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Backdrop Color</label>
                <input
                  type="color"
                  disabled={draft.backdropMode === 'transparent'}
                  value={draft.backdropColor}
                  onChange={(e) => patch('backdropColor', e.target.value)}
                  className="h-8 w-full rounded border border-slate-300 bg-white disabled:opacity-40 cursor-pointer"
                />
              </div>
              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <label className="font-medium text-slate-700">Opacity</label>
                  <span className="font-mono text-slate-500">
                    {Math.round(draft.backdropOpacity * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  disabled={draft.backdropMode === 'transparent'}
                  value={draft.backdropOpacity}
                  onChange={(e) => patch('backdropOpacity', Number(e.target.value))}
                  className="w-full accent-slate-900 disabled:opacity-40"
                />
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Timing & Accessibility
            </h3>
            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <label className="font-medium text-slate-700">Show Delay</label>
                <span className="font-mono text-slate-500">{draft.delayMs}ms</span>
              </div>
              <input
                type="range"
                min={0}
                max={1000}
                step={25}
                value={draft.delayMs}
                onChange={(e) => patch('delayMs', Number(e.target.value))}
                className="w-full accent-slate-900"
              />
            </div>
            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <label className="font-medium text-slate-700">Fade Duration</label>
                <span className="font-mono text-slate-500">{draft.fadeDurationMs}ms</span>
              </div>
              <input
                type="range"
                min={0}
                max={600}
                step={25}
                value={draft.fadeDurationMs}
                onChange={(e) => patch('fadeDurationMs', Number(e.target.value))}
                className="w-full accent-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">ARIA Label</label>
              <input
                type="text"
                value={draft.ariaLabel}
                onChange={(e) => patch('ariaLabel', e.target.value)}
                className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs text-slate-800"
              />
            </div>
            <label className="flex items-center justify-between text-xs text-slate-700 pt-1">
              <span>Respect prefers-reduced-motion</span>
              <input
                type="checkbox"
                checked={draft.respectReducedMotion}
                onChange={(e) => patch('respectReducedMotion', e.target.checked)}
                className="h-4 w-4 accent-slate-900 cursor-pointer"
              />
            </label>
          </div>
        </section>
      )}

      {/* Tab 4: Where to Apply */}
      {activeTab === 'surfaces' && (
        <section className="rounded-lg border border-slate-200 bg-white divide-y divide-slate-100">
          {(
            [
              {
                key: 'applyToInitialBoot',
                title: 'Pre-React Initial Boot',
                desc: 'Renders the matte transparent circle inside index.html before JavaScript mounts.',
              },
              {
                key: 'applyToKernelBoot',
                title: 'Microkernel Boot',
                desc: 'Replaces the native "Booting ValdevraCMS Pro Microkernel..." screen.',
              },
              {
                key: 'applyToAdminStudio',
                title: 'Admin Studio Load',
                desc: 'Replaces the native "Loading ValdevraCMS Admin Studio..." fallback.',
              },
              {
                key: 'applyToAdminRoutes',
                title: 'Admin Workspace Views',
                desc: 'Replaces the native "Loading workspace view..." Suspense fallback.',
              },
              {
                key: 'applyToFrontend',
                title: 'Frontend Storefront & Hydration',
                desc: 'Replaces "Loading Valdevra Site..." and "Hydrating Valdevra.js runtime...".',
              },
              {
                key: 'applyToInlineViews',
                title: 'Inline Widgets & Panels',
                desc: 'Controls compact loading indicators inside plugin panels and tables.',
              },
            ] as const
          ).map((item) => (
            <label
              key={item.key}
              className="flex items-center justify-between gap-4 px-4 py-3.5 cursor-pointer hover:bg-slate-50"
            >
              <div>
                <p className="text-sm font-medium text-slate-900">{item.title}</p>
                <p className="text-xs text-slate-500">{item.desc}</p>
              </div>
              <input
                type="checkbox"
                checked={draft[item.key]}
                onChange={(e) => patch(item.key, e.target.checked)}
                className="h-4 w-4 accent-slate-900 shrink-0"
              />
            </label>
          ))}
        </section>
      )}

      {/* Fullscreen Preview Overlay */}
      {fullscreenPreview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center"
          onClick={() => setFullscreenPreview(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Fullscreen loading page preview"
        >
          <ValdevraLoadingPage
            scope="boot"
            settingsOverride={draft}
            forceShow
            fullScreen
          />
          <button
            type="button"
            onClick={() => setFullscreenPreview(false)}
            className="fixed top-4 right-4 z-[60] inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white/95 px-3 py-1.5 text-xs font-medium text-slate-800 shadow-sm hover:bg-slate-50"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            Close Preview (Esc)
          </button>
        </div>
      )}
    </div>
  );
}
