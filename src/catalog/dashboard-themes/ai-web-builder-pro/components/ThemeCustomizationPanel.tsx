import React, { useState } from 'react';
import { RotateCcw, Sliders } from '@/src/valdevra/iconsReact';
import {
  AWBP_SECONDARY_ACCENT_PRESETS,
  AWBP_SURFACE_TONES,
  loadAiBuilderProPrefs,
  resetAiBuilderProPrefs,
  saveAiBuilderProPrefs,
  type AiWebBuilderProPreferences,
  type AwbpCardDensity,
  type AwbpSidebarWidth,
  type AwbpSurfaceTone,
  type AwbpTypographyPreset,
} from '../preferences';

export function ThemeCustomizationPanel() {
  const [prefs, setPrefs] = useState<AiWebBuilderProPreferences>(() => loadAiBuilderProPrefs());

  const update = (patch: Partial<AiWebBuilderProPreferences>) => {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    saveAiBuilderProPrefs(next);
  };

  return (
    <section
      aria-label="AI Web Builder Pro theme preferences"
      className="rounded-xl border p-5 space-y-5"
      style={{ backgroundColor: 'var(--dash-surface)', borderColor: 'var(--dash-border)' }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-bold" style={{ color: 'var(--dash-text)' }}>
            <Sliders className="h-4 w-4" style={{ color: 'var(--dash-accent)' }} aria-hidden="true" />
            AI Web Builder Pro Workspace Options
          </h3>
          <p className="mt-0.5 text-xs" style={{ color: 'var(--dash-text-muted)' }}>
            Scoped presentation tokens stored locally for this theme only. No API keys or secrets are stored here.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setPrefs(resetAiBuilderProPrefs())}
          className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer"
          style={{ borderColor: 'var(--dash-border-strong)', color: 'var(--dash-text)' }}
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Reset Workspace Options
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="space-y-2">
          <span className="text-xs font-semibold" style={{ color: 'var(--dash-text)' }}>
            Secondary Accent
          </span>
          <div className="flex flex-wrap gap-2">
            {AWBP_SECONDARY_ACCENT_PRESETS.map((preset) => {
              const active = prefs.secondaryAccent.toLowerCase() === preset.value.toLowerCase();
              return (
                <button
                  key={preset.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => update({ secondaryAccent: preset.value })}
                  className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer"
                  style={{
                    borderColor: active ? preset.value : 'var(--dash-border)',
                    backgroundColor: active ? `${preset.value}1f` : 'var(--dash-surface-muted)',
                    color: 'var(--dash-text)',
                  }}
                >
                  <span
                    className="h-3 w-3 rounded-sm"
                    style={{ backgroundColor: preset.value }}
                    aria-hidden="true"
                  />
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <span className="text-xs font-semibold" style={{ color: 'var(--dash-text)' }}>
            Dark Navy Surface Tone
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {(Object.keys(AWBP_SURFACE_TONES) as AwbpSurfaceTone[]).map((toneKey) => {
              const tone = AWBP_SURFACE_TONES[toneKey];
              const active = prefs.surfaceTone === toneKey;
              return (
                <button
                  key={toneKey}
                  type="button"
                  aria-pressed={active}
                  onClick={() => update({ surfaceTone: toneKey })}
                  className="flex flex-col items-start gap-2 rounded-lg border p-2.5 text-left transition-colors cursor-pointer"
                  style={{
                    borderColor: active ? 'var(--awbp-cyan-text, var(--dash-accent))' : 'var(--dash-border)',
                    backgroundColor: active ? 'var(--dash-surface-hover)' : 'var(--dash-surface-muted)',
                  }}
                >
                  <span className="flex items-center gap-1" aria-hidden="true">
                    <span className="h-4 w-4 rounded-sm border border-white/15" style={{ backgroundColor: tone.bg }} />
                    <span className="h-4 w-4 rounded-sm border border-white/15" style={{ backgroundColor: tone.surface }} />
                    <span className="h-4 w-4 rounded-sm border border-white/15" style={{ backgroundColor: tone.surfaceHover }} />
                  </span>
                  <span className="text-[11px] font-medium leading-tight" style={{ color: 'var(--dash-text)' }}>
                    {tone.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <label className="block space-y-1.5">
          <span className="text-xs font-semibold" style={{ color: 'var(--dash-text)' }}>
            Sidebar Width
          </span>
          <select
            aria-label="Sidebar width"
            value={prefs.sidebarWidth}
            onChange={(e) => update({ sidebarWidth: e.target.value as AwbpSidebarWidth })}
            className="h-9 w-full rounded-lg border px-2.5 text-xs font-medium"
            style={{
              backgroundColor: 'var(--dash-surface-muted)',
              borderColor: 'var(--dash-border-strong)',
              color: 'var(--dash-text)',
            }}
          >
            <option value="compact">Compact (224px)</option>
            <option value="standard">Standard (256px)</option>
            <option value="wide">Wide (288px)</option>
          </select>
        </label>

        <label className="block space-y-1.5">
          <span className="text-xs font-semibold" style={{ color: 'var(--dash-text)' }}>
            Card Density
          </span>
          <select
            aria-label="Card density"
            value={prefs.cardDensity}
            onChange={(e) => update({ cardDensity: e.target.value as AwbpCardDensity })}
            className="h-9 w-full rounded-lg border px-2.5 text-xs font-medium"
            style={{
              backgroundColor: 'var(--dash-surface-muted)',
              borderColor: 'var(--dash-border-strong)',
              color: 'var(--dash-text)',
            }}
          >
            <option value="compact">Compact</option>
            <option value="comfortable">Comfortable</option>
            <option value="spacious">Spacious</option>
          </select>
        </label>

        <label className="block space-y-1.5">
          <span className="text-xs font-semibold" style={{ color: 'var(--dash-text)' }}>
            Typography Preset
          </span>
          <select
            aria-label="Typography preset"
            value={prefs.typographyPreset}
            onChange={(e) => update({ typographyPreset: e.target.value as AwbpTypographyPreset })}
            className="h-9 w-full rounded-lg border px-2.5 text-xs font-medium"
            style={{
              backgroundColor: 'var(--dash-surface-muted)',
              borderColor: 'var(--dash-border-strong)',
              color: 'var(--dash-text)',
            }}
          >
            <option value="modern-grotesk">Modern Grotesk (Manrope + Plus Jakarta Sans)</option>
            <option value="technical-mono">Technical Mono (JetBrains Mono)</option>
            <option value="editorial-clean">Editorial Clean (Manrope)</option>
          </select>
        </label>

        <div className="flex flex-col justify-end gap-2">
          <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer" style={{ color: 'var(--dash-text)' }}>
            <input
              type="checkbox"
              checked={prefs.compactNav}
              onChange={(e) => update({ compactNav: e.target.checked })}
              className="h-4 w-4 rounded"
            />
            Compact navigation spacing
          </label>
          <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer" style={{ color: 'var(--dash-text)' }}>
            <input
              type="checkbox"
              checked={prefs.sidebarCollapsed}
              onChange={(e) => update({ sidebarCollapsed: e.target.checked })}
              className="h-4 w-4 rounded"
            />
            Collapse desktop sidebar to icon rail
          </label>
        </div>
      </div>
    </section>
  );
}
