import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  EyeOff,
  ExternalLink,
  LayoutDashboard,
  Palette,
  Plus,
  Settings,
  Tag,
} from '@/src/valdevra/iconsReact';
import type { ValdevraDashboardWidgetLayoutItem } from '@cmsvaldevra/sdk';
import { DEFAULT_DASHBOARD_THEME_ID } from '@/src/catalog/dashboardThemesCatalog';
import {
  DASHBOARD_WIDGET_CATALOG,
  WEBSITE_WIDGET_CATALOG,
  isDashboardWidgetCompatible,
  isWebsiteWidgetCompatible,
} from '@/src/catalog/widgetsCatalog';
import type { KernelSnapshot, ValdevraKernel } from '@/src/core/kernel';
import { navigateWithValdevra } from '@/src/core/navigation';
import { cmsRoutes } from '@/src/core/routes';
import {
  autoCaptureComponentFeaturedImage,
  buildSnapshotKey,
  useComponentSnapshots,
  type ComponentSnapshotInput,
} from '@/src/core/componentSnapshots';
import { CatalogSnapshotBar } from '../snapshots/CatalogSnapshotBar';
import { FeaturedImageBanner } from '../snapshots/FeaturedImageBanner';
import {
  buildCatalogItemKey,
  itemMatchesTag,
  moveCatalogItem,
  reorderCatalogItemsByDrop,
  resolveItemCategory,
  resolveItemPinned,
  resolveItemTags,
  saveCatalogOrganizationState,
  sortCatalogItemsByMode,
  useCatalogOrganization,
  type CatalogSortMode,
  type CatalogStatusFilter,
} from '@/src/catalog/catalogOrganization';
import { CatalogTagChips } from '../CatalogTagChips';
import { CatalogArrangeControls } from '../CatalogArrangeControls';
import type { CatalogOrganizerTarget } from '../CatalogItemOrganizerModal';
import {
  DashboardWidgetPreview,
  WebsiteWidgetPreview,
  type PreviewPalette,
} from './WidgetCardPreview';

interface CatalogWidgetsTabProps {
  surface: 'website' | 'dashboard';
  search: string;
  categoryFilter: string;
  activeTag?: string;
  sortMode?: CatalogSortMode;
  statusFilter?: CatalogStatusFilter;
  suggestedTags?: readonly string[];
  onSelectTag?: (tag: string) => void;
  arrangeMode?: boolean;
  onEditItem?: (target: CatalogOrganizerTarget) => void;
  kernel: ValdevraKernel;
  snapshot: KernelSnapshot;
  canManage: boolean;
}

