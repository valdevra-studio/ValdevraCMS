import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Database,
  Download,
  Globe,
  ListChecks,
  Monitor,
  Play,
  Plus,
  ShieldCheck,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import type { AiPlatformState, ExecutionPlan, PlanTask } from '../core/contracts';
import type { AiPlatformController } from '../core/platformController';

interface ExtendedViewProps {
  controller: AiPlatformController;
  state: AiPlatformState;
  canManage: boolean;
}

function detectPlanCycle(plan: ExecutionPlan): boolean {
  const byId = new Map(plan.tasks.map((t) => [t.id, t]));
  const stateMap = new Map<string, 0 | 1 | 2>();
  const dfs = (id: string): boolean => {
    const cur = stateMap.get(id) ?? 0;
    if (cur === 1) return true;
    if (cur === 2) return false;
    stateMap.set(id, 1);
    const task = byId.get(id);
    if (task) {
      for (const dep of task.dependsOn) {
        if (byId.has(dep) && dfs(dep)) return true;
      }
    }
    stateMap.set(id, 2);
    return false;
  };
  return plan.tasks.some((t) => dfs(t.id));
}

export function PlanningView({ controller, state, canManage }: ExtendedViewProps) {
  const [goal, setGoal] = useState('');
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [selectedPlanId, setSelectedPlanId] = useState<string>(state.plans[0]?.id ?? '');
  const activePlan = state.plans.find((p) => p.id === selectedPlanId) ?? state.plans[0];

  const handleCreatePlan = () => {
    if (!canManage || !goal.trim()) return;
    const plan = controller.createPlan(goal.trim());
    setSelectedPlanId(plan.id);
    setGoal('');
  };

  const handleAddTask = () => {
    if (!canManage || !activePlan || !newTaskTitle.trim()) return;
    const prevTask = activePlan.tasks[activePlan.tasks.length - 1];
    controller.addPlanTask(
      activePlan.id,
      newTaskTitle.trim(),
      prevTask ? [prevTask.id] : [],
      state.agents[0]?.id
    );
    setNewTaskTitle('');
  };

  const cycleStatus = (status: PlanTask['status']): PlanTask['status'] => {
    if (status === 'pending') return 'in_progress';
    if (status === 'in_progress') return 'completed';
    if (status === 'completed') return 'blocked';
    return 'pending';
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-bold text-slate-900">Planning Engine</h2>
        <p className="text-xs text-slate-600">
          Decompose goals into dependency-validated task plans, assign agents, and track execution decisions.
        </p>
      </div>

      <div className="rounded-lg border border-slate-200 bg-white p-3.5 flex flex-wrap items-center gap-2">
        <input
          type="text"
          value={goal}
          onChange={(e) => setGoal(e.target.value)}
          placeholder="Enter goal to decompose (e.g. Audit SEO metadata across published articles)..."
          className="flex-1 min-w-[220px] rounded-md border border-slate-300 px-2.5 py-1.5 text-xs"
        />
        <button
          type="button"
          disabled={!canManage || !goal.trim()}
          onClick={handleCreatePlan}
          className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
        >
          <ListChecks className="h-3.5 w-3.5" /> Decompose Goal
        </button>
      </div>

      {state.plans.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
          No execution plans yet. Enter a goal above to generate a dependency-ordered task plan.
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-12">
          <div className="lg:col-span-4 space-y-2">
            {state.plans.map((p) => {
              const done = p.tasks.filter((t) => t.status === 'completed').length;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedPlanId(p.id)}
                  className={`w-full rounded-md border p-3 text-left text-xs cursor-pointer ${
                    activePlan?.id === p.id
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  <p className="font-semibold line-clamp-2">{p.goal}</p>
                  <p className={`mt-1 text-[11px] ${activePlan?.id === p.id ? 'text-slate-300' : 'text-slate-500'}`}>
                    {done}/{p.tasks.length} tasks done
                  </p>
                </button>
              );
            })}
          </div>

          {activePlan ? (
            <div className="lg:col-span-8 rounded-lg border border-slate-200 bg-white p-4 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">{activePlan.goal}</h3>
                  <p className="text-[11px] text-slate-500">
                    DAG Check:{' '}
                    {detectPlanCycle(activePlan) ? (
                      <span className="font-semibold text-red-700">Cycle detected</span>
                    ) : (
                      <span className="font-semibold text-emerald-700">Valid acyclic graph</span>
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={!canManage}
                  onClick={() => controller.deletePlan(activePlan.id)}
                  className="inline-flex items-center gap-1 rounded border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-800 cursor-pointer"
                >
                  <Trash2 className="h-3 w-3" /> Delete Plan
                </button>
              </div>

              <div className="space-y-2">
                {activePlan.tasks.map((task, idx) => (
                  <div key={task.id} className="rounded-md border border-slate-200 bg-slate-50/70 p-3 text-xs space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        disabled={!canManage}
                        onClick={() =>
                          controller.updatePlanTask(activePlan.id, task.id, {
                            status: cycleStatus(task.status),
                          })
                        }
                        className="font-semibold text-slate-900 text-left flex items-center gap-2 cursor-pointer"
                      >
                        <span className="font-mono text-[10px] text-slate-400">#{idx + 1}</span>
                        <span>{task.title}</span>
                      </button>
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                            task.status === 'completed'
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                              : task.status === 'in_progress'
                                ? 'border-sky-200 bg-sky-50 text-sky-800'
                                : task.status === 'blocked'
                                  ? 'border-red-200 bg-red-50 text-red-800'
                                  : 'border-slate-200 bg-white text-slate-600'
                          }`}
                        >
                          {task.status.replace('_', ' ')}
                        </span>
                        <button
                          type="button"
                          disabled={!canManage}
                          onClick={() => controller.deletePlanTask(activePlan.id, task.id)}
                          className="text-rose-700 cursor-pointer"
                          aria-label={`Delete task ${task.title}`}
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                      <label className="inline-flex items-center gap-1">
                        <span>Agent:</span>
                        <select
                          disabled={!canManage}
                          value={task.assignedAgentId ?? ''}
                          onChange={(e) =>
                            controller.updatePlanTask(activePlan.id, task.id, {
                              assignedAgentId: e.target.value || undefined,
                            })
                          }
                          className="rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[11px]"
                        >
                          <option value="">Unassigned</option>
                          {state.agents.map((a) => (
                            <option key={a.id} value={a.id}>{a.name}</option>
                          ))}
                        </select>
                      </label>
                      {task.dependsOn.length > 0 ? (
                        <span className="font-mono">Depends on: {task.dependsOn.length} prior task(s)</span>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex gap-2 pt-2 border-t border-slate-100">
                <input
                  type="text"
                  value={newTaskTitle}
                  onChange={(e) => setNewTaskTitle(e.target.value)}
                  placeholder="Append task step..."
                  className="flex-1 rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                />
                <button
                  type="button"
                  disabled={!canManage || !newTaskTitle.trim()}
                  onClick={handleAddTask}
                  className="inline-flex items-center gap-1 rounded bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Task
                </button>
              </div>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}

export function ExecutionsView({ controller, state, canManage }: ExtendedViewProps) {
  const [filterState, setFilterState] = useState<string>('all');
  const [filterType, setFilterType] = useState<string>('all');
  const [expandedId, setExpandedId] = useState<string | null>(state.executions[0]?.id ?? null);
  const [confirmClear, setConfirmClear] = useState(false);

  const filtered = useMemo(() => {
    return state.executions.filter((e) => {
      if (filterState !== 'all' && e.state !== filterState) return false;
      if (filterType !== 'all' && e.targetType !== filterType) return false;
      return true;
    });
  }, [state.executions, filterState, filterType]);

  const handleRerun = async (targetType: string, targetId: string, input: string, preApproved = false) => {
    if (targetType === 'agent') await controller.executeAgent(targetId, input, { preApproved });
    else if (targetType === 'team') await controller.executeTeam(targetId, input, { preApproved });
    else if (targetType === 'workflow') await controller.executeWorkflow(targetId, input, { preApproved });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Executions (Agent Runtime)</h2>
          <p className="text-xs text-slate-600">
            Inspect full state-machine transitions, step timings, inputs/outputs, and replay runs.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
          >
            <option value="all">All Types</option>
            <option value="agent">Agent</option>
            <option value="team">Team</option>
            <option value="workflow">Workflow</option>
          </select>
          <select
            value={filterState}
            onChange={(e) => setFilterState(e.target.value)}
            className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
          >
            <option value="all">All States</option>
            <option value="completed">Completed</option>
            <option value="waiting">Waiting Approval</option>
            <option value="failed">Failed</option>
            <option value="cancelled">Cancelled</option>
            <option value="timed_out">Timed Out</option>
          </select>
          {confirmClear ? (
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  controller.clearExecutions();
                  setConfirmClear(false);
                }}
                className="rounded bg-rose-700 px-2.5 py-1.5 text-xs font-semibold text-white cursor-pointer"
              >
                Confirm Clear
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={!canManage || state.executions.length === 0}
              onClick={() => setConfirmClear(true)}
              className="rounded border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-800 disabled:opacity-40 cursor-pointer"
            >
              Clear History
            </button>
          )}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
          No executions match the current filter. Run an agent, team, or workflow to inspect runtime traces.
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((run) => {
            const isOpen = expandedId === run.id;
            return (
              <div key={run.id} className="rounded-lg border border-slate-200 bg-white overflow-hidden text-xs">
                <div className="p-3.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-slate-900">{run.targetName}</span>
                      <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] uppercase">
                        {run.targetType}
                      </span>
                      <span
                        className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                          run.state === 'completed'
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                            : run.state === 'cancelled' || run.state === 'waiting'
                              ? 'border-amber-200 bg-amber-50 text-amber-800'
                              : 'border-red-200 bg-red-50 text-red-800'
                        }`}
                      >
                        {run.state}
                      </span>
                    </div>
                    <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                      Trace: {run.traceId} · {run.durationMs}ms · {run.steps.length} step(s) · {run.startedAt.slice(11, 19)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {run.state === 'waiting' && canManage ? (
                      <button
                        type="button"
                        onClick={() => void handleRerun(run.targetType, run.targetId, run.input, true)}
                        className="inline-flex items-center gap-1 rounded bg-emerald-700 px-2.5 py-1 font-semibold text-white hover:bg-emerald-800 cursor-pointer"
                      >
                        <CheckCircle2 className="h-3 w-3" /> Approve & Run
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => void handleRerun(run.targetType, run.targetId, run.input)}
                      className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <Play className="h-3 w-3" /> Replay
                    </button>
                    <button
                      type="button"
                      onClick={() => setExpandedId(isOpen ? null : run.id)}
                      className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2.5 py-1 font-medium text-slate-700 cursor-pointer"
                    >
                      {isOpen ? 'Hide Trace' : 'Inspect'}
                      {isOpen ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                    </button>
                  </div>
                </div>

                {isOpen ? (
                  <div className="border-t border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
                    <div className="grid gap-2 sm:grid-cols-2">
                      {run.steps.map((s) => (
                        <div key={s.id} className="rounded border border-slate-200 bg-white p-2.5 space-y-0.5">
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-slate-900">{s.name}</span>
                            <span className="font-mono text-[10px] text-slate-500">{s.durationMs}ms · {s.status}</span>
                          </div>
                          <p className="text-[11px] text-slate-600">{s.outputSummary ?? s.error ?? s.kind}</p>
                        </div>
                      ))}
                    </div>
                    <pre className="whitespace-pre-wrap break-words rounded bg-slate-950 p-3 font-mono text-[11px] text-slate-100 max-h-56 overflow-auto">
                      {run.output ?? run.error ?? 'No output recorded.'}
                    </pre>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function AutomationAdapterView({
  kind,
  controller,
  state,
  canManage,
}: ExtendedViewProps & { kind: 'browser' | 'computer' }) {
  const isBrowser = kind === 'browser';
  const moduleId = isBrowser ? 'browser-automation' : 'computer-automation';
  const rec = state.moduleStates[moduleId];
  const cfg = rec?.config ?? {};
  const [notice, setNotice] = useState<string | null>(null);

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-2.5">
        {isBrowser ? <Globe className="h-5 w-5 text-slate-800 mt-0.5" /> : <Monitor className="h-5 w-5 text-slate-800 mt-0.5" />}
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            {isBrowser ? 'Browser Automation Adapter' : 'Computer Automation Adapter'}
          </h2>
          <p className="text-xs text-slate-600">
            {isBrowser
              ? 'Domain allowlist and session policy contract for an optional external Playwright/CDP worker.'
              : 'Approval-gated policy contract for an optional isolated OS desktop automation worker.'}
          </p>
        </div>
      </div>

      <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 flex items-start gap-2">
        <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-700" />
        <div className="space-y-1">
          <p className="font-semibold">Status: Environment Limited (Degraded — External Worker Not Attached)</p>
          <p>
            {isBrowser
              ? 'No headless browser runner is attached in this browser-only runtime. Policies configured below are enforced as soon as a server-side browser worker is connected.'
              : 'No OS-level desktop worker is attached in this environment. Operator approval gates and action allowlists below remain enforced for future workers.'}
          </p>
        </div>
      </div>

      <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3 text-xs">
        <h3 className="text-sm font-semibold text-slate-900">Policy Configuration</h3>
        {isBrowser ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex items-center gap-2 sm:col-span-2">
              <input
                type="checkbox"
                disabled={!canManage}
                checked={Boolean(cfg.requireOriginAllowlist ?? true)}
                onChange={(e) =>
                  controller.updateModuleConfig(moduleId, { requireOriginAllowlist: e.target.checked })
                }
              />
              <span>Require origin allowlist before starting remote browser sessions</span>
            </label>
            <label className="space-y-1">
              <span className="font-medium text-slate-700">Allowed Origins (comma-separated)</span>
              <input
                type="text"
                disabled={!canManage}
                value={String(cfg.originAllowlist ?? 'localhost,127.0.0.1')}
                onChange={(e) =>
                  controller.updateModuleConfig(moduleId, { originAllowlist: e.target.value })
                }
                className="w-full rounded border border-slate-300 px-2.5 py-1.5 font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="font-medium text-slate-700">Max Session Duration (minutes)</span>
              <input
                type="number"
                disabled={!canManage}
                value={Number(cfg.maxSessionMinutes ?? 10)}
                onChange={(e) =>
                  controller.updateModuleConfig(moduleId, { maxSessionMinutes: Math.max(1, Number(e.target.value) || 10) })
                }
                className="w-full rounded border border-slate-300 px-2.5 py-1.5"
              />
            </label>
          </div>
        ) : (
          <div className="space-y-3">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                disabled={!canManage}
                checked={Boolean(cfg.alwaysRequireApproval ?? true)}
                onChange={(e) =>
                  controller.updateModuleConfig(moduleId, { alwaysRequireApproval: e.target.checked })
                }
              />
              <span>Always require explicit operator approval before desktop actions</span>
            </label>
            <label className="block space-y-1">
              <span className="font-medium text-slate-700">Allowed Action Kinds (comma-separated)</span>
              <input
                type="text"
                disabled={!canManage}
                value={String(cfg.allowedActions ?? 'screenshot,read-text,focus-window')}
                onChange={(e) =>
                  controller.updateModuleConfig(moduleId, { allowedActions: e.target.value })
                }
                className="w-full rounded border border-slate-300 px-2.5 py-1.5 font-mono"
              />
            </label>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
          <span className="text-emerald-700">{notice}</span>
          <button
            type="button"
            disabled={!canManage}
            onClick={() => {
              controller.requestApproval({
                title: isBrowser ? 'Approve Browser Worker Session Policy' : 'Approve Desktop Action Policy',
                targetType: 'tool',
                targetId: moduleId,
                summary: `Requested verification for ${moduleId} adapter policy.`,
              });
              setNotice('Queued approval request in Permissions & Approvals.');
            }}
            className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40 cursor-pointer"
          >
            Test Approval Gate
          </button>
        </div>
      </div>
    </div>
  );
}

export function PermissionsApprovalsView({ controller, state, canManage }: ExtendedViewProps) {
  const [title, setTitle] = useState('');
  const defs = useMemo(() => controller.moduleRegistry.listDefinitions(), [controller]);

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-bold text-slate-900">Permissions & Approvals</h2>
        <p className="text-xs text-slate-600">
          Operator approval queue and full permission matrix across all {defs.length} internal modules.
        </p>
      </div>

      <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3 text-xs">
        <h3 className="text-sm font-semibold text-slate-900">Approval Queue ({state.approvals.length})</h3>
        <div className="flex gap-2">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="New approval request summary..."
            className="flex-1 rounded border border-slate-300 px-2.5 py-1.5 text-xs"
          />
          <button
            type="button"
            disabled={!canManage || !title.trim()}
            onClick={() => {
              controller.requestApproval({
                title: title.trim(),
                targetType: 'agent',
                targetId: state.agents[0]?.id ?? 'platform',
                summary: 'Manual operator gate request.',
              });
              setTitle('');
            }}
            className="rounded bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40 cursor-pointer"
          >
            Queue Request
          </button>
        </div>
        {state.approvals.length === 0 ? (
          <p className="text-slate-500">No approval requests queued.</p>
        ) : (
          <div className="space-y-2">
            {state.approvals.map((apr) => (
              <div key={apr.id} className="rounded border border-slate-200 bg-slate-50 p-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-semibold text-slate-900">{apr.title}</p>
                  <p className="text-[11px] text-slate-500 font-mono">
                    {apr.targetType}:{apr.targetId} · {apr.status}
                  </p>
                </div>
                {apr.status === 'pending' ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={!canManage}
                      onClick={() => controller.resolveApproval(apr.id, 'approved')}
                      className="inline-flex items-center gap-1 rounded bg-emerald-700 px-2.5 py-1 font-semibold text-white cursor-pointer"
                    >
                      <CheckCircle2 className="h-3 w-3" /> Approve
                    </button>
                    <button
                      type="button"
                      disabled={!canManage}
                      onClick={() => controller.resolveApproval(apr.id, 'rejected')}
                      className="inline-flex items-center gap-1 rounded border border-rose-200 bg-rose-50 px-2.5 py-1 font-semibold text-rose-800 cursor-pointer"
                    >
                      <XCircle className="h-3 w-3" /> Reject
                    </button>
                  </div>
                ) : (
                  <span className="text-[11px] text-slate-500 uppercase font-semibold">{apr.status}</span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="rounded-lg border border-slate-200 bg-white overflow-x-auto">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-slate-700" />
          <h3 className="text-sm font-semibold text-slate-900">Module Permission Matrix</h3>
        </div>
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
            <tr>
              <th className="px-3 py-2">Module</th>
              <th className="px-3 py-2">Category</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2">Declared Permissions</th>
            </tr>
          </thead>
          <tbody>
            {defs.map((def) => {
              const active = state.moduleStates[def.manifest.id]?.state === 'active';
              return (
                <tr key={def.manifest.id} className="border-b border-slate-100">
                  <td className="px-3 py-2 font-medium text-slate-900">{def.manifest.name}</td>
                  <td className="px-3 py-2 text-slate-600">{def.manifest.category}</td>
                  <td className="px-3 py-2 uppercase text-[10px] font-semibold text-slate-600">
                    {active ? 'active' : 'inactive'}
                  </td>
                  <td className="px-3 py-2 font-mono text-[11px] text-slate-600">
                    {def.manifest.permissions.join(', ') || 'none'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function CoreStorageView({ controller, state, canManage }: ExtendedViewProps) {
  const [importText, setImportText] = useState('');
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const counts = [
    ['Agents', state.agents.length],
    ['Teams', state.teams.length],
    ['Workflows', state.workflows.length],
    ['Tools', state.tools.length],
    ['Knowledge Bases', state.knowledgeBases.length],
    ['Memory Entries', state.memory.length],
    ['Plans', state.plans.length],
    ['Executions', state.executions.length],
    ['Artifacts', state.artifacts.length],
    ['Evaluations', state.evaluationSuites.length],
    ['Automations', state.automations.length],
    ['Deployments', state.deployments.length],
  ] as const;

  const downloadBackup = () => {
    const json = controller.exportWorkspaceSnapshot();
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `valdevra-ai-platform-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setFeedback({ ok: true, text: 'Exported workspace snapshot (provider, MCP, and A2A secrets excluded).' });
  };

  const handleImport = () => {
    if (!canManage || !importText.trim()) return;
    const res = controller.importWorkspaceSnapshot(importText);
    setFeedback({
      ok: res.ok,
      text: res.ok ? 'Imported workspace snapshot successfully.' : res.error ?? 'Import failed.',
    });
    if (res.ok) setImportText('');
  };

  const handleLoadBackupFile = async (file: File | null) => {
    if (!file || !canManage) return;
    if (file.size > 5 * 1024 * 1024) {
      setFeedback({ ok: false, text: 'Backup file exceeds the 5 MB size limit.' });
      return;
    }
    try {
      const text = await file.text();
      const res = controller.importWorkspaceSnapshot(text);
      setFeedback({
        ok: res.ok,
        text: res.ok
          ? `Restored workspace snapshot from "${file.name}".`
          : res.error ?? 'Snapshot restore failed.',
      });
    } catch {
      setFeedback({ ok: false, text: 'Could not read the selected backup file.' });
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Database className="h-5 w-5 text-slate-800" />
          <div>
            <h2 className="text-lg font-bold text-slate-900">Agent Core & Storage</h2>
            <p className="text-xs text-slate-600">
              Scoped CMS persistence footprint, contract schema version v{state.schemaVersion}, and validated backup/restore.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={downloadBackup}
          className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
        >
          <Download className="h-3.5 w-3.5" /> Export Backup JSON
        </button>
      </div>

      {feedback ? (
        <div
          className={`rounded-md border p-3 text-xs ${
            feedback.ok
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-red-200 bg-red-50 text-red-900'
          }`}
        >
          {feedback.text}
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-6">
        {counts.map(([label, val]) => (
          <div key={label} className="rounded-lg border border-slate-200 bg-white p-3">
            <p className="text-[10px] font-medium uppercase tracking-wide text-slate-500">{label}</p>
            <p className="mt-1 text-xl font-bold tabular-nums text-slate-900">{val}</p>
          </div>
        ))}
      </div>

      <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-2 text-xs">
        <h3 className="text-sm font-semibold text-slate-900">Restore / Import Workspace Snapshot</h3>
        <p className="text-slate-500">
          Paste a previously exported JSON snapshot. Imports containing raw API keys in provider references are blocked.
        </p>
        <textarea
          rows={5}
          value={importText}
          onChange={(e) => setImportText(e.target.value)}
          placeholder='{"schemaVersion": 1, "state": { ... }}'
          className="w-full rounded border border-slate-300 p-2 font-mono text-[11px]"
        />
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0] ?? null;
              e.target.value = '';
              void handleLoadBackupFile(file);
            }}
          />
          <button
            type="button"
            disabled={!canManage}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" /> Restore from JSON File
          </button>
          <button
            type="button"
            disabled={!canManage || !importText.trim()}
            onClick={handleImport}
            className="inline-flex items-center gap-1.5 rounded bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40 cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" /> Validate & Import Snapshot
          </button>
        </div>
      </div>
    </div>
  );
}
