import React, { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Cpu,
  ShieldCheck,
} from '@/src/valdevra/iconsReact';
import { navigateValdevra } from '@cmsvaldevra/sdk';
import { WEB_AI_PLUGIN_ID } from '../manifest';
import type { WebAiController } from '../core/webAiController';
import {
  AgentsAndWorkflowsView,
  ComputeAndHardwareView,
  ModelsView,
  RegistryView,
  RuntimeView,
  SecurityAndReadinessView,
} from './WebAiSubViews';
import {
  ConfigurationView,
  IntegrationsView,
  PerformanceView,
  TestingAndDebuggingView,
} from './WebAiOpsViews';

export type WebAiSectionId =
  | 'overview'
  | 'models'
  | 'runtime'
  | 'compute'
  | 'hardware'
  | 'plugin-registry'
  | 'package-registry'
  | 'agents'
  | 'workflows'
  | 'project-analysis'
  | 'knowledge'
  | 'training'
  | 'evaluation'
  | 'testing'
  | 'security'
  | 'performance'
  | 'integrations'
  | 'permissions'
  | 'logs'
  | 'configuration';

const NAV_SECTIONS: readonly { id: WebAiSectionId; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'models', label: 'AI Models' },
  { id: 'runtime', label: 'Model Runtime' },
  { id: 'compute', label: 'Compute Engine' },
  { id: 'hardware', label: 'Hardware & Resources' },
  { id: 'plugin-registry', label: 'Plugin Registry' },
  { id: 'package-registry', label: 'Package Registry' },
  { id: 'agents', label: 'AI Agents' },
  { id: 'workflows', label: 'Development Workflows' },
  { id: 'project-analysis', label: 'Project Analysis' },
  { id: 'knowledge', label: 'Knowledge Management' },
  { id: 'training', label: 'Training & Fine-tuning' },
  { id: 'evaluation', label: 'Evaluation' },
  { id: 'testing', label: 'Testing & Debugging' },
  { id: 'security', label: 'Security' },
  { id: 'performance', label: 'Performance' },
  { id: 'integrations', label: 'Integrations' },
  { id: 'permissions', label: 'Permissions' },
  { id: 'logs', label: 'Logs & Monitoring' },
  { id: 'configuration', label: 'Configuration' },
];

function detectProjectContext(): { scope: 'studio' | 'project'; projectId?: string } {
  if (typeof window === 'undefined') return { scope: 'studio' };
  const match = window.location.pathname.match(/^\/admin\/projects\/([^/]+)/);
  if (match && match[1] && match[1] !== 'new') {
    return { scope: 'project', projectId: match[1] };
  }
  return { scope: 'studio' };
}

export function WebAiDashboardWidget({ controller }: { controller: WebAiController }) {
  const snap = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
  const activeModules = snap.modules.filter((m) => m.status === 'active').length;

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            CPU-native · Zero WebGPU · {snap.scope === 'project' ? snap.projectId : 'Studio'}
          </p>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Valdevra Web AI
          </h3>
        </div>
        <button
          type="button"
          onClick={() => {
            const ctx = detectProjectContext();
            const target =
              ctx.scope === 'project' && ctx.projectId
                ? `/admin/projects/${ctx.projectId}/ext/${WEB_AI_PLUGIN_ID}/web-ai-workspace`
                : '/admin/web-ai';
            navigateValdevra(target);
          }}
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span>Open</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
      <div className="grid grid-cols-3 gap-3 text-xs font-mono tabular-nums pt-1 border-t border-slate-100 dark:border-slate-800">
        <div>
          <p className="text-slate-500 dark:text-slate-400 font-sans">Modules</p>
          <p className="font-semibold text-slate-900 dark:text-slate-100">{activeModules}/{snap.modules.length}</p>
        </div>
        <div>
          <p className="text-slate-500 dark:text-slate-400 font-sans">Agents</p>
          <p className="font-semibold text-slate-900 dark:text-slate-100">{snap.agents.length}</p>
        </div>
        <div>
          <p className="text-slate-500 dark:text-slate-400 font-sans">Global Refs</p>
          <p className="font-semibold text-slate-900 dark:text-slate-100">{snap.globalRegistry.length}</p>
        </div>
      </div>
    </div>
  );
}

