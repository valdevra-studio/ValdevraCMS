import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Plug,
  Sparkles,
  Wand2,
} from '@/src/valdevra/iconsReact';
import type { ValdevraTheme } from '@cmsvaldevra/sdk';
import {
  getThemePresets,
  resolvePresetPluginStatus,
  type ThemePreset,
} from '@/src/catalog/themeRecipes';
import { SOCIAL_LAYOUT_TEMPLATES } from '@/src/themes/valdevra-social-network/presets';
import { SocialTemplateWireframe } from '@/src/themes/valdevra-social-network/components/SocialTemplateWireframe';
import { useValdevraStore } from '@/src/core/store';

interface ThemePresetsPanelProps {
  theme: ValdevraTheme;
  values: Record<string, unknown>;
  canManage: boolean;
  onApplyCustomizer: (
    nextValues: Record<string, unknown>,
    message?: { title: string; description?: string }
  ) => Promise<unknown> | void;
  onJumpToSection: (sectionId: string) => void;
}

function doesPresetMatchValues(
  preset: ThemePreset,
  values: Record<string, unknown>
): boolean {
  const entries = Object.entries(preset.themeCustomizer);
  if (entries.length === 0) return false;
  let matched = 0;
  for (const [k, v] of entries) {
    if (values[k] === v) matched += 1;
  }
  return matched === entries.length;
}

