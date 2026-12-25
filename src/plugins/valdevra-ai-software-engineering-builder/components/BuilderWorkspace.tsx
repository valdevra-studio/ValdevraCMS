import React, { useMemo, useState, useSyncExternalStore } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Code2,
  Download,
  FileCode2,
  FlaskConical,
  GitBranch,
  History,
  Layers,
  Package,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Trash2,
  XCircle,
} from '@/src/valdevra/iconsReact';
import { navigateValdevra } from '@cmsvaldevra/sdk';
import { resolveScopedPluginPath } from '@/src/valdevra/navigationScope';
import { AI_ENG_BUILDER_PLUGIN_ID } from '../manifest';
import type { AiEngBuilderController } from '../core/builderController';
import { compareReleases, computeTopologicalOrder } from '../core/codeGenerator';
import type { BlueprintSubPluginSpec } from '../core/contracts';

type BuilderTab =
  | 'overview'
  | 'workflow'
  | 'architecture'
  | 'sub-plugins'
  | 'artifacts'
  | 'testing'
  | 'releases';

export function BuilderDashboardWidget({ controller }: { controller: AiEngBuilderController }) {
  const snap = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
  const passed = snap.lastValidation.filter((v) => v.status === 'pass').length;
  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Factory plugin · Contract v{snap.contractVersion}
          </p>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            AI Software Engineering Builder
          </h3>
        </div>
        <button
          type="button"
          onClick={() =>
            navigateValdevra(
              resolveScopedPluginPath(AI_ENG_BUILDER_PLUGIN_ID, 'ai-eng-builder-workspace', '/admin/ai-engineering-builder')
            )
          }
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 dark:hover:bg-indigo-500 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span>Open</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
      <div className="grid grid-cols-3 gap-3 text-xs font-mono tabular-nums pt-1 border-t border-slate-100 dark:border-slate-800">
        <div>
          <p className="text-slate-500 dark:text-slate-400 font-sans">Sub-Plugins</p>
          <p className="font-semibold text-slate-900 dark:text-slate-100">{snap.subPlugins.length}</p>
        </div>
        <div>
          <p className="text-slate-500 dark:text-slate-400 font-sans">Artifacts</p>
          <p className="font-semibold text-slate-900 dark:text-slate-100">{snap.artifacts.length}</p>
        </div>
        <div>
          <p className="text-slate-500 dark:text-slate-400 font-sans">Checks</p>
          <p className="font-semibold text-slate-900 dark:text-slate-100">
            {snap.lastValidation.length > 0 ? `${passed}/${snap.lastValidation.length}` : 'Pending'}
          </p>
        </div>
      </div>
    </div>
  );
}

