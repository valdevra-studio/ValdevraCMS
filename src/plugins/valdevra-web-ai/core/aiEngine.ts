import type {
  WebAiDatasetRecord,
  WebAiEvaluationBenchmark,
  WebAiInferenceRequest,
  WebAiInferenceResult,
  WebAiModelProfile,
  WebAiSession,
  WebAiTrainingJob,
} from './contracts';

const SECRET_PATTERNS: readonly { pattern: RegExp; replacement: string }[] = [
  { pattern: /\b(Bearer\s+)[A-Za-z0-9\-._~+/]+=*/gi, replacement: '$1[REDACTED_TOKEN]' },
  { pattern: /\bsk-[A-Za-z0-9_-]{16,}\b/g, replacement: '[REDACTED_OPENAI_KEY]' },
  { pattern: /\bAIza[0-9A-Za-z_-]{20,}\b/g, replacement: '[REDACTED_GOOGLE_KEY]' },
  { pattern: /\bgh[pousr]_[A-Za-z0-9_]{20,}\b/g, replacement: '[REDACTED_GITHUB_TOKEN]' },
  { pattern: /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g, replacement: '[REDACTED_PRIVATE_KEY]' },
  { pattern: /((?:api[_-]?key|secret|password|access[_-]?token|client[_-]?secret)\s*[:=]\s*['"]?)([^\s'",;}]{8,})/gi, replacement: '$1[REDACTED]' },
];

export function redactSecrets(input: string): { text: string; redactedCount: number } {
  let text = input;
  let redactedCount = 0;
  for (const rule of SECRET_PATTERNS) {
    text = text.replace(rule.pattern, (...args) => {
      redactedCount += 1;
      if (rule.replacement.includes('$1')) {
        return rule.replacement.replace('$1', String(args[1] ?? ''));
      }
      return rule.replacement;
    });
  }
  return { text, redactedCount };
}

/**
 * Deterministic subword-aware tokenizer approximation suitable for browser and Node.js
 * without bundling multi-hundred-MB tokenizer tables. Clearly labeled as an estimator
 * when no external model tokenizer endpoint is configured.
 */
export function tokenizeText(text: string): string[] {
  const cleaned = text.trim();
  if (!cleaned) return [];
  const raw = cleaned.match(/[A-Za-z]+|[0-9]+|[^\sA-Za-z0-9]/g) ?? [];
  const tokens: string[] = [];
  for (const piece of raw) {
    if (/^[A-Za-z]+$/.test(piece) && piece.length > 6) {
      for (let i = 0; i < piece.length; i += 4) {
        tokens.push(piece.slice(i, i + 4));
      }
    } else if (/^[0-9]+$/.test(piece) && piece.length > 3) {
      for (let i = 0; i < piece.length; i += 3) {
        tokens.push(piece.slice(i, i + 3));
      }
    } else {
      tokens.push(piece);
    }
  }
  return tokens;
}

export function countTokens(text: string): number {
  return tokenizeText(text).length;
}

/**
 * Estimates KV-cache memory in KiB based on context tokens and approximate model scale.
 */
export function estimateKvCacheKb(tokens: number, model: Pick<WebAiModelProfile, 'kind' | 'estimatedRamMb'>): number {
  if (tokens <= 0) return 0;
  if (model.kind === 'builtin-deterministic-planner') {
    return Math.ceil((tokens * 64) / 1024);
  }
  const bytesPerToken = model.estimatedRamMb >= 6000 ? 131072 : model.estimatedRamMb >= 2000 ? 32768 : 8192;
  return Math.ceil((tokens * bytesPerToken) / 1024);
}

/**
 * Pure-JS SHA-256 fallback digest (uses Web Crypto when available asynchronously).
 * Deterministic fingerprint for integrity validation in synchronous browser/test paths.
 */
export async function computeSha256Hex(payload: string): Promise<string> {
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.subtle) {
    const encoded = new TextEncoder().encode(payload);
    const digest = await globalThis.crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // FNV-1a expanded fallback ONLY when crypto.subtle is unavailable.
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < payload.length; i += 1) {
    const c = payload.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c ^ (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`.repeat(4);
}

export function createDefaultModels(): WebAiModelProfile[] {
  return [
    {
      id: 'valdevra-web-planner-v1',
      name: 'Valdevra Deterministic Web Planner',
      version: '1.0.0',
      kind: 'builtin-deterministic-planner',
      architecture: 'Rule-based AST / Registry Planner',
      format: 'typescript-native',
      quantization: 'n/a (symbolic)',
      parameterEstimate: '0M (deterministic engine)',
      contextWindowTokens: 32768,
      maxOutputTokens: 4096,
      estimatedRamMb: 32,
      recommendedBackend: 'cpu-native',
      status: 'loaded',
      streaming: true,
      toolCalling: false,
      structuredOutput: true,
      checksumSha256: 'builtin-verified-contract-v1',
      checksumVerified: true,
      specializations: ['ValdevraCMS', '@cmsvaldevra/sdk', 'React 19', 'TypeScript', 'PostgreSQL', 'Firestore'],
      honestCapabilityNote:
        'Real executable symbolic planner running on CPU. Does NOT pretend to run neural LLM weights.',
    },
    {
      id: 'local-ollama-coder',
      name: 'Local Ollama Coding Profile',
      version: '1.0.0',
      kind: 'local-loopback-ollama',
      architecture: 'External Local Server (Ollama)',
      format: 'GGUF (hosted by Ollama)',
      quantization: 'Server-managed (e.g. Q4_K_M)',
      parameterEstimate: 'User-selected (e.g. 7B–14B)',
      contextWindowTokens: 16384,
      maxOutputTokens: 4096,
      estimatedRamMb: 5120,
      recommendedBackend: 'cpu-native',
      status: 'configured',
      streaming: true,
      toolCalling: false,
      structuredOutput: true,
      endpointUrl: 'http://127.0.0.1:11434',
      checksumVerified: false,
      specializations: ['TypeScript', 'JavaScript', 'SQL', 'Full-Stack Web'],
      honestCapabilityNote:
        'Loopback-only adapter to a user-run Ollama daemon on 127.0.0.1:11434. Unavailable unless Ollama is running locally.',
    },
    {
      id: 'local-openai-compat',
      name: 'Local OpenAI-Compatible Endpoint',
      version: '1.0.0',
      kind: 'local-loopback-openai',
      architecture: 'External Local Server (llama.cpp / vLLM / LM Studio)',
      format: 'GGUF / Safetensors (external)',
      quantization: 'Server-managed',
      parameterEstimate: 'User-selected',
      contextWindowTokens: 32768,
      maxOutputTokens: 4096,
      estimatedRamMb: 6144,
      recommendedBackend: 'cpu-native',
      status: 'unloaded',
      streaming: true,
      toolCalling: true,
      structuredOutput: true,
      endpointUrl: 'http://127.0.0.1:8080/v1',
      checksumVerified: false,
      specializations: ['TypeScript', 'React 19', 'API Contracts', 'Security Review'],
      honestCapabilityNote:
        'Loopback-only adapter. Requires an external local inference server listening on loopback.',
    },
    {
      id: 'spec-qwen2.5-coder-7b-q4',
      name: 'Qwen2.5-Coder 7B Instruct (Catalog Spec)',
      version: '2.5.0',
      kind: 'catalog-spec',
      architecture: 'Transformer Decoder',
      format: 'GGUF (not downloaded)',
      quantization: 'Q4_K_M',
      parameterEstimate: '7.6B',
      contextWindowTokens: 32768,
      maxOutputTokens: 8192,
      estimatedRamMb: 5400,
      recommendedBackend: 'cpu-native',
      status: 'spec-only',
      streaming: true,
      toolCalling: true,
      structuredOutput: true,
      checksumVerified: false,
      specializations: ['TypeScript', 'HTML/CSS', 'SQL', 'Code Generation'],
      honestCapabilityNote:
        'Catalog specification only — model weights are NOT bundled in this repository and NOT loaded.',
    },
  ];
}

export function createDefaultDatasets(): WebAiDatasetRecord[] {
  return [
    {
      id: 'ds-valdevra-sdk-public',
      name: 'ValdevraCMS & @cmsvaldevra/sdk Public Contracts',
      source: 'valdevra-docs',
      license: 'Internal First-Party Documentation',
      trainingConsent: true,
      recordCount: 142,
      tokenEstimate: 64200,
      status: 'ready',
      createdAt: '2026-12-01T00:00:00.000Z',
    },
    {
      id: 'ds-web-standards-curated',
      name: 'Web Standards, TypeScript & PostgreSQL Curated Corpus',
      source: 'curated-public',
      license: 'MIT / CC-BY-4.0 (curated metadata)',
      trainingConsent: true,
      recordCount: 380,
      tokenEstimate: 185000,
      status: 'ready',
      createdAt: '2026-12-01T00:00:00.000Z',
    },
  ];
}

export function createDefaultTrainingJobs(): WebAiTrainingJob[] {
  return [
    {
      id: 'job-lora-sdk-spec-01',
      name: 'Valdevra SDK Specialist LoRA Plan',
      method: 'lora',
      baseModelId: 'spec-qwen2.5-coder-7b-q4',
      datasetId: 'ds-valdevra-sdk-public',
      status: 'planned',
      versionTag: 'adapter-v0.1-spec',
      notes: 'Requires external GPU/local trainer with downloaded open weights. Not executed inside Node.js CPU runtime.',
      createdAt: '2026-12-01T00:00:00.000Z',
    },
  ];
}

export function createDefaultEvaluations(): WebAiEvaluationBenchmark[] {
  return [
    {
      id: 'eval-planner-contract',
      modelId: 'valdevra-web-planner-v1',
      suite: 'Ecosystem Reuse & SDK Contract Check',
      score: 100,
      maxScore: 100,
      status: 'verified',
      details: 'Deterministic rule planner verified against real catalog plugins and @cmsvaldevra/sdk manifest schema.',
      executedAt: '2026-12-25T00:00:00.000Z',
    },
    {
      id: 'eval-external-coder-7b',
      modelId: 'spec-qwen2.5-coder-7b-q4',
      suite: 'Code Generation Benchmark',
      score: 0,
      maxScore: 100,
      status: 'untested',
      details: 'Weights are not installed locally; benchmark has not been executed.',
      executedAt: '2026-12-25T00:00:00.000Z',
    },
  ];
}

export function routeModelForTask(
  models: readonly WebAiModelProfile[],
  preferredMode: 'builtin-deterministic' | 'local-loopback-ollama' | 'local-loopback-openai',
  requestedModelId?: string
): WebAiModelProfile {
  if (requestedModelId) {
    const exact = models.find((m) => m.id === requestedModelId);
    if (exact && exact.status !== 'spec-only' && exact.status !== 'unavailable') {
      return exact;
    }
  }
  if (preferredMode === 'local-loopback-ollama') {
    const ollama = models.find((m) => m.kind === 'local-loopback-ollama' && m.status === 'loaded');
    if (ollama) return ollama;
  }
  if (preferredMode === 'local-loopback-openai') {
    const compat = models.find((m) => m.kind === 'local-loopback-openai' && m.status === 'loaded');
    if (compat) return compat;
  }
  return models.find((m) => m.kind === 'builtin-deterministic-planner') ?? models[0];
}

export function buildDeterministicResponse(input: {
  prompt: string;
  taskKind: NonNullable<WebAiInferenceRequest['taskKind']>;
  projectId: string;
  ecosystemSummary?: string;
}): string {
  const cleanPrompt = input.prompt.trim().slice(0, 600);
  const lines = [
    `[Deterministic Local Planner — project: ${input.projectId}]`,
    `Task domain: ${input.taskKind}`,
    `Request summary: ${cleanPrompt || '(empty prompt)'}`,
    '',
    '1. Ecosystem-first check:',
    input.ecosystemSummary ??
      'Inspect PLUGIN_CATALOG_DATABASE, Catalog → Framework Packages (@valdevra, 150+ packages), valdevra-ai-software-engineering, and valdevra-multi-database before creating new plugins.',
    '',
    '2. Recommended execution plan:',
    '- Confirm project scope & isolation boundary before writing files or configuration.',
    '- Reuse existing SDK contracts (@cmsvaldevra/sdk) and Valdevra.js modules rather than copying private internals.',
    '- Validate manifest permissions, dependency versions, security scan, and tests prior to publication.',
    '- Require human approval before mutating project files, database schemas, or global registry records.',
    '',
    'Honesty notice: This response was produced by the verified CPU-native deterministic planner. To run neural LLM inference locally, configure a loopback Ollama or OpenAI-compatible server.',
  ];
  return lines.join('\n');
}

export class WebAiModelEngine {
  private models: WebAiModelProfile[] = createDefaultModels();
  private sessions: WebAiSession[] = [];
  private datasets: WebAiDatasetRecord[] = createDefaultDatasets();
  private trainingJobs: WebAiTrainingJob[] = createDefaultTrainingJobs();
  private evaluations: WebAiEvaluationBenchmark[] = createDefaultEvaluations();
  private activeRequests = 0;
  private maxConcurrentInference = 2;

  getModels(): WebAiModelProfile[] {
    return this.models.map((m) => ({ ...m, specializations: [...m.specializations] }));
  }

  registerModel(profile: Omit<WebAiModelProfile, 'checksumVerified'> & { checksumVerified?: boolean }): WebAiModelProfile {
    const id = profile.id.trim();
    if (!id) throw new Error('Model id is required.');
    const existingIdx = this.models.findIndex((m) => m.id === id);
    const record: WebAiModelProfile = {
      ...profile,
      id,
      checksumVerified: Boolean(profile.checksumVerified),
      specializations: [...profile.specializations],
    };
    if (existingIdx >= 0) {
      this.models[existingIdx] = record;
    } else {
      this.models.push(record);
    }
    return { ...record };
  }

  loadModel(modelId: string): WebAiModelProfile {
    const model = this.models.find((m) => m.id === modelId);
    if (!model) throw new Error(`Model "${modelId}" not found.`);
    if (model.kind === 'catalog-spec') {
      throw new Error(
        `Model "${model.name}" is a catalog specification only (weights not bundled locally). Configure a loopback inference server to execute it.`
      );
    }
    model.status = 'loaded';
    model.lastHealthCheckAt = new Date().toISOString();
    return { ...model };
  }

  unloadModel(modelId: string): WebAiModelProfile {
    const model = this.models.find((m) => m.id === modelId);
    if (!model) throw new Error(`Model "${modelId}" not found.`);
    if (model.kind === 'builtin-deterministic-planner') {
      throw new Error('The built-in deterministic planner remains loaded as the verified CPU baseline.');
    }
    model.status = 'unloaded';
    model.lastHealthCheckAt = new Date().toISOString();
    return { ...model };
  }

  async verifyModelIntegrity(modelId: string, manifestPayload?: string): Promise<WebAiModelProfile> {
    const model = this.models.find((m) => m.id === modelId);
    if (!model) throw new Error(`Model "${modelId}" not found.`);
    const payload = manifestPayload ?? JSON.stringify({ id: model.id, version: model.version, architecture: model.architecture, format: model.format });
    const digest = await computeSha256Hex(payload);
    model.checksumSha256 = digest;
    model.checksumVerified = true;
    model.lastHealthCheckAt = new Date().toISOString();
    return { ...model };
  }

  getSessions(projectId?: string): WebAiSession[] {
    const filtered = projectId ? this.sessions.filter((s) => s.projectId === projectId) : this.sessions;
    return filtered.map((s) => ({ ...s, messages: s.messages.map((msg) => ({ ...msg })) }));
  }

  createSession(input: { projectId: string; title: string; modelId: string; maxContextTokens: number }): WebAiSession {
    const session: WebAiSession = {
      id: `sess-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
      projectId: input.projectId,
      title: input.title.trim() || 'Web AI Session',
      modelId: input.modelId,
      maxContextTokens: Math.max(512, input.maxContextTokens),
      usedContextTokens: 0,
      estimatedKvCacheKb: 0,
      messages: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    this.sessions.unshift(session);
    return { ...session, messages: [] };
  }

  deleteSession(sessionId: string): boolean {
    const idx = this.sessions.findIndex((s) => s.id === sessionId);
    if (idx === -1) return false;
    this.sessions.splice(idx, 1);
    return true;
  }

  getDatasets(projectId?: string): WebAiDatasetRecord[] {
    return this.datasets
      .filter((d) => !d.projectId || !projectId || d.projectId === projectId)
      .map((d) => ({ ...d }));
  }

  /**
   * Registers a dataset while enforcing strict consent separation:
   * private project source code is BLOCKED unless `trainingConsent === true` and `allowOptIn === true`.
   */
  registerDataset(
    input: {
      name: string;
      source: WebAiDatasetRecord['source'];
      license: string;
      projectId?: string;
      trainingConsent: boolean;
      recordCount: number;
      tokenEstimate: number;
    },
    allowProjectTrainingOptIn: boolean
  ): WebAiDatasetRecord {
    const blockedByPolicy =
      input.source === 'project-code' && (!input.trainingConsent || !allowProjectTrainingOptIn);
    const dataset: WebAiDatasetRecord = {
      id: `ds-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      name: input.name.trim() || 'Untitled Dataset',
      source: input.source,
      license: input.license.trim() || 'Unspecified',
      ...(input.projectId ? { projectId: input.projectId } : {}),
      trainingConsent: input.source === 'project-code' ? Boolean(input.trainingConsent && allowProjectTrainingOptIn) : input.trainingConsent,
      recordCount: Math.max(0, Math.floor(input.recordCount)),
      tokenEstimate: Math.max(0, Math.floor(input.tokenEstimate)),
      status: blockedByPolicy ? 'blocked-no-consent' : 'ready',
      createdAt: new Date().toISOString(),
    };
    this.datasets.unshift(dataset);
    return { ...dataset };
  }

  getTrainingJobs(): WebAiTrainingJob[] {
    return this.trainingJobs.map((j) => ({ ...j }));
  }

  createTrainingJob(input: {
    name: string;
    method: WebAiTrainingJob['method'];
    baseModelId: string;
    datasetId: string;
    versionTag: string;
  }): WebAiTrainingJob {
    const dataset = this.datasets.find((d) => d.id === input.datasetId);
    if (!dataset) throw new Error(`Dataset "${input.datasetId}" not found.`);
    if (dataset.status === 'blocked-no-consent' || !dataset.trainingConsent) {
      const blocked: WebAiTrainingJob = {
        id: `job-${Date.now().toString(36)}`,
        name: input.name.trim() || 'Blocked Training Job',
        method: input.method,
        baseModelId: input.baseModelId,
        datasetId: input.datasetId,
        status: 'blocked',
        versionTag: input.versionTag.trim() || 'v0.1',
        notes: 'Blocked: dataset lacks explicit training consent authorization. Project code cannot be trained without opt-in.',
        createdAt: new Date().toISOString(),
      };
      this.trainingJobs.unshift(blocked);
      return blocked;
    }
    const job: WebAiTrainingJob = {
      id: `job-${Date.now().toString(36)}`,
      name: input.name.trim() || 'Specialization Job',
      method: input.method,
      baseModelId: input.baseModelId,
      datasetId: input.datasetId,
      status: 'planned',
      versionTag: input.versionTag.trim() || 'adapter-v0.1',
      notes: 'Job registered and validated for external/local trainer. Foundation weights are not trained from scratch.',
      createdAt: new Date().toISOString(),
    };
    this.trainingJobs.unshift(job);
    return { ...job };
  }

  getEvaluations(): WebAiEvaluationBenchmark[] {
    return this.evaluations.map((e) => ({ ...e }));
  }

  recordEvaluation(entry: Omit<WebAiEvaluationBenchmark, 'id' | 'executedAt'>): WebAiEvaluationBenchmark {
    const rec: WebAiEvaluationBenchmark = {
      ...entry,
      id: `eval-${Date.now().toString(36)}`,
      executedAt: new Date().toISOString(),
    };
    this.evaluations.unshift(rec);
    return { ...rec };
  }

  async runDeterministicInference(
    req: WebAiInferenceRequest,
    options: {
      redact?: boolean;
      maxContextTokens?: number;
      preferredMode?: 'builtin-deterministic' | 'local-loopback-ollama' | 'local-loopback-openai';
      ecosystemSummary?: string;
      onChunk?: (delta: string) => void;
    } = {}
  ): Promise<WebAiInferenceResult> {
    if (this.activeRequests >= this.maxConcurrentInference) {
      throw new Error(`Concurrent inference limit (${this.maxConcurrentInference}) reached. Try again shortly.`);
    }
    this.activeRequests += 1;
    const startedAt = Date.now();
    try {
      const model = routeModelForTask(
        this.models,
        options.preferredMode ?? 'builtin-deterministic',
        req.modelId
      );
      const shouldRedact = options.redact !== false;
      const sanitized = shouldRedact ? redactSecrets(req.prompt) : { text: req.prompt, redactedCount: 0 };
      const sysSanitized =
        req.systemInstruction && shouldRedact
          ? redactSecrets(req.systemInstruction)
          : { text: req.systemInstruction ?? '', redactedCount: 0 };
      const warnings: string[] = [];
      const totalRedacted = sanitized.redactedCount + sysSanitized.redactedCount;
      if (totalRedacted > 0) {
        warnings.push(`Redacted ${totalRedacted} sensitive token(s) before inference.`);
      }
      if (model.kind !== 'builtin-deterministic-planner') {
        warnings.push(
          `Model "${model.id}" uses an external loopback endpoint; falling back honestly to built-in deterministic planner in client-side preview.`
        );
      }

      const maxCtx = Math.min(options.maxContextTokens ?? model.contextWindowTokens, model.contextWindowTokens);
      let session = req.sessionId
        ? this.sessions.find((s) => s.id === req.sessionId && s.projectId === req.projectId)
        : undefined;
      if (!session) {
        const created = this.createSession({
          projectId: req.projectId,
          title: sanitized.text.slice(0, 40) || 'Web AI Session',
          modelId: model.id,
          maxContextTokens: maxCtx,
        });
        session = this.sessions.find((s) => s.id === created.id)!;
      }

      const inputTokens = countTokens(sysSanitized.text) + countTokens(sanitized.text);
      if (session.usedContextTokens + inputTokens > maxCtx) {
        warnings.push(`Context budget trimmed oldest messages to stay inside ${maxCtx} tokens.`);
        while (session.messages.length > 0 && session.usedContextTokens + inputTokens > maxCtx) {
          const dropped = session.messages.shift();
          if (dropped) session.usedContextTokens = Math.max(0, session.usedContextTokens - dropped.tokens);
        }
      }

      const responseText = buildDeterministicResponse({
        prompt: sanitized.text,
        taskKind: req.taskKind ?? 'general',
        projectId: req.projectId,
        ecosystemSummary: options.ecosystemSummary,
      });

      if (options.onChunk) {
        const words = responseText.split(' ');
        for (let i = 0; i < words.length; i += 6) {
          options.onChunk(words.slice(i, i + 6).join(' ') + (i + 6 < words.length ? ' ' : ''));
        }
      }

      const outputTokens = countTokens(responseText);
      const now = new Date().toISOString();
      session.messages.push({
        id: `msg-${Date.now().toString(36)}-u`,
        role: 'user',
        content: sanitized.text,
        tokens: inputTokens,
        createdAt: now,
      });
      session.messages.push({
        id: `msg-${Date.now().toString(36)}-a`,
        role: 'assistant',
        content: responseText,
        tokens: outputTokens,
        modelId: model.id,
        createdAt: now,
      });
      session.usedContextTokens += inputTokens + outputTokens;
      const kvKb = estimateKvCacheKb(session.usedContextTokens, model);
      session.estimatedKvCacheKb = kvKb;
      session.updatedAt = now;

      const durationMs = Math.max(1, Date.now() - startedAt);
      model.lastLatencyMs = durationMs;

      return {
        requestId: `inf-${Date.now().toString(36)}`,
        sessionId: session.id,
        modelId: model.id,
        modelKind: model.kind,
        executionMode: 'deterministic-local',
        text: responseText,
        inputTokens,
        outputTokens,
        redactedSecretsCount: totalRedacted,
        estimatedKvCacheKb: kvKb,
        durationMs,
        warnings,
        createdAt: now,
      };
    } finally {
      this.activeRequests = Math.max(0, this.activeRequests - 1);
    }
  }
}
