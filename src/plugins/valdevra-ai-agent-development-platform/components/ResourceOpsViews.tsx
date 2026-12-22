import React, { useEffect, useState } from 'react';
import {
  Activity,
  Download,
  FlaskConical,
  Play,
  Plus,
  RefreshCw,
  Search,
  Server,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import type { AiPlatformState, KnowledgeSearchResult, MemoryScope, ToolExecutionResult } from '../core/contracts';
import { VALDEVRA_AGENT_SDK_PACKAGES } from '../core/defaults';
import { parseSafeJson } from '../core/ioValidation';
import type { AiPlatformController } from '../core/platformController';
import { generateDeploymentManifest } from '../core/runtimeEngine';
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

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Model Hub</h2>
          <p className="text-xs text-slate-600">
            Provider-neutral adapter registry. External AI providers are optional; API keys stay exclusively in server-side environment variables.
          </p>
        </div>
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
      {errorMsg ? (
        <div className="rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-900">{errorMsg}</div>
      ) : null}
      <div className="grid gap-3 md:grid-cols-2">
        {state.providers.map((p) => {
          const live = serverStatus?.providers.find((sp) => sp.type === p.type);
          const probe = probeResults[p.id];
          return (
            <div key={p.id} className="rounded-lg border border-slate-200 bg-white p-4 space-y-3 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">{p.name}</h3>
                  <p className="font-mono text-[11px] text-slate-500">
                    {p.type} · {live?.defaultModel ?? p.models[0] ?? 'custom'} · {p.baseUrl}
                  </p>
                </div>
                <span
                  className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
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
    </div>
  );
}

export function ToolHubView({ controller, state, canManage }: SubViewProps) {
  const [selectedId, setSelectedId] = useState(state.tools[0]?.id ?? '');
  const [argsJson, setArgsJson] = useState('{"expression":"(12 + 8) * 3"}');
  const [testResult, setTestResult] = useState<ToolExecutionResult | null>(null);
  const [newToolName, setNewToolName] = useState('');
  const [newToolDesc, setNewToolDesc] = useState('');
  const [newToolKind, setNewToolKind] = useState<'custom-template' | 'http-spec'>('custom-template');
  const [newToolTemplate, setNewToolTemplate] = useState('Processed: {{input}}');
  const [newToolRequireApproval, setNewToolRequireApproval] = useState(false);
  const selected = state.tools.find((t) => t.id === selectedId) ?? state.tools[0];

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
    const slug = newToolName.toLowerCase().trim().replace(/[^a-z0-9]+/g, '.').replace(/^\.+|\.+$/g, '');
    const isHttp = newToolKind === 'http-spec';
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
        ? { endpointUrl: newToolTemplate.trim() || 'https://api.example.com/hook' }
        : { templateOutput: newToolTemplate.trim() || '{{input}}' }),
      enabled: true,
    });
    setSelectedId(saved.id);
    setArgsJson(JSON.stringify({ input: 'hello' }, null, 2));
    setNewToolName('');
    setNewToolDesc('');
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-bold text-slate-900">Tool Hub</h2>
        <p className="text-xs text-slate-600">Execute and verify real zero-dependency native tools or register custom tool specs.</p>
      </div>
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
          {state.tools.map((tool) => (
            <div
              key={tool.id}
              onClick={() => {
                setSelectedId(tool.id);
                const defaults: Record<string, string> = {};
                for (const p of tool.parameters) defaults[p.name] = p.defaultValue ?? '';
                setArgsJson(JSON.stringify(defaults, null, 2));
              }}
              className={`rounded-lg border p-3.5 cursor-pointer ${
                selected?.id === tool.id ? 'border-slate-900 bg-white' : 'border-slate-200 bg-white hover:bg-slate-50'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-slate-900">{tool.name}</p>
                  <p className="font-mono text-[11px] text-slate-500">{tool.id} · {tool.category} · {tool.kind}</p>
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
          ))}
        </div>
        <div className="lg:col-span-5 rounded-lg border border-slate-200 bg-white p-4 space-y-3 h-fit">
          <h3 className="text-sm font-semibold text-slate-900">Tool Tester: {selected?.name}</h3>
          <textarea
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
              <p className={testResult.ok ? 'font-semibold text-emerald-700' : 'font-semibold text-red-700'}>
                {testResult.ok ? `OK (${testResult.durationMs}ms)` : `ERROR (${testResult.durationMs}ms)`}
              </p>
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
  const [filterScope, setFilterScope] = useState<'all' | MemoryScope>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [key, setKey] = useState('');
  const [value, setValue] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);

  const handleAdd = () => {
    if (!canManage || !key.trim() || !value.trim()) return;
    controller.addMemoryEntry({ scope, namespace: 'default', key: key.trim(), value: value.trim(), tags: [scope] });
    setKey('');
    setValue('');
  };

  const visible = state.memory.filter((m) => {
    if (filterScope !== 'all' && m.scope !== filterScope) return false;
    const q = searchTerm.trim().toLowerCase();
    return !q || m.key.toLowerCase().includes(q) || m.value.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Memory System</h2>
          <p className="text-xs text-slate-600">Inspect, search, create, and clear scoped working, session, episodic, semantic, and procedural records.</p>
        </div>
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
      <div className="rounded-lg border border-slate-200 bg-white p-3 grid gap-2 sm:grid-cols-4">
        <select value={scope} onChange={(e) => setScope(e.target.value as MemoryScope)} className="rounded border border-slate-300 px-2 py-1.5 text-xs">
          <option value="working">working</option>
          <option value="session">session</option>
          <option value="episodic">episodic</option>
          <option value="semantic">semantic</option>
          <option value="procedural">procedural</option>
        </select>
        <input type="text" value={key} onChange={(e) => setKey(e.target.value)} placeholder="Key" className="rounded border border-slate-300 px-2.5 py-1.5 text-xs" />
        <input type="text" value={value} onChange={(e) => setValue(e.target.value)} placeholder="Value" className="rounded border border-slate-300 px-2.5 py-1.5 text-xs" />
        <button type="button" disabled={!canManage} onClick={handleAdd} className="rounded bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer">Add Memory</button>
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
          {visible.map((m) => (
            <div key={m.id} className="rounded-lg border border-slate-200 bg-white p-3 flex items-start justify-between gap-2 text-xs">
              <div>
                <p className="font-mono font-semibold text-slate-900">{m.scope} :: {m.key}</p>
                <p className="text-slate-600 mt-0.5">{m.value}</p>
              </div>
              <button type="button" disabled={!canManage} onClick={() => controller.deleteMemoryEntry(m.id)} className="text-rose-700 hover:underline cursor-pointer">
                Delete
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function KnowledgeView({ controller, state, canManage }: SubViewProps) {
  const [selectedKbId, setSelectedKbId] = useState(state.knowledgeBases[0]?.id ?? '');
  const [newKbName, setNewKbName] = useState('');
  const [docTitle, setDocTitle] = useState('');
  const [docContent, setDocContent] = useState('');
  const [query, setQuery] = useState('master plugin');
  const [results, setResults] = useState<KnowledgeSearchResult[]>([]);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);
  const activeKb = state.knowledgeBases.find((k) => k.id === selectedKbId) ?? state.knowledgeBases[0];

  const handleIngest = () => {
    if (!activeKb || !canManage || !docTitle.trim() || !docContent.trim()) return;
    controller.ingestDocument(activeKb.id, docTitle.trim(), 'manual', docContent.trim());
    setDocTitle('');
    setDocContent('');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Knowledge & RAG</h2>
          <p className="text-xs text-slate-600">Zero-dependency document ingestion, chunking, CMS sync, and local TF-cosine citation search.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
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
            <h3 className="text-sm font-semibold text-slate-900">Ingest Document</h3>
            <div className="flex items-center gap-1.5">
              <select value={activeKb?.id ?? ''} onChange={(e) => setSelectedKbId(e.target.value)} className="rounded border border-slate-300 px-2 py-1 text-xs">
                {state.knowledgeBases.map((kb) => (
                  <option key={kb.id} value={kb.id}>{kb.name} ({kb.documents.length} docs)</option>
                ))}
              </select>
              {activeKb && state.knowledgeBases.length > 1 ? (
                <button type="button" disabled={!canManage} onClick={() => controller.deleteKnowledgeBase(activeKb.id)} className="text-rose-700 cursor-pointer" aria-label="Delete knowledge base">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              ) : null}
            </div>
          </div>
          <input type="text" value={docTitle} onChange={(e) => setDocTitle(e.target.value)} placeholder="Document title" className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs" />
          <textarea rows={4} value={docContent} onChange={(e) => setDocContent(e.target.value)} placeholder="Paste content to chunk & index..." className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs" />
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" disabled={!canManage || !activeKb} onClick={handleIngest} className="inline-flex items-center gap-1.5 rounded bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer">
              <Plus className="h-3.5 w-3.5" /> Ingest & Chunk
            </button>
            <button
              type="button"
              disabled={!canManage || !activeKb}
              onClick={async () => {
                if (!activeKb) return;
                const count = await controller.importCmsContentToKnowledgeBase(activeKb.id);
                setSyncMsg(`Imported ${count} new CMS entry(ies).`);
              }}
              className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 cursor-pointer"
            >
              Sync CMS Content
            </button>
            {syncMsg ? <span className="text-[11px] text-emerald-700">{syncMsg}</span> : null}
          </div>
          <div className="space-y-1.5 pt-2 border-t border-slate-100">
            {activeKb?.documents.map((doc) => (
              <div key={doc.id} className="flex items-center justify-between text-xs rounded bg-slate-50 px-2.5 py-1.5">
                <span className="truncate font-medium text-slate-800">{doc.title} ({doc.chunkCount} chunks)</span>
                <button type="button" disabled={!canManage} onClick={() => controller.deleteDocument(activeKb.id, doc.id)} className="text-rose-700 cursor-pointer">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900">Citation Search</h3>
          <div className="flex gap-2">
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search knowledge base..." className="flex-1 rounded border border-slate-300 px-2.5 py-1.5 text-xs" />
            <button type="button" onClick={() => setResults(controller.queryKnowledge(query, activeKb ? [activeKb.id] : undefined))} className="inline-flex items-center gap-1 rounded bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer">
              <Search className="h-3.5 w-3.5" /> Search
            </button>
          </div>
          <div className="space-y-2">
            {results.length === 0 ? (
              <p className="text-xs text-slate-500">Run a search query to inspect ranked citations.</p>
            ) : (
              results.map((r) => (
                <div key={r.chunkId} className="rounded border border-slate-200 bg-slate-50 p-2.5 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-900">{r.documentTitle} #{r.chunkIndex}</span>
                    <span className="font-mono text-[11px] text-emerald-700">score {r.score}</span>
                  </div>
                  <p className="text-slate-600">{r.excerpt}</p>
                </div>
              ))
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
  const [content, setContent] = useState('');
  const [previewId, setPreviewId] = useState<string | null>(null);

  const download = (filename: string, text: string) => {
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const visible = state.artifacts.filter((a) => filterKind === 'all' || a.kind === filterKind);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold text-slate-900">Artifact Manager</h2>
        <select value={filterKind} onChange={(e) => setFilterKind(e.target.value as typeof filterKind)} className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs">
          <option value="all">All Kinds</option>
          <option value="document">Document</option>
          <option value="code">Code</option>
          <option value="report">Report</option>
          <option value="json">JSON</option>
          <option value="log">Log</option>
        </select>
      </div>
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
      </div>
      <div className="space-y-2">
        {visible.length === 0 ? (
          <div className="rounded-lg border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">No artifacts saved yet.</div>
        ) : (
          visible.map((art) => (
            <div key={art.id} className="rounded-lg border border-slate-200 bg-white p-3 space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-semibold text-slate-900">{art.name}</p>
                  <p className="text-slate-500">{art.kind} · v{art.version} · {art.sizeBytes} bytes</p>
                </div>
                <div className="flex gap-2">
                  <button type="button" onClick={() => setPreviewId(previewId === art.id ? null : art.id)} className="rounded border border-slate-300 px-2.5 py-1 cursor-pointer">
                    {previewId === art.id ? 'Hide' : 'Edit'}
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
  const [busyId, setBusyId] = useState<string | null>(null);
  const [suiteName, setSuiteName] = useState('');
  const [targetType, setTargetType] = useState<'agent' | 'tool'>('tool');
  const [targetId, setTargetId] = useState(state.tools[0]?.id ?? 'math.evaluate');
  const [assertionType, setAssertionType] = useState<'contains' | 'equals' | 'regex' | 'json_valid' | 'max_latency_ms'>('contains');
  const [caseInput, setCaseInput] = useState('4 + 6');
  const [expected, setExpected] = useState('10');
  const [newCaseBySuite, setNewCaseBySuite] = useState<Record<string, { name: string; input: string; expected: string }>>({});

  const targetOptions = targetType === 'tool' ? state.tools : state.agents;

  const handleCreateSuite = () => {
    if (!canManage || !suiteName.trim() || !targetId) return;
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

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-bold text-slate-900">Evaluation Lab</h2>
        <p className="text-xs text-slate-600">Create and execute deterministic test suites against real agents and native tools.</p>
      </div>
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
        <select value={assertionType} onChange={(e) => setAssertionType(e.target.value as typeof assertionType)} className="rounded border border-slate-300 px-2 py-1.5">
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
      <div className="grid gap-3 md:grid-cols-2">
        {state.evaluationSuites.map((suite) => {
          const draft = newCaseBySuite[suite.id] ?? { name: '', input: '', expected: '' };
          return (
            <div key={suite.id} className="rounded-lg border border-slate-200 bg-white p-4 space-y-3 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">{suite.name}</h3>
                  <p className="text-slate-600">{suite.description}</p>
                  <p className="font-mono text-[11px] text-slate-500 mt-1">
                    Target: {suite.targetType}:{suite.targetId} · {suite.cases.length} case(s)
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={busyId === suite.id}
                    onClick={async () => {
                      setBusyId(suite.id);
                      try {
                        await controller.runEvaluation(suite.id);
                      } finally {
                        setBusyId(null);
                      }
                    }}
                    className="inline-flex items-center gap-1 rounded bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                  >
                    <FlaskConical className="h-3.5 w-3.5" /> Run Suite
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
                <div className="flex gap-1.5 pt-1 border-t border-slate-100">
                  <input
                    type="text"
                    placeholder="Case input"
                    value={draft.input}
                    onChange={(e) => setNewCaseBySuite((prev) => ({ ...prev, [suite.id]: { ...draft, input: e.target.value } }))}
                    className="min-w-0 flex-1 rounded border border-slate-300 px-2 py-1 text-[11px]"
                  />
                  <input
                    type="text"
                    placeholder="Expected"
                    value={draft.expected}
                    onChange={(e) => setNewCaseBySuite((prev) => ({ ...prev, [suite.id]: { ...draft, expected: e.target.value } }))}
                    className="min-w-0 flex-1 rounded border border-slate-300 px-2 py-1 text-[11px]"
                  />
                  <button
                    type="button"
                    disabled={!draft.expected.trim()}
                    onClick={() => {
                      controller.saveEvaluationSuite({
                        ...suite,
                        cases: [
                          ...suite.cases,
                          {
                            id: `c_${Date.now().toString(36)}`,
                            name: draft.name.trim() || `Case ${suite.cases.length + 1}`,
                            input: draft.input,
                            assertion: { type: 'contains', expected: draft.expected.trim() },
                          },
                        ],
                      });
                      setNewCaseBySuite((prev) => ({ ...prev, [suite.id]: { name: '', input: '', expected: '' } }));
                    }}
                    className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 disabled:opacity-40 cursor-pointer"
                  >
                    + Case
                  </button>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
      {state.evaluationResults.length > 0 ? (
        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-slate-900">Historical Results</h3>
          {state.evaluationResults.map((res) => (
            <div key={res.id} className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-900">{res.suiteName}</span>
                <span className={`font-semibold ${res.failed === 0 ? 'text-emerald-700' : 'text-amber-700'}`}>
                  {res.passed}/{res.total} passed ({res.scorePercent}%) · {res.durationMs}ms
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
  const [serverStatus, setServerStatus] = useState<ServerAiStatusPayload | null>(null);
  const [loadingServer, setLoadingServer] = useState(false);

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

  const avgMs =
    state.executions.length > 0
      ? Math.round(state.executions.reduce((s, r) => s + r.durationMs, 0) / state.executions.length)
      : 0;
  const failed = state.executions.filter((e) => e.state === 'failed' || e.state === 'cancelled' || e.state === 'timed_out').length;
  const waiting = state.executions.filter((e) => e.state === 'waiting').length;

  const byTarget = Array.from(
    state.executions.reduce((map, run) => {
      const existing = map.get(run.targetName) ?? { name: run.targetName, total: 0, ok: 0, sumMs: 0 };
      existing.total += 1;
      if (run.state === 'completed') existing.ok += 1;
      existing.sumMs += run.durationMs;
      map.set(run.targetName, existing);
      return map;
    }, new Map<string, { name: string; total: number; ok: number; sumMs: number }>()).values()
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Observability Center</h2>
          <p className="text-xs text-slate-600">Metrics and step-level traces computed strictly from actual recorded executions.</p>
        </div>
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
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <p className="text-[11px] uppercase text-slate-500">Executions</p>
          <p className="text-xl font-bold tabular-nums text-slate-900">{state.executions.length}</p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <p className="text-[11px] uppercase text-slate-500">Avg Latency</p>
          <p className="text-xl font-bold tabular-nums text-slate-900">{avgMs}ms</p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <p className="text-[11px] uppercase text-slate-500">Errors / Blocked</p>
          <p className="text-xl font-bold tabular-nums text-rose-700">{failed}{waiting > 0 ? ` (${waiting} waiting)` : ''}</p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <p className="text-[11px] uppercase text-slate-500">Audit Events</p>
          <p className="text-xl font-bold tabular-nums text-slate-900">{state.auditEvents.length}</p>
        </div>
      </div>

      {byTarget.length > 0 ? (
        <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-2 text-xs">
          <h3 className="text-sm font-semibold text-slate-900">Per-Target Reliability</h3>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {byTarget.map((item) => {
              const rate = Math.round((item.ok / item.total) * 100);
              const avg = Math.round(item.sumMs / item.total);
              return (
                <div key={item.name} className="rounded border border-slate-200 bg-slate-50 p-2.5 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900 truncate">{item.name}</span>
                    <span className="font-mono text-[11px] text-emerald-700">{rate}% ok</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                    <div className="h-full bg-emerald-600" style={{ width: `${rate}%` }} />
                  </div>
                  <p className="text-[10px] text-slate-500 font-mono">{item.total} run(s) · avg {avg}ms</p>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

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
            {state.executions.length === 0 ? (
              <tr><td colSpan={6} className="px-3 py-6 text-center text-slate-500">No execution traces recorded yet.</td></tr>
            ) : (
              state.executions.map((run) => {
                const isOpen = expandedTraceId === run.id;
                return (
                  <React.Fragment key={run.id}>
                    <tr className="border-b border-slate-100">
                      <td className="px-3 py-2 font-medium text-slate-900">{run.targetName}</td>
                      <td className="px-3 py-2 font-mono text-[11px] text-slate-500">{run.traceId}</td>
                      <td className="px-3 py-2 uppercase font-semibold">{run.state}</td>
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
                          <div className="grid gap-1.5 sm:grid-cols-2">
                            {run.steps.map((s) => (
                              <div key={s.id} className="rounded border border-slate-200 bg-white px-2.5 py-1.5 text-[11px]">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-semibold text-slate-900">{s.name}</span>
                                  <span className="font-mono text-[10px] text-slate-500">{s.status} · {s.durationMs}ms</span>
                                </div>
                                <p className="text-slate-600 truncate">{s.outputSummary ?? s.error ?? s.kind}</p>
                              </div>
                            ))}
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
  const [name, setName] = useState('');
  const [trigger, setTrigger] = useState<'manual' | 'schedule' | 'webhook' | 'cms-event'>('manual');
  const [targetType, setTargetType] = useState<'agent' | 'workflow'>('agent');
  const [targetId, setTargetId] = useState(state.agents[0]?.id ?? '');
  const [payload, setPayload] = useState('master plugin');

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-bold text-slate-900">Automation Center</h2>
        <p className="text-xs text-slate-600">Configure manual, schedule, webhook, or CMS-event rules dispatching agents or workflows.</p>
      </div>
      <div className="rounded-lg border border-slate-200 bg-white p-3 grid gap-2 sm:grid-cols-6">
        <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="Automation rule name" className="sm:col-span-2 rounded border border-slate-300 px-2.5 py-1.5 text-xs" />
        <select value={trigger} onChange={(e) => setTrigger(e.target.value as typeof trigger)} className="rounded border border-slate-300 px-2 py-1.5 text-xs">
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
              scheduleOrEvent: trigger === 'schedule' ? '0 * * * *' : trigger,
              targetType,
              targetId,
              inputPayload: payload,
              enabled: true,
            });
            setName('');
          }}
          className="rounded bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40 cursor-pointer"
        >
          Add Rule
        </button>
        <input type="text" value={payload} onChange={(e) => setPayload(e.target.value)} placeholder="Input payload..." className="sm:col-span-6 rounded border border-slate-300 px-2.5 py-1.5 text-xs" />
      </div>
      <div className="space-y-2">
        {state.automations.map((rule) => (
          <div key={rule.id} className="rounded-lg border border-slate-200 bg-white p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div>
              <p className="font-semibold text-slate-900">{rule.name}</p>
              <p className="text-slate-500">
                Trigger: {rule.trigger} · {rule.targetType}:{rule.targetId}
                {rule.lastRunAt ? ` · Last run ${rule.lastRunAt.slice(11, 19)}` : ''}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <label className="inline-flex items-center gap-1 text-[11px]">
                <input
                  type="checkbox"
                  disabled={!canManage}
                  checked={rule.enabled}
                  onChange={(e) => controller.saveAutomation({ ...rule, enabled: e.target.checked })}
                />
                <span>Enabled</span>
              </label>
              <button type="button" onClick={() => void controller.runAutomationNow(rule.id)} className="rounded bg-emerald-700 px-2.5 py-1 text-white font-semibold cursor-pointer">Run Now</button>
              <button type="button" disabled={!canManage} onClick={() => controller.deleteAutomation(rule.id)} className="text-rose-700 cursor-pointer">Delete</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function DeploymentsView({ controller, state, canManage }: SubViewProps) {
  const [name, setName] = useState('');
  const [environment, setEnvironment] = useState<'cms-hosted' | 'nodejs' | 'docker' | 'kubernetes' | 'serverless'>('docker');
  const [targetId, setTargetId] = useState(state.agents[0]?.id ?? '');

  const downloadManifest = (depId: string, depName: string, manifestText: string) => {
    const blob = new Blob([manifestText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${depName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.manifest.txt`;
    a.click();
    URL.revokeObjectURL(url);
    controller.markDeploymentExported(depId);
  };

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-bold text-slate-900">Deployment Center</h2>
      <div className="rounded-lg border border-slate-200 bg-white p-3 grid gap-2 sm:grid-cols-4">
        <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="Target name (e.g. Prod Docker)" className="rounded border border-slate-300 px-2.5 py-1.5 text-xs" />
        <select value={environment} onChange={(e) => setEnvironment(e.target.value as typeof environment)} className="rounded border border-slate-300 px-2 py-1.5 text-xs">
          <option value="cms-hosted">CMS-Hosted</option>
          <option value="nodejs">Node.js</option>
          <option value="docker">Docker</option>
          <option value="kubernetes">Kubernetes</option>
          <option value="serverless">Serverless</option>
        </select>
        <select value={targetId} onChange={(e) => setTargetId(e.target.value)} className="rounded border border-slate-300 px-2 py-1.5 text-xs">
          {state.agents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </select>
        <button
          type="button"
          disabled={!canManage || !name.trim()}
          onClick={() => {
            controller.saveDeployment({
              name: name.trim(),
              environment,
              targetAgentOrWorkflowId: targetId || 'agent_cms_researcher',
              endpointHint: `/api/ai/${environment}`,
              status: 'configured',
              version: '1.0.0',
            });
            setName('');
          }}
          className="rounded bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40 cursor-pointer"
        >
          Add Target
        </button>
      </div>
      <div className="space-y-3">
        {state.deployments.map((dep) => {
          const manifest = generateDeploymentManifest(dep);
          return (
            <div key={dep.id} className="rounded-lg border border-slate-200 bg-white p-4 space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <p className="text-sm font-semibold text-slate-900">{dep.name}</p>
                  <span className="rounded border border-slate-200 bg-slate-100 px-2 py-0.5 font-mono text-[10px]">{dep.environment}</span>
                  <span className="rounded border border-sky-200 bg-sky-50 px-2 py-0.5 font-mono text-[10px] uppercase">{dep.status}</span>
                </div>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => downloadManifest(dep.id, dep.name, manifest)} className="inline-flex items-center gap-1 rounded border border-slate-300 px-2.5 py-1 cursor-pointer">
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
        })}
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
  const activeFile = project?.files.find((f) => f.path === activePath) ?? project?.files[0];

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
            <button type="button" onClick={downloadBundle} className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium cursor-pointer">
              <Download className="h-3.5 w-3.5" /> Export Bundle
            </button>
          ) : null}
        </div>
      </div>
      {project ? (
        <div className="grid gap-3 lg:grid-cols-12 rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="lg:col-span-3 border-r border-slate-200 bg-slate-50 p-3 space-y-2">
            <select value={project.id} onChange={(e) => setSelectedProjId(e.target.value)} className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs font-semibold">
              {state.projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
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
          <div className="lg:col-span-9 p-3">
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
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [liveMcpTools, setLiveMcpTools] = useState<Array<{ name: string; description?: string }>>([]);
  const [liveMcpOutput, setLiveMcpOutput] = useState<string | null>(null);
  const [liveMcpToolName, setLiveMcpToolName] = useState('check_cluster_health');
  const [liveA2aCard, setLiveA2aCard] = useState<Record<string, unknown> | null>(null);
  const [a2aPrompt, setA2aPrompt] = useState('Check live cluster health metrics');
  const [liveA2aOutput, setLiveA2aOutput] = useState<string | null>(null);
  const [liveBusy, setLiveBusy] = useState(false);

  if (kind === 'sdk') {
    return (
      <div className="space-y-4">
        <h2 className="text-lg font-bold text-slate-900">SDK Package Manager</h2>
        <div className="grid gap-2.5 md:grid-cols-2">
          {VALDEVRA_AGENT_SDK_PACKAGES.map((pkg) => (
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
      </div>
    );
  }

  if (kind === 'marketplace') {
    return (
      <div className="space-y-4">
        <h2 className="text-lg font-bold text-slate-900">Agent Marketplace</h2>
        {feedback ? (
          <div className={`rounded-md border p-3 text-xs ${feedback.ok ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-red-200 bg-red-50 text-red-900'}`}>
            {feedback.text}
          </div>
        ) : null}
        <div className="grid gap-3 md:grid-cols-2">
          {state.marketplace.map((ext) => (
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

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-bold text-slate-900">{isMcp ? 'MCP Integration' : 'A2A Integration'}</h2>
      {feedback ? (
        <div className={`rounded-md border p-3 text-xs ${feedback.ok ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-red-200 bg-red-50 text-red-900'}`}>
          {feedback.text}
        </div>
      ) : null}
      <div className="rounded-lg border border-slate-200 bg-white p-3 grid gap-2 sm:grid-cols-5 text-xs">
        <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder={isMcp ? 'Server name' : 'Peer agent name'} className="rounded border border-slate-300 px-2.5 py-1.5" />
        <input type="text" value={endpoint} onChange={(e) => setEndpoint(e.target.value)} placeholder={isMcp ? 'Endpoint or command' : 'Agent card URL'} className="rounded border border-slate-300 px-2.5 py-1.5" />
        {isMcp ? (
          <select value={transport} onChange={(e) => setTransport(e.target.value as typeof transport)} className="rounded border border-slate-300 px-2 py-1.5">
            <option value="streamable-http">streamable-http</option>
            <option value="sse">sse</option>
            <option value="stdio">stdio</option>
          </select>
        ) : (
          <input type="text" value={extras} onChange={(e) => setExtras(e.target.value)} placeholder="Capabilities (comma-sep)" className="rounded border border-slate-300 px-2.5 py-1.5" />
        )}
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
        {(isMcp ? state.mcpServers : state.a2aPeers).map((item) => (
          <div key={item.id} className="rounded-lg border border-slate-200 bg-white p-3 flex items-center justify-between text-xs">
            <div>
              <p className="font-semibold text-slate-900">{item.name}</p>
              <p className="font-mono text-[11px] text-slate-500">
                {'endpointOrCommand' in item
                  ? `${item.transport} · ${item.endpointOrCommand} (env: ${item.authEnvRef || 'none'})`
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
        ))}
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
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                {liveA2aCard ? 'Live Server Agent Card' : 'Generated Workspace Agent Card'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  const content = liveA2aCard ? JSON.stringify(liveA2aCard, null, 2) : a2aCardJson;
                  const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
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
            <pre className="overflow-x-auto rounded bg-slate-950 p-3 font-mono text-[11px] text-slate-100">
              {liveA2aCard ? JSON.stringify(liveA2aCard, null, 2) : a2aCardJson}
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
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-slate-900">System Health</h2>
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
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {defs.map((d) => {
            const h = state.moduleStates[d.manifest.id]?.lastHealth;
            return (
              <div key={d.manifest.id} className="rounded-lg border border-slate-200 bg-white p-3 text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-900">{d.manifest.name}</span>
                  <span className="uppercase text-[10px] font-semibold text-slate-600">{h?.status ?? 'unknown'}</span>
                </div>
                <p className="text-[11px] text-slate-500">{h?.summary ?? 'Pending check'}</p>
              </div>
            );
          })}
        </div>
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

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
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
      <div className="rounded-lg border border-slate-200 bg-white divide-y divide-slate-100">
        {state.auditEvents.slice(0, 40).map((evt) => (
          <div key={evt.id} className="p-3 text-xs flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-semibold text-slate-900">{evt.action} <span className="font-mono font-normal text-slate-500">→ {evt.target}</span></p>
              <p className="text-slate-600">{evt.detail}</p>
            </div>
            <div className="text-right text-[11px] text-slate-500">
              <p className="uppercase font-semibold">{evt.outcome}</p>
              <p className="font-mono">{evt.timestamp.slice(11, 19)}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
