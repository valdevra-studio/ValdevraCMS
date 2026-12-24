import React, { useMemo, useState, useSyncExternalStore } from 'react';
import {
  BarChart3,
  Bell,
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Code2,
  Copy,
  Eye,
  Globe,
  Image as ImageIcon,
  Info,
  LayoutGrid,
  Palette,
  Plug,
  RotateCcw,
  Search,
  Share2,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Star,
  Type,
  Wand2,
  X,
} from '@/src/valdevra/iconsReact';
import {
  REVIEW_NICHE_PRESETS,
  safeParseSettingsSchema,
  type ValdevraPlugin,
  type ValdevraSettingsSchema,
  type ValdevraTheme,
} from '@cmsvaldevra/sdk';
import {
  getRequiredPluginIdsForTheme,
  getThemeRecipe,
} from '@/src/catalog/themeRecipes';
import { useValdevraStore } from '@/src/core/store';
import {
  SchemaFieldControl,
  inspectZodObject,
  type FieldDescriptor,
} from './SchemaForm';
import {
  LinkedPluginSettingsPanel,
  ThemePluginHubPanel,
} from './ThemePluginHubPanel';
import { SocialMasterModuleSinglePanel } from './SocialMasterModuleTabsPanel';
import { ThemePresetsPanel } from './ThemePresetsPanel';
import { ThemeProjectDashboardSettingsPanel } from './ThemeProjectDashboardSettingsPanel';
import { PROJECT_DASHBOARD_SETTINGS_KEY } from '@/src/themes/shared/projectDashboardLogic';
import type { SocialMasterController } from '@/src/plugins/valdevra-social-master/core/socialController';
import {
  buildPluginSettingsSections,
  buildThemeSettingsSections,
  partitionAdvancedKeys,
  type ExtensionSectionIcon,
  type ExtensionSettingsSection,
  type ThemeLinkedPluginTabMeta,
  type ThemeSocialModuleTabMeta,
} from './extensionSettingsSections';

const NOOP_SUBSCRIBE = () => () => {};
const NOOP_SNAPSHOT = () => null;

const ICON_MAP: Record<ExtensionSectionIcon, React.ComponentType<{ className?: string }>> = {
  sparkles: Sparkles,
  layout: LayoutGrid,
  palette: Palette,
  image: ImageIcon,
  star: Star,
  'shopping-bag': ShoppingBag,
  type: Type,
  sliders: SlidersHorizontal,
  eye: Eye,
  globe: Globe,
  shield: ShieldCheck,
  share: Share2,
  code: Code2,
  'bar-chart': BarChart3,
  bell: Bell,
  search: Search,
  book: BookOpen,
  info: Info,
  plug: Plug,
  wand: Wand2,
};

interface VerticalSchemaWorkspaceProps {
  /** Unique id for the extension (used for aria labels). */
  extensionName: string;
  extensionKind?: 'theme' | 'plugin';
  extensionId?: string;
  initialSectionId?: string;
  sections: ExtensionSettingsSection[];
  schema?: ValdevraSettingsSchema;
  values?: Record<string, unknown>;
  defaults?: Record<string, unknown>;
  onSubmit?: (nextValues: Record<string, unknown>) => Promise<unknown> | void;
  onResetDefaults?: () => Promise<unknown> | void;
  submitLabel?: string;
  disabled?: boolean;
  /** Compact inline mode for cards (e.g. SettingsBackupView / ExtensionsHealthView). */
  compact?: boolean;
  /** Dedicated full-page layout mode (no modal scroll lock; responsive rail/tabs). */
  fullPage?: boolean;
  /** Called whenever the user switches to a different settings section. */
  onSectionChange?: (sectionId: string) => void;
  /** Optional contextual banner above fields (e.g. inactive plugin notice). */
  noticeText?: string;
  /** Custom render callback for special non-field sections. */
  renderSpecialPanel?: (
    section: ExtensionSettingsSection,
    selectSection: (sectionId: string) => void
  ) => React.ReactNode;
}

/**
 * Shared vertical icon-rail workspace used across every CMS theme and plugin.
 * Defaults to a narrow vertical menu with small icons only, with an arrow button
 * (`ChevronRight` / `ChevronLeft`) to expand and display icon + menu name.
 * Advanced settings are cleanly hidden behind a collapsible toggle button.
 */
