import React, { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import {
  Activity,
  Bot,
  Boxes,
  Cpu,
  FlaskConical,
  GitBranch,
  Layers,
  Menu,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Wrench,
  X,
} from '@/src/valdevra/iconsReact';
import type { AiPlatformState, AiPlatformViewId } from '../core/contracts';
import type { AiPlatformController } from '../core/platformController';
import {
  AgentManagerView,
  AgentStudioView,
  AgentTeamsView,
  AiDashboardView,
  WorkflowStudioView,
} from './AgentViews';
import { ModuleManagerView } from './ModuleManagerView';
import { PlatformSettingsView } from './PlatformSettingsView';
import {
  ArtifactsView,
  AutomationsView,
  DeploymentsView,
  DeveloperWorkspaceView,
  EcosystemView,
  EvaluationsView,
  GovernanceView,
  KnowledgeView,
  MemoryView,
  ModelHubView,
  ObservabilityView,
  ToolHubView,
} from './ResourceOpsViews';
import {
  AutomationAdapterView,
  CoreStorageView,
  ExecutionsView,
  PermissionsApprovalsView,
  PlanningView,
} from './ExtendedModuleViews';

interface NavEntry {
  id: AiPlatformViewId;
  label: string;
  requiredModuleId?: string;
}

interface NavGroup {
  title: string;
  items: NavEntry[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    title: 'Overview',
    items: [
      { id: 'dashboard', label: 'AI Dashboard' },
      { id: 'health', label: 'System Health' },
      { id: 'activity', label: 'Activity' },
    ],
  },
  {
    title: 'Development',
    items: [
      { id: 'agent-studio', label: 'Agent Studio', requiredModuleId: 'agent-studio' },
      { id: 'agent-manager', label: 'Agent Manager', requiredModuleId: 'agent-manager' },
      { id: 'agent-teams', label: 'Agent Teams', requiredModuleId: 'multi-agent' },
      { id: 'workflow-studio', label: 'Workflow Studio', requiredModuleId: 'workflow-studio' },
      { id: 'planning', label: 'Planning Engine', requiredModuleId: 'planning' },
      { id: 'developer-workspace', label: 'Developer Workspace', requiredModuleId: 'developer-workspace' },
    ],
  },
  {
    title: 'Resources',
    items: [
      { id: 'model-hub', label: 'Model Hub', requiredModuleId: 'model-hub' },
      { id: 'tool-hub', label: 'Tool Hub', requiredModuleId: 'tool-hub' },
      { id: 'memory', label: 'Memory', requiredModuleId: 'memory' },
      { id: 'knowledge', label: 'Knowledge', requiredModuleId: 'knowledge' },
      { id: 'artifacts', label: 'Artifacts', requiredModuleId: 'artifact-manager' },
    ],
  },
  {
    title: 'Operations',
    items: [
      { id: 'automations', label: 'Automations', requiredModuleId: 'automation' },
      { id: 'browser-automation', label: 'Browser Adapter', requiredModuleId: 'browser-automation' },
      { id: 'computer-automation', label: 'Desktop Adapter', requiredModuleId: 'computer-automation' },
      { id: 'executions', label: 'Executions', requiredModuleId: 'agent-runtime' },
      { id: 'evaluations', label: 'Evaluations', requiredModuleId: 'evaluation' },
      { id: 'observability', label: 'Observability', requiredModuleId: 'observability' },
      { id: 'deployments', label: 'Deployments', requiredModuleId: 'deployment' },
    ],
  },
  {
    title: 'Ecosystem',
    items: [
      { id: 'mcp', label: 'MCP', requiredModuleId: 'mcp' },
      { id: 'a2a', label: 'A2A', requiredModuleId: 'a2a' },
      { id: 'sdk-packages', label: 'SDK Packages', requiredModuleId: 'package-manager' },
      { id: 'marketplace', label: 'Marketplace', requiredModuleId: 'marketplace' },
    ],
  },
  {
    title: 'Administration',
    items: [
      { id: 'security', label: 'Security' },
      { id: 'permissions', label: 'Permissions & Approvals' },
      { id: 'storage', label: 'Core & Storage' },
      { id: 'module-manager', label: 'Module Manager' },
      { id: 'settings', label: 'Settings' },
    ],
  },
];

function usePlatformSnapshot(controller: AiPlatformController): AiPlatformState {
  return useSyncExternalStore(
    (onStoreChange) => controller.subscribe(onStoreChange),
    () => controller.getSnapshot(),
    () => controller.getSnapshot()
  );
}

function readInitialViewFromUrl(): AiPlatformViewId {
  if (typeof window === 'undefined') return 'dashboard';
  const raw = new URLSearchParams(window.location.search).get('view') ?? '';
  const allIds = NAV_GROUPS.flatMap((g) => g.items.map((i) => i.id));
  return (allIds.includes(raw as AiPlatformViewId) ? raw : 'dashboard') as AiPlatformViewId;
}

function readInitialModuleFromUrl(): string | undefined {
  if (typeof window === 'undefined') return undefined;
  const raw = new URLSearchParams(window.location.search).get('module')?.trim();
  return raw || undefined;
}

export function AiPlatformWorkspace({ controller }: { controller: AiPlatformController }) {
  const state = usePlatformSnapshot(controller);
  const [activeView, setActiveView] = useState<AiPlatformViewId>(() => readInitialViewFromUrl());
  const [selectedAgentId, setSelectedAgentId] = useState<string | undefined>(undefined);
  const [settingsModuleId, setSettingsModuleId] = useState<string | undefined>(() => readInitialModuleFromUrl());
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteQuery, setPaletteQuery] = useState('');
  const [paletteIndex, setPaletteIndex] = useState(0);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
        setPaletteQuery('');
        setPaletteIndex(0);
      } else if (e.key === 'Escape') {
        setPaletteOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const canManage = controller.canManage();
  const settings = controller.getPlatformSettings();

  const visibleGroups = useMemo(() => {
    return NAV_GROUPS.map((group) => ({
      title: group.title,
      items: group.items.filter(
        (item) => !item.requiredModuleId || state.moduleStates[item.requiredModuleId]?.state === 'active'
      ),
    })).filter((g) => g.items.length > 0);
  }, [state.moduleStates]);

  const activeModuleCount = useMemo(
    () => Object.values(state.moduleStates).filter((s) => s.state === 'active').length,
    [state.moduleStates]
  );

  const totalModuleCount = controller.moduleRegistry.listDefinitions().length;
  const pendingApprovalCount = useMemo(
    () => state.approvals.filter((a) => a.status === 'pending').length,
    [state.approvals]
  );
  const activeRunCount = controller.getActiveExecutionCount();
  const [activatingViewModule, setActivatingViewModule] = useState(false);

  const activeNavEntry = useMemo(
    () => NAV_GROUPS.flatMap((g) => g.items).find((i) => i.id === activeView),
    [activeView]
  );
  const requiredModuleId = activeNavEntry?.requiredModuleId;
  const requiredModuleInactive = Boolean(
    requiredModuleId && state.moduleStates[requiredModuleId]?.state !== 'active'
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncFromLocation = () => {
      setActiveView(readInitialViewFromUrl());
      setSettingsModuleId(readInitialModuleFromUrl());
    };
    window.addEventListener('popstate', syncFromLocation);
    window.addEventListener('valdevra:navigate', syncFromLocation);
    return () => {
      window.removeEventListener('popstate', syncFromLocation);
      window.removeEventListener('valdevra:navigate', syncFromLocation);
    };
  }, []);

  const syncUrlQuery = (view: AiPlatformViewId, moduleId?: string) => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (view === 'dashboard') {
      params.delete('view');
    } else {
      params.set('view', view);
    }
    if (view === 'settings' && moduleId) {
      params.set('module', moduleId);
    } else {
      params.delete('module');
    }
    const qs = params.toString();
    const nextUrl = `${window.location.pathname}${qs ? `?${qs}` : ''}`;
    const currentUrl = `${window.location.pathname}${window.location.search}`;
    if (nextUrl !== currentUrl) {
      window.history.replaceState(null, '', nextUrl);
    }
  };

  const selectView = (view: AiPlatformViewId) => {
    setActiveView(view);
    const nextModule = view === 'settings' ? settingsModuleId : undefined;
    if (view !== 'settings') {
      setSettingsModuleId(undefined);
    }
    syncUrlQuery(view, nextModule);
    setMobileNavOpen(false);
  };

  const openModuleSettings = (moduleId: string) => {
    setSettingsModuleId(moduleId);
    setActiveView('settings');
    syncUrlQuery('settings', moduleId);
    setMobileNavOpen(false);
  };

  const renderContent = () => {
    if (requiredModuleInactive && requiredModuleId) {
      const def = controller.moduleRegistry.getDefinition(requiredModuleId);
      return (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-6 space-y-3 text-xs text-amber-950">
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h2 className="text-sm font-bold">
                Module Inactive: {def?.manifest.name ?? requiredModuleId}
              </h2>
              <p className="text-amber-900">
                This view requires internal module <code className="font-mono">{requiredModuleId}</code> to be active.
                All saved data and configuration are preserved.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!canManage || activatingViewModule}
              onClick={async () => {
                setActivatingViewModule(true);
                try {
                  await controller.activateModule(requiredModuleId, true);
                } finally {
                  setActivatingViewModule(false);
                }
              }}
              className="rounded-md bg-slate-900 px-3 py-1.5 font-semibold text-white hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
            >
              {activatingViewModule ? 'Activating...' : `Activate ${def?.manifest.name ?? requiredModuleId}`}
            </button>
            <button
              type="button"
              onClick={() => selectView('module-manager')}
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-800 hover:bg-slate-50 cursor-pointer"
            >
              Open Module Manager
            </button>
          </div>
        </div>
      );
    }

    switch (activeView) {
      case 'dashboard':
        return <AiDashboardView controller={controller} state={state} canManage={canManage} onNavigateView={selectView} />;
      case 'module-manager':
        return (
          <ModuleManagerView
            controller={controller}
            state={state}
            canManage={canManage}
            onOpenModuleSettings={openModuleSettings}
          />
        );
      case 'agent-studio':
        return (
          <AgentStudioView
            key={selectedAgentId ?? 'default'}
            controller={controller}
            state={state}
            canManage={canManage}
            initialAgentId={selectedAgentId}
          />
        );
      case 'agent-manager':
        return (
          <AgentManagerView
            controller={controller}
            state={state}
            canManage={canManage}
            onNavigateView={selectView}
            onOpenAgentInStudio={(agentId) => {
              setSelectedAgentId(agentId);
              selectView('agent-studio');
            }}
          />
        );
      case 'agent-teams':
        return <AgentTeamsView controller={controller} state={state} canManage={canManage} />;
      case 'workflow-studio':
        return <WorkflowStudioView controller={controller} state={state} canManage={canManage} />;
      case 'planning':
        return <PlanningView controller={controller} state={state} canManage={canManage} />;
      case 'developer-workspace':
        return <DeveloperWorkspaceView controller={controller} state={state} canManage={canManage} />;
      case 'model-hub':
        return <ModelHubView controller={controller} state={state} canManage={canManage} />;
      case 'tool-hub':
        return <ToolHubView controller={controller} state={state} canManage={canManage} />;
      case 'memory':
        return <MemoryView controller={controller} state={state} canManage={canManage} />;
      case 'knowledge':
        return <KnowledgeView controller={controller} state={state} canManage={canManage} />;
      case 'artifacts':
        return <ArtifactsView controller={controller} state={state} canManage={canManage} />;
      case 'automations':
        return <AutomationsView controller={controller} state={state} canManage={canManage} />;
      case 'browser-automation':
        return <AutomationAdapterView key={activeView} kind="browser" controller={controller} state={state} canManage={canManage} />;
      case 'computer-automation':
        return <AutomationAdapterView key={activeView} kind="computer" controller={controller} state={state} canManage={canManage} />;
      case 'executions':
        return <ExecutionsView controller={controller} state={state} canManage={canManage} />;
      case 'evaluations':
        return <EvaluationsView controller={controller} state={state} canManage={canManage} />;
      case 'observability':
        return <ObservabilityView controller={controller} state={state} canManage={canManage} />;
      case 'deployments':
        return <DeploymentsView controller={controller} state={state} canManage={canManage} />;
      case 'mcp':
        return <EcosystemView key={activeView} kind="mcp" controller={controller} state={state} canManage={canManage} />;
      case 'a2a':
        return <EcosystemView key={activeView} kind="a2a" controller={controller} state={state} canManage={canManage} />;
      case 'sdk-packages':
        return <EcosystemView key={activeView} kind="sdk" controller={controller} state={state} canManage={canManage} />;
      case 'marketplace':
        return <EcosystemView key={activeView} kind="marketplace" controller={controller} state={state} canManage={canManage} />;
      case 'security':
        return <GovernanceView key={activeView} kind="security" controller={controller} state={state} canManage={canManage} />;
      case 'permissions':
        return <PermissionsApprovalsView controller={controller} state={state} canManage={canManage} />;
      case 'storage':
        return <CoreStorageView controller={controller} state={state} canManage={canManage} />;
      case 'health':
        return <GovernanceView key={activeView} kind="health" controller={controller} state={state} canManage={canManage} />;
      case 'activity':
        return <GovernanceView key={activeView} kind="activity" controller={controller} state={state} canManage={canManage} />;
      case 'settings':
        return (
          <PlatformSettingsView
            key={`settings-${settingsModuleId ?? 'general'}`}
            controller={controller}
            state={state}
            canManage={canManage}
            initialModuleId={settingsModuleId}
            onNavigateView={selectView}
          />
        );
      default:
        return <AiDashboardView controller={controller} state={state} canManage={canManage} onNavigateView={selectView} />;
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            aria-label="Toggle AI platform navigation"
            onClick={() => setMobileNavOpen((prev) => !prev)}
            className="lg:hidden rounded border border-slate-200 p-1.5 text-slate-700 cursor-pointer"
          >
            {mobileNavOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
          <Cpu className="h-5 w-5 text-slate-800 shrink-0" />
          <div className="min-w-0">
            <h1 className="text-base font-bold text-slate-900 truncate">
              Valdevra AI Agent Development Platform
            </h1>
            <p className="text-[11px] text-slate-500">
              {settings.workspaceName} · {activeModuleCount}/{totalModuleCount} internal modules active
              {activeRunCount > 0 ? ` · ${activeRunCount} running` : ''}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setPaletteOpen(true);
              setPaletteQuery('');
              setPaletteIndex(0);
            }}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Search className="h-3.5 w-3.5" />
            <span>Quick Jump</span>
            <kbd className="hidden sm:inline rounded border border-slate-200 bg-slate-100 px-1 py-0.2 text-[10px] font-mono text-slate-500">
              ⌘K
            </kbd>
          </button>
          <button
            type="button"
            onClick={() => selectView('module-manager')}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
          >
            <Boxes className="h-3.5 w-3.5" /> Module Manager
          </button>
          <button
            type="button"
            disabled={!canManage}
            onClick={() => void controller.setEmergencyStop(!settings.emergencyStop)}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${
              settings.emergencyStop
                ? 'bg-amber-600 text-white hover:bg-amber-700'
                : 'border border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100'
            }`}
          >
            <ShieldAlert className="h-3.5 w-3.5" />
            {settings.emergencyStop ? 'Emergency Stop ON' : 'Emergency Stop'}
          </button>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-12 items-start">
        <aside
          className={`lg:col-span-3 xl:col-span-2 rounded-lg border border-slate-200 bg-white p-3 space-y-4 ${
            mobileNavOpen ? 'block' : 'hidden lg:block'
          }`}
        >
          {visibleGroups.map((group) => (
            <div key={group.title} className="space-y-1">
              <p className="px-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                {group.title}
              </p>
              {group.items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectView(item.id)}
                  className={`w-full rounded-md px-2.5 py-1.5 text-left text-xs font-medium cursor-pointer transition-colors flex items-center justify-between gap-2 ${
                    activeView === item.id
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span className="truncate">{item.label}</span>
                  {item.id === 'permissions' && pendingApprovalCount > 0 ? (
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                        activeView === item.id ? 'bg-amber-400 text-slate-950' : 'bg-amber-100 text-amber-900'
                      }`}
                    >
                      {pendingApprovalCount}
                    </span>
                  ) : null}
                </button>
              ))}
            </div>
          ))}
        </aside>

        <main className="lg:col-span-9 xl:col-span-10 min-w-0 space-y-3">
          {settings.emergencyStop ? (
            <div className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold inline-flex items-center gap-1.5">
                <ShieldAlert className="h-4 w-4 text-amber-700" />
                Emergency Stop is active — new agent, team, and workflow runs are blocked.
              </span>
              {canManage ? (
                <button
                  type="button"
                  onClick={() => void controller.setEmergencyStop(false)}
                  className="rounded border border-amber-400 bg-white px-2.5 py-1 font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
                >
                  Resume Executions
                </button>
              ) : null}
            </div>
          ) : null}
          {renderContent()}
        </main>
      </div>

      {paletteOpen ? (() => {
        const q = paletteQuery.trim().toLowerCase();
        const items: Array<{ id: string; group: string; label: string; meta: string; onSelect: () => void }> = [];
        for (const group of visibleGroups) {
          for (const item of group.items) {
            items.push({
              id: `view:${item.id}`,
              group: 'Views',
              label: item.label,
              meta: group.title,
              onSelect: () => selectView(item.id),
            });
          }
        }
        for (const agent of state.agents) {
          items.push({
            id: `agent:${agent.id}`,
            group: 'Agents',
            label: agent.name,
            meta: agent.role,
            onSelect: () => {
              setSelectedAgentId(agent.id);
              selectView('agent-studio');
            },
          });
        }
        for (const def of controller.moduleRegistry.listDefinitions()) {
          items.push({
            id: `mod:${def.manifest.id}`,
            group: 'Module Settings',
            label: def.manifest.name,
            meta: `${def.manifest.category} · ${state.moduleStates[def.manifest.id]?.state ?? 'inactive'}`,
            onSelect: () => openModuleSettings(def.manifest.id),
          });
        }
        const filteredItems = items
          .filter(
            (i) =>
              !q ||
              i.label.toLowerCase().includes(q) ||
              i.meta.toLowerCase().includes(q) ||
              i.group.toLowerCase().includes(q)
          )
          .slice(0, 14);
        const safeIdx = Math.min(paletteIndex, Math.max(0, filteredItems.length - 1));

        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="AI Platform quick jump"
            className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/50 p-4 pt-16 backdrop-blur-xs"
            onClick={(e) => {
              if (e.target === e.currentTarget) setPaletteOpen(false);
            }}
          >
            <div className="w-full max-w-lg overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
              <div className="flex items-center gap-2 border-b border-slate-200 px-3.5 py-2.5">
                <Search className="h-4 w-4 text-slate-400 shrink-0" />
                <input
                  autoFocus
                  type="text"
                  value={paletteQuery}
                  onChange={(e) => {
                    setPaletteQuery(e.target.value);
                    setPaletteIndex(0);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowDown') {
                      e.preventDefault();
                      setPaletteIndex((prev) => Math.min(prev + 1, Math.max(0, filteredItems.length - 1)));
                    } else if (e.key === 'ArrowUp') {
                      e.preventDefault();
                      setPaletteIndex((prev) => Math.max(0, prev - 1));
                    } else if (e.key === 'Enter' && filteredItems[safeIdx]) {
                      e.preventDefault();
                      filteredItems[safeIdx]!.onSelect();
                      setPaletteOpen(false);
                    }
                  }}
                  placeholder="Jump to view, agent, or module settings..."
                  className="w-full bg-transparent text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none"
                />
                <button
                  type="button"
                  aria-label="Close quick jump"
                  onClick={() => setPaletteOpen(false)}
                  className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="max-h-72 overflow-y-auto p-1.5 space-y-0.5">
                {filteredItems.length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-500">No matching views, agents, or modules.</p>
                ) : (
                  filteredItems.map((item, idx) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        item.onSelect();
                        setPaletteOpen(false);
                      }}
                      className={`w-full rounded-md px-3 py-2 text-left text-xs flex items-center justify-between gap-2 cursor-pointer ${
                        idx === safeIdx
                          ? 'bg-slate-900 text-white'
                          : 'text-slate-800 hover:bg-slate-100'
                      }`}
                    >
                      <span className="font-medium truncate">{item.label}</span>
                      <span
                        className={`text-[10px] font-mono shrink-0 ${
                          idx === safeIdx ? 'text-slate-300' : 'text-slate-400'
                        }`}
                      >
                        {item.group} · {item.meta}
                      </span>
                    </button>
                  ))
                )}
              </div>
            </div>
          </div>
        );
      })() : null}
    </div>
  );
}

export function AiPlatformDashboardWidget({ controller }: { controller: AiPlatformController }) {
  const state = usePlatformSnapshot(controller);
  const activeModules = Object.values(state.moduleStates).filter((s) => s.state === 'active').length;
  const totalModules = controller.moduleRegistry.listDefinitions().length;

  return (
    <div className="space-y-2 text-xs">
      <div className="flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
          <Sparkles className="h-3.5 w-3.5 text-slate-700" /> AI Agent Platform
        </span>
        <span className="font-mono text-[11px] text-emerald-700">{activeModules}/{totalModules} modules</span>
      </div>
      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded bg-slate-50 border border-slate-100 p-1.5">
          <Bot className="h-3 w-3 mx-auto text-slate-500" />
          <p className="font-bold text-slate-900">{state.agents.length}</p>
          <p className="text-[10px] text-slate-500">Agents</p>
        </div>
        <div className="rounded bg-slate-50 border border-slate-100 p-1.5">
          <GitBranch className="h-3 w-3 mx-auto text-slate-500" />
          <p className="font-bold text-slate-900">{state.workflows.length}</p>
          <p className="text-[10px] text-slate-500">Workflows</p>
        </div>
        <div className="rounded bg-slate-50 border border-slate-100 p-1.5">
          <Activity className="h-3 w-3 mx-auto text-slate-500" />
          <p className="font-bold text-slate-900">{state.executions.length}</p>
          <p className="text-[10px] text-slate-500">Runs</p>
        </div>
      </div>
      <div className="flex items-center justify-between text-[11px] text-slate-500">
        <span className="inline-flex items-center gap-1"><Wrench className="h-3 w-3" /> {state.tools.length} tools</span>
        <span className="inline-flex items-center gap-1"><Layers className="h-3 w-3" /> {state.knowledgeBases.length} KBs</span>
        <span className="inline-flex items-center gap-1"><FlaskConical className="h-3 w-3" /> {state.evaluationSuites.length} evals</span>
        <span className="inline-flex items-center gap-1"><ShieldCheck className="h-3 w-3" /> Safe</span>
      </div>
    </div>
  );
}
