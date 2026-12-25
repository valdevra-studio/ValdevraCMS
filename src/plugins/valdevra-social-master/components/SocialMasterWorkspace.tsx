import React, { useMemo, useState, useSyncExternalStore } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  Layers,
  LayoutDashboard,
  Lock,
  Power,
  Search,
  ShieldCheck,
  Users,
} from '@/src/valdevra/iconsReact';
import { navigateValdevra } from '@cmsvaldevra/sdk';
import { resolveScopedDashboardPath, resolveScopedPluginPath } from '@/src/valdevra/navigationScope';
import { SOCIAL_MASTER_PLUGIN_ID } from '../manifest';
import type { SocialMasterController } from '../core/socialController';
import { SOCIAL_MODULES_CATALOG, getSocialModuleCategories } from '../modules/catalog';
import { SOCIAL_NETWORK_PRESETS } from '../core/presets';
import { SocialPresetsPanel, SocialWizardPanel } from './SocialPresetWizardPanels';

type SocialAdminTab =
  | 'overview'
  | 'modules'
  | 'presets'
  | 'wizard'
  | 'capabilities'
  | 'moderation'
  | 'diagnostics';

interface SocialMasterWorkspaceProps {
  controller: SocialMasterController;
}

export function SocialMasterDashboardWidget({ controller }: SocialMasterWorkspaceProps) {
  const snap = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
  const preset = SOCIAL_NETWORK_PRESETS.find((p) => p.id === snap.activePresetId);

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-slate-900">Social Network Master</h3>
          <p className="mt-1 text-xs text-slate-500">
            {preset?.name ?? snap.activePresetId} · {snap.activeModuleCount}/{snap.totalModuleCount} modules active
          </p>
        </div>
        <Users className="h-4 w-4 text-slate-500 shrink-0" aria-hidden="true" />
      </div>
      <div className="grid grid-cols-3 gap-3 border-t border-slate-100 pt-3">
        <div>
          <p className="text-xs text-slate-500">Posts</p>
          <p className="text-lg font-semibold text-slate-900 tabular-nums">{snap.metrics.postsCount}</p>
        </div>
        <div>
          <p className="text-xs text-slate-500">Communities</p>
          <p className="text-lg font-semibold text-slate-900 tabular-nums">{snap.communities.length}</p>
        </div>
        <div>
          <p className="text-xs text-slate-500">Pending</p>
          <p className={`text-lg font-semibold tabular-nums ${snap.pendingReportsCount > 0 ? 'text-amber-700' : 'text-slate-900'}`}>
            {snap.pendingReportsCount}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() =>
            navigateValdevra(
              resolveScopedPluginPath(SOCIAL_MASTER_PLUGIN_ID, 'social-master-workspace', '/admin/social-master')
            )
          }
          className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap cursor-pointer"
        >
          <span>Manage Ecosystem</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => navigateValdevra('/?previewTheme=valdevra-social-network')}
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
        >
          <span>Preview Theme</span>
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

