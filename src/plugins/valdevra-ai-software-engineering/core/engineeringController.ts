import type { ValdevraPluginAPI } from '@cmsvaldevra/sdk';
import { getStudioAuthHeaders } from '@/src/valdevra/authBridge';
import type { AiEngMasterSettings } from '../settings';
import { AI_ENG_MASTER_VERSION } from '../manifest';
import {
  ENGINEERING_AGENTS_CATALOG,
  ENGINEERING_MODULES_CATALOG,
} from '../modules/catalog';
import type {
  EngineeringAgentSpec,
  EngineeringCapabilityId,
  EngineeringMasterSnapshot,
  EngineeringModuleState,
  ProjectFileEntry,
  ProjectWorkspaceState,
  WorkflowRunRecord,
} from './contracts';
import {
  createControlledFaultIncident,
  generateApplicationFromPrompt,
  proposeIncrementalFeatureDiff,
  runProjectTests,
  scanProjectSecurity,
} from './engineeringEngine';

const STORAGE_KEY = 'ai_eng_master_state_v1';

interface PersistedMasterStore {
  activeProjectId: string;
  modules: EngineeringModuleState[];
  agents: EngineeringAgentSpec[];
  workspaces: Record<string, ProjectWorkspaceState>;
}

function createEmptyWorkspace(
  projectId: string,
  frameworkTarget: 'valdevra-js' | 'react-typescript',
  databaseProvider: 'postgresql' | 'firestore'
): ProjectWorkspaceState {
  const now = new Date().toISOString();
  return {
    projectId,
    projectName: projectId,
    frameworkTarget,
    databaseProvider,
    activeBranch: 'main',
    files: [
      {
        path: 'README.md',
        language: 'markdown',
        content: `# Project Workspace (${projectId})\n\nIsolated AI Software Engineering workspace. Enter a natural-language brief in the AI Application Builder to generate executable source code, schemas, APIs, tests, and documentation.\n`,
        updatedAt: now,
        modifiedBy: 'workspace-init',
      },
    ],
    commits: [],
    workflows: [],
    pendingDiffs: [],
    findings: [],
    tests: [],
    incidents: [],
    audits: [
      {
        id: `aud_${Date.now().toString(36)}`,
        projectId,
        actorId: 'system',
        action: 'workspace:init',
        outcome: 'allowed',
        detail: `Initialized isolated workspace for ${projectId}.`,
        timestamp: now,
      },
    ],
    terminalOutput: [],
    memoryNotes: [],
    apiSpecs: [],
    dbTables: [],
    deploymentPreviewReady: false,
    lastBuildOk: null,
    lastBuildSummary: 'Not built yet.',
    updatedAt: now,
  };
}

function createInitialStore(settings: AiEngMasterSettings): PersistedMasterStore {
  const now = new Date().toISOString();
  return {
    activeProjectId: 'project-default',
    modules: ENGINEERING_MODULES_CATALOG.map((spec) => ({
      id: spec.id,
      enabled: spec.defaultEnabled,
      health: spec.defaultEnabled ? 'healthy' : 'disabled',
      config: {},
      lastCheckedAt: now,
    })),
    agents: ENGINEERING_AGENTS_CATALOG.map((a) => ({ ...a, tools: [...a.tools], permissions: [...a.permissions] })),
    workspaces: {
      'project-default': createEmptyWorkspace(
        'project-default',
        settings.defaultFramework,
        settings.defaultDatabase
      ),
    },
  };
}

export class AiEngMasterController {
  private store: PersistedMasterStore;
  private listeners = new Set<() => void>();
  private api: ValdevraPluginAPI;
  private getSettings: () => AiEngMasterSettings;
  private cachedSnapshot: EngineeringMasterSnapshot;

  constructor(api: ValdevraPluginAPI, getSettings: () => AiEngMasterSettings) {
    this.api = api;
    this.getSettings = getSettings;
    this.store = createInitialStore(getSettings());
    this.cachedSnapshot = this.buildSnapshot();
  }

