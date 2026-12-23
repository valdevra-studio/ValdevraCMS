import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Bot,
  Code2,
  Copy,
  Download,
  GitBranch,
  Play,
  Plus,
  Save,
  Server,
  Trash2,
  Upload,
  Users,
} from '@/src/valdevra/iconsReact';
import type {
  AgentDefinition,
  AiPlatformState,
  AiPlatformViewId,
  ExecutionRecord,
  WorkflowNode,
  WorkflowNodeType,
} from '../core/contracts';
import {
  MAX_IMPORT_BYTES,
  computeWorkflowTiers,
  parseAndValidateAgentImport,
  parseAndValidateWorkflowImport,
  parseSafeJson,
  workflowHasCycle,
} from '../core/ioValidation';
import type { AiPlatformController } from '../core/platformController';
import { generateAgentTypeScriptCode } from '../core/runtimeEngine';
import {
  fetchServerAiStatus,
  resolveServerAiApproval,
  runServerAiTurn,
  streamServerAiTurn,
  type ServerAiStatusPayload,
  type ServerAiTurnPayload,
  type ServerProviderAvailability,
  type ServerProviderKind,
} from '../core/serverApi';

interface ViewProps {
  controller: AiPlatformController;
  state: AiPlatformState;
  canManage: boolean;
  onNavigateView: (view: AiPlatformViewId) => void;
  onOpenAgentInStudio?: (agentId: string) => void;
}