export function VerticalSchemaWorkspace({
  extensionName,
  extensionKind = 'plugin',
  extensionId,
  initialSectionId,
  sections,
  schema,
  values,
  defaults,
  onSubmit,
  onResetDefaults,
  submitLabel = 'Save Settings',
  disabled = false,
  compact = false,
  fullPage = false,
  onSectionChange,
  noticeText,
  renderSpecialPanel,
}: VerticalSchemaWorkspaceProps) {
  const safeValues = useMemo(() => values ?? {}, [values]);
  const serializedValues = JSON.stringify(safeValues);
  const [prevSerialized, setPrevSerialized] = useState(serializedValues);
  const [formState, setFormState] = useState<Record<string, unknown>>(safeValues);
  const [railExpanded, setRailExpanded] = useState(fullPage);
  const [prevInitialSectionId, setPrevInitialSectionId] = useState<string | undefined>(initialSectionId);
  const [activeSectionId, setActiveSectionId] = useState<string>(
    initialSectionId && sections.some((s) => s.id === initialSectionId)
      ? initialSectionId
      : (sections[0]?.id ?? '')
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [copiedJson, setCopiedJson] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  if (initialSectionId !== prevInitialSectionId) {
    setPrevInitialSectionId(initialSectionId);
    if (initialSectionId && sections.some((s) => s.id === initialSectionId)) {
      setActiveSectionId(initialSectionId);
      setSearchQuery('');
    } else if (!initialSectionId && sections[0]?.id) {
      setActiveSectionId(sections[0].id);
    }
  }

  const selectSection = (nextId: string) => {
    setActiveSectionId(nextId);
    setSearchQuery('');
    onSectionChange?.(nextId);
  };

  if (serializedValues !== prevSerialized) {
    setPrevSerialized(serializedValues);
    setFormState(safeValues);
    setErrorMsg(null);
  }

  const allFields = useMemo(
    () => (schema ? inspectZodObject(schema) : []),
    [schema]
  );

  const fieldMap = useMemo(() => {
    const map = new Map<string, FieldDescriptor>();
    for (const f of allFields) map.set(f.key, f);
    return map;
  }, [allFields]);

  const fieldToSectionMap = useMemo(() => {
    const map = new Map<string, ExtensionSettingsSection>();
    for (const sec of sections) {
      for (const key of sec.fieldKeys) map.set(key, sec);
    }
    return map;
  }, [sections]);

  const dirtyKeys = useMemo(() => {
    const set = new Set<string>();
    for (const f of allFields) {
      const a = formState[f.key];
      const b = safeValues[f.key];
      if (JSON.stringify(a) !== JSON.stringify(b)) {
        set.add(f.key);
      }
    }
    return set;
  }, [allFields, formState, safeValues]);

  const resolvedActiveId = sections.some((s) => s.id === activeSectionId)
    ? activeSectionId
    : (sections[0]?.id ?? '');
  const activeSection = sections.find((s) => s.id === resolvedActiveId) ?? sections[0];

  const normalizedSearch = searchQuery.trim().toLowerCase();
  const isSearching = normalizedSearch.length > 0;
  const matchedSearchFields = useMemo(() => {
    if (!isSearching) return [];
    return allFields.filter(
      (f) =>
        f.label.toLowerCase().includes(normalizedSearch) ||
        f.key.toLowerCase().includes(normalizedSearch) ||
        (f.description?.toLowerCase().includes(normalizedSearch) ?? false)
    );
  }, [allFields, isSearching, normalizedSearch]);

  const configureSections = sections.filter((s) => s.group === 'Configure');
  const pluginSections = sections.filter((s) => s.group === 'Plugins');
  const socialPluginSections = sections.filter((s) => s.group === 'Social Plugins');
  const systemSections = sections.filter((s) => s.group === 'System');
  const groups = [
    ...(configureSections.length > 0 ? [{ name: 'Settings', items: configureSections }] : []),
    ...(pluginSections.length > 0 ? [{ name: 'Plugins', items: pluginSections }] : []),
    ...(socialPluginSections.length > 0
      ? [{ name: `Social Plugins (${socialPluginSections.length})`, items: socialPluginSections }]
      : []),
    ...(systemSections.length > 0 ? [{ name: 'System', items: systemSections }] : []),
  ];

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!schema || !onSubmit || disabled) return;
    const parsed = safeParseSettingsSchema(schema, formState);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      const badKey = typeof firstIssue?.path[0] === 'string' ? firstIssue.path[0] : undefined;
      if (badKey) {
        const targetSec = fieldToSectionMap.get(badKey);
        if (targetSec && targetSec.id !== resolvedActiveId) {
          selectSection(targetSec.id);
        }
        if (partitionAdvancedKeys([badKey], extensionKind, extensionId).advancedKeys.length > 0) {
          setAdvancedOpen(true);
        }
      }
      setErrorMsg(parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '));
      return;
    }
    setErrorMsg(null);
    setSaving(true);
    try {
      await onSubmit(parsed.data as Record<string, unknown>);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const hasSchemaFields = Boolean(schema && allFields.length > 0 && onSubmit);
  const activeSectionFields = useMemo(() => {
    if (!activeSection) return [];
    return activeSection.fieldKeys
      .map((k) => fieldMap.get(k))
      .filter((f): f is FieldDescriptor => Boolean(f));
  }, [activeSection, fieldMap]);

  const allAdvancedKeysSet = useMemo(
    () =>
      new Set(
        partitionAdvancedKeys(
          allFields.map((f) => f.key),
          extensionKind,
          extensionId
        ).advancedKeys
      ),
    [allFields, extensionKind, extensionId]
  );

  const activeStandardFields = useMemo(
    () => activeSectionFields.filter((f) => !allAdvancedKeysSet.has(f.key)),
    [activeSectionFields, allAdvancedKeysSet]
  );

  const activeAdvancedFields = useMemo(
    () => activeSectionFields.filter((f) => allAdvancedKeysSet.has(f.key)),
    [activeSectionFields, allAdvancedKeysSet]
  );

  const allAdvancedFields = useMemo(
    () => allFields.filter((f) => allAdvancedKeysSet.has(f.key)),
    [allFields, allAdvancedKeysSet]
  );

  const ActiveIcon = activeSection ? ICON_MAP[activeSection.icon] : SlidersHorizontal;

  return (
    <div
      className={`flex min-w-0 bg-white ${
        compact
          ? 'overflow-hidden rounded-md border border-slate-200 min-h-[260px]'
          : fullPage
            ? 'flex-col md:flex-row rounded-lg border border-slate-200 overflow-x-clip'
            : 'overflow-hidden flex-1 min-h-0'
      }`}
    >
      {/* Mobile / Narrow Viewport Horizontal Scrollable Tabs (fullPage mode) */}
      {fullPage ? (
        <nav
          aria-label={`${extensionName} section tabs`}
          className="flex md:hidden items-center gap-1.5 overflow-x-auto border-b border-slate-200 bg-slate-50 px-3 py-2 shrink-0"
        >
          {sections.map((sec) => {
            const Icon = ICON_MAP[sec.icon];
            const active = !isSearching && resolvedActiveId === sec.id;
            const dirtyCount = sec.fieldKeys.filter((k) => dirtyKeys.has(k)).length;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => selectSection(sec.id)}
                aria-current={active ? 'page' : undefined}
                className={`relative inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white shadow-2xs'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{sec.label}</span>
                {dirtyCount > 0 ? (
                  <span
                    className="h-1.5 w-1.5 rounded-full bg-amber-500 shrink-0"
                    aria-hidden="true"
                  />
                ) : null}
              </button>
            );
          })}
        </nav>
      ) : null}

      {/* Left Vertical Menu Rail: hidden on narrow fullPage viewports (tabs shown above) */}
      <aside
        aria-label={`${extensionName} settings menu`}
        data-testid="extension-vertical-rail"
        data-expanded={railExpanded ? 'true' : 'false'}
        className={`flex-col shrink-0 border-r border-slate-200 bg-slate-50/90 transition-[width] duration-200 ease-out ${
          fullPage ? 'hidden md:flex' : 'flex'
        } ${railExpanded ? 'w-56' : 'w-12'}`}
      >
        {/* Rail Top Header with Arrow Expand / Collapse Button */}
        <div
          className={`flex h-10 shrink-0 items-center border-b border-slate-200 px-1.5 ${
            railExpanded ? 'justify-between gap-2 pl-3' : 'justify-center'
          }`}
        >
          {railExpanded ? (
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 truncate">
              Menu
            </span>
          ) : null}
          <button
            type="button"
            onClick={() => setRailExpanded((prev) => !prev)}
            aria-expanded={railExpanded}
            aria-label={
              railExpanded
                ? `Collapse ${extensionName} menu to icons`
                : `Expand ${extensionName} menu to show names`
            }
            title={railExpanded ? 'Collapse menu (icons only)' : 'Expand menu (show names)'}
            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200/80 bg-white text-slate-600 shadow-2xs hover:bg-slate-100 hover:text-slate-950 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-slate-900 shrink-0"
          >
            {railExpanded ? (
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
        </div>

        {/* Vertical Icon / Name Menu Buttons */}
        <nav className="flex-1 overflow-y-auto py-2 px-1.5 space-y-2">
          {groups.map((grp, gIdx) => (
            <div key={grp.name} className={gIdx > 0 ? 'border-t border-slate-200 pt-2' : ''}>
              {railExpanded ? (
                <p className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  {grp.name}
                </p>
              ) : null}
              <div className="space-y-1">
                {grp.items.map((sec) => {
                  const Icon = ICON_MAP[sec.icon];
                  const active = !isSearching && resolvedActiveId === sec.id;
                  const dirtyCount = sec.fieldKeys.filter((k) => dirtyKeys.has(k)).length;
                  const countBadge = sec.fieldKeys.length > 0 ? sec.fieldKeys.length : null;
                  return (
                    <button
                      key={sec.id}
                      type="button"
                      onClick={() => selectSection(sec.id)}
                      aria-label={sec.label}
                      aria-current={active ? 'page' : undefined}
                      title={
                        railExpanded
                          ? undefined
                          : `${sec.label}${countBadge ? ` (${countBadge})` : ''}${dirtyCount > 0 ? ` · ${dirtyCount} unsaved` : ''}`
                      }
                      className={`relative flex w-full items-center rounded-md transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-slate-900 ${
                        railExpanded
                          ? 'gap-2.5 px-2.5 py-2 text-left'
                          : 'justify-center h-8 w-8 mx-auto'
                      } ${
                        active
                          ? 'bg-slate-900 text-white shadow-2xs'
                          : 'text-slate-600 hover:bg-slate-200/75 hover:text-slate-950'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      {railExpanded ? (
                        <>
                          <span className="min-w-0 flex-1">
                            <span className="block text-xs font-medium leading-tight truncate">
                              {sec.label}
                            </span>
                            <span
                              className={`block text-[10px] leading-tight truncate mt-0.5 ${
                                active ? 'text-slate-300' : 'text-slate-400'
                              }`}
                            >
                              {sec.shortSubtitle}
                            </span>
                          </span>
                          {countBadge !== null ? (
                            <span
                              className={`font-mono text-[10px] tabular-nums shrink-0 ${
                                active ? 'text-slate-300' : 'text-slate-400'
                              }`}
                            >
                              {countBadge}
                            </span>
                          ) : null}
                        </>
                      ) : null}
                      {dirtyCount > 0 ? (
                        <span
                          className={`h-1.5 w-1.5 rounded-full bg-amber-500 ${
                            railExpanded ? 'shrink-0' : 'absolute top-1 right-1'
                          }`}
                          aria-hidden="true"
                        />
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      </aside>

      {/* Right Settings Panel */}
      <form
        onSubmit={(e) => void handleSave(e)}
        className="flex flex-1 flex-col min-w-0 min-h-0"
      >
        {/* Active Section Header (+ quick search across all settings for large schemas) */}
        <div className="shrink-0 border-b border-slate-100 bg-white px-4 sm:px-5 py-3 space-y-2.5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-slate-100 text-slate-700">
                <ActiveIcon className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-slate-900 leading-tight truncate">
                  {isSearching ? 'Search Results' : (activeSection?.label ?? 'Settings')}
                </h3>
                <p className="mt-0.5 text-[11px] text-slate-500 leading-snug">
                  {isSearching
                    ? `Showing ${matchedSearchFields.length} of ${allFields.length} settings matching "${searchQuery}"`
                    : (activeSection?.description ?? '')}
                </p>
              </div>
            </div>
            {!isSearching && activeSection && activeSection.fieldKeys.length > 0 ? (
              <span className="shrink-0 font-mono text-[10px] text-slate-400 pt-1 tabular-nums">
                {activeSection.fieldKeys.length}{' '}
                {activeSection.fieldKeys.length === 1 ? 'option' : 'options'}
              </span>
            ) : null}
          </div>

          {allFields.length > 8 &&
          activeSection?.specialPanel !== 'theme-plugins-hub' &&
          activeSection?.specialPanel !== 'linked-plugin-settings' ? (
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={`Filter all ${allFields.length} settings...`}
                aria-label={`Filter ${extensionName} settings`}
                className="w-full rounded-md border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-7 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none"
              />
              {searchQuery ? (
                <button
                  type="button"
                  aria-label="Clear settings filter"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1.5 rounded p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              ) : null}
            </div>
          ) : null}
        </div>

        {/* Active Section Body */}
        <div
          className={`flex-1 px-4 sm:px-6 py-5 space-y-4 ${
            compact
              ? 'overflow-y-auto max-h-[420px]'
              : fullPage
                ? ''
                : 'overflow-y-auto'
          }`}
        >
          {noticeText ? (
            <p className="rounded-md border border-amber-200 bg-amber-50/70 px-3 py-2 text-[11px] text-amber-900">
              {noticeText}
            </p>
          ) : null}

          {isSearching ? (
            <fieldset disabled={disabled} className="space-y-4 disabled:opacity-70">
              {matchedSearchFields.length === 0 ? (
                <p className="rounded-md border border-dashed border-slate-300 py-6 text-center text-xs text-slate-500">
                  No settings matched &quot;{searchQuery}&quot;.
                </p>
              ) : (
                matchedSearchFields.map((field) => {
                  const origin = fieldToSectionMap.get(field.key);
                  const isAdv = allAdvancedKeysSet.has(field.key);
                  return (
                    <div key={field.key} className="space-y-1">
                      <div className="flex items-center gap-2">
                        {origin ? (
                          <button
                            type="button"
                            onClick={() => {
                              selectSection(origin.id);
                              if (isAdv) setAdvancedOpen(true);
                            }}
                            className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 hover:text-slate-700 cursor-pointer"
                          >
                            {origin.label}
                          </button>
                        ) : null}
                        {isAdv ? (
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-amber-700">
                            · Advanced
                          </span>
                        ) : null}
                      </div>
                      <SchemaFieldControl
                        field={field}
                        value={formState[field.key]}
                        isDirty={dirtyKeys.has(field.key)}
                        onChange={(nextVal) =>
                          setFormState((prev) => ({ ...prev, [field.key]: nextVal }))
                        }
                      />
                    </div>
                  );
                })
              )}
            </fieldset>
          ) : activeSection?.specialPanel && renderSpecialPanel ? (
            renderSpecialPanel(activeSection, (nextId) => {
              selectSection(nextId);
            })
          ) : activeSectionFields.length > 0 ? (
            <fieldset disabled={disabled} className="space-y-4 disabled:opacity-70">
              {activeStandardFields.length > 0 ? (
                activeStandardFields.map((field) => (
                  <SchemaFieldControl
                    key={field.key}
                    field={field}
                    value={formState[field.key]}
                    isDirty={dirtyKeys.has(field.key)}
                    onChange={(nextVal) =>
                      setFormState((prev) => ({ ...prev, [field.key]: nextVal }))
                    }
                  />
                ))
              ) : (
                <p className="rounded-md border border-dashed border-slate-200 bg-slate-50/70 px-3 py-2.5 text-[11px] text-slate-600">
                  All configurable options in this section are grouped inside Advanced Settings below.
                </p>
              )}
            </fieldset>
          ) : (
            <p className="rounded-md border border-slate-200 bg-slate-50 px-3.5 py-3 text-xs text-slate-600">
              No configurable fields in this section.
            </p>
          )}

          {/* Hidden Collapsible Advanced Settings Toggle (present on EVERY theme & plugin) */}
          {!isSearching &&
          activeSection?.specialPanel !== 'theme-plugins-hub' &&
          activeSection?.specialPanel !== 'linked-plugin-settings' ? (
            <div className="border-t border-slate-200 pt-3">
              <button
                type="button"
                data-testid="advanced-settings-toggle"
                aria-expanded={advancedOpen}
                onClick={() => setAdvancedOpen((prev) => !prev)}
                className="inline-flex w-full items-center justify-between rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-950 transition-colors cursor-pointer"
              >
                <span>
                  {advancedOpen ? 'Hide Advanced Settings' : 'Show Advanced Settings'}
                  {activeAdvancedFields.length > 0 ? (
                    <span className="ml-1.5 font-mono text-[10px] font-normal text-slate-500 tabular-nums">
                      ({activeAdvancedFields.length})
                    </span>
                  ) : !activeSection?.specialPanel && allAdvancedFields.length > 0 ? (
                    <span className="ml-1.5 font-mono text-[10px] font-normal text-slate-500 tabular-nums">
                      ({allAdvancedFields.length} total)
                    </span>
                  ) : null}
                </span>
                {advancedOpen ? (
                  <ChevronUp className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                )}
              </button>

              {advancedOpen ? (
                <div
                  data-testid="advanced-settings-panel"
                  className="mt-3 space-y-4 rounded-md border border-slate-200 bg-slate-50/50 p-3.5"
                >
                  <fieldset disabled={disabled} className="space-y-4 disabled:opacity-70">
                    {(activeSection?.specialPanel
                      ? allAdvancedFields
                      : activeAdvancedFields.length > 0
                        ? activeAdvancedFields
                        : []
                    ).map((field) => (
                      <SchemaFieldControl
                        key={field.key}
                        field={field}
                        value={formState[field.key]}
                        isDirty={dirtyKeys.has(field.key)}
                        onChange={(nextVal) =>
                          setFormState((prev) => ({ ...prev, [field.key]: nextVal }))
                        }
                      />
                    ))}
                  </fieldset>

                  <div className="space-y-2 border-t border-slate-200/80 pt-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-[11px] font-semibold text-slate-700">
                          Advanced {extensionKind === 'theme' ? 'Theme' : 'Plugin'} Configuration JSON
                        </p>
                        <p className="text-[10px] text-slate-500">
                          Inspect or copy active serialized values for {extensionName}.
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {defaults && onResetDefaults ? (
                          <button
                            type="button"
                            disabled={disabled || saving}
                            onClick={() => void onResetDefaults()}
                            className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[10px] font-medium text-slate-600 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                          >
                            <RotateCcw className="h-3 w-3" aria-hidden="true" />
                            Reset
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => {
                            if (typeof navigator !== 'undefined' && navigator.clipboard) {
                              void navigator.clipboard.writeText(JSON.stringify(formState, null, 2));
                              setCopiedJson(true);
                              setTimeout(() => setCopiedJson(false), 1800);
                            }
                          }}
                          className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[10px] font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                        >
                          {copiedJson ? (
                            <Check className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                          ) : (
                            <Copy className="h-3 w-3" aria-hidden="true" />
                          )}
                          {copiedJson ? 'Copied' : 'Copy JSON'}
                        </button>
                      </div>
                    </div>
                    <pre className="max-h-40 overflow-auto rounded border border-slate-200 bg-white p-2.5 font-mono text-[10px] text-slate-700">
                      {JSON.stringify(formState, null, 2)}
                    </pre>
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}

          {errorMsg ? (
            <p
              role="alert"
              className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
            >
              {errorMsg}
            </p>
          ) : null}
        </div>

        {/* Sticky Save Footer (hidden on plugin hub & embedded linked plugin tabs which manage their own save) */}
        {hasSchemaFields &&
        (isSearching ||
          (activeSection?.specialPanel !== 'theme-plugins-hub' &&
            activeSection?.specialPanel !== 'linked-plugin-settings')) ? (
          <div
            className={`shrink-0 flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-200 bg-slate-50/95 px-4 sm:px-6 py-3 ${
              fullPage ? 'sticky bottom-0 z-10 rounded-b-lg backdrop-blur-xs' : ''
            }`}
          >
            <div className="flex items-center gap-2 text-[11px] text-slate-500">
              {dirtyKeys.size > 0 ? (
                <>
                  <span className="font-medium text-amber-700">
                    {dirtyKeys.size} unsaved {dirtyKeys.size === 1 ? 'change' : 'changes'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setFormState(safeValues);
                      setErrorMsg(null);
                    }}
                    className="underline hover:text-slate-900 cursor-pointer"
                  >
                    Discard
                  </button>
                </>
              ) : (
                <span>{allFields.length} total settings</span>
              )}
            </div>

            <div className="flex items-center gap-2">
              {defaults && onResetDefaults ? (
                <button
                  type="button"
                  disabled={disabled || saving}
                  onClick={() => void onResetDefaults()}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  <span>Reset Defaults</span>
                </button>
              ) : null}
              <button
                type="submit"
                disabled={disabled || saving}
                className="rounded-md bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
              >
                {saving ? 'Saving...' : submitLabel}
              </button>
            </div>
          </div>
        ) : null}
      </form>
    </div>
  );
}

/* ========================================================================== */
/* THEME SETTINGS STUDIO (reused across ThemesManager, Catalog, Health)       */
/* ========================================================================== */

interface ThemeSettingsStudioProps {
  theme: ValdevraTheme;
  values: Record<string, unknown>;
  canManage: boolean;
  isActive: boolean;
  inAccount?: boolean;
  compact?: boolean;
  fullPage?: boolean;
  initialSectionId?: string;
  onSectionChange?: (sectionId: string) => void;
  onSave: (next: Record<string, unknown>) => Promise<unknown> | void;
  onQuickApply?: (next: Record<string, unknown>, message?: { title: string; description?: string }) => Promise<unknown> | void;
  onActivate?: () => Promise<unknown> | void;
  onAddToAccount?: () => Promise<unknown> | void;
  onRunSdkCheck?: () => void;
  onClose?: () => void;
}

export function ThemeSettingsStudio({
  theme,
  values,
  canManage,
  isActive,
  inAccount = true,
  compact = false,
  fullPage = false,
  initialSectionId,
  onSectionChange,
  onSave,
  onQuickApply,
  onActivate,
  onAddToAccount,
  onRunSdkCheck,
  onClose,
}: ThemeSettingsStudioProps) {
  const { kernel, snapshot, activeProjectId } = useValdevraStore();
  const [storeDemoBusy, setStoreDemoBusy] = useState(false);
  const activeProject = useMemo(
    () =>
      activeProjectId
        ? (snapshot?.projects ?? []).find((p) => p.id === activeProjectId)
        : undefined,
    [activeProjectId, snapshot?.projects]
  );

  const defaultVals = useMemo(
    () => (theme.customizerDefaults ?? {}) as Record<string, unknown>,
    [theme.customizerDefaults]
  );
  const mergedVals = useMemo(
    () => ({ ...defaultVals, ...values }),
    [defaultVals, values]
  );

  const fields = useMemo(
    () => inspectZodObject(theme.customizerSchema),
    [theme.customizerSchema]
  );

  const linkedPluginsMeta = useMemo<ThemeLinkedPluginTabMeta[]>(() => {
    if (!kernel || !snapshot) return [];
    const enabledSet = new Set(snapshot.enabledPlugins);
    const linkedIds = snapshot.themeLinkedPlugins?.[theme.manifest.id] ?? [];
    const candidateIds =
      theme.manifest.id === 'valdevra-social-network'
        ? Array.from(
            new Set([
              'valdevra-social-master',
              ...linkedIds,
              ...snapshot.enabledPlugins.filter((id) => id !== 'valdevra-core-pro'),
            ])
          )
        : linkedIds;
    const out: ThemeLinkedPluginTabMeta[] = [];
    for (const pid of candidateIds) {
      if (!enabledSet.has(pid)) continue;
      const pluginObj = kernel.getPluginById(pid) ?? kernel.getCatalogPluginEntry(pid)?.plugin;
      if (!pluginObj) continue;
      const catEntry = kernel.getCatalogPluginEntry(pid);
      if (theme.manifest.id === 'valdevra-social-network' && catEntry?.isCore) continue;
      const cfg = kernel.getPluginSettingsConfig(pid);
      const count = cfg ? inspectZodObject(cfg.schema).length : 0;
      out.push({
        id: pid,
        name: pluginObj.manifest.name,
        version: pluginObj.manifest.version,
        fieldCount: count,
      });
    }
    return out;
  }, [kernel, snapshot, theme.manifest.id]);

  const socialController =
    theme.manifest.id === 'valdevra-social-network'
      ? kernel?.getRegisteredService<SocialMasterController>('social-master:core')
      : undefined;

  const socialSnapshot = useSyncExternalStore(
    socialController ? socialController.subscribe : NOOP_SUBSCRIBE,
    socialController ? socialController.getSnapshot : NOOP_SNAPSHOT,
    socialController ? socialController.getSnapshot : NOOP_SNAPSHOT
  );

  const socialModulesMeta = useMemo<ThemeSocialModuleTabMeta[]>(() => {
    if (!socialSnapshot) return [];
    return (socialSnapshot.moduleConfigs ?? [])
      .filter((m) => m.active)
      .map((m) => ({
        id: m.id,
        name: m.name,
        category: m.category,
        version: m.version,
        fieldCount: m.configSchema.length,
      }));
  }, [socialSnapshot]);

  const sections = useMemo(
    () =>
      buildThemeSettingsSections(
        theme.manifest.id,
        fields.map((f) => f.key),
        {
          includeTokensPanel: true,
          includePluginsHub: Boolean(kernel),
          linkedPlugins: linkedPluginsMeta,
          socialModules: socialModulesMeta,
        }
      ),
    [theme.manifest.id, fields, kernel, linkedPluginsMeta, socialModulesMeta]
  );

  const preserveProjectDashboard = (next: Record<string, unknown>): Record<string, unknown> => {
    if (PROJECT_DASHBOARD_SETTINGS_KEY in next) return next;
    if (values[PROJECT_DASHBOARD_SETTINGS_KEY] !== undefined) {
      return {
        ...next,
        [PROJECT_DASHBOARD_SETTINGS_KEY]: values[PROJECT_DASHBOARD_SETTINGS_KEY],
      };
    }
    return next;
  };

  const applyImmediate = async (
    next: Record<string, unknown>,
    message?: { title: string; description?: string }
  ) => {
    if (!canManage) return;
    const payload = preserveProjectDashboard(next);
    if (onQuickApply) {
      await onQuickApply(payload, message);
    } else {
      await onSave(payload);
    }
  };

  const renderSpecialPanel = (
    section: ExtensionSettingsSection,
    selectSection: (sectionId: string) => void
  ) => {
    if (section.specialPanel === 'theme-plugins-hub') {
      return (
        <ThemePluginHubPanel
          theme={theme}
          canManage={canManage}
          onJumpToSection={selectSection}
        />
      );
    }

    if (section.specialPanel === 'linked-plugin-settings' && section.linkedPluginId) {
      return (
        <LinkedPluginSettingsPanel
          key={section.linkedPluginId}
          theme={theme}
          pluginId={section.linkedPluginId}
          canManage={canManage}
          onJumpToHub={() => selectSection('theme-plugins-hub')}
          onJumpToSection={selectSection}
        />
      );
    }

    if (section.specialPanel === 'social-module-settings' && section.socialModuleId) {
      return (
        <SocialMasterModuleSinglePanel
          key={section.socialModuleId}
          moduleId={section.socialModuleId}
          canManage={canManage}
          onJumpToMaster={() => selectSection('linked-plugin:valdevra-social-master')}
        />
      );
    }

    if (section.specialPanel === 'project-dashboard') {
      return (
        <ThemeProjectDashboardSettingsPanel
          theme={theme}
          values={mergedVals}
          projectId={activeProjectId ?? snapshot?.rootProjectId ?? 'project-default'}
          projectName={activeProject?.name}
          canManage={canManage}
          onApply={applyImmediate}
        />
      );
    }

    if (section.specialPanel === 'theme-presets') {
      return (
        <ThemePresetsPanel
          theme={theme}
          values={mergedVals}
          canManage={canManage}
          onApplyCustomizer={applyImmediate}
          onJumpToSection={selectSection}
        />
      );
    }

    if (section.specialPanel === 'store-demo') {
      const recipe = getThemeRecipe('valdevra-store-pro');
      const requiredIds = getRequiredPluginIdsForTheme('valdevra-store-pro');
      const linkedSet = new Set(linkedPluginsMeta.map((p) => p.id));
      const missingCount = requiredIds.filter((id) => !linkedSet.has(id)).length;

      return (
        <div className="space-y-5">
          {/* Universal Presets with Per-Preset Plugin Dependencies */}
          <ThemePresetsPanel
            theme={theme}
            values={mergedVals}
            canManage={canManage}
            onApplyCustomizer={applyImmediate}
            onJumpToSection={selectSection}
          />

          {/* 1-Click Full Store Demo Setup */}
          {recipe && kernel ? (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-3">
              <div>
                <h4 className="text-xs font-bold text-slate-900">
                  1-Click StoreValdevra Pro Demo Setup
                </h4>
                <p className="mt-0.5 text-[11px] text-slate-600 leading-relaxed">
                  {recipe.demoDescription}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={!canManage || storeDemoBusy}
                  onClick={async () => {
                    setStoreDemoBusy(true);
                    try {
                      if (missingCount > 0) {
                        await kernel.installRecommendedPluginsForTheme(
                          theme.manifest.id,
                          requiredIds
                        );
                      }
                      await kernel.applyThemeDemoConfig(
                        theme.manifest.id,
                        recipe.demoThemeCustomizer,
                        recipe.demoPluginSettings
                      );
                    } finally {
                      setStoreDemoBusy(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-45 cursor-pointer"
                >
                  <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
                  {storeDemoBusy
                    ? 'Configuring Store...'
                    : missingCount > 0
                      ? `Install ${missingCount} Plugins & Apply Demo`
                      : 'Apply Demo Store Configuration'}
                </button>
                <button
                  type="button"
                  onClick={() => selectSection('theme-plugins-hub')}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <Plug className="h-3.5 w-3.5" aria-hidden="true" />
                  Manage Linked Plugins ({linkedPluginsMeta.length})
                </button>
              </div>
            </div>
          ) : null}

          {/* Quick Storefront Layout Switcher */}
          <div className="space-y-2">
            <h4 className="text-xs font-semibold text-slate-900">Product Display Layouts</h4>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {(
                [
                  { id: 'cinema-posters', label: 'Movie Posters (2:3)' },
                  { id: 'boutique-grid', label: 'Boutique Grid' },
                  { id: 'editorial-bento', label: 'Editorial Bento' },
                  { id: 'catalog-list', label: 'Catalog List' },
                  { id: 'streaming-shelf', label: 'Streaming Shelves' },
                ] as const
              ).map((lay) => {
                const active = mergedVals.storeLayout === lay.id;
                return (
                  <button
                    key={lay.id}
                    type="button"
                    disabled={!canManage}
                    onClick={() =>
                      void applyImmediate(
                        { ...mergedVals, storeLayout: lay.id },
                        {
                          title: `Layout: ${lay.label}`,
                          description: 'Updated StoreValdevra Pro storefront display.',
                        }
                      )
                    }
                    className={`rounded-md border px-3 py-2 text-left text-xs font-medium transition-colors cursor-pointer disabled:opacity-40 ${
                      active
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {lay.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Quick Surface Mode Switcher */}
          <div className="space-y-2">
            <h4 className="text-xs font-semibold text-slate-900">Surface Color Mode</h4>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'obsidian-noir', label: 'Obsidian Noir', swatch: '#09090B' },
                  { id: 'porcelain-light', label: 'Porcelain Light', swatch: '#F7F6F2' },
                  { id: 'midnight-cobalt', label: 'Midnight Cobalt', swatch: '#070C1A' },
                ] as const
              ).map((mode) => {
                const active = mergedVals.colorMode === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    disabled={!canManage}
                    onClick={() =>
                      void applyImmediate(
                        { ...mergedVals, colorMode: mode.id },
                        {
                          title: `Surface: ${mode.label}`,
                          description: 'Switched StoreValdevra Pro palette mode.',
                        }
                      )
                    }
                    className={`inline-flex items-center gap-2 rounded-md border px-3 py-2 text-xs font-medium cursor-pointer disabled:opacity-40 ${
                      active
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span
                      className="h-3 w-3 rounded-full border border-slate-400/60 shrink-0"
                      style={{ backgroundColor: mode.swatch }}
                      aria-hidden="true"
                    />
                    <span className="truncate">{mode.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      );
    }

    if (section.specialPanel === 'cine-presets') {
      return (
        <div className="space-y-5">
          {/* Universal Theme Presets with Per-Preset Plugin Dependencies */}
          <ThemePresetsPanel
            theme={theme}
            values={mergedVals}
            canManage={canManage}
            onApplyCustomizer={applyImmediate}
            onJumpToSection={selectSection}
          />

          {/* 1-Click 10 Review Niche Presets */}
          <div className="border-t border-slate-100 pt-4 space-y-2.5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h4 className="text-xs font-semibold text-slate-900">
                  10 Review Niche Presets
                </h4>
                <p className="text-[11px] text-slate-500">
                  Instantly switches niche copy, default CTA text, article format, and signature gradient.
                </p>
              </div>
              <button
                type="button"
                disabled={!canManage}
                onClick={() =>
                  void applyImmediate(
                    { ...defaultVals },
                    {
                      title: 'CineReview defaults restored',
                      description: 'All theme presets, colors, and layouts returned to factory defaults.',
                    }
                  )
                }
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 whitespace-nowrap cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                <span>Reset Defaults</span>
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {REVIEW_NICHE_PRESETS.map((niche) => {
                const active = mergedVals.reviewPreset === niche.id;
                return (
                  <button
                    key={niche.id}
                    type="button"
                    disabled={!canManage}
                    aria-pressed={active}
                    onClick={() =>
                      void applyImmediate(
                        {
                          ...mergedVals,
                          reviewPreset: niche.id,
                          defaultArticleFormat: niche.defaultFormat,
                          affiliateButtonText: niche.defaultCtaText,
                          gradientPreset: 'custom',
                          gradientStartColor: niche.defaultGradient[0],
                          gradientEndColor: niche.defaultGradient[1],
                          affiliateButtonStartColor: niche.defaultGradient[0],
                          affiliateButtonEndColor: niche.defaultGradient[1],
                          accentColor: niche.defaultGradient[0],
                        },
                        {
                          title: `Applied ${niche.label} preset`,
                          description: 'Store headings, button CTA, and signature gradient updated.',
                        }
                      )
                    }
                    className={`flex items-center gap-2 rounded-md border px-3 py-2 text-left text-xs font-semibold transition-colors cursor-pointer disabled:opacity-40 ${
                      active
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <span
                      className="h-3 w-3 rounded-full shrink-0"
                      style={{
                        backgroundImage: `linear-gradient(135deg, ${niche.defaultGradient[0]}, ${niche.defaultGradient[1]})`,
                      }}
                      aria-hidden="true"
                    />
                    <span className="truncate">{niche.shortLabel}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 1-Click 6 Storefront Display Layouts */}
          <div className="border-t border-slate-100 pt-4 space-y-2.5">
            <div>
              <h4 className="text-xs font-semibold text-slate-900">
                Storefront Display Layout
              </h4>
              <p className="text-[11px] text-slate-500">
                Switch between movie showcase, vertical posters, magazine lead grid, horizontal video shelves, compact deal store, or split spotlight.
              </p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {(
                [
                  { id: 'cinema-showcase', label: 'Cinema Showcase' },
                  { id: 'poster-wall', label: 'Poster Wall' },
                  { id: 'magazine-grid', label: 'Magazine Grid' },
                  { id: 'video-shelf', label: 'Video Shelves' },
                  { id: 'compact-store', label: 'Compact Store' },
                  { id: 'split-spotlight', label: 'Split Spotlight' },
                ] as const
              ).map((layout) => {
                const active = mergedVals.storeLayout === layout.id;
                return (
                  <button
                    key={layout.id}
                    type="button"
                    disabled={!canManage}
                    aria-pressed={active}
                    onClick={() =>
                      void applyImmediate({
                        ...mergedVals,
                        storeLayout: layout.id,
                      })
                    }
                    className={`rounded-md border px-3 py-2 text-xs font-medium transition-colors text-left cursor-pointer disabled:opacity-40 ${
                      active
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {layout.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 1-Click 4 Surface Modes */}
          <div className="border-t border-slate-100 pt-4 space-y-2.5">
            <div>
              <h4 className="text-xs font-semibold text-slate-900">
                Surface Mode (4 Modes)
              </h4>
              <p className="text-[11px] text-slate-500">
                Choose dark theater ambiance or contrast-checked bright Studio Light.
              </p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(
                [
                  { id: 'cinema', label: 'Cinema', swatch: '#0B0D12' },
                  { id: 'slate', label: 'Slate', swatch: '#0F172A' },
                  { id: 'obsidian', label: 'Obsidian', swatch: '#050507' },
                  { id: 'studio-light', label: 'Studio Light', swatch: '#F8FAFC' },
                ] as const
              ).map((mode) => {
                const active = mergedVals.colorMode === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    disabled={!canManage}
                    aria-pressed={active}
                    onClick={() =>
                      void applyImmediate({
                        ...mergedVals,
                        colorMode: mode.id,
                      })
                    }
                    className={`inline-flex items-center gap-2 rounded-md border px-3 py-2 text-xs font-medium transition-colors cursor-pointer disabled:opacity-40 ${
                      active
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <span
                      className="h-3 w-3 rounded-full border border-slate-400/60 shrink-0"
                      style={{ backgroundColor: mode.swatch }}
                      aria-hidden="true"
                    />
                    <span className="truncate">{mode.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      );
    }

    if (section.specialPanel === 'theme-tokens') {
      return (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-md border border-slate-200 bg-slate-50/50 p-3">
              <span className="text-[11px] text-slate-500">Background</span>
              <div className="mt-1.5 flex items-center gap-2 font-mono text-slate-800">
                <span
                  className="h-4 w-4 rounded-sm border border-black/15 shrink-0"
                  style={{ backgroundColor: theme.tokens.colors.background }}
                />
                <span>{theme.tokens.colors.background}</span>
              </div>
            </div>
            <div className="rounded-md border border-slate-200 bg-slate-50/50 p-3">
              <span className="text-[11px] text-slate-500">Surface</span>
              <div className="mt-1.5 flex items-center gap-2 font-mono text-slate-800">
                <span
                  className="h-4 w-4 rounded-sm border border-black/15 shrink-0"
                  style={{ backgroundColor: theme.tokens.colors.surface }}
                />
                <span>{theme.tokens.colors.surface}</span>
              </div>
            </div>
            <div className="rounded-md border border-slate-200 bg-slate-50/50 p-3">
              <span className="text-[11px] text-slate-500">Default Accent</span>
              <div className="mt-1.5 flex items-center gap-2 font-mono text-slate-800">
                <span
                  className="h-4 w-4 rounded-sm border border-black/15 shrink-0"
                  style={{ backgroundColor: theme.tokens.colors.accent }}
                />
                <span>{theme.tokens.colors.accent}</span>
              </div>
            </div>
            <div className="rounded-md border border-slate-200 bg-slate-50/50 p-3">
              <span className="text-[11px] text-slate-500">Card Radius</span>
              <p className="mt-1.5 font-mono text-slate-800">{theme.tokens.radii.card}</p>
            </div>
          </div>

          <div className="rounded-md border border-slate-200 bg-slate-50/50 p-3.5 space-y-2 text-xs">
            <p className="font-semibold text-slate-800">SDK Manifest Details</p>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-[11px]">
              <dt className="text-slate-500">Theme ID</dt>
              <dd className="font-mono text-slate-800 truncate">{theme.manifest.id}</dd>
              <dt className="text-slate-500">Version / API</dt>
              <dd className="font-mono text-slate-800">
                v{theme.manifest.version} · API {theme.manifest.apiVersion}
              </dd>
              <dt className="text-slate-500">Author</dt>
              <dd className="text-slate-800 truncate">{theme.manifest.author}</dd>
              <dt className="text-slate-500">CSS Isolation</dt>
              <dd className="font-mono text-slate-800 truncate">
                [data-valdevra-surface=&quot;frontend&quot;]
              </dd>
            </dl>
            {theme.manifest.supports.widgetAreas.length > 0 ? (
              <div className="pt-2 border-t border-slate-200/80">
                <p className="text-[11px] text-slate-500">Supported Widget Areas</p>
                <p className="mt-0.5 font-mono text-[11px] text-slate-700 break-words">
                  {theme.manifest.supports.widgetAreas.join(', ')}
                </p>
              </div>
            ) : null}
          </div>

          {onRunSdkCheck ? (
            <button
              type="button"
              onClick={onRunSdkCheck}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Run SDK Contract Check</span>
            </button>
          ) : null}
        </div>
      );
    }

    return null;
  };

  if (compact) {
    return (
      <VerticalSchemaWorkspace
        key={theme.manifest.id}
        extensionName={theme.manifest.name}
        extensionKind="theme"
        extensionId={theme.manifest.id}
        initialSectionId={initialSectionId}
        sections={sections}
        schema={theme.customizerSchema}
        values={mergedVals}
        defaults={defaultVals}
        submitLabel="Save Theme"
        disabled={!canManage}
        compact
        onSubmit={onSave}
        onResetDefaults={() =>
          applyImmediate(
            { ...defaultVals },
            {
              title: `${theme.manifest.name} defaults restored`,
              description: 'All theme settings returned to defaults.',
            }
          )
        }
        renderSpecialPanel={renderSpecialPanel}
      />
    );
  }

  if (fullPage) {
    return (
      <VerticalSchemaWorkspace
        key={theme.manifest.id}
        extensionName={theme.manifest.name}
        extensionKind="theme"
        extensionId={theme.manifest.id}
        initialSectionId={initialSectionId}
        onSectionChange={onSectionChange}
        sections={sections}
        schema={theme.customizerSchema}
        values={mergedVals}
        defaults={defaultVals}
        submitLabel="Save Settings"
        disabled={!canManage}
        fullPage
        onSubmit={onSave}
        onResetDefaults={() =>
          applyImmediate(
            { ...defaultVals },
            {
              title: `${theme.manifest.name} defaults restored`,
              description: 'All theme settings returned to defaults.',
            }
          )
        }
        renderSpecialPanel={renderSpecialPanel}
      />
    );
  }

  return (
    <div className="flex h-full flex-col min-h-0">
      {/* Drawer Header */}
      <div className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-200 bg-white px-5 py-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold text-slate-900 truncate">
              {theme.manifest.name}
            </h2>
            {isActive ? (
              <span className="text-[11px] font-semibold text-emerald-700">· Active</span>
            ) : null}
          </div>
          <p className="mt-0.5 text-xs text-slate-600 line-clamp-2">
            {theme.manifest.description}
          </p>
          <p className="mt-1 font-mono text-[11px] text-slate-400 truncate">
            {theme.manifest.id} · v{theme.manifest.version} · API {theme.manifest.apiVersion}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!inAccount && onAddToAccount ? (
            <button
              type="button"
              disabled={!canManage}
              onClick={() => void onAddToAccount()}
              className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap cursor-pointer"
            >
              Add to Account
            </button>
          ) : !isActive && onActivate ? (
            <button
              type="button"
              disabled={!canManage}
              onClick={() => void onActivate()}
              className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap cursor-pointer"
            >
              Activate Theme
            </button>
          ) : null}
          {onClose ? (
            <button
              type="button"
              aria-label="Close theme settings"
              onClick={onClose}
              className="rounded-md border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>

      {/* Expandable Icon-Only Vertical Menu + Settings Panel */}
      <VerticalSchemaWorkspace
        key={theme.manifest.id}
        extensionName={theme.manifest.name}
        extensionKind="theme"
        extensionId={theme.manifest.id}
        initialSectionId={initialSectionId}
        onSectionChange={onSectionChange}
        sections={sections}
        schema={theme.customizerSchema}
        values={mergedVals}
        defaults={defaultVals}
        submitLabel="Save Settings"
        disabled={!canManage}
        onSubmit={async (next) => {
        await onSave(preserveProjectDashboard(next));
      }}
        onResetDefaults={() =>
          applyImmediate(
            { ...defaultVals },
            {
              title: `${theme.manifest.name} defaults restored`,
              description: 'All theme settings returned to defaults.',
            }
          )
        }
        renderSpecialPanel={renderSpecialPanel}
      />
    </div>
  );
}

/* ========================================================================== */
/* PLUGIN SETTINGS STUDIO (reused across PluginsManager, Catalog, Settings)   */
/* ========================================================================== */

interface PluginSettingsStudioProps {
  plugin: ValdevraPlugin;
  settingsSchema?: ValdevraSettingsSchema;
  settingsValues?: Record<string, unknown>;
  settingsDefaults?: Record<string, unknown>;
  canManage: boolean;
  isActive: boolean;
  isCore?: boolean;
  isHidden?: boolean;
  inAccount?: boolean;
  trackedDisposals?: number;
  compact?: boolean;
  fullPage?: boolean;
  initialSectionId?: string;
  onSectionChange?: (sectionId: string) => void;
  onSave?: (next: Record<string, unknown>) => Promise<unknown> | void;
  onToggleActive?: () => Promise<unknown> | void;
  onToggleHidden?: () => Promise<unknown> | void;
  onAddToAccount?: () => Promise<unknown> | void;
  onRunSdkCheck?: () => void;
  onClose?: () => void;
}

export function PluginSettingsStudio({
  plugin,
  settingsSchema,
  settingsValues,
  settingsDefaults,
  canManage,
  isActive,
  isCore = false,
  isHidden = false,
  inAccount = true,
  trackedDisposals = 0,
  compact = false,
  fullPage = false,
  initialSectionId,
  onSectionChange,
  onSave,
  onToggleActive,
  onToggleHidden,
  onAddToAccount,
  onRunSdkCheck,
  onClose,
}: PluginSettingsStudioProps) {
  const fields = useMemo(
    () => (settingsSchema ? inspectZodObject(settingsSchema) : []),
    [settingsSchema]
  );

  const sections = useMemo(
    () =>
      buildPluginSettingsSections(
        plugin.manifest.id,
        fields.map((f) => f.key),
        { includeManifestPanel: !compact }
      ),
    [plugin.manifest.id, fields, compact]
  );

  const mergedVals = useMemo(
    () => ({ ...(settingsDefaults ?? {}), ...(settingsValues ?? {}) }),
    [settingsDefaults, settingsValues]
  );

  const renderSpecialPanel = (section: ExtensionSettingsSection) => {
    if (section.specialPanel === 'plugin-manifest') {
      return (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 text-xs">
            <div className="rounded-md border border-slate-200 bg-slate-50/50 p-3 space-y-1">
              <p className="font-semibold text-slate-700">Declared Permissions</p>
              <p className="font-mono text-[11px] text-slate-600 break-words">
                {plugin.manifest.permissions.length > 0
                  ? plugin.manifest.permissions.join(', ')
                  : 'None'}
              </p>
            </div>
            <div className="rounded-md border border-slate-200 bg-slate-50/50 p-3 space-y-1">
              <p className="font-semibold text-slate-700">Runtime Isolation</p>
              <p className="font-mono text-[11px] text-slate-600">
                Author: {plugin.manifest.author}
              </p>
              <p className="font-mono text-[11px] text-slate-600">
                Tracked Disposals: <span className="tabular-nums">{trackedDisposals}</span>
              </p>
            </div>
          </div>

          <div className="rounded-md border border-slate-200 bg-slate-50/50 p-3.5 text-xs space-y-1.5">
            <p className="font-semibold text-slate-700">Package Metadata</p>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-[11px]">
              <dt className="text-slate-500">Plugin ID</dt>
              <dd className="font-mono text-slate-800 truncate">{plugin.manifest.id}</dd>
              <dt className="text-slate-500">Version</dt>
              <dd className="font-mono text-slate-800">v{plugin.manifest.version}</dd>
              <dt className="text-slate-500">SDK API</dt>
              <dd className="font-mono text-slate-800">{plugin.manifest.apiVersion}</dd>
              <dt className="text-slate-500">Status</dt>
              <dd className="text-slate-800">
                {isCore ? 'Core Module' : isActive ? 'Active' : 'Inactive'}
                {isHidden ? ' · Hidden' : ''}
              </dd>
            </dl>
          </div>

          {onRunSdkCheck ? (
            <button
              type="button"
              onClick={onRunSdkCheck}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Run SDK Check</span>
            </button>
          ) : null}
        </div>
      );
    }
    return null;
  };

  if (compact) {
    return (
      <VerticalSchemaWorkspace
        key={plugin.manifest.id}
        extensionName={plugin.manifest.name}
        extensionKind="plugin"
        extensionId={plugin.manifest.id}
        sections={sections}
        schema={settingsSchema}
        values={mergedVals}
        defaults={settingsDefaults}
        submitLabel="Save Settings"
        disabled={!canManage}
        compact
        onSubmit={onSave}
        onResetDefaults={
          settingsDefaults && onSave ? () => onSave({ ...settingsDefaults }) : undefined
        }
        renderSpecialPanel={renderSpecialPanel}
      />
    );
  }

  if (fullPage) {
    return (
      <VerticalSchemaWorkspace
        key={plugin.manifest.id}
        extensionName={plugin.manifest.name}
        extensionKind="plugin"
        extensionId={plugin.manifest.id}
        initialSectionId={initialSectionId}
        onSectionChange={onSectionChange}
        sections={sections}
        schema={settingsSchema}
        values={mergedVals}
        defaults={settingsDefaults}
        submitLabel="Save Settings"
        disabled={!canManage}
        fullPage
        noticeText={
          !isActive && !isCore && settingsSchema
            ? 'This plugin is currently inactive. Your saved settings will apply automatically when activated.'
            : undefined
        }
        onSubmit={onSave}
        onResetDefaults={
          settingsDefaults && onSave ? () => onSave({ ...settingsDefaults }) : undefined
        }
        renderSpecialPanel={renderSpecialPanel}
      />
    );
  }

  return (
    <div className="flex h-full flex-col min-h-0">
      {/* Drawer Header */}
      <div className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-200 bg-white px-5 py-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold text-slate-900 truncate">
              {plugin.manifest.name}
            </h2>
            <span
              className={`text-[11px] font-semibold ${
                isCore ? 'text-slate-500' : isActive ? 'text-emerald-700' : 'text-amber-700'
              }`}
            >
              · {isCore ? 'Core Module' : isActive ? 'Active' : 'Inactive'}
              {isHidden ? ' · Hidden' : ''}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-slate-600 line-clamp-2">
            {plugin.manifest.description}
          </p>
          <p className="mt-1 font-mono text-[11px] text-slate-400 truncate">
            {plugin.manifest.id} · v{plugin.manifest.version} · API {plugin.manifest.apiVersion}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 shrink-0">
          {!inAccount && onAddToAccount ? (
            <button
              type="button"
              disabled={!canManage}
              onClick={() => void onAddToAccount()}
              className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap cursor-pointer"
            >
              Add to Account
            </button>
          ) : !isCore ? (
            <>
              {onToggleActive ? (
                <button
                  type="button"
                  disabled={!canManage}
                  onClick={() => void onToggleActive()}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap disabled:opacity-40 cursor-pointer ${
                    isActive
                      ? 'border border-red-300 bg-red-50 text-red-800 hover:bg-red-100'
                      : 'bg-slate-900 text-white hover:bg-slate-800'
                  }`}
                >
                  {isActive ? 'Deactivate' : 'Activate'}
                </button>
              ) : null}
              {onToggleHidden ? (
                <button
                  type="button"
                  disabled={!canManage}
                  onClick={() => void onToggleHidden()}
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap disabled:opacity-40 cursor-pointer"
                >
                  {isHidden ? 'Show' : 'Hide'}
                </button>
              ) : null}
            </>
          ) : null}
          {onClose ? (
            <button
              type="button"
              aria-label="Close plugin settings"
              onClick={onClose}
              className="rounded-md border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>

      {/* Expandable Icon-Only Vertical Menu + Settings Panel */}
      <VerticalSchemaWorkspace
        key={plugin.manifest.id}
        extensionName={plugin.manifest.name}
        extensionKind="plugin"
        extensionId={plugin.manifest.id}
        initialSectionId={initialSectionId}
        onSectionChange={onSectionChange}
        sections={sections}
        schema={settingsSchema}
        values={mergedVals}
        defaults={settingsDefaults}
        submitLabel="Save Settings"
        disabled={!canManage}
        noticeText={
          !isActive && !isCore && settingsSchema
            ? 'This plugin is currently inactive. Your saved settings will apply automatically when activated.'
            : undefined
        }
        onSubmit={onSave}
        onResetDefaults={
          settingsDefaults && onSave ? () => onSave({ ...settingsDefaults }) : undefined
        }
        renderSpecialPanel={renderSpecialPanel}
      />
    </div>
  );
}
