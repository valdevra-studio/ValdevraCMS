import React, { useMemo, useState, useSyncExternalStore } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Loader2,
  Power,
  RotateCcw,
  Search,
  Settings,
  Sparkles,
  Tag,
  XCircle,
} from '@/src/valdevra/iconsReact';
import type { ValdevraCatalogPluginEntry } from '@cmsvaldevra/sdk';
import {
  MASTER_PLUGIN_CATALOG,
  computeMasterPluginStatus,
  getMasterPluginsContainingPlugin,
  type ValdevraMasterPlugin,
} from '@/src/catalog/masterPluginsCatalog';
import { AI_PLATFORM_PLUGIN_ID } from '@/src/plugins/valdevra-ai-agent-development-platform/manifest';
import { AI_PLATFORM_MODULES } from '@/src/plugins/valdevra-ai-agent-development-platform/modules/catalog';
import type { AiPlatformController } from '@/src/plugins/valdevra-ai-agent-development-platform/core/platformController';
import type { AiModuleStateRecord } from '@/src/plugins/valdevra-ai-agent-development-platform/core/contracts';
import { AiPlatformMasterCard } from './AiPlatformMasterCard';
import { SocialMasterCatalogCard } from './SocialMasterCatalogCard';
import { SOCIAL_MASTER_PLUGIN_ID } from '@/src/plugins/valdevra-social-master/manifest';
import { SOCIAL_MODULES_CATALOG } from '@/src/plugins/valdevra-social-master/modules/catalog';
import type { SocialMasterController } from '@/src/plugins/valdevra-social-master/core/socialController';
import type { SocialModuleStateRecord } from '@/src/plugins/valdevra-social-master/core/contracts';
import type { KernelSnapshot, ValdevraKernel } from '@/src/core/kernel';
import { navigateWithValdevra } from '@/src/core/navigation';
import { cmsRoutes } from '@/src/core/routes';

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
import { CatalogTagChips } from './CatalogTagChips';
import { CatalogArrangeControls } from './CatalogArrangeControls';
import type { CatalogOrganizerTarget } from './CatalogItemOrganizerModal';

interface MasterPluginsCatalogTabProps {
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
  /** When rendered inside the main Plugins catalog tab alongside individual plugins. */
  embedded?: boolean;
}

interface MasterActionFeedback {
  type: 'success' | 'error';
  message: string;
  details?: string[];
}

const EMPTY_AI_STATES: Record<string, AiModuleStateRecord> = {};

function useAiActiveModuleCount(controller: AiPlatformController | undefined): number {
  const states = useSyncExternalStore(
    (onStoreChange) => (controller ? controller.subscribe(onStoreChange) : () => {}),
    () => (controller ? controller.getSnapshot().moduleStates : EMPTY_AI_STATES),
    () => (controller ? controller.getSnapshot().moduleStates : EMPTY_AI_STATES)
  );
  return useMemo(
    () => AI_PLATFORM_MODULES.filter((m) => states[m.manifest.id]?.state === 'active').length,
    [states]
  );
}

const EMPTY_SOCIAL_STATES: Record<string, SocialModuleStateRecord> = {};

function useSocialActiveModuleCount(controller: SocialMasterController | undefined): number {
  const states = useSyncExternalStore(
    (onStoreChange) => (controller ? controller.subscribe(onStoreChange) : () => {}),
    () => (controller ? controller.getSnapshot().moduleStates : EMPTY_SOCIAL_STATES),
    () => (controller ? controller.getSnapshot().moduleStates : EMPTY_SOCIAL_STATES)
  );
  return useMemo(
    () => SOCIAL_MODULES_CATALOG.filter((m) => states[m.id]?.active).length,
    [states]
  );
}

