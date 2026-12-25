import React, { useMemo, useState } from 'react';
import { Check, LayoutDashboard, RotateCcw, ShieldCheck } from '@/src/valdevra/iconsReact';
import type { ValdevraTheme } from '@cmsvaldevra/sdk';
import {
  DEFAULT_THEME_PROJECT_DASHBOARD_SETTINGS,
  getDefaultDashboardHrefForSettings,
  getProjectDashboardRoot,
  mergeThemeProjectDashboardSettings,
  resolveThemeProjectDashboardSettings,
  type ThemeDashboardButtonPlacement,
  type ThemeDashboardButtonSize,
  type ThemeDashboardButtonVariant,
  type ThemeDashboardTargetSection,
  type ThemeProjectDashboardSettings,
} from '@/src/themes/shared/projectDashboardLogic';
import {
  ProjectDashboardButton,
  ThemeProjectProvider,
} from '@/src/themes/shared/projectDashboard';

interface ThemeProjectDashboardSettingsPanelProps {
  theme: ValdevraTheme;
  values: Record<string, unknown>;
  projectId?: string | null;
  projectName?: string;
  canManage: boolean;
  onApply: (
    next: Record<string, unknown>,
    message?: { title: string; description?: string }
  ) => Promise<void>;
}

const TARGET_OPTIONS: Array<{
  id: ThemeDashboardTargetSection;
  label: string;
  description: string;
}> = [
  {
    id: 'overview',
    label: 'Project Overview (Default)',
    description: 'Redirect straight to this project’s main dashboard.',
  },
  {
    id: 'content',
    label: 'Project Content',
    description: 'Open this project’s articles and pages manager.',
  },
  {
    id: 'themes',
    label: 'Project Themes',
    description: 'Return directly to this project’s themes library.',
  },
  {
    id: 'plugins',
    label: 'Project Plugins',
    description: 'Open this project’s active plugins workspace.',
  },
  {
    id: 'settings',
    label: 'Project Settings',
    description: 'Open this project’s configuration console.',
  },
];

const VARIANT_OPTIONS: Array<{
  id: ThemeDashboardButtonVariant;
  label: string;
  description: string;
}> = [
  {
    id: 'outline',
    label: 'Outline (Default)',
    description: 'Clean bordered button matching the theme header.',
  },
  {
    id: 'solid',
    label: 'Accent Solid',
    description: 'Uses the theme accent color for high visibility.',
  },
  {
    id: 'subtle',
    label: 'Subtle',
    description: 'Soft tinted pill with minimal visual weight.',
  },
];

const PLACEMENT_OPTIONS: Array<{
  id: ThemeDashboardButtonPlacement;
  label: string;
  description: string;
}> = [
  {
    id: 'top-right',
    label: 'Top-Right Corner',
    description: 'Compact floating button pinned up in the right corner across every page.',
  },
  {
    id: 'header',
    label: 'Theme Header',
    description: 'Inline inside the theme header/drawer navigation slot.',
  },
  {
    id: 'both',
    label: 'Both',
    description: 'Show both the floating top-right button and inline header link.',
  },
];

const SIZE_OPTIONS: Array<{ id: ThemeDashboardButtonSize; label: string }> = [
  { id: 'xs', label: 'Extra Small' },
  { id: 'sm', label: 'Small (Default)' },
  { id: 'md', label: 'Medium' },
];

