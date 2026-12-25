import React, { useState, useSyncExternalStore } from 'react';
import {
  ArrowRight,
  Code2,
  FlaskConical,
  Layers,
  Play,
  ShieldCheck,
} from '@/src/valdevra/iconsReact';
import { navigateValdevra } from '@cmsvaldevra/sdk';
import { resolveScopedPluginPath } from '@/src/valdevra/navigationScope';
import { AI_ENG_MASTER_PLUGIN_ID } from '../manifest';
import type { AiEngMasterController } from '../core/engineeringController';

type EngineTab = 'modules' | 'agents' | 'pipeline' | 'workspaces' | 'security';

export function EngineeringDashboardWidget({ controller }: { controller: AiEngMasterController }) {
  const snap = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
  const enabledCount = snap.modules.filter((m) => m.enabled).length;
  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Runtime engine · {snap.activeProjectId}
          </p>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            AI Software Engineering Master
          </h3>
        </div>
        <button
          type="button"
          onClick={() =>
            navigateValdevra(
              resolveScopedPluginPath(AI_ENG_MASTER_PLUGIN_ID, 'ai-eng-master-workspace', '/admin/ai-engineering')
            )
          }
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span>Manage</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
      <div className="grid grid-cols-3 gap-3 text-xs font-mono tabular-nums pt-1 border-t border-slate-100 dark:border-slate-800">
        <div>
          <p className="text-slate-500 dark:text-slate-400 font-sans">Modules</p>
          <p className="font-semibold text-slate-900 dark:text-slate-100">{enabledCount}/{snap.catalog.length}</p>
        </div>
        <div>
          <p className="text-slate-500 dark:text-slate-400 font-sans">Agents</p>
          <p className="font-semibold text-slate-900 dark:text-slate-100">{snap.agents.length}</p>
        </div>
        <div>
          <p className="text-slate-500 dark:text-slate-400 font-sans">Files</p>
          <p className="font-semibold text-slate-900 dark:text-slate-100">{snap.workspace.files.length}</p>
        </div>
      </div>
    </div>
  );
}

