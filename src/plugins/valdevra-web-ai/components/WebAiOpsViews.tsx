import React, { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Cpu,
  FlaskConical,
  Link2,
  ShieldCheck,
} from '@/src/valdevra/iconsReact';
import type { WebAiOverviewSnapshot } from '../core/contracts';
import type { WebAiController } from '../core/webAiController';
import type { WebAiSettings } from '../settings';

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GiB`;
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MiB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
  return `${bytes} B`;
}

export function TestingAndDebuggingView({
  controller,
}: {
  controller: WebAiController;
}) {
  const [running, setRunning] = useState(false);
  const [errorInput, setErrorInput] = useState('TypeError: Cannot read properties of undefined (reading manifest)');
  const [diagnosis, setDiagnosis] = useState<ReturnType<WebAiController['diagnoseError']> | null>(null);
  const results = controller.getLastSelfTestResults();

  const handleRunTests = async () => {
    setRunning(true);
    try {
      await controller.runSelfTestDiagnostics();
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <FlaskConical className="h-4 w-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
              Automated Subsystem Self-Tests
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Runs real executable checks across the Compute Engine, no-WebGPU guard, tokenizer, secret redactor, reuse engine, and security scanner.
            </p>
          </div>
          <button
            type="button"
            disabled={running}
            onClick={() => void handleRunTests()}
            className="rounded-lg bg-slate-900 dark:bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white disabled:opacity-60 cursor-pointer"
          >
            {running ? 'Running…' : 'Run Self-Tests'}
          </button>
        </div>

        {results.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            No self-test run yet in this session. Click Run Self-Tests to verify live behavior.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
            {results.map((r) => (
              <div
                key={r.id}
                className="rounded-lg border border-slate-100 dark:border-slate-800 p-3 flex items-start justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="font-medium text-slate-900 dark:text-slate-100">{r.suite}</p>
                  <p className="text-slate-500 dark:text-slate-400">{r.detail}</p>
                </div>
                <div className="text-right shrink-0">
                  <span
                    className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-medium ${
                      r.status === 'verified'
                        ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20'
                        : 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20'
                    }`}
                  >
                    {r.status === 'verified' ? (
                      <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                    ) : (
                      <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                    )}
                    {r.status}
                  </span>
                  <p className="font-mono text-[10px] text-slate-400 mt-1">{r.durationMs}ms</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div>
          <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Root-Cause Debugging Assistant</h4>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Secrets are automatically redacted before analysis. Issues are never marked fixed until automated validation succeeds.
          </p>
        </div>
        <textarea
          rows={3}
          value={errorInput}
          onChange={(e) => setErrorInput(e.target.value)}
          placeholder="Paste an error message or stack trace..."
          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 text-xs font-mono text-slate-900 dark:text-slate-100"
        />
        <button
          type="button"
          onClick={() => setDiagnosis(controller.diagnoseError(errorInput))}
          className="rounded-lg bg-slate-900 dark:bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white cursor-pointer"
        >
          Diagnose Error
        </button>

        {diagnosis && (
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 space-y-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded border border-indigo-500/20 bg-indigo-500/10 px-2 py-0.5 text-[11px] font-medium text-indigo-700 dark:text-indigo-300">
                {diagnosis.category}
              </span>
              <span className="rounded border border-amber-500/20 bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                verifiedFixed: false
              </span>
              {diagnosis.redactedSecretsCount > 0 && (
                <span className="text-[11px] text-amber-700 dark:text-amber-300">
                  Redacted {diagnosis.redactedSecretsCount} secret(s)
                </span>
              )}
            </div>
            <p className="font-medium text-slate-900 dark:text-slate-100">{diagnosis.rootCause}</p>
            <ul className="list-disc pl-4 space-y-1 text-slate-600 dark:text-slate-300">
              {diagnosis.proposedChecks.map((chk) => (
                <li key={chk}>{chk}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}

export function IntegrationsView({
  snap,
  controller,
}: {
  snap: WebAiOverviewSnapshot;
  controller: WebAiController;
}) {
  const [endpointUrl, setEndpointUrl] = useState('http://127.0.0.1:11434');
  const [kind, setKind] = useState<'ollama' | 'openai'>('ollama');
  const [probing, setProbing] = useState(false);
  const [probeResult, setProbeResult] = useState<{ reachable: boolean; message: string; latencyMs: number; endpoint: string } | null>(null);

  const [modelId, setModelId] = useState('');
  const [modelName, setModelName] = useState('');
  const [regFeedback, setRegFeedback] = useState<string | null>(null);

  const ecosystemAdapters = snap.globalRegistry.filter((r) =>
    [
      'valdevra-packages-registry',
      'valdevra-ai-software-engineering',
      'valdevra-ai-agent-development-platform',
      'valdevra-multi-database',
      'valdevra-db-postgres',
      'valdevra-db-firestore',
    ].includes(r.id)
  );

  const handleProbe = async () => {
    setProbing(true);
    try {
      setProbeResult(await controller.probeLocalModelEndpoint(endpointUrl, kind));
    } finally {
      setProbing(false);
    }
  };

  const handleRegister = () => {
    try {
      const rec = controller.registerLocalModelProfile({
        id: modelId || `local-${kind}-${Date.now().toString(36)}`,
        name: modelName || `Local ${kind === 'ollama' ? 'Ollama' : 'OpenAI-Compat'} Profile`,
        kind: kind === 'ollama' ? 'local-loopback-ollama' : 'local-loopback-openai',
        endpointUrl,
      });
      setModelId('');
      setModelName('');
      setRegFeedback(`Registered loopback model profile "${rec.id}" (${rec.endpointUrl}).`);
    } catch (err) {
      setRegFeedback(err instanceof Error ? err.message : 'Unable to register loopback profile.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex items-center gap-2">
          <Link2 className="h-4 w-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
          <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Loopback Local Inference Server Probe (SSRF-Guarded)
          </h4>
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Restricted strictly to <span className="font-mono">127.0.0.1</span>, <span className="font-mono">localhost</span>, or <span className="font-mono">[::1]</span> without embedded credentials.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
          <input
            type="text"
            value={endpointUrl}
            onChange={(e) => setEndpointUrl(e.target.value)}
            placeholder="http://127.0.0.1:11434"
            className="sm:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs font-mono text-slate-900 dark:text-slate-100"
          />
          <select
            aria-label="Server protocol"
            value={kind}
            onChange={(e) => setKind(e.target.value as 'ollama' | 'openai')}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
          >
            <option value="ollama">Ollama (/api/tags)</option>
            <option value="openai">OpenAI-Compat (/models)</option>
          </select>
          <button
            type="button"
            disabled={probing}
            onClick={() => void handleProbe()}
            className="rounded-lg bg-slate-900 dark:bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-60 cursor-pointer"
          >
            {probing ? 'Probing…' : 'Probe Loopback'}
          </button>
        </div>
        {probeResult && (
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-700 dark:text-slate-200">
            <strong>{probeResult.reachable ? 'Reachable' : 'Unreachable'}</strong> · {probeResult.message} ({probeResult.latencyMs}ms)
          </div>
        )}

        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input
            type="text"
            value={modelId}
            onChange={(e) => setModelId(e.target.value)}
            placeholder="Custom profile ID (optional)"
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs font-mono text-slate-900 dark:text-slate-100"
          />
          <input
            type="text"
            value={modelName}
            onChange={(e) => setModelName(e.target.value)}
            placeholder="Display name (optional)"
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100"
          />
          <button
            type="button"
            onClick={handleRegister}
            className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-100 cursor-pointer"
          >
            Register Local Profile
          </button>
        </div>
        {regFeedback && (
          <p className={`text-xs ${/Blocked|Invalid|not permitted|Only http|Unable/i.test(regFeedback) ? 'text-rose-700 dark:text-rose-300' : 'text-emerald-700 dark:text-emerald-300'}`}>
            {regFeedback}
          </p>
        )}
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Verified Ecosystem Public-Contract Integrations (Zero Private Coupling)
        </h4>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          {ecosystemAdapters.map((ext) => {
            const installed = snap.projectRegistry.some((p) => p.id === ext.id);
            return (
              <div key={ext.id} className="rounded-lg border border-slate-100 dark:border-slate-800 p-3 space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-slate-100">{ext.name}</p>
                    <p className="font-mono text-[11px] text-slate-500">{ext.publicApi}</p>
                  </div>
                  <span className="rounded border border-emerald-500/20 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
                    external-ref
                  </span>
                </div>
                <p className="text-slate-600 dark:text-slate-300">{ext.description}</p>
                <div className="pt-1">
                  {installed ? (
                    <button
                      type="button"
                      onClick={() => controller.removeComponent(ext.id)}
                      className="rounded border border-rose-300 dark:border-rose-800 px-2.5 py-1 text-[11px] font-medium text-rose-700 dark:text-rose-300 cursor-pointer"
                    >
                      Remove from Project
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => controller.installComponent(ext.id)}
                      className="rounded bg-slate-900 dark:bg-indigo-600 px-2.5 py-1 text-[11px] font-medium text-white cursor-pointer"
                    >
                      Attach to Project
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function PerformanceView({
  snap,
  controller,
}: {
  snap: WebAiOverviewSnapshot;
  controller: WebAiController;
}) {
  const [running, setRunning] = useState(false);

  const handleBench = async () => {
    setRunning(true);
    try {
      await controller.runCpuBenchmark(64, 6);
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-slate-500 dark:text-slate-400">Avg Duration</p>
          <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {snap.compute.averageDurationMs} ms
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-slate-500 dark:text-slate-400">Memory Peak</p>
          <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {formatBytes(snap.compute.memory.peakBytes)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-slate-500 dark:text-slate-400">Completed / Failed</p>
          <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {snap.compute.completedCount} / {snap.compute.failedCount}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-slate-500 dark:text-slate-400">Queue Depth</p>
          <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {snap.compute.queuedCount}
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-4">
          <label className="flex items-center gap-2">
            <span className="text-slate-600 dark:text-slate-300">CPU Concurrency:</span>
            <select
              aria-label="CPU max concurrency"
              value={snap.compute.maxConcurrency}
              onChange={(e) => controller.setComputeConcurrency(Number(e.target.value))}
              className="rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1 font-mono"
            >
              {[1, 2, 4, 8, 16].map((n) => (
                <option key={n} value={n}>{n}</option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2">
            <span className="text-slate-600 dark:text-slate-300">Memory Budget:</span>
            <select
              aria-label="Memory budget MiB"
              value={Math.round(snap.compute.memory.limitBytes / (1024 * 1024))}
              onChange={(e) => controller.setComputeMemoryLimitMb(Number(e.target.value))}
              className="rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1 font-mono"
            >
              {[128, 256, 512, 1024, 2048, 4096].map((mb) => (
                <option key={mb} value={mb}>{mb} MiB</option>
              ))}
            </select>
          </label>
        </div>
        <button
          type="button"
          disabled={running}
          onClick={() => void handleBench()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-60 cursor-pointer"
        >
          <Activity className="h-3.5 w-3.5" aria-hidden="true" />
          {running ? 'Benchmarking…' : 'Measure CPU'}
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2">
          <Cpu className="h-4 w-4 text-slate-500" aria-hidden="true" />
          <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Recent CPU Compute Task History ({snap.compute.recentTasks.length})
          </h4>
        </div>
        {snap.compute.recentTasks.length === 0 ? (
          <p className="p-4 text-xs text-slate-500 dark:text-slate-400">
            No compute tasks executed yet. Run a CPU benchmark or self-test suite to populate real timings.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-950 text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="px-3 py-2 font-medium">Task</th>
                  <th className="px-3 py-2 font-medium">Backend</th>
                  <th className="px-3 py-2 font-medium">Owner</th>
                  <th className="px-3 py-2 font-medium">State</th>
                  <th className="px-3 py-2 font-medium text-right">Duration</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono">
                {snap.compute.recentTasks.map((t) => (
                  <tr key={t.id}>
                    <td className="px-3 py-2 text-slate-900 dark:text-slate-100">{t.name}</td>
                    <td className="px-3 py-2 text-slate-600 dark:text-slate-300">{t.backend}</td>
                    <td className="px-3 py-2 text-slate-500">{t.owner}</td>
                    <td
                      className={`px-3 py-2 ${
                        t.state === 'failed'
                          ? 'text-rose-700 dark:text-rose-300'
                          : t.state === 'cancelled'
                            ? 'text-amber-700 dark:text-amber-300'
                            : 'text-emerald-700 dark:text-emerald-300'
                      }`}
                    >
                      {t.state}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums text-slate-900 dark:text-slate-100">{t.durationMs} ms</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export function ConfigurationView({
  snap,
  controller,
}: {
  snap: WebAiOverviewSnapshot;
  controller: WebAiController;
}) {
  const settings = controller.getEffectiveSettings();

  const toggle = (key: keyof WebAiSettings, value: boolean | string | number) => {
    controller.updateRuntimeOverrides({ [key]: value } as Partial<WebAiSettings>);
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4 text-xs">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              Active Runtime Configuration ({snap.scope === 'project' ? `Project: ${snap.projectId}` : 'Studio Shared Scope'})
            </h4>
            <p className="text-slate-500 dark:text-slate-400">
              Live in-session overrides apply immediately to the CPU Compute Engine, redaction filter, approval gates, and training consent guard.
            </p>
          </div>
          <button
            type="button"
            onClick={() => controller.resetRuntimeOverrides()}
            className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Reset Defaults
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className="space-y-1 block">
            <span className="font-medium text-slate-800 dark:text-slate-200">Default Inference Mode</span>
            <select
              value={settings.defaultInferenceMode}
              onChange={(e) => toggle('defaultInferenceMode', e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs"
            >
              <option value="builtin-deterministic">Built-in Deterministic Planner (CPU)</option>
              <option value="local-loopback-ollama">Local Loopback Ollama</option>
              <option value="local-loopback-openai">Local Loopback OpenAI-Compatible</option>
            </select>
          </label>

          <label className="space-y-1 block">
            <span className="font-medium text-slate-800 dark:text-slate-200">Default Database Target</span>
            <select
              value={settings.defaultDatabaseTarget}
              onChange={(e) => toggle('defaultDatabaseTarget', e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs"
            >
              <option value="postgresql">PostgreSQL</option>
              <option value="firestore">Google Cloud Firestore</option>
            </select>
          </label>

          <label className="space-y-1 block">
            <span className="font-medium text-slate-800 dark:text-slate-200">Max Context Window Tokens</span>
            <select
              value={settings.maxContextTokens}
              onChange={(e) => toggle('maxContextTokens', Number(e.target.value))}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono text-xs"
            >
              {[2048, 4096, 8192, 16384, 32768, 65536].map((n) => (
                <option key={n} value={n}>{n.toLocaleString()}</option>
              ))}
            </select>
          </label>

          <label className="space-y-1 block">
            <span className="font-medium text-slate-800 dark:text-slate-200">CPU Compute Budget</span>
            <div className="flex gap-2">
              <select
                aria-label="Config CPU concurrency"
                value={settings.cpuMaxConcurrency}
                onChange={(e) => toggle('cpuMaxConcurrency', Number(e.target.value))}
                className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 font-mono text-xs"
              >
                {[1, 2, 4, 8, 16].map((n) => <option key={n} value={n}>{n} threads</option>)}
              </select>
              <select
                aria-label="Config memory MiB"
                value={settings.memoryBudgetMb}
                onChange={(e) => toggle('memoryBudgetMb', Number(e.target.value))}
                className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 font-mono text-xs"
              >
                {[128, 256, 512, 1024, 2048, 4096].map((mb) => <option key={mb} value={mb}>{mb} MiB</option>)}
              </select>
            </div>
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <label className="flex items-start gap-2 rounded-lg border border-slate-100 dark:border-slate-800 p-3 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.requireApprovalForWrites}
              onChange={(e) => toggle('requireApprovalForWrites', e.target.checked)}
              className="mt-0.5"
            />
            <span>
              <strong className="block text-slate-900 dark:text-slate-100">Approval gates</strong>
              <span className="text-slate-500">Pause workflows before edits</span>
            </span>
          </label>
          <label className="flex items-start gap-2 rounded-lg border border-slate-100 dark:border-slate-800 p-3 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.redactSecretsInPrompts}
              onChange={(e) => toggle('redactSecretsInPrompts', e.target.checked)}
              className="mt-0.5"
            />
            <span>
              <strong className="block text-slate-900 dark:text-slate-100">Redact secrets</strong>
              <span className="text-slate-500">Strip keys before inference/logs</span>
            </span>
          </label>
          <label className="flex items-start gap-2 rounded-lg border border-slate-100 dark:border-slate-800 p-3 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.allowProjectTrainingOptIn}
              onChange={(e) => toggle('allowProjectTrainingOptIn', e.target.checked)}
              className="mt-0.5"
            />
            <span>
              <strong className="block text-slate-900 dark:text-slate-100">Allow training opt-in</strong>
              <span className="text-slate-500">Required alongside dataset consent</span>
            </span>
          </label>
        </div>
      </div>
    </div>
  );
}
