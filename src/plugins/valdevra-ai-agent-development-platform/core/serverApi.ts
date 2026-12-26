import { getStudioAuthHeaders } from '@/src/valdevra/authBridge';

export type ServerProviderKind = 'openai' | 'gemini' | 'anthropic' | 'ollama';

export interface ServerProviderAvailability {
  id: string;
  type: ServerProviderKind;
  name: string;
  envSecretRef: string;
  configured: boolean;
  defaultBaseUrl: string;
  defaultModel?: string;
}

export interface ServerAiStatusPayload {
  release: string;
  runtimeMode: string;
  runtimeNote: string;
  agents: Array<{ name: string; description?: string; model: string }>;
  tools: string[];
  mcpTools: Array<{ name: string; description?: string }>;
  a2aAgentCard: {
    name: string;
    description: string;
    url: string;
    version: string;
    skills: Array<{ id: string; name: string; description: string; tags?: string[] }>;
  };
  memoryEntries: number;
  tracesRecorded: number;
  guardrails: string[];
  providers: ServerProviderAvailability[];
  auditCount: number;
  timestamp: string;
  endpoints: Record<string, string>;
}

export interface ServerProviderProbePayload {
  providerType: ServerProviderKind;
  envSecretRef: string;
  configured: boolean;
  reachable: boolean;
  latencyMs: number;
  httpStatus?: number;
  message: string;
  checkedAt: string;
}

export interface ServerPendingApproval {
  ticketId: string;
  toolName: string;
  args: unknown;
  reason?: string;
}

export interface ServerAiTurnPayload {
  runtimeMode: string;
  provider?: string;
  model?: string;
  sessionId: string;
  finalText: string;
  pendingApprovals: ServerPendingApproval[];
  usage: { inputTokens: number; outputTokens: number; totalTokens: number };
  eventCount?: number;
}

export interface ServerApiResult<T> {
  ok: boolean;
  status: number;
  data?: T;
  error?: string;
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<ServerApiResult<T>> {
  try {
    const res = await fetch(url, {
      ...init,
      headers: {
        Accept: 'application/json',
        ...getStudioAuthHeaders(),
        ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
        ...(init?.headers ?? {}),
      },
    });
    const text = await res.text();
    let parsed: unknown = undefined;
    if (text) {
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = undefined;
      }
    }
    if (!res.ok) {
      const msg =
        parsed && typeof parsed === 'object' && 'error' in parsed && typeof (parsed as { error: unknown }).error === 'string'
          ? (parsed as { error: string }).error
          : `Server returned HTTP ${res.status}.`;
      return { ok: false, status: res.status, error: msg };
    }
    return { ok: true, status: res.status, data: parsed as T };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      error: err instanceof Error ? err.message : 'Unable to reach server endpoint.',
    };
  }
}

export function fetchServerAiStatus(): Promise<ServerApiResult<ServerAiStatusPayload>> {
  return requestJson<ServerAiStatusPayload>('/api/ai/status');
}

export function testServerProvider(
  providerType: ServerProviderKind,
  envSecretRef: string
): Promise<ServerApiResult<ServerProviderProbePayload>> {
  return requestJson<ServerProviderProbePayload>('/api/ai/providers/test', {
    method: 'POST',
    body: JSON.stringify({ providerType, envSecretRef }),
  });
}

