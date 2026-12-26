import express, { type Express, type Request, type Response } from 'express';
import { createAuditLog, createCapabilityRegistry } from '../valdevra/governance.ts';
import {
  createServerAiPlatform,
  type ServerAiHealthSummary,
  type ServerAiPlatform,
  type ServerAiProjectRecord,
} from '../valdevra/aiServerRuntime.ts';
import {
  combineAbortSignals,
  readBoundedText,
  sanitizeJsonValue,
  validateProtocolUrl,
} from '../valdevra/ai/protocols/security.ts';
import { createOpenAiCompatibleModel } from '../valdevra/ai/models/openai.ts';
import { createGeminiModel } from '../valdevra/ai/models/gemini.ts';
import { createAnthropicModel } from '../valdevra/ai/models/anthropic.ts';
import { createOllamaModel } from '../valdevra/ai/models/ollama.ts';
import {
  createPiiRedactionGuardrail,
  createPromptInjectionGuardrail,
} from '../valdevra/ai/evals/guardrails.ts';
import { createTextMessage } from '../valdevra/ai/types.ts';
import type { AiModelAdapter } from '../valdevra/ai/models.ts';
import { resolveEffectiveStudioVar } from './runtimeEnvConfig.ts';
import type { StudioAuthService, StudioAuthenticatedActor } from './studioAuth.ts';

function readProviderEnvValue(envRef: string, env: NodeJS.ProcessEnv): string | undefined {
  if (envRef === 'OLLAMA_BASE_URL') {
    return resolveEffectiveStudioVar('OLLAMA_BASE_URL', env);
  }
  return env[envRef]?.trim();
}

export type ProviderKind = 'openai' | 'gemini' | 'anthropic' | 'ollama';

export interface ProviderAvailability {
  id: string;
  type: ProviderKind;
  name: string;
  envSecretRef: string;
  configured: boolean;
  defaultBaseUrl: string;
  defaultModel: string;
}

export interface ProviderProbeResult {
  providerType: ProviderKind;
  envSecretRef: string;
  configured: boolean;
  reachable: boolean;
  latencyMs: number;
  httpStatus?: number;
  message: string;
  checkedAt: string;
}

export interface AiRoutesOptions {
  release?: string;
  getProjects?: () => readonly ServerAiProjectRecord[];
  getHealthSummary?: () => Promise<ServerAiHealthSummary> | ServerAiHealthSummary;
  fetchImpl?: typeof fetch;
  env?: NodeJS.ProcessEnv;
  rateLimitPerMinute?: number;
  /** Verified Studio session auth service. When wired (as in server.ts), Bearer auth is strictly enforced on /api/ai/*. */
  authService?: StudioAuthService;
}

const KNOWN_PROVIDERS: readonly Omit<ProviderAvailability, 'configured'>[] = Object.freeze([
  {
    id: 'prov_openai',
    type: 'openai',
    name: 'OpenAI',
    envSecretRef: 'OPENAI_API_KEY',
    defaultBaseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4.1-mini',
  },
  {
    id: 'prov_gemini',
    type: 'gemini',
    name: 'Google Gemini',
    envSecretRef: 'GEMINI_API_KEY',
    defaultBaseUrl: 'https://generativelanguage.googleapis.com',
    defaultModel: 'gemini-2.5-flash',
  },
  {
    id: 'prov_anthropic',
    type: 'anthropic',
    name: 'Anthropic',
    envSecretRef: 'ANTHROPIC_API_KEY',
    defaultBaseUrl: 'https://api.anthropic.com/v1',
    defaultModel: 'claude-sonnet-4-0',
  },
  {
    id: 'prov_ollama',
    type: 'ollama',
    name: 'Ollama (Local)',
    envSecretRef: 'OLLAMA_BASE_URL',
    defaultBaseUrl: 'http://127.0.0.1:11434',
    defaultModel: 'llama3.2',
  },
]);

const PERMITTED_PROVIDER_ENV_REFS = new Set(KNOWN_PROVIDERS.map((p) => p.envSecretRef));
const SAFE_ID_PATTERN = /^[a-zA-Z0-9._:-]{1,120}$/;
const SAFE_MODEL_ID_PATTERN = /^[a-zA-Z0-9._:/-]{1,80}$/;