export function ThemePresetsPanel({
  theme,
  values,
  canManage,
  onApplyCustomizer,
  onJumpToSection,
}: ThemePresetsPanelProps) {
  const { kernel, snapshot } = useValdevraStore();
  const [busyPresetId, setBusyPresetId] = useState<string | null>(null);
  const [activePresetId, setActivePresetId] = useState<string | null>(null);

  const presets = useMemo(() => getThemePresets(theme.manifest.id), [theme.manifest.id]);
  const pluginNameMap = useMemo(() => {
    const map = new Map<string, string>();
    if (!kernel) return map;
    for (const entry of kernel.getPluginCatalog()) {
      map.set(entry.id, entry.plugin.manifest.name);
    }
    return map;
  }, [kernel]);

  if (presets.length === 0) return null;

  const enabledPlugins = snapshot?.enabledPlugins ?? [];
  const linkedPlugins = snapshot?.themeLinkedPlugins?.[theme.manifest.id] ?? [];
  const defaultVals = (theme.customizerDefaults ?? {}) as Record<string, unknown>;

  const applyLayoutOnly = async (preset: ThemePreset) => {
    if (!canManage) return;
    setBusyPresetId(`${preset.id}:layout`);
    try {
      const merged = {
        ...defaultVals,
        ...values,
        ...preset.themeCustomizer,
      };
      await onApplyCustomizer(merged, {
        title: `Applied "${preset.name}" layout`,
        description:
          preset.requiredPlugins.length > 0
            ? `Visual preset updated. ${preset.requiredPlugins.length} companion ${preset.requiredPlugins.length === 1 ? 'plugin is' : 'plugins are'} listed below.`
            : 'Visual preset updated with zero extra plugins needed.',
      });
      setActivePresetId(preset.id);
    } finally {
      setBusyPresetId(null);
    }
  };

  const applyFullPreset = async (preset: ThemePreset, missingIds: string[]) => {
    if (!canManage) return;
    setBusyPresetId(`${preset.id}:full`);
    try {
      if (kernel && missingIds.length > 0) {
        await kernel.installRecommendedPluginsForTheme(theme.manifest.id, missingIds);
      }
      if (kernel && preset.pluginSettings && Object.keys(preset.pluginSettings).length > 0) {
        await kernel.applyThemeDemoConfig(
          theme.manifest.id,
          preset.themeCustomizer,
          preset.pluginSettings
        );
      } else {
        await onApplyCustomizer(
          {
            ...defaultVals,
            ...values,
            ...preset.themeCustomizer,
          },
          {
            title: `Applied "${preset.name}" preset`,
            description:
              preset.requiredPlugins.length > 0
                ? `Layout updated with ${preset.requiredPlugins.length} linked ${preset.requiredPlugins.length === 1 ? 'plugin' : 'plugins'}.`
                : 'Layout updated with zero extra plugins required.',
          }
        );
      }
      setActivePresetId(preset.id);
    } finally {
      setBusyPresetId(null);
    }
  };

  const isSocialTheme = theme.manifest.id === 'valdevra-social-network';
  const currentLayoutTemplate =
    typeof values.layoutTemplate === 'string' ? values.layoutTemplate : 'classic-commons';
  const displayPresets = isSocialTheme
    ? presets.filter((p) => !p.id.startsWith('template-'))
    : presets;

  return (
    <div className="space-y-6" data-testid="theme-presets-panel">
      {isSocialTheme ? (
        <section className="space-y-3" data-testid="social-layout-templates-panel">
          <div>
            <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-slate-700" aria-hidden="true" />
              Layout Templates ({SOCIAL_LAYOUT_TEMPLATES.length})
            </h4>
            <p className="mt-0.5 text-[11px] text-slate-500 leading-relaxed">
              Switch the entire structural architecture of the social network — navigation chrome, grid columns, hero framing, and post cards — while keeping your palette and data intact.
            </p>
          </div>
          <div className="space-y-2.5">
            {SOCIAL_LAYOUT_TEMPLATES.map((tpl) => {
              const selected = currentLayoutTemplate === tpl.id;
              const isBusy = busyPresetId === `tpl:${tpl.id}`;
              return (
                <div
                  key={tpl.id}
                  className={`rounded-lg border p-3.5 transition-colors grid grid-cols-1 sm:grid-cols-[180px_minmax(0,1fr)_auto] gap-3.5 items-center ${
                    selected
                      ? 'border-slate-900 bg-slate-50/80'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <SocialTemplateWireframe
                    templateId={tpl.id}
                    accentHex={typeof values.accentColor === 'string' ? values.accentColor : '#0F52BA'}
                    active={selected}
                    className="text-slate-700"
                  />
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h5 className="text-xs font-bold text-slate-900">{tpl.name}</h5>
                      {selected ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700">
                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                          Active Template
                        </span>
                      ) : null}
                    </div>
                    <p className="text-[11px] font-medium text-slate-600">
                      {tpl.structureLabel}
                    </p>
                    <p className="text-[11px] text-slate-500 leading-snug">{tpl.description}</p>
                    <p className="text-[10px] text-slate-400">Best for: {tpl.bestFor}</p>
                  </div>
                  <button
                    type="button"
                    disabled={!canManage || busyPresetId !== null}
                    onClick={async () => {
                      if (!canManage) return;
                      setBusyPresetId(`tpl:${tpl.id}`);
                      try {
                        await onApplyCustomizer(
                          {
                            ...defaultVals,
                            ...values,
                            layoutTemplate: tpl.id,
                            containerMaxWidth: tpl.defaultContainerWidth,
                            showRightRail: tpl.defaultShowRightRail,
                            compactCards: tpl.defaultCompactCards,
                            showStories: tpl.defaultShowStories,
                          },
                          {
                            title: `Switched to "${tpl.name}" template`,
                            description: tpl.structureLabel,
                          }
                        );
                      } finally {
                        setBusyPresetId(null);
                      }
                    }}
                    className={`shrink-0 rounded-md px-3 py-1.5 text-[11px] font-semibold whitespace-nowrap cursor-pointer disabled:opacity-45 ${
                      selected
                        ? 'border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                        : 'bg-slate-900 text-white hover:bg-slate-800'
                    }`}
                  >
                    {isBusy ? 'Applying...' : selected ? 'Re-Apply' : 'Use Template'}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      <div className="space-y-3.5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-slate-700" aria-hidden="true" />
              {isSocialTheme ? `Color Palettes (${displayPresets.length})` : `Theme Presets (${displayPresets.length})`}
            </h4>
            <p className="mt-0.5 text-[11px] text-slate-500 leading-relaxed">
              {isSocialTheme
                ? 'Combine any light or dark color palette with any layout template above.'
                : 'Switch layout, palette, and configuration in one click. Lighter presets require fewer plugins; full-stack presets activate companion plugins directly inside this theme.'}
            </p>
          </div>
        </div>

      <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 min-w-0">
        {displayPresets.map((preset) => {
          const status = resolvePresetPluginStatus(preset, enabledPlugins, linkedPlugins);
          const isMatched =
            activePresetId === preset.id || doesPresetMatchValues(preset, values);
          const isBusyFull = busyPresetId === `${preset.id}:full`;
          const isBusyLayout = busyPresetId === `${preset.id}:layout`;
          const anyBusy = busyPresetId !== null;
          const totalReq = status.requiredIds.length;

          return (
            <div
              key={preset.id}
              data-testid={`theme-preset-card-${preset.id}`}
              className={`min-w-0 overflow-hidden rounded-lg border p-3.5 flex flex-col justify-between gap-3 transition-colors ${
                isMatched
                  ? 'border-slate-900 bg-slate-50/70'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <div className="space-y-2.5">
                {/* Visual swatch strip */}
                <div className="flex items-center justify-between gap-2">
                  <div
                    aria-hidden="true"
                    className="flex h-6 w-20 overflow-hidden rounded border border-slate-200 shrink-0"
                  >
                    <span className="flex-1" style={{ backgroundColor: preset.previewColors[0] }} />
                    <span className="flex-1" style={{ backgroundColor: preset.previewColors[1] }} />
                    <span className="flex-1" style={{ backgroundColor: preset.previewColors[2] }} />
                  </div>
                  <div className="flex items-center gap-1.5 text-[10px] font-semibold">
                    {preset.badge ? (
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-700">
                        {preset.badge}
                      </span>
                    ) : null}
                    <span className="font-mono text-slate-500 tabular-nums">
                      {totalReq === 0
                        ? '0 plugins'
                        : `${status.activeLinkedIds.length}/${totalReq} plugins`}
                    </span>
                  </div>
                </div>

                <div className="space-y-0.5">
                  <h5 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                    <span>{preset.name}</span>
                    {isMatched ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
                    ) : null}
                  </h5>
                  <p className="text-[11px] font-medium text-slate-600">{preset.tagline}</p>
                  <p className="text-[11px] text-slate-500 leading-snug">{preset.description}</p>
                </div>

                {/* Preset plugin dependencies list */}
                {totalReq > 0 ? (
                  <div className="space-y-1 border-t border-slate-100 pt-2">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Required Plugins ({totalReq})
                    </p>
                    <div className="flex flex-wrap gap-x-2.5 gap-y-1 text-[10px]">
                      {status.requiredIds.map((pid) => {
                        const isLinked = status.activeLinkedIds.includes(pid);
                        const isGlobal = status.globalOnlyIds.includes(pid);
                        const label = pluginNameMap.get(pid) ?? pid.replace(/^valdevra-/, '');
                        return (
                          <span
                            key={pid}
                            className={`inline-flex items-center gap-1 ${
                              isLinked
                                ? 'text-emerald-700 font-medium'
                                : isGlobal
                                  ? 'text-amber-700'
                                  : 'text-slate-500'
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                                isLinked
                                  ? 'bg-emerald-500'
                                  : isGlobal
                                    ? 'bg-amber-500'
                                    : 'bg-slate-300'
                              }`}
                              aria-hidden="true"
                            />
                            {isLinked ? (
                              <button
                                type="button"
                                onClick={() => onJumpToSection(`linked-plugin:${pid}`)}
                                className="hover:underline cursor-pointer"
                              >
                                {label}
                              </button>
                            ) : (
                              <span>{label}</span>
                            )}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <p className="border-t border-slate-100 pt-2 text-[10px] text-emerald-700 font-medium">
                    Standalone preset — no extra plugins required.
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                {status.missingIds.length > 0 ? (
                  <>
                    <button
                      type="button"
                      disabled={!canManage || anyBusy || !kernel}
                      onClick={() => void applyFullPreset(preset, status.missingIds)}
                      className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-slate-800 disabled:opacity-45 cursor-pointer whitespace-nowrap"
                    >
                      <Plug className="h-3 w-3" aria-hidden="true" />
                      {isBusyFull
                        ? 'Installing...'
                        : `Install ${status.missingIds.length} & Apply`}
                    </button>
                    <button
                      type="button"
                      disabled={!canManage || anyBusy}
                      onClick={() => void applyLayoutOnly(preset)}
                      className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-45 cursor-pointer whitespace-nowrap"
                    >
                      {isBusyLayout ? 'Applying...' : 'Layout Only'}
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={!canManage || anyBusy}
                    onClick={() => void applyFullPreset(preset, [])}
                    className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[11px] font-semibold transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap ${
                      isMatched
                        ? 'border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                        : 'bg-slate-900 text-white hover:bg-slate-800'
                    }`}
                  >
                    <Wand2 className="h-3 w-3" aria-hidden="true" />
                    {isBusyFull ? 'Applying...' : isMatched ? 'Re-Apply Preset' : 'Apply Preset'}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
      </div>
    </div>
  );
}