export function EngineeringMasterWorkspace({ controller }: { controller: AiEngMasterController }) {
  const snap = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
  const [tab, setTab] = useState<EngineTab>('modules');
  const [prompt, setPrompt] = useState('Build a project task portal with user registration, authentication, user profiles, admin console, REST APIs, tests, and documentation.');
  const [projectInput, setProjectInput] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  const enabledCount = snap.modules.filter((m) => m.enabled).length;

  return (
    <div className="space-y-6 text-slate-900 dark:text-slate-100">
      <header className="flex flex-col gap-4 border-b border-slate-200 dark:border-slate-800 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-1.5">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Service ai-engineering:core · Active project {snap.activeProjectId} · AI Platform {snap.aiPlatformConnected ? 'connected' : 'standby'}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight">AI Software Engineering Master</h1>
          <p className="max-w-2xl text-sm text-slate-600 dark:text-slate-300">
            Independent runtime engine operating without the Builder plugin. Manages 24 capability modules, 12 specialized agents, isolated project workspaces, and real 10-stage application generation.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => navigateValdevra('/?previewTheme=valdevra-ai-software-engineering-theme')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 dark:hover:bg-indigo-500 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Layers className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Open Studio Theme</span>
          </button>
          <button
            type="button"
            onClick={() => {
              controller.runTestsAndScan();
              setNotice('Ran workspace test suites and security scan.');
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Validate Workspace</span>
          </button>
        </div>
      </header>

      {notice && (
        <div className="flex items-center justify-between rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2 text-xs text-emerald-900 dark:text-emerald-200">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="underline cursor-pointer">Dismiss</button>
        </div>
      )}

      <nav className="flex items-center gap-1 overflow-x-auto border-b border-slate-200 dark:border-slate-800 pb-1">
        {(
          [
            ['modules', `Modules (${enabledCount}/${snap.catalog.length})`],
            ['agents', `Agents (${snap.agents.length})`],
            ['pipeline', '10-Stage App Builder'],
            ['workspaces', `Projects (${snap.projectIds.length})`],
            ['security', 'Security & Audit'],
          ] as Array<[EngineTab, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`px-3.5 py-2 text-xs font-medium rounded-t-lg border-b-2 whitespace-nowrap shrink-0 cursor-pointer ${
              tab === id
                ? 'border-slate-900 dark:border-indigo-400 text-slate-900 dark:text-white bg-slate-50 dark:bg-slate-900'
                : 'border-transparent text-slate-600 dark:text-slate-400'
            }`}
          >
            {label}
          </button>
        ))}
      </nav>

      {tab === 'modules' && (
        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
              <tr>
                <th className="py-2.5 px-4 font-medium">Module</th>
                <th className="py-2.5 px-3 font-medium">Capability</th>
                <th className="py-2.5 px-3 font-medium">Dependencies</th>
                <th className="py-2.5 px-3 font-medium">Health</th>
                <th className="py-2.5 px-4 text-right font-medium">State</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {snap.catalog.map((spec) => {
                const st = snap.modules.find((m) => m.id === spec.id);
                const enabled = Boolean(st?.enabled);
                return (
                  <tr key={spec.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 px-4">
                      <p className="font-medium">{spec.name}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">{spec.description}</p>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] whitespace-nowrap">{spec.capability}</td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500">
                      {spec.dependencies.length > 0 ? spec.dependencies.join(', ') : 'None'}
                    </td>
                    <td className="py-2.5 px-3 capitalize font-mono text-[11px]">{st?.health ?? 'disabled'}</td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        disabled={spec.required && enabled}
                        onClick={() => {
                          const res = controller.toggleModule(spec.id, !enabled);
                          if (!res.ok) setNotice(res.error ?? 'Toggle failed.');
                          else setNotice(`${spec.name} ${!enabled ? 'activated' : 'deactivated'}.`);
                        }}
                        className={`rounded-md px-3 py-1 text-xs font-medium whitespace-nowrap cursor-pointer disabled:opacity-50 ${
                          enabled
                            ? 'border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                            : 'bg-slate-900 dark:bg-indigo-600 text-white'
                        }`}
                      >
                        {enabled ? 'Disable' : 'Enable'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'agents' && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {snap.agents.map((agent) => (
            <div key={agent.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <p className="text-xs text-slate-500 dark:text-slate-400">{agent.role} · {agent.model}</p>
              <h3 className="text-sm font-semibold">{agent.name}</h3>
              <p className="text-xs text-slate-600 dark:text-slate-300">{agent.description}</p>
              <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                tools: {agent.tools.join(', ')}
              </p>
            </div>
          ))}
        </div>
      )}

      {tab === 'pipeline' && (
        <div className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const run = controller.generateApplication(prompt);
              setNotice(`Generated executable app in ${snap.activeProjectId} (${run.stages.length} stages completed).`);
            }}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
          >
            <label className="block text-xs font-medium">Natural-Language Application Brief</label>
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              rows={3}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 p-3 text-sm"
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-indigo-600 px-4 py-2 text-xs font-medium text-white cursor-pointer"
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Generate Application</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  controller.proposeFeature('Add search filter helper');
                  setNotice('Proposed incremental feature diff for review inside Studio Theme.');
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-medium cursor-pointer"
              >
                <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Propose Incremental Edit</span>
              </button>
            </div>
          </form>

          {snap.workspace.workflows.length > 0 && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <h3 className="text-sm font-semibold">Latest Pipeline Stages</h3>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {snap.workspace.workflows[0]?.stages.map((st) => (
                  <div key={st.stage} className="py-2 flex items-center justify-between gap-3">
                    <div>
                      <span className="font-mono text-slate-500 mr-2">{String(st.stage).padStart(2, '0')}.</span>
                      <span className="font-medium">{st.title}</span>
                      <span className="ml-2 text-slate-500 dark:text-slate-400">{st.summary}</span>
                    </div>
                    <span className="font-mono text-[11px] whitespace-nowrap">{st.status}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'workspaces' && (
        <div className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!projectInput.trim()) return;
              controller.switchProject(projectInput.trim());
              setNotice(`Switched to isolated workspace "${projectInput.trim()}".`);
              setProjectInput('');
            }}
            className="flex flex-wrap gap-2"
          >
            <input
              value={projectInput}
              onChange={(e) => setProjectInput(e.target.value)}
              placeholder="project-beta"
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            />
            <button type="submit" className="rounded-lg bg-slate-900 dark:bg-indigo-600 px-4 py-2 text-xs font-medium text-white cursor-pointer">
              Switch / Create Project Workspace
            </button>
          </form>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {snap.projectIds.map((pid) => (
              <button
                key={pid}
                type="button"
                onClick={() => controller.switchProject(pid)}
                className={`rounded-xl border p-4 text-left cursor-pointer ${
                  pid === snap.activeProjectId
                    ? 'border-indigo-500 bg-indigo-50/40 dark:bg-indigo-950/30'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                }`}
              >
                <p className="font-mono text-xs font-semibold">{pid}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {pid === snap.activeProjectId ? 'Active isolated workspace' : 'Click to switch context'}
                </p>
              </button>
            ))}
          </div>
        </div>
      )}

      {tab === 'security' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              <h3 className="text-sm font-semibold">Security Findings ({snap.workspace.findings.length})</h3>
            </div>
            {snap.workspace.findings.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">Zero secrets, prompt-injection patterns, or unsafe execution calls detected.</p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {snap.workspace.findings.map((f) => (
                  <li key={f.id} className="py-2">
                    <span className="font-mono font-semibold mr-2">{f.severity.toUpperCase()}</span>
                    <span className="font-mono text-slate-500 mr-2">{f.filePath}:{f.line}</span>
                    <span>{f.message}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <h3 className="text-sm font-semibold">Recent Audit Trail</h3>
            <ul className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {snap.workspace.audits.slice(0, 12).map((a) => (
                <li key={a.id} className="py-2 flex items-center justify-between gap-2">
                  <span>
                    <span className="font-mono font-medium mr-2">{a.action}</span>
                    <span className="text-slate-600 dark:text-slate-400">{a.detail}</span>
                  </span>
                  <span className="font-mono text-[11px] text-slate-500 whitespace-nowrap">{a.outcome}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