export function SocialMasterWorkspace({ controller }: SocialMasterWorkspaceProps) {
  const snap = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
  const [activeTab, setActiveTab] = useState<SocialAdminTab>('overview');
  const [moduleSearch, setModuleSearch] = useState('');
  const [moduleCategory, setModuleCategory] = useState('All');
  const [toast, setToast] = useState<string | null>(null);
  const [cascadePrompt, setCascadePrompt] = useState<{ moduleId: string; dependents: string[] } | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 4500);
  };

  const categories = useMemo(() => getSocialModuleCategories(), []);
  const healthChecks = controller.getHealthChecks();
  const activePreset = SOCIAL_NETWORK_PRESETS.find((p) => p.id === snap.activePresetId);

  const filteredModules = useMemo(() => {
    const q = moduleSearch.trim().toLowerCase();
    return SOCIAL_MODULES_CATALOG.filter((m) => {
      if (moduleCategory !== 'All' && m.category !== moduleCategory) return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.id.toLowerCase().includes(q) ||
        m.description.toLowerCase().includes(q) ||
        m.providesCapabilities.some((c) => c.toLowerCase().includes(q))
      );
    });
  }, [moduleSearch, moduleCategory]);

  const handleToggleModule = async (moduleId: string, currentlyActive: boolean) => {
    setCascadePrompt(null);
    if (currentlyActive) {
      const res = await controller.deactivateModule(moduleId);
      if (!res.ok) {
        if (res.dependents.length > 0) {
          setCascadePrompt({ moduleId, dependents: res.dependents });
        } else {
          showToast(res.reason ?? 'Module could not be deactivated.');
        }
        return;
      }
      showToast(`Deactivated ${moduleId}. All stored records remain preserved.`);
    } else {
      const res = await controller.activateModule(moduleId);
      if (res.ok) {
        showToast(
          res.activated.length > 1
            ? `Activated ${res.activated.join(', ')} in dependency order.`
            : `Activated ${moduleId}.`
        );
      } else {
        showToast(res.reason ?? 'Module activation failed.');
      }
    }
  };

  const handleCascadeDeactivate = async (moduleId: string) => {
    const res = await controller.deactivateModule(moduleId, { cascade: true });
    setCascadePrompt(null);
    if (res.ok) {
      showToast(`Deactivated ${res.deactivated.join(', ')}. Existing data preserved.`);
    }
  };

  const tabs: Array<{ id: SocialAdminTab; label: string }> = [
    { id: 'overview', label: 'Overview' },
    { id: 'modules', label: `Specialist Plugins (${snap.activeModuleCount}/${snap.totalModuleCount})` },
    { id: 'presets', label: 'Presets (10)' },
    { id: 'wizard', label: 'Setup Wizard' },
    { id: 'capabilities', label: 'Capabilities' },
    { id: 'moderation', label: `Moderation (${snap.pendingReportsCount})` },
    { id: 'diagnostics', label: 'Diagnostics' },
  ];

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
        <div className="space-y-1">
          <p className="text-xs font-medium text-slate-500">
            Social Network Orchestrator · {activePreset?.name ?? snap.activePresetId}
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Valdevra Social Network Master
          </h1>
          <p className="text-sm text-slate-600 max-w-2xl">
            Manage independent specialist modules, capability registries, network presets, moderation queues, and theme integration from a single orchestration plane.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => navigateValdevra(resolveScopedDashboardPath())}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
          >
            <LayoutDashboard className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to Dashboard</span>
          </button>
          <button
            type="button"
            onClick={() => navigateValdevra('/social')}
            className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
          >
            Open /social Route
          </button>
          <button
            type="button"
            onClick={() => navigateValdevra('/?previewTheme=valdevra-social-network')}
            className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap cursor-pointer"
          >
            <span>Preview Social Theme</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </header>

      {toast ? (
        <div
          role="status"
          className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-900 flex items-center justify-between gap-3"
        >
          <span>{toast}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-emerald-700 hover:text-emerald-900 font-semibold cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      <div role="tablist" aria-label="Social Master sections" className="flex flex-wrap items-center gap-1 border-b border-slate-200 pb-2">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            role="tab"
            type="button"
            aria-selected={activeTab === tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
              activeTab === tab.id
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'overview' ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <p className="text-xs text-slate-500">Active Modules</p>
              <p className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
                {snap.activeModuleCount}
                <span className="ml-1 text-sm font-medium text-slate-500">/ {snap.totalModuleCount}</span>
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <p className="text-xs text-slate-500">Published Posts</p>
              <p className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">{snap.metrics.postsCount}</p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <p className="text-xs text-slate-500">Communities & Events</p>
              <p className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
                {snap.communities.length} / {snap.events.length}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <p className="text-xs text-slate-500">Pending Reports</p>
              <p className={`mt-1 text-2xl font-bold tabular-nums ${snap.pendingReportsCount > 0 ? 'text-amber-700' : 'text-emerald-700'}`}>
                {snap.pendingReportsCount}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900">Architecture Guarantees</h2>
                <ShieldCheck className="h-4 w-4 text-slate-500" aria-hidden="true" />
              </div>
              <div className="divide-y divide-slate-100 text-sm">
                <div className="py-2.5 flex justify-between gap-4">
                  <span className="text-slate-600">Layer 1 Foundation</span>
                  <span className="font-medium text-slate-900">ValdevraCMS + Valdevra.js</span>
                </div>
                <div className="py-2.5 flex justify-between gap-4">
                  <span className="text-slate-600">Layer 2 Orchestrator</span>
                  <span className="font-medium text-slate-900">valdevra-social-master</span>
                </div>
                <div className="py-2.5 flex justify-between gap-4">
                  <span className="text-slate-600">Layer 3 Presentation</span>
                  <span className="font-medium text-slate-900">valdevra-social-network theme</span>
                </div>
                <div className="py-2.5 flex justify-between gap-4">
                  <span className="text-slate-600">Data Retention Policy</span>
                  <span className="font-medium text-emerald-700">Preserved on deactivate</span>
                </div>
              </div>
            </section>

            <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900">Recent Audit Activity</h2>
                <Activity className="h-4 w-4 text-slate-500" aria-hidden="true" />
              </div>
              <div className="divide-y divide-slate-100 text-xs">
                {snap.auditLog.slice(0, 6).map((entry) => (
                  <div key={entry.id} className="py-2 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900 truncate">{entry.action}</p>
                      <p className="text-slate-500 truncate">{entry.target}</p>
                    </div>
                    <time className="text-slate-400 tabular-nums whitespace-nowrap">
                      {new Date(entry.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </time>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      ) : null}

      {activeTab === 'modules' ? (
        <div className="space-y-4">
          {cascadePrompt ? (
            <div
              role="alertdialog"
              aria-label="Dependent modules confirmation"
              className="rounded-lg border border-amber-300 bg-amber-50 p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-950"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700 mt-0.5" aria-hidden="true" />
                <div>
                  <p className="font-semibold">
                    Deactivation Guard: {cascadePrompt.moduleId} has active dependents
                  </p>
                  <p className="mt-0.5">
                    Affected modules: {cascadePrompt.dependents.join(', ')}. Disabling preserves all stored data.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCascadePrompt(null)}
                  className="rounded-md border border-amber-300 bg-white px-3 py-1.5 font-medium text-amber-900 hover:bg-amber-100 cursor-pointer"
                >
                  Keep Active
                </button>
                <button
                  type="button"
                  onClick={() => handleCascadeDeactivate(cascadePrompt.moduleId)}
                  className="rounded-md bg-amber-900 px-3 py-1.5 font-semibold text-white hover:bg-amber-800 cursor-pointer"
                >
                  Deactivate All Dependents
                </button>
              </div>
            </div>
          ) : null}

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-1">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setModuleCategory(cat)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap cursor-pointer ${
                    moduleCategory === cat
                      ? 'bg-slate-900 text-white'
                      : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
            <div className="relative w-full sm:w-64 shrink-0">
              <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              <input
                type="search"
                aria-label="Search specialist social modules"
                value={moduleSearch}
                onChange={(e) => setModuleSearch(e.target.value)}
                placeholder="Search modules or capabilities..."
                className="w-full rounded-md border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {filteredModules.map((mod) => {
              const isActive = Boolean(snap.moduleStates[mod.id]?.active);
              return (
                <article
                  key={mod.id}
                  data-social-module-id={mod.id}
                  className="rounded-lg border border-slate-200 bg-white p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-slate-900">{mod.name}</h3>
                        <p className="text-xs text-slate-500">
                          {mod.category} · v{mod.version} · {mod.providesCapabilities.join(', ')}
                        </p>
                      </div>
                      <span
                        className={`text-xs font-semibold whitespace-nowrap ${
                          isActive ? 'text-emerald-700' : 'text-slate-500'
                        }`}
                      >
                        {mod.mandatory ? 'Mandatory' : isActive ? 'Active' : 'Disabled'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">{mod.description}</p>
                    <p className="text-xs text-slate-500">
                      Owns: <span className="font-mono">{mod.ownedTables.join(', ')}</span>
                    </p>
                    {mod.dependencies.length > 0 ? (
                      <p className="text-xs text-slate-500">
                        Requires: {mod.dependencies.join(', ')}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100">
                    <span className="text-xs text-slate-500 truncate">{mod.independenceSummary}</span>
                    {mod.mandatory ? (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 whitespace-nowrap shrink-0">
                        <Lock className="h-3 w-3" aria-hidden="true" />
                        Core
                      </span>
                    ) : (
                      <button
                        type="button"
                        aria-pressed={isActive}
                        aria-label={`${isActive ? 'Disable' : 'Enable'} ${mod.name}`}
                        onClick={() => void handleToggleModule(mod.id, isActive)}
                        className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                          isActive
                            ? 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                            : 'bg-slate-900 text-white hover:bg-slate-800'
                        }`}
                      >
                        <Power className="h-3 w-3" aria-hidden="true" />
                        <span>{isActive ? 'Disable' : 'Enable'}</span>
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      ) : null}

      {activeTab === 'presets' ? (
        <SocialPresetsPanel controller={controller} snap={snap} onToast={showToast} />
      ) : null}

      {activeTab === 'wizard' ? (
        <SocialWizardPanel controller={controller} snap={snap} onToast={showToast} />
      ) : null}

      {activeTab === 'capabilities' ? (
        <div className="rounded-lg border border-slate-200 bg-white overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-3 font-semibold">Capability</th>
                <th className="px-4 py-3 font-semibold">Provider Module</th>
                <th className="px-4 py-3 font-semibold">Contract</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold">Permissions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {snap.capabilities.map((cap) => (
                <tr key={`${cap.id}-${cap.providerModuleId}`} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 font-mono font-medium text-slate-900">{cap.id}</td>
                  <td className="px-4 py-2.5 text-slate-700">{cap.providerName}</td>
                  <td className="px-4 py-2.5 font-mono text-slate-500">v{cap.version}</td>
                  <td className={`px-4 py-2.5 font-semibold ${cap.available ? 'text-emerald-700' : 'text-slate-400'}`}>
                    {cap.available ? 'Available' : 'Unavailable'}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-slate-500">{cap.requiredPermissions.join(', ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {activeTab === 'moderation' ? (
        <div className="space-y-4">
          <div className="flex items-end justify-between border-b border-slate-200 pb-3">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">Human Moderation Queue</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                All flagged posts require explicit moderator approval, dismissal, or removal.
              </p>
            </div>
            <span className="text-xs font-medium text-slate-600 tabular-nums">
              {snap.reports.length} total report(s)
            </span>
          </div>

          {snap.reports.length === 0 ? (
            <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
              No reports in the moderation queue.
            </div>
          ) : (
            <div className="space-y-3">
              {snap.reports.map((report) => {
                const targetPost = snap.posts.find((p) => p.id === report.targetId);
                return (
                  <article key={report.id} className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">{report.reason}</p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Target: {report.targetType} ({report.targetId}) · Status: {report.status}
                        </p>
                      </div>
                      <span
                        className={`text-xs font-semibold capitalize ${
                          report.status === 'pending'
                            ? 'text-amber-700'
                            : report.status === 'removed'
                              ? 'text-red-700'
                              : 'text-emerald-700'
                        }`}
                      >
                        {report.status}
                      </span>
                    </div>
                    {report.details ? <p className="text-xs text-slate-600">{report.details}</p> : null}
                    {targetPost ? (
                      <div className="rounded-md bg-slate-50 p-3 text-xs text-slate-700 border border-slate-200">
                        {targetPost.body}
                      </div>
                    ) : null}
                    {report.status === 'pending' ? (
                      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                        <button
                          type="button"
                          onClick={async () => {
                            await controller.resolveReport(report.id, 'approved', 'Reviewed and kept published.');
                            showToast('Approved report target.');
                          }}
                          className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                        >
                          Approve Content
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await controller.resolveReport(report.id, 'dismissed', 'No policy violation found.');
                            showToast('Dismissed report.');
                          }}
                          className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          Dismiss Report
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await controller.resolveReport(report.id, 'removed', 'Removed from public feed.');
                            showToast('Removed post from public feed.');
                          }}
                          className="rounded-md bg-red-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-800 cursor-pointer"
                        >
                          Remove Post
                        </button>
                      </div>
                    ) : null}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      ) : null}

      {activeTab === 'diagnostics' ? (
        <div className="space-y-4">
          <div className="rounded-lg border border-slate-200 bg-white overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold">Module</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {healthChecks.map((check) => (
                  <tr key={check.moduleId}>
                    <td className="px-4 py-2.5 font-mono text-slate-900">{check.moduleId}</td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`inline-flex items-center gap-1 font-semibold ${
                          check.status === 'healthy'
                            ? 'text-emerald-700'
                            : check.status === 'degraded'
                              ? 'text-amber-700'
                              : 'text-slate-500'
                        }`}
                      >
                        {check.status === 'healthy' ? (
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        {check.status}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">{check.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </div>
  );
}