export function runServerAiTurn(input: {
  message: string;
  sessionId?: string;
  provider?: 'local' | ServerProviderKind;
  model?: string;
  systemInstruction?: string;
}): Promise<ServerApiResult<ServerAiTurnPayload>> {
  return requestJson<ServerAiTurnPayload>('/api/ai/turn', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export interface ServerAiStreamHandlers {
  onMeta?: (meta: { runtimeMode: string; provider?: string; model?: string; sessionId: string }) => void;
  onDelta?: (deltaText: string) => void;
  onApproval?: (payload: { sessionId: string; pendingApprovals: ServerPendingApproval[] }) => void;
  onDone?: (payload: ServerAiTurnPayload & { durationMs?: number }) => void;
  onError?: (error: string) => void;
}

export async function streamServerAiTurn(
  input: {
    message: string;
    sessionId?: string;
    provider?: 'local' | ServerProviderKind;
    model?: string;
    systemInstruction?: string;
  },
  handlers: ServerAiStreamHandlers,
  signal?: AbortSignal
): Promise<ServerApiResult<ServerAiTurnPayload & { durationMs?: number }>> {
  try {
    const res = await fetch('/api/ai/turn/stream', {
      method: 'POST',
      headers: {
        Accept: 'text/event-stream',
        'Content-Type': 'application/json',
        ...getStudioAuthHeaders(),
      },
      body: JSON.stringify(input),
      signal,
    });

    if (!res.ok) {
      const errText = await res.text();
      let msg = `Server returned HTTP ${res.status}.`;
      try {
        const parsed = JSON.parse(errText) as { error?: unknown };
        if (typeof parsed.error === 'string') msg = parsed.error;
      } catch {
        // ignore non-json error body
      }
      handlers.onError?.(msg);
      return { ok: false, status: res.status, error: msg };
    }

    if (!res.body) {
      const msg = 'Streaming response body unavailable.';
      handlers.onError?.(msg);
      return { ok: false, status: res.status, error: msg };
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let finalPayload: (ServerAiTurnPayload & { durationMs?: number }) | undefined;
    let streamError: string | undefined;

    const dispatchBlock = (rawBlock: string) => {
      const lines = rawBlock.split(/\r?\n/);
      let eventName = 'message';
      const dataLines: string[] = [];
      for (const line of lines) {
        if (line.startsWith('event:')) {
          eventName = line.slice(6).trim();
        } else if (line.startsWith('data:')) {
          dataLines.push(line.slice(5).trim());
        }
      }
      if (dataLines.length === 0) return;
      let payload: unknown;
      try {
        payload = JSON.parse(dataLines.join('\n'));
      } catch {
        return;
      }
      if (eventName === 'meta' && payload && typeof payload === 'object') {
        handlers.onMeta?.(payload as { runtimeMode: string; provider?: string; model?: string; sessionId: string });
      } else if (eventName === 'delta' && payload && typeof payload === 'object') {
        const text = (payload as { text?: unknown }).text;
        if (typeof text === 'string') handlers.onDelta?.(text);
      } else if (eventName === 'approval' && payload && typeof payload === 'object') {
        handlers.onApproval?.(payload as { sessionId: string; pendingApprovals: ServerPendingApproval[] });
      } else if (eventName === 'done' && payload && typeof payload === 'object') {
        finalPayload = payload as ServerAiTurnPayload & { durationMs?: number };
        handlers.onDone?.(finalPayload);
      } else if (eventName === 'error' && payload && typeof payload === 'object') {
        const errMsg = (payload as { error?: unknown }).error;
        streamError = typeof errMsg === 'string' ? errMsg : 'Server stream error.';
        handlers.onError?.(streamError);
      }
    };

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let sepIndex = buffer.indexOf('\n\n');
      while (sepIndex !== -1) {
        const block = buffer.slice(0, sepIndex);
        buffer = buffer.slice(sepIndex + 2);
        if (block.trim()) dispatchBlock(block);
        sepIndex = buffer.indexOf('\n\n');
      }
    }
    buffer += decoder.decode();
    if (buffer.trim()) dispatchBlock(buffer);

    if (streamError) {
      return { ok: false, status: 502, error: streamError };
    }
    if (finalPayload) {
      return { ok: true, status: 200, data: finalPayload };
    }
    return { ok: false, status: 500, error: 'Stream closed before completing.' };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return { ok: false, status: 0, error: 'Stream cancelled by operator.' };
    }
    const msg = err instanceof Error ? err.message : 'Unable to stream from server endpoint.';
    handlers.onError?.(msg);
    return { ok: false, status: 0, error: msg };
  }
}

export function resolveServerAiApproval(input: {
  sessionId: string;
  ticketId: string;
  approved: boolean;
  note?: string;
}): Promise<ServerApiResult<ServerAiTurnPayload>> {
  return requestJson<ServerAiTurnPayload>('/api/ai/approve', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function callServerMcpRpc(body: {
  jsonrpc: '2.0';
  id: string | number;
  method: string;
  params?: Record<string, unknown>;
}): Promise<ServerApiResult<{ jsonrpc: '2.0'; id: string | number | null; result?: unknown; error?: { code: number; message: string } }>> {
  return requestJson('/api/ai/mcp', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function fetchLiveA2aAgentCard(): Promise<ServerApiResult<Record<string, unknown>>> {
  return requestJson<Record<string, unknown>>('/.well-known/agent.json');
}

export interface ServerAiAuditEvent {
  seq: number;
  timestamp: string;
  category: string;
  action: string;
  outcome: 'allowed' | 'denied' | 'error';
  actorId?: string;
  resource?: string;
  detail?: string;
  hash: string;
}

export interface ServerAiAuditPayload {
  events: ServerAiAuditEvent[];
  chainStatus: {
    retainedCount: number;
    totalRecorded: number;
    prunedCount: number;
    headHash: string;
    hasSigningSecret: boolean;
  };
  integrity: {
    valid: boolean;
    checkedCount: number;
    brokenAtSeq?: number;
  };
  timestamp: string;
}

export function fetchServerAiAudit(
  limit = 50,
  outcome?: 'allowed' | 'denied' | 'error'
): Promise<ServerApiResult<ServerAiAuditPayload>> {
  const safeLimit = Math.min(200, Math.max(1, Math.floor(limit)));
  const outcomeParam = outcome ? `&outcome=${encodeURIComponent(outcome)}` : '';
  return requestJson<ServerAiAuditPayload>(`/api/ai/audit?limit=${safeLimit}${outcomeParam}`);
}

export function sendServerA2aTask(text: string): Promise<ServerApiResult<Record<string, unknown>>> {
  return requestJson<Record<string, unknown>>('/api/ai/a2a', {
    method: 'POST',
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: `a2a_${Date.now().toString(36)}`,
      method: 'message/send',
      params: {
        message: {
          role: 'user',
          parts: [{ kind: 'text', text }],
        },
      },
    }),
  });
}
