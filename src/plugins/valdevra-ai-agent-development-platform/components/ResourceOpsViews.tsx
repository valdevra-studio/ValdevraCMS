import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Copy,
  Download,
  FlaskConical,
  Play,
  Plus,
  RefreshCw,
  Search,
  Server,
  ShieldAlert,
  Trash2,
  Upload,
} from '@/src/valdevra/iconsReact';
import type { AiPlatformState, KnowledgeSearchResult, MemoryScope, ToolExecutionResult } from '../core/contracts';
import { VALDEVRA_AGENT_SDK_PACKAGES } from '../core/defaults';
import {
  containsEmbeddedSecret,
  parseSafeJson,
  validateWorkspaceProject,
  type WorkspaceProjectValidationReport,
} from '../core/ioValidation';
import type { AiPlatformController } from '../core/platformController';
import {
  computeExecutionMetrics,
  generateDeploymentManifest,
  validateEvaluationRegex,
} from '../core/runtimeEngine';
import {
  callServerMcpRpc,
  fetchLiveA2aAgentCard,
  fetchServerAiAudit,
  fetchServerAiStatus,
  sendServerA2aTask,
  testServerProvider,
  type ServerAiAuditPayload,
  type ServerAiStatusPayload,
  type ServerProviderKind,
  type ServerProviderProbePayload,
} from '../core/serverApi';

interface SubViewProps {
  controller: AiPlatformController;
  state: AiPlatformState;
  canManage: boolean;
}