function createServerProviderAdapter(
  providerType: ProviderKind,
  requestedModel: string | undefined,
  env: NodeJS.ProcessEnv,
  fetchImpl: typeof fetch
): { adapter: AiModelAdapter; model: string } | { error: string; status: number } {
  const meta = KNOWN_PROVIDERS.find((p) => p.type === providerType);
  if (!meta) return { error: 'Unsupported provider type.', status: 400 };
  const secretOrUrl = readProviderEnvValue(meta.envSecretRef, env);
  if (!secretOrUrl) {
    return {
      error: `${meta.name} is not configured on the server. Set ${meta.envSecretRef} in server environment variables.`,
      status: 400,
    };
  }
  const modelCandidate = requestedModel?.trim() || meta.defaultModel;
  if (!SAFE_MODEL_ID_PATTERN.test(modelCandidate)) {
    return { error: 'Invalid model identifier.', status: 400 };
  }

  if (providerType === 'openai') {
    return {
      model: modelCandidate,
      adapter: createOpenAiCompatibleModel({
        model: modelCandidate,
        apiKey: secretOrUrl,
        baseUrl: meta.defaultBaseUrl,
        fetch: fetchImpl,
      }),
    };
  }
  if (providerType === 'gemini') {
    return {
      model: modelCandidate,
      adapter: createGeminiModel({
        model: modelCandidate,
        apiKey: secretOrUrl,
        baseUrl: meta.defaultBaseUrl,
        fetch: fetchImpl,
      }),
    };
  }
  if (providerType === 'anthropic') {
    return {
      model: modelCandidate,
      adapter: createAnthropicModel({
        model: modelCandidate,
        apiKey: secretOrUrl,
        baseUrl: meta.defaultBaseUrl,
        fetch: fetchImpl,
      }),
    };
  }
  try {
    const validated = validateProtocolUrl(secretOrUrl, { allowPrivateNetwork: true });
    return {
      model: modelCandidate,
      adapter: createOllamaModel({
        model: modelCandidate,
        baseUrl: validated.toString().replace(/\/+$/, ''),
        fetch: fetchImpl,
      }),
    };
  } catch (err) {
    return {
      error: `Invalid OLLAMA_BASE_URL configured on server: ${err instanceof Error ? err.message : 'invalid URL'}`,
      status: 400,
    };
  }
}

function isPermittedEnvRef(envRef: string): boolean {
  if (PERMITTED_PROVIDER_ENV_REFS.has(envRef)) return true;
  return /^AI_PROVIDER_[A-Z0-9_]{1,48}_(API_KEY|BASE_URL)$/.test(envRef);
}

function getProviderAvailabilityList(env: NodeJS.ProcessEnv): ProviderAvailability[] {
  return KNOWN_PROVIDERS.map((p) => ({
    ...p,
    configured: Boolean(readProviderEnvValue(p.envSecretRef, env)),
  }));
}

function sanitizeIdentifier(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (!trimmed || !SAFE_ID_PATTERN.test(trimmed)) return fallback;
  return trimmed;
}

function extractA2aOrigin(req: Request): string {
  const hostHeader = typeof req.headers.host === 'string' ? req.headers.host : 'localhost:3000';
  const safeHost = /^[a-zA-Z0-9._:-]{1,128}$/.test(hostHeader) ? hostHeader : 'localhost:3000';
  const proto = req.protocol === 'https' ? 'https' : 'http';
  return `${proto}://${safeHost}`;
}

