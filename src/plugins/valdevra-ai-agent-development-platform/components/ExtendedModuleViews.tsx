import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Database,
  Download,
  Globe,
  ListChecks,
  Monitor,
  Play,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  XCircle,
} from '@/src/valdevra/iconsReact';
import type { AiPlatformState, ExecutionPlan, PlanTask } from '../core/contracts';
import type { AiPlatformController } from '../core/platformController';
import { computeExecutionMetrics } from '../core/runtimeEngine';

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
  const [newTaskDepId, setNewTaskDepId] = useState<string>('__prev__');
  const [statusFilter, setStatusFilter] = useState<'all' | PlanTask['status']>('all');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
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
    const dependsOn =
      newTaskDepId === '__none__'
        ? []
        : newTaskDepId === '__prev__'
          ? prevTask
            ? [prevTask.id]
            : []
          : activePlan.tasks.some((t) => t.id === newTaskDepId)
            ? [newTaskDepId]
            : [];
    controller.addPlanTask(
      activePlan.id,
      newTaskTitle.trim(),
      dependsOn,
      state.agents[0]?.id
    );
    setNewTaskTitle('');
  };

  const exportPlanJson = () => {
    if (!activePlan) return;
    const blob = new Blob([JSON.stringify(activePlan, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const slug = activePlan.goal.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'plan';
    a.download = `${slug}.plan.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const totalTasks = activePlan?.tasks.length ?? 0;
  const completedTasks = activePlan?.tasks.filter((t) => t.status === 'completed').length ?? 0;
  const blockedTasks = activePlan?.tasks.filter((t) => t.status === 'blocked').length ?? 0;
  const progressPct = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;
  const visibleTasks = activePlan
    ? activePlan.tasks.filter((t) => statusFilter === 'all' || t.status === statusFilter)
    : [];
  const taskIndexMap = new Map(activePlan?.tasks.map((t, i) => [t.id, i + 1]) ?? []);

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
              const pct = p.tasks.length > 0 ? Math.round((done / p.tasks.length) * 100) : 0;
              const isSelected = activePlan?.id === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setSelectedPlanId(p.id);
                    setEditingNoteId(null);
                  }}
                  className={`w-full rounded-md border p-3 text-left text-xs cursor-pointer space-y-1.5 ${
                    isSelected
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  <p className="font-semibold line-clamp-2">{p.goal}</p>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className={isSelected ? 'text-slate-300' : 'text-slate-500'}>
                      {done}/{p.tasks.length} tasks done
                    </span>
                    <span className={`font-mono font-semibold ${isSelected ? 'text-emerald-300' : 'text-slate-600'}`}>
                      {pct}%
                    </span>
                  </div>
                  <div className={`h-1.5 w-full rounded-full overflow-hidden ${isSelected ? 'bg-slate-700' : 'bg-slate-100'}`}>
                    <div
                      className={`h-full rounded-full ${isSelected ? 'bg-emerald-400' : 'bg-slate-800'}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>

          {activePlan ? (
            <div className="lg:col-span-8 rounded-lg border border-slate-200 bg-white p-4 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-slate-900">{activePlan.goal}</h3>
                  <p className="text-[11px] text-slate-500">
                    DAG Check:{' '}
                    {detectPlanCycle(activePlan) ? (
                      <span className="font-semibold text-red-700">Cycle detected</span>
                    ) : (
                      <span className="font-semibold text-emerald-700">Valid acyclic graph</span>
                    )}
                    {' · '}
                    <span className="tabular-nums">{progressPct}% complete</span>
                    {blockedTasks > 0 ? (
                      <span className="ml-1.5 font-semibold text-rose-700">· {blockedTasks} blocked</span>
                    ) : null}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Filter plan tasks by status"
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
                    className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                  >
                    <option value="all">All ({totalTasks})</option>
                    <option value="pending">Pending</option>
                    <option value="in_progress">In Progress</option>
                    <option value="completed">Completed</option>
                    <option value="blocked">Blocked</option>
                  </select>
                  <button
                    type="button"
                    onClick={exportPlanJson}
                    className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 cursor-pointer"
                  >
                    <Download className="h-3 w-3" /> Export
                  </button>
                  <button
                    type="button"
                    disabled={!canManage}
                    onClick={() => controller.deletePlan(activePlan.id)}
                    className="inline-flex items-center gap-1 rounded border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-800 cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" /> Delete Plan
                  </button>
                </div>
              </div>

              <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden" aria-label={`Plan progress ${progressPct}%`}>
                <div
                  className="h-full rounded-full bg-emerald-600 transition-all"
                  style={{ width: `${progressPct}%` }}
                />
              </div>

              <div className="space-y-2">
                {visibleTasks.length === 0 ? (
                  <p className="rounded-md border border-slate-200 bg-slate-50 p-4 text-center text-xs text-slate-500">
                    No tasks match the selected status filter.
                  </p>
                ) : (
                  visibleTasks.map((task) => {
                    const stepNum = taskIndexMap.get(task.id) ?? 0;
                    const isEditingNote = editingNoteId === task.id;
                    return (
                      <div key={task.id} className="rounded-md border border-slate-200 bg-slate-50/70 p-3 text-xs space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="font-semibold text-slate-900 flex items-center gap-2">
                            <span className="font-mono text-[10px] text-slate-400">#{stepNum}</span>
                            <span>{task.title}</span>
                          </p>
                          <div className="flex items-center gap-2">
                            <select
                              aria-label={`Status for task ${task.title}`}
                              disabled={!canManage}
                              value={task.status}
                              onChange={(e) =>
                                controller.updatePlanTask(activePlan.id, task.id, {
                                  status: e.target.value as PlanTask['status'],
                                })
                              }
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
                              <option value="pending">Pending</option>
                              <option value="in_progress">In Progress</option>
                              <option value="completed">Completed</option>
                              <option value="blocked">Blocked</option>
                            </select>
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
                        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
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
                            <span className="font-mono">
                              Depends on: {task.dependsOn.map((id) => `#${taskIndexMap.get(id) ?? '?'}`).join(', ')}
                            </span>
                          ) : null}
                          {canManage && !isEditingNote ? (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingNoteId(task.id);
                                setNoteDraft(task.decisionNote ?? '');
                              }}
                              className="text-slate-600 underline hover:text-slate-900 cursor-pointer"
                            >
                              {task.decisionNote ? 'Edit note' : 'Add decision note'}
                            </button>
                          ) : null}
                        </div>
                        {isEditingNote ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="text"
                              value={noteDraft}
                              onChange={(e) => setNoteDraft(e.target.value)}
                              placeholder="Record decision or replanning rationale..."
                              className="flex-1 min-w-[180px] rounded border border-slate-300 bg-white px-2 py-1 text-[11px]"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                controller.updatePlanTask(activePlan.id, task.id, {
                                  decisionNote: noteDraft.trim() || undefined,
                                });
                                setEditingNoteId(null);
                              }}
                              className="rounded bg-slate-900 px-2 py-1 text-[11px] font-semibold text-white cursor-pointer"
                            >
                              Save Note
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingNoteId(null)}
                              className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-700 cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : task.decisionNote ? (
                          <p className="rounded border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] text-slate-600">
                            <span className="font-semibold text-slate-700">Note:</span> {task.decisionNote}
                          </p>
                        ) : null}
                      </div>
                    );
                  })
                )}
              </div>

              <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
                <input
                  type="text"
                  value={newTaskTitle}
                  onChange={(e) => setNewTaskTitle(e.target.value)}
                  placeholder="Append task step..."
                  className="flex-1 min-w-[180px] rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                />
                <select
                  aria-label="New task dependency"
                  value={newTaskDepId}
                  onChange={(e) => setNewTaskDepId(e.target.value)}
                  className="rounded border border-slate-300 bg-white px-2 py-1.5 text-xs"
                >
                  <option value="__prev__">After previous step</option>
                  <option value="__none__">No dependency (parallel)</option>
                  {activePlan.tasks.map((t, i) => (
                    <option key={t.id} value={t.id}>
                      After #{i + 1}: {t.title.slice(0, 24)}
                    </option>
                  ))}
                </select>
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
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(state.executions[0]?.id ?? null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const metrics = useMemo(() => computeExecutionMetrics(state.executions), [state.executions]);

  const copyText = (key: string, text: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(text).then(() => {
        setCopiedKey(key);
        window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1500);
      });
    }
  };

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return state.executions.filter((e) => {
      if (filterState !== 'all' && e.state !== filterState) return false;
      if (filterType !== 'all' && e.targetType !== filterType) return false;
      if (q) {
        const hay = `${e.targetName} ${e.traceId} ${e.input} ${e.output ?? ''} ${e.error ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [state.executions, filterState, filterType, searchQuery]);

  const exportExecutions = () => {
    const blob = new Blob(
      [JSON.stringify({ exportedAt: new Date().toISOString(), count: filtered.length, executions: filtered }, null, 2)],
      { type: 'application/json;charset=utf-8' }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `valdevra-ai-executions-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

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
          <div className="relative">
            <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search runs..."
              aria-label="Search executions"
              className="rounded border border-slate-300 bg-white pl-7 pr-2.5 py-1.5 text-xs"
            />
          </div>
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
          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={exportExecutions}
            className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 disabled:opacity-40 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" /> Export
          </button>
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

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <p className="text-[10px] font-medium uppercase tracking-wide text-slate-500">Total Runs</p>
          <p className="mt-0.5 text-lg font-bold tabular-nums text-slate-900">{metrics.total}</p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <p className="text-[10px] font-medium uppercase tracking-wide text-slate-500">Completed</p>
          <p className="mt-0.5 text-lg font-bold tabular-nums text-emerald-700">{metrics.completed}</p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <p className="text-[10px] font-medium uppercase tracking-wide text-slate-500">Failed / Timeout</p>
          <p className="mt-0.5 text-lg font-bold tabular-nums text-rose-700">{metrics.failed}</p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <p className="text-[10px] font-medium uppercase tracking-wide text-slate-500">Waiting Approval</p>
          <p className="mt-0.5 text-lg font-bold tabular-nums text-amber-700">{metrics.waiting}</p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-3 col-span-2 sm:col-span-1">
          <p className="text-[10px] font-medium uppercase tracking-wide text-slate-500">Avg Duration</p>
          <p className="mt-0.5 text-lg font-bold tabular-nums text-slate-900">{metrics.avgLatencyMs}ms</p>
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
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-[11px] text-slate-600">
                        Trace ID: <strong className="text-slate-900">{run.traceId}</strong>
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => copyText(`trace:${run.id}`, run.traceId)}
                          className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          <Copy className="h-3 w-3" />
                          {copiedKey === `trace:${run.id}` ? 'Copied Trace' : 'Copy Trace'}
                        </button>
                        <button
                          type="button"
                          onClick={() => copyText(`out:${run.id}`, run.output ?? run.error ?? '')}
                          disabled={!run.output && !run.error}
                          className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                        >
                          <Copy className="h-3 w-3" />
                          {copiedKey === `out:${run.id}` ? 'Copied Output' : 'Copy Output'}
                        </button>
                      </div>
                    </div>
                    {run.input ? (
                      <div className="rounded border border-slate-200 bg-white p-2.5 space-y-0.5">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Input</p>
                        <p className="whitespace-pre-wrap break-words text-[11px] text-slate-700">{run.input}</p>
                      </div>
                    ) : null}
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
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!canManage}
              onClick={() => {
                if (isBrowser) {
                  controller.updateModuleConfig(moduleId, {
                    requireOriginAllowlist: true,
                    originAllowlist: 'localhost,127.0.0.1',
                    maxSessionMinutes: 10,
                  });
                } else {
                  controller.updateModuleConfig(moduleId, {
                    alwaysRequireApproval: true,
                    allowedActions: 'screenshot,read-text,focus-window',
                  });
                }
                setNotice('Reset policy configuration to safe defaults.');
              }}
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
            >
              Reset Defaults
            </button>
            <button
              type="button"
              onClick={() => {
                const policy = isBrowser
                  ? {
                      adapter: moduleId,
                      status: 'environment-limited',
                      requireOriginAllowlist: Boolean(cfg.requireOriginAllowlist ?? true),
                      originAllowlist: String(cfg.originAllowlist ?? 'localhost,127.0.0.1')
                        .split(',')
                        .map((s) => s.trim())
                        .filter(Boolean),
                      maxSessionMinutes: Number(cfg.maxSessionMinutes ?? 10),
                    }
                  : {
                      adapter: moduleId,
                      status: 'environment-limited',
                      alwaysRequireApproval: Boolean(cfg.alwaysRequireApproval ?? true),
                      allowedActions: String(cfg.allowedActions ?? 'screenshot,read-text,focus-window')
                        .split(',')
                        .map((s) => s.trim())
                        .filter(Boolean),
                    };
                if (typeof navigator !== 'undefined' && navigator.clipboard) {
                  void navigator.clipboard
                    .writeText(JSON.stringify(policy, null, 2))
                    .then(() => setNotice('Copied adapter policy JSON to clipboard.'));
                }
              }}
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Copy className="h-3.5 w-3.5" /> Copy Policy JSON
            </button>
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
    </div>
  );
}

