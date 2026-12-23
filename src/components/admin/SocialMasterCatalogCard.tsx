import React, { useState, useSyncExternalStore } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Power,
  Users,
} from '@/src/valdevra/iconsReact';
import type { ValdevraCatalogPluginEntry } from '@cmsvaldevra/sdk';
import type { ValdevraKernel } from '@/src/core/kernel';
import { navigateWithValdevra } from '@/src/core/navigation';
import { SOCIAL_MASTER_PLUGIN_ID } from '@/src/plugins/valdevra-social-master/manifest';
import { SOCIAL_MODULES_CATALOG } from '@/src/plugins/valdevra-social-master/modules/catalog';
import type { SocialMasterController } from '@/src/plugins/valdevra-social-master/core/socialController';
import type { SocialModuleStateRecord } from '@/src/plugins/valdevra-social-master/core/contracts';

interface SocialMasterCatalogCardProps {
  entry: ValdevraCatalogPluginEntry;
  kernel: ValdevraKernel;
  isActive: boolean;
  canManage: boolean;
  defaultExpanded: boolean;
}

const EMPTY_STATES: Record<string, SocialModuleStateRecord> = {};

function useSocialModuleStates(controller: SocialMasterController | undefined) {
  return useSyncExternalStore(
    (onChange) => (controller ? controller.subscribe(onChange) : () => {}),
    () => (controller ? controller.getSnapshot().moduleStates : EMPTY_STATES),
    () => (controller ? controller.getSnapshot().moduleStates : EMPTY_STATES)
  );
}

export function SocialMasterCatalogCard({
  entry,
  kernel,
  isActive,
  canManage,
  defaultExpanded,
}: SocialMasterCatalogCardProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [busy, setBusy] = useState(false);

  const controller = isActive
    ? kernel.getRegisteredService<SocialMasterController>('social-master:core')
    : undefined;
  const states = useSocialModuleStates(controller);
  const activeCount = isActive
    ? SOCIAL_MODULES_CATALOG.filter((m) => states[m.id]?.active).length
    : 0;
  const totalCount = SOCIAL_MODULES_CATALOG.length;
  const pct = totalCount > 0 ? Math.round((activeCount / totalCount) * 100) : 0;

  const handleToggleMaster = async () => {
    if (!canManage) return;
    setBusy(true);
    try {
      if (isActive) {
        await kernel.deactivatePlugin(SOCIAL_MASTER_PLUGIN_ID);
      } else {
        await kernel.activatePlugin(SOCIAL_MASTER_PLUGIN_ID);
        setExpanded(true);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      data-catalog-item="master-plugin"
      data-master-plugin-id={SOCIAL_MASTER_PLUGIN_ID}
      className="rounded-lg border border-slate-200 bg-white overflow-hidden"
    >
      <div className="p-4 sm:p-5 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Users className="h-4 w-4 shrink-0 text-slate-700" aria-hidden="true" />
              <h3 className="text-base font-semibold text-slate-900">{entry.plugin.manifest.name}</h3>
              <span className={`text-xs font-semibold ${isActive ? 'text-emerald-700' : 'text-slate-500'}`}>
                {isActive ? 'Active' : 'Inactive'}
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Master Orchestrator · Social Ecosystem · v{entry.plugin.manifest.version} · {totalCount} specialist modules · 10 presets
            </p>
            <p className="text-sm text-slate-600">{entry.plugin.manifest.description}</p>
          </div>
          <div className="w-full sm:w-44 shrink-0 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-500">Active Modules</span>
              <span className="font-semibold tabular-nums text-slate-900">
                {activeCount}/{totalCount} ({pct}%)
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div className="h-full bg-slate-900 transition-all duration-200" style={{ width: `${pct}%` }} />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!canManage || busy}
              onClick={() => void handleToggleMaster()}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap cursor-pointer ${
                isActive
                  ? 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                  : 'bg-slate-900 text-white hover:bg-slate-800'
              }`}
            >
              <Power className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isActive ? 'Deactivate Master' : 'Activate Master'}</span>
            </button>
            {isActive ? (
              <>
                <button
                  type="button"
                  onClick={() => navigateWithValdevra('/admin/social-master')}
                  className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                >
                  <span>Open Console</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => navigateWithValdevra('/?previewTheme=valdevra-social-network')}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                >
                  <span>Preview Theme</span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </>
            ) : null}
          </div>

          <button
            type="button"
            aria-expanded={expanded}
            onClick={() => setExpanded((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 whitespace-nowrap cursor-pointer"
          >
            <span>{expanded ? 'Hide Modules' : `Inspect Modules (${activeCount}/${totalCount})`}</span>
            {expanded ? <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" /> : <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />}
          </button>
        </div>
      </div>

      {expanded ? (
        <div className="border-t border-slate-200 bg-slate-50 p-4 sm:p-5 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {SOCIAL_MODULES_CATALOG.map((mod) => {
            const modActive = Boolean(isActive && states[mod.id]?.active);
            return (
              <div
                key={mod.id}
                className="rounded-md border border-slate-200 bg-white p-3 flex items-start justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900 truncate">{mod.name}</p>
                  <p className="text-[11px] text-slate-500 mt-0.5 truncate">{mod.category}</p>
                </div>
                <span className={`text-[11px] font-semibold shrink-0 ${modActive ? 'text-emerald-700' : 'text-slate-400'}`}>
                  {modActive ? 'Active' : 'Off'}
                </span>
              </div>
            );
          })}
        </div>
      ) : null}
    </section>
  );
}