export function WebAiWorkspace({ controller }: { controller: WebAiController }) {
  const ctx = detectProjectContext();
  useEffect(() => {
    controller.setContext(ctx.scope, ctx.projectId);
  }, [controller, ctx.scope, ctx.projectId]);

  const snap = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
  const [activeTab, setActiveTab] = useState<WebAiSectionId>('overview');
  const [knowledgeTitle, setKnowledgeTitle] = useState('');
  const [knowledgeBody, setKnowledgeBody] = useState('');
  const [dsName, setDsName] = useState('');
  const [dsConsent, setDsConsent] = useState(false);
  const [jobName, setJobName] = useState('');
  const [jobMethod, setJobMethod] = useState<'sft' | 'lora' | 'qlora'>('lora');
  const [jobDatasetId, setJobDatasetId] = useState('ds-valdevra-sdk-public');
  const [jobFeedback, setJobFeedback] = useState<string | null>(null);
  const [moduleSearch, setModuleSearch] = useState('');
  const [moduleGroupFilter, setModuleGroupFilter] = useState('all');
  const [moduleStatusFilter, setModuleStatusFilter] = useState<'all' | 'active' | 'disabled' | 'error'>('all');
  const [knowledgeSearch, setKnowledgeSearch] = useState('');
  const [knowledgeSyncMsg, setKnowledgeSyncMsg] = useState<string | null>(null);
  const [logSearch, setLogSearch] = useState('');
  const [logOutcomeFilter, setLogOutcomeFilter] = useState<'all' | 'allowed' | 'blocked' | 'approval-required' | 'error'>('all');

  const activeModulesCount = useMemo(
    () => snap.modules.filter((m) => m.status === 'active').length,
    [snap.modules]
  );

  const moduleGroups = useMemo(
    () => Array.from(new Set(snap.modules.map((m) => m.group))),
    [snap.modules]
  );

  const filteredModules = useMemo(() => {
    const q = moduleSearch.trim().toLowerCase();
    return snap.modules.filter((m) => {
      if (moduleGroupFilter !== 'all' && m.group !== moduleGroupFilter) return false;
      if (moduleStatusFilter !== 'all' && m.status !== moduleStatusFilter) return false;
      if (!q) return true;
      return `${m.id} ${m.name} ${m.responsibility} ${m.publicContract}`.toLowerCase().includes(q);
    });
  }, [snap.modules, moduleSearch, moduleGroupFilter, moduleStatusFilter]);

  const filteredKnowledge = useMemo(() => {
    const q = knowledgeSearch.trim().toLowerCase();
    if (!q) return snap.knowledge.entries;
    return snap.knowledge.entries.filter((e) => `${e.title} ${e.content} ${e.kind}`.toLowerCase().includes(q));
  }, [snap.knowledge.entries, knowledgeSearch]);

  const filteredAudits = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    return snap.audits.filter((a) => {
      if (logOutcomeFilter !== 'all' && a.outcome !== logOutcomeFilter) return false;
      if (!q) return true;
      return `${a.action} ${a.actorId} ${a.detail}`.toLowerCase().includes(q);
    });
  }, [snap.audits, logSearch, logOutcomeFilter]);

  const handleExportLogs = () => {
    const json = controller.exportAuditLogJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `valdevra-web-ai-audit-${snap.projectId}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleAddKnowledge = () => {
    if (!knowledgeTitle.trim() || !knowledgeBody.trim()) return;
    controller.addKnowledge({ title: knowledgeTitle, kind: 'note', content: knowledgeBody });
    setKnowledgeTitle('');
    setKnowledgeBody('');
  };

  const handleAddProjectDataset = () => {
    if (!dsName.trim()) return;
    const ds = controller.registerDataset({
      name: dsName,
      source: 'project-code',
      license: 'Private Project Code',
      trainingConsent: dsConsent,
      recordCount: 1,
      tokenEstimate: 500,
    });
    setJobDatasetId(ds.id);
    setDsName('');
    setDsConsent(false);
  };

  const handleCreateTrainingJob = () => {
    try {
      const targetDs = snap.datasets.find((d) => d.id === jobDatasetId) ?? snap.datasets[0];
      if (!targetDs) return;
      const job = controller.createTrainingJob({
        name: jobName.trim() || `${jobMethod.toUpperCase()} Adapter Plan`,
        method: jobMethod,
        baseModelId: 'spec-qwen2.5-coder-7b-q4',
        datasetId: targetDs.id,
        versionTag: `adapter-${Date.now().toString(36).slice(-4)}`,
      });
      setJobName('');
      setJobFeedback(`Job "${job.name}" created with status: ${job.status}.`);
    } catch (err) {
      setJobFeedback(err instanceof Error ? err.message : 'Unable to create training job.');
    }
  };

  return (
    <div className="space-y-5">
      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              Valdevra Web AI
            </h1>
            <span className="inline-flex items-center rounded border border-indigo-500/20 bg-indigo-500/10 px-2 py-0.5 text-[11px] font-medium text-indigo-700 dark:text-indigo-300">
              v{snap.version}
            </span>
            <span className="inline-flex items-center gap-1 rounded border border-emerald-500/20 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
              <Cpu className="h-3 w-3" aria-hidden="true" /> CPU-native · No WebGPU
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {snap.scope === 'project'
              ? `Project-isolated workspace (${snap.projectId}). Project data never leaks to global Studio scope.`
              : 'Studio-level shared AI infrastructure, Compute Engine, and 3-level ecosystem registries.'}
          </p>
        </div>
        {snap.scope === 'project' && (
          <button
            type="button"
            onClick={() => navigateValdevra(`/admin/projects/${encodeURIComponent(snap.projectId)}`)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to Project
          </button>
        )}
      </header>

      <nav
        aria-label="Valdevra Web AI sections"
        className="flex gap-1.5 overflow-x-auto pb-2 border-b border-slate-200 dark:border-slate-800"
      >
        {NAV_SECTIONS.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                isActive
                  ? 'bg-slate-900 dark:bg-indigo-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </nav>

      {activeTab === 'overview' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">Logical Modules</p>
              <p className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {activeModulesCount}/{snap.modules.length}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">Verified Ecosystem Refs</p>
              <p className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {snap.globalRegistry.length}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">Specialist Agents</p>
              <p className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {snap.agents.length}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">Compute Backend</p>
              <p className="mt-1 text-sm font-semibold font-mono text-emerald-700 dark:text-emerald-300">
                cpu-native
              </p>
              <p className="text-[11px] text-slate-500">WebGPU disabled</p>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                45 Logical Modules (Groups A–F) — Showing {filteredModules.length}/{snap.modules.length}
              </h2>
              <div className="flex flex-wrap gap-2 text-xs">
                <input
                  type="text"
                  value={moduleSearch}
                  onChange={(e) => setModuleSearch(e.target.value)}
                  placeholder="Filter modules..."
                  aria-label="Filter logical modules"
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1 text-xs text-slate-900 dark:text-slate-100"
                />
                <select
                  aria-label="Filter module group"
                  value={moduleGroupFilter}
                  onChange={(e) => setModuleGroupFilter(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1 text-xs"
                >
                  <option value="all">All Groups</option>
                  {moduleGroups.map((g) => (
                    <option key={g} value={g}>{g}</option>
                  ))}
                </select>
                <select
                  aria-label="Filter module status"
                  value={moduleStatusFilter}
                  onChange={(e) => setModuleStatusFilter(e.target.value as 'all' | 'active' | 'disabled' | 'error')}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1 text-xs"
                >
                  <option value="all">All Statuses</option>
                  <option value="active">active</option>
                  <option value="disabled">disabled</option>
                  <option value="error">error</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
              {filteredModules.map((m) => (
                <div key={m.id} className="rounded-lg border border-slate-100 dark:border-slate-800 p-3 flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-mono text-[11px] text-slate-500">{m.order}. {m.id}</p>
                    <p className="font-medium text-slate-900 dark:text-slate-100">{m.name}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">{m.responsibility}</p>
                  </div>
                  {m.optional ? (
                    <button
                      type="button"
                      onClick={() => controller.toggleModule(m.id, m.status !== 'active')}
                      className={`rounded px-2 py-0.5 text-[10px] font-medium shrink-0 cursor-pointer ${
                        m.status === 'active'
                          ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                          : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {m.status}
                    </button>
                  ) : (
                    <span className="rounded bg-indigo-500/10 px-2 py-0.5 text-[10px] font-medium text-indigo-700 dark:text-indigo-300 shrink-0">
                      core
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'models' && <ModelsView snap={snap} controller={controller} />}
      {activeTab === 'runtime' && <RuntimeView snap={snap} controller={controller} />}
      {(activeTab === 'compute' || activeTab === 'hardware') && (
        <ComputeAndHardwareView
          snap={snap}
          controller={controller}
          mode={activeTab === 'hardware' ? 'hardware' : 'compute'}
        />
      )}
      {activeTab === 'performance' && <PerformanceView snap={snap} controller={controller} />}
      {(activeTab === 'plugin-registry' || activeTab === 'package-registry') && (
        <RegistryView
          snap={snap}
          controller={controller}
          mode={activeTab === 'plugin-registry' ? 'plugin-registry' : 'package-registry'}
        />
      )}
      {activeTab === 'integrations' && <IntegrationsView snap={snap} controller={controller} />}
      {(activeTab === 'agents' || activeTab === 'workflows') && (
        <AgentsAndWorkflowsView snap={snap} controller={controller} mode={activeTab} />
      )}
      {activeTab === 'testing' && <TestingAndDebuggingView controller={controller} />}
      {(activeTab === 'security' || activeTab === 'evaluation') && (
        <SecurityAndReadinessView snap={snap} controller={controller} mode={activeTab} />
      )}

      {activeTab === 'project-analysis' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Analyze project plugins, framework conventions, PostgreSQL/Firestore schema guidance, and reuse opportunities.
            </p>
            <button
              type="button"
              onClick={() => controller.analyzeProject()}
              className="rounded-lg bg-slate-900 dark:bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white cursor-pointer"
            >
              Analyze Project
            </button>
          </div>
          {snap.knowledge.analysis && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Analysis Report · {snap.knowledge.analysis.projectId}
                </h3>
                <span className="font-mono text-slate-500">{snap.knowledge.analysis.databaseTarget}</span>
              </div>
              <p className="text-slate-700 dark:text-slate-200">{snap.knowledge.analysis.architectureSummary}</p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div>
                  <h4 className="font-semibold text-slate-900 dark:text-slate-100 mb-1">Implementation Order</h4>
                  <ul className="space-y-1 text-slate-600 dark:text-slate-300 list-disc pl-4">
                    {snap.knowledge.analysis.implementationOrder.map((step) => <li key={step}>{step}</li>)}
                  </ul>
                </div>
                <div>
                  <h4 className="font-semibold text-slate-900 dark:text-slate-100 mb-1">Schema Guidance</h4>
                  <ul className="space-y-1 text-slate-600 dark:text-slate-300 list-disc pl-4">
                    {snap.knowledge.analysis.schemaGuidance.map((line) => <li key={line}>{line}</li>)}
                  </ul>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === 'knowledge' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Project knowledge is strictly isolated and locked to <span className="font-mono">trainingConsent=false</span>.
            </p>
            <input
              type="text"
              value={knowledgeTitle}
              onChange={(e) => setKnowledgeTitle(e.target.value)}
              placeholder="Knowledge entry title"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100"
            />
            <textarea
              rows={3}
              value={knowledgeBody}
              onChange={(e) => setKnowledgeBody(e.target.value)}
              placeholder="Architecture note or API convention (secrets are redacted automatically)"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 text-xs text-slate-900 dark:text-slate-100"
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleAddKnowledge}
                className="rounded-lg bg-slate-900 dark:bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white cursor-pointer"
              >
                Add Project Knowledge
              </button>
              {snap.scope === 'project' && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      if (!knowledgeTitle.trim() || !knowledgeBody.trim()) return;
                      void controller
                        .saveKnowledgeToServer({ title: knowledgeTitle, kind: 'note', content: knowledgeBody })
                        .then((r) => {
                          setKnowledgeSyncMsg(r.message);
                          if (r.ok) {
                            setKnowledgeTitle('');
                            setKnowledgeBody('');
                          }
                        });
                    }}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    Save to Server
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void controller.syncKnowledgeFromServer().then((r) => setKnowledgeSyncMsg(r.message));
                    }}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    Sync from Server
                  </button>
                </>
              )}
            </div>
            {knowledgeSyncMsg && (
              <p className="text-xs text-slate-600 dark:text-slate-300">{knowledgeSyncMsg}</p>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Showing {filteredKnowledge.length} of {snap.knowledge.entries.length} isolated notes
            </span>
            <input
              type="text"
              value={knowledgeSearch}
              onChange={(e) => setKnowledgeSearch(e.target.value)}
              placeholder="Search knowledge..."
              aria-label="Search project knowledge"
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1 text-xs"
            />
          </div>
          <div className="space-y-2">
            {filteredKnowledge.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-4 text-xs text-slate-500">
                No matching project knowledge entries yet.
              </p>
            ) : (
              filteredKnowledge.map((entry) => (
                <div key={entry.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 text-xs space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold text-slate-900 dark:text-slate-100">{entry.title}</p>
                    <button
                      type="button"
                      onClick={() => {
                        const isServerId = /^know-[0-9a-f]{12}$/.test(entry.id);
                        if (snap.scope === 'project' && isServerId) {
                          void controller.deleteKnowledgeFromServer(entry.id).then((r) => {
                            setKnowledgeSyncMsg(r.message);
                          });
                        } else {
                          controller.removeKnowledge(entry.id);
                        }
                      }}
                      className="rounded border border-slate-200 dark:border-slate-700 px-2 py-0.5 text-[10px] font-medium text-rose-600 dark:text-rose-400 cursor-pointer"
                    >
                      Delete
                    </button>
                  </div>
                  <p className="text-slate-600 dark:text-slate-300 whitespace-pre-wrap">{entry.content}</p>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {activeTab === 'training' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 text-xs">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Dataset Consent Guard</h3>
            <p className="text-slate-500 dark:text-slate-400">
              Private project source code cannot enter training datasets without explicit opt-in in plugin settings and per-dataset authorization.
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <input
                type="text"
                value={dsName}
                onChange={(e) => setDsName(e.target.value)}
                placeholder="Project dataset name"
                className="flex-1 min-w-[200px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100"
              />
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-200">
                <input type="checkbox" checked={dsConsent} onChange={(e) => setDsConsent(e.target.checked)} />
                Explicit consent
              </label>
              <button
                type="button"
                onClick={handleAddProjectDataset}
                className="rounded-lg bg-slate-900 dark:bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white cursor-pointer"
              >
                Register Dataset
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            {snap.datasets.map((ds) => (
              <div key={ds.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1">
                <p className="font-semibold text-slate-900 dark:text-slate-100">{ds.name}</p>
                <p className="text-slate-500">{ds.source} · {ds.license}</p>
                <p className="font-mono text-[11px] text-slate-600 dark:text-slate-300">
                  status={ds.status} · consent={String(ds.trainingConsent)} · {ds.tokenEstimate.toLocaleString()} tok
                </p>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 text-xs">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Specialization Jobs (SFT / LoRA / QLoRA — Plan & Track)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <input
                type="text"
                value={jobName}
                onChange={(e) => setJobName(e.target.value)}
                placeholder="Job name"
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs"
              />
              <select
                aria-label="Training method"
                value={jobMethod}
                onChange={(e) => setJobMethod(e.target.value as 'sft' | 'lora' | 'qlora')}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs"
              >
                <option value="lora">LoRA</option>
                <option value="qlora">QLoRA</option>
                <option value="sft">SFT</option>
              </select>
              <select
                aria-label="Training dataset"
                value={jobDatasetId}
                onChange={(e) => setJobDatasetId(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs"
              >
                {snap.datasets.map((ds) => (
                  <option key={ds.id} value={ds.id}>{ds.name} ({ds.status})</option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleCreateTrainingJob}
                className="rounded-lg bg-slate-900 dark:bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white cursor-pointer"
              >
                Create Job Plan
              </button>
            </div>
            {jobFeedback && <p className="text-indigo-700 dark:text-indigo-300">{jobFeedback}</p>}
            <div className="space-y-2 pt-1">
              {snap.trainingJobs.map((job) => (
                <div key={job.id} className="rounded-lg border border-slate-100 dark:border-slate-800 p-3 flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-slate-100">{job.name}</p>
                    <p className="font-mono text-[11px] text-slate-500">{job.method.toUpperCase()} · {job.baseModelId} · {job.versionTag}</p>
                    <p className="text-slate-600 dark:text-slate-300">{job.notes}</p>
                  </div>
                  <span className={`rounded border px-2 py-0.5 text-[11px] font-medium ${
                    job.status === 'blocked'
                      ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20'
                      : 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20'
                  }`}>
                    {job.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'permissions' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 text-xs">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-600" aria-hidden="true" />
            Capability & Isolation Guarantees
          </h3>
          {Object.entries(snap.permissionsSummary).map(([k, v]) => (
            <div key={k} className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-slate-800 last:border-b-0">
              <span className="font-mono text-slate-700 dark:text-slate-300">{k}</span>
              <span className="inline-flex items-center gap-1 font-medium text-slate-900 dark:text-slate-100">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" /> {String(v)}
              </span>
            </div>
          ))}
        </div>
      )}

      {activeTab === 'logs' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={logSearch}
                onChange={(e) => setLogSearch(e.target.value)}
                placeholder="Search actions, actors, or details..."
                aria-label="Search audit logs"
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1 text-xs"
              />
              <select
                aria-label="Filter log outcome"
                value={logOutcomeFilter}
                onChange={(e) => setLogOutcomeFilter(e.target.value as 'all' | 'allowed' | 'blocked' | 'approval-required' | 'error')}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1 text-xs"
              >
                <option value="all">All Outcomes</option>
                <option value="allowed">allowed</option>
                <option value="blocked">blocked</option>
                <option value="approval-required">approval-required</option>
                <option value="error">error</option>
              </select>
              <span className="font-mono text-[11px] text-slate-500">
                {filteredAudits.length}/{snap.audits.length}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleExportLogs}
                className="rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Export JSON
              </button>
              <button
                type="button"
                onClick={() => controller.clearAuditLog()}
                className="rounded-lg border border-rose-300 dark:border-rose-800 px-2.5 py-1 text-[11px] font-medium text-rose-700 dark:text-rose-300 cursor-pointer"
              >
                Clear Log
              </button>
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {filteredAudits.length === 0 ? (
              <p className="px-4 py-4 text-slate-500">No audit entries match the active filters.</p>
            ) : (
              filteredAudits.map((a) => (
                <div key={a.id} className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-mono text-slate-900 dark:text-slate-100">{a.action} · <span className="text-slate-500">{a.actorId}</span></p>
                    <p className="text-slate-600 dark:text-slate-300">{a.detail}</p>
                  </div>
                  <span className="font-mono text-[11px] text-slate-500">{a.outcome} · {a.timestamp.slice(11, 19)}</span>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {activeTab === 'configuration' && <ConfigurationView snap={snap} controller={controller} />}
    </div>
  );
}