export async function probeServerProvider(
  providerType: ProviderKind,
  requestedEnvRef: string | undefined,
  env: NodeJS.ProcessEnv = process.env,
  fetchImpl: typeof fetch = fetch
): Promise<ProviderProbeResult> {
  const checkedAt = new Date().toISOString();
  const meta = KNOWN_PROVIDERS.find((p) => p.type === providerType);
  if (!meta) {
    return {
      providerType,
      envSecretRef: requestedEnvRef ?? '',
      configured: false,
      reachable: false,
      latencyMs: 0,
      message: 'Unsupported provider type.',
      checkedAt,
    };
  }

  const envSecretRef = (requestedEnvRef?.trim() || meta.envSecretRef).toUpperCase();
  if (!isPermittedEnvRef(envSecretRef)) {
    return {
      providerType,
      envSecretRef,
      configured: false,
      reachable: false,
      latencyMs: 0,
      message:
        'Environment variable name is not permitted. Use standard provider names or AI_PROVIDER_*_API_KEY / AI_PROVIDER_*_BASE_URL.',
      checkedAt,
    };
  }

  const rawValue = readProviderEnvValue(envSecretRef, env);
  if (!rawValue) {
    return {
      providerType,
      envSecretRef,
      configured: false,
      reachable: false,
      latencyMs: 0,
      message: `Server environment variable ${envSecretRef} is not configured.`,
      checkedAt,
    };
  }

  const startedAt = Date.now();
  const { signal, dispose } = combineAbortSignals(undefined, 5000);
  try {
    let targetUrl: string;
    const headers: Record<string, string> = { Accept: 'application/json' };

    if (providerType === 'openai') {
      targetUrl = 'https://api.openai.com/v1/models';
      headers.Authorization = `Bearer ${rawValue}`;
    } else if (providerType === 'gemini') {
      targetUrl = 'https://generativelanguage.googleapis.com/v1beta/models';
      headers['x-goog-api-key'] = rawValue;
    } else if (providerType === 'anthropic') {
      targetUrl = 'https://api.anthropic.com/v1/models';
      headers['x-api-key'] = rawValue;
      headers['anthropic-version'] = '2023-06-01';
    } else {
      const validated = validateProtocolUrl(`${rawValue.replace(/\/+$/, '')}/api/tags`, {
        allowPrivateNetwork: true,
      });
      targetUrl = validated.toString();
    }

    const res = await fetchImpl(targetUrl, {
      method: 'GET',
      headers,
      signal,
    });
    await readBoundedText(res, 65_536, `${meta.name} probe response`);
    const latencyMs = Date.now() - startedAt;

    if (res.ok) {
      return {
        providerType,
        envSecretRef,
        configured: true,
        reachable: true,
        latencyMs,
        httpStatus: res.status,
        message: `${meta.name} responded with HTTP ${res.status} in ${latencyMs}ms.`,
        checkedAt,
      };
    }

    return {
      providerType,
      envSecretRef,
      configured: true,
      reachable: false,
      latencyMs,
      httpStatus: res.status,
      message: `${meta.name} returned HTTP ${res.status}. Verify server credential validity and quota.`,
      checkedAt,
    };
  } catch (err) {
    const latencyMs = Date.now() - startedAt;
    const reason = err instanceof Error ? err.message : 'Network error';
    return {
      providerType,
      envSecretRef,
      configured: true,
      reachable: false,
      latencyMs,
      message: `Unable to reach ${meta.name}: ${reason}`,
      checkedAt,
    };
  } finally {
    dispose();
  }
}

function createRateLimiter(maxPerMinute: number) {
  const buckets = new Map<string, { count: number; resetAt: number }>();
  return (key: string): boolean => {
    const now = Date.now();
    const existing = buckets.get(key);
    if (!existing || now >= existing.resetAt) {
      buckets.set(key, { count: 1, resetAt: now + 60_000 });
      if (buckets.size > 500) {
        for (const [k, v] of buckets.entries()) {
          if (now >= v.resetAt) buckets.delete(k);
        }
      }
      return true;
    }
    if (existing.count >= maxPerMinute) return false;
    existing.count += 1;
    return true;
  };
}

export interface MountedServerAiRoutes {
  platform: ServerAiPlatform;
  auditLog: ReturnType<typeof createAuditLog>;
  capabilities: ReturnType<typeof createCapabilityRegistry>;
  routes: string[];
}