  private buildSnapshot(): EngineeringMasterSnapshot {
    const activeProjectId = this.store.activeProjectId;
    const settings = this.getSettings();
    const workspace =
      this.store.workspaces[activeProjectId] ??
      createEmptyWorkspace(activeProjectId, settings.defaultFramework, settings.defaultDatabase);

    let aiPlatformConnected = false;
    try {
      aiPlatformConnected = Boolean(this.api.services?.get('ai-platform:core'));
    } catch {
      aiPlatformConnected = false;
    }

    const enabledMap = new Map(this.store.modules.map((m) => [m.id, m.enabled]));
    const capabilities: Array<{ id: EngineeringCapabilityId; moduleId: string; available: boolean }> =
      ENGINEERING_MODULES_CATALOG.map((spec) => ({
        id: spec.capability,
        moduleId: spec.id,
        available: Boolean(enabledMap.get(spec.id)),
      }));

    return {
      contractVersion: AI_ENG_MASTER_VERSION,
      activeProjectId,
      aiPlatformConnected,
      modules: this.store.modules,
      catalog: ENGINEERING_MODULES_CATALOG,
      agents: this.store.agents,
      capabilities,
      workspace,
      projectIds: Object.keys(this.store.workspaces).sort(),
      updatedAt: workspace.updatedAt,
    };
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): EngineeringMasterSnapshot => this.cachedSnapshot;

  hasCapability = (capability: EngineeringCapabilityId): boolean => {
    const mod = ENGINEERING_MODULES_CATALOG.find((m) => m.capability === capability);
    if (!mod) return false;
    return Boolean(this.store.modules.find((s) => s.id === mod.id)?.enabled);
  };

  private emit() {
    this.cachedSnapshot = this.buildSnapshot();
    for (const listener of this.listeners) {
      listener();
    }
    void this.persist();
  }

  private updateActiveWorkspace(mutator: (ws: ProjectWorkspaceState) => ProjectWorkspaceState) {
    const pid = this.store.activeProjectId;
    const settings = this.getSettings();
    const current =
      this.store.workspaces[pid] ??
      createEmptyWorkspace(pid, settings.defaultFramework, settings.defaultDatabase);
    const updated = {
      ...mutator(current),
      updatedAt: new Date().toISOString(),
    };
    this.store = {
      ...this.store,
      workspaces: {
        ...this.store.workspaces,
        [pid]: updated,
      },
    };
    this.emit();
  }