export function CatalogWidgetsTab({
  surface,
  search,
  categoryFilter,
  activeTag = '',
  sortMode = 'manual',
  statusFilter = 'all',
  suggestedTags,
  onSelectTag,
  arrangeMode = false,
  onEditItem,
  kernel,
  snapshot,
  canManage,
}: CatalogWidgetsTabProps) {
  const activeSiteThemeId = snapshot.activeThemeId;
  const activeDashThemeId = snapshot.activeDashboardThemeId || DEFAULT_DASHBOARD_THEME_ID;

  const [selectedSiteThemeId, setSelectedSiteThemeId] = useState<string>(activeSiteThemeId);
  const [selectedDashThemeId, setSelectedDashThemeId] = useState<string>(activeDashThemeId);
  const [compatibleOnly, setCompatibleOnly] = useState<boolean>(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [dragKey, setDragKey] = useState<string | null>(null);
  const [dragOverKey, setDragOverKey] = useState<string | null>(null);
  const snapshots = useComponentSnapshots();
  const orgState = useCatalogOrganization();

  const siteThemes = useMemo(() => kernel.getThemeCatalog().map((c) => c.theme), [kernel]);
  const dashThemes = useMemo(() => kernel.getDashboardThemeCatalog().map((c) => c.theme), [kernel]);

  const effectiveSiteTheme =
    siteThemes.find((t) => t.manifest.id === selectedSiteThemeId) ??
    kernel.getThemeById(activeSiteThemeId) ??
    siteThemes[0];

  const effectiveDashTheme =
    dashThemes.find((t) => t.manifest.id === selectedDashThemeId) ??
    kernel.getDashboardThemeById(activeDashThemeId) ??
    dashThemes[0];

  const sitePalette: PreviewPalette = effectiveSiteTheme
    ? {
        background: effectiveSiteTheme.tokens.colors.background,
        surface: effectiveSiteTheme.tokens.colors.surface,
        surfaceMuted: effectiveSiteTheme.tokens.colors.surfaceMuted,
        text: effectiveSiteTheme.tokens.colors.text,
        textMuted: effectiveSiteTheme.tokens.colors.textMuted,
        border: effectiveSiteTheme.tokens.colors.border,
        accent: effectiveSiteTheme.tokens.colors.accent,
        accentText: effectiveSiteTheme.tokens.colors.accentText,
        cardRadius: effectiveSiteTheme.tokens.radii.card,
        displayFont: effectiveSiteTheme.tokens.typography.displayFont,
      }
    : {
        background: '#ffffff',
        surface: '#f8fafc',
        surfaceMuted: '#f1f5f9',
        text: '#0f172a',
        textMuted: '#475569',
        border: '#e2e8f0',
        accent: '#0f172a',
        accentText: '#ffffff',
        cardRadius: '0.5rem',
      };

  const dashPalette: PreviewPalette = effectiveDashTheme
    ? {
        background: effectiveDashTheme.tokens.colors.background,
        surface: effectiveDashTheme.tokens.colors.surface,
        surfaceMuted: effectiveDashTheme.tokens.colors.surfaceMuted,
        text: effectiveDashTheme.tokens.colors.text,
        textMuted: effectiveDashTheme.tokens.colors.textMuted,
        border: effectiveDashTheme.tokens.colors.border,
        accent: effectiveDashTheme.tokens.colors.accent,
        accentText: effectiveDashTheme.tokens.colors.accentText,
        cardRadius: effectiveDashTheme.tokens.radii.card,
      }
    : sitePalette;

  const dashPrefs = kernel.getDashboardPreferences(
    effectiveDashTheme?.manifest.id ?? activeDashThemeId
  );

  const toggleDashboardWidget = async (
    widgetId: string,
    defaultSize: 'half' | 'full',
    enable: boolean
  ) => {
    const targetThemeId = effectiveDashTheme?.manifest.id ?? activeDashThemeId;
    const currentOrder: ValdevraDashboardWidgetLayoutItem[] = [...dashPrefs.widgetOrder];
    const existingIdx = currentOrder.findIndex((w) => w.id === widgetId);
    let nextOrder: ValdevraDashboardWidgetLayoutItem[];
    if (enable) {
      if (existingIdx >= 0) {
        nextOrder = currentOrder.map((w) => (w.id === widgetId ? { ...w, visible: true } : w));
      } else {
        nextOrder = [...currentOrder, { id: widgetId, size: defaultSize, visible: true }];
      }
    } else {
      nextOrder = currentOrder.map((w) => (w.id === widgetId ? { ...w, visible: false } : w));
    }
    await kernel.updateDashboardPreferences(targetThemeId, {
      ...dashPrefs,
      widgetOrder: nextOrder,
    });
    kernel.notify({
      title: enable
        ? `Added widget to ${effectiveDashTheme?.manifest.name ?? targetThemeId}`
        : `Hidden widget from ${effectiveDashTheme?.manifest.name ?? targetThemeId}`,
      variant: 'success',
    });
  };

  const handleCopySnippet = async (id: string, snippet: string, snapshotInput?: ComponentSnapshotInput) => {
    try {
      await navigator.clipboard.writeText(snippet);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1800);
      if (snapshotInput) {
        void autoCaptureComponentFeaturedImage(kernel, snapshotInput, { quiet: true, isAutoTrigger: true });
      }
      kernel.notify({ title: 'Widget snippet copied', variant: 'success' });
    } catch {
      kernel.notify({
        title: 'Copy unavailable',
        description: snippet,
        variant: 'default',
      });
    }
  };

  const buildDashWidgetInput = (
    widget: (typeof DASHBOARD_WIDGET_CATALOG)[number]
  ): ComponentSnapshotInput => ({
    kind: 'dashboard-widget',
    id: widget.id,
    title: widget.title,
    description: widget.description,
    category: widget.category,
    badge: widget.defaultSize.toUpperCase(),
    tags: widget.tags,
    previewKind: widget.previewKind,
    palette: dashPalette,
    themeName: effectiveDashTheme?.manifest.name ?? activeDashThemeId,
  });

  const buildSiteWidgetInput = (
    widget: (typeof WEBSITE_WIDGET_CATALOG)[number]
  ): ComponentSnapshotInput => ({
    kind: 'website-widget',
    id: widget.id,
    title: widget.title,
    description: widget.description,
    category: widget.category,
    badge: widget.slotTarget,
    tags: widget.tags,
    previewKind: widget.previewKind,
    palette: sitePalette,
    themeName: effectiveSiteTheme?.manifest.name ?? activeSiteThemeId,
  });

  if (surface === 'dashboard') {
    const filteredDash = DASHBOARD_WIDGET_CATALOG.filter((item) => {
      const effCat = resolveItemCategory(orgState, 'dashboard-widget', item.id, item.category);
      const effTags = resolveItemTags(orgState, 'dashboard-widget', item.id, item.tags);
      if (categoryFilter !== 'All' && effCat !== categoryFilter) return false;
      if (activeTag && !itemMatchesTag(effTags, activeTag)) return false;
      if (
        compatibleOnly &&
        effectiveDashTheme &&
        !isDashboardWidgetCompatible(item, effectiveDashTheme.manifest.id)
      ) {
        return false;
      }
      const isPinned = resolveItemPinned(orgState, 'dashboard-widget', item.id);
      const layoutEntry = dashPrefs.widgetOrder.find((w) => w.id === item.id);
      const isActiveInDash = Boolean(layoutEntry?.visible);
      if (statusFilter === 'active' && !isActiveInDash) return false;
      if (statusFilter === 'inactive' && isActiveInDash) return false;
      if (statusFilter === 'pinned' && !isPinned) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          item.title.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q) ||
          effCat.toLowerCase().includes(q) ||
          effTags.some((t) => t.toLowerCase().includes(q))
        );
      }
      return true;
    });
    const items = sortCatalogItemsByMode(
      filteredDash,
      (w) => buildCatalogItemKey('dashboard-widget', w.id),
      (w) => w.title,
      (w) => Boolean(dashPrefs.widgetOrder.find((entry) => entry.id === w.id)?.visible),
      orgState,
      sortMode
    );
    const orderedKeys = items.map((w) => buildCatalogItemKey('dashboard-widget', w.id));
    const dashCategories = Array.from(
      new Set(
        DASHBOARD_WIDGET_CATALOG.map((w) =>
          resolveItemCategory(orgState, 'dashboard-widget', w.id, w.category)
        )
      )
    );

    return (
      <div className="space-y-4">
        {/* Live Theme Style & Compatibility Toolbar */}
        <div className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5 min-w-0">
            <LayoutDashboard className="h-4 w-4 text-slate-600 shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-900">
                Preview &amp; Configure for Dashboard Theme
              </p>
              <p className="text-[11px] text-slate-500">
                Previews adapt live to the selected theme&apos;s palette and corner radius.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Select dashboard theme for preview and configuration"
              value={effectiveDashTheme?.manifest.id ?? ''}
              onChange={(e) => setSelectedDashThemeId(e.target.value)}
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800"
            >
              {dashThemes.map((t) => (
                <option key={t.manifest.id} value={t.manifest.id}>
                  {t.manifest.name}
                  {t.manifest.id === activeDashThemeId ? ' (Active)' : ''}
                </option>
              ))}
            </select>

            <label className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={compatibleOnly}
                onChange={(e) => setCompatibleOnly(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-300"
              />
              Compatible only
            </label>
          </div>
        </div>

        <CatalogSnapshotBar
          kernel={kernel}
          kind="dashboard-widget"
          label="Dashboard Widgets"
          items={items.map((w) => buildDashWidgetInput(w))}
          snapshots={snapshots}
        />

        {items.length === 0 ? (
          <p className="rounded-lg border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
            No dashboard widgets match your filters.
          </p>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {items.map((widget, idx) => {
              const itemKey = buildCatalogItemKey('dashboard-widget', widget.id);
              const effCat = resolveItemCategory(orgState, 'dashboard-widget', widget.id, widget.category);
              const effTags = resolveItemTags(orgState, 'dashboard-widget', widget.id, widget.tags);
              const isPinned = resolveItemPinned(orgState, 'dashboard-widget', widget.id);
              const isCompatible =
                !effectiveDashTheme ||
                isDashboardWidgetCompatible(widget, effectiveDashTheme.manifest.id);
              const layoutEntry = dashPrefs.widgetOrder.find((w) => w.id === widget.id);
              const isActiveInDash = Boolean(layoutEntry?.visible);
              const dashWidgetInput = buildDashWidgetInput(widget);
              const openEditor = () =>
                onEditItem?.({
                  kind: 'dashboard-widget',
                  id: widget.id,
                  name: widget.title,
                  defaultCategory: widget.category,
                  defaultTags: widget.tags,
                  availableCategories: dashCategories,
                  suggestedTags: suggestedTags && suggestedTags.length > 0 ? suggestedTags : effTags,
                });

              return (
                <article
                  key={widget.id}
                  draggable={arrangeMode && canManage}
                  onDragStart={() => arrangeMode && setDragKey(itemKey)}
                  onDragOver={(e) => {
                    if (arrangeMode && dragKey && dragKey !== itemKey) {
                      e.preventDefault();
                      if (dragOverKey !== itemKey) setDragOverKey(itemKey);
                    }
                  }}
                  onDragLeave={() => {
                    if (dragOverKey === itemKey) setDragOverKey(null);
                  }}
                  onDrop={(e) => {
                    if (!arrangeMode || !dragKey || dragKey === itemKey) return;
                    e.preventDefault();
                    saveCatalogOrganizationState(
                      reorderCatalogItemsByDrop(orgState, orderedKeys, dragKey, itemKey)
                    );
                    setDragKey(null);
                    setDragOverKey(null);
                  }}
                  onDragEnd={() => {
                    setDragKey(null);
                    setDragOverKey(null);
                  }}
                  className={`flex flex-col justify-between rounded-lg border bg-white p-4 space-y-3 transition-shadow ${
                    dragOverKey === itemKey
                      ? 'border-sky-500 ring-2 ring-sky-400/60'
                      : isPinned
                        ? 'border-sky-300 ring-1 ring-sky-100'
                        : 'border-slate-200'
                  } ${arrangeMode && canManage ? 'cursor-grab active:cursor-grabbing' : ''} ${
                    dragKey === itemKey ? 'opacity-60' : ''
                  }`}
                >
                  <div className="space-y-3">
                    {arrangeMode && canManage ? (
                      <CatalogArrangeControls
                        label={widget.title}
                        position={idx}
                        total={items.length}
                        pinned={isPinned}
                        onMoveUp={() =>
                          saveCatalogOrganizationState(
                            moveCatalogItem(orgState, orderedKeys, itemKey, 'up')
                          )
                        }
                        onMoveDown={() =>
                          saveCatalogOrganizationState(
                            moveCatalogItem(orgState, orderedKeys, itemKey, 'down')
                          )
                        }
                        onPinTop={() =>
                          saveCatalogOrganizationState(
                            moveCatalogItem(orgState, orderedKeys, itemKey, 'top')
                          )
                        }
                        onEdit={openEditor}
                      />
                    ) : null}
                    <FeaturedImageBanner
                      kernel={kernel}
                      input={dashWidgetInput}
                      snapshotRecord={snapshots[buildSnapshotKey('dashboard-widget', widget.id)]}
                      fallback={
                        <div className="flex h-full items-center justify-center p-2">
                          <DashboardWidgetPreview kind={widget.previewKind} palette={dashPalette} />
                        </div>
                      }
                    />
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-sm font-semibold text-slate-900">{widget.title}</h3>
                        <span className="shrink-0 font-mono text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                          {widget.defaultSize}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {effCat} · {widget.isCore ? 'Core Widget' : 'Adaptive Widget'} ·{' '}
                        {isCompatible ? (
                          <span className="text-emerald-700 font-medium">Compatible</span>
                        ) : (
                          <span className="text-amber-700 font-medium">Best on other themes</span>
                        )}
                      </p>
                    </div>
                    <p className="text-xs leading-relaxed text-slate-600">{widget.description}</p>
                    <CatalogTagChips
                      tags={effTags}
                      activeTag={activeTag}
                      onSelectTag={onSelectTag}
                      maxVisible={5}
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    <div className="flex flex-wrap items-center gap-2">
                      {isActiveInDash ? (
                        <button
                          type="button"
                          disabled={!canManage}
                          onClick={() =>
                            void toggleDashboardWidget(widget.id, widget.defaultSize, false)
                          }
                          className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                        >
                          <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                          Hide from Dashboard
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={!canManage}
                          onClick={async () => {
                            await toggleDashboardWidget(widget.id, widget.defaultSize, true);
                            void autoCaptureComponentFeaturedImage(kernel, dashWidgetInput, { quiet: true, isAutoTrigger: true });
                          }}
                          className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          Add to Dashboard
                        </button>
                      )}
                      {canManage && onEditItem ? (
                        <button
                          type="button"
                          onClick={openEditor}
                          title={`Edit tags & category for ${widget.title}`}
                          aria-label={`Edit tags and category for ${widget.title}`}
                          className="inline-flex items-center justify-center rounded-md border border-slate-300 bg-white p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                        >
                          <Tag className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      ) : null}
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        navigateWithValdevra(
                          snapshot.activeProjectContextId
                            ? cmsRoutes.project(snapshot.activeProjectContextId)
                            : cmsRoutes.admin()
                        )
                      }
                      className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline"
                    >
                      Open
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // Website Theme Widgets
  const filteredWebsite = WEBSITE_WIDGET_CATALOG.filter((item) => {
    const effCat = resolveItemCategory(orgState, 'website-widget', item.id, item.category);
    const effTags = resolveItemTags(orgState, 'website-widget', item.id, item.tags);
    if (categoryFilter !== 'All' && effCat !== categoryFilter) return false;
    if (activeTag && !itemMatchesTag(effTags, activeTag)) return false;
    if (
      compatibleOnly &&
      effectiveSiteTheme &&
      !isWebsiteWidgetCompatible(item, effectiveSiteTheme.manifest.id)
    ) {
      return false;
    }
    const isPinned = resolveItemPinned(orgState, 'website-widget', item.id);
    const isCompatibleWithTheme =
      !effectiveSiteTheme || isWebsiteWidgetCompatible(item, effectiveSiteTheme.manifest.id);
    if (statusFilter === 'active' && !isCompatibleWithTheme) return false;
    if (statusFilter === 'inactive' && isCompatibleWithTheme) return false;
    if (statusFilter === 'pinned' && !isPinned) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        effCat.toLowerCase().includes(q) ||
        item.slotTarget.toLowerCase().includes(q) ||
        effTags.some((t) => t.toLowerCase().includes(q))
      );
    }
    return true;
  });
  const websiteItems = sortCatalogItemsByMode(
    filteredWebsite,
    (w) => buildCatalogItemKey('website-widget', w.id),
    (w) => w.title,
    (w) => !effectiveSiteTheme || isWebsiteWidgetCompatible(w, effectiveSiteTheme.manifest.id),
    orgState,
    sortMode
  );
  const websiteOrderedKeys = websiteItems.map((w) => buildCatalogItemKey('website-widget', w.id));
  const websiteCategories = Array.from(
    new Set(
      WEBSITE_WIDGET_CATALOG.map((w) =>
        resolveItemCategory(orgState, 'website-widget', w.id, w.category)
      )
    )
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2.5 min-w-0">
          <Palette className="h-4 w-4 text-slate-600 shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-900">
              Live Style Preview by Website Theme
            </p>
            <p className="text-[11px] text-slate-500">
              Switch themes to see every widget automatically adopt fonts, colors, and radii.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Select website theme for preview"
            value={effectiveSiteTheme?.manifest.id ?? ''}
            onChange={(e) => setSelectedSiteThemeId(e.target.value)}
            className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800"
          >
            {siteThemes.map((t) => (
              <option key={t.manifest.id} value={t.manifest.id}>
                {t.manifest.name}
                {t.manifest.id === activeSiteThemeId ? ' (Active)' : ''}
              </option>
            ))}
          </select>

          <label className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={compatibleOnly}
              onChange={(e) => setCompatibleOnly(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-slate-300"
            />
            Compatible only
          </label>
        </div>
      </div>

      <CatalogSnapshotBar
        kernel={kernel}
        kind="website-widget"
        label="Website Widgets"
        items={websiteItems.map((w) => buildSiteWidgetInput(w))}
        snapshots={snapshots}
      />

      {websiteItems.length === 0 ? (
        <p className="rounded-lg border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
          No website widgets match your filters.
        </p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {websiteItems.map((widget, idx) => {
            const itemKey = buildCatalogItemKey('website-widget', widget.id);
            const effCat = resolveItemCategory(orgState, 'website-widget', widget.id, widget.category);
            const effTags = resolveItemTags(orgState, 'website-widget', widget.id, widget.tags);
            const isPinned = resolveItemPinned(orgState, 'website-widget', widget.id);
            const isCompatible =
              !effectiveSiteTheme ||
              isWebsiteWidgetCompatible(widget, effectiveSiteTheme.manifest.id);
            const copied = copiedId === widget.id;
            const siteWidgetInput = buildSiteWidgetInput(widget);
            const openEditor = () =>
              onEditItem?.({
                kind: 'website-widget',
                id: widget.id,
                name: widget.title,
                defaultCategory: widget.category,
                defaultTags: widget.tags,
                availableCategories: websiteCategories,
                suggestedTags: suggestedTags && suggestedTags.length > 0 ? suggestedTags : effTags,
              });

            return (
              <article
                key={widget.id}
                draggable={arrangeMode && canManage}
                onDragStart={() => arrangeMode && setDragKey(itemKey)}
                onDragOver={(e) => {
                  if (arrangeMode && dragKey && dragKey !== itemKey) {
                    e.preventDefault();
                    if (dragOverKey !== itemKey) setDragOverKey(itemKey);
                  }
                }}
                onDragLeave={() => {
                  if (dragOverKey === itemKey) setDragOverKey(null);
                }}
                onDrop={(e) => {
                  if (!arrangeMode || !dragKey || dragKey === itemKey) return;
                  e.preventDefault();
                  saveCatalogOrganizationState(
                    reorderCatalogItemsByDrop(orgState, websiteOrderedKeys, dragKey, itemKey)
                  );
                  setDragKey(null);
                  setDragOverKey(null);
                }}
                onDragEnd={() => {
                  setDragKey(null);
                  setDragOverKey(null);
                }}
                className={`flex flex-col justify-between rounded-lg border bg-white p-4 space-y-3 transition-shadow ${
                  dragOverKey === itemKey
                    ? 'border-sky-500 ring-2 ring-sky-400/60'
                    : isPinned
                      ? 'border-sky-300 ring-1 ring-sky-100'
                      : 'border-slate-200'
                } ${arrangeMode && canManage ? 'cursor-grab active:cursor-grabbing' : ''} ${
                  dragKey === itemKey ? 'opacity-60' : ''
                }`}
              >
                <div className="space-y-3">
                  {arrangeMode && canManage ? (
                    <CatalogArrangeControls
                      label={widget.title}
                      position={idx}
                      total={websiteItems.length}
                      pinned={isPinned}
                      onMoveUp={() =>
                        saveCatalogOrganizationState(
                          moveCatalogItem(orgState, websiteOrderedKeys, itemKey, 'up')
                        )
                      }
                      onMoveDown={() =>
                        saveCatalogOrganizationState(
                          moveCatalogItem(orgState, websiteOrderedKeys, itemKey, 'down')
                        )
                      }
                      onPinTop={() =>
                        saveCatalogOrganizationState(
                          moveCatalogItem(orgState, websiteOrderedKeys, itemKey, 'top')
                        )
                      }
                      onEdit={openEditor}
                    />
                  ) : null}
                  <FeaturedImageBanner
                    kernel={kernel}
                    input={siteWidgetInput}
                    snapshotRecord={snapshots[buildSnapshotKey('website-widget', widget.id)]}
                    fallback={
                      <div className="flex h-full items-center justify-center p-2">
                        <WebsiteWidgetPreview kind={widget.previewKind} palette={sitePalette} />
                      </div>
                    }
                  />
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-semibold text-slate-900">{widget.title}</h3>
                      <span className="shrink-0 font-mono text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                        {widget.slotTarget}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {effCat} ·{' '}
                      {isCompatible ? (
                        <span className="text-emerald-700 font-medium">
                          Compatible with {effectiveSiteTheme?.manifest.name ?? 'theme'}
                        </span>
                      ) : (
                        <span className="text-amber-700 font-medium">
                          Designed for {widget.recommendedFor[0] ?? 'other themes'}
                        </span>
                      )}
                    </p>
                  </div>
                  <p className="text-xs leading-relaxed text-slate-600">{widget.description}</p>
                  <CatalogTagChips
                    tags={effTags}
                    activeTag={activeTag}
                    onSelectTag={onSelectTag}
                    maxVisible={5}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCopySnippet(widget.id, widget.usageSnippet, siteWidgetInput)}
                      className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                    >
                      {copied ? (
                        <>
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          Copy Snippet
                        </>
                      )}
                    </button>
                    {canManage && onEditItem ? (
                      <button
                        type="button"
                        onClick={openEditor}
                        title={`Edit tags & category for ${widget.title}`}
                        aria-label={`Edit tags and category for ${widget.title}`}
                        className="inline-flex items-center justify-center rounded-md border border-slate-300 bg-white p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                      >
                        <Tag className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    ) : null}
                  </div>

                  {effectiveSiteTheme ? (
                    <button
                      type="button"
                      onClick={() =>
                        navigateWithValdevra(
                          snapshot.activeProjectContextId
                            ? cmsRoutes.projectThemeSettings(
                                snapshot.activeProjectContextId,
                                effectiveSiteTheme.manifest.id
                              )
                            : cmsRoutes.themeSettings(effectiveSiteTheme.manifest.id, undefined, {
                                from: 'catalog-website-widgets',
                              })
                        )
                      }
                      className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline"
                    >
                      <Settings className="h-3 w-3" aria-hidden="true" />
                      Theme Settings
                    </button>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