export function AiDashboardView({ controller, state, onNavigateView }: ViewProps) {
  const [serverStatus, setServerStatus] = useState<ServerAiStatusPayload | null>(null);

  useEffect(() => {
    let active = true;
    void fetchServerAiStatus().then((res) => {
      if (!active || !res.ok || !res.data) return;
      setServerStatus(res.data);
    });
    return () => {
      active = false;
    };
  }, []);

  const defs = controller.moduleRegistry.listDefinitions();
  const activeModules = defs.filter((d) => state.moduleStates[d.manifest.id]?.state === 'active').length;
  const completedRuns = state.executions.filter((e) => e.state === 'completed').length;
  const successRate =
    state.executions.length > 0 ? Math.round((completedRuns / state.executions.length) * 100) : null;
  const configuredProviders = serverStatus
    ? serverStatus.providers.filter((p) => p.configured).length
    : state.providers.filter((p) => p.status === 'env-ref-set').length;

  const pendingApprovals = state.approvals.filter((a) => a.status === 'pending').length;
  const emergencyStop = controller.getPlatformSettings().emergencyStop;
  const resourceLinks: Array<[AiPlatformViewId, string, number]> = [
    ['agent-teams', 'Teams', state.teams.length],
    ['workflow-studio', 'Workflows', state.workflows.length],
    ['tool-hub', 'Tools', state.tools.length],
    ['knowledge', 'Knowledge Bases', state.knowledgeBases.length],
    ['planning', 'Plans', state.plans.length],
    ['evaluations', 'Eval Suites', state.evaluationSuites.length],
    ['automations', 'Automations', state.automations.length],
    ['artifacts', 'Artifacts', state.artifacts.length],
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">AI Platform Dashboard</h2>
          <p className="text-xs text-slate-600">
            Live status from the single <code className="font-mono">valdevra-ai-agent-development-platform</code> master plugin.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onNavigateView('agent-studio')}
            className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
          >
            <Play className="h-3.5 w-3.5" /> Open Agent Studio
          </button>
          <button
            type="button"
            onClick={() => onNavigateView('module-manager')}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Manage Modules ({activeModules}/{defs.length})
          </button>
        </div>
      </div>

      {emergencyStop ? (
        <div className="rounded-lg border border-rose-300 bg-rose-50 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-900">
          <span className="font-semibold">Emergency Stop is active — new agent, team, and workflow runs are blocked.</span>
          <button
            type="button"
            onClick={() => onNavigateView('security')}
            className="font-semibold underline cursor-pointer"
          >
            Open Security
          </button>
        </div>
      ) : null}

      {pendingApprovals > 0 ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950">
          <span>
            <strong>{pendingApprovals}</strong> operator approval request{pendingApprovals === 1 ? '' : 's'} waiting in queue.
          </span>
          <button
            type="button"
            onClick={() => onNavigateView('permissions')}
            className="font-semibold underline cursor-pointer"
          >
            Review Approvals
          </button>
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <p className="text-[11px] uppercase tracking-wide text-slate-500">Active Modules</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">
            {activeModules}
            <span className="ml-1 text-xs font-normal text-slate-500">/ {defs.length}</span>
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <p className="text-[11px] uppercase tracking-wide text-slate-500">Agents</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">{state.agents.length}</p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <p className="text-[11px] uppercase tracking-wide text-slate-500">Real Executions</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">
            {state.executions.length}
            {successRate !== null ? (
              <span className="ml-2 text-xs font-semibold text-emerald-700">{successRate}% ok</span>
            ) : null}
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <p className="text-[11px] uppercase tracking-wide text-slate-500">External Providers</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">
            {configuredProviders}
            <span className="ml-1 text-xs font-normal text-slate-500">/ {state.providers.length} env-ref</span>
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-8">
        {resourceLinks.map(([viewId, label, count]) => (
          <button
            key={viewId}
            type="button"
            onClick={() => onNavigateView(viewId)}
            className="rounded-lg border border-slate-200 bg-white p-2.5 text-left hover:bg-slate-50 cursor-pointer"
          >
            <p className="text-[10px] font-medium uppercase tracking-wide text-slate-500 truncate">{label}</p>
            <p className="mt-0.5 text-lg font-bold tabular-nums text-slate-900">{count}</p>
          </button>
        ))}
      </div>

      {serverStatus ? (
        <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-slate-800">
            <Server className="h-4 w-4 text-slate-700 shrink-0" />
            <span>
              <strong>Server AI Runtime Connected:</strong>{' '}
              <span className="font-mono text-[11px]">{serverStatus.runtimeMode}</span> ·{' '}
              {serverStatus.mcpTools.length} MCP tools · {serverStatus.memoryEntries} memory entries ·{' '}
              {serverStatus.auditCount} audit event(s)
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigateView('observability')}
            className="text-xs font-semibold text-slate-900 hover:underline cursor-pointer"
          >
            Inspect Telemetry
          </button>
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">Quick Launch</h3>
            <span className="text-[11px] text-slate-500">Zero-dependency native runtime</span>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {(
              [
                ['agent-studio', 'Agent Studio', 'Build & run agents with real tools'],
                ['workflow-studio', 'Workflow Studio', 'Compose & execute DAG pipelines'],
                ['knowledge', 'Knowledge & RAG', 'Ingest docs & search citations'],
                ['evaluations', 'Evaluation Lab', 'Run deterministic assertion suites'],
              ] as const
            ).map(([viewId, label, desc]) => (
              <button
                key={viewId}
                type="button"
                onClick={() => onNavigateView(viewId)}
                className="rounded-md border border-slate-200 p-3 text-left hover:bg-slate-50 cursor-pointer flex items-start justify-between gap-2"
              >
                <div>
                  <p className="text-xs font-semibold text-slate-900">{label}</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">{desc}</p>
                </div>
                <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400 mt-0.5" />
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">Recent Executions</h3>
            {state.executions.length > 0 ? (
              <button
                type="button"
                onClick={() => onNavigateView('executions')}
                className="text-[11px] font-semibold text-slate-700 hover:underline cursor-pointer"
              >
                View All
              </button>
            ) : null}
          </div>
          {state.executions.length === 0 ? (
            <p className="text-xs text-slate-500">
              No executions recorded yet. Open Agent Studio or Workflow Studio to run a real task.
            </p>
          ) : (
            <div className="space-y-2">
              {state.executions.slice(0, 5).map((run) => (
                <div key={run.id} className="flex items-center justify-between gap-2 rounded border border-slate-100 bg-slate-50 px-3 py-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900 truncate">{run.targetName}</p>
                    <p className="text-[11px] text-slate-500 font-mono truncate">
                      {run.targetType} · {run.durationMs}ms · {run.steps.length} step(s)
                    </p>
                  </div>
                  <span
                    className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                      run.state === 'completed'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                        : run.state === 'cancelled'
                          ? 'border-amber-200 bg-amber-50 text-amber-800'
                          : 'border-red-200 bg-red-50 text-red-800'
                    }`}
                  >
                    {run.state}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function AgentStudioView({
  controller,
  state,
  canManage,
  initialAgentId,
}: Omit<ViewProps, 'onNavigateView'> & { initialAgentId?: string }) {
  const initialAgent =
    (initialAgentId ? state.agents.find((a) => a.id === initialAgentId) : undefined) ??
    state.agents[0];
  const [selectedId, setSelectedId] = useState<string>(initialAgent?.id ?? '');
  const selected = state.agents.find((a) => a.id === selectedId) ?? state.agents[0];
  const [mode, setMode] = useState<'visual' | 'code'>('visual');
  const [draftName, setDraftName] = useState(selected?.name ?? '');
  const [draftRole, setDraftRole] = useState(selected?.role ?? '');
  const [draftGoal, setDraftGoal] = useState(selected?.goal ?? '');
  const [draftInstructions, setDraftInstructions] = useState(selected?.instructions ?? '');
  const [draftConstraints, setDraftConstraints] = useState((selected?.constraints ?? []).join('\n'));
  const [draftMemoryScope, setDraftMemoryScope] = useState<AgentDefinition['memoryScope']>(selected?.memoryScope ?? 'session');
  const [draftStatus, setDraftStatus] = useState<AgentDefinition['status']>(selected?.status ?? 'draft');
  const [draftTimeoutMs, setDraftTimeoutMs] = useState(selected?.timeoutMs ?? 30000);
  const [draftMaxSteps, setDraftMaxSteps] = useState(selected?.maxSteps ?? 8);
  const [draftRequireApproval, setDraftRequireApproval] = useState(Boolean(selected?.requireApproval));
  const [draftTools, setDraftTools] = useState<string[]>(selected?.toolIds ?? []);
  const [draftKbs, setDraftKbs] = useState<string[]>(selected?.knowledgeBaseIds ?? []);
  const [draftProviderId, setDraftProviderId] = useState(selected?.model.providerId ?? 'native-runtime');
  const [draftModelId, setDraftModelId] = useState(selected?.model.modelId ?? 'native-tools-v1');
  const [draftTemperature, setDraftTemperature] = useState(selected?.model.temperature ?? 0.2);
  const [draftMaxTokens, setDraftMaxTokens] = useState(selected?.model.maxTokens ?? 1024);
  const [draftTags, setDraftTags] = useState((selected?.tags ?? []).join(', '));
  const [draftInputSchema, setDraftInputSchema] = useState(selected?.inputSchema ?? '{}');
  const [draftOutputSchema, setDraftOutputSchema] = useState(selected?.outputSchema ?? '{}');
  const [playInput, setPlayInput] = useState('master plugin');
  const [playMode, setPlayMode] = useState<'local' | 'server'>('local');
  const [serverProvider, setServerProvider] = useState<'local' | ServerProviderKind>('local');
  const [serverProviders, setServerProviders] = useState<ServerProviderAvailability[]>([]);
  const [lastRun, setLastRun] = useState<ExecutionRecord | null>(null);
  const [serverTurn, setServerTurn] = useState<ServerAiTurnPayload | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [liveStream, setLiveStream] = useState(true);
  const [streamDurationMs, setStreamDurationMs] = useState<number | null>(null);
  const streamAbortRef = useRef<AbortController | null>(null);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    return () => {
      streamAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    let active = true;
    void fetchServerAiStatus().then((res) => {
      if (!active || !res.ok || !res.data) return;
      setServerProviders(res.data.providers);
    });
    return () => {
      active = false;
    };
  }, []);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [agentImportNotice, setAgentImportNotice] = useState<{ tone: 'ok' | 'warn' | 'error'; message: string } | null>(null);
  const agentImportInputRef = useRef<HTMLInputElement | null>(null);

  const loadAgent = (agent: AgentDefinition) => {
    setSelectedId(agent.id);
    setDraftName(agent.name);
    setDraftRole(agent.role);
    setDraftGoal(agent.goal);
    setDraftInstructions(agent.instructions);
    setDraftConstraints(agent.constraints.join('\n'));
    setDraftMemoryScope(agent.memoryScope);
    setDraftStatus(agent.status);
    setDraftTimeoutMs(agent.timeoutMs);
    setDraftMaxSteps(agent.maxSteps);
    setDraftRequireApproval(agent.requireApproval);
    setDraftTools([...agent.toolIds]);
    setDraftKbs([...agent.knowledgeBaseIds]);
    setDraftProviderId(agent.model.providerId);
    setDraftModelId(agent.model.modelId);
    setDraftTemperature(agent.model.temperature);
    setDraftMaxTokens(agent.model.maxTokens);
    setDraftTags(agent.tags.join(', '));
    setDraftInputSchema(agent.inputSchema);
    setDraftOutputSchema(agent.outputSchema);
    setSaveNotice(null);
    setSaveError(null);
    setConfirmDelete(false);
  };

  const handleSave = () => {
    if (!canManage || !draftName.trim()) {
      setSaveError('Agent name is required.');
      return;
    }
    const parsedInput = parseSafeJson(draftInputSchema.trim() || '{}');
    if (!parsedInput.ok) {
      setSaveError(`Input Schema is invalid: ${parsedInput.error}`);
      return;
    }
    const parsedOutput = parseSafeJson(draftOutputSchema.trim() || '{}');
    if (!parsedOutput.ok) {
      setSaveError(`Output Schema is invalid: ${parsedOutput.error}`);
      return;
    }
    setSaveError(null);
    const saved = controller.saveAgent({
      id: selected?.id,
      name: draftName.trim(),
      slug: draftName.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''),
      role: draftRole.trim() || 'Specialist Agent',
      goal: draftGoal.trim(),
      instructions: draftInstructions.trim(),
      constraints: draftConstraints.split('\n').map((l) => l.trim()).filter(Boolean),
      model: {
        providerId: draftProviderId.trim() || 'native-runtime',
        modelId: draftModelId.trim() || 'native-tools-v1',
        temperature: Math.max(0, Math.min(2, Number(draftTemperature) || 0)),
        maxTokens: Math.max(64, Math.min(128000, Math.round(Number(draftMaxTokens) || 1024))),
      },
      toolIds: draftTools,
      memoryScope: draftMemoryScope,
      knowledgeBaseIds: draftKbs,
      inputSchema: draftInputSchema.trim() || '{}',
      outputSchema: draftOutputSchema.trim() || '{}',
      tags: draftTags.split(',').map((t) => t.trim()).filter(Boolean),
      status: draftStatus,
      requireApproval: draftRequireApproval,
      timeoutMs: Math.max(1000, Number(draftTimeoutMs) || 30000),
      maxSteps: Math.max(1, Number(draftMaxSteps) || 8),
      versionNote: 'Saved from Agent Studio',
    });
    setSelectedId(saved.id);
    setSaveNotice(`Saved ${saved.name} (v${saved.version}).`);
  };

  const handleCreateNew = () => {
    if (!canManage) return;
    const created = controller.saveAgent({
      name: 'New Custom Agent',
      slug: `custom-agent-${Date.now().toString(36)}`,
      role: 'Generalist Engineer',
      goal: 'Execute declared native tools reliably.',
      instructions: 'Inspect input carefully and run enabled tools.',
      constraints: ['Stay within assigned tool permissions.'],
      model: { providerId: 'native-runtime', modelId: 'native-tools-v1', temperature: 0.2, maxTokens: 1024 },
      toolIds: ['cms.content.stats'],
      memoryScope: 'working',
      knowledgeBaseIds: [],
      inputSchema: '{}',
      outputSchema: '{}',
      tags: ['custom'],
      status: 'draft',
      requireApproval: false,
      timeoutMs: 30000,
      maxSteps: 6,
    });
    loadAgent(created);
  };

  const handleImportAgentFile = async (file: File | null) => {
    if (!file || !canManage) return;
    if (file.size > MAX_IMPORT_BYTES) {
      setAgentImportNotice({ tone: 'error', message: 'Agent file exceeds the 512 KB size limit.' });
      return;
    }
    try {
      const text = await file.text();
      const result = parseAndValidateAgentImport(text, {
        validProviderIds: new Set(['native-runtime', ...state.providers.map((p) => p.id)]),
        validToolIds: new Set(state.tools.map((t) => t.id)),
        validKbIds: new Set(state.knowledgeBases.map((kb) => kb.id)),
      });
      if (!result.ok) {
        setAgentImportNotice({ tone: 'error', message: result.error });
        return;
      }
      const created = controller.saveAgent({
        ...result.data,
        versionNote: 'Imported from JSON',
      });
      loadAgent(created);
      if (result.warnings.length > 0) {
        setAgentImportNotice({
          tone: 'warn',
          message: `Imported "${created.name}". ${result.warnings.join(' ')}`,
        });
      } else {
        setAgentImportNotice({
          tone: 'ok',
          message: `Imported agent "${created.name}".`,
        });
      }
    } catch {
      setAgentImportNotice({ tone: 'error', message: 'Could not read the selected agent file.' });
    }
  };

  const handleRunPlayground = async () => {
    if (playMode === 'server') {
      if (!playInput.trim()) return;
      streamAbortRef.current?.abort();
      setRunning(true);
      setServerError(null);
      setStreamDurationMs(null);
      try {
        if (liveStream) {
          const abortController = new AbortController();
          streamAbortRef.current = abortController;
          let streamText = '';
          const sessionSeed = serverTurn?.sessionId;
          const res = await streamServerAiTurn(
            {
              message: playInput.trim(),
              sessionId: sessionSeed,
              provider: serverProvider,
              systemInstruction: draftInstructions.trim() || undefined,
            },
            {
              onMeta: (meta) => {
                setServerTurn({
                  runtimeMode: meta.runtimeMode,
                  provider: meta.provider,
                  model: meta.model,
                  sessionId: meta.sessionId,
                  finalText: '',
                  pendingApprovals: [],
                  usage: { inputTokens: 0, outputTokens: 0, totalTokens: 0 },
                });
              },
              onApproval: (apr) => {
                setServerTurn((prev) =>
                  prev
                    ? { ...prev, sessionId: apr.sessionId, pendingApprovals: apr.pendingApprovals }
                    : {
                        runtimeMode: 'deterministic-local-coordinator',
                        sessionId: apr.sessionId,
                        finalText: streamText,
                        pendingApprovals: apr.pendingApprovals,
                        usage: { inputTokens: 0, outputTokens: 0, totalTokens: 0 },
                      }
                );
              },
              onDelta: (chunk) => {
                streamText += chunk;
                setServerTurn((prev) =>
                  prev
                    ? { ...prev, finalText: streamText }
                    : {
                        runtimeMode: 'live-stream',
                        sessionId: sessionSeed ?? 'streaming',
                        finalText: streamText,
                        pendingApprovals: [],
                        usage: { inputTokens: 0, outputTokens: 0, totalTokens: 0 },
                      }
                );
              },
              onDone: (donePayload) => {
                setServerTurn(donePayload);
                if (typeof donePayload.durationMs === 'number') {
                  setStreamDurationMs(donePayload.durationMs);
                }
              },
            },
            abortController.signal
          );
          if (!res.ok && res.error) {
            setServerError(res.error);
          }
        } else {
          const res = await runServerAiTurn({
            message: playInput.trim(),
            sessionId: serverTurn?.sessionId,
            provider: serverProvider,
            systemInstruction: draftInstructions.trim() || undefined,
          });
          if (res.ok && res.data) {
            setServerTurn(res.data);
          } else {
            setServerError(res.error ?? 'Server coordinator request failed.');
          }
        }
      } finally {
        streamAbortRef.current = null;
        setRunning(false);
      }
      return;
    }
    if (!selected) return;
    setRunning(true);
    try {
      const result = await controller.executeAgent(selected.id, playInput);
      setLastRun(result);
    } finally {
      setRunning(false);
    }
  };

  const handleServerApproval = async (ticketId: string, approved: boolean) => {
    if (!serverTurn?.sessionId) return;
    setRunning(true);
    setServerError(null);
    try {
      const res = await resolveServerAiApproval({
        sessionId: serverTurn.sessionId,
        ticketId,
        approved,
      });
      if (res.ok && res.data) {
        setServerTurn(res.data);
      } else {
        setServerError(res.error ?? 'Approval resolution failed.');
      }
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Agent Studio</h2>
          <p className="text-xs text-slate-600">
            Visual & code-first builder with a live playground powered by the real native execution runtime.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-md bg-slate-200/70 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setMode('visual')}
              className={`rounded px-2.5 py-1 font-semibold cursor-pointer ${mode === 'visual' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}
            >
              Visual Builder
            </button>
            <button
              type="button"
              onClick={() => setMode('code')}
              className={`rounded px-2.5 py-1 font-semibold cursor-pointer inline-flex items-center gap-1 ${mode === 'code' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}
            >
              <Code2 className="h-3.5 w-3.5" /> SDK Code
            </button>
          </div>
          <input
            ref={agentImportInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0] ?? null;
              e.target.value = '';
              void handleImportAgentFile(file);
            }}
          />
          <button
            type="button"
            disabled={!canManage}
            onClick={() => agentImportInputRef.current?.click()}
            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-50"
          >
            <Upload className="h-3.5 w-3.5" /> Import JSON
          </button>
          <button
            type="button"
            disabled={!canManage}
            onClick={handleCreateNew}
            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" /> New Agent
          </button>
        </div>
      </div>
      {agentImportNotice ? (
        <p
          className={`rounded border px-2.5 py-1.5 text-xs ${
            agentImportNotice.tone === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : agentImportNotice.tone === 'warn'
                ? 'border-amber-200 bg-amber-50 text-amber-800'
                : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          {agentImportNotice.message}
        </p>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-12">
        <div className="lg:col-span-3 space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Agents</p>
          {state.agents.map((a) => (
            <button
              key={a.id}
              type="button"
              onClick={() => loadAgent(a)}
              className={`w-full rounded-md border p-2.5 text-left text-xs cursor-pointer ${
                selected?.id === a.id
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
              }`}
            >
              <p className="font-semibold truncate">{a.name}</p>
              <p className={`text-[10px] mt-0.5 ${selected?.id === a.id ? 'text-slate-300' : 'text-slate-500'}`}>
                v{a.version} · {a.toolIds.length} tools
              </p>
            </button>
          ))}
        </div>

        <div className="lg:col-span-5 rounded-lg border border-slate-200 bg-white p-4 space-y-3">
          {mode === 'visual' ? (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-xs space-y-1">
                  <span className="font-medium text-slate-700">Name</span>
                  <input
                    type="text"
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                </label>
                <label className="text-xs space-y-1">
                  <span className="font-medium text-slate-700">Role</span>
                  <input
                    type="text"
                    value={draftRole}
                    onChange={(e) => setDraftRole(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                </label>
              </div>
              <label className="block text-xs space-y-1">
                <span className="font-medium text-slate-700">Goal</span>
                <input
                  type="text"
                  value={draftGoal}
                  onChange={(e) => setDraftGoal(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs"
                />
              </label>
              <label className="block text-xs space-y-1">
                <span className="font-medium text-slate-700">Instructions</span>
                <textarea
                  rows={3}
                  value={draftInstructions}
                  onChange={(e) => setDraftInstructions(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs"
                />
              </label>
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-slate-700">Attached Native Tools</p>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {state.tools.map((tool) => {
                    const checked = draftTools.includes(tool.id);
                    return (
                      <label key={tool.id} className="flex items-center gap-2 rounded border border-slate-200 px-2.5 py-1.5 text-[11px] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setDraftTools((prev) =>
                              e.target.checked ? [...prev, tool.id] : prev.filter((id) => id !== tool.id)
                            )
                          }
                        />
                        <span className="truncate font-medium text-slate-800">{tool.name}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-slate-700">Knowledge Bases</p>
                <div className="flex flex-wrap gap-2">
                  {state.knowledgeBases.map((kb) => {
                    const checked = draftKbs.includes(kb.id);
                    return (
                      <label key={kb.id} className="inline-flex items-center gap-1.5 rounded border border-slate-200 px-2 py-1 text-[11px] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setDraftKbs((prev) =>
                              e.target.checked ? [...prev, kb.id] : prev.filter((id) => id !== kb.id)
                            )
                          }
                        />
                        <span>{kb.name}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
              <label className="block text-xs space-y-1">
                <span className="font-medium text-slate-700">Constraints (one per line)</span>
                <textarea
                  rows={2}
                  value={draftConstraints}
                  onChange={(e) => setDraftConstraints(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs"
                />
              </label>
              <div className="grid gap-2 sm:grid-cols-4 text-xs">
                <label className="space-y-1">
                  <span className="font-medium text-slate-700">Status</span>
                  <select
                    value={draftStatus}
                    onChange={(e) => setDraftStatus(e.target.value as AgentDefinition['status'])}
                    className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
                  >
                    <option value="draft">Draft</option>
                    <option value="published">Published</option>
                    <option value="archived">Archived</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-slate-700">Memory</span>
                  <select
                    value={draftMemoryScope}
                    onChange={(e) => setDraftMemoryScope(e.target.value as AgentDefinition['memoryScope'])}
                    className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
                  >
                    <option value="none">None</option>
                    <option value="working">Working</option>
                    <option value="session">Session</option>
                    <option value="episodic">Episodic</option>
                    <option value="semantic">Semantic</option>
                    <option value="procedural">Procedural</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-slate-700">Timeout (ms)</span>
                  <input
                    type="number"
                    value={draftTimeoutMs}
                    onChange={(e) => setDraftTimeoutMs(Number(e.target.value) || 30000)}
                    className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-slate-700">Max Steps</span>
                  <input
                    type="number"
                    value={draftMaxSteps}
                    onChange={(e) => setDraftMaxSteps(Number(e.target.value) || 8)}
                    className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
                  />
                </label>
              </div>
              <div className="grid gap-2 sm:grid-cols-4 text-xs">
                <label className="space-y-1">
                  <span className="font-medium text-slate-700">Provider</span>
                  <select
                    value={draftProviderId}
                    onChange={(e) => setDraftProviderId(e.target.value)}
                    className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
                  >
                    <option value="native-runtime">native-runtime</option>
                    {state.providers.map((p) => (
                      <option key={p.id} value={p.id}>{p.id}</option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-slate-700">Model ID</span>
                  <input
                    type="text"
                    value={draftModelId}
                    onChange={(e) => setDraftModelId(e.target.value)}
                    className="w-full rounded border border-slate-300 px-2 py-1 font-mono text-xs"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-slate-700">Temp</span>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    max="2"
                    value={draftTemperature}
                    onChange={(e) => setDraftTemperature(Number(e.target.value))}
                    className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-slate-700">Max Tokens</span>
                  <input
                    type="number"
                    value={draftMaxTokens}
                    onChange={(e) => setDraftMaxTokens(Number(e.target.value) || 1024)}
                    className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
                  />
                </label>
              </div>
              <label className="block text-xs space-y-1">
                <span className="font-medium text-slate-700">Tags (comma-separated)</span>
                <input
                  type="text"
                  value={draftTags}
                  onChange={(e) => setDraftTags(e.target.value)}
                  placeholder="cms, research, automation"
                  className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs"
                />
              </label>
              <div className="grid gap-2 sm:grid-cols-2 text-xs">
                <label className="space-y-1">
                  <span className="font-medium text-slate-700">Input Schema (JSON)</span>
                  <textarea
                    rows={2}
                    value={draftInputSchema}
                    onChange={(e) => setDraftInputSchema(e.target.value)}
                    className="w-full rounded border border-slate-300 px-2 py-1 font-mono text-[11px]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-slate-700">Output Schema (JSON)</span>
                  <textarea
                    rows={2}
                    value={draftOutputSchema}
                    onChange={(e) => setDraftOutputSchema(e.target.value)}
                    className="w-full rounded border border-slate-300 px-2 py-1 font-mono text-[11px]"
                  />
                </label>
              </div>
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={draftRequireApproval}
                  onChange={(e) => setDraftRequireApproval(e.target.checked)}
                />
                <span>Require operator approval before executing this agent</span>
              </label>
              {selected && selected.history.length > 0 ? (
                <div className="rounded border border-slate-100 bg-slate-50 p-2 text-[11px] space-y-1">
                  <p className="font-semibold text-slate-700">Version History</p>
                  {selected.history.slice(0, 4).map((h) => (
                    <p key={`${h.version}-${h.updatedAt}`} className="text-slate-500">
                      <span className="font-mono text-slate-700">v{h.version}</span> — {h.note}
                    </p>
                  ))}
                </div>
              ) : null}
              {saveError ? (
                <p className="rounded border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs text-red-800">{saveError}</p>
              ) : null}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                <div className="flex items-center gap-2">
                  <span className="text-xs text-emerald-700">{saveNotice}</span>
                  {selected ? (
                    <button
                      type="button"
                      onClick={() => {
                        const blob = new Blob([JSON.stringify(selected, null, 2)], {
                          type: 'application/json;charset=utf-8',
                        });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = `${selected.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'agent'}.agent.json`;
                        a.click();
                        URL.revokeObjectURL(url);
                      }}
                      className="inline-flex items-center gap-1 rounded border border-slate-300 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <Download className="h-3 w-3" /> Export JSON
                    </button>
                  ) : null}
                  {selected && canManage ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          const cloned = controller.cloneAgent(selected.id);
                          if (cloned) loadAgent(cloned);
                        }}
                        className="rounded border border-slate-300 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        Clone
                      </button>
                      {confirmDelete ? (
                        <button
                          type="button"
                          onClick={() => {
                            controller.deleteAgent(selected.id);
                            setConfirmDelete(false);
                            const next = state.agents.find((a) => a.id !== selected.id);
                            if (next) loadAgent(next);
                          }}
                          className="rounded bg-rose-700 px-2 py-1 text-[11px] font-semibold text-white cursor-pointer"
                        >
                          Confirm Delete
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(true)}
                          className="rounded border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-medium text-rose-800 cursor-pointer"
                        >
                          Delete
                        </button>
                      )}
                    </>
                  ) : null}
                </div>
                <button
                  type="button"
                  disabled={!canManage}
                  onClick={handleSave}
                  className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                >
                  <Save className="h-3.5 w-3.5" /> Save Version
                </button>
              </div>
            </>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-700">Generated @valdevra/agents TypeScript</p>
                <button
                  type="button"
                  onClick={() => selected && void navigator.clipboard?.writeText(generateAgentTypeScriptCode(selected))}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  <Copy className="h-3.5 w-3.5" /> Copy
                </button>
              </div>
              <pre className="overflow-x-auto rounded-md bg-slate-950 p-3 text-[11px] leading-relaxed text-slate-100 font-mono">
                {selected ? generateAgentTypeScriptCode(selected) : '// Select an agent'}
              </pre>
            </div>
          )}
        </div>

        <div className="lg:col-span-4 rounded-lg border border-slate-200 bg-white p-4 space-y-3 flex flex-col">
          <div className="space-y-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Live Playground</h3>
              <p className="text-[11px] text-slate-500">
                {playMode === 'local'
                  ? 'Executes attached native tools and local RAG retrieval.'
                  : 'Deterministic server coordinator (/api/ai/turn) with guardrails & HITL approval.'}
              </p>
            </div>
            <div className="flex rounded-md bg-slate-200/70 p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setPlayMode('local')}
                className={`flex-1 rounded px-2 py-1 font-semibold cursor-pointer ${
                  playMode === 'local' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                Local Native Tools
              </button>
              <button
                type="button"
                onClick={() => setPlayMode('server')}
                className={`flex-1 rounded px-2 py-1 font-semibold cursor-pointer ${
                  playMode === 'server' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                Server Coordinator
              </button>
            </div>
          </div>
          {playMode === 'server' ? (
            <div className="space-y-2 text-[11px]">
              <label className="block space-y-1">
                <span className="font-medium text-slate-700">Server Execution Target</span>
                <select
                  value={serverProvider}
                  onChange={(e) => setServerProvider(e.target.value as 'local' | ServerProviderKind)}
                  className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                >
                  <option value="local">Local Coordinator (guardrails + MCP + HITL)</option>
                  {serverProviders.map((sp) => (
                    <option key={sp.type} value={sp.type} disabled={!sp.configured}>
                      {sp.name} ({sp.defaultModel ?? sp.type}) — {sp.configured ? 'env configured' : 'unconfigured'}
                    </option>
                  ))}
                </select>
              </label>
              <label className="inline-flex items-center gap-1.5 text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={liveStream}
                  onChange={(e) => setLiveStream(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-300"
                />
                <span>Live SSE Streaming</span>
              </label>
            </div>
          ) : null}
          <textarea
            rows={3}
            value={playInput}
            onChange={(e) => setPlayInput(e.target.value)}
            placeholder={
              playMode === 'local'
                ? 'Enter query, text, or math expression...'
                : 'Try: "Check cluster health" or "Approve edge rollout"'
            }
            className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs"
          />
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={(playMode === 'local' && !selected) || (playMode === 'server' && !playInput.trim()) || running}
              onClick={handleRunPlayground}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-md bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-40 cursor-pointer"
            >
              <Play className="h-3.5 w-3.5" />{' '}
              {running
                ? playMode === 'server' && liveStream
                  ? 'Streaming...'
                  : 'Executing...'
                : playMode === 'local'
                  ? 'Run Agent'
                  : liveStream
                    ? 'Stream Server Turn'
                    : 'Run Server Turn'}
            </button>
            {running && playMode === 'server' && liveStream ? (
              <button
                type="button"
                onClick={() => streamAbortRef.current?.abort()}
                className="rounded-md border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800 hover:bg-rose-100 cursor-pointer"
              >
                Stop
              </button>
            ) : null}
          </div>

          {playMode === 'server' ? (
            <div className="space-y-2 border-t border-slate-100 pt-3 text-xs flex-1 overflow-auto">
              {serverError ? (
                <div className="rounded border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] text-red-900">
                  {serverError}
                </div>
              ) : null}
              {serverTurn ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-1 text-[11px]">
                    <span className="font-mono text-slate-600 truncate">
                      {serverTurn.provider ?? 'local'} · {serverTurn.model ?? serverTurn.runtimeMode}
                    </span>
                    <span className="font-mono text-slate-500">
                      {serverTurn.usage.totalTokens} tok
                      {streamDurationMs !== null ? ` · ${streamDurationMs}ms` : ''}
                    </span>
                  </div>
                  <p className="font-mono text-[10px] text-slate-400 truncate">Session: {serverTurn.sessionId}</p>
                  {serverTurn.pendingApprovals.length > 0 ? (
                    <div className="space-y-2 rounded border border-amber-200 bg-amber-50 p-2.5">
                      <p className="font-semibold text-amber-900">Human Approval Required</p>
                      {serverTurn.pendingApprovals.map((apr) => (
                        <div key={apr.ticketId} className="space-y-1.5 text-[11px]">
                          <p className="font-mono text-amber-950">{apr.toolName} ({apr.ticketId})</p>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              disabled={!canManage || running}
                              onClick={() => void handleServerApproval(apr.ticketId, true)}
                              className="rounded bg-emerald-700 px-2.5 py-1 font-semibold text-white disabled:opacity-40 cursor-pointer"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              disabled={!canManage || running}
                              onClick={() => void handleServerApproval(apr.ticketId, false)}
                              className="rounded border border-rose-300 bg-white px-2.5 py-1 font-semibold text-rose-800 disabled:opacity-40 cursor-pointer"
                            >
                              Reject
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : null}
                  <pre className="whitespace-pre-wrap break-words rounded bg-slate-950 p-2.5 text-[11px] text-slate-100 font-mono max-h-60 overflow-auto">
                    {serverTurn.finalText || 'Awaiting approval before emitting final output.'}
                  </pre>
                </>
              ) : null}
            </div>
          ) : lastRun ? (
            <div className="space-y-2 border-t border-slate-100 pt-3 text-xs flex-1 overflow-auto">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-800">State: {lastRun.state}</span>
                <span className="font-mono text-[11px] text-slate-500">{lastRun.durationMs}ms</span>
              </div>
              <div className="space-y-1">
                {lastRun.steps.map((s) => (
                  <div key={s.id} className="rounded bg-slate-50 border border-slate-100 px-2 py-1 text-[11px]">
                    <span className="font-medium text-slate-800">{s.name}</span>{' '}
                    <span className="text-slate-500">({s.status}, {s.durationMs}ms)</span>
                  </div>
                ))}
              </div>
              <pre className="whitespace-pre-wrap break-words rounded bg-slate-950 p-2.5 text-[11px] text-slate-100 font-mono max-h-60 overflow-auto">
                {lastRun.output ?? lastRun.error ?? 'No output'}
              </pre>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export function AgentManagerView({
  controller,
  state,
  canManage,
  onNavigateView,
  onOpenAgentInStudio,
}: ViewProps) {
  const [filter, setFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | AgentDefinition['status']>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [importNotice, setImportNotice] = useState<{ tone: 'ok' | 'error'; message: string } | null>(null);
  const importRef = useRef<HTMLInputElement | null>(null);

  const agents = state.agents.filter((a) => {
    if (statusFilter !== 'all' && a.status !== statusFilter) return false;
    const q = filter.trim().toLowerCase();
    return (
      !q ||
      a.name.toLowerCase().includes(q) ||
      a.role.toLowerCase().includes(q) ||
      a.slug.toLowerCase().includes(q) ||
      a.tags.some((t) => t.toLowerCase().includes(q))
    );
  });

  const publishedCount = state.agents.filter((a) => a.status === 'published').length;
  const draftCount = state.agents.filter((a) => a.status === 'draft').length;
  const gatedCount = state.agents.filter((a) => a.requireApproval).length;

  const runsByAgent = new Map<string, { total: number; ok: number }>();
  for (const run of state.executions) {
    if (run.targetType !== 'agent') continue;
    const cur = runsByAgent.get(run.targetId) ?? { total: 0, ok: 0 };
    cur.total += 1;
    if (run.state === 'completed') cur.ok += 1;
    runsByAgent.set(run.targetId, cur);
  }

  const exportAgentJson = (agent: AgentDefinition) => {
    const blob = new Blob([JSON.stringify(agent, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${agent.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'agent'}.agent.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportAllVisibleAgents = () => {
    const blob = new Blob(
      [JSON.stringify({ exportedAt: new Date().toISOString(), count: agents.length, agents }, null, 2)],
      { type: 'application/json;charset=utf-8' }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `valdevra-ai-agents-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportAgent = async (file: File | null) => {
    if (!file || !canManage) return;
    if (file.size > MAX_IMPORT_BYTES) {
      setImportNotice({ tone: 'error', message: 'Agent file exceeds the 512 KB size limit.' });
      return;
    }
    try {
      const text = await file.text();
      const result = parseAndValidateAgentImport(text, {
        validProviderIds: new Set(['native-runtime', ...state.providers.map((p) => p.id)]),
        validToolIds: new Set(state.tools.map((t) => t.id)),
        validKbIds: new Set(state.knowledgeBases.map((k) => k.id)),
      });
      if (!result.ok) {
        setImportNotice({ tone: 'error', message: result.error });
        return;
      }
      const created = controller.saveAgent(result.data);
      const warnSuffix = result.warnings.length > 0 ? ` (${result.warnings.length} reference warning(s))` : '';
      setImportNotice({ tone: 'ok', message: `Imported "${created.name}"${warnSuffix}.` });
    } catch {
      setImportNotice({ tone: 'error', message: 'Could not read the selected agent file.' });
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Agent Manager</h2>
          <p className="text-xs text-slate-600">Lifecycle catalog for creating, importing, cloning, versioning, publishing, and deleting agents.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={importRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0] ?? null;
              e.target.value = '';
              void handleImportAgent(file);
            }}
          />
          <button
            type="button"
            disabled={!canManage}
            onClick={() => importRef.current?.click()}
            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 disabled:opacity-40 cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" /> Import JSON
          </button>
          <button
            type="button"
            disabled={agents.length === 0}
            onClick={exportAllVisibleAgents}
            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 disabled:opacity-40 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" /> Export All
          </button>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
            className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
          >
            <option value="all">All Status</option>
            <option value="draft">Draft</option>
            <option value="published">Published</option>
            <option value="archived">Archived</option>
          </select>
          <input
            type="search"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter name, role, tag..."
            className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <p className="text-[11px] uppercase text-slate-500">Total Agents</p>
          <p className="text-xl font-bold tabular-nums text-slate-900">{state.agents.length}</p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <p className="text-[11px] uppercase text-slate-500">Published</p>
          <p className="text-xl font-bold tabular-nums text-emerald-700">{publishedCount}</p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <p className="text-[11px] uppercase text-slate-500">Draft</p>
          <p className="text-xl font-bold tabular-nums text-slate-700">{draftCount}</p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <p className="text-[11px] uppercase text-slate-500">Approval-Gated</p>
          <p className="text-xl font-bold tabular-nums text-amber-700">{gatedCount}</p>
        </div>
      </div>

      {importNotice ? (
        <p
          className={`rounded-md border px-3 py-2 text-xs ${
            importNotice.tone === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          {importNotice.message}
        </p>
      ) : null}

      {agents.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
          <span>No agents match your current filter.</span>
          {(filter.trim() || statusFilter !== 'all') ? (
            <button
              type="button"
              onClick={() => {
                setFilter('');
                setStatusFilter('all');
              }}
              className="ml-2 font-semibold text-slate-800 underline cursor-pointer"
            >
              Clear filters
            </button>
          ) : null}
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {agents.map((a) => {
            const runStat = runsByAgent.get(a.id);
            const statusClass =
              a.status === 'published'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : a.status === 'archived'
                  ? 'border-amber-200 bg-amber-50 text-amber-800'
                  : 'border-slate-200 bg-slate-100 text-slate-600';
            return (
              <div key={a.id} className="rounded-lg border border-slate-200 bg-white p-4 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Bot className="h-4 w-4 text-slate-700 shrink-0" />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="text-sm font-semibold text-slate-900 truncate">{a.name}</h3>
                        <span className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase ${statusClass}`}>
                          {a.status}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500">
                        {a.role} · v{a.version}
                        {a.requireApproval ? ' · HITL gate' : ''}
                      </p>
                    </div>
                  </div>
                  <div className="text-right font-mono text-[10px] text-slate-500 shrink-0">
                    <p>{a.toolIds.length} tool(s)</p>
                    {runStat ? <p className="text-emerald-700">{runStat.ok}/{runStat.total} ok</p> : null}
                  </div>
                </div>
                <p className="text-xs text-slate-600">{a.goal}</p>
                {a.tags.length > 0 ? (
                  <p className="font-mono text-[10px] text-slate-500">
                    Tags: {a.tags.join(', ')}
                  </p>
                ) : null}
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => {
                      if (onOpenAgentInStudio) onOpenAgentInStudio(a.id);
                      else onNavigateView('agent-studio');
                    }}
                    className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Open in Studio
                  </button>
                  <button
                    type="button"
                    disabled={!canManage}
                    onClick={() =>
                      controller.saveAgent({
                        ...a,
                        status: a.status === 'published' ? 'draft' : 'published',
                        versionNote: a.status === 'published' ? 'Moved to draft' : 'Published from Agent Manager',
                      })
                    }
                    className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    {a.status === 'published' ? 'Unpublish' : 'Publish'}
                  </button>
                  <button
                    type="button"
                    disabled={!canManage}
                    onClick={() => controller.cloneAgent(a.id)}
                    className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Clone
                  </button>
                  <button
                    type="button"
                    onClick={() => exportAgentJson(a)}
                    className="inline-flex items-center gap-1 rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <Download className="h-3 w-3" /> Export
                  </button>
                  {confirmDeleteId === a.id ? (
                    <>
                      <button
                        type="button"
                        disabled={!canManage}
                        onClick={() => {
                          controller.deleteAgent(a.id);
                          setConfirmDeleteId(null);
                        }}
                        className="rounded bg-rose-700 px-2.5 py-1 text-xs font-semibold text-white cursor-pointer"
                      >
                        Confirm Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      disabled={!canManage}
                      onClick={() => setConfirmDeleteId(a.id)}
                      className="inline-flex items-center gap-1 rounded border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-800 hover:bg-rose-100 cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" /> Delete
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function AgentTeamsView({ controller, state, canManage }: Omit<ViewProps, 'onNavigateView'>) {
  const [input, setInput] = useState('valdevra');
  const [lastRun, setLastRun] = useState<ExecutionRecord | null>(null);
  const [name, setName] = useState('');
  const [strategy, setStrategy] = useState<'sequential' | 'parallel' | 'supervisor'>('sequential');
  const [searchQuery, setSearchQuery] = useState('');
  const [strategyFilter, setStrategyFilter] = useState<'all' | 'sequential' | 'parallel' | 'supervisor'>('all');
  const [editingTeamId, setEditingTeamId] = useState<string | null>(null);
  const [confirmDeleteTeamId, setConfirmDeleteTeamId] = useState<string | null>(null);

  const runsByTeam = new Map<string, { total: number; ok: number }>();
  for (const run of state.executions) {
    if (run.targetType !== 'team') continue;
    const cur = runsByTeam.get(run.targetId) ?? { total: 0, ok: 0 };
    cur.total += 1;
    if (run.state === 'completed') cur.ok += 1;
    runsByTeam.set(run.targetId, cur);
  }

  const handleCreate = () => {
    if (!canManage || !name.trim() || state.agents.length === 0) return;
    const saved = controller.saveTeam({
      name: name.trim(),
      description: `Multi-agent ${strategy} team`,
      strategy,
      supervisorAgentId: strategy === 'supervisor' ? state.agents[0]?.id : undefined,
      memberAgentIds: state.agents.slice(0, 2).map((a) => a.id),
      maxDelegationDepth: 4,
      sharedMemory: true,
    });
    setName('');
    setEditingTeamId(saved.id);
  };

  const exportTeamJson = (team: typeof state.teams[number]) => {
    const blob = new Blob([JSON.stringify(team, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const slug = team.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'team';
    a.download = `${slug}.team.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const q = searchQuery.trim().toLowerCase();
  const visibleTeams = state.teams.filter((t) => {
    if (strategyFilter !== 'all' && t.strategy !== strategyFilter) return false;
    if (!q) return true;
    return `${t.name} ${t.description} ${t.strategy}`.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Agent Teams (Multi-Agent Orchestrator)</h2>
          <p className="text-xs text-slate-600">Execute sequential, parallel, or supervisor teams with strict delegation depth guards.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter teams..."
            aria-label="Filter agent teams"
            className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
          />
          <select
            aria-label="Filter teams by strategy"
            value={strategyFilter}
            onChange={(e) => setStrategyFilter(e.target.value as typeof strategyFilter)}
            className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
          >
            <option value="all">All strategies ({state.teams.length})</option>
            <option value="sequential">Sequential</option>
            <option value="parallel">Parallel</option>
            <option value="supervisor">Supervisor</option>
          </select>
        </div>
      </div>

      <div className="rounded-lg border border-slate-200 bg-white p-3 flex flex-wrap items-center gap-2">
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="New team name..."
          className="rounded-md border border-slate-300 px-2.5 py-1.5 text-xs flex-1 min-w-[160px]"
        />
        <select
          value={strategy}
          onChange={(e) => setStrategy(e.target.value as typeof strategy)}
          className="rounded-md border border-slate-300 px-2.5 py-1.5 text-xs"
        >
          <option value="sequential">Sequential</option>
          <option value="parallel">Parallel</option>
          <option value="supervisor">Supervisor</option>
        </select>
        <button
          type="button"
          disabled={!canManage}
          onClick={handleCreate}
          className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
        >
          Create Team
        </button>
      </div>

      {visibleTeams.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
          No agent teams match the current filter.
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {visibleTeams.map((team) => {
            const isEditing = editingTeamId === team.id;
            const stat = runsByTeam.get(team.id);
            return (
              <div key={team.id} className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Users className="h-4 w-4 text-slate-700 shrink-0" />
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-slate-900 truncate">{team.name}</h3>
                      <p className="text-[11px] text-slate-500">
                        {team.strategy} · {team.memberAgentIds.length} member(s) · max depth {team.maxDelegationDepth}
                        {team.sharedMemory ? ' · shared memory' : ''}
                        {stat ? ` · ${stat.ok}/${stat.total} ok` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => exportTeamJson(team)}
                      className="text-xs font-medium text-slate-600 hover:underline cursor-pointer"
                    >
                      Export
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingTeamId(isEditing ? null : team.id)}
                      className="text-xs font-medium text-slate-700 hover:underline cursor-pointer"
                    >
                      {isEditing ? 'Done' : 'Edit'}
                    </button>
                    {confirmDeleteTeamId === team.id ? (
                      <>
                        <button
                          type="button"
                          disabled={!canManage}
                          onClick={() => {
                            controller.deleteTeam(team.id);
                            setConfirmDeleteTeamId(null);
                            if (editingTeamId === team.id) setEditingTeamId(null);
                          }}
                          className="rounded bg-rose-700 px-2 py-0.5 text-xs font-semibold text-white cursor-pointer"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteTeamId(null)}
                          className="text-xs text-slate-600 hover:underline cursor-pointer"
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={!canManage}
                        onClick={() => setConfirmDeleteTeamId(team.id)}
                        className="text-xs text-rose-700 hover:underline cursor-pointer"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>

                {team.description ? <p className="text-xs text-slate-600">{team.description}</p> : null}

                {isEditing ? (
                  <div className="space-y-2.5 rounded border border-slate-100 bg-slate-50 p-3 text-xs">
                    <label className="block space-y-1">
                      <span className="font-medium text-slate-700">Description</span>
                      <input
                        type="text"
                        disabled={!canManage}
                        value={team.description}
                        onChange={(e) => controller.saveTeam({ ...team, description: e.target.value })}
                        className="w-full rounded border border-slate-300 bg-white px-2 py-1"
                      />
                    </label>
                    <div className="grid gap-2 sm:grid-cols-2">
                      <label className="space-y-1">
                        <span className="font-medium text-slate-700">Strategy</span>
                        <select
                          disabled={!canManage}
                          value={team.strategy}
                          onChange={(e) =>
                            controller.saveTeam({
                              ...team,
                              strategy: e.target.value as 'sequential' | 'parallel' | 'supervisor',
                            })
                          }
                          className="w-full rounded border border-slate-300 bg-white px-2 py-1"
                        >
                          <option value="sequential">Sequential</option>
                          <option value="parallel">Parallel</option>
                          <option value="supervisor">Supervisor</option>
                        </select>
                      </label>
                      <label className="space-y-1">
                        <span className="font-medium text-slate-700">Max Depth</span>
                        <input
                          type="number"
                          min={1}
                          max={12}
                          disabled={!canManage}
                          value={team.maxDelegationDepth}
                          onChange={(e) =>
                            controller.saveTeam({
                              ...team,
                              maxDelegationDepth: Math.max(1, Math.min(12, Number(e.target.value) || 4)),
                            })
                          }
                          className="w-full rounded border border-slate-300 bg-white px-2 py-1"
                        />
                      </label>
                    </div>

                    <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        disabled={!canManage}
                        checked={team.sharedMemory}
                        onChange={(e) => controller.saveTeam({ ...team, sharedMemory: e.target.checked })}
                      />
                      <span>Enable shared team memory scope</span>
                    </label>

                    {team.strategy === 'supervisor' ? (
                      <label className="block space-y-1">
                        <span className="font-medium text-slate-700">Supervisor Agent</span>
                        <select
                          disabled={!canManage}
                          value={team.supervisorAgentId ?? ''}
                          onChange={(e) =>
                            controller.saveTeam({ ...team, supervisorAgentId: e.target.value || undefined })
                          }
                          className="w-full rounded border border-slate-300 bg-white px-2 py-1"
                        >
                          <option value="">First member agent</option>
                          {state.agents.map((a) => (
                            <option key={a.id} value={a.id}>{a.name}</option>
                          ))}
                        </select>
                      </label>
                    ) : null}

                    <div className="space-y-1">
                      <p className="font-medium text-slate-700">Members</p>
                      <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
                        {state.agents.map((agent) => {
                          const checked = team.memberAgentIds.includes(agent.id);
                          return (
                            <label key={agent.id} className="inline-flex items-center gap-1.5 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] cursor-pointer">
                              <input
                                type="checkbox"
                                disabled={!canManage}
                                checked={checked}
                                onChange={(e) => {
                                  const memberAgentIds = e.target.checked
                                    ? [...team.memberAgentIds, agent.id]
                                    : team.memberAgentIds.filter((id) => id !== agent.id);
                                  controller.saveTeam({ ...team, memberAgentIds });
                                }}
                              />
                              <span className="truncate">{agent.name}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                ) : null}

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    className="flex-1 rounded border border-slate-300 px-2 py-1 text-xs"
                  />
                  <button
                    type="button"
                    onClick={async () => setLastRun(await controller.executeTeam(team.id, input))}
                    className="inline-flex items-center gap-1 rounded bg-emerald-700 px-3 py-1 text-xs font-semibold text-white cursor-pointer"
                  >
                    <Play className="h-3 w-3" /> Run
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {lastRun ? (
        <pre className="whitespace-pre-wrap break-words rounded-lg bg-slate-950 p-4 text-[11px] text-slate-100 font-mono max-h-64 overflow-auto">
          {lastRun.output ?? lastRun.error}
        </pre>
      ) : null}
    </div>
  );
}

export function WorkflowStudioView({ controller, state, canManage }: Omit<ViewProps, 'onNavigateView'>) {
  const [selectedId, setSelectedId] = useState(state.workflows[0]?.id ?? '');
  const wf = state.workflows.find((w) => w.id === selectedId) ?? state.workflows[0];
  const [input, setInput] = useState('valdevra');
  const [lastRun, setLastRun] = useState<ExecutionRecord | null>(null);
  const [newNodeType, setNewNodeType] = useState<WorkflowNodeType>('transform');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [edgeFrom, setEdgeFrom] = useState('');
  const [edgeTo, setEdgeTo] = useState('');
  const [edgeCondition, setEdgeCondition] = useState<'' | 'true' | 'false'>('');
  const [importNotice, setImportNotice] = useState<{ tone: 'ok' | 'error'; message: string } | null>(null);
  const [confirmDeleteWorkflowId, setConfirmDeleteWorkflowId] = useState<string | null>(null);
  const [copiedWorkflowJson, setCopiedWorkflowJson] = useState(false);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const selectedNode = wf?.nodes.find((n) => n.id === selectedNodeId);
  const layout = wf ? computeWorkflowTiers(wf.nodes, wf.edges) : { tiers: [], hasCycle: false, unreachableIds: [] };
  const hasCycle = layout.hasCycle;
  const unreachableSet = new Set(layout.unreachableIds);

  const handleImportFile = async (file: File | null) => {
    if (!file || !canManage) return;
    if (file.size > MAX_IMPORT_BYTES) {
      setImportNotice({ tone: 'error', message: 'Workflow file exceeds the 512 KB size limit.' });
      return;
    }
    try {
      const text = await file.text();
      const result = parseAndValidateWorkflowImport(text);
      if (!result.ok) {
        setImportNotice({ tone: 'error', message: result.error });
        return;
      }
      const created = controller.saveWorkflow({
        name: result.data.name,
        description: result.data.description,
        status: result.data.status,
        nodes: result.data.nodes,
        edges: result.data.edges,
      });
      setSelectedId(created.id);
      setSelectedNodeId(null);
      setImportNotice({
        tone: 'ok',
        message: `Imported "${created.name}" (${created.nodes.length} nodes, ${created.edges.length} edges).`,
      });
    } catch {
      setImportNotice({ tone: 'error', message: 'Could not read the selected workflow file.' });
    }
  };

  const handleAddNode = () => {
    if (!wf || !canManage) return;
    const node: WorkflowNode = {
      id: `n_${Date.now().toString(36)}`,
      type: newNodeType,
      label: `${newNodeType} step`,
      config:
        newNodeType === 'transform'
          ? { mode: 'uppercase' }
          : newNodeType === 'tool'
            ? { toolId: state.tools[0]?.id ?? 'text.transform' }
            : newNodeType === 'agent'
              ? { agentId: state.agents[0]?.id ?? '' }
              : newNodeType === 'condition'
                ? { contains: '' }
                : newNodeType === 'delay'
                  ? { delayMs: 50 }
                  : {},
      x: 40 + wf.nodes.length * 160,
      y: 80,
    };
    const lastNode = wf.nodes[wf.nodes.length - 1];
    const edges = lastNode
      ? [...wf.edges, { id: `e_${Date.now().toString(36)}`, from: lastNode.id, to: node.id }]
      : wf.edges;
    controller.saveWorkflow({ ...wf, nodes: [...wf.nodes, node], edges });
    setSelectedNodeId(node.id);
  };

  const updateSelectedNode = (patch: Partial<WorkflowNode>) => {
    if (!wf || !selectedNode || !canManage) return;
    controller.saveWorkflow({
      ...wf,
      nodes: wf.nodes.map((n) => (n.id === selectedNode.id ? { ...n, ...patch } : n)),
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Workflow Studio</h2>
          <p className="text-xs text-slate-600">Decoupled DAG workflow engine with topological validation, branch gating, and step trace.</p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={newNodeType}
            onChange={(e) => setNewNodeType(e.target.value as WorkflowNodeType)}
            className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
          >
            <option value="transform">Transform Node</option>
            <option value="tool">Tool Node</option>
            <option value="agent">Agent Node</option>
            <option value="condition">Condition Node</option>
            <option value="delay">Delay Node</option>
            <option value="approval">Approval Gate</option>
          </select>
          <button
            type="button"
            disabled={!wf || !canManage}
            onClick={handleAddNode}
            className="rounded bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
          >
            Add Node
          </button>
        </div>
      </div>

      {wf ? (
        <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <GitBranch className="h-4 w-4 text-slate-700" />
              <select
                value={wf.id}
                onChange={(e) => {
                  setSelectedId(e.target.value);
                  setSelectedNodeId(null);
                }}
                className="rounded border border-slate-300 px-2 py-1 text-xs font-semibold"
              >
                {state.workflows.map((w) => (
                  <option key={w.id} value={w.id}>{w.name} (v{w.version})</option>
                ))}
              </select>
              <input
                type="text"
                aria-label="Workflow name"
                disabled={!canManage}
                value={wf.name}
                onChange={(e) => controller.saveWorkflow({ ...wf, name: e.target.value })}
                className="rounded border border-slate-300 px-2 py-1 text-xs w-44"
              />
              <select
                disabled={!canManage}
                value={wf.status}
                onChange={(e) =>
                  controller.saveWorkflow({ ...wf, status: e.target.value as 'draft' | 'active' | 'archived' })
                }
                className="rounded border border-slate-300 px-2 py-1 text-xs"
              >
                <option value="draft">Draft</option>
                <option value="active">Active</option>
                <option value="archived">Archived</option>
              </select>
              <span
                className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                  hasCycle
                    ? 'border-red-200 bg-red-50 text-red-800'
                    : 'border-emerald-200 bg-emerald-50 text-emerald-800'
                }`}
              >
                {hasCycle ? 'Cycle Detected' : 'Valid DAG'}
              </span>
              <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] text-slate-600">
                {wf.nodes.length} nodes · {wf.edges.length} edges · {layout.tiers.length} stage(s)
              </span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Workflow input..."
                className="rounded border border-slate-300 px-2.5 py-1 text-xs"
              />
              <button
                type="button"
                disabled={hasCycle}
                onClick={async () => setLastRun(await controller.executeWorkflow(wf.id, input))}
                className="inline-flex items-center gap-1 rounded bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40 cursor-pointer"
              >
                <Play className="h-3.5 w-3.5" /> Execute DAG
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!canManage}
              onClick={() => {
                const created = controller.saveWorkflow({
                  name: `Workflow ${state.workflows.length + 1}`,
                  description: 'Custom DAG pipeline',
                  status: 'draft',
                  nodes: [
                    { id: 'n_in', type: 'input', label: 'Input', config: {}, x: 40, y: 80 },
                    { id: 'n_out', type: 'output', label: 'Output', config: {}, x: 240, y: 80 },
                  ],
                  edges: [{ id: `e_${Date.now().toString(36)}`, from: 'n_in', to: 'n_out' }],
                });
                setSelectedId(created.id);
                setSelectedNodeId(null);
              }}
              className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 cursor-pointer"
            >
              New Workflow
            </button>
            <input
              ref={importInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0] ?? null;
                e.target.value = '';
                void handleImportFile(file);
              }}
            />
            <button
              type="button"
              disabled={!canManage}
              onClick={() => importInputRef.current?.click()}
              className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 cursor-pointer disabled:opacity-50"
            >
              <Upload className="h-3.5 w-3.5" /> Import JSON
            </button>
            <button
              type="button"
              disabled={!canManage}
              onClick={() => {
                const dup = controller.saveWorkflow({
                  name: `${wf.name} (Copy)`,
                  description: wf.description,
                  status: 'draft',
                  nodes: wf.nodes.map((n) => ({ ...n, config: { ...n.config } })),
                  edges: wf.edges.map((e) => ({ ...e })),
                });
                setSelectedId(dup.id);
                setSelectedNodeId(null);
                setImportNotice({ tone: 'ok', message: `Duplicated workflow as "${dup.name}".` });
              }}
              className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 cursor-pointer disabled:opacity-50"
            >
              Duplicate
            </button>
            <button
              type="button"
              onClick={() => {
                if (typeof navigator !== 'undefined' && navigator.clipboard) {
                  void navigator.clipboard.writeText(JSON.stringify(wf, null, 2)).then(() => {
                    setCopiedWorkflowJson(true);
                    window.setTimeout(() => setCopiedWorkflowJson(false), 1500);
                  });
                }
              }}
              className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 cursor-pointer"
            >
              <Copy className="h-3.5 w-3.5" /> {copiedWorkflowJson ? 'Copied JSON' : 'Copy JSON'}
            </button>
            <button
              type="button"
              onClick={() => {
                if (!wf) return;
                const blob = new Blob([JSON.stringify(wf, null, 2)], { type: 'application/json;charset=utf-8' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `${wf.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'workflow'}.workflow.json`;
                a.click();
                URL.revokeObjectURL(url);
              }}
              className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" /> Export JSON
            </button>
            {wf && confirmDeleteWorkflowId === wf.id ? (
              <>
                <button
                  type="button"
                  disabled={!canManage}
                  onClick={() => {
                    const remaining = state.workflows.find((w) => w.id !== wf.id);
                    controller.deleteWorkflow(wf.id);
                    setSelectedId(remaining?.id ?? '');
                    setConfirmDeleteWorkflowId(null);
                    setSelectedNodeId(null);
                  }}
                  className="rounded bg-rose-700 px-2.5 py-1.5 text-xs font-semibold text-white cursor-pointer"
                >
                  Confirm Delete
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteWorkflowId(null)}
                  className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={!wf || !canManage}
                onClick={() => wf && setConfirmDeleteWorkflowId(wf.id)}
                className="rounded border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-medium text-rose-800 cursor-pointer"
              >
                Delete
              </button>
            )}
          </div>
          {importNotice ? (
            <p
              className={`rounded border px-2.5 py-1.5 text-xs ${
                importNotice.tone === 'ok'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-rose-200 bg-rose-50 text-rose-800'
              }`}
            >
              {importNotice.message}
            </p>
          ) : null}

          {unreachableSet.size > 0 ? (
            <p className="rounded border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs text-amber-800">
              {unreachableSet.size} node(s) are unreachable from any input node and will not run during execution.
            </p>
          ) : null}

          <div className="flex items-stretch gap-3 rounded-md border border-dashed border-slate-300 bg-slate-50 p-4 overflow-x-auto">
            {layout.tiers.map((tierIds, tierIdx) => (
              <React.Fragment key={`tier-${tierIdx}`}>
                <div className="flex flex-col gap-2 min-w-[168px] shrink-0">
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                    Stage {tierIdx + 1}{tierIds.length > 1 ? ` · ${tierIds.length} parallel` : ''}
                  </span>
                  {tierIds.map((nodeId) => {
                    const node = wf.nodes.find((n) => n.id === nodeId);
                    if (!node) return null;
                    const inCount = wf.edges.filter((e) => e.to === node.id).length;
                    const outCount = wf.edges.filter((e) => e.from === node.id).length;
                    const isUnreachable = unreachableSet.has(node.id);
                    const stepStatus = lastRun?.steps.find(
                      (s) => s.name === node.label || s.name.endsWith(`: ${node.label}`) || s.name.includes(node.label)
                    )?.status;
                    return (
                      <div
                        key={node.id}
                        onClick={() => setSelectedNodeId(node.id)}
                        className={`rounded-md border px-3 py-2 text-xs shadow-xs flex items-start justify-between gap-2 cursor-pointer ${
                          selectedNodeId === node.id
                            ? 'border-slate-900 bg-slate-900 text-white'
                            : isUnreachable
                              ? 'border-amber-300 bg-amber-50 text-slate-900'
                              : 'border-slate-300 bg-white text-slate-900'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className={`text-[10px] font-semibold uppercase tracking-wide ${selectedNodeId === node.id ? 'text-slate-300' : 'text-slate-500'}`}>
                            {node.type}
                          </p>
                          <p className="font-semibold truncate">{node.label}</p>
                          <p className={`mt-0.5 font-mono text-[10px] ${selectedNodeId === node.id ? 'text-slate-300' : 'text-slate-500'}`}>
                            in:{inCount} · out:{outCount}
                            {isUnreachable ? ' · unreachable' : ''}
                          </p>
                          {stepStatus ? (
                            <span
                              className={`mt-1 inline-block rounded px-1.5 py-0.5 text-[9px] font-semibold uppercase ${
                                stepStatus === 'failed'
                                  ? 'bg-rose-100 text-rose-800'
                                  : stepStatus === 'skipped'
                                    ? 'bg-amber-100 text-amber-800'
                                    : 'bg-emerald-100 text-emerald-800'
                              }`}
                            >
                              {stepStatus}
                            </span>
                          ) : null}
                        </div>
                        {canManage && node.type !== 'input' && node.type !== 'output' ? (
                          <button
                            type="button"
                            aria-label={`Remove ${node.label}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              const nodes = wf.nodes.filter((n) => n.id !== node.id);
                              const edges = wf.edges.filter((edge) => edge.from !== node.id && edge.to !== node.id);
                              controller.saveWorkflow({ ...wf, nodes, edges });
                              if (selectedNodeId === node.id) setSelectedNodeId(null);
                            }}
                            className={selectedNodeId === node.id ? 'text-slate-300 hover:text-rose-300 cursor-pointer' : 'text-slate-400 hover:text-rose-700 cursor-pointer'}
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
                {tierIdx < layout.tiers.length - 1 ? (
                  <div className="flex items-center shrink-0">
                    <ArrowRight className="h-4 w-4 text-slate-400" />
                  </div>
                ) : null}
              </React.Fragment>
            ))}
          </div>

          {selectedNode ? (
            <div className="rounded-md border border-slate-200 bg-slate-50 p-3 space-y-2 text-xs">
              <p className="font-semibold text-slate-800">Configure Node: {selectedNode.type}</p>
              <div className="grid gap-2 sm:grid-cols-2">
                <label className="space-y-1">
                  <span className="font-medium text-slate-700">Label</span>
                  <input
                    type="text"
                    disabled={!canManage}
                    value={selectedNode.label}
                    onChange={(e) => updateSelectedNode({ label: e.target.value })}
                    className="w-full rounded border border-slate-300 bg-white px-2 py-1"
                  />
                </label>
                {selectedNode.type === 'transform' ? (
                  <label className="space-y-1">
                    <span className="font-medium text-slate-700">Transform Mode</span>
                    <select
                      disabled={!canManage}
                      value={String(selectedNode.config.mode ?? 'uppercase')}
                      onChange={(e) => updateSelectedNode({ config: { ...selectedNode.config, mode: e.target.value } })}
                      className="w-full rounded border border-slate-300 bg-white px-2 py-1"
                    >
                      <option value="uppercase">uppercase</option>
                      <option value="lowercase">lowercase</option>
                      <option value="trim">trim</option>
                      <option value="slugify">slugify</option>
                    </select>
                  </label>
                ) : null}
                {selectedNode.type === 'tool' ? (
                  <label className="space-y-1">
                    <span className="font-medium text-slate-700">Tool</span>
                    <select
                      disabled={!canManage}
                      value={String(selectedNode.config.toolId ?? '')}
                      onChange={(e) => updateSelectedNode({ config: { ...selectedNode.config, toolId: e.target.value } })}
                      className="w-full rounded border border-slate-300 bg-white px-2 py-1"
                    >
                      {state.tools.map((t) => (
                        <option key={t.id} value={t.id}>{t.name}</option>
                      ))}
                    </select>
                  </label>
                ) : null}
                {selectedNode.type === 'agent' ? (
                  <label className="space-y-1">
                    <span className="font-medium text-slate-700">Agent</span>
                    <select
                      disabled={!canManage}
                      value={String(selectedNode.config.agentId ?? '')}
                      onChange={(e) => updateSelectedNode({ config: { ...selectedNode.config, agentId: e.target.value } })}
                      className="w-full rounded border border-slate-300 bg-white px-2 py-1"
                    >
                      {state.agents.map((a) => (
                        <option key={a.id} value={a.id}>{a.name}</option>
                      ))}
                    </select>
                  </label>
                ) : null}
                {selectedNode.type === 'condition' ? (
                  <label className="space-y-1">
                    <span className="font-medium text-slate-700">Contains Substring</span>
                    <input
                      type="text"
                      disabled={!canManage}
                      value={String(selectedNode.config.contains ?? '')}
                      onChange={(e) => updateSelectedNode({ config: { ...selectedNode.config, contains: e.target.value } })}
                      className="w-full rounded border border-slate-300 bg-white px-2 py-1"
                    />
                  </label>
                ) : null}
                {selectedNode.type === 'delay' ? (
                  <label className="space-y-1">
                    <span className="font-medium text-slate-700">Delay (ms, max 250)</span>
                    <input
                      type="number"
                      min={0}
                      max={250}
                      disabled={!canManage}
                      value={Number(selectedNode.config.delayMs ?? 0)}
                      onChange={(e) => updateSelectedNode({ config: { ...selectedNode.config, delayMs: Math.min(250, Math.max(0, Number(e.target.value) || 0)) } })}
                      className="w-full rounded border border-slate-300 bg-white px-2 py-1"
                    />
                  </label>
                ) : null}
              </div>
            </div>
          ) : null}

          <div className="rounded-md border border-slate-200 bg-white p-3 space-y-2 text-xs">
            <p className="font-semibold text-slate-800">Edges ({wf.edges.length})</p>
            <div className="flex flex-wrap gap-1.5">
              {wf.edges.map((edge) => {
                const fromLabel = wf.nodes.find((n) => n.id === edge.from)?.label ?? edge.from;
                const toLabel = wf.nodes.find((n) => n.id === edge.to)?.label ?? edge.to;
                return (
                  <span key={edge.id} className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-[11px]">
                    {fromLabel} → {toLabel}
                    {edge.condition ? (
                      <span
                        className={`rounded px-1 text-[10px] font-semibold ${
                          edge.condition === 'true'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        [{edge.condition}]
                      </span>
                    ) : null}
                    {canManage ? (
                      <button
                        type="button"
                        aria-label={`Remove edge ${fromLabel} to ${toLabel}`}
                        onClick={() => controller.saveWorkflow({ ...wf, edges: wf.edges.filter((e) => e.id !== edge.id) })}
                        className="text-rose-700 ml-1 cursor-pointer"
                      >
                        ×
                      </button>
                    ) : null}
                  </span>
                );
              })}
            </div>
            {canManage && wf.nodes.length >= 2 ? (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <select value={edgeFrom} onChange={(e) => setEdgeFrom(e.target.value)} className="rounded border border-slate-300 px-2 py-1">
                  <option value="">From node...</option>
                  {wf.nodes.map((n) => <option key={n.id} value={n.id}>{n.label}</option>)}
                </select>
                <span className="text-slate-400">→</span>
                <select value={edgeTo} onChange={(e) => setEdgeTo(e.target.value)} className="rounded border border-slate-300 px-2 py-1">
                  <option value="">To node...</option>
                  {wf.nodes.map((n) => <option key={n.id} value={n.id}>{n.label}</option>)}
                </select>
                <select
                  aria-label="Edge branch condition"
                  value={edgeCondition}
                  onChange={(e) => setEdgeCondition(e.target.value as '' | 'true' | 'false')}
                  className="rounded border border-slate-300 px-2 py-1"
                >
                  <option value="">Always</option>
                  <option value="true">When true</option>
                  <option value="false">When false</option>
                </select>
                <button
                  type="button"
                  disabled={!edgeFrom || !edgeTo || edgeFrom === edgeTo}
                  onClick={() => {
                    if (wf.edges.some((e) => e.from === edgeFrom && e.to === edgeTo)) return;
                    const nextEdges = [
                      ...wf.edges,
                      {
                        id: `e_${Date.now().toString(36)}`,
                        from: edgeFrom,
                        to: edgeTo,
                        ...(edgeCondition ? { condition: edgeCondition } : {}),
                      },
                    ];
                    if (workflowHasCycle(wf.nodes, nextEdges)) {
                      setImportNotice({ tone: 'error', message: 'Cannot add edge: it would create a cycle in the workflow DAG.' });
                      return;
                    }
                    setImportNotice(null);
                    controller.saveWorkflow({ ...wf, edges: nextEdges });
                    setEdgeFrom('');
                    setEdgeTo('');
                    setEdgeCondition('');
                  }}
                  className="rounded border border-slate-300 bg-slate-50 px-2.5 py-1 font-medium text-slate-800 disabled:opacity-40 cursor-pointer"
                >
                  Add Edge
                </button>
              </div>
            ) : null}
          </div>

          {lastRun ? (
            <div className="space-y-2 border-t border-slate-100 pt-3">
              <p className="text-xs font-semibold text-slate-800">
                Run {lastRun.state} ({lastRun.durationMs}ms)
              </p>
              <div className="grid gap-1.5 sm:grid-cols-2">
                {lastRun.steps.map((s) => (
                  <div key={s.id} className="rounded border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px]">
                    <p className="font-semibold text-slate-900">{s.name}</p>
                    <p className="text-slate-600 truncate">{s.outputSummary ?? s.error ?? s.status}</p>
                  </div>
                ))}
              </div>
              <pre className="whitespace-pre-wrap break-words rounded bg-slate-950 p-3 text-[11px] text-slate-100 font-mono max-h-48 overflow-auto">
                {lastRun.output ?? lastRun.error}
              </pre>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