export function BuilderWorkspace({ controller }: { controller: AiEngBuilderController }) {
  const snap = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
  const aiStatus = controller.getAiPlatformStatus();

  const [tab, setTab] = useState<BuilderTab>('overview');
  const [selectedArtifactPath, setSelectedArtifactPath] = useState<string>('');
  const [artifactFilter, setArtifactFilter] = useState('');
  const [customOnlyArtifacts, setCustomOnlyArtifacts] = useState(false);
  const [draftsByPath, setDraftsByPath] = useState<Record<string, string>>({});
  const [moduleCategory, setModuleCategory] = useState<string>('all');
  const [moduleQuery, setModuleQuery] = useState('');
  const [expandedModuleId, setExpandedModuleId] = useState<string | null>(null);
  const [newModOpen, setNewModOpen] = useState(false);
  const [newModId, setNewModId] = useState('');
  const [newModName, setNewModName] = useState('');
  const [newModCap, setNewModCap] = useState('engineering.');
  const [newModDesc, setNewModDesc] = useState('');
  const [newModCat, setNewModCat] = useState<BlueprintSubPluginSpec['category']>('generation');
  const [releaseNotes, setReleaseNotes] = useState('');
  const [releaseProduct, setReleaseProduct] = useState<'ecosystem' | 'master-plugin' | 'theme'>('ecosystem');
  const [releaseBump, setReleaseBump] = useState<'patch' | 'minor' | 'major'>('minor');
  const [notice, setNotice] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const customModifiedCount = useMemo(
    () => snap.artifacts.filter((a) => a.customModified).length,
    [snap.artifacts]
  );

  const filteredArtifacts = useMemo(() => {
    const q = artifactFilter.trim().toLowerCase();
    return snap.artifacts.filter((a) => {
      if (customOnlyArtifacts && !a.customModified) return false;
      return !q || a.path.toLowerCase().includes(q);
    });
  }, [snap.artifacts, artifactFilter, customOnlyArtifacts]);

  const activeArtifact = useMemo(
    () =>
      filteredArtifacts.find((a) => a.path === selectedArtifactPath) ??
      filteredArtifacts[0] ??
      null,
    [filteredArtifacts, selectedArtifactPath]
  );

  const activeDraft = activeArtifact
    ? (Object.prototype.hasOwnProperty.call(draftsByPath, activeArtifact.path)
        ? draftsByPath[activeArtifact.path]
        : activeArtifact.content)
    : '';
  const isActiveDraftDirty = Boolean(
    activeArtifact &&
      Object.prototype.hasOwnProperty.call(draftsByPath, activeArtifact.path) &&
      draftsByPath[activeArtifact.path] !== activeArtifact.content
  );

  const filteredModules = useMemo(() => {
    const q = moduleQuery.trim().toLowerCase();
    return snap.subPlugins.filter((m) => {
      if (moduleCategory !== 'all' && m.category !== moduleCategory) return false;
      if (!q) return true;
      return (
        m.id.toLowerCase().includes(q) ||
        m.name.toLowerCase().includes(q) ||
        m.capability.toLowerCase().includes(q) ||
        m.description.toLowerCase().includes(q)
      );
    });
  }, [snap.subPlugins, moduleCategory, moduleQuery]);

  const topoPlan = useMemo(
    () => computeTopologicalOrder(snap.subPlugins),
    [snap.subPlugins]
  );

  const dependentsByModule = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const mod of snap.subPlugins) {
      for (const dep of mod.dependencies) {
        const list = map.get(dep) ?? [];
        list.push(mod.id);
        map.set(dep, list);
      }
    }
    return map;
  }, [snap.subPlugins]);

  const completedSteps = snap.workflowSteps.filter((s) => s.status === 'completed').length;
  const passedChecks = snap.lastValidation.filter((v) => v.status === 'pass').length;
  const failedChecks = snap.lastValidation.filter((v) => v.status === 'fail').length;

  const triggerDownload = (filename: string, content: string, mime = 'application/json') => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSaveActiveDraft = () => {
    if (!activeArtifact || !isActiveDraftDirty) return;
    controller.markArtifactCustomModified(activeArtifact.path, activeDraft);
    setDraftsByPath((prev) => {
      const next = { ...prev };
      delete next[activeArtifact.path];
      return next;
    });
    setNotice({
      tone: 'ok',
      text: `Saved custom edit to ${activeArtifact.path} (protected from regeneration).`,
    });
  };

  const handleDiscardActiveDraft = () => {
    if (!activeArtifact) return;
    setDraftsByPath((prev) => {
      const next = { ...prev };
      delete next[activeArtifact.path];
      return next;
    });
  };

  const handleRevertActiveArtifact = () => {
    if (!activeArtifact) return;
    const res = controller.revertArtifactToGenerated(activeArtifact.path);
    if (!res.ok) {
      setNotice({ tone: 'err', text: res.error ?? 'Could not revert artifact.' });
      return;
    }
    handleDiscardActiveDraft();
    setNotice({ tone: 'ok', text: `Reverted ${activeArtifact.path} to factory output.` });
  };

  const handleDownloadExport = () => {
    const json = controller.exportEcosystemJson();
    triggerDownload(`valdevra-ai-engineering-ecosystem-v${snap.masterPluginVersion}.json`, json);
    setNotice({ tone: 'ok', text: `Exported ecosystem bundle (${snap.artifacts.length} artifacts).` });
  };

  const navItems: Array<{ id: BuilderTab; label: string }> = [
    { id: 'overview', label: 'Overview' },
    { id: 'workflow', label: 'Generation Workflow' },
    { id: 'architecture', label: 'Architecture' },
    { id: 'sub-plugins', label: 'Sub-Plugins' },
    { id: 'artifacts', label: 'Generated Code' },
    { id: 'testing', label: 'Validation' },
    { id: 'releases', label: 'Packages & Releases' },
  ];

  return (
    <div className="space-y-6 text-slate-900 dark:text-slate-100">
      <header className="flex flex-col gap-4 border-b border-slate-200 dark:border-slate-800 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-1.5 min-w-0">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Factory master plugin · Contract v{snap.contractVersion} · Master v{snap.masterPluginVersion} · Theme v{snap.themeVersion}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            AI Software Engineering Builder
          </h1>
          <p className="max-w-2xl text-sm text-slate-600 dark:text-slate-300">
            Generates, validates, packages, and maintains the runtime Engineering Master Plugin, 24 independent sub-plugins, and project-installable Studio Theme without coupling runtime projects to the factory.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() =>
              navigateValdevra(
                resolveScopedPluginPath('valdevra-ai-software-engineering', 'ai-eng-master-workspace', '/admin/ai-engineering')
              )
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Open Master Engine</span>
          </button>
          <button
            type="button"
            onClick={() => navigateValdevra('/?previewTheme=valdevra-ai-software-engineering-theme')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Layers className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Preview Studio Theme</span>
          </button>
          <button
            type="button"
            onClick={() => {
              const res = controller.runFullGenerationWorkflow();
              setNotice({
                tone: res.validation.some((v) => v.status === 'fail') ? 'err' : 'ok',
                text: `Completed 16-step build workflow: ${res.validation.filter((v) => v.status === 'pass').length}/${res.validation.length} checks passed.`,
              });
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 dark:hover:bg-indigo-500 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Run Full Build</span>
          </button>
        </div>
      </header>

      {notice && (
        <div
          role="status"
          className={`flex items-center justify-between gap-3 rounded-lg border px-4 py-2.5 text-xs ${
            notice.tone === 'ok'
              ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200'
              : 'border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-900 dark:text-rose-200'
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      <nav
        aria-label="Builder sections"
        className="flex items-center gap-1 overflow-x-auto pb-1 border-b border-slate-200 dark:border-slate-800"
      >
        {navItems.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`px-3.5 py-2 text-xs font-medium rounded-t-lg border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === item.id
                ? 'border-slate-900 dark:border-indigo-400 text-slate-900 dark:text-white bg-slate-50 dark:bg-slate-900'
                : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            {item.label}
          </button>
        ))}
      </nav>

      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">Engineering Sub-Plugins</p>
              <p className="mt-1 text-2xl font-semibold font-mono tabular-nums">
                {snap.subPlugins.length}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Independent manifests & tests
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">Generated Artifacts</p>
              <p className="mt-1 text-2xl font-semibold font-mono tabular-nums">
                {snap.artifacts.length}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Incremental merge safe
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">Workflow Progress</p>
              <p className="mt-1 text-2xl font-semibold font-mono tabular-nums">
                {completedSteps}/{snap.workflowSteps.length}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Guided build stages
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">Validation Checks</p>
              <p className="mt-1 text-2xl font-semibold font-mono tabular-nums">
                {snap.lastValidation.length > 0 ? `${passedChecks}/${snap.lastValidation.length}` : '0'}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {failedChecks > 0 ? `${failedChecks} failing` : 'Zero failures'}
              </p>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2">
              <p className="text-xs text-slate-500 dark:text-slate-400">Layer 1 · Factory</p>
              <h2 className="text-base font-semibold">AI Software Engineering Builder</h2>
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                Owns product generation, typed contracts, dependency checks, SemVer releases, and rollback packages. Never required at project runtime.
              </p>
              <div className="pt-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const m = controller.generateAllProducts();
                    setNotice({ tone: 'ok', text: `Generated artifacts: +${m.added} added, ~${m.updated} updated, ${m.preserved} custom preserved.` });
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Generate All</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadExport}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Export JSON</span>
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2">
              <p className="text-xs text-slate-500 dark:text-slate-400">Layer 2 · Runtime Engine</p>
              <h2 className="text-base font-semibold">Engineering Master Plugin</h2>
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                Coordinates 24 modules, 12 specialized agents, 10-stage app generation, incremental diffs, and safe checks. AI Platform contract:{' '}
                <span className="font-mono">{aiStatus.available ? 'linked' : 'standby'}</span>.
              </p>
              <button
                type="button"
                onClick={() =>
                  navigateValdevra(
                    resolveScopedPluginPath('valdevra-ai-software-engineering', 'ai-eng-master-workspace', '/admin/ai-engineering')
                  )
                }
                className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline pt-2 cursor-pointer"
              >
                <span>Open Engineering Engine</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2">
              <p className="text-xs text-slate-500 dark:text-slate-400">Layer 3 · Project UI</p>
              <h2 className="text-base font-semibold">Engineering Studio Theme</h2>
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                Installable inside individual Valdevra Studio projects. Uninstalling never deletes source code, generated apps, DB records, Git history, or docs.
              </p>
              <button
                type="button"
                onClick={() => navigateValdevra('/?previewTheme=valdevra-ai-software-engineering-theme')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline pt-2 cursor-pointer"
              >
                <span>Preview Studio Theme</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">Implementation Status Matrix</h2>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Evidence-based lifecycle definitions
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="py-2 pr-4 font-medium">Product / Layer</th>
                    <th className="py-2 pr-4 font-medium">Identifier</th>
                    <th className="py-2 pr-4 font-medium">Version</th>
                    <th className="py-2 pr-4 font-medium">Status</th>
                    <th className="py-2 font-medium">Isolation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  <tr>
                    <td className="py-2.5 pr-4 font-medium">Builder Factory Plugin</td>
                    <td className="py-2.5 pr-4 font-mono">valdevra-ai-software-engineering-builder</td>
                    <td className="py-2.5 pr-4 font-mono tabular-nums">1.0.0</td>
                    <td className="py-2.5 pr-4 font-mono">IMPLEMENTED</td>
                    <td className="py-2.5 text-slate-600 dark:text-slate-300">SDK-only · Factory data isolated</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-4 font-medium">Engineering Master Plugin</td>
                    <td className="py-2.5 pr-4 font-mono">{snap.masterPluginId}</td>
                    <td className="py-2.5 pr-4 font-mono tabular-nums">{snap.masterPluginVersion}</td>
                    <td className="py-2.5 pr-4 font-mono">{passedChecks > 0 && failedChecks === 0 ? 'TESTED' : 'IMPLEMENTED'}</td>
                    <td className="py-2.5 text-slate-600 dark:text-slate-300">Builder-independent · Per-project</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-4 font-medium">Engineering Studio Theme</td>
                    <td className="py-2.5 pr-4 font-mono">{snap.themeId}</td>
                    <td className="py-2.5 pr-4 font-mono tabular-nums">{snap.themeVersion}</td>
                    <td className="py-2.5 pr-4 font-mono">IMPLEMENTED</td>
                    <td className="py-2.5 text-slate-600 dark:text-slate-300">Service contract · Uninstall-safe</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {tab === 'workflow' && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold">16-Step Product Generation Workflow</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Audits ValdevraCMS, binds the AI Platform, generates contracts/sub-plugins/master/theme, validates, packages, and prepares release approval.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                const res = controller.runFullGenerationWorkflow();
                setNotice({
                  tone: res.validation.some((v) => v.status === 'fail') ? 'err' : 'ok',
                  text: `Executed all 16 steps (${res.validation.filter((v) => v.status === 'pass').length}/${res.validation.length} checks passed).`,
                });
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 dark:hover:bg-indigo-500 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Execute 16-Step Workflow</span>
            </button>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            {snap.workflowSteps.map((s) => (
              <div key={s.step} className="p-4 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-1 min-w-0">
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400 mr-2">
                      {String(s.step).padStart(2, '0')}.
                    </span>
                    {s.title}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400">{s.description}</p>
                  {s.logs.length > 0 && (
                    <ul className="pt-1 space-y-0.5 text-xs font-mono text-slate-600 dark:text-slate-300">
                      {s.logs.map((line, i) => (
                        <li key={i}>{line}</li>
                      ))}
                    </ul>
                  )}
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-medium whitespace-nowrap shrink-0">
                  {s.status === 'completed' ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  ) : s.status === 'failed' ? (
                    <XCircle className="h-4 w-4 text-rose-600 dark:text-rose-400" aria-hidden="true" />
                  ) : null}
                  <span className="capitalize text-slate-600 dark:text-slate-300">{s.status}</span>
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {tab === 'architecture' && (
        <section className="space-y-5">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <h2 className="text-base font-semibold">3-Layer Ecosystem Boundary Diagram</h2>
            <div className="overflow-x-auto">
              <svg viewBox="0 0 880 220" className="w-full min-w-[640px] h-auto" role="img" aria-label="Builder to Master Plugin to Theme architecture">
                <defs>
                  <marker id="arr-eng" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                    <path d="M 0 0 L 10 5 L 0 10 z" fill="#64748b" />
                  </marker>
                </defs>
                <rect x="20" y="30" width="185" height="90" rx="10" fill="none" stroke="#64748b" strokeWidth="1.5" />
                <text x="112" y="64" textAnchor="middle" className="fill-current text-[13px] font-semibold">Layer 1: Builder</text>
                <text x="112" y="84" textAnchor="middle" fill="#64748b" className="text-[11px]">Factory · Releases</text>
                <text x="112" y="102" textAnchor="middle" fill="#64748b" className="text-[10px]">No runtime lock-in</text>

                <rect x="255" y="30" width="210" height="90" rx="10" fill="none" stroke="#4f46e5" strokeWidth="1.5" />
                <text x="360" y="64" textAnchor="middle" className="fill-current text-[13px] font-semibold">Layer 2: Master Engine</text>
                <text x="360" y="84" textAnchor="middle" fill="#64748b" className="text-[11px]">ai-engineering:core</text>
                <text x="360" y="102" textAnchor="middle" fill="#64748b" className="text-[10px]">24 sub-plugins · 12 agents</text>

                <rect x="515" y="30" width="175" height="90" rx="10" fill="none" stroke="#64748b" strokeWidth="1.5" />
                <text x="602" y="64" textAnchor="middle" className="fill-current text-[13px] font-semibold">Layer 3: Theme</text>
                <text x="602" y="84" textAnchor="middle" fill="#64748b" className="text-[11px]">Project Studio UI</text>
                <text x="602" y="102" textAnchor="middle" fill="#64748b" className="text-[10px]">sdk.getService() only</text>

                <rect x="720" y="30" width="140" height="90" rx="10" fill="none" stroke="#0f766e" strokeWidth="1.5" />
                <text x="790" y="64" textAnchor="middle" className="fill-current text-[13px] font-semibold">Project A / B</text>
                <text x="790" y="84" textAnchor="middle" fill="#64748b" className="text-[11px]">Isolated files</text>
                <text x="790" y="102" textAnchor="middle" fill="#64748b" className="text-[10px]">PG / Firestore</text>

                <rect x="255" y="148" width="210" height="54" rx="8" fill="none" stroke="#64748b" strokeWidth="1.2" strokeDasharray="4 4" />
                <text x="360" y="172" textAnchor="middle" className="fill-current text-[12px] font-medium">Existing AI Agent Platform</text>
                <text x="360" y="189" textAnchor="middle" fill="#64748b" className="text-[10px]">ai-platform:core · /api/ai/*</text>

                <line x1="205" y1="75" x2="252" y2="75" stroke="#64748b" strokeWidth="1.5" markerEnd="url(#arr-eng)" />
                <line x1="465" y1="75" x2="512" y2="75" stroke="#64748b" strokeWidth="1.5" markerEnd="url(#arr-eng)" />
                <line x1="690" y1="75" x2="717" y2="75" stroke="#64748b" strokeWidth="1.5" markerEnd="url(#arr-eng)" />
                <line x1="360" y1="120" x2="360" y2="145" stroke="#64748b" strokeWidth="1.5" markerEnd="url(#arr-eng)" />
              </svg>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  controller.generateContracts();
                  setNotice({ tone: 'ok', text: `Regenerated shared contract artifact v${snap.contractVersion}.` });
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <FileCode2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Generate Contracts</span>
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold">Topological Build Order</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Dependency-sorted execution tiers guaranteeing every sub-plugin loads after its prerequisites.
                </p>
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
                {topoPlan.tiers.length} tiers · {topoPlan.flat.length}/{snap.subPlugins.length} resolved
                {topoPlan.cyclicIds.length > 0 ? ` · ${topoPlan.cyclicIds.length} cyclic` : ''}
              </span>
            </div>
            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
              {topoPlan.tiers.map((tier, idx) => (
                <div
                  key={idx}
                  className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3 space-y-2"
                >
                  <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    <span>Tier {idx}</span>
                    <span>{tier.length} module{tier.length === 1 ? '' : 's'}</span>
                  </div>
                  <ul className="space-y-1 text-xs font-mono">
                    {tier.map((id) => {
                      const fanOut = dependentsByModule.get(id)?.length ?? 0;
                      return (
                        <li
                          key={id}
                          className="flex items-center justify-between gap-2 rounded px-2 py-1 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800"
                        >
                          <span className="truncate">{id}</span>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 shrink-0 tabular-nums">
                            {fanOut > 0 ? `→${fanOut}` : 'leaf'}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {tab === 'sub-plugins' && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <input
                type="search"
                value={moduleQuery}
                onChange={(e) => setModuleQuery(e.target.value)}
                placeholder="Search sub-plugins..."
                aria-label="Search sub-plugins"
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs w-52"
              />
              <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/70">
                {['all', 'core', 'intelligence', 'generation', 'quality', 'infrastructure', 'governance'].map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setModuleCategory(cat)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize cursor-pointer whitespace-nowrap shrink-0 ${
                      moduleCategory === cat
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setNewModOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 dark:hover:bg-indigo-500 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>New Sub-Plugin</span>
            </button>
          </div>

          {newModOpen && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const res = controller.addCustomSubPlugin({
                  id: newModId,
                  name: newModName,
                  category: newModCat,
                  capability: newModCap,
                  description: newModDesc,
                  dependencies: ['eng-core'],
                });
                if (!res.ok) {
                  setNotice({ tone: 'err', text: res.error ?? 'Failed to add sub-plugin.' });
                } else {
                  setNotice({ tone: 'ok', text: `Created and generated sub-plugin "${newModId}".` });
                  setNewModId('');
                  setNewModName('');
                  setNewModCap('engineering.');
                  setNewModDesc('');
                  setNewModOpen(false);
                }
              }}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
            >
              <label className="text-xs space-y-1">
                <span className="font-medium text-slate-700 dark:text-slate-300">Identifier</span>
                <input
                  required
                  value={newModId}
                  onChange={(e) => setNewModId(e.target.value)}
                  placeholder="eng-performance"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
                />
              </label>
              <label className="text-xs space-y-1">
                <span className="font-medium text-slate-700 dark:text-slate-300">Name</span>
                <input
                  required
                  value={newModName}
                  onChange={(e) => setNewModName(e.target.value)}
                  placeholder="Performance Engineering"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
                />
              </label>
              <label className="text-xs space-y-1">
                <span className="font-medium text-slate-700 dark:text-slate-300">Capability</span>
                <input
                  required
                  value={newModCap}
                  onChange={(e) => setNewModCap(e.target.value)}
                  placeholder="engineering.performance"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs font-mono"
                />
              </label>
              <label className="text-xs space-y-1">
                <span className="font-medium text-slate-700 dark:text-slate-300">Category</span>
                <select
                  value={newModCat}
                  onChange={(e) => setNewModCat(e.target.value as BlueprintSubPluginSpec['category'])}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
                >
                  <option value="core">core</option>
                  <option value="intelligence">intelligence</option>
                  <option value="generation">generation</option>
                  <option value="quality">quality</option>
                  <option value="infrastructure">infrastructure</option>
                  <option value="governance">governance</option>
                </select>
              </label>
              <label className="text-xs space-y-1 sm:col-span-2 lg:col-span-3">
                <span className="font-medium text-slate-700 dark:text-slate-300">Description</span>
                <input
                  value={newModDesc}
                  onChange={(e) => setNewModDesc(e.target.value)}
                  placeholder="Audits bundle size, rendering latency, and Core Web Vitals."
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
                />
              </label>
              <div className="flex items-end gap-2">
                <button
                  type="submit"
                  className="rounded-lg bg-slate-900 dark:bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white cursor-pointer"
                >
                  Create & Generate
                </button>
                <button
                  type="button"
                  onClick={() => setNewModOpen(false)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-2.5 px-4 font-medium">Module</th>
                  <th className="py-2.5 px-3 font-medium">Capability</th>
                  <th className="py-2.5 px-3 font-medium">Category</th>
                  <th className="py-2.5 px-3 font-medium">Status</th>
                  <th className="py-2.5 px-4 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredModules.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 px-4 text-center text-slate-500 dark:text-slate-400">
                      No sub-plugins match the current filter.
                    </td>
                  </tr>
                ) : (
                  filteredModules.map((mod) => {
                    const isExpanded = expandedModuleId === mod.id;
                    const dependents = dependentsByModule.get(mod.id) ?? [];
                    return (
                      <React.Fragment key={mod.id}>
                        <tr className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                          <td className="py-2.5 px-4">
                            <button
                              type="button"
                              onClick={() => setExpandedModuleId(isExpanded ? null : mod.id)}
                              className="text-left cursor-pointer group"
                            >
                              <p className="font-medium text-slate-900 dark:text-slate-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400">
                                {mod.name}
                              </p>
                              <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                                {mod.id} · v{mod.version}
                                {mod.customized ? ' · custom' : ''}
                              </p>
                            </button>
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[11px]">{mod.capability}</td>
                          <td className="py-2.5 px-3 capitalize text-slate-600 dark:text-slate-300">{mod.category}</td>
                          <td className="py-2.5 px-3 font-mono text-[11px]">{mod.status}</td>
                          <td className="py-2.5 px-4 text-right">
                            <div className="inline-flex items-center gap-3">
                              <button
                                type="button"
                                onClick={() => setExpandedModuleId(isExpanded ? null : mod.id)}
                                className="text-xs text-slate-600 dark:text-slate-300 hover:underline whitespace-nowrap cursor-pointer"
                              >
                                {isExpanded ? 'Hide' : 'Inspect'}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const res = controller.generateSubPlugin(mod.id);
                                  if (res) {
                                    setNotice({
                                      tone: 'ok',
                                      text: `Generated ${mod.id}: +${res.added} added, ~${res.updated} updated, ${res.preserved} custom preserved.`,
                                    });
                                    setSelectedArtifactPath(`generated/sub-plugins/${mod.id}/index.ts`);
                                    setTab('artifacts');
                                  }
                                }}
                                className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap cursor-pointer"
                              >
                                Generate
                              </button>
                              {mod.customized ? (
                                <button
                                  type="button"
                                  aria-label={`Delete custom sub-plugin ${mod.id}`}
                                  onClick={() => {
                                    const res = controller.removeCustomSubPlugin(mod.id);
                                    if (!res.ok) {
                                      setNotice({ tone: 'err', text: res.error ?? 'Could not delete sub-plugin.' });
                                    } else {
                                      setNotice({ tone: 'ok', text: `Deleted custom sub-plugin "${mod.id}".` });
                                      if (expandedModuleId === mod.id) setExpandedModuleId(null);
                                    }
                                  }}
                                  className="inline-flex items-center gap-1 text-xs text-rose-600 dark:text-rose-400 hover:underline whitespace-nowrap cursor-pointer"
                                >
                                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                                  <span>Delete</span>
                                </button>
                              ) : null}
                            </div>
                          </td>
                        </tr>
                        {isExpanded ? (
                          <tr className="bg-slate-50/70 dark:bg-slate-950/60">
                            <td colSpan={5} className="px-4 py-3 text-xs space-y-2">
                              <p className="text-slate-700 dark:text-slate-300">{mod.description}</p>
                              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 font-mono text-[11px]">
                                <div>
                                  <p className="font-sans font-medium text-slate-500 dark:text-slate-400">Dependencies</p>
                                  <p className="mt-0.5">{mod.dependencies.length > 0 ? mod.dependencies.join(', ') : 'None'}</p>
                                </div>
                                <div>
                                  <p className="font-sans font-medium text-slate-500 dark:text-slate-400">Used By</p>
                                  <p className="mt-0.5">{dependents.length > 0 ? dependents.join(', ') : 'None'}</p>
                                </div>
                                <div>
                                  <p className="font-sans font-medium text-slate-500 dark:text-slate-400">Permissions</p>
                                  <p className="mt-0.5">{mod.permissions.join(', ')}</p>
                                </div>
                                <div>
                                  <p className="font-sans font-medium text-slate-500 dark:text-slate-400">Events</p>
                                  <p className="mt-0.5">{mod.eventsEmitted.join(', ')}</p>
                                </div>
                              </div>
                            </td>
                          </tr>
                        ) : null}
                      </React.Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === 'artifacts' && (
        <section className="grid gap-4 lg:grid-cols-[300px_1fr]">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-2 max-h-[560px] overflow-y-auto">
            <input
              value={artifactFilter}
              onChange={(e) => setArtifactFilter(e.target.value)}
              placeholder="Filter generated files..."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
            />
            <label className="flex items-center justify-between gap-2 px-1 text-[11px] text-slate-600 dark:text-slate-400 cursor-pointer">
              <span className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={customOnlyArtifacts}
                  onChange={(e) => setCustomOnlyArtifacts(e.target.checked)}
                />
                <span>Custom modified only</span>
              </span>
              <span className="font-mono tabular-nums">{customModifiedCount}</span>
            </label>
            {filteredArtifacts.length === 0 ? (
              <div className="p-4 text-center text-xs text-slate-500 dark:text-slate-400 space-y-2">
                <p>No matching artifacts.</p>
                {snap.artifacts.length === 0 ? (
                  <button
                    type="button"
                    onClick={() => controller.generateAllProducts()}
                    className="rounded-lg bg-slate-900 dark:bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white cursor-pointer"
                  >
                    Generate All
                  </button>
                ) : null}
              </div>
            ) : (
              <ul className="space-y-0.5">
                {filteredArtifacts.map((file) => {
                  const hasUnsaved =
                    Object.prototype.hasOwnProperty.call(draftsByPath, file.path) &&
                    draftsByPath[file.path] !== file.content;
                  return (
                    <li key={file.path}>
                      <button
                        type="button"
                        onClick={() => setSelectedArtifactPath(file.path)}
                        className={`w-full text-left rounded-md px-2.5 py-1.5 text-[11px] font-mono truncate cursor-pointer ${
                          activeArtifact?.path === file.path
                            ? 'bg-slate-900 text-white dark:bg-indigo-600'
                            : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        {hasUnsaved ? '• ' : file.customModified ? '* ' : ''}
                        {file.path}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 min-w-0">
            {activeArtifact ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-2.5">
                  <div className="min-w-0">
                    <p className="font-mono text-xs font-medium truncate">{activeArtifact.path}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      hash {activeArtifact.hash} ·{' '}
                      {isActiveDraftDirty
                        ? 'unsaved changes'
                        : activeArtifact.customModified
                          ? 'custom modified (preserved on regen)'
                          : 'factory generated'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {isActiveDraftDirty ? (
                      <>
                        <button
                          type="button"
                          onClick={handleDiscardActiveDraft}
                          className="rounded-md border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-xs font-medium cursor-pointer"
                        >
                          Discard
                        </button>
                        <button
                          type="button"
                          onClick={handleSaveActiveDraft}
                          className="rounded-md bg-slate-900 dark:bg-indigo-600 px-2.5 py-1 text-xs font-medium text-white cursor-pointer"
                        >
                          Save (Ctrl+S)
                        </button>
                      </>
                    ) : null}
                    {activeArtifact.customModified ? (
                      <button
                        type="button"
                        onClick={handleRevertActiveArtifact}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-xs font-medium cursor-pointer"
                      >
                        <RotateCcw className="h-3 w-3" aria-hidden="true" />
                        <span>Revert</span>
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() =>
                        triggerDownload(
                          activeArtifact.path.split('/').pop() ?? 'artifact.txt',
                          activeDraft,
                          'text/plain;charset=utf-8'
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-xs font-medium cursor-pointer"
                    >
                      <Download className="h-3 w-3" aria-hidden="true" />
                      <span>Download</span>
                    </button>
                  </div>
                </div>
                <textarea
                  value={activeDraft}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setDraftsByPath((prev) => ({
                      ...prev,
                      [activeArtifact.path]: nextVal,
                    }));
                  }}
                  onKeyDown={(e) => {
                    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
                      e.preventDefault();
                      handleSaveActiveDraft();
                    }
                  }}
                  className="w-full h-[460px] rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 font-mono text-xs leading-relaxed focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  aria-label="Artifact source editor"
                />
              </>
            ) : (
              <div className="py-16 text-center text-sm text-slate-500 dark:text-slate-400">
                Select or generate an artifact to inspect and edit its executable source code.
              </div>
            )}
          </div>
        </section>
      )}

      {tab === 'testing' && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold">Automated Product Validation</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Runs unit, integration, contract, boundary, security, theme, install, upgrade, and isolation checks.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                const res = controller.runValidationSuite();
                setNotice({
                  tone: res.some((r) => r.status === 'fail') ? 'err' : 'ok',
                  text: `Validation finished: ${res.filter((r) => r.status === 'pass').length}/${res.length} passed.`,
                });
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 dark:hover:bg-indigo-500 cursor-pointer"
            >
              <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Run Validation Suite</span>
            </button>
          </div>
          {snap.lastValidation.length === 0 ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              No validation report yet. Click Run Validation Suite to execute checks.
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              {snap.lastValidation.map((chk) => (
                <div key={chk.id} className="p-4 flex items-start justify-between gap-4">
                  <div className="space-y-1">
                    <p className="text-sm font-medium">{chk.label}</p>
                    <p className="text-xs text-slate-600 dark:text-slate-400">{chk.detail}</p>
                  </div>
                  <div className="text-right text-xs font-mono tabular-nums whitespace-nowrap shrink-0">
                    <span
                      className={
                        chk.status === 'pass'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : chk.status === 'warn'
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-rose-700 dark:text-rose-400'
                      }
                    >
                      {chk.status.toUpperCase()}
                    </span>
                    <p className="text-slate-500 dark:text-slate-400">{chk.suite} · {chk.durationMs}ms</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {tab === 'releases' && (
        <section className="space-y-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (snap.artifacts.length === 0) controller.generateAllProducts();
              const rel = controller.createRelease({
                product: releaseProduct,
                bump: releaseBump,
                releaseNotes,
              });
              setReleaseNotes('');
              setNotice({
                tone: 'ok',
                text: `Created ${rel.product} release v${rel.version} (${rel.integrityHash}).`,
              });
            }}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid gap-3 sm:grid-cols-4"
          >
            <label className="text-xs space-y-1">
              <span className="font-medium">Product</span>
              <select
                value={releaseProduct}
                onChange={(e) => setReleaseProduct(e.target.value as 'ecosystem' | 'master-plugin' | 'theme')}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
              >
                <option value="ecosystem">Full Ecosystem</option>
                <option value="master-plugin">Master Plugin</option>
                <option value="theme">Studio Theme</option>
              </select>
            </label>
            <label className="text-xs space-y-1">
              <span className="font-medium">Version Bump</span>
              <select
                value={releaseBump}
                onChange={(e) => setReleaseBump(e.target.value as 'patch' | 'minor' | 'major')}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
              >
                <option value="patch">Patch</option>
                <option value="minor">Minor</option>
                <option value="major">Major</option>
              </select>
            </label>
            <label className="text-xs space-y-1">
              <span className="font-medium">Release Notes</span>
              <input
                value={releaseNotes}
                onChange={(e) => setReleaseNotes(e.target.value)}
                placeholder="Summary of changes"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
              />
            </label>
            <div className="flex items-end gap-2">
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white cursor-pointer whitespace-nowrap"
              >
                <Package className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Cut Release</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadExport}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Export</span>
              </button>
            </div>
          </form>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
              <div className="flex items-center gap-2">
                <GitBranch className="h-4 w-4 text-slate-500" aria-hidden="true" />
                <h3 className="text-sm font-semibold">Release Packages</h3>
              </div>
              {snap.releases.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">No releases cut yet.</p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {snap.releases.map((rel, idx) => {
                    const prevSameProduct =
                      snap.releases
                        .slice(idx + 1)
                        .find((r) => r.product === rel.product) ?? null;
                    const diff = prevSameProduct ? compareReleases(prevSameProduct, rel) : null;
                    return (
                      <div key={rel.id} className="py-3 flex items-start justify-between gap-3 text-xs">
                        <div className="space-y-0.5 min-w-0">
                          <p className="font-semibold">
                            {rel.product} · <span className="font-mono">v{rel.version}</span>
                          </p>
                          <p className="text-slate-600 dark:text-slate-400">{rel.releaseNotes}</p>
                          <p className="font-mono text-[11px] text-slate-500">
                            {rel.integrityHash} · {rel.fileCount} files
                            {diff
                              ? ` · +${diff.addedPaths.length} ~${diff.modifiedPaths.length} -${diff.removedPaths.length}`
                              : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              const json = controller.exportSingleReleaseJson(rel.id);
                              if (json) {
                                triggerDownload(`${rel.productId}-v${rel.version}.json`, json);
                                setNotice({ tone: 'ok', text: `Downloaded release ${rel.product} v${rel.version}.` });
                              }
                            }}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-300 dark:border-slate-700 px-2 py-1 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                          >
                            <Download className="h-3 w-3" aria-hidden="true" />
                            <span>JSON</span>
                          </button>
                          {rel.approved ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                              Approved
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                controller.approveRelease(rel.id);
                                setNotice({ tone: 'ok', text: `Approved release v${rel.version}.` });
                              }}
                              className="rounded-md bg-slate-900 dark:bg-indigo-600 px-2.5 py-1 text-white whitespace-nowrap cursor-pointer"
                            >
                              Approve Release
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 text-slate-500" aria-hidden="true" />
                <h3 className="text-sm font-semibold">Rollback Snapshots</h3>
              </div>
              {snap.rollbacks.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Snapshots are created automatically before regeneration or version bumps.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {snap.rollbacks.map((rb) => (
                    <div key={rb.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                      <div>
                        <p className="font-medium">{rb.label}</p>
                        <p className="font-mono text-[11px] text-slate-500">
                          v{rb.version} · {rb.artifacts.length} files · {new Date(rb.createdAt).toLocaleString()}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (controller.restoreRollback(rb.id)) {
                            setNotice({ tone: 'ok', text: `Rolled back to snapshot "${rb.label}".` });
                          }
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-300 dark:border-slate-700 px-2.5 py-1 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <RotateCcw className="h-3 w-3" aria-hidden="true" />
                        <span>Restore</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
