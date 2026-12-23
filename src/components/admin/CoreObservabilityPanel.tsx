import React, { useMemo, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  GitBranch,
  Layers,
  Radio,
  RefreshCw,
  Search,
  Trash2,
  XCircle,
} from '@/src/valdevra/iconsReact';
import type { ServiceLifetime, VwfHealthReport } from '@valdevra/core';
import type { ValdevraCoreRuntimeSummary } from '@/src/core/valdevraRuntime';

type ObservabilityTabId = 'di-graph' | 'signals' | 'traces';
type LifetimeFilter = 'all' | ServiceLifetime;

export interface CoreObservabilityPanelProps {
  summary: ValdevraCoreRuntimeSummary;
  healthReport: VwfHealthReport | null;
  healthRunning: boolean;
  recentLogsCount: number;
  onRunHealthProbe: () => Promise<void>;
  onDismissHealthProbe: () => void;
  onInvalidateQueryCache: () => void;
  onRefresh: () => void;
}

function formatSignalValuePreview(value: unknown): string {
  if (value === null) return 'null';
  if (value === undefined) return 'undefined';
  if (typeof value === 'string') return JSON.stringify(value);
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (typeof value === 'object') {
    const rec = value as Record<string, unknown>;
    if ('booted' in rec && 'revision' in rec && 'activeThemeId' in rec) {
      return `{ booted: ${String(rec.booted)}, rev: ${String(rec.revision)}, theme: ${String(rec.activeThemeId)} }`;
    }
    try {
      const raw = JSON.stringify(value);
      return raw.length > 96 ? `${raw.slice(0, 93)}...` : raw;
    } catch {
      return '[Object]';
    }
  }
  return String(value);
}