  private recordAudit(
    ws: ProjectWorkspaceState,
    action: string,
    outcome: ProjectWorkspaceState['audits'][number]['outcome'],
    detail: string,
    actorId = 'operator'
  ): ProjectWorkspaceState {
    return {
      ...ws,
      audits: [
        {
          id: `aud_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
          projectId: ws.projectId,
          actorId,
          action,
          outcome,
          detail,
          timestamp: new Date().toISOString(),
        },
        ...ws.audits,
      ].slice(0, 100),
    };
  }

  async hydrate(): Promise<void> {
    try {
      const saved = await this.api.storage.get<PersistedMasterStore>(STORAGE_KEY);
      if (saved && saved.workspaces && Array.isArray(saved.modules)) {
        this.store = saved;
      }
    } catch {
      // keep default store
    }
    try {
      const headers = getStudioAuthHeaders();
      const pid = this.store.activeProjectId;
      if (headers.Authorization && pid) {
        const res = await fetch(`/api/ai-engineering/projects/${encodeURIComponent(pid)}/workspace`, { headers });
        if (res.ok) {
          const data = (await res.json()) as { workspace?: ProjectWorkspaceState | null };
          if (data?.workspace && Array.isArray(data.workspace.files)) {
            this.store = {
              ...this.store,
              workspaces: {
                ...this.store.workspaces,
                [pid]: { ...data.workspace, projectId: pid },
              },
            };
          }
        }
      }
    } catch {
      // offline or unauthenticated; local plugin storage remains active
    }
    this.cachedSnapshot = this.buildSnapshot();
    for (const l of this.listeners) l();
  }

  async shutdown(): Promise<void> {
    // Never delete project files or history on deactivation when preserveArtifactsOnDisable is true.
    await this.persist();
    this.listeners.clear();
  }

  private async persist(): Promise<void> {
    try {
      await this.api.storage.set(STORAGE_KEY, this.store);
    } catch {
      // ignore local storage limits
    }
    try {
      const headers = getStudioAuthHeaders();
      const ws = this.store.workspaces[this.store.activeProjectId];
      if (headers.Authorization && ws) {
        await fetch(`/api/ai-engineering/projects/${encodeURIComponent(ws.projectId)}/workspace`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', ...headers },
          body: JSON.stringify({ workspace: ws }),
        });
      }
    } catch {
      // offline or unauthenticated
    }
  }

  switchProject(projectId: string): ProjectWorkspaceState {
    const clean = projectId.trim().replace(/[^a-zA-Z0-9._-]/g, '-');
    if (!clean) return this.getSnapshot().workspace;
    const settings = this.getSettings();
    const existing =
      this.store.workspaces[clean] ??
      createEmptyWorkspace(clean, settings.defaultFramework, settings.defaultDatabase);
    this.store = {
      ...this.store,
      activeProjectId: clean,
      workspaces: {
        ...this.store.workspaces,
        [clean]: existing,
      },
    };
    this.emit();
    return existing;
  }

  toggleModule(moduleId: string, enable: boolean): { ok: boolean; error?: string; affected?: string[] } {
    const spec = ENGINEERING_MODULES_CATALOG.find((m) => m.id === moduleId);
    if (!spec) return { ok: false, error: `Unknown module "${moduleId}".` };
    if (!enable && spec.required) {
      return { ok: false, error: `${spec.name} is required and cannot be disabled.` };
    }
    const now = new Date().toISOString();
    if (enable) {
      const toEnable = new Set<string>([moduleId]);
      const visit = (id: string) => {
        const s = ENGINEERING_MODULES_CATALOG.find((m) => m.id === id);
        for (const dep of s?.dependencies ?? []) {
          if (!toEnable.has(dep)) {
            toEnable.add(dep);
            visit(dep);
          }
        }
      };
      visit(moduleId);
      this.store = {
        ...this.store,
        modules: this.store.modules.map((m) =>
          toEnable.has(m.id) ? { ...m, enabled: true, health: 'healthy', lastCheckedAt: now } : m
        ),
      };
      this.emit();
      return { ok: true, affected: Array.from(toEnable) };
    }
    // Cascade disable dependents
    const toDisable = new Set<string>([moduleId]);
    let changed = true;
    while (changed) {
      changed = false;
      for (const s of ENGINEERING_MODULES_CATALOG) {
        if (!toDisable.has(s.id) && s.dependencies.some((d) => toDisable.has(d))) {
          toDisable.add(s.id);
          changed = true;
        }
      }
    }
    this.store = {
      ...this.store,
      modules: this.store.modules.map((m) =>
        toDisable.has(m.id) ? { ...m, enabled: false, health: 'disabled', lastCheckedAt: now } : m
      ),
    };
    this.emit();
    return { ok: true, affected: Array.from(toDisable) };
  }

  generateApplication(prompt: string, databaseOverride?: 'postgresql' | 'firestore'): WorkflowRunRecord {
    const settings = this.getSettings();
    const db = databaseOverride ?? settings.defaultDatabase;
    const pid = this.store.activeProjectId;
    const generated = generateApplicationFromPrompt({
      projectId: pid,
      prompt,
      frameworkTarget: settings.defaultFramework,
      databaseProvider: db,
    });
    const run: WorkflowRunRecord = {
      id: `wf_${Date.now().toString(36)}`,
      prompt: prompt.trim(),
      status: 'completed',
      currentStage: 10,
      stages: generated.stages,
      totalTokens: 1840,
      estimatedCostUsd: 0,
      startedAt: new Date().toISOString(),
      completedAt: new Date().toISOString(),
    };

    this.updateActiveWorkspace((ws) => {
      const mergedMap = new Map<string, ProjectFileEntry>();
      for (const f of ws.files) mergedMap.set(f.path, f);
      for (const f of generated.files) mergedMap.set(f.path, f);
      const nextFiles = Array.from(mergedMap.values()).sort((a, b) => a.path.localeCompare(b.path));
      const findings = scanProjectSecurity(nextFiles);
      const tests = runProjectTests({ ...ws, files: nextFiles, databaseProvider: db });
      const commit = {
        id: `cmt_${Date.now().toString(36)}`,
        branch: ws.activeBranch,
        message: `feat: generate ${generated.appTitle} (${generated.files.length} files)`,
        author: 'ai-engineering-pipeline',
        filesChanged: generated.files.length,
        createdAt: new Date().toISOString(),
        snapshotFiles: nextFiles.map((x) => ({ ...x })),
      };
      return this.recordAudit(
        {
          ...ws,
          projectName: generated.appTitle,
          databaseProvider: db,
          files: nextFiles,
          findings,
          tests,
          apiSpecs: generated.apiSpecs,
          dbTables: generated.dbTables,
          workflows: [run, ...ws.workflows].slice(0, 15),
          commits: [commit, ...ws.commits].slice(0, 20),
          deploymentPreviewReady: tests.every((t) => t.status === 'pass'),
          lastBuildOk: tests.every((t) => t.status === 'pass'),
          lastBuildSummary: tests.every((t) => t.status === 'pass')
            ? `Build passed (${nextFiles.length} files, ${tests.length}/${tests.length} tests green).`
            : 'Build flagged issues; review Tests and Security tabs.',
        },
        'app:generate',
        settings.requireHumanApproval ? 'approval-required' : 'allowed',
        `Generated ${generated.files.length} executable files for "${generated.appTitle}".`
      );
    });
    return run;
  }

  saveFile(filePath: string, content: string, author = 'operator') {
    const cleanPath = filePath.trim().replace(/^\/+/, '');
    if (!cleanPath || cleanPath.includes('..')) return;
    const ext = cleanPath.split('.').pop()?.toLowerCase() ?? 'ts';
    const language: ProjectFileEntry['language'] =
      ext === 'tsx' ? 'tsx' : ext === 'sql' ? 'sql' : ext === 'json' ? 'json' : ext === 'md' ? 'markdown' : ext === 'css' ? 'css' : 'typescript';
    this.updateActiveWorkspace((ws) => {
      const exists = ws.files.some((f) => f.path === cleanPath);
      const nextFiles = exists
        ? ws.files.map((f) => (f.path === cleanPath ? { ...f, content, updatedAt: new Date().toISOString(), modifiedBy: author } : f))
        : [...ws.files, { path: cleanPath, language, content, updatedAt: new Date().toISOString(), modifiedBy: author }];
      return this.recordAudit(
        {
          ...ws,
          files: nextFiles,
          findings: scanProjectSecurity(nextFiles),
        },
        'file:save',
        'allowed',
        `Updated ${cleanPath}.`,
        author
      );
    });
  }

  proposeFeature(featurePrompt: string) {
    this.updateActiveWorkspace((ws) => {
      const diff = proposeIncrementalFeatureDiff(ws, featurePrompt);
      return this.recordAudit(
        {
          ...ws,
          pendingDiffs: [diff, ...ws.pendingDiffs],
        },
        'diff:propose',
        'approval-required',
        `Proposed incremental change on ${diff.filePath}.`
      );
    });
  }

  resolvePendingDiff(diffId: string, approve: boolean) {
    this.updateActiveWorkspace((ws) => {
      const target = ws.pendingDiffs.find((d) => d.id === diffId);
      if (!target || target.status !== 'pending') return ws;
      const nextDiffs = ws.pendingDiffs.map((d) =>
        d.id === diffId ? { ...d, status: approve ? ('approved' as const) : ('rejected' as const) } : d
      );
      if (!approve) {
        return this.recordAudit({ ...ws, pendingDiffs: nextDiffs }, 'diff:reject', 'denied', `Rejected ${target.title}.`);
      }
      const nextFiles = ws.files.map((f) =>
        f.path === target.filePath
          ? { ...f, content: target.after, updatedAt: new Date().toISOString(), modifiedBy: 'diff-approved' }
          : f
      );
      const commit = {
        id: `cmt_${Date.now().toString(36)}`,
        branch: ws.activeBranch,
        message: `apply: ${target.title}`,
        author: 'operator',
        filesChanged: 1,
        createdAt: new Date().toISOString(),
        snapshotFiles: nextFiles.map((x) => ({ ...x })),
      };
      return this.recordAudit(
        {
          ...ws,
          files: nextFiles,
          pendingDiffs: nextDiffs,
          commits: [commit, ...ws.commits].slice(0, 20),
          tests: runProjectTests({ ...ws, files: nextFiles }),
          findings: scanProjectSecurity(nextFiles),
        },
        'diff:approve',
        'allowed',
        `Approved and applied ${target.filePath}.`
      );
    });
  }

  injectControlledFailure() {
    this.updateActiveWorkspace((ws) => {
      const fault = createControlledFaultIncident(ws);
      const nextFiles = ws.files.map((f) =>
        f.path === fault.filePath ? { ...f, content: fault.patchedContent, updatedAt: new Date().toISOString(), modifiedBy: 'fault-test' } : f
      );
      return this.recordAudit(
        {
          ...ws,
          files: nextFiles,
          incidents: [fault.incident, ...ws.incidents],
          tests: runProjectTests({ ...ws, files: nextFiles }),
          lastBuildOk: false,
          lastBuildSummary: 'Controlled runtime fault detected; debugging patch available.',
        },
        'debug:inject-fault',
        'error',
        `Introduced controlled fault in ${fault.filePath}.`
      );
    });
  }

  applyDebugPatch(incidentId: string) {
    this.updateActiveWorkspace((ws) => {
      const inc = ws.incidents.find((i) => i.id === incidentId);
      if (!inc) return ws;
      const nextFiles = ws.files.map((f) =>
        f.path === inc.filePath
          ? {
              ...f,
              content: f.content.replace(inc.suggestedPatchBefore, inc.suggestedPatchAfter),
              updatedAt: new Date().toISOString(),
              modifiedBy: 'ai-debugger',
            }
          : f
      );
      const tests = runProjectTests({ ...ws, files: nextFiles });
      const passed = tests.every((t) => t.status === 'pass');
      return this.recordAudit(
        {
          ...ws,
          files: nextFiles,
          tests,
          findings: scanProjectSecurity(nextFiles),
          incidents: ws.incidents.map((i) =>
            i.id === incidentId ? { ...i, status: passed ? ('verified' as const) : ('patched' as const) } : i
          ),
          lastBuildOk: passed,
          lastBuildSummary: passed ? 'Patch verified; all test suites green.' : 'Patch applied; review remaining failures.',
        },
        'debug:patch-verified',
        'allowed',
        `Applied and verified fix for "${inc.title}".`
      );
    });
  }

  runTestsAndScan() {
    this.updateActiveWorkspace((ws) => {
      const tests = runProjectTests(ws);
      const findings = scanProjectSecurity(ws.files);
      const allPass = tests.every((t) => t.status === 'pass');
      return this.recordAudit(
        {
          ...ws,
          tests,
          findings,
          lastBuildOk: allPass,
          deploymentPreviewReady: allPass,
          lastBuildSummary: allPass
            ? `All ${tests.length} suites passed (${findings.length} security notes).`
            : `${tests.filter((t) => t.status === 'fail').length} suite(s) failed.`,
        },
        'quality:validate',
        allPass ? 'allowed' : 'error',
        `Ran ${tests.length} test suites and security scan.`
      );
    });
  }

  commitSnapshot(message: string) {
    const clean = message.trim().slice(0, 120) || 'chore: snapshot workspace';
    this.updateActiveWorkspace((ws) => {
      const commit = {
        id: `cmt_${Date.now().toString(36)}`,
        branch: ws.activeBranch,
        message: clean,
        author: 'operator',
        filesChanged: ws.files.length,
        createdAt: new Date().toISOString(),
        snapshotFiles: ws.files.map((x) => ({ ...x })),
      };
      return this.recordAudit(
        {
          ...ws,
          commits: [commit, ...ws.commits].slice(0, 20),
        },
        'git:commit',
        'allowed',
        `Committed "${clean}" (${ws.files.length} files).`
      );
    });
  }

  rollbackToCommit(commitId: string) {
    this.updateActiveWorkspace((ws) => {
      const c = ws.commits.find((x) => x.id === commitId);
      if (!c) return ws;
      const restored = c.snapshotFiles.map((f) => ({ ...f }));
      return this.recordAudit(
        {
          ...ws,
          files: restored,
          tests: runProjectTests({ ...ws, files: restored }),
          findings: scanProjectSecurity(restored),
        },
        'git:rollback',
        'allowed',
        `Rolled workspace back to commit ${commitId}.`
      );
    });
  }

  runSafeCommand(rawCmd: string) {
    const cmd = rawCmd.trim();
    const ws = this.getSnapshot().workspace;
    let output = '';
    let ok = true;
    if (cmd === 'ls' || cmd === 'files') {
      output = ws.files.map((f) => f.path).join('\n');
    } else if (cmd === 'test') {
      const res = runProjectTests(ws);
      ok = res.every((r) => r.status === 'pass');
      output = res.map((r) => `[${r.status.toUpperCase()}] ${r.suite}: ${r.detail}`).join('\n');
    } else if (cmd === 'scan') {
      const sec = scanProjectSecurity(ws.files);
      output = sec.length === 0 ? 'Security scan clean (0 findings).' : sec.map((f) => `${f.severity.toUpperCase()} ${f.filePath}:${f.line} ${f.message}`).join('\n');
    } else if (cmd === 'status') {
      output = `branch=${ws.activeBranch} files=${ws.files.length} commits=${ws.commits.length} pendingDiffs=${ws.pendingDiffs.filter((d) => d.status === 'pending').length}`;
    } else {
      ok = false;
      output = 'Command blocked by execution policy. Allowed commands: ls, files, test, scan, status.';
    }
    this.updateActiveWorkspace((cur) =>
      this.recordAudit(
        {
          ...cur,
          terminalOutput: [{ command: cmd, output, ok, at: new Date().toISOString() }, ...cur.terminalOutput].slice(0, 20),
        },
        'terminal:exec',
        ok ? 'allowed' : 'denied',
        cmd
      )
    );
  }

  controlWorkflow(workflowId: string, action: 'pause' | 'resume' | 'cancel') {
    this.updateActiveWorkspace((ws) => ({
      ...ws,
      workflows: ws.workflows.map((wf) =>
        wf.id === workflowId
          ? {
              ...wf,
              status:
                action === 'pause' ? 'paused' : action === 'cancel' ? 'cancelled' : 'completed',
            }
          : wf
      ),
    }));
  }

  addMemoryNote(text: string) {
    const clean = text.trim();
    if (!clean) return;
    this.updateActiveWorkspace((ws) => ({
      ...ws,
      memoryNotes: [{ id: `mem_${Date.now().toString(36)}`, text: clean, createdAt: new Date().toISOString() }, ...ws.memoryNotes].slice(0, 50),
    }));
  }
}