export function mountServerAiRoutes(app: Express, options: AiRoutesOptions = {}): MountedServerAiRoutes {
  const env = options.env ?? process.env;
  const fetchImpl = options.fetchImpl ?? fetch;
  const release = options.release ?? '1.0.0';
  const startedAt = Date.now();
  let requestsServed = 0;

  const auditLog = createAuditLog({ maxEvents: 250 });
  const capabilities = createCapabilityRegistry({ auditLog });

  const defaultProjects: ServerAiProjectRecord[] = [
    {
      id: 'prj_cms_core',
      name: 'valdevracms-master-runtime',
      target: 'node',
      region: 'local',
      createdAt: new Date(startedAt).toISOString(),
    },
  ];

  const platform = createServerAiPlatform({
    release,
    auditLog,
    capabilities,
    getProjects: options.getProjects ?? (() => defaultProjects),
    getHealthSummary:
      options.getHealthSummary ??
      (() => ({
        ok: true,
        status: 'healthy',
        uptimeSec: Math.max(0, Math.floor((Date.now() - startedAt) / 1000)),
        requestsServed,
        wsClients: 0,
      })),
  });

  const allowRate = createRateLimiter(options.rateLimitPerMinute ?? 60);
  const jsonParser = express.json({ limit: '512kb' });

  const requireActor = (req: Request, res: Response): StudioAuthenticatedActor | null => {
    if (!options.authService) {
      return {
        id: 'cms-operator',
        displayName: 'Local Test Operator',
        role: 'superadmin',
        isSuperAdmin: true,
        authSource: 'session-token',
        tokenId: 'local-test',
      };
    }
    const actor = options.authService.resolveRequestActor(req);
    if (!actor) {
      res.status(401).json({
        code: 'AUTH_REQUIRED',
        error: 'Studio authentication required for AI platform endpoints.',
      });
      return null;
    }
    return actor;
  };

  const requireSuperAdmin = (req: Request, res: Response): StudioAuthenticatedActor | null => {
    const actor = requireActor(req, res);
    if (!actor) return null;
    if (!actor.isSuperAdmin && actor.role !== 'superadmin') {
      res.status(403).json({
        code: 'FORBIDDEN',
        error: 'Studio superadmin role required for this AI platform operation.',
      });
      return null;
    }
    return actor;
  };

  const checkRateLimit = (req: Request, res: Response): boolean => {
    const ip = req.ip || 'unknown';
    if (!allowRate(ip)) {
      res.status(429).json({ error: 'Rate limit exceeded for AI platform endpoint. Retry shortly.' });
      return false;
    }
    requestsServed += 1;
    return true;
  };

  app.get('/api/ai/status', async (req: Request, res: Response) => {
    if (!requireActor(req, res)) return;
    try {
      requestsServed += 1;
      const status = await platform.getStatus();
      const origin = extractA2aOrigin(req);
      const providers = getProviderAvailabilityList(env);
      const hasLiveProvider = providers.some((p) => p.configured);
      res.status(200).json({
        ...status,
        a2aAgentCard: {
          ...status.a2aAgentCard,
          url: `${origin}/api/ai/a2a`,
        },
        runtimeMode: hasLiveProvider ? 'hybrid-local-and-live-providers' : 'deterministic-local-coordinator',
        runtimeNote: hasLiveProvider
          ? 'Deterministic local coordinator plus configured server-side LLM provider(s) active with prompt-injection & PII redaction guardrails.'
          : 'Executes guarded server-side tools, memory recall, MCP JSON-RPC, A2A tasks, and HITL approvals locally. External LLM providers activate only when server env vars are set.',
        providers,
        endpoints: {
          status: '/api/ai/status',
          turn: '/api/ai/turn',
          turnStream: '/api/ai/turn/stream',
          approve: '/api/ai/approve',
          mcp: '/api/ai/mcp',
          a2a: '/api/ai/a2a',
          agentCard: '/.well-known/agent.json',
          providerTest: '/api/ai/providers/test',
          audit: '/api/ai/audit',
        },
        auditCount: auditLog.getChainStatus().retainedCount,
        timestamp: new Date().toISOString(),
      });
    } catch {
      res.status(500).json({ error: 'Failed to inspect server AI runtime status.' });
    }
  });

  const injectionGuard = createPromptInjectionGuardrail();
  const piiGuard = createPiiRedactionGuardrail();

  app.post('/api/ai/turn', jsonParser, async (req: Request, res: Response) => {
    const actor = requireActor(req, res);
    if (!actor) return;
    if (!checkRateLimit(req, res)) return;
    try {
      const body = sanitizeJsonValue((req.body ?? {}) as Record<string, unknown>);
      const message = typeof body.message === 'string' ? body.message.trim() : '';
      if (!message) {
        res.status(400).json({ error: 'Field "message" must be a non-empty string.' });
        return;
      }
      if (message.length > 8000) {
        res.status(400).json({ error: 'Field "message" exceeds maximum length of 8000 characters.' });
        return;
      }
      const userId = options.authService
        ? sanitizeIdentifier(actor.id, 'cms-operator')
        : sanitizeIdentifier(body.userId, 'cms-operator');
      const sessionId =
        typeof body.sessionId === 'string' && body.sessionId.trim()
          ? sanitizeIdentifier(body.sessionId, `sess-${Date.now().toString(36)}`)
          : `sess-${Date.now().toString(36)}`;

      const requestedProvider = typeof body.provider === 'string' ? body.provider.trim().toLowerCase() : 'local';
      if (
        requestedProvider === 'openai' ||
        requestedProvider === 'gemini' ||
        requestedProvider === 'anthropic' ||
        requestedProvider === 'ollama'
      ) {
        const inputMsg = createTextMessage('user', message);
        const injVerdict = await injectionGuard.evaluateInput?.(inputMsg, {} as never);
        if (injVerdict && !injVerdict.allowed) {
          auditLog.record({
            category: 'capability',
            action: `ai:provider-turn:${requestedProvider}`,
            outcome: 'denied',
            actorId: userId,
            resource: sessionId,
            detail: injVerdict.reason,
          });
          res.status(400).json({ error: injVerdict.reason ?? 'Input blocked by prompt-injection guardrail.' });
          return;
        }
        const piiVerdict = await piiGuard.evaluateInput?.(inputMsg, {} as never);
        const sanitizedPrompt = piiVerdict?.modifiedText ?? message;

        const modelReq = typeof body.model === 'string' ? body.model : undefined;
        const sysInstruction =
          typeof body.systemInstruction === 'string' && body.systemInstruction.trim()
            ? body.systemInstruction.trim().slice(0, 2000)
            : 'You are a helpful AI assistant inside ValdevraCMS. Keep responses concise and factual.';

        const built = createServerProviderAdapter(requestedProvider, modelReq, env, fetchImpl);
        if ('error' in built) {
          res.status(built.status).json({ error: built.error });
          return;
        }

        const { signal, dispose } = combineAbortSignals(undefined, 15_000);
        try {
          const response = await built.adapter.generate({
            model: built.model,
            systemInstruction: sysInstruction,
            messages: [createTextMessage('user', sanitizedPrompt)],
            signal,
          });
          const outVerdict = await piiGuard.evaluateOutput?.(response, {} as never);
          const rawText = response.message.parts
            .filter((p): p is { type: 'text'; text: string } => p.type === 'text')
            .map((p) => p.text)
            .join('\n')
            .trim();
          const finalText = outVerdict?.modifiedText ?? rawText;

          auditLog.record({
            category: 'capability',
            action: `ai:provider-turn:${requestedProvider}`,
            outcome: 'allowed',
            actorId: userId,
            resource: sessionId,
            metadata: {
              provider: requestedProvider,
              model: built.model,
              totalTokens: response.usage.totalTokens,
            },
          });

          res.status(200).json({
            runtimeMode: 'live-provider',
            provider: requestedProvider,
            model: built.model,
            sessionId,
            finalText,
            pendingApprovals: [],
            usage: response.usage,
            eventCount: 1,
          });
          return;
        } catch (providerErr) {
          const safeMsg = providerErr instanceof Error ? providerErr.message.slice(0, 300) : 'Upstream provider request failed.';
          auditLog.record({
            category: 'capability',
            action: `ai:provider-turn:${requestedProvider}`,
            outcome: 'error',
            actorId: userId,
            resource: sessionId,
            detail: safeMsg,
          });
          res.status(502).json({ error: safeMsg });
          return;
        } finally {
          dispose();
        }
      }

      const result = await platform.runTurn({ userId, sessionId, message });
      res.status(200).json({
        runtimeMode: 'deterministic-local-coordinator',
        provider: 'local',
        model: 'valdevra:server-coordinator',
        sessionId: result.sessionId,
        finalText: result.finalText,
        pendingApprovals: result.pendingApprovals,
        usage: result.usage,
        eventCount: result.events.length,
        events: result.events.slice(-12),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Server AI turn failed.';
      res.status(400).json({ error: msg });
    }
  });

  app.post('/api/ai/turn/stream', jsonParser, async (req: Request, res: Response) => {
    const actor = requireActor(req, res);
    if (!actor) return;
    if (!checkRateLimit(req, res)) return;
    const body = sanitizeJsonValue((req.body ?? {}) as Record<string, unknown>);
    const message = typeof body.message === 'string' ? body.message.trim() : '';
    if (!message) {
      res.status(400).json({ error: 'Field "message" must be a non-empty string.' });
      return;
    }
    if (message.length > 8000) {
      res.status(400).json({ error: 'Field "message" exceeds maximum length of 8000 characters.' });
      return;
    }

    const userId = options.authService
      ? sanitizeIdentifier(actor.id, 'cms-operator')
      : sanitizeIdentifier(body.userId, 'cms-operator');
    const sessionId =
      typeof body.sessionId === 'string' && body.sessionId.trim()
        ? sanitizeIdentifier(body.sessionId, `sess-${Date.now().toString(36)}`)
        : `sess-${Date.now().toString(36)}`;
    const requestedProvider =
      typeof body.provider === 'string' ? body.provider.trim().toLowerCase() : 'local';

    const abortController = new AbortController();
    const onClose = () => {
      if (!res.writableEnded) abortController.abort();
    };
    res.on('close', onClose);

    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    if (typeof res.flushHeaders === 'function') {
      res.flushHeaders();
    }

    const sendEvent = (event: string, data: unknown) => {
      if (res.writableEnded) return;
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    const startedAt = Date.now();
    try {
      const inputMsg = createTextMessage('user', message);
      if (
        requestedProvider === 'openai' ||
        requestedProvider === 'gemini' ||
        requestedProvider === 'anthropic' ||
        requestedProvider === 'ollama'
      ) {
        const injVerdict = await injectionGuard.evaluateInput?.(inputMsg, {} as never);
        if (injVerdict && !injVerdict.allowed) {
          auditLog.record({
            category: 'capability',
            action: `ai:provider-stream:${requestedProvider}`,
            outcome: 'denied',
            actorId: userId,
            resource: sessionId,
            detail: injVerdict.reason,
          });
          sendEvent('error', {
            error: injVerdict.reason ?? 'Input blocked by prompt-injection guardrail.',
          });
          res.end();
          return;
        }

        const piiVerdict = await piiGuard.evaluateInput?.(inputMsg, {} as never);
        const sanitizedPrompt = piiVerdict?.modifiedText ?? message;
        const modelReq = typeof body.model === 'string' ? body.model : undefined;
        const sysInstruction =
          typeof body.systemInstruction === 'string' && body.systemInstruction.trim()
            ? body.systemInstruction.trim().slice(0, 2000)
            : 'You are a helpful AI assistant inside ValdevraCMS. Keep responses concise and factual.';

        const built = createServerProviderAdapter(requestedProvider, modelReq, env, fetchImpl);
        if ('error' in built) {
          sendEvent('error', { error: built.error });
          res.end();
          return;
        }

        sendEvent('meta', {
          runtimeMode: 'live-provider-stream',
          provider: requestedProvider,
          model: built.model,
          sessionId,
        });

        const { signal, dispose } = combineAbortSignals(abortController.signal, 20_000);
        try {
          let accumulated = '';
          let usage = { inputTokens: 0, outputTokens: 0, totalTokens: 0 };

          if (built.adapter.generateStream) {
            for await (const chunk of built.adapter.generateStream({
              model: built.model,
              systemInstruction: sysInstruction,
              messages: [createTextMessage('user', sanitizedPrompt)],
              signal,
            })) {
              if (signal.aborted || res.writableEnded) break;
              if (chunk.deltaText) {
                accumulated += chunk.deltaText;
                sendEvent('delta', { text: chunk.deltaText });
              }
              if (chunk.finalResponse) {
                usage = chunk.finalResponse.usage;
                if (!accumulated) {
                  const textFromFinal = chunk.finalResponse.message.parts
                    .filter((p): p is { type: 'text'; text: string } => p.type === 'text')
                    .map((p) => p.text)
                    .join('\n')
                    .trim();
                  if (textFromFinal) {
                    accumulated = textFromFinal;
                    sendEvent('delta', { text: textFromFinal });
                  }
                }
              }
            }
          } else {
            const response = await built.adapter.generate({
              model: built.model,
              systemInstruction: sysInstruction,
              messages: [createTextMessage('user', sanitizedPrompt)],
              signal,
            });
            usage = response.usage;
            accumulated = response.message.parts
              .filter((p): p is { type: 'text'; text: string } => p.type === 'text')
              .map((p) => p.text)
              .join('\n')
              .trim();
            if (accumulated) sendEvent('delta', { text: accumulated });
          }

          const outVerdict = await piiGuard.evaluateOutput?.(
            {
              model: built.model,
              provider: requestedProvider,
              message: createTextMessage('assistant', accumulated),
              finishReason: 'stop',
              usage,
            },
            {} as never
          );
          const finalText = outVerdict?.modifiedText ?? accumulated;

          auditLog.record({
            category: 'capability',
            action: `ai:provider-stream:${requestedProvider}`,
            outcome: 'allowed',
            actorId: userId,
            resource: sessionId,
            metadata: {
              provider: requestedProvider,
              model: built.model,
              totalTokens: usage.totalTokens,
              durationMs: Date.now() - startedAt,
            },
          });

          sendEvent('done', {
            runtimeMode: 'live-provider-stream',
            provider: requestedProvider,
            model: built.model,
            sessionId,
            finalText,
            pendingApprovals: [],
            usage,
            durationMs: Date.now() - startedAt,
          });
        } catch (providerErr) {
          const safeMsg =
            providerErr instanceof Error
              ? providerErr.message.slice(0, 300)
              : 'Upstream provider streaming failed.';
          auditLog.record({
            category: 'capability',
            action: `ai:provider-stream:${requestedProvider}`,
            outcome: 'error',
            actorId: userId,
            resource: sessionId,
            detail: safeMsg,
          });
          sendEvent('error', { error: safeMsg });
        } finally {
          dispose();
          if (!res.writableEnded) res.end();
        }
        return;
      }

      sendEvent('meta', {
        runtimeMode: 'deterministic-local-coordinator',
        provider: 'local',
        model: 'valdevra:server-coordinator',
        sessionId,
      });

      const result = await platform.runTurn({ userId, sessionId, message });
      if (result.pendingApprovals.length > 0) {
        sendEvent('approval', {
          sessionId: result.sessionId,
          pendingApprovals: result.pendingApprovals,
        });
      }

      const fullText = result.finalText || '';
      if (fullText) {
        // Stream coherent chunks cleanly without artificial latency bloat.
        const tokens = fullText.match(/\S+\s*/g) ?? [fullText];
        const chunkSize = Math.max(1, Math.ceil(tokens.length / 8));
        for (let i = 0; i < tokens.length; i += chunkSize) {
          if (abortController.signal.aborted || res.writableEnded) break;
          sendEvent('delta', { text: tokens.slice(i, i + chunkSize).join('') });
        }
      }

      sendEvent('done', {
        runtimeMode: 'deterministic-local-coordinator',
        provider: 'local',
        model: 'valdevra:server-coordinator',
        sessionId: result.sessionId,
        finalText: fullText,
        pendingApprovals: result.pendingApprovals,
        usage: result.usage,
        eventCount: result.events.length,
        durationMs: Date.now() - startedAt,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message.slice(0, 300) : 'Server AI stream failed.';
      sendEvent('error', { error: msg });
    } finally {
      res.off('close', onClose);
      if (!res.writableEnded) res.end();
    }
  });

  app.post('/api/ai/approve', jsonParser, async (req: Request, res: Response) => {
    const actor = requireSuperAdmin(req, res);
    if (!actor) return;
    if (!checkRateLimit(req, res)) return;
    try {
      const body = sanitizeJsonValue((req.body ?? {}) as Record<string, unknown>);
      const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : '';
      const ticketId = typeof body.ticketId === 'string' ? body.ticketId.trim() : '';
      if (!sessionId || !SAFE_ID_PATTERN.test(sessionId)) {
        res.status(400).json({ error: 'Valid "sessionId" is required.' });
        return;
      }
      if (!ticketId || !SAFE_ID_PATTERN.test(ticketId)) {
        res.status(400).json({ error: 'Valid "ticketId" is required.' });
        return;
      }
      if (typeof body.approved !== 'boolean') {
        res.status(400).json({ error: 'Field "approved" must be a boolean.' });
        return;
      }
      const userId = options.authService
        ? sanitizeIdentifier(actor.id, 'cms-operator')
        : sanitizeIdentifier(body.userId, 'cms-operator');
      const reviewerId = options.authService
        ? sanitizeIdentifier(actor.id, 'cms-reviewer')
        : sanitizeIdentifier(body.reviewerId, 'cms-reviewer');
      const note = typeof body.note === 'string' ? body.note.slice(0, 500) : undefined;

      const result = await platform.approveTurn({
        userId,
        sessionId,
        ticketId,
        reviewerId,
        approved: body.approved,
        note,
      });

      res.status(200).json({
        runtimeMode: 'deterministic-local-coordinator',
        sessionId: result.sessionId,
        finalText: result.finalText,
        pendingApprovals: result.pendingApprovals,
        usage: result.usage,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Approval resolution failed.';
      res.status(400).json({ error: msg });
    }
  });

  app.post('/api/ai/mcp', jsonParser, async (req: Request, res: Response) => {
    const actor = requireActor(req, res);
    if (!actor) return;
    if (!checkRateLimit(req, res)) return;
    try {
      const payload = sanitizeJsonValue(req.body ?? {});
      const rpcResponse = await platform.mcpServer.handleJsonRpc(payload, {
        actorId: options.authService ? actor.id : 'cms-mcp-client',
        grantedPermissions: ['runtime:read'],
      });
      if (rpcResponse === null) {
        res.status(202).end();
        return;
      }
      res.status(200).json(rpcResponse);
    } catch {
      res.status(400).json({
        jsonrpc: '2.0',
        id: null,
        error: { code: -32700, message: 'Invalid JSON-RPC request payload.' },
      });
    }
  });

  app.get('/.well-known/agent.json', (req: Request, res: Response) => {
    requestsServed += 1;
    const origin = extractA2aOrigin(req);
    const card = platform.a2aServer.getAgentCard(origin);
    res.status(200).json({
      ...card,
      url: `${origin}/api/ai/a2a`,
    });
  });

  app.post('/api/ai/a2a', jsonParser, async (req: Request, res: Response) => {
    const actor = requireActor(req, res);
    if (!actor) return;
    if (!checkRateLimit(req, res)) return;
    try {
      const payload = sanitizeJsonValue(req.body ?? {});
      const rpcResponse = await platform.a2aServer.handleJsonRpc(payload, {
        userId: options.authService ? actor.id : 'cms-a2a-peer',
        actorId: options.authService ? actor.id : 'cms-a2a-peer',
        grantedPermissions: ['runtime:read'],
      });
      res.status(200).json(rpcResponse);
    } catch {
      res.status(400).json({
        jsonrpc: '2.0',
        id: null,
        error: { code: -32700, message: 'Invalid A2A JSON-RPC request payload.' },
      });
    }
  });

  app.post('/api/ai/providers/test', jsonParser, async (req: Request, res: Response) => {
    if (!requireSuperAdmin(req, res)) return;
    if (!checkRateLimit(req, res)) return;
    const body = sanitizeJsonValue((req.body ?? {}) as Record<string, unknown>);
    const providerType = body.providerType;
    if (
      providerType !== 'openai' &&
      providerType !== 'gemini' &&
      providerType !== 'anthropic' &&
      providerType !== 'ollama'
    ) {
      res.status(400).json({ error: 'Invalid "providerType". Expected openai, gemini, anthropic, or ollama.' });
      return;
    }
    const envSecretRef = typeof body.envSecretRef === 'string' ? body.envSecretRef : undefined;
    const probe = await probeServerProvider(providerType, envSecretRef, env, fetchImpl);
    res.status(200).json(probe);
  });

  app.get('/api/ai/audit', (req: Request, res: Response) => {
    if (!requireSuperAdmin(req, res)) return;
    requestsServed += 1;
    const rawLimit = typeof req.query.limit === 'string' ? Number(req.query.limit) : 50;
    const limit = Number.isFinite(rawLimit) ? Math.min(200, Math.max(1, Math.floor(rawLimit))) : 50;
    const rawOutcome = typeof req.query.outcome === 'string' ? req.query.outcome : undefined;
    const outcome =
      rawOutcome === 'allowed' || rawOutcome === 'denied' || rawOutcome === 'error' ? rawOutcome : undefined;

    const events = auditLog.query({ limit, outcome }).slice().reverse();
    const chainStatus = auditLog.getChainStatus();
    const integrity = auditLog.verifyIntegrity();

    res.status(200).json({
      events,
      chainStatus,
      integrity,
      timestamp: new Date().toISOString(),
    });
  });

  return {
    platform,
    auditLog,
    capabilities,
    routes: [
      'GET /api/ai/status',
      'POST /api/ai/turn',
      'POST /api/ai/turn/stream',
      'POST /api/ai/approve',
      'POST /api/ai/mcp',
      'GET /.well-known/agent.json',
      'POST /api/ai/a2a',
      'POST /api/ai/providers/test',
      'GET /api/ai/audit',
    ],
  };
}