export function CoreObservabilityPanel({
  summary,
  healthReport,
  healthRunning,
  recentLogsCount,
  onRunHealthProbe,
  onDismissHealthProbe,
  onInvalidateQueryCache,
  onRefresh,
}: CoreObservabilityPanelProps) {
  const [activeTab, setActiveTab] = useState<ObservabilityTabId>('di-graph');
  const [diQuery, setDiQuery] = useState('');
  const [lifetimeFilter, setLifetimeFilter] = useState<LifetimeFilter>('all');
  const [signalQuery, setSignalQuery] = useState('');
  const [traceQuery, setTraceQuery] = useState('');
  const [expandedTraces, setExpandedTraces] = useState<Record<string, boolean>>({});

  const filteredDiNodes = useMemo(() => {
    const q = diQuery.trim().toLowerCase();
    return summary.diGraph.filter((node) => {
      if (lifetimeFilter !== 'all' && node.lifetime !== lifetimeFilter) return false;
      if (!q) return true;
      return (
        node.name.toLowerCase().includes(q) ||
        node.dependencies.some((dep) => dep.toLowerCase().includes(q))
      );
    });
  }, [summary.diGraph, diQuery, lifetimeFilter]);

  const filteredSignals = useMemo(() => {
    const q = signalQuery.trim().toLowerCase();
    return summary.telemetry.signals.filter((sig) => {
      if (!q) return true;
      return (
        sig.name.toLowerCase().includes(q) ||
        sig.kind.toLowerCase().includes(q) ||
        formatSignalValuePreview(sig.value).toLowerCase().includes(q)
      );
    });
  }, [summary.telemetry.signals, signalQuery]);

  const filteredTraces = useMemo(() => {
    const q = traceQuery.trim().toLowerCase();
    return summary.telemetry.traces.filter((trace) => {
      if (!q) return true;
      return (
        trace.rootName.toLowerCase().includes(q) ||
        trace.traceId.toLowerCase().includes(q) ||
        trace.spans.some((s) => s.name.toLowerCase().includes(q))
      );
    });
  }, [summary.telemetry.traces, traceQuery]);

  const metricCounters = useMemo(
    () => Object.entries(summary.telemetry.metrics.counters).sort(([a], [b]) => a.localeCompare(b)),
    [summary.telemetry.metrics.counters]
  );

  const toggleTrace = (traceId: string) => {
    setExpandedTraces((prev) => ({
      ...prev,
      [traceId]: !prev[traceId],
    }));
  };

  return (
    <div className="space-y-4" data-testid="core-observability-panel">
      {/* Top Action Strip */}
      <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
        <p className="text-xs text-slate-600">
          Live DI graph, reactive signals, distributed traces, and query cache telemetry for{' '}
          <span className="font-mono font-semibold text-slate-900">{summary.appName}</span>.
        </p>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Refresh Telemetry</span>
          </button>
          <button
            type="button"
            onClick={onInvalidateQueryCache}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Invalidate Query Cache</span>
          </button>
          <button
            type="button"
            onClick={() => void onRunHealthProbe()}
            disabled={healthRunning}
            className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <Activity className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{healthRunning ? 'Probing Core...' : 'Run Health Probe'}</span>
          </button>
        </div>
      </div>

      {/* 4-Up KPI Summary Strip (Single Elevation Hairline) */}
      <div className="grid grid-cols-1 min-[360px]:grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 rounded-md border border-slate-200 bg-white">
        <div className="px-4 py-2.5">
          <p className="font-mono text-base font-bold tabular-nums text-emerald-700 uppercase">
            {summary.phase}
          </p>
          <p className="text-xs text-slate-600">
            @valdevra/core v{summary.sdkVersion} · {summary.uptimeMs}ms uptime
          </p>
        </div>
        <div className="px-4 py-2.5">
          <p className="font-mono text-base font-bold tabular-nums text-slate-900">
            {summary.diGraph.length} / {summary.modulesCount}
          </p>
          <p className="text-xs text-slate-600">DI tokens · Core modules</p>
        </div>
        <div className="px-4 py-2.5">
          <p className="font-mono text-base font-bold tabular-nums text-slate-900">
            {summary.queryStats.hits} hits · {summary.queryStats.misses} miss
          </p>
          <p className="text-xs text-slate-600">
            Query cache ({summary.queryStats.entries} entries)
          </p>
        </div>
        <div className="px-4 py-2.5">
          <p className="font-mono text-base font-bold tabular-nums text-slate-900">
            {summary.telemetry.signals.length} sig · {summary.tracesCount} tr · {recentLogsCount} logs
          </p>
          <p className="text-xs text-slate-600">Signals · Traces · Structured logs</p>
        </div>
      </div>

      {/* Segmented Observability Sub-Tabs */}
      <div
        role="tablist"
        aria-label="Valdevra Core observability views"
        className="valdevra-scroll-strip flex flex-nowrap sm:flex-wrap items-center gap-1 border-b border-slate-200 pb-2"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'di-graph'}
          onClick={() => setActiveTab('di-graph')}
          className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
            activeTab === 'di-graph'
              ? 'bg-slate-900 text-white'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-950'
          }`}
        >
          <GitBranch className="h-3.5 w-3.5" aria-hidden="true" />
          <span>DI Graph ({summary.diGraph.length})</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'signals'}
          onClick={() => setActiveTab('signals')}
          className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
            activeTab === 'signals'
              ? 'bg-slate-900 text-white'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-950'
          }`}
        >
          <Radio className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Live Signals ({summary.telemetry.signals.length})</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'traces'}
          onClick={() => setActiveTab('traces')}
          className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
            activeTab === 'traces'
              ? 'bg-slate-900 text-white'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-950'
          }`}
        >
          <Activity className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Traces &amp; Metrics ({summary.tracesCount})</span>
        </button>
      </div>

      {/* Inline Health Probe Result when triggered (compact, dismissible) */}
      {healthReport ? (
        <div className="rounded-md border border-slate-200 overflow-hidden text-xs bg-white">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2">
            <div className="flex items-center gap-2 min-w-0">
              {healthReport.healthy ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" aria-hidden="true" />
              ) : (
                <XCircle className="h-4 w-4 text-red-700 shrink-0" aria-hidden="true" />
              )}
              <span className="font-semibold text-slate-900">
                Core Health Probe: {healthReport.status.toUpperCase()}
              </span>
              <span className="font-mono text-[11px] text-slate-500">
                ({Object.values(healthReport.checks).filter((c) => c.ok).length}/
                {Object.keys(healthReport.checks).length} passing · phase={healthReport.phase})
              </span>
            </div>
            <button
              type="button"
              onClick={onDismissHealthProbe}
              className="text-slate-500 hover:text-slate-900 font-medium cursor-pointer"
            >
              Dismiss
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:gap-px bg-slate-100">
            {Object.entries(healthReport.checks).map(([checkName, check]) => (
              <div
                key={checkName}
                className="flex items-center justify-between gap-3 px-4 py-2 bg-white min-h-[34px]"
              >
                <div className="min-w-0 truncate">
                  <span className="font-mono text-[11px] font-semibold text-slate-900">
                    {checkName}
                  </span>
                  {check.detail ? (
                    <span className="ml-2 text-slate-500">{check.detail}</span>
                  ) : null}
                </div>
                <div className="shrink-0 font-mono text-[11px] tabular-nums">
                  <span
                    className={`font-semibold uppercase ${
                      check.ok ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    {check.ok ? 'pass' : 'fail'}
                  </span>
                  <span className="ml-2 text-slate-400">{check.latencyMs.toFixed(1)}ms</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* TAB 1: DI GRAPH, EXTENSION POINTS & CAPABILITIES */}
      {activeTab === 'di-graph' ? (
        <div className="space-y-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            <div className="relative w-full sm:flex-1 sm:min-w-[200px] sm:max-w-sm">
              <Search
                className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Filter DI services"
                value={diQuery}
                onChange={(e) => setDiQuery(e.target.value)}
                placeholder="Search service token or dependency..."
                className="w-full rounded-md border border-slate-300 bg-white pl-8 pr-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
              />
            </div>
            <div className="valdevra-scroll-strip flex flex-nowrap items-center gap-1 rounded-md border border-slate-200 bg-slate-50 p-0.5 text-xs max-w-full">
              {(['all', 'singleton', 'scoped', 'transient'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setLifetimeFilter(mode)}
                  className={`shrink-0 whitespace-nowrap rounded px-2.5 py-1 capitalize cursor-pointer ${
                    lifetimeFilter === mode
                      ? 'bg-white font-semibold text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-md border border-slate-200 overflow-hidden bg-white">
            <div className="border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-900">
              Registered Dependency Injection Tokens ({filteredDiNodes.length})
            </div>
            {filteredDiNodes.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 space-y-2">
                <p>No DI tokens match the current filter.</p>
                <button
                  type="button"
                  onClick={() => {
                    setDiQuery('');
                    setLifetimeFilter('all');
                  }}
                  className="text-slate-900 font-semibold underline underline-offset-2 cursor-pointer"
                >
                  Reset DI filters
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="px-4 py-1.5 font-semibold">Service Token</th>
                      <th className="px-4 py-1.5 font-semibold">Lifetime</th>
                      <th className="px-4 py-1.5 font-semibold">Dependencies</th>
                      <th className="px-4 py-1.5 font-semibold text-right">Resolved</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredDiNodes.map((node) => (
                      <tr key={node.name} className="hover:bg-slate-50/70">
                        <td className="px-4 py-2 font-mono text-[11px] font-semibold text-slate-900">
                          {node.name}
                        </td>
                        <td className="px-4 py-2 font-mono text-[11px] text-slate-600">
                          {node.lifetime}
                        </td>
                        <td className="px-4 py-2 font-mono text-[11px] text-slate-500">
                          {node.dependencies.length > 0 ? node.dependencies.join(', ') : '—'}
                        </td>
                        <td className="px-4 py-2 text-right font-mono text-[11px] tabular-nums text-slate-900">
                          {node.resolvedCount}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-md border border-slate-200 overflow-hidden bg-white">
              <div className="border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                <Layers className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
                <span>Extension Points ({summary.extensionPoints.length})</span>
              </div>
              <div className="divide-y divide-slate-100 text-xs">
                {summary.extensionPoints.map((ep) => (
                  <div key={ep.id} className="flex items-start justify-between gap-3 px-4 py-2.5">
                    <div className="min-w-0">
                      <p className="font-mono text-[11px] font-semibold text-slate-900">{ep.id}</p>
                      {ep.description ? (
                        <p className="text-slate-500 truncate">{ep.description}</p>
                      ) : null}
                    </div>
                    <span className="font-mono text-[11px] tabular-nums text-slate-900 shrink-0">
                      {ep.contributionsCount} contrib
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-md border border-slate-200 overflow-hidden bg-white">
              <div className="border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-900">
                Core Capabilities ({summary.capabilities.length})
              </div>
              <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 text-xs">
                {summary.capabilities.map((cap) => (
                  <div key={cap.id} className="flex items-center justify-between gap-3 px-4 py-2">
                    <span className="font-mono text-[11px] font-semibold text-slate-900 truncate">
                      {cap.id}
                    </span>
                    <span className="font-mono text-[11px] text-slate-500 shrink-0">
                      {cap.provider ?? 'core'}
                      {cap.version ? ` · v${cap.version}` : ''}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* TAB 2: REACTIVE SIGNALS INSPECTOR */}
      {activeTab === 'signals' ? (
        <div className="space-y-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            <div className="relative w-full sm:flex-1 sm:min-w-[200px] sm:max-w-sm">
              <Search
                className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Filter signals"
                value={signalQuery}
                onChange={(e) => setSignalQuery(e.target.value)}
                placeholder="Search signal name, kind, or value..."
                className="w-full rounded-md border border-slate-300 bg-white pl-8 pr-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
              />
            </div>
            <p className="text-[11px] font-mono text-slate-500">
              Snapshot captured at rev{' '}
              {String(
                summary.telemetry.signals.find((s) => s.name === 'cms.revision')?.value ?? '—'
              )}
            </p>
          </div>

          <div className="rounded-md border border-slate-200 overflow-hidden bg-white">
            <div className="border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-900">
              Reactive Core Signals ({filteredSignals.length})
            </div>
            {filteredSignals.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 space-y-2">
                <p>No signals match your search query.</p>
                <button
                  type="button"
                  onClick={() => setSignalQuery('')}
                  className="text-slate-900 font-semibold underline underline-offset-2 cursor-pointer"
                >
                  Clear signal filter
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="px-4 py-2 font-semibold">Signal Name</th>
                      <th className="px-4 py-2 font-semibold">Kind</th>
                      <th className="px-4 py-2 font-semibold text-right">Subscribers</th>
                      <th className="px-4 py-2 font-semibold text-right">Updates</th>
                      <th className="px-4 py-2 font-semibold">Current Value</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredSignals.map((sig) => (
                      <tr key={sig.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-2.5 font-mono text-[11px] font-semibold text-slate-900">
                          {sig.name}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-[11px] text-slate-600">
                          {sig.kind}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-[11px] tabular-nums text-slate-700">
                          {sig.subscribers}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-[11px] tabular-nums text-slate-900">
                          {sig.updates}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-[11px] text-slate-600 max-w-md truncate">
                          {formatSignalValuePreview(sig.value)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : null}

      {/* TAB 3: DISTRIBUTED TRACES & METRICS */}
      {activeTab === 'traces' ? (
        <div className="space-y-4">
          {/* Counters & Latency Histograms */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-md border border-slate-200 overflow-hidden bg-white">
              <div className="border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-900">
                Latency Histograms ({summary.telemetry.metrics.histograms.length})
              </div>
              {summary.telemetry.metrics.histograms.length === 0 ? (
                <p className="p-4 text-xs text-slate-500">No latency samples recorded yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="px-4 py-2 font-semibold">Operation</th>
                        <th className="px-4 py-2 font-semibold text-right">Count</th>
                        <th className="px-4 py-2 font-semibold text-right">p50</th>
                        <th className="px-4 py-2 font-semibold text-right">p95</th>
                        <th className="px-4 py-2 font-semibold text-right">p99</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono text-[11px] tabular-nums">
                      {summary.telemetry.metrics.histograms.map((hist) => (
                        <tr key={hist.key}>
                          <td className="px-4 py-2 font-semibold text-slate-900">{hist.key}</td>
                          <td className="px-4 py-2 text-right text-slate-600">{hist.count}</td>
                          <td className="px-4 py-2 text-right text-slate-900">{hist.p50Ms}ms</td>
                          <td className="px-4 py-2 text-right text-slate-900">{hist.p95Ms}ms</td>
                          <td className="px-4 py-2 text-right text-slate-900">{hist.p99Ms}ms</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="rounded-md border border-slate-200 overflow-hidden bg-white">
              <div className="border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-900">
                Runtime Counters ({metricCounters.length})
              </div>
              {metricCounters.length === 0 ? (
                <p className="p-4 text-xs text-slate-500">No metric counters incremented yet.</p>
              ) : (
                <div className="divide-y divide-slate-100 text-xs">
                  {metricCounters.map(([key, val]) => (
                    <div key={key} className="flex items-center justify-between px-4 py-2">
                      <span className="font-mono text-[11px] text-slate-800">{key}</span>
                      <span className="font-mono text-[11px] font-bold tabular-nums text-slate-900">
                        {val}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Trace Search & Waterfall List */}
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            <div className="relative w-full sm:flex-1 sm:min-w-[200px] sm:max-w-sm">
              <Search
                className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Filter traces"
                value={traceQuery}
                onChange={(e) => setTraceQuery(e.target.value)}
                placeholder="Search trace name, span, or traceId..."
                className="w-full rounded-md border border-slate-300 bg-white pl-8 pr-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
              />
            </div>
          </div>

          <div className="rounded-md border border-slate-200 overflow-hidden bg-white">
            <div className="border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-900">
              Recorded Trace Waterfalls ({filteredTraces.length})
            </div>
            {filteredTraces.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 space-y-2">
                <p>No trace records match your filter.</p>
                {traceQuery ? (
                  <button
                    type="button"
                    onClick={() => setTraceQuery('')}
                    className="text-slate-900 font-semibold underline underline-offset-2 cursor-pointer"
                  >
                    Clear trace filter
                  </button>
                ) : null}
              </div>
            ) : (
              <div className="divide-y divide-slate-200 text-xs">
                {filteredTraces.map((trace) => {
                  const isOpen = Boolean(expandedTraces[trace.traceId]);
                  const safeTotal = Math.max(trace.totalDurationMs, 0.1);
                  return (
                    <div key={trace.traceId}>
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() => toggleTrace(trace.traceId)}
                        className="w-full flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-left hover:bg-slate-50 cursor-pointer"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {isOpen ? (
                            <ChevronDown className="h-3.5 w-3.5 text-slate-500 shrink-0" aria-hidden="true" />
                          ) : (
                            <ChevronRight className="h-3.5 w-3.5 text-slate-500 shrink-0" aria-hidden="true" />
                          )}
                          <span className="font-mono text-[11px] font-semibold text-slate-900">
                            {trace.rootName}
                          </span>
                          <span className="font-mono text-[10px] text-slate-400 truncate max-w-[200px]">
                            {trace.traceId}
                          </span>
                        </div>
                        <div className="flex items-center gap-3 font-mono text-[11px] tabular-nums shrink-0">
                          <span className="text-slate-500">{trace.spans.length} spans</span>
                          <span
                            className={`font-semibold uppercase ${
                              trace.status === 'ok' ? 'text-emerald-700' : 'text-red-700'
                            }`}
                          >
                            {trace.status}
                          </span>
                          <span className="font-semibold text-slate-900">
                            {trace.totalDurationMs.toFixed(2)}ms
                          </span>
                        </div>
                      </button>

                      {isOpen ? (
                        <div className="border-t border-slate-100 bg-slate-50/70 px-4 py-3 space-y-2">
                          <p className="font-mono text-[10px] text-slate-500 break-all">
                            traceparent: {trace.traceparent} · started {trace.startedAt}
                          </p>
                          <div className="space-y-1.5">
                            {trace.spans.map((span) => {
                              const leftPct = Math.min(95, (span.startOffsetMs / safeTotal) * 100);
                              const widthPct = Math.max(2, Math.min(100 - leftPct, (span.durationMs / safeTotal) * 100));
                              return (
                                <div
                                  key={span.spanId}
                                  className="flex min-w-0 items-center gap-2 rounded border border-slate-200 bg-white px-2.5 py-1.5"
                                >
                                  <div className="min-w-0 flex-1 font-mono text-[11px] text-slate-800 truncate">
                                    {span.parentSpanId ? '↳ ' : ''}
                                    {span.name}
                                  </div>
                                  <div className="hidden sm:block sm:w-40 md:w-56 shrink-0 h-2 rounded-sm bg-slate-100 relative overflow-hidden">
                                    <div
                                      className={`absolute top-0 bottom-0 rounded-sm ${
                                        span.status === 'ok' ? 'bg-slate-800' : 'bg-red-600'
                                      }`}
                                      style={{
                                        left: `${leftPct}%`,
                                        width: `${widthPct}%`,
                                      }}
                                    />
                                  </div>
                                  <div className="shrink-0 sm:w-16 text-right font-mono text-[11px] tabular-nums text-slate-700">
                                    {span.durationMs.toFixed(2)}ms
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