export function PermissionsApprovalsView({ controller, state, canManage }: ExtendedViewProps) {
  const [title, setTitle] = useState('');
  const [approvalFilter, setApprovalFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [matrixQuery, setMatrixQuery] = useState('');
  const [onlyActive, setOnlyActive] = useState(false);
  const defs = useMemo(() => controller.moduleRegistry.listDefinitions(), [controller]);

  const pendingCount = state.approvals.filter((a) => a.status === 'pending').length;
  const approvedCount = state.approvals.filter((a) => a.status === 'approved').length;
  const rejectedCount = state.approvals.filter((a) => a.status === 'rejected').length;

  const visibleApprovals = state.approvals.filter((a) => approvalFilter === 'all' || a.status === approvalFilter);
  const visibleDefs = defs.filter((def) => {
    const active = state.moduleStates[def.manifest.id]?.state === 'active';
    if (onlyActive && !active) return false;
    const q = matrixQuery.trim().toLowerCase();
    return (
      !q ||
      def.manifest.name.toLowerCase().includes(q) ||
      def.manifest.category.toLowerCase().includes(q) ||
      def.manifest.permissions.some((p) => p.toLowerCase().includes(q))
    );
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Permissions & Approvals</h2>
          <p className="text-xs text-slate-600">
            Operator approval queue and full permission matrix across all {defs.length} internal modules.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
          <span className="rounded border border-amber-200 bg-amber-50 px-2 py-1 text-amber-800">{pendingCount} pending</span>
          <span className="rounded border border-emerald-200 bg-emerald-50 px-2 py-1 text-emerald-800">{approvedCount} approved</span>
          <span className="rounded border border-rose-200 bg-rose-50 px-2 py-1 text-rose-800">{rejectedCount} rejected</span>
        </div>
      </div>

      <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900">Approval Queue ({visibleApprovals.length})</h3>
          <select
            aria-label="Filter approval requests by status"
            value={approvalFilter}
            onChange={(e) => setApprovalFilter(e.target.value as typeof approvalFilter)}
            className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs"
          >
            <option value="all">All statuses</option>
            <option value="pending">Pending</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
          </select>
        </div>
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
        {visibleApprovals.length === 0 ? (
          <p className="text-slate-500">No approval requests match the selected status.</p>
        ) : (
          <div className="space-y-2">
            {visibleApprovals.map((apr) => (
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
        <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-slate-700" />
            <h3 className="text-sm font-semibold text-slate-900">Module Permission Matrix ({visibleDefs.length}/{defs.length})</h3>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={matrixQuery}
                onChange={(e) => setMatrixQuery(e.target.value)}
                placeholder="Filter module or permission..."
                aria-label="Filter module permission matrix"
                className="rounded border border-slate-300 bg-white pl-7 pr-2.5 py-1 text-xs"
              />
            </div>
            <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-700">
              <input
                type="checkbox"
                checked={onlyActive}
                onChange={(e) => setOnlyActive(e.target.checked)}
              />
              <span>Active only</span>
            </label>
          </div>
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
            {visibleDefs.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-3 py-6 text-center text-slate-500">
                  No modules match the current filter.
                </td>
              </tr>
            ) : (
              visibleDefs.map((def) => {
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
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function CoreStorageView({ controller, state, canManage }: ExtendedViewProps) {
  const [importText, setImportText] = useState('');
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [copiedBackup, setCopiedBackup] = useState(false);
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

  const totalRecords = counts.reduce((sum, [, v]) => sum + v, 0);
  const snapshotSizeKb = useMemo(() => {
    try {
      const json = controller.exportWorkspaceSnapshot();
      const bytes = new TextEncoder().encode(json).length;
      return (bytes / 1024).toFixed(1);
    } catch {
      return '—';
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [controller, state]);

  const copyBackupJson = () => {
    const json = controller.exportWorkspaceSnapshot();
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(json).then(() => {
        setCopiedBackup(true);
        setFeedback({ ok: true, text: 'Copied sanitized workspace snapshot JSON to clipboard.' });
        window.setTimeout(() => setCopiedBackup(false), 1500);
      });
    }
  };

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
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-[11px] text-slate-700">
            {totalRecords} records · {snapshotSizeKb} KB
          </span>
          <button
            type="button"
            onClick={copyBackupJson}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Copy className="h-3.5 w-3.5" /> {copiedBackup ? 'Copied JSON' : 'Copy JSON'}
          </button>
          <button
            type="button"
            onClick={downloadBackup}
            className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" /> Export Backup JSON
          </button>
        </div>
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
