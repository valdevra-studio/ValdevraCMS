import React, { useState } from 'react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Cpu,
  FlaskConical,
  Layers,
  Package,
  ShieldCheck,
} from '@/src/valdevra/iconsReact';
import type {
  DistributionTarget,
  RegistryComponentRecord,
  ReuseRecommendation,
  WebAiInferenceResult,
  WebAiOverviewSnapshot,
} from '../core/contracts';
import type { WebAiController } from '../core/webAiController';

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GiB`;
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MiB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
  return `${bytes} B`;
}

function StatusBadge({ label, tone }: { label: string; tone: 'green' | 'amber' | 'red' | 'slate' | 'indigo' }) {
  const cls =
    tone === 'green'
      ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20'
      : tone === 'amber'
        ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20'
        : tone === 'red'
          ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20'
          : tone === 'indigo'
            ? 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border-indigo-500/20'
            : 'bg-slate-500/10 text-slate-700 dark:text-slate-300 border-slate-500/20';
  return (
    <span className={`inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${cls}`}>
      {label}
    </span>
  );
}

export function ModelsView({
  snap,
  controller,
}: {
  snap: WebAiOverviewSnapshot;
  controller: WebAiController;
}) {
  const [message, setMessage] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | 'loaded' | 'configured' | 'spec-only' | 'unloaded'>('all');

  const visibleModels = snap.models.filter((m) => statusFilter === 'all' || m.status === statusFilter);

  const handleLoad = (id: string) => {
    try {
      controller.loadModel(id);
      setMessage(`Updated model "${id}" status to loaded.`);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Unable to load model.');
    }
  };

  const handleUnload = (id: string) => {
    try {
      controller.unloadModel(id);
      setMessage(`Unloaded model "${id}".`);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Unable to unload model.');
    }
  };

  const handleVerify = async (id: string) => {
    try {
      await controller.verifyModel(id);
      setMessage(`Verified SHA-256 fingerprint for "${id}".`);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Verification failed.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 p-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-amber-800 dark:text-amber-200">
        <span>
          Honest capability notice: No 7B/70B neural LLM weights are bundled in this repository. The built-in symbolic web planner runs natively on CPU; external loopback adapters require a user-run Ollama or OpenAI-compatible server.
        </span>
        <select
          aria-label="Filter models by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
          className="rounded-lg border border-amber-300 dark:border-amber-800 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs text-slate-800 dark:text-slate-100 shrink-0"
        >
          <option value="all">All ({snap.models.length})</option>
          <option value="loaded">loaded</option>
          <option value="configured">configured</option>
          <option value="spec-only">spec-only</option>
          <option value="unloaded">unloaded</option>
        </select>
      </div>
      {message && (
        <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-3 py-2 text-xs text-slate-700 dark:text-slate-200">
          {message}
        </div>
      )}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {visibleModels.map((model) => (
          <div
            key={model.id}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{model.name}</h4>
                <p className="text-xs font-mono text-slate-500 dark:text-slate-400 break-all">{model.id} · v{model.version}</p>
              </div>
              <StatusBadge
                label={model.status}
                tone={
                  model.status === 'loaded'
                    ? 'green'
                    : model.status === 'configured'
                      ? 'indigo'
                      : model.status === 'spec-only'
                        ? 'amber'
                        : 'slate'
                }
              />
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">{model.honestCapabilityNote}</p>
            <dl className="grid grid-cols-2 gap-2 text-xs border-t border-slate-100 dark:border-slate-800 pt-2">
              <div>
                <dt className="text-slate-500 dark:text-slate-400">Architecture</dt>
                <dd className="font-medium text-slate-800 dark:text-slate-200">{model.architecture}</dd>
              </div>
              <div>
                <dt className="text-slate-500 dark:text-slate-400">Context / RAM Est.</dt>
                <dd className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                  {model.contextWindowTokens.toLocaleString()} tok · {model.estimatedRamMb} MiB
                </dd>
              </div>
              <div>
                <dt className="text-slate-500 dark:text-slate-400">Format / Quant</dt>
                <dd className="text-slate-800 dark:text-slate-200">{model.format} · {model.quantization}</dd>
              </div>
              <div>
                <dt className="text-slate-500 dark:text-slate-400">Integrity</dt>
                <dd className="text-slate-800 dark:text-slate-200 font-mono text-[11px] break-all">
                  {model.checksumVerified && model.checksumSha256
                    ? `SHA-256 ${model.checksumSha256.slice(0, 16)}…`
                    : 'Not verified'}
                </dd>
              </div>
            </dl>
            <div className="flex flex-wrap gap-2 pt-1">
              {model.status !== 'loaded' && model.kind !== 'catalog-spec' && (
                <button
                  type="button"
                  onClick={() => handleLoad(model.id)}
                  className="rounded-lg bg-slate-900 dark:bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white cursor-pointer"
                >
                  Load Profile
                </button>
              )}
              {model.status === 'loaded' && model.kind !== 'builtin-deterministic-planner' && (
                <button
                  type="button"
                  onClick={() => handleUnload(model.id)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  Unload
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleVerify(model.id)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Verify Integrity
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function RuntimeView({
  snap,
  controller,
}: {
  snap: WebAiOverviewSnapshot;
  controller: WebAiController;
}) {
  const [prompt, setPrompt] = useState('Plan a PostgreSQL-backed REST API plugin using @cmsvaldevra/sdk');
  const [taskKind, setTaskKind] = useState<'architecture' | 'frontend' | 'backend' | 'database' | 'api' | 'plugin' | 'general'>('architecture');
  const [selectedSessionId, setSelectedSessionId] = useState<string | undefined>(undefined);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<WebAiInferenceResult | null>(null);

  const activeSession = snap.sessions.find((s) => s.id === selectedSessionId) ?? snap.sessions[0] ?? null;

  const handleRun = async () => {
    if (!prompt.trim() || running) return;
    setRunning(true);
    try {
      const res = await controller.infer({
        prompt,
        taskKind,
        ...(selectedSessionId ? { sessionId: selectedSessionId } : {}),
      });
      setSelectedSessionId(res.sessionId);
      setResult(res);
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Interactive Inference Runtime</h4>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Secret-redacted tokenization, context window budgeting, KV-cache estimation, and deterministic CPU planning.
            </p>
          </div>
          <select
            aria-label="Task domain"
            value={taskKind}
            onChange={(e) => setTaskKind(e.target.value as typeof taskKind)}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
          >
            <option value="architecture">Architecture</option>
            <option value="frontend">Frontend</option>
            <option value="backend">Backend</option>
            <option value="database">Database</option>
            <option value="api">API</option>
            <option value="plugin">Plugin</option>
            <option value="general">General</option>
          </select>
        </div>
        <textarea
          rows={3}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="Describe a web engineering task..."
          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 text-xs text-slate-900 dark:text-slate-100"
        />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Active sessions: <span className="font-mono">{snap.sessions.length}</span> · Project: <span className="font-mono">{snap.projectId}</span>
            {selectedSessionId && <> · Continuing: <span className="font-mono">{selectedSessionId}</span></>}
          </p>
          <div className="flex items-center gap-2">
            {selectedSessionId && (
              <button
                type="button"
                onClick={() => setSelectedSessionId(undefined)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                New Session
              </button>
            )}
            <button
              type="button"
              disabled={running}
              onClick={() => void handleRun()}
              className="rounded-lg bg-slate-900 dark:bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white disabled:opacity-60 cursor-pointer"
            >
              {running ? 'Running…' : 'Run Inference'}
            </button>
          </div>
        </div>
      </div>

      {result && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <StatusBadge label={result.executionMode} tone="indigo" />
            <span className="font-mono text-slate-600 dark:text-slate-300">
              in={result.inputTokens} tok · out={result.outputTokens} tok · kv={result.estimatedKvCacheKb} KiB · {result.durationMs}ms
            </span>
            {result.redactedSecretsCount > 0 && (
              <StatusBadge label={`${result.redactedSecretsCount} secret(s) redacted`} tone="amber" />
            )}
          </div>
          <pre className="whitespace-pre-wrap rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 text-xs font-mono text-slate-800 dark:text-slate-200">
            {result.text}
          </pre>
        </div>
      )}

      {snap.sessions.length > 0 && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Session History & Context Budget ({snap.sessions.length})
            </h4>
            {activeSession && (
              <div className="flex items-center gap-2">
                <select
                  aria-label="Select session"
                  value={activeSession.id}
                  onChange={(e) => setSelectedSessionId(e.target.value)}
                  className="rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1 text-xs"
                >
                  {snap.sessions.map((s) => (
                    <option key={s.id} value={s.id}>{s.title} ({s.messages.length} msgs)</option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => {
                    controller.deleteSession(activeSession.id);
                    if (selectedSessionId === activeSession.id) setSelectedSessionId(undefined);
                  }}
                  className="rounded border border-rose-300 dark:border-rose-800 px-2 py-1 text-[11px] font-medium text-rose-700 dark:text-rose-300 cursor-pointer"
                >
                  Delete Session
                </button>
              </div>
            )}
          </div>
          {activeSession && (
            <div className="space-y-2">
              <div className="space-y-1">
                <div className="flex justify-between font-mono text-[11px] text-slate-500">
                  <span>Context: {activeSession.usedContextTokens.toLocaleString()} / {activeSession.maxContextTokens.toLocaleString()} tok</span>
                  <span>KV Cache Est.: {activeSession.estimatedKvCacheKb} KiB</span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-indigo-600 transition-all"
                    style={{ width: `${Math.min(100, Math.round((activeSession.usedContextTokens / Math.max(1, activeSession.maxContextTokens)) * 100))}%` }}
                  />
                </div>
              </div>
              <div className="max-h-56 overflow-y-auto space-y-1.5 pt-1">
                {activeSession.messages.map((m) => (
                  <div
                    key={m.id}
                    className={`rounded-lg border p-2.5 ${
                      m.role === 'user'
                        ? 'border-indigo-200 dark:border-indigo-900/50 bg-indigo-50/50 dark:bg-indigo-950/20'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950'
                    }`}
                  >
                    <p className="font-mono text-[10px] text-slate-500 mb-0.5">{m.role} · {m.tokens} tok</p>
                    <p className="whitespace-pre-wrap text-slate-800 dark:text-slate-200 line-clamp-4">{m.content}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function ComputeAndHardwareView({
  snap,
  controller,
  mode,
}: {
  snap: WebAiOverviewSnapshot;
  controller: WebAiController;
  mode: 'compute' | 'hardware';
}) {
  const [running, setRunning] = useState(false);
  const [serverRunning, setServerRunning] = useState(false);
  const [probing, setProbing] = useState(false);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [matrixSize, setMatrixSize] = useState(64);
  const [iterations, setIterations] = useState(6);
  const lastBench = controller.getLastBenchmark();
  const hardwareSource = controller.getLastHardwareSource();
  const hardwareMessage = controller.getLastHardwareProbeMessage();

  const handleProbe = async () => {
    setProbing(true);
    setActionMessage(null);
    try {
      await controller.probeServerHardware();
      setActionMessage(controller.getLastHardwareProbeMessage());
    } finally {
      setProbing(false);
    }
  };

  const handleBenchmark = async () => {
    setRunning(true);
    setActionMessage(null);
    try {
      await controller.runCpuBenchmark(matrixSize, iterations);
    } finally {
      setRunning(false);
    }
  };

  const handleServerBenchmark = async () => {
    setServerRunning(true);
    setActionMessage(null);
    try {
      const res = await controller.runServerCpuBenchmark(matrixSize, iterations);
      if (!res.ok) {
        setActionMessage(res.message);
      } else {
        setActionMessage(`Completed Node.js server CPU benchmark (${res.result.mflops} MFLOP/s).`);
      }
    } finally {
      setServerRunning(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/60 dark:bg-emerald-950/20 p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs text-emerald-900 dark:text-emerald-200">
          <Cpu className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            Active backend: <strong className="font-mono">cpu-native</strong> · WebGPU: <strong>Disabled (prohibited by policy, no fallback)</strong>
          </span>
          <StatusBadge
            label={hardwareSource === 'server-node-os' ? 'Source: server node:os' : 'Source: browser estimate'}
            tone={hardwareSource === 'server-node-os' ? 'green' : 'amber'}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Matrix size"
            value={matrixSize}
            onChange={(e) => setMatrixSize(Number(e.target.value))}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 text-xs"
          >
            <option value={32}>32×32</option>
            <option value={64}>64×64</option>
            <option value={96}>96×96</option>
          </select>
          <select
            aria-label="Iterations"
            value={iterations}
            onChange={(e) => setIterations(Number(e.target.value))}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 text-xs"
          >
            <option value={2}>2 iter</option>
            <option value={6}>6 iter</option>
            <option value={10}>10 iter</option>
          </select>
          <button
            type="button"
            disabled={probing}
            onClick={() => void handleProbe()}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 disabled:opacity-60 cursor-pointer"
          >
            {probing ? 'Probing…' : 'Probe Hardware'}
          </button>
          <button
            type="button"
            disabled={running}
            onClick={() => void handleBenchmark()}
            className="rounded-lg bg-slate-900 dark:bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-60 cursor-pointer"
          >
            {running ? 'Benchmarking…' : 'Run CPU Benchmark'}
          </button>
          <button
            type="button"
            disabled={serverRunning}
            onClick={() => void handleServerBenchmark()}
            className="rounded-lg border border-indigo-300 dark:border-indigo-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium text-indigo-700 dark:text-indigo-300 disabled:opacity-60 cursor-pointer"
          >
            {serverRunning ? 'Server Run…' : 'Server CPU Benchmark'}
          </button>
        </div>
      </div>

      {(actionMessage || hardwareMessage) && (
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-700 dark:text-slate-200">
          {actionMessage ?? hardwareMessage}
        </div>
      )}

      {lastBench && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
          <div>
            <p className="text-slate-500 dark:text-slate-400">Source</p>
            <p className="font-mono font-semibold text-slate-900 dark:text-slate-100">{lastBench.source ?? 'browser-cpu'}</p>
          </div>
          <div>
            <p className="text-slate-500 dark:text-slate-400">Matrix Size</p>
            <p className="font-mono font-semibold text-slate-900 dark:text-slate-100">{lastBench.matrixSize}×{lastBench.matrixSize}×{lastBench.iterations}</p>
          </div>
          <div>
            <p className="text-slate-500 dark:text-slate-400">Elapsed</p>
            <p className="font-mono font-semibold text-slate-900 dark:text-slate-100">{lastBench.durationMs} ms</p>
          </div>
          <div>
            <p className="text-slate-500 dark:text-slate-400">Throughput</p>
            <p className="font-mono font-semibold text-slate-900 dark:text-slate-100">{lastBench.mflops} MFLOP/s</p>
          </div>
          <div>
            <p className="text-slate-500 dark:text-slate-400">Checksum</p>
            <p className="font-mono font-semibold text-slate-900 dark:text-slate-100">{lastBench.checksum}</p>
          </div>
        </div>
      )}

      {mode === 'compute' ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Registered Compute Backends</h4>
            <div className="space-y-2">
              {snap.compute.capabilities.registeredBackends.map((b) => (
                <div key={b.id} className="flex items-start justify-between gap-2 rounded-lg border border-slate-100 dark:border-slate-800 p-2.5 text-xs">
                  <div>
                    <p className="font-mono font-semibold text-slate-900 dark:text-slate-100">{b.id}</p>
                    <p className="text-slate-500 dark:text-slate-400">{b.honestNote}</p>
                  </div>
                  <StatusBadge label={b.status} tone={b.status === 'available' ? 'green' : 'slate'} />
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Memory Pool & Scheduler</h4>
            <dl className="grid grid-cols-2 gap-3 text-xs font-mono tabular-nums">
              <div>
                <dt className="font-sans text-slate-500 dark:text-slate-400">Memory Limit</dt>
                <dd className="font-semibold text-slate-900 dark:text-slate-100">{formatBytes(snap.compute.memory.limitBytes)}</dd>
              </div>
              <div>
                <dt className="font-sans text-slate-500 dark:text-slate-400">Used / Peak</dt>
                <dd className="font-semibold text-slate-900 dark:text-slate-100">
                  {formatBytes(snap.compute.memory.usedBytes)} / {formatBytes(snap.compute.memory.peakBytes)}
                </dd>
              </div>
              <div>
                <dt className="font-sans text-slate-500 dark:text-slate-400">Completed Tasks</dt>
                <dd className="font-semibold text-slate-900 dark:text-slate-100">{snap.compute.completedCount}</dd>
              </div>
              <div>
                <dt className="font-sans text-slate-500 dark:text-slate-400">Max Concurrency</dt>
                <dd className="font-semibold text-slate-900 dark:text-slate-100">{snap.compute.maxConcurrency}</dd>
              </div>
            </dl>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {snap.hardware.map((hw) => (
            <div key={hw.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 text-xs">
              <div className="flex items-start justify-between gap-2">
                <h4 className="font-semibold text-slate-900 dark:text-slate-100">{hw.name}</h4>
                <StatusBadge label={hw.status} tone={hw.status === 'available' ? 'green' : 'slate'} />
              </div>
              <p className="text-slate-500 dark:text-slate-400">{hw.notes}</p>
              <dl className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 font-mono">
                <div>
                  <dt className="font-sans text-slate-500">Arch / OS</dt>
                  <dd className="text-slate-800 dark:text-slate-200">{hw.architecture} · {hw.platform}</dd>
                </div>
                <div>
                  <dt className="font-sans text-slate-500">Cores</dt>
                  <dd className="text-slate-800 dark:text-slate-200">{hw.logicalCores}</dd>
                </div>
                <div>
                  <dt className="font-sans text-slate-500">Total RAM</dt>
                  <dd className="text-slate-800 dark:text-slate-200">{formatBytes(hw.totalMemoryBytes)}</dd>
                </div>
                <div>
                  <dt className="font-sans text-slate-500">Free RAM</dt>
                  <dd className="text-slate-800 dark:text-slate-200">{formatBytes(hw.freeMemoryBytes)}</dd>
                </div>
              </dl>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function RegistryView({
  snap,
  controller,
  mode,
}: {
  snap: WebAiOverviewSnapshot;
  controller: WebAiController;
  mode: 'plugin-registry' | 'package-registry';
}) {
  const [reuseQuery, setReuseQuery] = useState('database migration routing');
  const [reuseResult, setReuseResult] = useState<ReuseRecommendation | null>(null);
  const [genName, setGenName] = useState('');
  const [genDesc, setGenDesc] = useState('');
  const [genSnippet, setGenSnippet] = useState('');
  const [showGenSnippet, setShowGenSnippet] = useState(false);
  const [genTarget, setGenTarget] = useState<DistributionTarget>('independent-plugin');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [serverSaveMsg, setServerSaveMsg] = useState<string | null>(null);
  const [persistedMsg, setPersistedMsg] = useState<string | null>(null);
  const [persistedLoading, setPersistedLoading] = useState(false);
  const [selectedArtifactId, setSelectedArtifactId] = useState<string | null>(null);
  const [selectedFilePath, setSelectedFilePath] = useState<string | null>(null);
  const [selectedPersistedId, setSelectedPersistedId] = useState<string | null>(null);
  const [selectedPersistedFile, setSelectedPersistedFile] = useState<string | null>(null);

  const records: RegistryComponentRecord[] =
    mode === 'plugin-registry' ? snap.globalRegistry : snap.masterRegistry;

  const projectInstalledIds = new Set(snap.projectRegistry.map((r) => r.id));
  const persistedArtifacts = controller.getPersistedArtifacts();
  const selectedPersisted =
    persistedArtifacts.find((a) => a.id === selectedPersistedId) ??
    persistedArtifacts[0] ??
    null;
  const selectedArtifact =
    snap.generatedArtifacts.find((a) => a.id === selectedArtifactId) ??
    snap.generatedArtifacts[0] ??
    null;
  const handleRecommend = () => {
    setReuseResult(controller.recommendReuse(reuseQuery));
  };

  const handleGenerate = () => {
    if (!genName.trim() || !genDesc.trim()) {
      setFeedback('Enter both a component name and description.');
      return;
    }
    const artifact = controller.generateComponent({
      name: genName,
      description: genDesc,
      target: genTarget,
      ...(genSnippet.trim() ? { customCodeSnippet: genSnippet } : {}),
    });
    setGenName('');
    setGenDesc('');
    setGenSnippet('');
    setSelectedArtifactId(artifact.id);
    setSelectedFilePath(artifact.files[0]?.path ?? null);
    setFeedback(`Generated "${artifact.id}" (${artifact.target}) via 12-step pipeline — validation: ${artifact.validationStatus}.`);
  };

  const handleDownloadArtifact = (artifact: (typeof snap.generatedArtifacts)[number]) => {
    const blob = new Blob([JSON.stringify(artifact, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${artifact.id}-v${artifact.version}.valdevra-component.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Layers className="h-4 w-4" aria-hidden="true" />
            Reuse-Before-Create Decision Engine
          </h4>
          <div className="flex gap-2">
            <input
              type="text"
              value={reuseQuery}
              onChange={(e) => setReuseQuery(e.target.value)}
              placeholder="What capability do you need?"
              className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100"
            />
            <button
              type="button"
              onClick={handleRecommend}
              className="rounded-lg bg-slate-900 dark:bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white cursor-pointer"
            >
              Evaluate
            </button>
          </div>
          {reuseResult && (
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 text-xs space-y-1">
              <div className="flex items-center gap-2">
                <StatusBadge label={reuseResult.decision} tone={reuseResult.decision === 'CREATE' ? 'amber' : 'green'} />
                <span className="font-mono text-slate-500">confidence {(reuseResult.confidence * 100).toFixed(0)}%</span>
              </div>
              <p className="text-slate-700 dark:text-slate-200">{reuseResult.rationale}</p>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Package className="h-4 w-4" aria-hidden="true" />
            12-Step Component Generator
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="text"
              value={genName}
              onChange={(e) => setGenName(e.target.value)}
              placeholder="Component name"
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100"
            />
            <select
              aria-label="Distribution target"
              value={genTarget}
              onChange={(e) => setGenTarget(e.target.value as DistributionTarget)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
            >
              <option value="independent-plugin">Independent Plugin</option>
              <option value="companion-plugin">Companion Plugin</option>
              <option value="global-package">Global Reusable Package</option>
              <option value="internal-package">Internal Master Package</option>
              <option value="integration-adapter">Integration Adapter</option>
              <option value="theme">Theme Package</option>
              <option value="dev-tool">Developer Tool</option>
              <option value="ai-agent">AI Agent</option>
              <option value="specialized-service">Specialized Service</option>
            </select>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={genDesc}
              onChange={(e) => setGenDesc(e.target.value)}
              placeholder="Short description of responsibility"
              className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100"
            />
            <button
              type="button"
              onClick={handleGenerate}
              className="rounded-lg bg-slate-900 dark:bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white cursor-pointer"
            >
              Generate
            </button>
          </div>
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setShowGenSnippet((v) => !v)}
              className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
            >
              {showGenSnippet ? 'Hide custom snippet scanner' : '+ Optional custom snippet (security-scanned)'}
            </button>
          </div>
          {showGenSnippet && (
            <textarea
              rows={3}
              value={genSnippet}
              onChange={(e) => setGenSnippet(e.target.value)}
              placeholder="Optional TypeScript snippet — scanned for eval(), WebGPU, hardcoded secrets, and SSRF risks"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-2 font-mono text-[11px] text-slate-900 dark:text-slate-100"
            />
          )}
          {feedback && (
            <p className={`text-xs ${/failed|Enter both/i.test(feedback) ? 'text-rose-700 dark:text-rose-300' : 'text-emerald-700 dark:text-emerald-300'}`}>
              {feedback}
            </p>
          )}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Project Registry — {snap.projectId} ({snap.projectRegistry.length} installed)
            </h4>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Isolated per-project component inventory. Removing an adapter or plugin never affects other projects or global packages.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {snap.projectRegistry.map((item) => {
            const isCore = item.id === 'valdevra-web-ai';
            return (
              <div
                key={`proj-${item.id}`}
                className="flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5"
              >
                <div className="min-w-0">
                  <p className="font-medium text-slate-900 dark:text-slate-100 leading-tight">{item.name}</p>
                  <p className="font-mono text-[10px] text-slate-500">{item.id} · v{item.version}</p>
                </div>
                {isCore ? (
                  <StatusBadge label="core" tone="indigo" />
                ) : (
                  <button
                    type="button"
                    onClick={() => controller.removeComponent(item.id)}
                    className="rounded border border-rose-300 dark:border-rose-800 px-2 py-0.5 text-[10px] font-medium text-rose-700 dark:text-rose-300 cursor-pointer"
                  >
                    Remove
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {snap.generatedArtifacts.length > 0 && selectedArtifact && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 text-xs">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Generated Component Artifact Inspector ({snap.generatedArtifacts.length})
              </h4>
              <p className="font-mono text-[11px] text-slate-500">
                {selectedArtifact.id} · v{selectedArtifact.version} · target={selectedArtifact.target}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {snap.generatedArtifacts.length > 1 && (
                <select
                  aria-label="Select generated artifact"
                  value={selectedArtifact.id}
                  onChange={(e) => {
                    setSelectedArtifactId(e.target.value);
                    const next = snap.generatedArtifacts.find((a) => a.id === e.target.value);
                    setSelectedFilePath(next?.files[0]?.path ?? null);
                  }}
                  className="rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1 text-xs"
                >
                  {snap.generatedArtifacts.map((a) => (
                    <option key={a.id} value={a.id}>{a.name} ({a.id})</option>
                  ))}
                </select>
              )}
              <StatusBadge
                label={selectedArtifact.validationStatus}
                tone={selectedArtifact.validationStatus === 'verified' ? 'green' : selectedArtifact.validationStatus === 'warning' ? 'amber' : 'red'}
              />
              {snap.scope === 'project' && (
                <button
                  type="button"
                  onClick={() => {
                    void controller.saveArtifactToServer(selectedArtifact).then((r) => setServerSaveMsg(r.message));
                  }}
                  className="rounded-lg border border-indigo-300 dark:border-indigo-800 px-2.5 py-1 text-[11px] font-medium text-indigo-700 dark:text-indigo-300 cursor-pointer"
                >
                  Save to Server
                </button>
              )}
              <button
                type="button"
                onClick={() => handleDownloadArtifact(selectedArtifact)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Export JSON
              </button>
            </div>
          </div>
          {serverSaveMsg && (
            <p className="text-xs text-slate-600 dark:text-slate-300">{serverSaveMsg}</p>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[11px]">
            {selectedArtifact.steps.map((st) => (
              <div key={st.step} className="rounded border border-slate-100 dark:border-slate-800 px-2 py-1.5">
                <p className="font-medium text-slate-800 dark:text-slate-200">{st.step}. {st.name}</p>
                <p className={st.status === 'failed' ? 'text-rose-600' : st.status === 'warning' ? 'text-amber-600' : 'text-emerald-600 dark:text-emerald-400'}>
                  {st.status}
                </p>
              </div>
            ))}
          </div>

          <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="flex flex-wrap gap-1.5">
              {selectedArtifact.files.map((f) => {
                const isSelected = (selectedFilePath ?? selectedArtifact.files[0]?.path) === f.path;
                return (
                  <button
                    key={f.path}
                    type="button"
                    onClick={() => setSelectedFilePath(f.path)}
                    className={`rounded px-2.5 py-1 font-mono text-[11px] cursor-pointer ${
                      isSelected
                        ? 'bg-slate-900 dark:bg-indigo-600 text-white'
                        : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {f.path}
                  </button>
                );
              })}
            </div>
            <pre className="max-h-64 overflow-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 font-mono text-[11px] text-slate-800 dark:text-slate-200">
              {(selectedArtifact.files.find((f) => f.path === selectedFilePath) ?? selectedArtifact.files[0])?.content ?? ''}
            </pre>
          </div>
        </div>
      )}

      {snap.scope === 'project' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Server-Persisted Project Artifacts ({persistedArtifacts.length})
              </h4>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Reload component artifacts saved to this project on the server across refreshes.
              </p>
            </div>
            <button
              type="button"
              disabled={persistedLoading}
              onClick={() => {
                setPersistedLoading(true);
                void controller
                  .loadArtifactsFromServer()
                  .then((r) => {
                    setPersistedMsg(r.message);
                    if (r.ok && r.artifacts[0]) {
                      setSelectedPersistedId(r.artifacts[0].id);
                      setSelectedPersistedFile(r.artifacts[0].files[0]?.path ?? null);
                    }
                  })
                  .finally(() => setPersistedLoading(false));
              }}
              className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
            >
              {persistedLoading ? 'Loading…' : 'Load Saved'}
            </button>
          </div>
          {persistedMsg && (
            <p className="text-xs text-slate-600 dark:text-slate-300">{persistedMsg}</p>
          )}
          {selectedPersisted && (
            <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Select persisted server artifact"
                    value={selectedPersisted.id}
                    onChange={(e) => {
                      setSelectedPersistedId(e.target.value);
                      const next = persistedArtifacts.find((a) => a.id === e.target.value);
                      setSelectedPersistedFile(next?.files[0]?.path ?? null);
                    }}
                    className="rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1 text-xs"
                  >
                    {persistedArtifacts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} ({a.id} · v{a.version})
                      </option>
                    ))}
                  </select>
                  <StatusBadge
                    label={selectedPersisted.validationStatus}
                    tone={
                      selectedPersisted.validationStatus === 'verified'
                        ? 'green'
                        : selectedPersisted.validationStatus === 'warning'
                          ? 'amber'
                          : 'red'
                    }
                  />
                </div>
                <span className="font-mono text-[10px] text-slate-500">
                  {selectedPersisted.target} · critical={selectedPersisted.criticalFindingsCount}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {selectedPersisted.files.map((f) => {
                  const active = (selectedPersistedFile ?? selectedPersisted.files[0]?.path) === f.path;
                  return (
                    <button
                      key={`srv-${f.path}`}
                      type="button"
                      onClick={() => setSelectedPersistedFile(f.path)}
                      className={`rounded px-2.5 py-1 font-mono text-[11px] cursor-pointer ${
                        active
                          ? 'bg-slate-900 dark:bg-indigo-600 text-white'
                          : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {f.path}
                    </button>
                  );
                })}
              </div>
              <pre className="max-h-56 overflow-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 font-mono text-[11px] text-slate-800 dark:text-slate-200">
                {(
                  selectedPersisted.files.find((f) => f.path === selectedPersistedFile) ??
                  selectedPersisted.files[0]
                )?.content ?? ''}
              </pre>
            </div>
          )}
        </div>
      )}

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 dark:border-slate-800">
          <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {mode === 'plugin-registry'
              ? `Global Valdevra Plugin Registry (${records.length} verified references)`
              : `Web AI Master Registry (${records.length} entries — owned vs external)`}
          </h4>
          <span className="text-xs font-mono text-slate-500">Project installed: {snap.projectRegistry.length}</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-950 text-slate-500 dark:text-slate-400">
              <tr>
                <th className="px-3 py-2 font-medium">Component</th>
                <th className="px-3 py-2 font-medium">Ownership</th>
                <th className="px-3 py-2 font-medium">Public API</th>
                <th className="px-3 py-2 font-medium">Status</th>
                <th className="px-3 py-2 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {records.slice(0, 60).map((rec) => {
                const isInstalled = projectInstalledIds.has(rec.id);
                return (
                  <tr key={`${rec.scope}-${rec.id}`}>
                    <td className="px-3 py-2.5 max-w-[200px]">
                      <p className="font-medium text-slate-900 dark:text-slate-100">{rec.name}</p>
                      <p className="font-mono text-[11px] text-slate-500 break-all">{rec.id} · v{rec.version}</p>
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <StatusBadge
                        label={rec.ownership}
                        tone={rec.ownership === 'owned' ? 'indigo' : 'slate'}
                      />
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[11px] text-slate-600 dark:text-slate-300 break-all max-w-[210px]">
                      {rec.publicApi}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <StatusBadge
                        label={rec.publicationStatus}
                        tone={rec.publicationStatus === 'published' ? 'green' : rec.publicationStatus === 'requested' ? 'amber' : 'slate'}
                      />
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <div className="flex flex-wrap justify-end gap-1.5">
                        {!isInstalled ? (
                          <button
                            type="button"
                            onClick={() => controller.installComponent(rec.id)}
                            className="rounded border border-slate-300 dark:border-slate-700 px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap cursor-pointer"
                          >
                            Install
                          </button>
                        ) : (
                          <StatusBadge label="Installed" tone="green" />
                        )}
                        {mode === 'package-registry' && rec.ownership === 'owned' && rec.publicationStatus === 'private' && (
                          <button
                            type="button"
                            onClick={() => controller.requestPublication(rec.id)}
                            className="rounded bg-slate-900 dark:bg-indigo-600 px-2 py-1 text-[11px] font-medium text-white whitespace-nowrap cursor-pointer"
                          >
                            Request Publish
                          </button>
                        )}
                        {mode === 'package-registry' && rec.publicationStatus === 'requested' && (
                          <button
                            type="button"
                            onClick={() => controller.approvePublication(rec.id)}
                            className="rounded bg-emerald-600 px-2 py-1 text-[11px] font-medium text-white whitespace-nowrap cursor-pointer"
                          >
                            Approve Publish
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function AgentsAndWorkflowsView({
  snap,
  controller,
  mode,
}: {
  snap: WebAiOverviewSnapshot;
  controller: WebAiController;
  mode: 'agents' | 'workflows';
}) {
  const [wfRequest, setWfRequest] = useState('Add an independent analytics adapter plugin with security checks');

  if (mode === 'agents') {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {snap.agents.map((agent) => (
          <div key={agent.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 text-xs">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <Bot className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" aria-hidden="true" />
                <h4 className="font-semibold text-slate-900 dark:text-slate-100">{agent.name}</h4>
              </div>
              <StatusBadge label={agent.status} tone={agent.status === 'awaiting-approval' ? 'amber' : 'slate'} />
            </div>
            <p className="text-slate-600 dark:text-slate-300">{agent.responsibility}</p>
            <p className="font-mono text-[11px] text-slate-500">Budget: {agent.executionBudgetTokens.toLocaleString()} tok · {agent.permissions.join(', ')}</p>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col sm:flex-row gap-2">
        <input
          type="text"
          value={wfRequest}
          onChange={(e) => setWfRequest(e.target.value)}
          placeholder="Describe a 12-step development workflow..."
          className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100"
        />
        <button
          type="button"
          onClick={() => controller.startWorkflow(wfRequest)}
          className="rounded-lg bg-slate-900 dark:bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white whitespace-nowrap cursor-pointer"
        >
          Start 12-Step Workflow
        </button>
      </div>

      {snap.workflows.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-xs text-slate-500 dark:text-slate-400">
          No workflows executed in this scope yet. Start one above to inspect approval gates, conflict detection, cancellation, and rollback.
        </div>
      ) : (
        <div className="space-y-3">
          {snap.workflows.map((wf) => (
            <div key={wf.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{wf.request}</h4>
                  <p className="font-mono text-[11px] text-slate-500">{wf.id} · step {wf.currentStep}/12</p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge
                    label={wf.status}
                    tone={
                      wf.status === 'completed'
                        ? 'green'
                        : wf.status === 'awaiting-approval'
                          ? 'amber'
                          : wf.status === 'cancelled' || wf.status === 'rolled-back'
                            ? 'red'
                            : 'indigo'
                    }
                  />
                  {wf.status === 'awaiting-approval' && (
                    <button
                      type="button"
                      onClick={() => controller.approveWorkflow(wf.id)}
                      className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white cursor-pointer"
                    >
                      Approve Step 7
                    </button>
                  )}
                  {(wf.status === 'running' || wf.status === 'awaiting-approval') && (
                    <button
                      type="button"
                      onClick={() => controller.cancelWorkflow(wf.id)}
                      className="rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      Cancel
                    </button>
                  )}
                  {wf.status === 'completed' && (
                    <button
                      type="button"
                      onClick={() => controller.rollbackWorkflow(wf.id)}
                      className="rounded-lg border border-rose-300 dark:border-rose-800 px-2.5 py-1 text-xs font-medium text-rose-700 dark:text-rose-300 cursor-pointer"
                    >
                      Rollback
                    </button>
                  )}
                </div>
              </div>
              {wf.conflictsDetected.length > 0 && (
                <div className="rounded-lg border border-amber-200 dark:border-amber-900/50 bg-amber-50/70 dark:bg-amber-950/30 p-2 text-xs text-amber-800 dark:text-amber-200">
                  {wf.conflictsDetected.join(' ')}
                </div>
              )}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 text-[11px]">
                {wf.steps.map((st) => (
                  <div key={st.step} className="rounded border border-slate-100 dark:border-slate-800 p-2">
                    <p className="font-medium text-slate-800 dark:text-slate-200">{st.step}. {st.name}</p>
                    <p className="text-slate-500">{st.status}</p>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function SecurityAndReadinessView({
  snap,
  controller,
  mode,
}: {
  snap: WebAiOverviewSnapshot;
  controller: WebAiController;
  mode: 'security' | 'testing' | 'evaluation';
}) {
  const [source, setSource] = useState('// Paste code to scan for secrets, eval, XSS, WebGPU, or prototype pollution\n');

  const [runningEval, setRunningEval] = useState(false);

  if (mode === 'evaluation') {
    const handleRunEval = async () => {
      setRunningEval(true);
      try {
        await controller.runLiveEvaluationSuite();
      } finally {
        setRunningEval(false);
      }
    };
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 text-xs">
          <div>
            <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Model & Safety Evaluation Suite</h4>
            <p className="text-slate-500 dark:text-slate-400">
              Honestly distinguishes verified runtime checks from untested catalog-only models.
            </p>
          </div>
          <button
            type="button"
            disabled={runningEval}
            onClick={() => void handleRunEval()}
            className="rounded-lg bg-slate-900 dark:bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white disabled:opacity-60 cursor-pointer"
          >
            {runningEval ? 'Evaluating…' : 'Run Evaluation Suite'}
          </button>
        </div>
        {snap.evaluations.map((ev) => (
          <div key={ev.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex items-start justify-between gap-3 text-xs">
            <div className="space-y-1">
              <h4 className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <FlaskConical className="h-4 w-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                {ev.suite}
              </h4>
              <p className="font-mono text-[11px] text-slate-500">{ev.modelId}</p>
              <p className="text-slate-600 dark:text-slate-300">{ev.details}</p>
            </div>
            <div className="text-right space-y-1 shrink-0">
              <StatusBadge label={ev.status} tone={ev.status === 'verified' ? 'green' : ev.status === 'failed' ? 'red' : 'slate'} />
              <p className="font-mono font-semibold text-slate-900 dark:text-slate-100">{ev.score}/{ev.maxScore}</p>
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-emerald-600" aria-hidden="true" />
          Production Readiness & Policy Checks
        </h4>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
          {snap.productionChecks.map((chk) => (
            <div key={chk.id} className="rounded-lg border border-slate-100 dark:border-slate-800 p-3 flex items-start justify-between gap-2">
              <div>
                <p className="font-medium text-slate-900 dark:text-slate-100">{chk.check}</p>
                <p className="text-slate-500 dark:text-slate-400">{chk.detail}</p>
              </div>
              <StatusBadge
                label={chk.status}
                tone={chk.status === 'verified' ? 'green' : chk.status === 'failed' ? 'red' : chk.status === 'skipped' ? 'amber' : 'slate'}
              />
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
        <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Static Security & Policy Scanner</h4>
        <textarea
          rows={4}
          value={source}
          onChange={(e) => setSource(e.target.value)}
          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 text-xs font-mono text-slate-900 dark:text-slate-100"
        />
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => controller.scanSnippet(source, 'interactive-check.ts')}
            className="rounded-lg bg-slate-900 dark:bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white cursor-pointer"
          >
            Run Security Scan
          </button>
          {snap.securityFindings.length > 0 && (
            <button
              type="button"
              onClick={() => controller.clearSecurityFindings()}
              className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              Clear Findings ({snap.securityFindings.length})
            </button>
          )}
        </div>
        {snap.securityFindings.length === 0 ? (
          <p className="text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> 0 findings recorded.
          </p>
        ) : (
          <div className="space-y-2 pt-2">
            {snap.securityFindings.map((f, idx) => (
              <div key={`${f.id}-${idx}`} className="rounded-lg border border-rose-200 dark:border-rose-900/50 bg-rose-50/50 dark:bg-rose-950/20 p-3 text-xs flex items-start gap-2">
                <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <p className="font-medium text-slate-900 dark:text-slate-100">[{f.severity.toUpperCase()}] {f.message}</p>
                  <p className="text-slate-600 dark:text-slate-300">{f.location} — {f.recommendation}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