export function ThemeProjectDashboardSettingsPanel({
  theme,
  values,
  projectId,
  projectName,
  canManage,
  onApply,
}: ThemeProjectDashboardSettingsPanelProps) {
  const effectiveProjectId = (projectId || '').trim() || 'project-default';
  const savedSettings = useMemo(
    () => resolveThemeProjectDashboardSettings(values),
    [values]
  );

  const [draft, setDraft] = useState<ThemeProjectDashboardSettings>(savedSettings);
  const [prevSerialized, setPrevSerialized] = useState(() => JSON.stringify(savedSettings));
  const [saving, setSaving] = useState(false);

  const currentSerialized = JSON.stringify(savedSettings);
  if (currentSerialized !== prevSerialized) {
    setPrevSerialized(currentSerialized);
    setDraft(savedSettings);
  }

  const isDirty = JSON.stringify(draft) !== currentSerialized;
  const targetHref = getDefaultDashboardHrefForSettings(effectiveProjectId, draft);
  const projectRoot = getProjectDashboardRoot(effectiveProjectId);
  const previewCustomizer = useMemo(
    () => mergeThemeProjectDashboardSettings(values, draft),
    [values, draft]
  );

  const previewStyle = {
    '--valdevra-surface': theme.tokens.colors.surface,
    '--valdevra-text': theme.tokens.colors.text,
    '--valdevra-border': theme.tokens.colors.border,
    '--valdevra-accent': theme.tokens.colors.accent,
    '--valdevra-accent-text': theme.tokens.colors.accentText,
    '--valdevra-radius-button': theme.tokens.radii.button,
  } as React.CSSProperties;

  const handleSave = async () => {
    if (!canManage || saving) return;
    setSaving(true);
    try {
      const next = mergeThemeProjectDashboardSettings(values, draft);
      await onApply(next, {
        title: 'Project dashboard redirect saved',
        description: `Always returns to ${targetHref}`,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    if (!canManage || saving) return;
    setDraft(DEFAULT_THEME_PROJECT_DASHBOARD_SETTINGS);
    setSaving(true);
    try {
      const next = mergeThemeProjectDashboardSettings(
        values,
        DEFAULT_THEME_PROJECT_DASHBOARD_SETTINGS
      );
      await onApply(next, {
        title: 'Project dashboard redirect reset to defaults',
        description: `Defaults to ${projectRoot}`,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5 min-w-0">
      {/* Strict Isolation Callout */}
      <div className="flex items-start gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-950 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-100">
        <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
        <div className="min-w-0 space-y-1">
          <p className="font-semibold">Locked strictly to this project</p>
          <p className="leading-relaxed opacity-90">
            Every dashboard redirect on the front of <strong>{theme.manifest.name}</strong> always
            navigates back to{' '}
            <code className="rounded bg-white/70 px-1.5 py-0.5 font-mono text-[11px] dark:bg-emerald-900/60">
              {projectRoot}
            </code>
            {projectName ? ` (${projectName})` : ''}. Shown strictly to users with access to this
            project dashboard (hidden from anonymous visitors and unauthorized viewers).
          </p>
        </div>
      </div>

      {/* Live Preview */}
      <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3 dark:border-slate-800 dark:bg-slate-900/60">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Unified Button Preview
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Same consistent button style across every Valdevra theme header, mobile drawer, and dock.
            </p>
          </div>
          <code className="rounded bg-slate-100 px-2 py-1 font-mono text-[11px] text-slate-700 dark:bg-slate-800 dark:text-slate-200 break-all">
            {targetHref}
          </code>
        </div>
        <div
          className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-dashed border-slate-300 px-4 py-4 dark:border-slate-700"
          style={{
            ...previewStyle,
            backgroundColor: theme.tokens.colors.background,
          }}
        >
          <span
            className="text-xs font-semibold opacity-75"
            style={{ color: theme.tokens.colors.text }}
          >
            {theme.manifest.name} header
          </span>
          <ThemeProjectProvider
            projectId={effectiveProjectId}
            projectName={projectName || 'My Project'}
            customizer={previewCustomizer}
            onNavigate={() => {}}
          >
            {draft.enabled ? (
              <ProjectDashboardButton />
            ) : (
              <span className="text-[11px] italic text-slate-500">
                Hidden in header (recovery screens still show the button)
              </span>
            )}
          </ThemeProjectProvider>
        </div>
      </div>

      {/* Controls */}
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="flex items-start justify-between gap-3 rounded-lg border border-slate-200 bg-white p-3.5 cursor-pointer dark:border-slate-800 dark:bg-slate-900/60">
          <div className="space-y-0.5">
            <span className="block text-xs font-semibold text-slate-900 dark:text-slate-100">
              Show Project Dashboard button
            </span>
            <span className="block text-[11px] text-slate-500 dark:text-slate-400">
              Enabled by default on every theme header and mobile menu.
            </span>
          </div>
          <input
            type="checkbox"
            checked={draft.enabled}
            disabled={!canManage}
            onChange={(e) => setDraft((d) => ({ ...d, enabled: e.target.checked }))}
            className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-slate-900"
          />
        </label>

        <label className="flex items-start justify-between gap-3 rounded-lg border border-slate-200 bg-white p-3.5 cursor-pointer dark:border-slate-800 dark:bg-slate-900/60">
          <div className="space-y-0.5">
            <span className="block text-xs font-semibold text-slate-900 dark:text-slate-100">
              Include project name
            </span>
            <span className="block text-[11px] text-slate-500 dark:text-slate-400">
              Display the owning project name beside the button label.
            </span>
          </div>
          <input
            type="checkbox"
            checked={draft.showProjectName}
            disabled={!canManage}
            onChange={(e) => setDraft((d) => ({ ...d, showProjectName: e.target.checked }))}
            className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-slate-900"
          />
        </label>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="space-y-1.5 block">
          <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            Button label
          </span>
          <input
            type="text"
            maxLength={36}
            value={draft.label}
            disabled={!canManage}
            placeholder="Project Dashboard"
            onChange={(e) => setDraft((d) => ({ ...d, label: e.target.value }))}
            className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </label>

        <label className="space-y-1.5 block">
          <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            Default redirect destination (within this project)
          </span>
          <select
            value={draft.targetSection}
            disabled={!canManage}
            onChange={(e) =>
              setDraft((d) => ({
                ...d,
                targetSection: e.target.value as ThemeDashboardTargetSection,
              }))
            }
            className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          >
            {TARGET_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="space-y-2">
        <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
          Uniform button style
        </span>
        <div className="grid gap-2.5 sm:grid-cols-3">
          {VARIANT_OPTIONS.map((opt) => {
            const selected = draft.variant === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                disabled={!canManage}
                onClick={() => setDraft((d) => ({ ...d, variant: opt.id }))}
                className={`rounded-lg border p-3 text-left transition-colors cursor-pointer disabled:opacity-50 ${
                  selected
                    ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-950'
                    : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-200 dark:hover:bg-slate-800/70'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold">{opt.label}</span>
                  {selected ? <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> : null}
                </div>
                <p
                  className={`mt-1 text-[11px] leading-snug ${
                    selected
                      ? 'text-slate-200 dark:text-slate-700'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {opt.description}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Placement, Size, Icon-Only & Offsets */}
      <div className="space-y-2">
        <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
          Button placement
        </span>
        <div className="grid gap-2.5 sm:grid-cols-3">
          {PLACEMENT_OPTIONS.map((opt) => {
            const selected = draft.placement === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                disabled={!canManage}
                onClick={() => setDraft((d) => ({ ...d, placement: opt.id }))}
                className={`rounded-lg border p-3 text-left transition-colors cursor-pointer disabled:opacity-50 ${
                  selected
                    ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-950'
                    : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-200 dark:hover:bg-slate-800/70'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold">{opt.label}</span>
                  {selected ? <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> : null}
                </div>
                <p
                  className={`mt-1 text-[11px] leading-snug ${
                    selected
                      ? 'text-slate-200 dark:text-slate-700'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {opt.description}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <label className="space-y-1.5 block">
          <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            Button size
          </span>
          <select
            aria-label="Button size"
            value={draft.size}
            disabled={!canManage}
            onChange={(e) =>
              setDraft((d) => ({ ...d, size: e.target.value as ThemeDashboardButtonSize }))
            }
            className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          >
            {SIZE_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        <label className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3.5 py-2 cursor-pointer dark:border-slate-800 dark:bg-slate-900/60">
          <div className="space-y-0.5">
            <span className="block text-xs font-semibold text-slate-900 dark:text-slate-100">
              Icon only
            </span>
            <span className="block text-[11px] text-slate-500 dark:text-slate-400">
              Compact square button
            </span>
          </div>
          <input
            type="checkbox"
            checked={draft.iconOnly}
            disabled={!canManage}
            onChange={(e) => setDraft((d) => ({ ...d, iconOnly: e.target.checked }))}
            className="h-4 w-4 rounded border-slate-300 accent-slate-900"
          />
        </label>

        <label className="space-y-1.5 block">
          <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            Top offset (px)
          </span>
          <input
            type="number"
            min={8}
            max={96}
            value={draft.offsetTopPx}
            disabled={!canManage || draft.placement === 'header'}
            onChange={(e) =>
              setDraft((d) => ({
                ...d,
                offsetTopPx: Math.max(8, Math.min(96, Number(e.target.value) || 12)),
              }))
            }
            className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </label>

        <label className="space-y-1.5 block">
          <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            Right offset (px)
          </span>
          <input
            type="number"
            min={8}
            max={96}
            value={draft.offsetRightPx}
            disabled={!canManage || draft.placement === 'header'}
            onChange={(e) =>
              setDraft((d) => ({
                ...d,
                offsetRightPx: Math.max(8, Math.min(96, Number(e.target.value) || 12)),
              }))
            }
            className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </label>
      </div>

      {/* Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
        <button
          type="button"
          disabled={!canManage || saving}
          onClick={() => void handleReset()}
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-45 cursor-pointer dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Reset Default</span>
        </button>

        <button
          type="button"
          disabled={!canManage || saving || !isDirty}
          onClick={() => void handleSave()}
          className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-45 cursor-pointer dark:bg-slate-100 dark:text-slate-950 dark:hover:bg-white"
        >
          <LayoutDashboard className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{saving ? 'Saving...' : 'Save Redirect Settings'}</span>
        </button>
      </div>
    </div>
  );
}