export function MasterPluginsCatalogTab({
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
  embedded = false,
}: MasterPluginsCatalogTabProps) {
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() =>
    embedded ? new Set<string>() : new Set<string>([MASTER_PLUGIN_CATALOG[0]?.id ?? ''])
  );
  const [busyMasterId, setBusyMasterId] = useState<string | null>(null);
  const [busyPluginKey, setBusyPluginKey] = useState<string | null>(null);
  const [feedbackByMaster, setFeedbackByMaster] = useState<Record<string, MasterActionFeedback>>({});
  const [memberSearchByMaster, setMemberSearchByMaster] = useState<Record<string, string>>({});
  const [memberFilterByMaster, setMemberFilterByMaster] = useState<Record<string, 'all' | 'active' | 'inactive' | 'recommended' | 'optional'>>({});
  const [dragKey, setDragKey] = useState<string | null>(null);
  const [dragOverKey, setDragOverKey] = useState<string | null>(null);
  const orgState = useCatalogOrganization();

  const pluginCatalog = kernel.getPluginCatalog();
  const catalogById = useMemo(() => {
    const map = new Map<string, ValdevraCatalogPluginEntry>();
    for (const entry of pluginCatalog) {
      map.set(entry.id, entry);
    }
    return map;
  }, [pluginCatalog]);

  const enabledPluginSet = useMemo(
    () => new Set(snapshot.enabledPlugins),
    [snapshot.enabledPlugins]
  );
  const aiController = enabledPluginSet.has(AI_PLATFORM_PLUGIN_ID)
    ? kernel.getRegisteredService<AiPlatformController>('ai-platform:core')
    : undefined;
  const aiActiveModuleCount = useAiActiveModuleCount(aiController);
  const socialController = enabledPluginSet.has(SOCIAL_MASTER_PLUGIN_ID)
    ? kernel.getRegisteredService<SocialMasterController>('social-master:core')
    : undefined;
  const socialActiveModuleCount = useSocialActiveModuleCount(socialController);

  const filteredMasters = useMemo(() => {
    const q = search.trim().toLowerCase();
    const matched = MASTER_PLUGIN_CATALOG.filter((master) => {
      const effCat = resolveItemCategory(orgState, 'master', master.id, master.category);
      const effTags = resolveItemTags(orgState, 'master', master.id, master.tags);
      if (categoryFilter !== 'All' && effCat !== categoryFilter) return false;
      if (activeTag && !itemMatchesTag(effTags, activeTag)) return false;
      const isPinned = resolveItemPinned(orgState, 'master', master.id);
      const report = computeMasterPluginStatus(master, enabledPluginSet);
      const isMasterActive = report.status === 'active' || report.status === 'partial';
      if (statusFilter === 'active' && !isMasterActive) return false;
      if (statusFilter === 'inactive' && isMasterActive) return false;
      if (statusFilter === 'pinned' && !isPinned) return false;
      if (!q) return true;
      if (
        master.name.toLowerCase().includes(q) ||
        master.summary.toLowerCase().includes(q) ||
        master.description.toLowerCase().includes(q) ||
        effCat.toLowerCase().includes(q) ||
        effTags.some((t) => t.toLowerCase().includes(q))
      ) {
        return true;
      }
      return master.members.some((member) => {
        const entry = catalogById.get(member.pluginId);
        return (
          member.pluginId.toLowerCase().includes(q) ||
          member.role.toLowerCase().includes(q) ||
          (entry?.plugin.manifest.name.toLowerCase().includes(q) ?? false)
        );
      });
    });
    return sortCatalogItemsByMode(
      matched,
      (m) => buildCatalogItemKey('master', m.id),
      (m) => m.name,
      (m) => {
        const rep = computeMasterPluginStatus(m, enabledPluginSet);
        return rep.status === 'active' || rep.status === 'partial';
      },
      orgState,
      sortMode
    );
  }, [categoryFilter, activeTag, sortMode, statusFilter, search, catalogById, orgState, enabledPluginSet]);

  const masterOrderedKeys = useMemo(
    () => filteredMasters.map((m) => buildCatalogItemKey('master', m.id)),
    [filteredMasters]
  );

  const masterCategories = useMemo(
    () =>
      Array.from(
        new Set(
          MASTER_PLUGIN_CATALOG.map((m) =>
            resolveItemCategory(orgState, 'master', m.id, m.category)
          )
        )
      ),
    [orgState]
  );

  const summaryStats = useMemo(() => {
    let activeSuites = 0;
    let partialSuites = 0;
    const uniqueActiveMembers = new Set<string>();
    const uniqueAllMembers = new Set<string>();

    for (const master of filteredMasters) {
      const report = computeMasterPluginStatus(master, enabledPluginSet);
      if (report.status === 'active') activeSuites += 1;
      else if (report.status === 'partial') partialSuites += 1;
      for (const m of master.members) uniqueAllMembers.add(m.pluginId);
      for (const id of report.enabledMemberIds) uniqueActiveMembers.add(id);
    }

    const includeAi = Boolean(!embedded && catalogById.get(AI_PLATFORM_PLUGIN_ID) && (categoryFilter === 'All' || categoryFilter === 'AI Development'));
    const aiActive = enabledPluginSet.has(AI_PLATFORM_PLUGIN_ID);
    const includeSocial = Boolean(!embedded && catalogById.get(SOCIAL_MASTER_PLUGIN_ID) && (categoryFilter === 'All' || categoryFilter === 'Social Ecosystem'));
    const socialActive = enabledPluginSet.has(SOCIAL_MASTER_PLUGIN_ID);

    return {
      totalSuites: filteredMasters.length + (includeAi ? 1 : 0) + (includeSocial ? 1 : 0),
      activeSuites: activeSuites + (includeAi && aiActive ? 1 : 0) + (includeSocial && socialActive ? 1 : 0),
      partialSuites,
      activeUniquePlugins:
        uniqueActiveMembers.size +
        (includeAi && aiActive ? aiActiveModuleCount : 0) +
        (includeSocial && socialActive ? socialActiveModuleCount : 0),
      totalUniquePlugins:
        uniqueAllMembers.size +
        (includeAi ? AI_PLATFORM_MODULES.length : 0) +
        (includeSocial ? SOCIAL_MODULES_CATALOG.length : 0),
    };
  }, [filteredMasters, enabledPluginSet, embedded, catalogById, categoryFilter, aiActiveModuleCount, socialActiveModuleCount]);

  const toggleExpanded = (masterId: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(masterId)) next.delete(masterId);
      else next.add(masterId);
      return next;
    });
  };

  const setFeedback = (masterId: string, feedback: MasterActionFeedback | null) => {
    setFeedbackByMaster((prev) => {
      const next = { ...prev };
      if (feedback) next[masterId] = feedback;
      else delete next[masterId];
      return next;
    });
  };

  const handleActivateAll = async (master: ValdevraMasterPlugin) => {
    if (!canManage) return;
    setBusyMasterId(master.id);
    setFeedback(master.id, null);
    try {
      const targetIds = master.members.map((m) => m.pluginId);
      const result = await kernel.activatePluginsBatch(targetIds);
      if (result.failed.length > 0) {
        setFeedback(master.id, {
          type: 'error',
          message: `Activated ${result.activated.length} plugin(s); ${result.failed.length} could not be activated.`,
          details: result.failed.map((f) => `${f.pluginId}: ${f.reason}`),
        });
      } else {
        setFeedback(master.id, {
          type: 'success',
          message:
            result.activated.length > 0
              ? `Activated ${result.activated.length} plugin(s) in ${master.name}.`
              : `All plugins in ${master.name} are already active.`,
        });
      }
      setExpandedIds((prev) => new Set(prev).add(master.id));
    } catch (err) {
      setFeedback(master.id, {
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to activate Master Plugin suite.',
      });
    } finally {
      setBusyMasterId(null);
    }
  };

  const handleApplyRecommended = async (master: ValdevraMasterPlugin) => {
    if (!canManage) return;
    setBusyMasterId(master.id);
    setFeedback(master.id, null);
    try {
      const recommendedIds = master.members
        .filter((m) => m.defaultEnabled)
        .map((m) => m.pluginId);
      const result = await kernel.activatePluginsBatch(recommendedIds);
      if (result.failed.length > 0) {
        setFeedback(master.id, {
          type: 'error',
          message: `Recommended preset partially applied (${result.failed.length} blocked).`,
          details: result.failed.map((f) => `${f.pluginId}: ${f.reason}`),
        });
      } else {
        setFeedback(master.id, {
          type: 'success',
          message:
            result.activated.length > 0
              ? `Enabled ${result.activated.length} recommended plugin(s) for ${master.name}.`
              : `All recommended plugins for ${master.name} are already active.`,
        });
      }
      setExpandedIds((prev) => new Set(prev).add(master.id));
    } catch (err) {
      setFeedback(master.id, {
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to apply recommended preset.',
      });
    } finally {
      setBusyMasterId(null);
    }
  };

  const handleDeactivateAll = async (master: ValdevraMasterPlugin) => {
    if (!canManage) return;
    setBusyMasterId(master.id);
    setFeedback(master.id, null);
    try {
      const activeIds = master.members
        .map((m) => m.pluginId)
        .filter((id) => enabledPluginSet.has(id));
      const result = await kernel.deactivatePluginsBatch(activeIds);
      const details =
        result.skippedProtected.length > 0
          ? result.skippedProtected.map((id) => `${id}: protected core plugin skipped`)
          : undefined;
      setFeedback(master.id, {
        type: 'success',
        message: `Deactivated ${result.deactivated.length} plugin(s) from ${master.name}.`,
        details,
      });
    } catch (err) {
      setFeedback(master.id, {
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to deactivate Master Plugin suite.',
      });
    } finally {
      setBusyMasterId(null);
    }
  };

  const handleToggleMember = async (master: ValdevraMasterPlugin, pluginId: string) => {
    if (!canManage) return;
    const key = `${master.id}:${pluginId}`;
    setBusyPluginKey(key);
    setFeedback(master.id, null);
    try {
      if (enabledPluginSet.has(pluginId)) {
        await kernel.deactivatePlugin(pluginId);
      } else {
        const ok = await kernel.activatePlugin(pluginId);
        if (!ok) {
          setFeedback(master.id, {
            type: 'error',
            message: `Could not activate "${pluginId}". Check compatibility or plugin requirements.`,
          });
        }
      }
    } catch (err) {
      setFeedback(master.id, {
        type: 'error',
        message: err instanceof Error ? err.message : `Failed to toggle "${pluginId}".`,
      });
    } finally {
      setBusyPluginKey(null);
    }
  };

  const aiPlatformEntry = catalogById.get(AI_PLATFORM_PLUGIN_ID);
  const aiPlatformActive = enabledPluginSet.has(AI_PLATFORM_PLUGIN_ID);
  const showAiPlatformCard = useMemo(() => {
    if (!aiPlatformEntry || embedded) return false;
    if (categoryFilter !== 'All' && categoryFilter !== aiPlatformEntry.category) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      aiPlatformEntry.plugin.manifest.name.toLowerCase().includes(q) ||
      aiPlatformEntry.plugin.manifest.description.toLowerCase().includes(q) ||
      aiPlatformEntry.tags.some((t) => t.toLowerCase().includes(q)) ||
      AI_PLATFORM_MODULES.some((m) => m.manifest.name.toLowerCase().includes(q))
    );
  }, [aiPlatformEntry, embedded, categoryFilter, search]);

  const socialMasterEntry = catalogById.get(SOCIAL_MASTER_PLUGIN_ID);
  const socialMasterActive = enabledPluginSet.has(SOCIAL_MASTER_PLUGIN_ID);
  const showSocialMasterCard = useMemo(() => {
    if (!socialMasterEntry || embedded) return false;
    if (categoryFilter !== 'All' && categoryFilter !== socialMasterEntry.category) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      socialMasterEntry.plugin.manifest.name.toLowerCase().includes(q) ||
      socialMasterEntry.plugin.manifest.description.toLowerCase().includes(q) ||
      socialMasterEntry.tags.some((t) => t.toLowerCase().includes(q)) ||
      SOCIAL_MODULES_CATALOG.some((m) => m.name.toLowerCase().includes(q))
    );
  }, [socialMasterEntry, embedded, categoryFilter, search]);

  if (filteredMasters.length === 0 && !showAiPlatformCard && !showSocialMasterCard) {
    if (embedded) return null;
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
        No master plugins match your search or category filter.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {showSocialMasterCard && socialMasterEntry ? (
        <SocialMasterCatalogCard
          entry={socialMasterEntry}
          kernel={kernel}
          isActive={socialMasterActive}
          canManage={canManage}
          defaultExpanded={!embedded}
        />
      ) : null}
      {showAiPlatformCard && aiPlatformEntry ? (
        <AiPlatformMasterCard
          entry={aiPlatformEntry}
          kernel={kernel}
          isActive={aiPlatformActive}
          canManage={canManage}
          defaultExpanded={!embedded}
        />
      ) : null}
      {embedded ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Boxes className="h-4 w-4 text-slate-700" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-slate-900">Master Plugins</h2>
            <span className="text-xs text-slate-500">
              Bundled suites — activate together or toggle each plugin inside
            </span>
          </div>
          <button
            type="button"
            onClick={() => navigateWithValdevra(cmsRoutes.catalog('master-plugins'))}
            className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 hover:text-slate-900 cursor-pointer"
          >
            <span>Open Master Plugins Tab</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-lg border border-slate-200 bg-white px-4 py-3">
            <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
              Master Suites
            </p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">
              {summaryStats.totalSuites}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-white px-4 py-3">
            <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
              Fully Active
            </p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-emerald-700">
              {summaryStats.activeSuites}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-white px-4 py-3">
            <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
              Customized
            </p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-amber-700">
              {summaryStats.partialSuites}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-white px-4 py-3">
            <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
              Active Bundled Plugins
            </p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">
              {summaryStats.activeUniquePlugins}
              <span className="ml-1 text-xs font-medium text-slate-500">
                / {summaryStats.totalUniquePlugins}
              </span>
            </p>
          </div>
        </div>
      )}

      <div className={embedded ? 'grid grid-cols-1 gap-4 xl:grid-cols-2' : 'space-y-4'}>
        {filteredMasters.map((master, idx) => {
          const itemKey = buildCatalogItemKey('master', master.id);
          const effCat = resolveItemCategory(orgState, 'master', master.id, master.category);
          const effTags = resolveItemTags(orgState, 'master', master.id, master.tags);
          const isPinned = resolveItemPinned(orgState, 'master', master.id);
          const report = computeMasterPluginStatus(master, enabledPluginSet);
          const isExpanded = expandedIds.has(master.id);
          const isMasterBusy = busyMasterId === master.id;
          const feedback = feedbackByMaster[master.id];
          const remainingCount = report.totalCount - report.activeCount;
          const recommendedInactiveCount = report.recommendedMemberIds.filter(
            (id) => !enabledPluginSet.has(id)
          ).length;
          const openEditor = () =>
            onEditItem?.({
              kind: 'master',
              id: master.id,
              name: master.name,
              defaultCategory: master.category,
              defaultTags: master.tags,
              availableCategories: masterCategories,
              suggestedTags: suggestedTags && suggestedTags.length > 0 ? suggestedTags : effTags,
            });

          return (
            <section
              key={master.id}
              data-catalog-item="master-plugin"
              data-master-plugin-id={master.id}
              draggable={arrangeMode && canManage && !embedded}
              onDragStart={() => arrangeMode && !embedded && setDragKey(itemKey)}
              onDragOver={(e) => {
                if (arrangeMode && !embedded && dragKey && dragKey !== itemKey) {
                  e.preventDefault();
                  if (dragOverKey !== itemKey) setDragOverKey(itemKey);
                }
              }}
              onDragLeave={() => {
                if (dragOverKey === itemKey) setDragOverKey(null);
              }}
              onDrop={(e) => {
                if (!arrangeMode || embedded || !dragKey || dragKey === itemKey) return;
                e.preventDefault();
                saveCatalogOrganizationState(
                  reorderCatalogItemsByDrop(orgState, masterOrderedKeys, dragKey, itemKey)
                );
                setDragKey(null);
                setDragOverKey(null);
              }}
              onDragEnd={() => {
                setDragKey(null);
                setDragOverKey(null);
              }}
              className={`min-w-0 rounded-lg border bg-white overflow-hidden transition-shadow ${
                dragOverKey === itemKey
                  ? 'border-sky-500 ring-2 ring-sky-400/60'
                  : isPinned
                    ? 'border-sky-300 ring-1 ring-sky-100'
                    : 'border-slate-200'
              } ${dragKey === itemKey ? 'opacity-60' : ''}`}
            >
              <div className="p-4 sm:p-5 space-y-4">
                {arrangeMode && canManage && !embedded ? (
                  <CatalogArrangeControls
                    label={master.name}
                    position={idx}
                    total={filteredMasters.length}
                    pinned={isPinned}
                    onMoveUp={() =>
                      saveCatalogOrganizationState(
                        moveCatalogItem(orgState, masterOrderedKeys, itemKey, 'up')
                      )
                    }
                    onMoveDown={() =>
                      saveCatalogOrganizationState(
                        moveCatalogItem(orgState, masterOrderedKeys, itemKey, 'down')
                      )
                    }
                    onPinTop={() =>
                      saveCatalogOrganizationState(
                        moveCatalogItem(orgState, masterOrderedKeys, itemKey, 'top')
                      )
                    }
                    onEdit={openEditor}
                  />
                ) : null}
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Boxes className="h-4 w-4 shrink-0 text-slate-700" aria-hidden="true" />
                      <h3 className="text-base font-semibold text-slate-900">{master.name}</h3>
                      <span
                        className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                          report.status === 'active'
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                            : report.status === 'partial'
                              ? 'border-amber-200 bg-amber-50 text-amber-800'
                              : 'border-slate-200 bg-slate-100 text-slate-700'
                        }`}
                      >
                        {report.status === 'active'
                          ? 'Active'
                          : report.status === 'partial'
                            ? `Partial (${report.activeCount}/${report.totalCount})`
                            : 'Inactive'}
                      </span>
                      {canManage && onEditItem ? (
                        <button
                          type="button"
                          onClick={openEditor}
                          title={`Edit tags & category for ${master.name}`}
                          aria-label={`Edit tags and category for ${master.name}`}
                          className="inline-flex items-center justify-center rounded border border-slate-200 bg-white p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                        >
                          <Tag className="h-3 w-3" aria-hidden="true" />
                        </button>
                      ) : null}
                    </div>
                    <p className="text-xs text-slate-500">
                      Master Plugin · {effCat} ·{' '}
                      <span className="font-mono">v{master.version}</span> ·{' '}
                      <span className="tabular-nums font-medium text-slate-700">
                        {report.totalCount} plugins
                      </span>
                    </p>
                    <p className="text-sm text-slate-600">{embedded ? master.summary : master.description}</p>
                    <CatalogTagChips
                      tags={effTags}
                      activeTag={activeTag}
                      onSelectTag={onSelectTag}
                      maxVisible={5}
                    />
                  </div>

                  <div className="w-full sm:w-44 shrink-0 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-500">Suite Active</span>
                      <span className="font-semibold tabular-nums text-slate-900">
                        {report.activeCount}/{report.totalCount} ({report.progressPercent}%)
                      </span>
                    </div>
                    <div
                      className="h-2 w-full overflow-hidden rounded-full bg-slate-100"
                      role="progressbar"
                      aria-valuenow={report.progressPercent}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label={`${master.name} active plugins`}
                    >
                      <div
                        className={`h-full transition-all duration-200 ${
                          report.status === 'active'
                            ? 'bg-emerald-600'
                            : report.status === 'partial'
                              ? 'bg-amber-500'
                              : 'bg-slate-300'
                        }`}
                        style={{ width: `${report.progressPercent}%` }}
                      />
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
                  <div className="flex flex-wrap items-center gap-2">
                    {remainingCount > 0 ? (
                      <button
                        type="button"
                        disabled={!canManage || isMasterBusy}
                        onClick={() => handleActivateAll(master)}
                        className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap cursor-pointer"
                      >
                        {isMasterBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <Power className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        <span>
                          {report.status === 'partial'
                            ? `Activate Remaining (${remainingCount})`
                            : `Activate All (${report.totalCount})`}
                        </span>
                      </button>
                    ) : null}

                    {recommendedInactiveCount > 0 && recommendedInactiveCount < remainingCount ? (
                      <button
                        type="button"
                        disabled={!canManage || isMasterBusy}
                        onClick={() => handleApplyRecommended(master)}
                        className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap cursor-pointer"
                      >
                        <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Recommended ({report.recommendedMemberIds.length})</span>
                      </button>
                    ) : null}

                    {report.activeCount > 0 ? (
                      <button
                        type="button"
                        disabled={!canManage || isMasterBusy}
                        onClick={() => handleDeactivateAll(master)}
                        className="inline-flex items-center gap-1.5 rounded-md border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-800 hover:bg-rose-100 disabled:opacity-40 whitespace-nowrap cursor-pointer"
                      >
                        {isMasterBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        <span>Deactivate All</span>
                      </button>
                    ) : null}
                  </div>

                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    onClick={() => toggleExpanded(master.id)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 whitespace-nowrap cursor-pointer"
                  >
                    <span>
                      {isExpanded ? 'Hide Plugins' : `Manage Plugins (${report.activeCount}/${report.totalCount})`}
                    </span>
                    {isExpanded ? (
                      <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                  </button>
                </div>

                {feedback ? (
                  <div
                    role="status"
                    className={`rounded-md border p-3 text-xs flex items-start justify-between gap-3 ${
                      feedback.type === 'success'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                        : 'border-red-200 bg-red-50 text-red-900'
                    }`}
                  >
                    <div className="flex items-start gap-2 min-w-0">
                      {feedback.type === 'success' ? (
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
                      ) : (
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" aria-hidden="true" />
                      )}
                      <div className="space-y-1">
                        <p className="font-medium">{feedback.message}</p>
                        {feedback.details && feedback.details.length > 0 ? (
                          <ul className="list-disc pl-4 space-y-0.5 font-mono text-[11px]">
                            {feedback.details.map((line) => (
                              <li key={line}>{line}</li>
                            ))}
                          </ul>
                        ) : null}
                      </div>
                    </div>
                    <button
                      type="button"
                      aria-label="Dismiss message"
                      onClick={() => setFeedback(master.id, null)}
                      className="text-current opacity-70 hover:opacity-100 cursor-pointer"
                    >
                      <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ) : null}
              </div>

              {isExpanded ? (
                <div className="border-t border-slate-200 bg-slate-50/70 p-4 sm:p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                      Included Plugins ({report.totalCount})
                    </p>
                    <p className="text-xs text-slate-500">
                      Toggle individual plugins to customize this Master Plugin suite.
                    </p>
                  </div>

                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex flex-wrap items-center gap-1">
                      {(['all', 'active', 'inactive', 'recommended', 'optional'] as const).map((mode) => {
                        const current = memberFilterByMaster[master.id] ?? 'all';
                        return (
                          <button
                            key={mode}
                            type="button"
                            onClick={() =>
                              setMemberFilterByMaster((prev) => ({ ...prev, [master.id]: mode }))
                            }
                            className={`rounded-md px-2 py-1 text-[11px] font-medium capitalize cursor-pointer ${
                              current === mode
                                ? 'bg-slate-900 text-white'
                                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            {mode}
                          </button>
                        );
                      })}
                    </div>
                    <div className="relative w-full sm:w-52 shrink-0">
                      <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                      <input
                        type="search"
                        aria-label={`Search plugins inside ${master.name}`}
                        value={memberSearchByMaster[master.id] ?? ''}
                        onChange={(e) =>
                          setMemberSearchByMaster((prev) => ({ ...prev, [master.id]: e.target.value }))
                        }
                        placeholder="Filter included plugins..."
                        className="w-full rounded-md border border-slate-300 bg-white py-1.5 pl-8 pr-2.5 text-xs text-slate-900"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-2">
                    {master.members
                      .filter((member) => {
                        const filterMode = memberFilterByMaster[master.id] ?? 'all';
                        const isMemberActive = enabledPluginSet.has(member.pluginId);
                        if (filterMode === 'active' && !isMemberActive) return false;
                        if (filterMode === 'inactive' && isMemberActive) return false;
                        if (filterMode === 'recommended' && !member.defaultEnabled) return false;
                        if (filterMode === 'optional' && member.defaultEnabled) return false;
                        const q = (memberSearchByMaster[master.id] ?? '').trim().toLowerCase();
                        if (!q) return true;
                        const entry = catalogById.get(member.pluginId);
                        return (
                          member.pluginId.toLowerCase().includes(q) ||
                          member.role.toLowerCase().includes(q) ||
                          (entry?.plugin.manifest.name.toLowerCase().includes(q) ?? false)
                        );
                      })
                      .map((member) => {
                        const entry = catalogById.get(member.pluginId);
                        const isActive = enabledPluginSet.has(member.pluginId);
                      const isMemberBusy = busyPluginKey === `${master.id}:${member.pluginId}`;
                      const pluginName = entry?.plugin.manifest.name ?? member.pluginId;
                      const pluginVersion = entry?.plugin.manifest.version;
                      const pluginDesc = entry?.plugin.manifest.description ?? member.role;
                      const sharedMasters = getMasterPluginsContainingPlugin(member.pluginId).filter(
                        (m) => m.id !== master.id
                      );

                      return (
                        <div
                          key={member.pluginId}
                          data-master-member-id={member.pluginId}
                          className={`rounded-md border p-3.5 flex flex-col justify-between gap-3 transition-colors ${
                            isActive
                              ? 'border-emerald-200 bg-white'
                              : 'border-slate-200 bg-white/80'
                          }`}
                        >
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                                <span
                                  className={`h-2 w-2 shrink-0 rounded-full ${
                                    isActive ? 'bg-emerald-500' : 'bg-slate-300'
                                  }`}
                                  aria-hidden="true"
                                />
                                <h4 className="text-sm font-semibold text-slate-900 truncate">
                                  {pluginName}
                                </h4>
                              </div>
                              <span
                                className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                                  member.defaultEnabled
                                    ? 'border-sky-200 bg-sky-50 text-sky-800'
                                    : 'border-slate-200 bg-slate-100 text-slate-600'
                                }`}
                              >
                                {member.defaultEnabled ? 'Recommended' : 'Optional'}
                              </span>
                            </div>

                            <p className="text-xs font-medium text-slate-700">
                              Role: {member.role}
                              {pluginVersion ? (
                                <span className="ml-1.5 font-mono text-[11px] font-normal text-slate-400">
                                  v{pluginVersion}
                                </span>
                              ) : null}
                            </p>
                            <p className="text-xs text-slate-500 line-clamp-2">{pluginDesc}</p>
                            {sharedMasters.length > 0 ? (
                              <p className="text-[11px] text-slate-400">
                                Also in: {sharedMasters.map((m) => m.name).join(', ')}
                              </p>
                            ) : null}
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                            <button
                              type="button"
                              disabled={!canManage || isMemberBusy || isMasterBusy || !entry}
                              aria-pressed={isActive}
                              aria-label={`${isActive ? 'Deactivate' : 'Activate'} ${pluginName}`}
                              onClick={() => handleToggleMember(master, member.pluginId)}
                              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors disabled:opacity-40 whitespace-nowrap cursor-pointer ${
                                isActive
                                  ? 'border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                                  : 'bg-slate-900 text-white hover:bg-slate-800'
                              }`}
                            >
                              {isMemberBusy ? (
                                <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                              ) : (
                                <Power className="h-3 w-3" aria-hidden="true" />
                              )}
                              <span>{isActive ? 'Active · Deactivate' : 'Activate'}</span>
                            </button>

                            {entry ? (
                              <button
                                type="button"
                                onClick={() =>
                                  navigateWithValdevra(
                                    cmsRoutes.catalogPlugin(member.pluginId, undefined, {
                                      from: 'catalog-master-plugins',
                                    })
                                  )
                                }
                                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                              >
                                <Settings className="h-3 w-3" aria-hidden="true" />
                                <span>Settings</span>
                              </button>
                            ) : null}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : null}
            </section>
          );
        })}
      </div>
    </div>
  );
}