export function ModelHubView({ controller, state, canManage }: SubViewProps) {
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [serverStatus, setServerStatus] = useState<ServerAiStatusPayload | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(false);
  const [probingId, setProbingId] = useState<string | null>(null);
  const [probeResults, setProbeResults] = useState<Record<string, ServerProviderProbePayload>>({});
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'enabled' | 'configured' | 'disabled'>('all');

  const refreshStatus = async () => {
    setLoadingStatus(true);
    const res = await fetchServerAiStatus();
    if (res.ok && res.data) {
      setServerStatus(res.data);
      setErrorMsg(null);
    } else if (res.status !== 0) {
      setErrorMsg(res.error ?? 'Unable to load server provider status.');
    }
    setLoadingStatus(false);
  };

  useEffect(() => {
    let active = true;
    void fetchServerAiStatus().then((res) => {
      if (!active) return;
      if (res.ok && res.data) {
        setServerStatus(res.data);
        setErrorMsg(null);
      } else if (res.status !== 0) {
        setErrorMsg(res.error ?? 'Unable to load server provider status.');
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const handleTestProvider = async (providerId: string, providerType: string, envSecretRef: string) => {
    if (
      providerType !== 'openai' &&
      providerType !== 'gemini' &&
      providerType !== 'anthropic' &&
      providerType !== 'ollama'
    ) {
      setErrorMsg(`Provider type "${providerType}" does not support server probes yet.`);
      return;
    }
    setProbingId(providerId);
    const res = await testServerProvider(providerType as ServerProviderKind, envSecretRef);
    if (res.ok && res.data) {
      setProbeResults((prev) => ({ ...prev, [providerId]: res.data! }));
      setErrorMsg(null);
    } else {
      setErrorMsg(res.error ?? 'Provider probe failed.');
    }
    setProbingId(null);
  };

  const enabledCount = state.providers.filter((p) => p.enabled).length;
  const serverConfiguredCount = state.providers.filter(
    (p) => serverStatus?.providers.find((sp) => sp.type === p.type)?.configured
  ).length;
  const reachableCount = Object.values(probeResults).filter((r) => r.reachable).length;

  const q = searchQuery.trim().toLowerCase();
  const visibleProviders = state.providers.filter((p) => {
    const live = serverStatus?.providers.find((sp) => sp.type === p.type);
    if (statusFilter === 'enabled' && !p.enabled) return false;
    if (statusFilter === 'disabled' && p.enabled) return false;
    if (statusFilter === 'configured' && !live?.configured && p.status !== 'env-ref-set') return false;
    if (!q) return true;
    return `${p.name} ${p.type} ${p.baseUrl} ${p.models.join(' ')} ${p.capabilities.join(' ')}`.toLowerCase().includes(q);
  });

  const exportProvidersJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      count: visibleProviders.length,
      providers: visibleProviders.map((p) => ({
        ...p,
        envSecretRef: containsEmbeddedSecret(p.envSecretRef) ? '' : p.envSecretRef,
      })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `valdevra-ai-providers-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Model Hub</h2>
          <p className="text-xs text-slate-600">
            Provider-neutral adapter registry. External AI providers are optional; API keys stay exclusively in server-side environment variables.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search providers..."
              aria-label="Search providers"
              className="rounded-md border border-slate-300 bg-white pl-7 pr-2.5 py-1.5 text-xs"
            />
          </div>
          <select
            aria-label="Filter providers by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
            className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
          >
            <option value="all">All ({state.providers.length})</option>
            <option value="enabled">Enabled ({enabledCount})</option>
            <option value="configured">Env Configured</option>
            <option value="disabled">Disabled</option>
          </select>
          <button
            type="button"
            onClick={exportProvidersJson}
            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" /> Export
          </button>
          <button
            type="button"
            onClick={() => void refreshStatus()}
            disabled={loadingStatus}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingStatus ? 'animate-spin' : ''}`} />
            Refresh Server Status
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <p className="text-[11px] uppercase text-slate-500">Adapters</p>
          <p className="text-xl font-bold tabular-nums text-slate-900">{state.providers.length}</p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <p className="text-[11px] uppercase text-slate-500">Enabled</p>
          <p className="text-xl font-bold tabular-nums text-slate-900">{enabledCount}</p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <p className="text-[11px] uppercase text-slate-500">Server Env Set</p>
          <p className="text-xl font-bold tabular-nums text-emerald-700">{serverConfiguredCount}</p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <p className="text-[11px] uppercase text-slate-500">Probe Reachable</p>
          <p className="text-xl font-bold tabular-nums text-sky-700">{reachableCount}</p>
        </div>
      </div>

      {errorMsg ? (
        <div className="rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-900">{errorMsg}</div>
      ) : null}
      {visibleProviders.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
          No providers match the current filter.
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {visibleProviders.map((p) => {
            const live = serverStatus?.providers.find((sp) => sp.type === p.type);
            const probe = probeResults[p.id];
            return (
              <div key={p.id} className="rounded-lg border border-slate-200 bg-white p-4 space-y-3 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-slate-900">{p.name}</h3>
                    <p className="font-mono text-[11px] text-slate-500 truncate">
                      {p.type} · {live?.defaultModel ?? p.models[0] ?? 'custom'}
                    </p>
                  </div>
                  <span
                    className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase shrink-0 ${
                      live?.configured
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                        : p.status === 'env-ref-set'
                          ? 'border-sky-200 bg-sky-50 text-sky-800'
                          : 'border-slate-200 bg-slate-100 text-slate-600'
                    }`}
                  >
                    {live?.configured
                      ? 'Server Env Set'
                      : live
                        ? 'Not Set on Server'
                        : p.status === 'env-ref-set'
                          ? 'Env Ref Configured'
                          : 'Not Connected'}
                  </span>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <label className="block space-y-1">
                    <span className="font-medium text-slate-700">Server Env Variable Name</span>
                    <input
                      type="text"
                      disabled={!canManage}
                      value={p.envSecretRef}
                      onChange={(e) => {
                        const res = controller.updateProvider(p.id, { envSecretRef: e.target.value });
                        setErrorMsg(res.ok ? null : res.error ?? 'Invalid env ref.');
                      }}
                      className="w-full rounded border border-slate-300 px-2.5 py-1.5 font-mono text-xs"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="font-medium text-slate-700">Base Endpoint URL</span>
                    <input
                      type="url"
                      disabled={!canManage}
                      value={p.baseUrl}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val.trim()) {
                          try {
                            const parsed = new URL(val.trim());
                            if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
                              setErrorMsg('Provider base URL must start with http:// or https://.');
                              return;
                            }
                          } catch {
                            // Allow in-progress typing without hard-blocking; error shown on non-URL only if complete
                          }
                        }
                        const res = controller.updateProvider(p.id, { baseUrl: val });
                        setErrorMsg(res.ok ? null : res.error ?? 'Invalid endpoint URL.');
                      }}
                      className="w-full rounded border border-slate-300 px-2.5 py-1.5 font-mono text-xs"
                    />
                  </label>
                </div>
                <p className="text-[11px] text-slate-500">{p.notes}</p>
                {probe ? (
                  <div
                    className={`rounded border px-2.5 py-1.5 text-[11px] ${
                      probe.reachable
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                        : 'border-amber-200 bg-amber-50 text-amber-900'
                    }`}
                  >
                    {probe.message}
                  </div>
                ) : null}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  <span className="text-[11px] text-slate-500">
                    Capabilities: {p.capabilities.join(', ')}
                  </span>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      disabled={probingId === p.id}
                      onClick={() => void handleTestProvider(p.id, p.type, p.envSecretRef)}
                      className="rounded border border-slate-300 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-800 hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
                    >
                      {probingId === p.id ? 'Testing...' : 'Test Connection'}
                    </button>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        disabled={!canManage}
                        checked={p.enabled}
                        onChange={(e) => controller.updateProvider(p.id, { enabled: e.target.checked })}
                      />
                      <span>Enable</span>
                    </label>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function ToolHubView({ controller, state, canManage }: SubViewProps) {
  const [selectedId, setSelectedId] = useState(state.tools[0]?.id ?? '');
  const [toolQuery, setToolQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [argsJson, setArgsJson] = useState('{"expression":"(12 + 8) * 3"}');
  const [testResult, setTestResult] = useState<ToolExecutionResult | null>(null);
  const [registerError, setRegisterError] = useState<string | null>(null);
  const [newToolName, setNewToolName] = useState('');
  const [newToolDesc, setNewToolDesc] = useState('');
  const [newToolKind, setNewToolKind] = useState<'custom-template' | 'http-spec'>('custom-template');
  const [newToolTemplate, setNewToolTemplate] = useState('Processed: {{input}}');
  const [newToolRequireApproval, setNewToolRequireApproval] = useState(false);
  const [copiedOutput, setCopiedOutput] = useState(false);

  const enabledToolsCount = state.tools.filter((t) => t.enabled).length;
  const categories = Array.from(new Set(state.tools.map((t) => t.category))).sort();
  const visibleTools = state.tools.filter((t) => {
    if (categoryFilter !== 'all' && t.category !== categoryFilter) return false;
    const q = toolQuery.trim().toLowerCase();
    return !q || t.name.toLowerCase().includes(q) || t.id.toLowerCase().includes(q) || t.description.toLowerCase().includes(q);
  });
  const selected = state.tools.find((t) => t.id === selectedId) ?? visibleTools[0] ?? state.tools[0];

  const resetArgsToDefaults = (tool = selected) => {
    if (!tool) return;
    const defaults: Record<string, string> = {};
    for (const p of tool.parameters) defaults[p.name] = p.defaultValue ?? '';
    setArgsJson(JSON.stringify(defaults, null, 2));
  };

  const exportToolsJson = () => {
    const blob = new Blob(
      [JSON.stringify({ exportedAt: new Date().toISOString(), count: visibleTools.length, tools: visibleTools }, null, 2)],
      { type: 'application/json;charset=utf-8' }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `valdevra-ai-tools-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const runTest = async () => {
    if (!selected) return;
    const safe = parseSafeJson(argsJson || '{}');
    if (!safe.ok || !safe.value || typeof safe.value !== 'object' || Array.isArray(safe.value)) {
      setTestResult({
        toolId: selected.id,
        ok: false,
        output: null,
        error: safe.ok
          ? 'Invalid JSON arguments: expected a plain JSON object.'
          : `Invalid JSON arguments: ${safe.error}`,
        durationMs: 0,
      });
      return;
    }
    setTestResult(await controller.testTool(selected.id, safe.value as Record<string, unknown>));
  };

  const handleRegisterTool = () => {
    if (!canManage || !newToolName.trim()) return;
    const isHttp = newToolKind === 'http-spec';
    const specValue = newToolTemplate.trim();
    if (containsEmbeddedSecret(specValue) || containsEmbeddedSecret(newToolDesc)) {
      setRegisterError('Tool definition cannot contain raw API keys or secrets.');
      return;
    }
    if (isHttp) {
      const targetUrl = specValue || 'https://api.example.com/hook';
      try {
        const parsed = new URL(targetUrl);
        if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
          setRegisterError('HTTP tool endpoint must use http:// or https://.');
          return;
        }
      } catch {
        setRegisterError('HTTP tool endpoint must be a valid URL.');
        return;
      }
    }
    setRegisterError(null);
    const slug = newToolName.toLowerCase().trim().replace(/[^a-z0-9]+/g, '.').replace(/^\.+|\.+$/g, '');
    const saved = controller.saveTool({
      id: `${isHttp ? 'http' : 'custom'}.${slug || Date.now().toString(36)}`,
      name: newToolName.trim(),
      description: newToolDesc.trim() || (isHttp ? 'HTTP tool specification (requires server-side proxy allowlist).' : 'Custom template tool registered inside Tool Hub.'),
      category: isHttp ? 'http' : 'custom',
      kind: newToolKind,
      parameters: [{ name: 'input', type: 'string', required: false, description: 'Input value', defaultValue: 'hello' }],
      permissions: isHttp ? ['network:proxy'] : [],
      timeoutMs: 5000,
      retryCount: 0,
      requireApproval: isHttp ? true : newToolRequireApproval,
      ...(isHttp
        ? { endpointUrl: specValue || 'https://api.example.com/hook' }
        : { templateOutput: specValue || '{{input}}' }),
      enabled: true,
    });
    setSelectedId(saved.id);
    setArgsJson(JSON.stringify({ input: 'hello' }, null, 2));
    setNewToolName('');
    setNewToolDesc('');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Tool Hub</h2>
          <p className="text-xs text-slate-600">Execute and verify real zero-dependency native tools or register validated custom tool specs.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-[11px] text-slate-700">
            {visibleTools.length}/{state.tools.length} tools · {enabledToolsCount} enabled
          </span>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={toolQuery}
              onChange={(e) => setToolQuery(e.target.value)}
              placeholder="Search tools..."
              aria-label="Search tools"
              className="rounded-md border border-slate-300 bg-white pl-7 pr-2.5 py-1.5 text-xs"
            />
          </div>
          <select
            aria-label="Filter tools by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
          >
            <option value="all">All categories</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>{cat}</option>
            ))}
          </select>
          <button
            type="button"
            disabled={visibleTools.length === 0}
            onClick={exportToolsJson}
            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 disabled:opacity-40 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" /> Export
          </button>
        </div>
      </div>
      {registerError ? (
        <p className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">{registerError}</p>
      ) : null}
      <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-2 text-xs">
        <div className="grid gap-2 sm:grid-cols-5">
          <input type="text" value={newToolName} onChange={(e) => setNewToolName(e.target.value)} placeholder="Tool name" className="rounded border border-slate-300 px-2.5 py-1.5" />
          <select value={newToolKind} onChange={(e) => {
            const next = e.target.value as 'custom-template' | 'http-spec';
            setNewToolKind(next);
            setNewToolTemplate(next === 'http-spec' ? 'https://api.example.com/hook' : 'Processed: {{input}}');
          }} className="rounded border border-slate-300 px-2 py-1.5">
            <option value="custom-template">Custom Template</option>
            <option value="http-spec">HTTP Spec (Proxy)</option>
          </select>
          <input type="text" value={newToolDesc} onChange={(e) => setNewToolDesc(e.target.value)} placeholder="Description" className="rounded border border-slate-300 px-2.5 py-1.5" />
          <input type="text" value={newToolTemplate} onChange={(e) => setNewToolTemplate(e.target.value)} placeholder={newToolKind === 'http-spec' ? 'Endpoint URL spec' : 'Template (e.g. {{input}})'} className="rounded border border-slate-300 px-2.5 py-1.5 font-mono" />
          <button type="button" disabled={!canManage || !newToolName.trim()} onClick={handleRegisterTool} className="inline-flex items-center justify-center gap-1 rounded bg-slate-900 px-3 py-1.5 font-semibold text-white disabled:opacity-40 cursor-pointer">
            <Plus className="h-3.5 w-3.5" /> Register Tool
          </button>
        </div>
        <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600">
          <input
            type="checkbox"
            checked={newToolKind === 'http-spec' ? true : newToolRequireApproval}
            disabled={newToolKind === 'http-spec'}
            onChange={(e) => setNewToolRequireApproval(e.target.checked)}
          />
          <span>Require operator approval before executing (always enforced for HTTP specs)</span>
        </label>
      </div>
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="lg:col-span-7 space-y-2.5">
          {visibleTools.length === 0 ? (
            <div className="rounded-lg border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
              No tools match your current filter.
            </div>
          ) : (
            visibleTools.map((tool) => (
              <div
                key={tool.id}
                onClick={() => {
                  setSelectedId(tool.id);
                  resetArgsToDefaults(tool);
                }}
                className={`rounded-lg border p-3.5 cursor-pointer ${
                  selected?.id === tool.id ? 'border-slate-900 bg-white' : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{tool.name}</p>
                    <p className="font-mono text-[11px] text-slate-500">
                      {tool.id} · {tool.category} · {tool.kind}
                      {tool.requireApproval ? ' · approval required' : ''}
                    </p>
                    <p className="text-xs text-slate-600 mt-1">{tool.description}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0" onClick={(e) => e.stopPropagation()}>
                    <label className="inline-flex items-center gap-1.5 text-xs">
                      <input
                        type="checkbox"
                        disabled={!canManage}
                        checked={tool.enabled}
                        onChange={(e) => controller.toggleTool(tool.id, e.target.checked)}
                      />
                      <span>Enabled</span>
                    </label>
                    {tool.kind !== 'builtin' ? (
                      <button
                        type="button"
                        disabled={!canManage}
                        onClick={() => controller.deleteTool(tool.id)}
                        className="text-rose-700 cursor-pointer"
                        aria-label={`Delete ${tool.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    ) : null}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
        <div className="lg:col-span-5 rounded-lg border border-slate-200 bg-white p-4 space-y-3 h-fit">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900">Tool Tester: {selected?.name}</h3>
            {selected ? (
              <button
                type="button"
                onClick={() => resetArgsToDefaults(selected)}
                className="text-[11px] font-medium text-slate-600 hover:underline cursor-pointer"
              >
                Reset Defaults
              </button>
            ) : null}
          </div>
          {selected && selected.parameters.length > 0 ? (
            <div className="rounded border border-slate-200 bg-slate-50 p-2.5 space-y-1 text-[11px]">
              <p className="font-semibold text-slate-700">Parameters</p>
              {selected.parameters.map((p) => (
                <p key={p.name} className="font-mono text-slate-600">
                  {p.name} ({p.type}{p.required ? ', required' : ''}): <span className="font-sans">{p.description}</span>
                </p>
              ))}
            </div>
          ) : null}
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="tool-tester-args" className="text-[11px] font-semibold text-slate-700">
              Arguments (JSON)
            </label>
            <button
              type="button"
              onClick={() => {
                const parsed = parseSafeJson(argsJson || '{}');
                if (parsed.ok) setArgsJson(JSON.stringify(parsed.value, null, 2));
              }}
              className="text-[11px] font-medium text-slate-600 hover:underline cursor-pointer"
            >
              Format JSON
            </button>
          </div>
          <textarea
            id="tool-tester-args"
            rows={5}
            value={argsJson}
            onChange={(e) => setArgsJson(e.target.value)}
            className="w-full rounded border border-slate-300 p-2 font-mono text-xs"
          />
          <button
            type="button"
            disabled={!selected}
            onClick={runTest}
            className="inline-flex items-center gap-1.5 rounded bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
          >
            <Play className="h-3.5 w-3.5" /> Execute Tool
          </button>
          {testResult ? (
            <div className="space-y-1 pt-2 border-t border-slate-100 text-xs">
              <div className="flex items-center justify-between gap-2">
                <p className={testResult.ok ? 'font-semibold text-emerald-700' : 'font-semibold text-red-700'}>
                  {testResult.ok ? `OK (${testResult.durationMs}ms)` : `ERROR (${testResult.durationMs}ms)`}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    const txt = testResult.ok ? JSON.stringify(testResult.output, null, 2) : (testResult.error ?? '');
                    if (typeof navigator !== 'undefined' && navigator.clipboard) {
                      void navigator.clipboard.writeText(txt).then(() => {
                        setCopiedOutput(true);
                        window.setTimeout(() => setCopiedOutput(false), 1500);
                      });
                    }
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  <Copy className="h-3 w-3" /> {copiedOutput ? 'Copied' : 'Copy Output'}
                </button>
              </div>
              <pre className="whitespace-pre-wrap break-words rounded bg-slate-950 p-2.5 text-[11px] text-slate-100 font-mono max-h-60 overflow-auto">
                {testResult.ok ? JSON.stringify(testResult.output, null, 2) : testResult.error}
              </pre>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export function MemoryView({ controller, state, canManage }: SubViewProps) {
  const [scope, setScope] = useState<MemoryScope>('session');
  const [namespace, setNamespace] = useState('default');
  const [filterScope, setFilterScope] = useState<'all' | MemoryScope>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [key, setKey] = useState('');
  const [value, setValue] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingValue, setEditingValue] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const [copiedMemId, setCopiedMemId] = useState<string | null>(null);

  const copyMemoryValue = (id: string, text: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(text).then(() => {
        setCopiedMemId(id);
        window.setTimeout(() => setCopiedMemId((prev) => (prev === id ? null : prev)), 1500);
      });
    }
  };

  const handleAdd = () => {
    if (!canManage || !key.trim() || !value.trim()) return;
    controller.addMemoryEntry({
      scope,
      namespace: namespace.trim() || 'default',
      key: key.trim(),
      value: value.trim(),
      tags: [scope],
    });
    setKey('');
    setValue('');
  };

  const visible = state.memory.filter((m) => {
    if (filterScope !== 'all' && m.scope !== filterScope) return false;
    const q = searchTerm.trim().toLowerCase();
    return !q || m.key.toLowerCase().includes(q) || m.value.toLowerCase().includes(q) || m.namespace.toLowerCase().includes(q);
  });

  const exportMemoryJson = () => {
    const blob = new Blob(
      [JSON.stringify({ exportedAt: new Date().toISOString(), count: visible.length, entries: visible }, null, 2)],
      { type: 'application/json;charset=utf-8' }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `valdevra-ai-memory-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Memory System</h2>
          <p className="text-xs text-slate-600">Inspect, search, edit, export, and clear scoped working, session, episodic, semantic, and procedural records.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-[11px] text-slate-700">
            {visible.length}/{state.memory.length} entries
          </span>
          <button
            type="button"
            disabled={visible.length === 0}
            onClick={exportMemoryJson}
            className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 disabled:opacity-40 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" /> Export JSON
          </button>
          {confirmClear ? (
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  controller.clearMemory(filterScope === 'all' ? undefined : filterScope);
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
              disabled={!canManage || state.memory.length === 0}
              onClick={() => setConfirmClear(true)}
              className="rounded border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-800 disabled:opacity-40 cursor-pointer"
            >
              Clear {filterScope === 'all' ? 'All' : filterScope}
            </button>
          )}
        </div>
      </div>
      <div className="rounded-lg border border-slate-200 bg-white p-3 grid gap-2 sm:grid-cols-5">
        <select value={scope} onChange={(e) => setScope(e.target.value as MemoryScope)} className="rounded border border-slate-300 px-2 py-1.5 text-xs">
          <option value="working">working</option>
          <option value="session">session</option>
          <option value="episodic">episodic</option>
          <option value="semantic">semantic</option>
          <option value="procedural">procedural</option>
        </select>
        <input type="text" value={namespace} onChange={(e) => setNamespace(e.target.value)} placeholder="Namespace" className="rounded border border-slate-300 px-2.5 py-1.5 text-xs" />
        <input type="text" value={key} onChange={(e) => setKey(e.target.value)} placeholder="Key" className="rounded border border-slate-300 px-2.5 py-1.5 text-xs" />
        <input type="text" value={value} onChange={(e) => setValue(e.target.value)} placeholder="Value" className="rounded border border-slate-300 px-2.5 py-1.5 text-xs" />
        <button type="button" disabled={!canManage || !key.trim() || !value.trim()} onClick={handleAdd} className="rounded bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40 cursor-pointer">Add Memory</button>
      </div>
      <div className="flex flex-wrap gap-2">
        <select value={filterScope} onChange={(e) => setFilterScope(e.target.value as typeof filterScope)} className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs">
          <option value="all">All Scopes</option>
          <option value="working">working</option>
          <option value="session">session</option>
          <option value="episodic">episodic</option>
          <option value="semantic">semantic</option>
          <option value="procedural">procedural</option>
        </select>
        <input type="search" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} placeholder="Search memory..." className="flex-1 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs" />
      </div>
      {visible.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">No memory entries match.</div>
      ) : (
        <div className="space-y-2">
          {visible.map((m) => {
            const isEditing = editingId === m.id;
            return (
              <div key={m.id} className="rounded-lg border border-slate-200 bg-white p-3 space-y-2 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="font-mono font-semibold text-slate-900">
                      {m.scope} / {m.namespace} :: {m.key}
                    </p>
                    {isEditing ? (
                      <div className="mt-1.5 flex flex-wrap gap-2">
                        <input
                          type="text"
                          value={editingValue}
                          onChange={(e) => setEditingValue(e.target.value)}
                          aria-label={`Edit value for ${m.key}`}
                          className="min-w-[200px] flex-1 rounded border border-slate-300 px-2.5 py-1 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (editingValue.trim()) {
                              controller.updateMemoryEntry(m.id, { value: editingValue.trim() });
                            }
                            setEditingId(null);
                          }}
                          className="rounded bg-emerald-700 px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] text-slate-700 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <>
                        <p className="text-slate-600 mt-0.5 break-words">{m.value}</p>
                        {m.tags.length > 0 ? (
                          <div className="mt-1 flex flex-wrap gap-1">
                            {m.tags.map((tag) => (
                              <span key={tag} className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] text-slate-500">
                                #{tag}
                              </span>
                            ))}
                          </div>
                        ) : null}
                      </>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {!isEditing ? (
                      <button
                        type="button"
                        onClick={() => copyMemoryValue(m.id, m.value)}
                        className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900 cursor-pointer"
                      >
                        <Copy className="h-3 w-3" /> {copiedMemId === m.id ? 'Copied' : 'Copy'}
                      </button>
                    ) : null}
                    {!isEditing && canManage ? (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(m.id);
                          setEditingValue(m.value);
                        }}
                        className="text-slate-700 hover:underline cursor-pointer"
                      >
                        Edit
                      </button>
                    ) : null}
                    <button type="button" disabled={!canManage} onClick={() => controller.deleteMemoryEntry(m.id)} className="text-rose-700 hover:underline cursor-pointer">
                      Delete
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

const MAX_UPLOAD_DOC_BYTES = 512 * 1024;

export function KnowledgeView({ controller, state, canManage }: SubViewProps) {
  const [selectedKbId, setSelectedKbId] = useState(state.knowledgeBases[0]?.id ?? '');
  const [newKbName, setNewKbName] = useState('');
  const [docTitle, setDocTitle] = useState('');
  const [docContent, setDocContent] = useState('');
  const [query, setQuery] = useState('master plugin');
  const [results, setResults] = useState<KnowledgeSearchResult[]>([]);
  const [syncMsg, setSyncMsg] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const activeKb = state.knowledgeBases.find((k) => k.id === selectedKbId) ?? state.knowledgeBases[0];
  const totalChunks = activeKb ? activeKb.documents.reduce((sum, d) => sum + d.chunkCount, 0) : 0;
  const allDocsCount = state.knowledgeBases.reduce((sum, kb) => sum + kb.documents.length, 0);
  const allChunksCount = state.knowledgeBases.reduce(
    (sum, kb) => sum + kb.documents.reduce((dSum, d) => dSum + d.chunkCount, 0),
    0
  );

  const handleIngest = () => {
    if (!activeKb || !canManage || !docTitle.trim() || !docContent.trim()) return;
    controller.ingestDocument(activeKb.id, docTitle.trim(), 'manual', docContent.trim());
    setDocTitle('');
    setDocContent('');
    setSyncMsg({ tone: 'ok', text: 'Document ingested and indexed.' });
  };

  const handleUploadDoc = async (file: File | null) => {
    if (!file || !activeKb || !canManage) return;
    if (file.size > MAX_UPLOAD_DOC_BYTES) {
      setSyncMsg({ tone: 'error', text: 'File exceeds the 512 KB upload limit.' });
      return;
    }
    try {
      const text = await file.text();
      if (!text.trim()) {
        setSyncMsg({ tone: 'error', text: 'Uploaded file is empty.' });
        return;
      }
      controller.ingestDocument(activeKb.id, file.name, 'file-upload', text);
      setSyncMsg({ tone: 'ok', text: `Uploaded and chunked "${file.name}".` });
    } catch {
      setSyncMsg({ tone: 'error', text: 'Could not read the selected file.' });
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Knowledge & RAG</h2>
          <p className="text-xs text-slate-600">Zero-dependency document ingestion, local file upload, chunking, CMS sync, and TF-cosine citation search.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-[11px] text-slate-700">
            {state.knowledgeBases.length} KBs · {allDocsCount} docs · {allChunksCount} chunks
          </span>
          <input type="text" value={newKbName} onChange={(e) => setNewKbName(e.target.value)} placeholder="New KB name..." className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs" />
          <button
            type="button"
            disabled={!canManage || !newKbName.trim()}
            onClick={() => {
              const kb = controller.createKnowledgeBase(newKbName.trim(), 'Custom knowledge base');
              setSelectedKbId(kb.id);
              setNewKbName('');
            }}
            className="rounded bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white disabled:opacity-40 cursor-pointer"
          >
            Create KB
          </button>
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Ingest Document</h3>
              <p className="text-[11px] text-slate-500">{activeKb?.documents.length ?? 0} document(s) · {totalChunks} indexed chunk(s)</p>
            </div>
            <div className="flex items-center gap-1.5">
              <select value={activeKb?.id ?? ''} onChange={(e) => setSelectedKbId(e.target.value)} className="rounded border border-slate-300 px-2 py-1 text-xs">
                {state.knowledgeBases.map((kb) => (
                  <option key={kb.id} value={kb.id}>{kb.name} ({kb.documents.length} docs)</option>
                ))}
              </select>
              {activeKb && state.knowledgeBases.length > 1 ? (
                <button
                  type="button"
                  disabled={!canManage}
                  onClick={() => {
                    const remaining = state.knowledgeBases.find((k) => k.id !== activeKb.id);
                    controller.deleteKnowledgeBase(activeKb.id);
                    setSelectedKbId(remaining?.id ?? '');
                    setResults([]);
                  }}
                  className="text-rose-700 cursor-pointer"
                  aria-label="Delete knowledge base"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              ) : null}
            </div>
          </div>
          <input type="text" value={docTitle} onChange={(e) => setDocTitle(e.target.value)} placeholder="Document title" className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs" />
          <textarea rows={4} value={docContent} onChange={(e) => setDocContent(e.target.value)} placeholder="Paste content to chunk & index..." className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs" />
          <input
            ref={uploadInputRef}
            type="file"
            accept=".txt,.md,.markdown,.json,.csv,text/plain,text/markdown,application/json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0] ?? null;
              e.target.value = '';
              void handleUploadDoc(file);
            }}
          />
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" disabled={!canManage || !activeKb || !docTitle.trim() || !docContent.trim()} onClick={handleIngest} className="inline-flex items-center gap-1.5 rounded bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40 cursor-pointer">
              <Plus className="h-3.5 w-3.5" /> Ingest & Chunk
            </button>
            <button
              type="button"
              disabled={!canManage || !activeKb}
              onClick={() => uploadInputRef.current?.click()}
              className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 disabled:opacity-40 cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5" /> Upload File
            </button>
            <button
              type="button"
              disabled={!canManage || !activeKb}
              onClick={async () => {
                if (!activeKb) return;
                const count = await controller.importCmsContentToKnowledgeBase(activeKb.id);
                setSyncMsg({ tone: 'ok', text: `Imported ${count} new CMS entry(ies).` });
              }}
              className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 cursor-pointer"
            >
              Sync CMS Content
            </button>
          </div>
          {syncMsg ? (
            <p className={`text-[11px] ${syncMsg.tone === 'error' ? 'text-rose-700' : 'text-emerald-700'}`}>
              {syncMsg.text}
            </p>
          ) : null}
          <div className="space-y-1.5 pt-2 border-t border-slate-100">
            {activeKb && activeKb.documents.length === 0 ? (
              <p className="text-[11px] text-slate-500">No documents indexed in this knowledge base yet.</p>
            ) : (
              activeKb?.documents.map((doc) => (
                <div key={doc.id} className="flex items-center justify-between text-xs rounded bg-slate-50 px-2.5 py-1.5">
                  <span className="truncate font-medium text-slate-800">{doc.title} ({doc.chunkCount} chunks · {doc.source})</span>
                  <button type="button" disabled={!canManage} onClick={() => controller.deleteDocument(activeKb.id, doc.id)} className="text-rose-700 cursor-pointer" aria-label={`Delete ${doc.title}`}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900">Citation Search</h3>
            {results.length > 0 ? (
              <button
                type="button"
                onClick={() => setResults([])}
                className="text-[11px] font-medium text-slate-600 hover:text-slate-900 underline cursor-pointer"
              >
                Clear results
              </button>
            ) : null}
          </div>
          <div className="flex gap-2">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && query.trim()) {
                  e.preventDefault();
                  setResults(controller.queryKnowledge(query, activeKb ? [activeKb.id] : undefined));
                }
              }}
              placeholder="Search knowledge base..."
              className="flex-1 rounded border border-slate-300 px-2.5 py-1.5 text-xs"
            />
            <button type="button" onClick={() => setResults(controller.queryKnowledge(query, activeKb ? [activeKb.id] : undefined))} className="inline-flex items-center gap-1 rounded bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer">
              <Search className="h-3.5 w-3.5" /> Search
            </button>
          </div>
          <div className="space-y-2">
            {results.length === 0 ? (
              <p className="text-xs text-slate-500">Run a search query to inspect ranked citations.</p>
            ) : (
              results.map((r) => {
                const pct = Math.max(4, Math.min(100, Math.round(r.score * 100)));
                return (
                  <div key={r.chunkId} className="rounded border border-slate-200 bg-slate-50 p-2.5 text-xs space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900 truncate">{r.documentTitle} #{r.chunkIndex}</span>
                      <span className="font-mono text-[11px] text-emerald-700 shrink-0">score {r.score}</span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                      <div className="h-full bg-emerald-600" style={{ width: `${pct}%` }} />
                    </div>
                    <p className="text-slate-600">{r.excerpt}</p>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function ArtifactsView({ controller, state, canManage }: SubViewProps) {
  const [name, setName] = useState('');
  const [kind, setKind] = useState<'document' | 'code' | 'report' | 'json' | 'log'>('document');
  const [filterKind, setFilterKind] = useState<'all' | 'document' | 'code' | 'report' | 'json' | 'log'>('all');
  const [artifactQuery, setArtifactQuery] = useState('');
  const [content, setContent] = useState('');
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [uploadErr, setUploadErr] = useState<string | null>(null);
  const [copiedArtId, setCopiedArtId] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const formatBytes = (bytes: number) => (bytes >= 1024 ? `${(bytes / 1024).toFixed(1)} KB` : `${bytes} B`);
  const totalBytes = state.artifacts.reduce((sum, a) => sum + a.sizeBytes, 0);

  const copyArtifact = (id: string, text: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(text).then(() => {
        setCopiedArtId(id);
        window.setTimeout(() => setCopiedArtId((prev) => (prev === id ? null : prev)), 1500);
      });
    }
  };

  const download = (filename: string, text: string) => {
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleUploadArtifact = async (file: File | null) => {
    if (!file || !canManage) return;
    if (file.size > MAX_UPLOAD_DOC_BYTES) {
      setUploadErr('Artifact file exceeds the 512 KB upload limit.');
      return;
    }
    try {
      const text = await file.text();
      const inferredKind: typeof kind = file.name.endsWith('.json')
        ? 'json'
        : /\.(ts|tsx|js|jsx|py|sh|css|html)$/i.test(file.name)
          ? 'code'
          : file.name.endsWith('.log')
            ? 'log'
            : 'document';
      controller.saveArtifact({
        name: file.name,
        kind: inferredKind,
        content: text,
        mimeType: inferredKind === 'json' ? 'application/json' : 'text/plain',
      });
      setUploadErr(null);
    } catch {
      setUploadErr('Could not read the selected artifact file.');
    }
  };

  const visible = state.artifacts.filter((a) => {
    if (filterKind !== 'all' && a.kind !== filterKind) return false;
    const q = artifactQuery.trim().toLowerCase();
    return !q || a.name.toLowerCase().includes(q) || a.content.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-lg font-bold text-slate-900">Artifact Manager</h2>
          <span className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[11px] text-slate-700">
            {state.artifacts.length} file(s) · {formatBytes(totalBytes)}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={artifactQuery}
              onChange={(e) => setArtifactQuery(e.target.value)}
              placeholder="Search artifacts..."
              aria-label="Search artifacts"
              className="rounded border border-slate-300 bg-white pl-7 pr-2.5 py-1.5 text-xs"
            />
          </div>
          <select value={filterKind} onChange={(e) => setFilterKind(e.target.value as typeof filterKind)} className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs">
            <option value="all">All Kinds</option>
            <option value="document">Document</option>
            <option value="code">Code</option>
            <option value="report">Report</option>
            <option value="json">JSON</option>
            <option value="log">Log</option>
          </select>
        </div>
      </div>
      {uploadErr ? (
        <p className="rounded border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs text-rose-800">{uploadErr}</p>
      ) : null}
      <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-2">
        <div className="flex flex-wrap gap-2">
          <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="Artifact filename (e.g. report.md)" className="flex-1 min-w-[180px] rounded border border-slate-300 px-2.5 py-1.5 text-xs" />
          <select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} className="rounded border border-slate-300 px-2 py-1.5 text-xs">
            <option value="document">Document</option>
            <option value="code">Code</option>
            <option value="report">Report</option>
            <option value="json">JSON</option>
            <option value="log">Log</option>
          </select>
        </div>
        <textarea rows={3} value={content} onChange={(e) => setContent(e.target.value)} placeholder="Artifact contents..." className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs" />
        <input
          ref={fileRef}
          type="file"
          accept=".txt,.md,.json,.ts,.tsx,.js,.csv,.log,text/plain,application/json"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0] ?? null;
            e.target.value = '';
            void handleUploadArtifact(file);
          }}
        />
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={!canManage || !name.trim()}
            onClick={() => {
              controller.saveArtifact({ name: name.trim(), kind, content, mimeType: kind === 'json' ? 'application/json' : 'text/plain' });
              setName('');
              setContent('');
            }}
            className="rounded bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40 cursor-pointer"
          >
            Save Artifact
          </button>
          <button
            type="button"
            disabled={!canManage}
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 disabled:opacity-40 cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" /> Upload File
          </button>
        </div>
      </div>
      <div className="space-y-2">
        {visible.length === 0 ? (
          <div className="rounded-lg border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">No artifacts match.</div>
        ) : (
          visible.map((art) => (
            <div key={art.id} className="rounded-lg border border-slate-200 bg-white p-3 space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-slate-900">{art.name}</p>
                    <span className="rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] uppercase text-slate-600">
                      {art.kind}
                    </span>
                  </div>
                  <p className="text-slate-500">v{art.version} · {formatBytes(art.sizeBytes)}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => setPreviewId(previewId === art.id ? null : art.id)} className="rounded border border-slate-300 px-2.5 py-1 cursor-pointer">
                    {previewId === art.id ? 'Hide' : 'Edit'}
                  </button>
                  <button type="button" onClick={() => copyArtifact(art.id, art.content)} className="inline-flex items-center gap-1 rounded border border-slate-300 px-2.5 py-1 cursor-pointer">
                    <Copy className="h-3 w-3" /> {copiedArtId === art.id ? 'Copied' : 'Copy'}
                  </button>
                  <button type="button" onClick={() => download(art.name, art.content)} className="inline-flex items-center gap-1 rounded border border-slate-300 px-2.5 py-1 cursor-pointer">
                    <Download className="h-3 w-3" /> Download
                  </button>
                  <button type="button" disabled={!canManage} onClick={() => controller.deleteArtifact(art.id)} className="text-rose-700 cursor-pointer">Delete</button>
                </div>
              </div>
              {previewId === art.id ? (
                <textarea
                  rows={6}
                  disabled={!canManage}
                  value={art.content}
                  onChange={(e) => controller.updateArtifact(art.id, { content: e.target.value })}
                  className="w-full rounded bg-slate-950 p-2.5 font-mono text-[11px] text-slate-100"
                />
              ) : null}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export function EvaluationsView({ controller, state, canManage }: SubViewProps) {
  type EvalAssertionType = 'contains' | 'equals' | 'regex' | 'json_valid' | 'max_latency_ms';
  const [busyId, setBusyId] = useState<string | null>(null);
  const [batchStatus, setBatchStatus] = useState<{ running: boolean; done: number; total: number; summary?: string } | null>(null);
  const [suiteQuery, setSuiteQuery] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [suiteName, setSuiteName] = useState('');
  const [targetType, setTargetType] = useState<'agent' | 'tool'>('tool');
  const [targetId, setTargetId] = useState(state.tools[0]?.id ?? 'math.evaluate');
  const [assertionType, setAssertionType] = useState<EvalAssertionType>('contains');
  const [caseInput, setCaseInput] = useState('4 + 6');
  const [expected, setExpected] = useState('10');
  const [newCaseBySuite, setNewCaseBySuite] = useState<
    Record<string, { name: string; type: EvalAssertionType; input: string; expected: string }>
  >({});

  const targetOptions = targetType === 'tool' ? state.tools : state.agents;

  const filteredSuites = suiteQuery.trim()
    ? state.evaluationSuites.filter((s) => {
        const q = suiteQuery.trim().toLowerCase();
        return (
          s.name.toLowerCase().includes(q) ||
          s.description.toLowerCase().includes(q) ||
          s.targetId.toLowerCase().includes(q)
        );
      })
    : state.evaluationSuites;

  const latestBySuite = new Map<string, { latest: number; delta: number | null }>();
  for (const res of state.evaluationResults) {
    const existing = latestBySuite.get(res.suiteId);
    if (!existing) {
      latestBySuite.set(res.suiteId, { latest: res.scorePercent, delta: null });
    } else if (existing.delta === null) {
      existing.delta = existing.latest - res.scorePercent;
    }
  }

  const handleCreateSuite = () => {
    if (!canManage || !suiteName.trim() || !targetId) return;
    if (assertionType === 'regex') {
      const check = validateEvaluationRegex(expected);
      if (!check.ok) {
        setFormError(check.error);
        return;
      }
    }
    setFormError(null);
    controller.saveEvaluationSuite({
      name: suiteName.trim(),
      description: `Custom deterministic suite targeting ${targetType}:${targetId}`,
      targetType,
      targetId,
      cases: [
        {
          id: `c_${Date.now().toString(36)}`,
          name: 'Case 1',
          input: caseInput,
          assertion: { type: assertionType, expected },
        },
      ],
    });
    setSuiteName('');
  };

  const handleRunAll = async () => {
    if (state.evaluationSuites.length === 0 || batchStatus?.running) return;
    const suites = state.evaluationSuites;
    let passedCases = 0;
    let totalCases = 0;
    setBatchStatus({ running: true, done: 0, total: suites.length });
    for (let i = 0; i < suites.length; i += 1) {
      setBusyId(suites[i].id);
      try {
        const res = await controller.runEvaluation(suites[i].id);
        if (res) {
          passedCases += res.passed;
          totalCases += res.total;
        }
      } finally {
        setBusyId(null);
      }
      setBatchStatus({ running: true, done: i + 1, total: suites.length });
    }
    const pct = totalCases > 0 ? Math.round((passedCases / totalCases) * 100) : 0;
    setBatchStatus({
      running: false,
      done: suites.length,
      total: suites.length,
      summary: `Completed ${suites.length} suite(s): ${passedCases}/${totalCases} cases passed (${pct}%).`,
    });
  };

  const exportEvalResults = () => {
    const blob = new Blob(
      [JSON.stringify({ exportedAt: new Date().toISOString(), suites: state.evaluationSuites, results: state.evaluationResults }, null, 2)],
      { type: 'application/json;charset=utf-8' }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `valdevra-ai-evaluations-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Evaluation Lab</h2>
          <p className="text-xs text-slate-600">Create and execute deterministic test suites with regression tracking against real agents and native tools.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-[11px] text-slate-700">
            {state.evaluationSuites.length} suites · {state.evaluationSuites.reduce((s, x) => s + x.cases.length, 0)} cases · {state.evaluationResults.length} runs
          </span>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={suiteQuery}
              onChange={(e) => setSuiteQuery(e.target.value)}
              placeholder="Filter suites..."
              aria-label="Filter evaluation suites"
              className="rounded-md border border-slate-300 bg-white pl-7 pr-2.5 py-1.5 text-xs"
            />
          </div>
          <button
            type="button"
            disabled={state.evaluationSuites.length === 0 || Boolean(batchStatus?.running)}
            onClick={() => void handleRunAll()}
            className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40 cursor-pointer"
          >
            <Play className="h-3.5 w-3.5" />
            {batchStatus?.running ? `Running ${batchStatus.done}/${batchStatus.total}...` : 'Run All Suites'}
          </button>
          <button
            type="button"
            disabled={state.evaluationSuites.length === 0 && state.evaluationResults.length === 0}
            onClick={exportEvalResults}
            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 disabled:opacity-40 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" /> Export JSON
          </button>
        </div>
      </div>

      {batchStatus?.summary ? (
        <div className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900 flex items-center justify-between gap-2">
          <span>{batchStatus.summary}</span>
          <button type="button" onClick={() => setBatchStatus(null)} className="text-[11px] font-semibold text-emerald-800 cursor-pointer">
            Dismiss
          </button>
        </div>
      ) : null}

      {formError ? (
        <div className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800 flex items-center justify-between gap-2">
          <span>{formError}</span>
          <button type="button" onClick={() => setFormError(null)} className="text-[11px] font-semibold text-rose-700 cursor-pointer">
            Dismiss
          </button>
        </div>
      ) : null}

      <div className="rounded-lg border border-slate-200 bg-white p-3 grid gap-2 sm:grid-cols-6 text-xs">
        <input type="text" value={suiteName} onChange={(e) => setSuiteName(e.target.value)} placeholder="New suite name" className="rounded border border-slate-300 px-2.5 py-1.5" />
        <select value={targetType} onChange={(e) => {
          const next = e.target.value as 'agent' | 'tool';
          setTargetType(next);
          setTargetId(next === 'tool' ? (state.tools[0]?.id ?? '') : (state.agents[0]?.id ?? ''));
        }} className="rounded border border-slate-300 px-2 py-1.5">
          <option value="tool">Tool</option>
          <option value="agent">Agent</option>
        </select>
        <select value={targetId} onChange={(e) => setTargetId(e.target.value)} className="rounded border border-slate-300 px-2 py-1.5">
          {targetOptions.map((opt) => (
            <option key={opt.id} value={opt.id}>{opt.name}</option>
          ))}
        </select>
        <select value={assertionType} onChange={(e) => setAssertionType(e.target.value as EvalAssertionType)} className="rounded border border-slate-300 px-2 py-1.5">
          <option value="contains">contains</option>
          <option value="equals">equals</option>
          <option value="regex">regex</option>
          <option value="json_valid">json_valid</option>
          <option value="max_latency_ms">max_latency_ms</option>
        </select>
        <input type="text" value={caseInput} onChange={(e) => setCaseInput(e.target.value)} placeholder="Test input" className="rounded border border-slate-300 px-2.5 py-1.5" />
        <div className="flex gap-1.5">
          <input type="text" value={expected} onChange={(e) => setExpected(e.target.value)} placeholder={assertionType === 'json_valid' ? 'ignored' : 'Expected'} className="min-w-0 flex-1 rounded border border-slate-300 px-2 py-1.5" />
          <button type="button" disabled={!canManage || !suiteName.trim()} onClick={handleCreateSuite} className="rounded bg-slate-900 px-2.5 py-1.5 font-semibold text-white disabled:opacity-40 cursor-pointer">
            Add
          </button>
        </div>
      </div>

      {filteredSuites.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
          No evaluation suites match your filter.
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {filteredSuites.map((suite) => {
            const draft = newCaseBySuite[suite.id] ?? { name: '', type: 'contains' as EvalAssertionType, input: '', expected: '' };
            const trend = latestBySuite.get(suite.id);
            return (
              <div key={suite.id} className="rounded-lg border border-slate-200 bg-white p-4 space-y-3 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-slate-900">{suite.name}</h3>
                      {trend ? (
                        <span
                          className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                            trend.delta !== null && trend.delta < 0
                              ? 'border-rose-200 bg-rose-50 text-rose-800'
                              : trend.delta !== null && trend.delta > 0
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                : 'border-slate-200 bg-slate-50 text-slate-700'
                          }`}
                        >
                          {trend.latest}%{trend.delta !== null && trend.delta !== 0 ? ` (${trend.delta > 0 ? '+' : ''}${trend.delta}%)` : ''}
                        </span>
                      ) : null}
                    </div>
                    <p className="text-slate-600">{suite.description}</p>
                    <p className="font-mono text-[11px] text-slate-500 mt-1">
                      Target: {suite.targetType}:{' '}
                      <span className="font-sans font-medium text-slate-700">
                        {(suite.targetType === 'tool'
                          ? state.tools.find((t) => t.id === suite.targetId)?.name
                          : state.agents.find((a) => a.id === suite.targetId)?.name) ?? suite.targetId}
                      </span>{' '}
                      · {suite.cases.length} case(s)
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={busyId === suite.id || Boolean(batchStatus?.running)}
                      onClick={async () => {
                        setBusyId(suite.id);
                        try {
                          await controller.runEvaluation(suite.id);
                        } finally {
                          setBusyId(null);
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40 cursor-pointer"
                    >
                      <FlaskConical className="h-3.5 w-3.5" /> {busyId === suite.id ? 'Running...' : 'Run Suite'}
                    </button>
                    <button type="button" disabled={!canManage} onClick={() => controller.deleteEvaluationSuite(suite.id)} className="text-rose-700 cursor-pointer" aria-label={`Delete ${suite.name}`}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <div className="space-y-1">
                  {suite.cases.map((tc) => (
                    <div key={tc.id} className="flex items-center justify-between gap-2 rounded bg-slate-50 border border-slate-100 px-2 py-1 text-[11px]">
                      <span className="truncate font-mono">{tc.name}: {tc.assertion.type}({tc.assertion.expected})</span>
                      {canManage && suite.cases.length > 1 ? (
                        <button
                          type="button"
                          onClick={() => controller.saveEvaluationSuite({ ...suite, cases: suite.cases.filter((c) => c.id !== tc.id) })}
                          className="text-rose-700 cursor-pointer"
                          aria-label={`Remove case ${tc.name}`}
                        >
                          ×
                        </button>
                      ) : null}
                    </div>
                  ))}
                </div>
                {canManage ? (
                  <div className="grid gap-1.5 pt-2 border-t border-slate-100 sm:grid-cols-12">
                    <input
                      type="text"
                      placeholder="Case name"
                      value={draft.name}
                      onChange={(e) => setNewCaseBySuite((prev) => ({ ...prev, [suite.id]: { ...draft, name: e.target.value } }))}
                      className="sm:col-span-3 rounded border border-slate-300 px-2 py-1 text-[11px]"
                    />
                    <select
                      aria-label={`Assertion type for ${suite.name}`}
                      value={draft.type}
                      onChange={(e) => setNewCaseBySuite((prev) => ({ ...prev, [suite.id]: { ...draft, type: e.target.value as EvalAssertionType } }))}
                      className="sm:col-span-2 rounded border border-slate-300 px-1.5 py-1 text-[11px]"
                    >
                      <option value="contains">contains</option>
                      <option value="equals">equals</option>
                      <option value="regex">regex</option>
                      <option value="json_valid">json_valid</option>
                      <option value="max_latency_ms">max_latency_ms</option>
                    </select>
                    <input
                      type="text"
                      placeholder="Case input"
                      value={draft.input}
                      onChange={(e) => setNewCaseBySuite((prev) => ({ ...prev, [suite.id]: { ...draft, input: e.target.value } }))}
                      className="sm:col-span-3 rounded border border-slate-300 px-2 py-1 text-[11px]"
                    />
                    <input
                      type="text"
                      placeholder={draft.type === 'json_valid' ? 'ignored' : 'Expected'}
                      value={draft.expected}
                      onChange={(e) => setNewCaseBySuite((prev) => ({ ...prev, [suite.id]: { ...draft, expected: e.target.value } }))}
                      className="sm:col-span-2 rounded border border-slate-300 px-2 py-1 text-[11px]"
                    />
                    <button
                      type="button"
                      disabled={draft.type !== 'json_valid' && !draft.expected.trim()}
                      onClick={() => {
                        if (draft.type === 'regex') {
                          const check = validateEvaluationRegex(draft.expected);
                          if (!check.ok) {
                            setFormError(check.error);
                            return;
                          }
                        }
                        setFormError(null);
                        controller.saveEvaluationSuite({
                          ...suite,
                          cases: [
                            ...suite.cases,
                            {
                              id: `c_${Date.now().toString(36)}`,
                              name: draft.name.trim() || `Case ${suite.cases.length + 1}`,
                              input: draft.input,
                              assertion: { type: draft.type, expected: draft.type === 'json_valid' ? '' : draft.expected.trim() },
                            },
                          ],
                        });
                        setNewCaseBySuite((prev) => ({ ...prev, [suite.id]: { name: '', type: draft.type, input: '', expected: '' } }));
                      }}
                      className="sm:col-span-2 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 disabled:opacity-40 cursor-pointer"
                    >
                      + Case
                    </button>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}

      {state.evaluationResults.length > 0 ? (
        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-slate-900">Historical Results ({state.evaluationResults.length})</h3>
          {state.evaluationResults.slice(0, 12).map((res) => (
            <div key={res.id} className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-slate-900">{res.suiteName}</span>
                <span className={`font-semibold ${res.failed === 0 ? 'text-emerald-700' : 'text-amber-700'}`}>
                  {res.passed}/{res.total} passed ({res.scorePercent}%) · {res.durationMs}ms · {res.ranAt.slice(11, 19)}
                </span>
              </div>
              <div className="space-y-1">
                {res.caseResults.map((c) => (
                  <div key={c.caseId} className="flex items-center justify-between rounded bg-slate-50 px-2.5 py-1 text-[11px]">
                    <span className={c.passed ? 'text-emerald-800' : 'text-red-800'}>
                      {c.passed ? 'PASS' : 'FAIL'} — {c.name}{c.reason ? ` (${c.reason})` : ''}
                    </span>
                    <span className="font-mono text-slate-500">{c.durationMs}ms</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function ObservabilityView({ state }: SubViewProps) {
  const [expandedTraceId, setExpandedTraceId] = useState<string | null>(null);
  const [traceQuery, setTraceQuery] = useState('');
  const [stateFilter, setStateFilter] = useState<string>('all');
  const [serverStatus, setServerStatus] = useState<ServerAiStatusPayload | null>(null);
  const [loadingServer, setLoadingServer] = useState(false);
  const [copiedTraceId, setCopiedTraceId] = useState<string | null>(null);

  const copyTraceId = (traceId: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(traceId).then(() => {
        setCopiedTraceId(traceId);
        window.setTimeout(() => setCopiedTraceId((prev) => (prev === traceId ? null : prev)), 1500);
      });
    }
  };

  const loadServerTelemetry = async () => {
    setLoadingServer(true);
    const res = await fetchServerAiStatus();
    if (res.ok && res.data) setServerStatus(res.data);
    setLoadingServer(false);
  };

  useEffect(() => {
    let active = true;
    void fetchServerAiStatus().then((res) => {
      if (!active) return;
      if (res.ok && res.data) setServerStatus(res.data);
    });
    return () => {
      active = false;
    };
  }, []);

  const metrics = computeExecutionMetrics(state.executions);
  const filteredTraces = state.executions.filter((run) => {
    if (stateFilter !== 'all' && run.state !== stateFilter) return false;
    if (!traceQuery.trim()) return true;
    const q = traceQuery.trim().toLowerCase();
    return (
      run.targetName.toLowerCase().includes(q) ||
      run.traceId.toLowerCase().includes(q) ||
      run.steps.some((s) => s.name.toLowerCase().includes(q))
    );
  });

  const exportTraces = () => {
    const blob = new Blob(
      [JSON.stringify({ exportedAt: new Date().toISOString(), metrics, traces: filteredTraces }, null, 2)],
      { type: 'application/json;charset=utf-8' }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `valdevra-ai-traces-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Observability Center</h2>
          <p className="text-xs text-slate-600">Percentiles, reliability metrics, and step-level waterfall traces computed strictly from recorded executions.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={filteredTraces.length === 0}
            onClick={exportTraces}
            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 disabled:opacity-40 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" /> Export Traces
          </button>
          <button
            type="button"
            onClick={() => void loadServerTelemetry()}
            disabled={loadingServer}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingServer ? 'animate-spin' : ''}`} />
            Refresh Server Metrics
          </button>
        </div>
      </div>
      {serverStatus ? (
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 font-semibold text-slate-900">
              <Server className="h-3.5 w-3.5 text-slate-700" />
              <span>Live Server AI Runtime</span>
            </div>
            <span className="font-mono text-[10px] rounded border border-slate-300 bg-white px-1.5 py-0.5 text-slate-700">
              {serverStatus.runtimeMode}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="rounded border border-slate-200 bg-white px-2.5 py-1.5">
              <span className="text-[10px] uppercase text-slate-500">MCP Tools</span>
              <p className="font-bold tabular-nums text-slate-900">{serverStatus.mcpTools.length}</p>
            </div>
            <div className="rounded border border-slate-200 bg-white px-2.5 py-1.5">
              <span className="text-[10px] uppercase text-slate-500">Memory Entries</span>
              <p className="font-bold tabular-nums text-slate-900">{serverStatus.memoryEntries}</p>
            </div>
            <div className="rounded border border-slate-200 bg-white px-2.5 py-1.5">
              <span className="text-[10px] uppercase text-slate-500">Server Traces</span>
              <p className="font-bold tabular-nums text-slate-900">{serverStatus.tracesRecorded}</p>
            </div>
            <div className="rounded border border-slate-200 bg-white px-2.5 py-1.5">
              <span className="text-[10px] uppercase text-slate-500">Audit Events</span>
              <p className="font-bold tabular-nums text-slate-900">{serverStatus.auditCount}</p>
            </div>
          </div>
          <p className="text-[11px] text-slate-600">
            Active guardrails: {serverStatus.guardrails.join(', ')}
          </p>
        </div>
      ) : null}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <p className="text-[11px] uppercase text-slate-500">Executions</p>
          <p className="text-xl font-bold tabular-nums text-slate-900">{metrics.total}</p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <p className="text-[11px] uppercase text-slate-500">Success Rate</p>
          <p className="text-xl font-bold tabular-nums text-emerald-700">{metrics.total > 0 ? `${metrics.successRatePercent}%` : '—'}</p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <p className="text-[11px] uppercase text-slate-500">Avg Latency</p>
          <p className="text-xl font-bold tabular-nums text-slate-900">{metrics.avgLatencyMs}ms</p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <p className="text-[11px] uppercase text-slate-500">p50 / p95</p>
          <p className="text-lg font-bold tabular-nums text-slate-900">{metrics.p50LatencyMs} / {metrics.p95LatencyMs}ms</p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <p className="text-[11px] uppercase text-slate-500">Errors / Waiting</p>
          <p className="text-xl font-bold tabular-nums text-rose-700">{metrics.failed}{metrics.waiting > 0 ? ` / ${metrics.waiting}` : ''}</p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <p className="text-[11px] uppercase text-slate-500">Audit Events</p>
          <p className="text-xl font-bold tabular-nums text-slate-900">{state.auditEvents.length}</p>
        </div>
      </div>

      {metrics.byTarget.length > 0 ? (
        <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-2 text-xs">
          <h3 className="text-sm font-semibold text-slate-900">Per-Target Reliability</h3>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {metrics.byTarget.map((item) => (
              <div key={item.name} className="rounded border border-slate-200 bg-slate-50 p-2.5 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900 truncate">{item.name}</span>
                  <span className={`font-mono text-[11px] ${item.failed > 0 ? 'text-amber-700' : 'text-emerald-700'}`}>
                    {item.successRatePercent}% ok
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className={`h-full ${item.failed > 0 ? 'bg-amber-500' : 'bg-emerald-600'}`}
                    style={{ width: `${item.successRatePercent}%` }}
                  />
                </div>
                <p className="text-[10px] text-slate-500 font-mono">
                  {item.total} run(s) · avg {item.avgLatencyMs}ms · p95 {item.p95LatencyMs}ms
                </p>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={traceQuery}
            onChange={(e) => setTraceQuery(e.target.value)}
            placeholder="Search target, trace ID, or step..."
            aria-label="Search execution traces"
            className="w-full rounded-md border border-slate-300 bg-white pl-8 pr-2.5 py-1.5 text-xs"
          />
        </div>
        <select
          aria-label="Filter traces by state"
          value={stateFilter}
          onChange={(e) => setStateFilter(e.target.value)}
          className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
        >
          <option value="all">All states</option>
          <option value="completed">Completed</option>
          <option value="waiting">Waiting</option>
          <option value="failed">Failed</option>
          <option value="cancelled">Cancelled</option>
          <option value="timed_out">Timed out</option>
        </select>
      </div>

      <div className="rounded-lg border border-slate-200 bg-white overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
            <tr>
              <th className="px-3 py-2">Execution</th>
              <th className="px-3 py-2">Trace ID</th>
              <th className="px-3 py-2">State</th>
              <th className="px-3 py-2">Latency</th>
              <th className="px-3 py-2">Steps</th>
              <th className="px-3 py-2 text-right">Trace</th>
            </tr>
          </thead>
          <tbody>
            {filteredTraces.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-3 py-6 text-center text-slate-500">
                  <span>No execution traces match the current filter.</span>
                  {(traceQuery.trim() || stateFilter !== 'all') ? (
                    <button
                      type="button"
                      onClick={() => {
                        setTraceQuery('');
                        setStateFilter('all');
                      }}
                      className="ml-2 font-semibold text-slate-800 underline cursor-pointer"
                    >
                      Clear filters
                    </button>
                  ) : null}
                </td>
              </tr>
            ) : (
              filteredTraces.map((run) => {
                const isOpen = expandedTraceId === run.id;
                const totalStepMs = Math.max(
                  1,
                  run.steps.reduce((acc, s) => acc + Math.max(0, s.durationMs), 0)
                );
                let elapsedOffset = 0;
                const stateBadgeClass =
                  run.state === 'completed'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : run.state === 'waiting' || run.state === 'cancelled'
                      ? 'border-amber-200 bg-amber-50 text-amber-800'
                      : 'border-rose-200 bg-rose-50 text-rose-800';
                return (
                  <React.Fragment key={run.id}>
                    <tr className="border-b border-slate-100">
                      <td className="px-3 py-2 font-medium text-slate-900">{run.targetName}</td>
                      <td className="px-3 py-2 font-mono text-[11px] text-slate-500">{run.traceId}</td>
                      <td className="px-3 py-2">
                        <span className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase ${stateBadgeClass}`}>
                          {run.state}
                        </span>
                      </td>
                      <td className="px-3 py-2 tabular-nums">{run.durationMs}ms</td>
                      <td className="px-3 py-2 tabular-nums">{run.steps.length}</td>
                      <td className="px-3 py-2 text-right">
                        <button
                          type="button"
                          onClick={() => setExpandedTraceId(isOpen ? null : run.id)}
                          className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700 cursor-pointer"
                        >
                          {isOpen ? 'Hide' : 'Inspect'}
                        </button>
                      </td>
                    </tr>
                    {isOpen ? (
                      <tr className="bg-slate-50/70 border-b border-slate-200">
                        <td colSpan={6} className="p-3 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                              Step Waterfall ({run.steps.length} spans · {run.durationMs}ms total)
                            </p>
                            <button
                              type="button"
                              onClick={() => copyTraceId(run.traceId)}
                              className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                            >
                              <Copy className="h-3 w-3" />
                              {copiedTraceId === run.traceId ? 'Copied Trace ID' : 'Copy Trace ID'}
                            </button>
                          </div>
                          <div className="space-y-1.5">
                            {run.steps.map((s) => {
                              const stepMs = Math.max(0, s.durationMs);
                              const leftPct = Math.min(96, (elapsedOffset / totalStepMs) * 100);
                              const widthPct = Math.max(4, Math.min(100 - leftPct, (stepMs / totalStepMs) * 100));
                              elapsedOffset += stepMs;
                              const barColor =
                                s.status === 'failed'
                                  ? 'bg-rose-500'
                                  : s.status === 'skipped'
                                    ? 'bg-amber-400'
                                    : 'bg-sky-600';
                              return (
                                <div key={s.id} className="rounded border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] space-y-1">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="font-semibold text-slate-900">{s.name}</span>
                                    <span className="font-mono text-[10px] text-slate-500">{s.status} · {stepMs}ms</span>
                                  </div>
                                  <div className="relative h-2 w-full rounded bg-slate-100 overflow-hidden">
                                    <div
                                      className={`absolute top-0 bottom-0 rounded ${barColor}`}
                                      style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                                    />
                                  </div>
                                  <p className="text-slate-600 truncate">{s.outputSummary ?? s.error ?? s.kind}</p>
                                </div>
                              );
                            })}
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
    </div>
  );
}

export function AutomationsView({ controller, state, canManage }: SubViewProps) {
  const defaultExpr = (t: 'manual' | 'schedule' | 'webhook' | 'cms-event') =>
    t === 'schedule' ? '0 * * * *' : t === 'webhook' ? '/webhooks/ai-event' : t === 'cms-event' ? 'content.published' : 'manual';
  const [name, setName] = useState('');
  const [trigger, setTrigger] = useState<'manual' | 'schedule' | 'webhook' | 'cms-event'>('manual');
  const [scheduleExpr, setScheduleExpr] = useState(defaultExpr('manual'));
  const [targetType, setTargetType] = useState<'agent' | 'workflow'>('agent');
  const [targetId, setTargetId] = useState(state.agents[0]?.id ?? '');
  const [payload, setPayload] = useState('master plugin');
  const [searchQuery, setSearchQuery] = useState('');
  const [triggerFilter, setTriggerFilter] = useState<'all' | 'manual' | 'schedule' | 'webhook' | 'cms-event'>('all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editExpr, setEditExpr] = useState('');
  const [editPayload, setEditPayload] = useState('');
  const [runFeedback, setRunFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const enabledCount = state.automations.filter((r) => r.enabled).length;

  const resolveTargetName = (type: 'agent' | 'workflow', id: string) => {
    const list = type === 'agent' ? state.agents : state.workflows;
    return list.find((t) => t.id === id)?.name ?? id;
  };

  const visibleAutomations = state.automations.filter((r) => {
    if (triggerFilter !== 'all' && r.trigger !== triggerFilter) return false;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    const targetName = resolveTargetName(r.targetType, r.targetId);
    return `${r.name} ${r.trigger} ${r.scheduleOrEvent} ${targetName} ${r.inputPayload}`.toLowerCase().includes(q);
  });

  const exportRules = () => {
    const blob = new Blob(
      [JSON.stringify({ exportedAt: new Date().toISOString(), count: visibleAutomations.length, automations: visibleAutomations }, null, 2)],
      { type: 'application/json;charset=utf-8' }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `valdevra-ai-automations-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Automation Center</h2>
          <p className="text-xs text-slate-600">Configure manual, schedule, webhook, or CMS-event rules dispatching agents or workflows.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700">
            {enabledCount}/{state.automations.length} enabled
          </span>
          <button
            type="button"
            disabled={visibleAutomations.length === 0}
            onClick={exportRules}
            className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" /> Export JSON
          </button>
        </div>
      </div>

      {runFeedback ? (
        <div
          role="status"
          className={`flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-xs ${
            runFeedback.ok
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-900'
          }`}
        >
          <span>{runFeedback.text}</span>
          <button
            type="button"
            onClick={() => setRunFeedback(null)}
            className="text-[11px] font-semibold opacity-75 hover:opacity-100 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      <div className="rounded-lg border border-slate-200 bg-white p-3 grid gap-2 sm:grid-cols-6">
        <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="Automation rule name" className="sm:col-span-2 rounded border border-slate-300 px-2.5 py-1.5 text-xs" />
        <select value={trigger} onChange={(e) => {
          const next = e.target.value as typeof trigger;
          setTrigger(next);
          setScheduleExpr(defaultExpr(next));
        }} className="rounded border border-slate-300 px-2 py-1.5 text-xs">
          <option value="manual">Manual</option>
          <option value="schedule">Schedule</option>
          <option value="webhook">Webhook</option>
          <option value="cms-event">CMS Event</option>
        </select>
        <select value={targetType} onChange={(e) => {
          const next = e.target.value as 'agent' | 'workflow';
          setTargetType(next);
          setTargetId(next === 'agent' ? (state.agents[0]?.id ?? '') : (state.workflows[0]?.id ?? ''));
        }} className="rounded border border-slate-300 px-2 py-1.5 text-xs">
          <option value="agent">Agent</option>
          <option value="workflow">Workflow</option>
        </select>
        <select value={targetId} onChange={(e) => setTargetId(e.target.value)} className="rounded border border-slate-300 px-2 py-1.5 text-xs">
          {(targetType === 'agent' ? state.agents : state.workflows).map((t) => (
            <option key={t.id} value={t.id}>{t.name}</option>
          ))}
        </select>
        <button
          type="button"
          disabled={!canManage || !name.trim() || !targetId}
          onClick={() => {
            controller.saveAutomation({
              name: name.trim(),
              trigger,
              scheduleOrEvent: scheduleExpr.trim() || defaultExpr(trigger),
              targetType,
              targetId,
              inputPayload: payload,
              enabled: true,
            });
            setName('');
            setRunFeedback({ ok: true, text: `Added automation rule "${name.trim()}".` });
          }}
          className="rounded bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40 cursor-pointer"
        >
          Add Rule
        </button>
        <input
          type="text"
          value={scheduleExpr}
          onChange={(e) => setScheduleExpr(e.target.value)}
          placeholder="Cron expression, webhook path, or CMS event..."
          aria-label="Trigger expression"
          className="sm:col-span-2 rounded border border-slate-300 px-2.5 py-1.5 font-mono text-xs"
        />
        <input type="text" value={payload} onChange={(e) => setPayload(e.target.value)} placeholder="Input payload..." className="sm:col-span-4 rounded border border-slate-300 px-2.5 py-1.5 text-xs" />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter rules by name, expression, target, or payload..."
            aria-label="Search automation rules"
            className="w-full rounded border border-slate-300 bg-white pl-8 pr-2.5 py-1.5 text-xs"
          />
        </div>
        <select
          value={triggerFilter}
          onChange={(e) => setTriggerFilter(e.target.value as typeof triggerFilter)}
          aria-label="Filter by trigger type"
          className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
        >
          <option value="all">All Triggers</option>
          <option value="manual">Manual</option>
          <option value="schedule">Schedule</option>
          <option value="webhook">Webhook</option>
          <option value="cms-event">CMS Event</option>
        </select>
      </div>

      {visibleAutomations.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
          {state.automations.length === 0
            ? 'No automation rules configured yet. Create one above to trigger agents or workflows.'
            : 'No automation rules match the current search or trigger filter.'}
        </div>
      ) : (
        <div className="space-y-2">
          {visibleAutomations.map((rule) => {
            const isEditing = editingId === rule.id;
            const targetName = resolveTargetName(rule.targetType, rule.targetId);
            return (
              <div key={rule.id} className="rounded-lg border border-slate-200 bg-white p-3 space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900">{rule.name}</p>
                    <p className="text-slate-500">
                      Trigger: <span className="font-mono">{rule.trigger} ({rule.scheduleOrEvent})</span> · {rule.targetType}: <span className="font-medium text-slate-700">{targetName}</span>
                      {rule.lastRunAt ? ` · Last run ${rule.lastRunAt.slice(11, 19)}` : ''}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-1 text-[11px]">
                      <input
                        type="checkbox"
                        disabled={!canManage}
                        checked={rule.enabled}
                        onChange={(e) => controller.saveAutomation({ ...rule, enabled: e.target.checked })}
                      />
                      <span>Enabled</span>
                    </label>
                    <button
                      type="button"
                      disabled={!canManage}
                      onClick={() => {
                        if (isEditing) {
                          setEditingId(null);
                        } else {
                          setEditingId(rule.id);
                          setEditExpr(rule.scheduleOrEvent);
                          setEditPayload(rule.inputPayload);
                        }
                      }}
                      className="rounded border border-slate-300 bg-white px-2.5 py-1 text-slate-700 font-medium hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                    >
                      {isEditing ? 'Close' : 'Edit'}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await controller.runAutomationNow(rule.id);
                        setRunFeedback(
                          res
                            ? {
                                ok: res.state === 'completed',
                                text: `Ran "${rule.name}" → ${res.state} (${res.durationMs}ms, trace ${res.traceId}).`,
                              }
                            : { ok: false, text: `Could not execute "${rule.name}". Check target or Emergency Stop.` }
                        );
                      }}
                      className="inline-flex items-center gap-1 rounded bg-emerald-700 px-2.5 py-1 text-white font-semibold hover:bg-emerald-800 cursor-pointer"
                    >
                      <Play className="h-3 w-3" /> Run Now
                    </button>
                    <button type="button" disabled={!canManage} onClick={() => controller.deleteAutomation(rule.id)} className="text-rose-700 hover:underline disabled:opacity-40 cursor-pointer">Delete</button>
                  </div>
                </div>
                {isEditing ? (
                  <div className="grid gap-2 border-t border-slate-100 pt-2 sm:grid-cols-6">
                    <input
                      type="text"
                      value={editExpr}
                      onChange={(e) => setEditExpr(e.target.value)}
                      placeholder="Trigger expression..."
                      aria-label="Edit trigger expression"
                      className="sm:col-span-2 rounded border border-slate-300 px-2.5 py-1.5 font-mono text-xs"
                    />
                    <input
                      type="text"
                      value={editPayload}
                      onChange={(e) => setEditPayload(e.target.value)}
                      placeholder="Input payload..."
                      aria-label="Edit input payload"
                      className="sm:col-span-3 rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        controller.saveAutomation({
                          ...rule,
                          scheduleOrEvent: editExpr.trim() || defaultExpr(rule.trigger),
                          inputPayload: editPayload,
                        });
                        setEditingId(null);
                        setRunFeedback({ ok: true, text: `Updated automation rule "${rule.name}".` });
                      }}
                      className="rounded bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                    >
                      Save
                    </button>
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

export function DeploymentsView({ controller, state, canManage }: SubViewProps) {
  type DeployEnv = 'cms-hosted' | 'nodejs' | 'docker' | 'kubernetes' | 'serverless' | 'remote-worker';
  const [name, setName] = useState('');
  const [environment, setEnvironment] = useState<DeployEnv>('docker');
  const [targetType, setTargetType] = useState<'agent' | 'workflow'>('agent');
  const [targetId, setTargetId] = useState(state.agents[0]?.id ?? '');
  const [version, setVersion] = useState('1.0.0');
  const [endpointHint, setEndpointHint] = useState('/api/ai/docker');
  const [envFilter, setEnvFilter] = useState<'all' | DeployEnv>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const manifestFilename = (depName: string, env: DeployEnv) => {
    const slug = depName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'deployment';
    if (env === 'docker') return `${slug}.Dockerfile`;
    if (env === 'kubernetes') return `${slug}.k8s.yaml`;
    if (env === 'nodejs') return `${slug}.server.ts`;
    return `${slug}.manifest.json`;
  };

  const downloadManifest = (depId: string, depName: string, env: DeployEnv, manifestText: string) => {
    const blob = new Blob([manifestText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = manifestFilename(depName, env);
    a.click();
    URL.revokeObjectURL(url);
    controller.markDeploymentExported(depId);
  };

  const copyManifest = async (depId: string, manifestText: string) => {
    try {
      await navigator.clipboard.writeText(manifestText);
      setCopiedId(depId);
      setTimeout(() => setCopiedId((prev) => (prev === depId ? null : prev)), 1500);
    } catch {
      // clipboard unavailable
    }
  };

  const targets = targetType === 'agent' ? state.agents : state.workflows;
  const visible = state.deployments.filter((d) => envFilter === 'all' || d.environment === envFilter);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Deployment Center</h2>
          <p className="text-xs text-slate-600">Generate, copy, and export real deployment manifests for agents and workflows.</p>
        </div>
        <select
          aria-label="Filter deployments by environment"
          value={envFilter}
          onChange={(e) => setEnvFilter(e.target.value as typeof envFilter)}
          className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
        >
          <option value="all">All environments</option>
          <option value="cms-hosted">CMS-Hosted</option>
          <option value="nodejs">Node.js</option>
          <option value="docker">Docker</option>
          <option value="kubernetes">Kubernetes</option>
          <option value="serverless">Serverless</option>
          <option value="remote-worker">Remote Worker</option>
        </select>
      </div>
      <div className="rounded-lg border border-slate-200 bg-white p-3 grid gap-2 sm:grid-cols-6 text-xs">
        <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="Target name (e.g. Prod Docker)" className="sm:col-span-2 rounded border border-slate-300 px-2.5 py-1.5" />
        <select value={environment} onChange={(e) => {
          const next = e.target.value as DeployEnv;
          setEnvironment(next);
          setEndpointHint(`/api/ai/${next}`);
        }} className="rounded border border-slate-300 px-2 py-1.5">
          <option value="cms-hosted">CMS-Hosted</option>
          <option value="nodejs">Node.js</option>
          <option value="docker">Docker</option>
          <option value="kubernetes">Kubernetes</option>
          <option value="serverless">Serverless</option>
          <option value="remote-worker">Remote Worker</option>
        </select>
        <select value={targetType} onChange={(e) => {
          const next = e.target.value as 'agent' | 'workflow';
          setTargetType(next);
          setTargetId(next === 'agent' ? (state.agents[0]?.id ?? '') : (state.workflows[0]?.id ?? ''));
        }} className="rounded border border-slate-300 px-2 py-1.5">
          <option value="agent">Agent</option>
          <option value="workflow">Workflow</option>
        </select>
        <select value={targetId} onChange={(e) => setTargetId(e.target.value)} className="rounded border border-slate-300 px-2 py-1.5">
          {targets.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </select>
        <button
          type="button"
          disabled={!canManage || !name.trim()}
          onClick={() => {
            controller.saveDeployment({
              name: name.trim(),
              environment,
              targetAgentOrWorkflowId: targetId || 'agent_cms_researcher',
              endpointHint: endpointHint.trim() || `/api/ai/${environment}`,
              status: 'configured',
              version: version.trim() || '1.0.0',
            });
            setName('');
          }}
          className="rounded bg-slate-900 px-3 py-1.5 font-semibold text-white disabled:opacity-40 cursor-pointer"
        >
          Add Target
        </button>
        <input
          type="text"
          value={endpointHint}
          onChange={(e) => setEndpointHint(e.target.value)}
          placeholder="Endpoint hint (e.g. /api/ai/run)"
          aria-label="Deployment endpoint hint"
          className="sm:col-span-4 rounded border border-slate-300 px-2.5 py-1.5 font-mono"
        />
        <input
          type="text"
          value={version}
          onChange={(e) => setVersion(e.target.value)}
          placeholder="Version (1.0.0)"
          aria-label="Deployment version"
          className="sm:col-span-2 rounded border border-slate-300 px-2.5 py-1.5 font-mono"
        />
      </div>
      <div className="space-y-3">
        {visible.length === 0 ? (
          <div className="rounded-lg border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
            No deployment targets match the current environment filter.
          </div>
        ) : (
          visible.map((dep) => {
            const manifest = generateDeploymentManifest(dep);
            const targetLabel =
              state.agents.find((a) => a.id === dep.targetAgentOrWorkflowId)?.name ??
              state.workflows.find((w) => w.id === dep.targetAgentOrWorkflowId)?.name ??
              dep.targetAgentOrWorkflowId;
            return (
              <div key={dep.id} className="rounded-lg border border-slate-200 bg-white p-4 space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-slate-900">{dep.name}</p>
                    <span className="rounded border border-slate-200 bg-slate-100 px-2 py-0.5 font-mono text-[10px]">{dep.environment}</span>
                    <span className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] text-slate-700">Target: {targetLabel}</span>
                    <span className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[10px]">v{dep.version}</span>
                    <span className="rounded border border-sky-200 bg-sky-50 px-2 py-0.5 font-mono text-[10px] uppercase">{dep.status}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void copyManifest(dep.id, manifest)}
                      className="rounded border border-slate-300 px-2.5 py-1 cursor-pointer"
                    >
                      {copiedId === dep.id ? 'Copied' : 'Copy'}
                    </button>
                    <button type="button" onClick={() => downloadManifest(dep.id, dep.name, dep.environment, manifest)} className="inline-flex items-center gap-1 rounded border border-slate-300 px-2.5 py-1 cursor-pointer">
                      <Download className="h-3 w-3" /> Export
                    </button>
                    <button type="button" disabled={!canManage} onClick={() => controller.deleteDeployment(dep.id)} className="text-rose-700 cursor-pointer">
                      Delete
                    </button>
                  </div>
                </div>
                <pre className="overflow-x-auto rounded bg-slate-950 p-3 text-[11px] text-slate-100 font-mono">
                  {manifest}
                </pre>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

export function DeveloperWorkspaceView({ controller, state, canManage }: SubViewProps) {
  const [selectedProjId, setSelectedProjId] = useState(state.projects[0]?.id ?? '');
  const project = state.projects.find((p) => p.id === selectedProjId) ?? state.projects[0];
  const [activePath, setActivePath] = useState(project?.files[0]?.path ?? '');
  const [newProjName, setNewProjName] = useState('');
  const [newFilePath, setNewFilePath] = useState('');
  const [findQuery, setFindQuery] = useState('');
  const [validationReport, setValidationReport] = useState<WorkspaceProjectValidationReport | null>(null);
  const [confirmDeleteProject, setConfirmDeleteProject] = useState(false);
  const [copiedFile, setCopiedFile] = useState(false);
  const activeFile = project?.files.find((f) => f.path === activePath) ?? project?.files[0];

  const copyActiveFile = () => {
    if (!activeFile || typeof navigator === 'undefined' || !navigator.clipboard) return;
    void navigator.clipboard.writeText(activeFile.content).then(() => {
      setCopiedFile(true);
      window.setTimeout(() => setCopiedFile(false), 1500);
    });
  };

  const searchMatches = project && findQuery.trim()
    ? project.files
        .map((file) => {
          const q = findQuery.trim().toLowerCase();
          const lines = file.content.split(/\r?\n/);
          const matches = lines
            .map((line, i) => ({ lineNumber: i + 1, text: line }))
            .filter((entry) => entry.text.toLowerCase().includes(q));
          return matches.length > 0 ? { path: file.path, count: matches.length, preview: matches[0]! } : null;
        })
        .filter((x): x is { path: string; count: number; preview: { lineNumber: number; text: string } } => x !== null)
    : [];

  const downloadBundle = () => {
    if (!project) return;
    const blob = new Blob([JSON.stringify(project, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.name}.bundle.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Developer Workspace</h2>
          <p className="text-xs text-slate-600">Create projects, edit files, and export agent bundles from master plugin storage.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input type="text" value={newProjName} onChange={(e) => setNewProjName(e.target.value)} placeholder="New project name..." className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs" />
          <button
            type="button"
            disabled={!canManage || !newProjName.trim()}
            onClick={() => {
              const p = controller.createProject(newProjName.trim(), 'Custom agent project');
              setSelectedProjId(p.id);
              setActivePath(p.files[0]?.path ?? '');
              setNewProjName('');
            }}
            className="rounded bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white disabled:opacity-40 cursor-pointer"
          >
            New Project
          </button>
          {project ? (
            <>
              <button
                type="button"
                onClick={() => setValidationReport(validateWorkspaceProject(project.files))}
                className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
              >
                <ShieldAlert className="h-3.5 w-3.5" /> Validate Project
              </button>
              <button type="button" onClick={downloadBundle} className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium cursor-pointer">
                <Download className="h-3.5 w-3.5" /> Export Bundle
              </button>
              {canManage && state.projects.length > 1 ? (
                confirmDeleteProject ? (
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        controller.deleteProject(project.id);
                        const remaining = state.projects.find((p) => p.id !== project.id);
                        setSelectedProjId(remaining?.id ?? '');
                        setActivePath(remaining?.files[0]?.path ?? '');
                        setConfirmDeleteProject(false);
                        setValidationReport(null);
                      }}
                      className="rounded bg-rose-700 px-2.5 py-1.5 text-xs font-semibold text-white cursor-pointer"
                    >
                      Confirm Delete
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteProject(false)}
                      className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteProject(true)}
                    className="inline-flex items-center gap-1 rounded border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-800 hover:bg-rose-100 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Delete Project
                  </button>
                )
              ) : null}
            </>
          ) : null}
        </div>
      </div>
      {validationReport ? (
        <div
          className={`rounded-lg border p-3 text-xs space-y-2 ${
            validationReport.valid
              ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
              : 'border-rose-200 bg-rose-50 text-rose-950'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold">
              {validationReport.valid ? 'Project validation passed' : 'Project validation found issues'} ·{' '}
              <span className="font-mono font-normal">
                {validationReport.fileCount} files · {validationReport.totalLines} lines ·{' '}
                {(validationReport.totalBytes / 1024).toFixed(1)} KB
              </span>
            </p>
            <button
              type="button"
              onClick={() => setValidationReport(null)}
              className="text-[11px] font-semibold underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
          {validationReport.issues.length > 0 ? (
            <ul className="space-y-1 font-mono text-[11px]">
              {validationReport.issues.map((issue, idx) => (
                <li key={`${issue.path}-${idx}`}>
                  [{issue.severity.toUpperCase()}] {issue.path}: {issue.message}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
      {project ? (
        <div className="grid gap-3 lg:grid-cols-12 rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="lg:col-span-3 border-r border-slate-200 bg-slate-50 p-3 space-y-2">
            <select value={project.id} onChange={(e) => { setSelectedProjId(e.target.value); setValidationReport(null); }} className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs font-semibold">
              {state.projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <div className="relative">
              <Search className="absolute left-2 top-1.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="search"
                value={findQuery}
                onChange={(e) => setFindQuery(e.target.value)}
                placeholder="Find across files..."
                className="w-full rounded border border-slate-300 bg-white py-1 pl-7 pr-2 text-[11px]"
              />
            </div>
            {findQuery.trim() ? (
              <div className="rounded border border-slate-200 bg-white p-1.5 space-y-1 max-h-28 overflow-y-auto text-[10px]">
                {searchMatches.length === 0 ? (
                  <p className="text-slate-400 px-1">No matches.</p>
                ) : (
                  searchMatches.map((m) => (
                    <button
                      key={m.path}
                      type="button"
                      onClick={() => setActivePath(m.path)}
                      className="w-full rounded px-1.5 py-1 text-left hover:bg-slate-100 cursor-pointer"
                    >
                      <span className="font-mono font-semibold text-slate-800">{m.path}</span>{' '}
                      <span className="text-slate-400">({m.count} match{m.count === 1 ? '' : 'es'}, L{m.preview.lineNumber})</span>
                    </button>
                  ))
                )}
              </div>
            ) : null}
            <div className="space-y-1">
              {project.files.map((f) => (
                <div key={f.path} className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setActivePath(f.path)}
                    className={`flex-1 truncate rounded px-2 py-1.5 text-left font-mono text-[11px] cursor-pointer ${
                      activeFile?.path === f.path ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {f.path}
                  </button>
                  {canManage && project.files.length > 1 ? (
                    <button type="button" onClick={() => controller.deleteProjectFile(project.id, f.path)} className="text-slate-400 hover:text-rose-700 cursor-pointer" aria-label={`Delete ${f.path}`}>
                      <Trash2 className="h-3 w-3" />
                    </button>
                  ) : null}
                </div>
              ))}
            </div>
            <div className="flex gap-1 pt-2 border-t border-slate-200">
              <input type="text" value={newFilePath} onChange={(e) => setNewFilePath(e.target.value)} placeholder="src/tool.ts" className="min-w-0 flex-1 rounded border border-slate-300 bg-white px-2 py-1 font-mono text-[11px]" />
              <button
                type="button"
                disabled={!canManage || !newFilePath.trim()}
                onClick={() => {
                  const p = newFilePath.trim();
                  const lang = p.endsWith('.json') ? 'json' : p.endsWith('.md') ? 'markdown' : p.endsWith('.yml') || p.endsWith('.yaml') ? 'yaml' : 'typescript';
                  controller.addProjectFile(project.id, p, lang, '');
                  setActivePath(p);
                  setNewFilePath('');
                }}
                className="rounded bg-slate-900 px-2 py-1 text-[11px] font-semibold text-white cursor-pointer"
              >
                +
              </button>
            </div>
          </div>
          <div className="lg:col-span-9 p-3 space-y-2">
            {activeFile ? (
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <span className="font-mono font-semibold text-slate-900 truncate">{activeFile.path}</span>
                  <span className="rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] uppercase">
                    {activeFile.language}
                  </span>
                  <span className="font-mono text-slate-500">
                    {activeFile.content.split(/\r?\n/).length} lines · {activeFile.content.length} chars
                  </span>
                </div>
                <button
                  type="button"
                  onClick={copyActiveFile}
                  className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <Copy className="h-3 w-3" /> {copiedFile ? 'Copied' : 'Copy File'}
                </button>
              </div>
            ) : null}
            <textarea
              rows={14}
              disabled={!canManage || !activeFile}
              value={activeFile?.content ?? ''}
              onChange={(e) => activeFile && controller.updateProjectFile(project.id, activeFile.path, e.target.value)}
              className="w-full rounded bg-slate-950 p-3 font-mono text-xs text-slate-100"
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function EcosystemView({ kind, controller, state, canManage }: SubViewProps & { kind: 'mcp' | 'a2a' | 'sdk' | 'marketplace' }) {
  const [name, setName] = useState('');
  const [endpoint, setEndpoint] = useState('');
  const [transport, setTransport] = useState<'stdio' | 'sse' | 'streamable-http'>('streamable-http');
  const [authEnvRef, setAuthEnvRef] = useState(kind === 'mcp' ? 'MCP_API_TOKEN' : 'A2A_AUTH_TOKEN');
  const [extras, setExtras] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [sdkCategory, setSdkCategory] = useState('all');
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [copiedCard, setCopiedCard] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [liveMcpTools, setLiveMcpTools] = useState<Array<{ name: string; description?: string }>>([]);
  const [liveMcpOutput, setLiveMcpOutput] = useState<string | null>(null);
  const [liveMcpToolName, setLiveMcpToolName] = useState('check_cluster_health');
  const [liveA2aCard, setLiveA2aCard] = useState<Record<string, unknown> | null>(null);
  const [a2aPrompt, setA2aPrompt] = useState('Check live cluster health metrics');
  const [liveA2aOutput, setLiveA2aOutput] = useState<string | null>(null);
  const [liveBusy, setLiveBusy] = useState(false);

  const q = searchQuery.trim().toLowerCase();

  if (kind === 'sdk') {
    const categories = Array.from(new Set(VALDEVRA_AGENT_SDK_PACKAGES.map((p) => p.category)));
    const zeroDepCount = VALDEVRA_AGENT_SDK_PACKAGES.filter((p) => p.zeroRuntimeDeps).length;
    const visiblePkgs = VALDEVRA_AGENT_SDK_PACKAGES.filter((pkg) => {
      if (sdkCategory !== 'all' && pkg.category !== sdkCategory) return false;
      if (!q) return true;
      return `${pkg.name} ${pkg.description} ${pkg.category}`.toLowerCase().includes(q);
    });
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-slate-900">SDK Package Manager</h2>
            <p className="text-xs text-slate-600">
              {zeroDepCount}/{VALDEVRA_AGENT_SDK_PACKAGES.length} packages with zero external runtime dependencies.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search SDK packages..."
                aria-label="Search SDK packages"
                className="rounded border border-slate-300 bg-white pl-7 pr-2.5 py-1.5 text-xs"
              />
            </div>
            <select
              aria-label="Filter SDK packages by category"
              value={sdkCategory}
              onChange={(e) => setSdkCategory(e.target.value)}
              className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            >
              <option value="all">All categories</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
          </div>
        </div>
        {visiblePkgs.length === 0 ? (
          <div className="rounded-lg border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
            No SDK packages match the current filter.
          </div>
        ) : (
          <div className="grid gap-2.5 md:grid-cols-2">
            {visiblePkgs.map((pkg) => (
              <div key={pkg.name} className="rounded-lg border border-slate-200 bg-white p-3.5 text-xs space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-mono font-semibold text-slate-900">{pkg.name}</p>
                  <span className="rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                    {pkg.zeroRuntimeDeps ? '0 Runtime Deps' : 'Optional Deps'}
                  </span>
                </div>
                <p className="text-slate-600">{pkg.description}</p>
                <p className="text-[11px] text-slate-400">v{pkg.version} · {pkg.category} · {pkg.status}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (kind === 'marketplace') {
    const installedCount = state.marketplace.filter((e) => e.installed).length;
    const visibleExtensions = state.marketplace.filter((ext) => {
      if (verifiedOnly && !ext.verified) return false;
      if (!q) return true;
      return `${ext.name} ${ext.description} ${ext.author} ${ext.permissions.join(' ')}`.toLowerCase().includes(q);
    });
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Agent Marketplace</h2>
            <p className="text-xs text-slate-600">
              {installedCount}/{state.marketplace.length} template(s) imported into Agents.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search templates..."
                aria-label="Search marketplace templates"
                className="rounded border border-slate-300 bg-white pl-7 pr-2.5 py-1.5 text-xs"
              />
            </div>
            <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-700">
              <input
                type="checkbox"
                checked={verifiedOnly}
                onChange={(e) => setVerifiedOnly(e.target.checked)}
              />
              <span>Verified only</span>
            </label>
          </div>
        </div>
        {feedback ? (
          <div className={`rounded-md border p-3 text-xs ${feedback.ok ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-red-200 bg-red-50 text-red-900'}`}>
            {feedback.text}
          </div>
        ) : null}
        {visibleExtensions.length === 0 ? (
          <div className="rounded-lg border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
            No marketplace extensions match the current filter.
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {visibleExtensions.map((ext) => (
              <div key={ext.id} className="rounded-lg border border-slate-200 bg-white p-4 text-xs space-y-2">
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">{ext.name}</h3>
                    <p className="text-slate-500">v{ext.version} · {ext.author}</p>
                  </div>
                  <span className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${ext.verified ? 'border-sky-200 bg-sky-50 text-sky-800' : 'border-amber-200 bg-amber-50 text-amber-800'}`}>
                    {ext.verified ? 'Verified' : 'Unverified'}
                  </span>
                </div>
                <p className="text-slate-600">{ext.description}</p>
                <p className="font-mono text-[11px] text-slate-400">
                  Permissions: {ext.permissions.length > 0 ? ext.permissions.join(', ') : 'none'}
                </p>
                <button
                  type="button"
                  disabled={!canManage || ext.installed}
                  onClick={() => {
                    const res = controller.installMarketplaceTemplate(ext.id);
                    setFeedback({
                      ok: res.ok,
                      text: res.ok ? `Imported "${ext.name}" into Agents.` : res.error ?? 'Import blocked.',
                    });
                  }}
                  className="rounded bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40 cursor-pointer"
                >
                  {ext.installed ? 'Imported as Agent' : 'Import Template'}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  const isMcp = kind === 'mcp';
  const a2aCardJson = JSON.stringify(
    {
      name: 'Valdevra AI Agent Development Platform',
      version: '1.0.0',
      capabilities: state.agents.map((a) => ({ id: a.id, name: a.name, role: a.role })),
      endpoints: { base: '/admin/ai-platform' },
    },
    null,
    2
  );
  const activeCardContent = liveA2aCard ? JSON.stringify(liveA2aCard, null, 2) : a2aCardJson;

  const registryItems = isMcp ? state.mcpServers : state.a2aPeers;
  const visibleRegistry = registryItems.filter((item) => {
    if (!q) return true;
    if ('endpointOrCommand' in item) {
      return `${item.name} ${item.transport} ${item.endpointOrCommand} ${item.declaredTools.join(' ')}`.toLowerCase().includes(q);
    }
    return `${item.name} ${item.agentCardUrl} ${item.capabilities.join(' ')}`.toLowerCase().includes(q);
  });

  const exportRegistry = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      kind,
      count: registryItems.length,
      items: registryItems.map((item) => ({
        ...item,
        authEnvRef: item.authEnvRef && containsEmbeddedSecret(item.authEnvRef) ? '' : item.authEnvRef,
      })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `valdevra-ai-${kind}-registry-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const copyCard = async () => {
    try {
      await navigator.clipboard.writeText(activeCardContent);
      setCopiedCard(true);
      setTimeout(() => setCopiedCard(false), 1500);
    } catch {
      // clipboard unavailable
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold text-slate-900">{isMcp ? 'MCP Integration' : 'A2A Integration'}</h2>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={isMcp ? 'Filter servers...' : 'Filter peers...'}
              aria-label={isMcp ? 'Filter MCP servers' : 'Filter A2A peers'}
              className="rounded border border-slate-300 bg-white pl-7 pr-2.5 py-1.5 text-xs"
            />
          </div>
          <button
            type="button"
            disabled={registryItems.length === 0}
            onClick={exportRegistry}
            className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 disabled:opacity-40 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" /> Export Registry
          </button>
        </div>
      </div>
      {feedback ? (
        <div className={`rounded-md border p-3 text-xs ${feedback.ok ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-red-200 bg-red-50 text-red-900'}`}>
          {feedback.text}
        </div>
      ) : null}
      <div className="rounded-lg border border-slate-200 bg-white p-3 grid gap-2 sm:grid-cols-6 text-xs">
        <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder={isMcp ? 'Server name' : 'Peer agent name'} className="rounded border border-slate-300 px-2.5 py-1.5" />
        <input type="text" value={endpoint} onChange={(e) => setEndpoint(e.target.value)} placeholder={isMcp ? 'Endpoint or command' : 'Agent card URL'} className="rounded border border-slate-300 px-2.5 py-1.5" />
        {isMcp ? (
          <select value={transport} onChange={(e) => setTransport(e.target.value as typeof transport)} className="rounded border border-slate-300 px-2 py-1.5">
            <option value="streamable-http">streamable-http</option>
            <option value="sse">sse</option>
            <option value="stdio">stdio</option>
          </select>
        ) : null}
        <input
          type="text"
          value={extras}
          onChange={(e) => setExtras(e.target.value)}
          placeholder={isMcp ? 'Declared tools (comma-sep)' : 'Capabilities (comma-sep)'}
          className={`${isMcp ? '' : 'sm:col-span-2 '}rounded border border-slate-300 px-2.5 py-1.5`}
        />
        <input type="text" value={authEnvRef} onChange={(e) => setAuthEnvRef(e.target.value)} placeholder="Env var ref (no raw keys)" className="rounded border border-slate-300 px-2.5 py-1.5 font-mono" />
        <button
          type="button"
          disabled={!canManage || !name.trim()}
          onClick={() => {
            const parsedList = extras.split(',').map((s) => s.trim()).filter(Boolean);
            const res = isMcp
              ? controller.saveMcpServer({
                  name: name.trim(),
                  transport,
                  endpointOrCommand: endpoint.trim(),
                  authEnvRef: authEnvRef.trim(),
                  status: 'configured',
                  declaredTools: parsedList,
                })
              : controller.saveA2aPeer({
                  name: name.trim(),
                  agentCardUrl: endpoint.trim(),
                  capabilities: parsedList.length > 0 ? parsedList : ['task:delegate'],
                  authEnvRef: authEnvRef.trim(),
                  status: 'configured',
                });
            setFeedback({
              ok: res.ok,
              text: res.ok ? `Registered "${name.trim()}".` : res.error ?? 'Registration blocked.',
            });
            if (res.ok) {
              setName('');
              setEndpoint('');
              setExtras('');
            }
          }}
          className="rounded bg-slate-900 px-3 py-1.5 font-semibold text-white disabled:opacity-40 cursor-pointer"
        >
          Register
        </button>
      </div>
      <div className="space-y-2">
        {visibleRegistry.length === 0 ? (
          <div className="rounded-lg border border-slate-200 bg-white p-5 text-center text-xs text-slate-500">
            No {isMcp ? 'MCP servers' : 'A2A peers'} match the current filter.
          </div>
        ) : (
          visibleRegistry.map((item) => (
            <div key={item.id} className="rounded-lg border border-slate-200 bg-white p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <p className="font-semibold text-slate-900">{item.name}</p>
                <p className="font-mono text-[11px] text-slate-500">
                  {'endpointOrCommand' in item
                    ? `${item.transport} · ${item.endpointOrCommand} · tools: [${item.declaredTools.join(', ') || 'auto'}] (env: ${item.authEnvRef || 'none'})`
                    : `${item.agentCardUrl} · [${item.capabilities.join(', ')}] (env: ${item.authEnvRef || 'none'})`}
                </p>
              </div>
              <button
                type="button"
                disabled={!canManage}
                onClick={() => (isMcp ? controller.deleteMcpServer(item.id) : controller.deleteA2aPeer(item.id))}
                className="text-rose-700 cursor-pointer"
              >
                Remove
              </button>
            </div>
          ))
        )}
      </div>
      {isMcp ? (
        <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Built-In Server MCP Endpoint</h3>
              <p className="font-mono text-[11px] text-slate-500">POST /api/ai/mcp (JSON-RPC 2.0)</p>
            </div>
            <button
              type="button"
              disabled={liveBusy}
              onClick={async () => {
                setLiveBusy(true);
                const res = await callServerMcpRpc({ jsonrpc: '2.0', id: 'discover', method: 'tools/list' });
                if (res.ok && res.data?.result && typeof res.data.result === 'object') {
                  const tools = ((res.data.result as { tools?: Array<{ name: string; description?: string }> }).tools) ?? [];
                  setLiveMcpTools(tools);
                  if (tools[0] && !tools.some((t) => t.name === liveMcpToolName)) {
                    setLiveMcpToolName(tools[0].name);
                  }
                  setLiveMcpOutput(JSON.stringify(res.data, null, 2));
                } else {
                  setLiveMcpOutput(res.error ?? 'Failed to query /api/ai/mcp.');
                }
                setLiveBusy(false);
              }}
              className="inline-flex items-center gap-1 rounded bg-slate-900 px-3 py-1.5 font-semibold text-white cursor-pointer"
            >
              <RefreshCw className="h-3 w-3" /> Discover Live Tools
            </button>
          </div>
          {liveMcpTools.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={liveMcpToolName}
                onChange={(e) => setLiveMcpToolName(e.target.value)}
                className="rounded border border-slate-300 px-2 py-1 font-mono"
              >
                {liveMcpTools.map((t) => (
                  <option key={t.name} value={t.name}>{t.name}</option>
                ))}
              </select>
              <button
                type="button"
                disabled={liveBusy}
                onClick={async () => {
                  setLiveBusy(true);
                  const res = await callServerMcpRpc({
                    jsonrpc: '2.0',
                    id: `call_${Date.now().toString(36)}`,
                    method: 'tools/call',
                    params: { name: liveMcpToolName, arguments: {} },
                  });
                  setLiveMcpOutput(res.ok ? JSON.stringify(res.data, null, 2) : (res.error ?? 'MCP tool call failed.'));
                  setLiveBusy(false);
                }}
                className="inline-flex items-center gap-1 rounded bg-emerald-700 px-2.5 py-1 font-semibold text-white cursor-pointer"
              >
                <Play className="h-3 w-3" /> Invoke Tool
              </button>
            </div>
          ) : null}
          {liveMcpOutput ? (
            <pre className="overflow-x-auto rounded bg-slate-950 p-3 font-mono text-[11px] text-slate-100 max-h-56 overflow-y-auto">
              {liveMcpOutput}
            </pre>
          ) : null}
        </div>
      ) : (
        <div className="space-y-3">
          <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Live Server A2A Agent Card</h3>
                <p className="font-mono text-[11px] text-slate-500">GET /.well-known/agent.json · POST /api/ai/a2a</p>
              </div>
              <button
                type="button"
                disabled={liveBusy}
                onClick={async () => {
                  setLiveBusy(true);
                  const res = await fetchLiveA2aAgentCard();
                  if (res.ok && res.data) {
                    setLiveA2aCard(res.data);
                    setFeedback({ ok: true, text: 'Loaded live A2A Agent Card from /.well-known/agent.json.' });
                  } else {
                    setFeedback({ ok: false, text: res.error ?? 'Failed to fetch live Agent Card.' });
                  }
                  setLiveBusy(false);
                }}
                className="inline-flex items-center gap-1 rounded bg-slate-900 px-3 py-1.5 font-semibold text-white cursor-pointer"
              >
                <RefreshCw className="h-3 w-3" /> Inspect Live Card
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={a2aPrompt}
                onChange={(e) => setA2aPrompt(e.target.value)}
                placeholder="Send task message to /api/ai/a2a..."
                className="flex-1 min-w-[200px] rounded border border-slate-300 px-2.5 py-1.5"
              />
              <button
                type="button"
                disabled={liveBusy || !a2aPrompt.trim()}
                onClick={async () => {
                  setLiveBusy(true);
                  const res = await sendServerA2aTask(a2aPrompt.trim());
                  setLiveA2aOutput(res.ok ? JSON.stringify(res.data, null, 2) : (res.error ?? 'A2A task failed.'));
                  setLiveBusy(false);
                }}
                className="inline-flex items-center gap-1 rounded bg-emerald-700 px-3 py-1.5 font-semibold text-white disabled:opacity-40 cursor-pointer"
              >
                <Play className="h-3 w-3" /> Dispatch A2A Task
              </button>
            </div>
            {liveA2aOutput ? (
              <pre className="overflow-x-auto rounded bg-slate-950 p-3 font-mono text-[11px] text-slate-100 max-h-56 overflow-y-auto">
                {liveA2aOutput}
              </pre>
            ) : null}
          </div>
          <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-2 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">
                {liveA2aCard ? 'Live Server Agent Card' : 'Generated Workspace Agent Card'}
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void copyCard()}
                  className="inline-flex items-center gap-1 rounded border border-slate-300 px-2.5 py-1 cursor-pointer"
                >
                  <Copy className="h-3 w-3" /> {copiedCard ? 'Copied' : 'Copy JSON'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const blob = new Blob([activeCardContent], { type: 'application/json;charset=utf-8' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = 'valdevra-agent-card.json';
                    a.click();
                    URL.revokeObjectURL(url);
                  }}
                  className="inline-flex items-center gap-1 rounded border border-slate-300 px-2.5 py-1 cursor-pointer"
                >
                  <Download className="h-3 w-3" /> Download JSON
                </button>
              </div>
            </div>
            <pre className="overflow-x-auto rounded bg-slate-950 p-3 font-mono text-[11px] text-slate-100">
              {activeCardContent}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}

export function GovernanceView({ kind, controller, state, canManage }: SubViewProps & { kind: 'security' | 'health' | 'activity' }) {
  const settings = controller.getPlatformSettings();
  const [serverHealth, setServerHealth] = useState<ServerAiStatusPayload | null>(null);
  const [serverAudit, setServerAudit] = useState<ServerAiAuditPayload | null>(null);
  const [auditOutcomeFilter, setAuditOutcomeFilter] = useState<'all' | 'allowed' | 'denied' | 'error'>('all');
  const [healthFilter, setHealthFilter] = useState<'all' | 'healthy' | 'degraded' | 'inactive' | 'unavailable' | 'unknown'>('all');
  const [localQuery, setLocalQuery] = useState('');
  const [localOutcome, setLocalOutcome] = useState<'all' | 'allowed' | 'blocked' | 'error' | 'info'>('all');

  useEffect(() => {
    let active = true;
    if (kind === 'health') {
      void fetchServerAiStatus().then((res) => {
        if (!active) return;
        if (res.ok && res.data) setServerHealth(res.data);
      });
    } else {
      const outcome = auditOutcomeFilter === 'all' ? undefined : auditOutcomeFilter;
      void fetchServerAiAudit(40, outcome).then((res) => {
        if (!active) return;
        if (res.ok && res.data) setServerAudit(res.data);
      });
    }
    return () => {
      active = false;
    };
  }, [kind, auditOutcomeFilter]);

  if (kind === 'health') {
    const defs = controller.moduleRegistry.listDefinitions();
    const configuredProviders = serverHealth?.providers.filter((p) => p.configured).length ?? 0;
    const statusOf = (id: string) => state.moduleStates[id]?.lastHealth?.status ?? 'unknown';
    const healthyCount = defs.filter((d) => statusOf(d.manifest.id) === 'healthy').length;
    const degradedCount = defs.filter((d) => statusOf(d.manifest.id) === 'degraded').length;
    const inactiveCount = defs.filter((d) => statusOf(d.manifest.id) === 'inactive').length;
    const unavailableCount = defs.filter((d) => statusOf(d.manifest.id) === 'unavailable').length;
    const visibleDefs = defs.filter((d) => healthFilter === 'all' || statusOf(d.manifest.id) === healthFilter);

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-slate-900">System Health</h2>
            <p className="text-xs text-slate-600">
              {healthyCount} healthy · {degradedCount} degraded · {inactiveCount} inactive
              {unavailableCount > 0 ? ` · ${unavailableCount} unavailable` : ''}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter modules by health status"
              value={healthFilter}
              onChange={(e) => setHealthFilter(e.target.value as typeof healthFilter)}
              className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            >
              <option value="all">All ({defs.length})</option>
              <option value="healthy">Healthy ({healthyCount})</option>
              <option value="degraded">Degraded ({degradedCount})</option>
              <option value="inactive">Inactive ({inactiveCount})</option>
              <option value="unavailable">Unavailable ({unavailableCount})</option>
              <option value="unknown">Unknown</option>
            </select>
            <button
              type="button"
              onClick={() => {
                void controller.runAllHealthChecks();
                void fetchServerAiStatus().then((res) => {
                  if (res.ok && res.data) setServerHealth(res.data);
                });
              }}
              className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium cursor-pointer"
            >
              <Activity className="h-3.5 w-3.5" /> Re-check All
            </button>
          </div>
        </div>
        {serverHealth ? (
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Server className="h-4 w-4 text-slate-700" />
              <div>
                <p className="font-semibold text-slate-900">Server AI Runtime Online</p>
                <p className="text-[11px] text-slate-600">
                  Mode: <span className="font-mono">{serverHealth.runtimeMode}</span> · {serverHealth.mcpTools.length} MCP tools · {configuredProviders}/{serverHealth.providers.length} external provider(s) env-configured
                </p>
              </div>
            </div>
            <span className="rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold uppercase text-emerald-800">
              Guardrails Active
            </span>
          </div>
        ) : null}
        {visibleDefs.length === 0 ? (
          <div className="rounded-lg border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
            No modules match the selected health filter.
          </div>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {visibleDefs.map((d) => {
              const h = state.moduleStates[d.manifest.id]?.lastHealth;
              const status = h?.status ?? 'unknown';
              return (
                <div key={d.manifest.id} className="rounded-lg border border-slate-200 bg-white p-3 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">{d.manifest.name}</span>
                    <span
                      className={`rounded border px-1.5 py-0.5 uppercase text-[10px] font-semibold ${
                        status === 'healthy'
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                          : status === 'degraded'
                            ? 'border-amber-200 bg-amber-50 text-amber-800'
                            : status === 'unavailable'
                              ? 'border-rose-200 bg-rose-50 text-rose-800'
                              : 'border-slate-200 bg-slate-50 text-slate-600'
                      }`}
                    >
                      {status}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500">{h?.summary ?? 'Pending check'}</p>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  const activeOutcome = auditOutcomeFilter === 'all' ? undefined : auditOutcomeFilter;

  const exportAuditJson = () => {
    if (!serverAudit) return;
    const blob = new Blob([JSON.stringify(serverAudit, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `valdevra-ai-audit-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const lq = localQuery.trim().toLowerCase();
  const visibleLocalEvents = state.auditEvents.filter((evt) => {
    if (localOutcome !== 'all' && evt.outcome !== localOutcome) return false;
    if (!lq) return true;
    return `${evt.action} ${evt.target} ${evt.detail} ${evt.actor}`.toLowerCase().includes(lq);
  });

  const exportLocalAuditJson = () => {
    const blob = new Blob(
      [JSON.stringify({ exportedAt: new Date().toISOString(), count: visibleLocalEvents.length, events: visibleLocalEvents }, null, 2)],
      { type: 'application/json;charset=utf-8' }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `valdevra-ai-workspace-activity-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold text-slate-900">{kind === 'security' ? 'Security & Audit Trail' : 'Activity Log'}</h2>
        {kind === 'security' ? (
          <button
            type="button"
            disabled={!canManage}
            onClick={() => void controller.setEmergencyStop(!settings.emergencyStop)}
            className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-semibold cursor-pointer ${
              settings.emergencyStop ? 'bg-emerald-700 text-white' : 'bg-rose-700 text-white'
            }`}
          >
            <ShieldAlert className="h-3.5 w-3.5" />
            {settings.emergencyStop ? 'Clear Emergency Stop' : 'Activate Emergency Stop'}
          </button>
        ) : null}
      </div>
      {serverAudit ? (
        <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="px-3.5 py-2.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <Server className="h-3.5 w-3.5 text-slate-700" />
              <span className="font-semibold text-slate-900">Server AI Audit Chain ({serverAudit.chainStatus.retainedCount})</span>
              <span
                className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                  serverAudit.integrity.valid
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-rose-200 bg-rose-50 text-rose-800'
                }`}
              >
                {serverAudit.integrity.valid ? 'Integrity Verified' : 'Integrity Alert'}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter server audit events by outcome"
                value={auditOutcomeFilter}
                onChange={(e) => setAuditOutcomeFilter(e.target.value as 'all' | 'allowed' | 'denied' | 'error')}
                className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-700"
              >
                <option value="all">All outcomes</option>
                <option value="allowed">Allowed</option>
                <option value="denied">Denied</option>
                <option value="error">Error</option>
              </select>
              <button
                type="button"
                onClick={exportAuditJson}
                className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 cursor-pointer"
              >
                <Download className="h-3 w-3" /> Export JSON
              </button>
              <button
                type="button"
                onClick={() => {
                  void fetchServerAiAudit(40, activeOutcome).then((res) => {
                    if (res.ok && res.data) setServerAudit(res.data);
                  });
                }}
                className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 cursor-pointer"
              >
                <RefreshCw className="h-3 w-3" /> Refresh
              </button>
            </div>
          </div>
          {serverAudit.events.length === 0 ? (
            <p className="p-3 text-xs text-slate-500">
              {auditOutcomeFilter === 'all'
                ? 'No server AI audit events recorded yet.'
                : `No "${auditOutcomeFilter}" server AI audit events recorded.`}
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {serverAudit.events.map((evt) => (
                <div key={`${evt.seq}-${evt.hash}`} className="p-3 text-xs flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900">
                      #{evt.seq} {evt.action}{' '}
                      {evt.resource ? <span className="font-mono font-normal text-slate-500">→ {evt.resource}</span> : null}
                    </p>
                    <p className="text-[11px] text-slate-600 truncate">
                      {evt.detail ?? `Actor: ${evt.actorId ?? 'system'} · hash ${evt.hash.slice(0, 10)}`}
                    </p>
                  </div>
                  <div className="text-right text-[11px] text-slate-500 shrink-0">
                    <p
                      className={`uppercase font-semibold ${
                        evt.outcome === 'denied'
                          ? 'text-rose-700'
                          : evt.outcome === 'error'
                            ? 'text-amber-700'
                            : 'text-emerald-700'
                      }`}
                    >
                      {evt.outcome}
                    </p>
                    <p className="font-mono">{evt.timestamp.slice(11, 19)}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : null}
      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="px-3.5 py-2.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-slate-900">
            Workspace Activity Log ({visibleLocalEvents.length}/{state.auditEvents.length})
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={localQuery}
                onChange={(e) => setLocalQuery(e.target.value)}
                placeholder="Search activity..."
                aria-label="Search workspace activity log"
                className="rounded border border-slate-300 bg-white pl-6 pr-2 py-1 text-[11px]"
              />
            </div>
            <select
              aria-label="Filter workspace activity by outcome"
              value={localOutcome}
              onChange={(e) => setLocalOutcome(e.target.value as typeof localOutcome)}
              className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-700"
            >
              <option value="all">All outcomes</option>
              <option value="allowed">Allowed</option>
              <option value="blocked">Blocked</option>
              <option value="error">Error</option>
              <option value="info">Info</option>
            </select>
            <button
              type="button"
              disabled={visibleLocalEvents.length === 0}
              onClick={exportLocalAuditJson}
              className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 disabled:opacity-40 cursor-pointer"
            >
              <Download className="h-3 w-3" /> Export JSON
            </button>
          </div>
        </div>
        <div className="divide-y divide-slate-100">
          {visibleLocalEvents.length === 0 ? (
            <p className="p-4 text-center text-xs text-slate-500">No workspace events match the current filter.</p>
          ) : (
            visibleLocalEvents.slice(0, 60).map((evt) => (
              <div key={evt.id} className="p-3 text-xs flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-semibold text-slate-900">
                    {evt.action} <span className="font-mono font-normal text-slate-500">→ {evt.target}</span>
                  </p>
                  <p className="text-slate-600">{evt.detail}</p>
                </div>
                <div className="text-right text-[11px] text-slate-500">
                  <p
                    className={`uppercase font-semibold ${
                      evt.outcome === 'blocked'
                        ? 'text-rose-700'
                        : evt.outcome === 'error'
                          ? 'text-amber-700'
                          : evt.outcome === 'allowed'
                            ? 'text-emerald-700'
                            : 'text-slate-600'
                    }`}
                  >
                    {evt.outcome}
                  </p>
                  <p className="font-mono">{evt.timestamp.slice(11, 19)}</p>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
