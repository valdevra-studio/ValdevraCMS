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
