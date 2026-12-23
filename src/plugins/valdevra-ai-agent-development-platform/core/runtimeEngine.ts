import type {
  AgentDefinition,
  AgentTeamDefinition,
  ExecutionRecord,
  ExecutionState,
  KnowledgeBase,
  KnowledgeChunk,
  KnowledgeSearchResult,
  ToolContract,
  ToolExecutionResult,
  WorkflowDefinition,
  EvaluationSuite,
  EvaluationRunResult,
  DeploymentTarget,
} from './contracts';
import { ALLOWED_EXECUTION_TRANSITIONS } from './contracts';
import { parseSafeJson } from './ioValidation';

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  const safeMs = Math.max(250, Math.min(300000, timeoutMs));
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`Timeout exceeded (${safeMs}ms) while running ${label}.`)), safeMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/* -------------------------------------------------------------------------- */
/* Safe Recursive-Descent Arithmetic Evaluator (zero eval / Function)         */
/* -------------------------------------------------------------------------- */
export function safeEvaluateMath(expression: string): number {
  const sanitized = expression.replace(/\s+/g, '');
  if (!sanitized || sanitized.length > 200) {
    throw new Error('Expression must be between 1 and 200 characters.');
  }
  if (!/^[0-9+\-*/().%]+$/.test(sanitized)) {
    throw new Error('Only numbers and +, -, *, /, %, parentheses are permitted.');
  }

  let pos = 0;

  const parseExpression = (): number => {
    let value = parseTerm();
    while (pos < sanitized.length) {
      const ch = sanitized[pos];
      if (ch === '+') {
        pos += 1;
        value += parseTerm();
      } else if (ch === '-') {
        pos += 1;
        value -= parseTerm();
      } else {
        break;
      }
    }
    return value;
  };

  const parseTerm = (): number => {
    let value = parseFactor();
    while (pos < sanitized.length) {
      const ch = sanitized[pos];
      if (ch === '*') {
        pos += 1;
        value *= parseFactor();
      } else if (ch === '/') {
        pos += 1;
        const divisor = parseFactor();
        if (divisor === 0) throw new Error('Division by zero.');
        value /= divisor;
      } else if (ch === '%') {
        pos += 1;
        const divisor = parseFactor();
        if (divisor === 0) throw new Error('Modulo by zero.');
        value %= divisor;
      } else {
        break;
      }
    }
    return value;
  };

  const parseFactor = (): number => {
    if (sanitized[pos] === '+') {
      pos += 1;
      return parseFactor();
    }
    if (sanitized[pos] === '-') {
      pos += 1;
      return -parseFactor();
    }
    if (sanitized[pos] === '(') {
      pos += 1;
      const value = parseExpression();
      if (sanitized[pos] !== ')') throw new Error('Unmatched opening parenthesis.');
      pos += 1;
      return value;
    }
    const start = pos;
    while (pos < sanitized.length && /[0-9.]/.test(sanitized[pos]!)) {
      pos += 1;
    }
    const numStr = sanitized.slice(start, pos);
    if (!numStr || numStr === '.') {
      throw new Error(`Unexpected token at position ${pos}.`);
    }
    const parsed = Number(numStr);
    if (!Number.isFinite(parsed)) {
      throw new Error(`Invalid numeric literal "${numStr}".`);
    }
    return parsed;
  };

  const result = parseExpression();
  if (pos < sanitized.length) {
    throw new Error(`Unexpected trailing character "${sanitized[pos]}" at position ${pos}.`);
  }
  if (!Number.isFinite(result)) {
    throw new Error('Calculation produced a non-finite result.');
  }
  return Math.round(result * 1e10) / 1e10;
}

/* -------------------------------------------------------------------------- */
/* Zero-Dependency Knowledge Chunking & Lexical/TF-Cosine Retrieval           */
/* -------------------------------------------------------------------------- */
const STOP_WORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of', 'with', 'by', 'is', 'are', 'was', 'were', 'be', 'been', 'it', 'this', 'that',
]);

export function tokenizeText(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length > 1 && !STOP_WORDS.has(token));
}

export function chunkDocumentText(
  documentId: string,
  documentTitle: string,
  content: string,
  chunkSize = 480,
  chunkOverlap = 80
): KnowledgeChunk[] {
  const safeSize = Math.max(120, Math.min(2000, chunkSize));
  const safeOverlap = Math.max(0, Math.min(safeSize - 40, chunkOverlap));
  const cleaned = content.trim();
  if (!cleaned) return [];

  const chunks: KnowledgeChunk[] = [];
  let offset = 0;
  let index = 0;

  while (offset < cleaned.length) {
    const slice = cleaned.slice(offset, offset + safeSize).trim();
    if (slice.length > 0) {
      chunks.push({
        id: `${documentId}_c${index}`,
        documentId,
        documentTitle,
        index,
        text: slice,
        tokens: tokenizeText(slice),
      });
      index += 1;
    }
    if (offset + safeSize >= cleaned.length) break;
    offset += safeSize - safeOverlap;
  }

  return chunks;
}

export function searchKnowledgeBases(
  bases: readonly KnowledgeBase[],
  query: string,
  options?: { baseIds?: string[]; limit?: number }
): KnowledgeSearchResult[] {
  const queryTokens = tokenizeText(query);
  if (queryTokens.length === 0) return [];

  const limit = options?.limit ?? 5;
  const filterSet = options?.baseIds && options.baseIds.length > 0 ? new Set(options.baseIds) : null;
  const queryFreq = new Map<string, number>();
  for (const t of queryTokens) {
    queryFreq.set(t, (queryFreq.get(t) ?? 0) + 1);
  }
  const queryNorm = Math.sqrt(Array.from(queryFreq.values()).reduce((sum, v) => sum + v * v, 0));

  const results: KnowledgeSearchResult[] = [];
  for (const base of bases) {
    if (filterSet && !filterSet.has(base.id)) continue;
    for (const chunk of base.chunks) {
      if (chunk.tokens.length === 0) continue;
      const chunkFreq = new Map<string, number>();
      for (const t of chunk.tokens) {
        chunkFreq.set(t, (chunkFreq.get(t) ?? 0) + 1);
      }
      let dot = 0;
      for (const [term, qCount] of queryFreq.entries()) {
        const cCount = chunkFreq.get(term);
        if (cCount) dot += qCount * cCount;
      }
      if (dot === 0) continue;
      const chunkNorm = Math.sqrt(Array.from(chunkFreq.values()).reduce((sum, v) => sum + v * v, 0));
      const score = queryNorm > 0 && chunkNorm > 0 ? dot / (queryNorm * chunkNorm) : 0;
      results.push({
        chunkId: chunk.id,
        documentId: chunk.documentId,
        documentTitle: chunk.documentTitle,
        excerpt: chunk.text.slice(0, 240) + (chunk.text.length > 240 ? '…' : ''),
        score: Math.round(score * 1000) / 1000,
        chunkIndex: chunk.index,
      });
    }
  }

  return results.sort((a, b) => b.score - a.score).slice(0, limit);
}

/* -------------------------------------------------------------------------- */
/* Execution State Transition Validator                                       */
/* -------------------------------------------------------------------------- */
export function transitionExecutionState(
  record: ExecutionRecord,
  nextState: ExecutionState,
  note?: string
): void {
  const allowed = ALLOWED_EXECUTION_TRANSITIONS[record.state];
  if (!allowed.includes(nextState)) {
    throw new Error(`Invalid execution transition: "${record.state}" -> "${nextState}".`);
  }
  record.state = nextState;
  record.stateHistory.push({
    state: nextState,
    timestamp: new Date().toISOString(),
    ...(note ? { note } : {}),
  });
}

/* -------------------------------------------------------------------------- */
/* Real Built-In Native Tool Executor                                         */
/* -------------------------------------------------------------------------- */
export interface NativeToolRuntimeDeps {
  searchCmsContent: (query: string) => Promise<Array<{ id: string; title: string; typeId: string; status: string; slug: string }>>;
  getCmsStats: () => Promise<{ contentTypes: number; totalEntries: number; byType: Record<string, number> }>;
  getKnowledgeBases: () => readonly KnowledgeBase[];
}

export async function executeNativeTool(
  tool: ToolContract,
  rawArgs: Record<string, unknown>,
  deps: NativeToolRuntimeDeps
): Promise<ToolExecutionResult> {
  const started = Date.now();
  const maxAttempts = tool.kind === 'http-spec' ? 1 : Math.min(3, Math.max(1, 1 + (tool.retryCount || 0)));
  const timeoutMs = tool.timeoutMs > 0 ? tool.timeoutMs : 10000;
  let lastError: string | undefined;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      let output: unknown;

      switch (tool.id) {
        case 'cms.content.search': {
          const query = String(rawArgs.query ?? '').trim();
          const matches = await withTimeout(deps.searchCmsContent(query), timeoutMs, tool.id);
          output = { query, count: matches.length, entries: matches.slice(0, 12) };
          break;
        }
        case 'cms.content.stats': {
          output = await withTimeout(deps.getCmsStats(), timeoutMs, tool.id);
          break;
        }
        case 'knowledge.search': {
          const query = String(rawArgs.query ?? '').trim();
          const limit = Number(rawArgs.limit ?? 5);
          const hits = searchKnowledgeBases(deps.getKnowledgeBases(), query, {
            limit: Number.isFinite(limit) && limit > 0 ? Math.min(limit, 20) : 5,
          });
          output = { query, count: hits.length, citations: hits };
          break;
        }
        case 'text.transform': {
          const text = String(rawArgs.text ?? '');
          const mode = String(rawArgs.mode ?? 'stats');
          if (mode === 'uppercase') output = text.toUpperCase();
          else if (mode === 'lowercase') output = text.toLowerCase();
          else if (mode === 'slugify') {
            output = text
              .toLowerCase()
              .trim()
              .replace(/[^a-z0-9]+/g, '-')
              .replace(/^-+|-+$/g, '');
          } else if (mode === 'titlecase') {
            output = text.replace(/\b\w/g, (ch) => ch.toUpperCase());
          } else {
            const words = text.trim() ? text.trim().split(/\s+/).length : 0;
            output = { characters: text.length, words, lines: text.split('\n').length };
          }
          break;
        }
        case 'json.validate': {
          const raw = String(rawArgs.input ?? '');
          const safe = parseSafeJson(raw);
          if (!safe.ok) {
            throw new Error(safe.error);
          }
          output = { valid: true, type: Array.isArray(safe.value) ? 'array' : typeof safe.value, parsed: safe.value };
          break;
        }
        case 'math.evaluate': {
          const expression = String(rawArgs.expression ?? '');
          output = { expression, result: safeEvaluateMath(expression) };
          break;
        }
        case 'datetime.now': {
          const d = new Date();
          output = { iso: d.toISOString(), utc: d.toUTCString(), unixMs: d.getTime() };
          break;
        }
        default: {
          if (tool.kind === 'custom-template') {
            const inputText = String(rawArgs.input ?? '');
            const template = tool.templateOutput ?? 'Processed: {{input}}';
            output = template.replace(/\{\{input\}\}/g, inputText);
          } else if (tool.kind === 'http-spec') {
            return {
              toolId: tool.id,
              ok: false,
              output: null,
              error:
                'External HTTP tool specs require a server-side proxy allowlist and cannot be called directly from the browser runtime.',
              durationMs: Date.now() - started,
            };
          } else {
            throw new Error(`Unknown tool "${tool.id}".`);
          }
        }
      }

      return {
        toolId: tool.id,
        ok: true,
        output,
        durationMs: Math.max(0, Date.now() - started),
      };
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
      // Do not retry deterministic syntax/validation errors
      if (
        tool.id === 'json.validate' ||
        tool.id === 'math.evaluate' ||
        lastError.startsWith('Unknown tool')
      ) {
        break;
      }
    }
  }

  return {
    toolId: tool.id,
    ok: false,
    output: null,
    error: lastError ?? 'Tool execution failed.',
    durationMs: Math.max(0, Date.now() - started),
  };
}

/* -------------------------------------------------------------------------- */
/* Real Agent Runner (executes declared tools + knowledge citations)          */
/* -------------------------------------------------------------------------- */
export interface RunAgentOptions {
  agent: AgentDefinition;
  input: string;
  tools: readonly ToolContract[];
  knowledgeBases: readonly KnowledgeBase[];
  emergencyStop: boolean;
  requireApprovalForExternal: boolean;
  preApproved?: boolean;
  timeoutMs?: number;
  deps: NativeToolRuntimeDeps;
}

export async function runAgentExecution(opts: RunAgentOptions): Promise<ExecutionRecord> {
  const startedAt = new Date().toISOString();
  const t0 = Date.now();
  const effectiveTimeoutMs = Math.max(
    500,
    Math.min(opts.timeoutMs ?? opts.agent.timeoutMs, opts.agent.timeoutMs > 0 ? opts.agent.timeoutMs : 30000)
  );
  const maxSteps = Math.max(1, opts.agent.maxSteps || 8);

  const record: ExecutionRecord = {
    id: makeId('run'),
    correlationId: makeId('cor'),
    traceId: makeId('trc'),
    targetType: 'agent',
    targetId: opts.agent.id,
    targetName: opts.agent.name,
    state: 'created',
    stateHistory: [{ state: 'created', timestamp: startedAt }],
    input: opts.input,
    steps: [],
    tokensUsed: 0,
    estimatedCostUsd: 0,
    durationMs: 0,
    startedAt,
    providerMode: 'native-tools',
  };

  try {
    transitionExecutionState(record, 'validating', 'Checking emergency stop and agent contract');
    if (opts.emergencyStop) {
      transitionExecutionState(record, 'cancelled', 'Blocked by platform Emergency Stop.');
      record.error = 'Emergency Stop is enabled. Disable it in Settings or top bar to execute agents.';
      return record;
    }

    const validationStart = Date.now();
    record.steps.push({
      id: makeId('stp'),
      name: `Validate ${opts.agent.name} (v${opts.agent.version})`,
      kind: 'validation',
      status: 'completed',
      startedAt: new Date(validationStart).toISOString(),
      durationMs: Math.max(0, Date.now() - validationStart),
      inputSummary: opts.input.slice(0, 120),
      outputSummary: `${opts.agent.toolIds.length} tool(s), ${opts.agent.knowledgeBaseIds.length} KB(s), timeout ${effectiveTimeoutMs}ms`,
    });

    transitionExecutionState(record, 'queued', 'Enqueued in native execution engine');
    transitionExecutionState(record, 'running', 'Executing agent pipeline');

    // Enforce agent-level approval gate before running tools or RAG
    if (opts.requireApprovalForExternal && opts.agent.requireApproval && !opts.preApproved) {
      record.steps.push({
        id: makeId('stp'),
        name: `Approval gate: ${opts.agent.name}`,
        kind: 'approval',
        status: 'waiting',
        startedAt: new Date().toISOString(),
        durationMs: 0,
        outputSummary: 'Agent requires operator approval before executing.',
      });
      record.output = `Paused: "${opts.agent.name}" requires operator approval before running. Review and approve in Permissions & Approvals.`;
      transitionExecutionState(record, 'waiting', 'Awaiting operator approval for agent execution.');
      return record;
    }

    const outputSections: string[] = [
      `Agent: ${opts.agent.name} (${opts.agent.role})`,
      `Mode: Native Zero-Dependency Tool Runtime (no external LLM key required)`,
      `Goal: ${opts.agent.goal}`,
    ];

    let executedSteps = 0;

    // 1. Knowledge retrieval if agent attaches knowledge bases
    if (opts.agent.knowledgeBaseIds.length > 0 && opts.input.trim() && executedSteps < maxSteps) {
      const kbStart = Date.now();
      const hits = searchKnowledgeBases(opts.knowledgeBases, opts.input, {
        baseIds: opts.agent.knowledgeBaseIds,
        limit: 3,
      });
      executedSteps += 1;
      record.steps.push({
        id: makeId('stp'),
        name: 'Retrieve knowledge citations',
        kind: 'tool',
        status: 'completed',
        startedAt: new Date(kbStart).toISOString(),
        durationMs: Math.max(0, Date.now() - kbStart),
        inputSummary: opts.input.slice(0, 80),
        outputSummary: `${hits.length} citation(s) matched`,
      });
      if (hits.length > 0) {
        outputSections.push(
          `\nKnowledge Citations:\n${hits.map((h) => `- [${h.documentTitle} #${h.chunkIndex}] (score ${h.score}): ${h.excerpt}`).join('\n')}`
        );
      }
    }

    // 2. Execute each declared enabled tool deterministically with input and timeout guard
    for (const toolId of opts.agent.toolIds) {
      if (executedSteps >= maxSteps) {
        record.steps.push({
          id: makeId('stp'),
          name: `Step limit reached (${maxSteps})`,
          kind: 'validation',
          status: 'skipped',
          startedAt: new Date().toISOString(),
          durationMs: 0,
          outputSummary: `Stopped before tool "${toolId}" due to maxSteps.`,
        });
        break;
      }

      const elapsed = Date.now() - t0;
      if (elapsed >= effectiveTimeoutMs) {
        record.error = `Agent execution timed out after ${elapsed}ms (limit ${effectiveTimeoutMs}ms).`;
        transitionExecutionState(record, 'timed_out', record.error);
        return record;
      }

      const tool = opts.tools.find((t) => t.id === toolId && t.enabled);
      if (!tool) continue;

      if (opts.requireApprovalForExternal && tool.requireApproval && !opts.preApproved) {
        record.steps.push({
          id: makeId('stp'),
          name: `Approval gate: ${tool.name}`,
          kind: 'approval',
          status: 'waiting',
          startedAt: new Date().toISOString(),
          durationMs: 0,
          outputSummary: 'Awaiting operator approval before running privileged tool.',
        });
        outputSections.push(`\nApproval Required [${tool.id}]: Awaiting operator approval.`);
        continue;
      }

      const args = buildDefaultToolArgs(tool, opts.input);
      const toolStart = Date.now();
      const remainingMs = Math.max(250, effectiveTimeoutMs - (Date.now() - t0));
      const scopedTool = tool.timeoutMs > 0 ? { ...tool, timeoutMs: Math.min(tool.timeoutMs, remainingMs) } : { ...tool, timeoutMs: remainingMs };
      const res = await executeNativeTool(scopedTool, args, opts.deps);
      executedSteps += 1;

      record.steps.push({
        id: makeId('stp'),
        name: `Tool: ${tool.name}`,
        kind: 'tool',
        status: res.ok ? 'completed' : 'failed',
        startedAt: new Date(toolStart).toISOString(),
        durationMs: res.durationMs,
        inputSummary: JSON.stringify(args).slice(0, 120),
        outputSummary: res.ok ? JSON.stringify(res.output).slice(0, 220) : undefined,
        error: res.error,
      });

      if (res.ok) {
        outputSections.push(`\nTool Output [${tool.id}]:\n${JSON.stringify(res.output, null, 2)}`);
      } else {
        outputSections.push(`\nTool Error [${tool.id}]: ${res.error}`);
      }
    }

    const finalOutput = outputSections.join('\n');
    record.output = finalOutput;
    record.steps.push({
      id: makeId('stp'),
      name: 'Finalize response output',
      kind: 'output',
      status: 'completed',
      startedAt: new Date().toISOString(),
      durationMs: 0,
      outputSummary: `${finalOutput.length} chars returned`,
    });

    // External LLM tokens are 0 in native-tools mode — never invent fake token counts
    record.tokensUsed = 0;
    record.estimatedCostUsd = 0;
    transitionExecutionState(record, 'completed', 'Completed cleanly in native tool runtime.');
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    record.error = msg;
    if (msg.toLowerCase().includes('timeout exceeded') && ALLOWED_EXECUTION_TRANSITIONS[record.state].includes('timed_out')) {
      transitionExecutionState(record, 'timed_out', msg);
    } else if (ALLOWED_EXECUTION_TRANSITIONS[record.state].includes('failed')) {
      transitionExecutionState(record, 'failed', msg);
    }
  } finally {
    record.finishedAt = new Date().toISOString();
    record.durationMs = Math.max(0, Date.now() - t0);
  }

  return record;
}

function buildDefaultToolArgs(tool: ToolContract, input: string): Record<string, unknown> {
  if (tool.id === 'cms.content.search' || tool.id === 'knowledge.search') {
    return { query: input };
  }
  if (tool.id === 'math.evaluate') {
    return { expression: input };
  }
  if (tool.id === 'json.validate') {
    return { input };
  }
  if (tool.id === 'text.transform') {
    return { text: input, mode: 'stats' };
  }
  return { input };
}

/* -------------------------------------------------------------------------- */
/* Multi-Agent Team Orchestrator                                              */
/* -------------------------------------------------------------------------- */
export async function runTeamExecution(opts: {
  team: AgentTeamDefinition;
  agents: readonly AgentDefinition[];
  input: string;
  tools: readonly ToolContract[];
  knowledgeBases: readonly KnowledgeBase[];
  emergencyStop: boolean;
  requireApprovalForExternal: boolean;
  maxDelegationDepth?: number;
  timeoutMs?: number;
  preApproved?: boolean;
  deps: NativeToolRuntimeDeps;
}): Promise<ExecutionRecord> {
  const startedAt = new Date().toISOString();
  const t0 = Date.now();
  const effectiveDepth = Math.max(
    1,
    Math.min(opts.team.maxDelegationDepth || 4, opts.maxDelegationDepth ?? opts.team.maxDelegationDepth ?? 4)
  );
  const record: ExecutionRecord = {
    id: makeId('teamrun'),
    correlationId: makeId('cor'),
    traceId: makeId('trc'),
    targetType: 'team',
    targetId: opts.team.id,
    targetName: opts.team.name,
    state: 'created',
    stateHistory: [{ state: 'created', timestamp: startedAt }],
    input: opts.input,
    steps: [],
    tokensUsed: 0,
    estimatedCostUsd: 0,
    durationMs: 0,
    startedAt,
    providerMode: 'native-tools',
  };

  try {
    transitionExecutionState(record, 'validating', 'Validating team composition and depth guard');
    if (opts.emergencyStop) {
      transitionExecutionState(record, 'cancelled', 'Blocked by Emergency Stop.');
      record.error = 'Emergency Stop is enabled.';
      return record;
    }

    const members = opts.team.memberAgentIds
      .slice(0, effectiveDepth)
      .map((id) => opts.agents.find((a) => a.id === id))
      .filter((a): a is AgentDefinition => Boolean(a));

    const supervisor =
      opts.team.strategy === 'supervisor' && opts.team.supervisorAgentId
        ? opts.agents.find((a) => a.id === opts.team.supervisorAgentId)
        : undefined;

    if (members.length === 0 && !supervisor) {
      transitionExecutionState(record, 'failed', 'Team has no valid member agents.');
      record.error = 'Assign at least one valid agent to this team.';
      return record;
    }

    transitionExecutionState(record, 'queued', `Strategy: ${opts.team.strategy} (depth limit ${effectiveDepth})`);
    transitionExecutionState(record, 'running', `Dispatching team (${members.length} member(s))`);

    const aggregated: string[] = [
      `Team: ${opts.team.name} (strategy: ${opts.team.strategy}, depth limit: ${effectiveDepth})`,
    ];
    let hasWaiting = false;

    const runSubAgent = async (agent: AgentDefinition, input: string, phaseLabel: string) => {
      const sub = await runAgentExecution({
        agent,
        input,
        tools: opts.tools,
        knowledgeBases: opts.knowledgeBases,
        emergencyStop: opts.emergencyStop,
        requireApprovalForExternal: opts.requireApprovalForExternal,
        preApproved: opts.preApproved,
        timeoutMs: opts.timeoutMs,
        deps: opts.deps,
      });
      if (sub.state === 'waiting') hasWaiting = true;
      record.steps.push({
        id: makeId('stp'),
        name: `${phaseLabel}: ${sub.targetName}`,
        kind: sub.state === 'waiting' ? 'approval' : 'handoff',
        status: sub.state === 'completed' ? 'completed' : sub.state === 'waiting' ? 'waiting' : 'failed',
        startedAt: sub.startedAt,
        durationMs: sub.durationMs,
        inputSummary: input.slice(0, 120),
        outputSummary: sub.output?.slice(0, 180),
        error: sub.error,
      });
      aggregated.push(`\n--- ${phaseLabel}: ${sub.targetName} (${sub.state}) ---\n${sub.output ?? sub.error ?? ''}`);
      return sub;
    };

    if (opts.team.strategy === 'parallel') {
      const subRuns = await Promise.all(
        members.map((agent) =>
          runAgentExecution({
            agent,
            input: opts.input,
            tools: opts.tools,
            knowledgeBases: opts.knowledgeBases,
            emergencyStop: opts.emergencyStop,
            requireApprovalForExternal: opts.requireApprovalForExternal,
            preApproved: opts.preApproved,
            timeoutMs: opts.timeoutMs,
            deps: opts.deps,
          })
        )
      );
      for (const sub of subRuns) {
        if (sub.state === 'waiting') hasWaiting = true;
        record.steps.push({
          id: makeId('stp'),
          name: `Handoff (parallel): ${sub.targetName}`,
          kind: sub.state === 'waiting' ? 'approval' : 'handoff',
          status: sub.state === 'completed' ? 'completed' : sub.state === 'waiting' ? 'waiting' : 'failed',
          startedAt: sub.startedAt,
          durationMs: sub.durationMs,
          outputSummary: sub.output?.slice(0, 180),
          error: sub.error,
        });
        aggregated.push(`\n--- ${sub.targetName} (${sub.state}) ---\n${sub.output ?? sub.error ?? ''}`);
      }
    } else if (opts.team.strategy === 'supervisor') {
      const lead = supervisor ?? members[0]!;
      const specialists = members.filter((m) => m.id !== lead.id).slice(0, Math.max(0, effectiveDepth - 1));

      const planRun = await runSubAgent(lead, opts.input, 'Supervisor (plan)');
      const specialistSummaries: string[] = [];

      if (planRun.state === 'completed') {
        for (const agent of specialists) {
          const delegatedInput = `${opts.input}\n\n[Supervisor context]: ${(planRun.output ?? '').slice(0, 260)}`;
          const sub = await runSubAgent(agent, delegatedInput, 'Specialist');
          specialistSummaries.push(`${agent.name}: ${(sub.output ?? sub.error ?? '').slice(0, 180)}`);
        }

        if (specialists.length > 0 && !hasWaiting) {
          const synthInput = `${opts.input}\n\n[Specialist findings]:\n${specialistSummaries.join('\n')}`;
          await runSubAgent(lead, synthInput, 'Supervisor (synthesize)');
        }
      }
    } else {
      // Sequential strategy chains compact context from each previous step forward
      let currentInput = opts.input;
      for (let i = 0; i < members.length; i += 1) {
        const agent = members[i]!;
        const sub = await runSubAgent(agent, currentInput, `Sequential #${i + 1}`);
        if (sub.state === 'waiting') break;
        const compactPrev = (sub.output ?? sub.error ?? '').replace(/\s+/g, ' ').trim().slice(0, 240);
        currentInput = compactPrev
          ? `${opts.input}\n\n[Previous (${agent.name}) summary]: ${compactPrev}`
          : opts.input;
      }
    }

    record.output = aggregated.join('\n');
    if (hasWaiting) {
      transitionExecutionState(record, 'waiting', 'One or more member agents require operator approval.');
    } else {
      transitionExecutionState(record, 'completed', 'Team orchestration finished.');
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    record.error = msg;
    if (ALLOWED_EXECUTION_TRANSITIONS[record.state].includes('failed')) {
      transitionExecutionState(record, 'failed', msg);
    }
  } finally {
    record.finishedAt = new Date().toISOString();
    record.durationMs = Math.max(0, Date.now() - t0);
  }

  return record;
}

/* -------------------------------------------------------------------------- */
/* Decoupled DAG Workflow Engine                                              */
/* -------------------------------------------------------------------------- */
export async function runWorkflowExecution(opts: {
  workflow: WorkflowDefinition;
  input: string;
  agents: readonly AgentDefinition[];
  tools: readonly ToolContract[];
  knowledgeBases: readonly KnowledgeBase[];
  emergencyStop: boolean;
  requireApprovalForExternal: boolean;
  maxNodesPerRun?: number;
  timeoutMs?: number;
  preApproved?: boolean;
  deps: NativeToolRuntimeDeps;
}): Promise<ExecutionRecord> {
  const startedAt = new Date().toISOString();
  const t0 = Date.now();
  const maxNodes = Math.max(1, opts.maxNodesPerRun ?? 50);
  const record: ExecutionRecord = {
    id: makeId('wfrun'),
    correlationId: makeId('cor'),
    traceId: makeId('trc'),
    targetType: 'workflow',
    targetId: opts.workflow.id,
    targetName: opts.workflow.name,
    state: 'created',
    stateHistory: [{ state: 'created', timestamp: startedAt }],
    input: opts.input,
    steps: [],
    tokensUsed: 0,
    estimatedCostUsd: 0,
    durationMs: 0,
    startedAt,
    providerMode: 'native-tools',
  };

  try {
    transitionExecutionState(record, 'validating', 'Validating workflow DAG');
    if (opts.emergencyStop) {
      transitionExecutionState(record, 'cancelled', 'Blocked by Emergency Stop.');
      record.error = 'Emergency Stop is enabled.';
      return record;
    }

    if (opts.workflow.nodes.length === 0) {
      transitionExecutionState(record, 'failed', 'Workflow contains no nodes.');
      record.error = 'Add at least one node before executing the workflow.';
      return record;
    }

    if (opts.workflow.nodes.length > maxNodes) {
      transitionExecutionState(record, 'failed', `Workflow exceeds maxNodesPerRun (${maxNodes}).`);
      record.error = `Workflow has ${opts.workflow.nodes.length} nodes, exceeding configured limit of ${maxNodes}.`;
      return record;
    }

    transitionExecutionState(record, 'queued', `${opts.workflow.nodes.length} node(s)`);
    transitionExecutionState(record, 'running', 'Executing workflow graph');

    // Topological order based on edges
    const inDegree = new Map<string, number>();
    const outgoing = new Map<string, Array<{ to: string; condition?: string }>>();
    const incoming = new Map<string, Array<{ from: string; condition?: string }>>();
    for (const node of opts.workflow.nodes) {
      inDegree.set(node.id, 0);
      outgoing.set(node.id, []);
      incoming.set(node.id, []);
    }
    for (const edge of opts.workflow.edges) {
      if (inDegree.has(edge.to) && outgoing.has(edge.from)) {
        inDegree.set(edge.to, (inDegree.get(edge.to) ?? 0) + 1);
        outgoing.get(edge.from)!.push({ to: edge.to, condition: edge.condition });
        incoming.get(edge.to)!.push({ from: edge.from, condition: edge.condition });
      }
    }

    const queue = Array.from(inDegree.entries())
      .filter(([, deg]) => deg === 0)
      .map(([id]) => id);
    const orderedIds: string[] = [];
    while (queue.length > 0) {
      const id = queue.shift()!;
      orderedIds.push(id);
      for (const edge of outgoing.get(id) ?? []) {
        const nextDeg = (inDegree.get(edge.to) ?? 1) - 1;
        inDegree.set(edge.to, nextDeg);
        if (nextDeg === 0) queue.push(edge.to);
      }
    }

    if (orderedIds.length < opts.workflow.nodes.length) {
      transitionExecutionState(record, 'failed', 'Cycle detected in workflow graph.');
      record.error = 'Workflow contains a cycle. Remove circular edges and re-run.';
      return record;
    }

    const nodeOutcome = new Map<string, 'passed' | 'blocked'>();
    let payload = opts.input;
    let firstError: string | undefined;

    for (const nodeId of orderedIds) {
      const node = opts.workflow.nodes.find((n) => n.id === nodeId)!;
      const stepStart = Date.now();

      // Check incoming edges to honor condition branch gating
      const inEdges = incoming.get(nodeId) ?? [];
      if (inEdges.length > 0) {
        const anyAllowed = inEdges.some((edge) => {
          const parentOutcome = nodeOutcome.get(edge.from);
          const cond = (edge.condition ?? '').trim().toLowerCase();
          if (cond === 'false') return parentOutcome === 'blocked';
          if (cond === 'true') return parentOutcome === 'passed';
          return parentOutcome !== 'blocked';
        });
        if (!anyAllowed) {
          nodeOutcome.set(nodeId, 'blocked');
          record.steps.push({
            id: makeId('stp'),
            name: `Skipped: ${node.label}`,
            kind: 'condition',
            status: 'skipped',
            startedAt: new Date(stepStart).toISOString(),
            durationMs: 0,
            outputSummary: 'Skipped because upstream condition branch did not match.',
          });
          continue;
        }
      }

      if (opts.timeoutMs && Date.now() - t0 >= opts.timeoutMs) {
        record.error = `Workflow timed out after ${Date.now() - t0}ms (limit ${opts.timeoutMs}ms).`;
        transitionExecutionState(record, 'timed_out', record.error);
        return record;
      }

      if (node.type === 'input') {
        nodeOutcome.set(nodeId, 'passed');
        record.steps.push({
          id: makeId('stp'),
          name: `Input: ${node.label}`,
          kind: 'validation',
          status: 'completed',
          startedAt: new Date(stepStart).toISOString(),
          durationMs: 0,
          outputSummary: payload.slice(0, 140),
        });
      } else if (node.type === 'transform') {
        const mode = String(node.config.mode ?? 'uppercase');
        if (mode === 'uppercase') payload = payload.toUpperCase();
        else if (mode === 'lowercase') payload = payload.toLowerCase();
        else if (mode === 'trim') payload = payload.trim();
        else if (mode === 'slugify') {
          payload = payload.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
        }
        nodeOutcome.set(nodeId, 'passed');
        record.steps.push({
          id: makeId('stp'),
          name: `Transform: ${node.label}`,
          kind: 'transform',
          status: 'completed',
          startedAt: new Date(stepStart).toISOString(),
          durationMs: Math.max(0, Date.now() - stepStart),
          outputSummary: payload.slice(0, 140),
        });
      } else if (node.type === 'condition') {
        const needle = String(node.config.contains ?? '').trim().toLowerCase();
        const matched = !needle || payload.toLowerCase().includes(needle);
        nodeOutcome.set(nodeId, matched ? 'passed' : 'blocked');
        record.steps.push({
          id: makeId('stp'),
          name: `Condition: ${node.label}`,
          kind: 'condition',
          status: matched ? 'completed' : 'skipped',
          startedAt: new Date(stepStart).toISOString(),
          durationMs: Math.max(0, Date.now() - stepStart),
          outputSummary: matched ? `Matched "${needle || '*'}"` : `Did not match "${needle}" — halting downstream branch`,
        });
      } else if (node.type === 'tool') {
        const toolId = String(node.config.toolId ?? '');
        const tool = opts.tools.find((t) => t.id === toolId && t.enabled);
        if (tool) {
          const res = await executeNativeTool(tool, buildDefaultToolArgs(tool, payload), opts.deps);
          payload = res.ok ? JSON.stringify(res.output, null, 2) : `Tool error: ${res.error}`;
          nodeOutcome.set(nodeId, res.ok ? 'passed' : 'blocked');
          if (!res.ok && !firstError) firstError = `Tool "${tool.name}" failed: ${res.error}`;
          record.steps.push({
            id: makeId('stp'),
            name: `Tool: ${node.label}`,
            kind: 'tool',
            status: res.ok ? 'completed' : 'failed',
            startedAt: new Date(stepStart).toISOString(),
            durationMs: res.durationMs,
            outputSummary: payload.slice(0, 180),
            error: res.error,
          });
        } else {
          nodeOutcome.set(nodeId, 'passed');
          record.steps.push({
            id: makeId('stp'),
            name: `Tool: ${node.label}`,
            kind: 'tool',
            status: 'skipped',
            startedAt: new Date(stepStart).toISOString(),
            durationMs: 0,
            error: `Tool "${toolId}" not found or disabled.`,
          });
        }
      } else if (node.type === 'agent') {
        const agentId = String(node.config.agentId ?? '');
        const agent = opts.agents.find((a) => a.id === agentId);
        if (agent) {
          const sub = await runAgentExecution({
            agent,
            input: payload,
            tools: opts.tools,
            knowledgeBases: opts.knowledgeBases,
            emergencyStop: opts.emergencyStop,
            requireApprovalForExternal: opts.requireApprovalForExternal,
            preApproved: opts.preApproved,
            timeoutMs: opts.timeoutMs,
            deps: opts.deps,
          });
          payload = sub.output ?? sub.error ?? payload;
          if (sub.state === 'waiting') {
            record.steps.push({
              id: makeId('stp'),
              name: `Agent: ${agent.name}`,
              kind: 'approval',
              status: 'waiting',
              startedAt: sub.startedAt,
              durationMs: sub.durationMs,
              outputSummary: 'Paused waiting for agent operator approval.',
            });
            record.output = payload;
            transitionExecutionState(record, 'waiting', `Waiting on approval for agent "${agent.name}".`);
            return record;
          }
          const ok = sub.state === 'completed';
          nodeOutcome.set(nodeId, ok ? 'passed' : 'blocked');
          if (!ok && !firstError) firstError = `Agent "${agent.name}" ended in state "${sub.state}": ${sub.error ?? ''}`;
          record.steps.push({
            id: makeId('stp'),
            name: `Agent: ${agent.name}`,
            kind: 'handoff',
            status: ok ? 'completed' : 'failed',
            startedAt: sub.startedAt,
            durationMs: sub.durationMs,
            outputSummary: payload.slice(0, 180),
            error: sub.error,
          });
        } else {
          nodeOutcome.set(nodeId, 'passed');
          record.steps.push({
            id: makeId('stp'),
            name: `Agent: ${node.label}`,
            kind: 'handoff',
            status: 'skipped',
            startedAt: new Date(stepStart).toISOString(),
            durationMs: 0,
            error: `Agent "${agentId}" not found.`,
          });
        }
      } else if (node.type === 'approval') {
        if (!opts.preApproved) {
          record.steps.push({
            id: makeId('stp'),
            name: `Approval: ${node.label}`,
            kind: 'approval',
            status: 'waiting',
            startedAt: new Date(stepStart).toISOString(),
            durationMs: 0,
            outputSummary: 'Paused at operator approval checkpoint.',
          });
          record.output = `Paused at approval node "${node.label}". Approve in Permissions & Approvals to resume.`;
          transitionExecutionState(record, 'waiting', `Awaiting operator approval at "${node.label}".`);
          return record;
        }
        nodeOutcome.set(nodeId, 'passed');
        record.steps.push({
          id: makeId('stp'),
          name: `Approval: ${node.label}`,
          kind: 'approval',
          status: 'completed',
          startedAt: new Date(stepStart).toISOString(),
          durationMs: 0,
          outputSummary: 'Pre-approved by operator.',
        });
      } else if (node.type === 'delay') {
        const ms = Math.min(250, Math.max(0, Number(node.config.delayMs ?? 0)));
        if (ms > 0) await new Promise((resolve) => setTimeout(resolve, ms));
        nodeOutcome.set(nodeId, 'passed');
        record.steps.push({
          id: makeId('stp'),
          name: `Delay: ${node.label}`,
          kind: 'transform',
          status: 'completed',
          startedAt: new Date(stepStart).toISOString(),
          durationMs: ms,
          outputSummary: `Waited ${ms}ms`,
        });
      } else if (node.type === 'output') {
        nodeOutcome.set(nodeId, 'passed');
        record.steps.push({
          id: makeId('stp'),
          name: `Output: ${node.label}`,
          kind: 'output',
          status: 'completed',
          startedAt: new Date(stepStart).toISOString(),
          durationMs: 0,
          outputSummary: payload.slice(0, 160),
        });
      }
    }

    record.output = payload;
    if (firstError) {
      record.error = firstError;
      transitionExecutionState(record, 'failed', firstError);
    } else {
      transitionExecutionState(record, 'completed', 'Workflow execution completed.');
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    record.error = msg;
    if (ALLOWED_EXECUTION_TRANSITIONS[record.state].includes('failed')) {
      transitionExecutionState(record, 'failed', msg);
    }
  } finally {
    record.finishedAt = new Date().toISOString();
    record.durationMs = Math.max(0, Date.now() - t0);
  }

  return record;
}

/* -------------------------------------------------------------------------- */
/* Deterministic Evaluation Runner                                            */
/* -------------------------------------------------------------------------- */
export async function runEvaluationSuite(opts: {
  suite: EvaluationSuite;
  agents: readonly AgentDefinition[];
  tools: readonly ToolContract[];
  knowledgeBases: readonly KnowledgeBase[];
  deps: NativeToolRuntimeDeps;
}): Promise<EvaluationRunResult> {
  const t0 = Date.now();
  const caseResults: EvaluationRunResult['caseResults'] = [];
  let passed = 0;

  for (const tc of opts.suite.cases) {
    const caseStart = Date.now();
    let actualText = '';
    let ok = true;
    let reason: string | undefined;

    if (opts.suite.targetType === 'tool') {
      const tool = opts.tools.find((t) => t.id === opts.suite.targetId);
      if (!tool) {
        ok = false;
        reason = `Tool "${opts.suite.targetId}" not found.`;
      } else {
        const res = await executeNativeTool(tool, buildDefaultToolArgs(tool, tc.input), opts.deps);
        actualText = res.ok ? (typeof res.output === 'string' ? res.output : JSON.stringify(res.output)) : `ERROR: ${res.error}`;
        if (!res.ok) {
          ok = false;
          reason = res.error;
        }
      }
    } else {
      const agent = opts.agents.find((a) => a.id === opts.suite.targetId);
      if (!agent) {
        ok = false;
        reason = `Agent "${opts.suite.targetId}" not found.`;
      } else {
        const run = await runAgentExecution({
          agent,
          input: tc.input,
          tools: opts.tools,
          knowledgeBases: opts.knowledgeBases,
          emergencyStop: false,
          requireApprovalForExternal: false,
          deps: opts.deps,
        });
        actualText = run.output ?? run.error ?? '';
        if (run.state !== 'completed') {
          ok = false;
          reason = run.error ?? `Run ended in state "${run.state}".`;
        }
      }
    }

    const durationMs = Math.max(0, Date.now() - caseStart);

    if (ok) {
      const { type, expected } = tc.assertion;
      if (type === 'contains') {
        ok = actualText.toLowerCase().includes(expected.toLowerCase());
        if (!ok) reason = `Output did not contain "${expected}".`;
      } else if (type === 'equals') {
        ok = actualText.trim() === expected.trim();
        if (!ok) reason = `Expected "${expected}", got "${actualText.slice(0, 80)}".`;
      } else if (type === 'regex') {
        const regexCheck = validateEvaluationRegex(expected);
        if (!regexCheck.ok) {
          ok = false;
          reason = regexCheck.error;
        } else {
          ok = regexCheck.regex.test(actualText);
          if (!ok) reason = `Output did not match /${expected}/i.`;
        }
      } else if (type === 'json_valid') {
        const safe = parseSafeJson(actualText);
        ok = safe.ok;
        if (!safe.ok) reason = safe.error;
      } else if (type === 'max_latency_ms') {
        const limit = Number(expected);
        ok = Number.isFinite(limit) && durationMs <= limit;
        if (!ok) reason = `Duration ${durationMs}ms exceeded limit ${expected}ms.`;
      }
    }

    if (ok) passed += 1;
    caseResults.push({
      caseId: tc.id,
      name: tc.name,
      passed: ok,
      actualSummary: actualText.slice(0, 180),
      durationMs,
      ...(reason ? { reason } : {}),
    });
  }

  const total = opts.suite.cases.length;
  const failed = total - passed;
  return {
    id: makeId('evalrun'),
    suiteId: opts.suite.id,
    suiteName: opts.suite.name,
    passed,
    failed,
    total,
    scorePercent: total > 0 ? Math.round((passed / total) * 100) : 0,
    durationMs: Math.max(0, Date.now() - t0),
    ranAt: new Date().toISOString(),
    caseResults,
  };
}

/* -------------------------------------------------------------------------- */
/* Real Code & Deployment Manifest Generators                                 */
/* -------------------------------------------------------------------------- */
export function generateAgentTypeScriptCode(agent: AgentDefinition): string {
  const safeVar = agent.slug.replace(/[^a-zA-Z0-9_]/g, '_') || 'customAgent';
  return `import { Agent, AgentRunner } from '@valdevra/agents';

export const ${safeVar} = new Agent({
  name: ${JSON.stringify(agent.name)},
  role: ${JSON.stringify(agent.role)},
  status: ${JSON.stringify(agent.status)},
  model: ${JSON.stringify(`${agent.model.providerId}:${agent.model.modelId}`)},
  temperature: ${agent.model.temperature},
  maxTokens: ${agent.model.maxTokens},
  goal: ${JSON.stringify(agent.goal)},
  instructions: ${JSON.stringify(agent.instructions)},
  constraints: ${JSON.stringify(agent.constraints)},
  tools: ${JSON.stringify(agent.toolIds)},
  memoryScope: ${JSON.stringify(agent.memoryScope)},
  knowledgeBaseIds: ${JSON.stringify(agent.knowledgeBaseIds)},
  requireApproval: ${agent.requireApproval},
  maxSteps: ${agent.maxSteps},
  timeoutMs: ${agent.timeoutMs},
  tags: ${JSON.stringify(agent.tags)},
});

export async function execute(input: string) {
  const runner = new AgentRunner({ agent: ${safeVar} });
  return runner.run({ input });
}
`;
}

export function generateDeploymentManifest(target: DeploymentTarget): string {
  const safeSlug = target.name.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '') || 'valdevra-agent';
  if (target.environment === 'docker') {
    return `# Valdevra AI Platform — Docker Deployment (${target.name})
FROM node:22-alpine AS runner
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY dist/ ./dist/
ENV NODE_ENV=production
ENV AI_TARGET_ID=${target.targetAgentOrWorkflowId}
ENV PORT=8080
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- http://127.0.0.1:8080/health || exit 1
USER node
CMD ["node", "dist/agent-server.js"]
`;
  }
  if (target.environment === 'kubernetes') {
    return `# Valdevra AI Platform — Kubernetes Manifest (${target.name})
apiVersion: apps/v1
kind: Deployment
metadata:
  name: ${safeSlug}
  labels:
    app: ${safeSlug}
    platform: valdevra-ai
spec:
  replicas: 2
  selector:
    matchLabels:
      app: ${safeSlug}
  template:
    metadata:
      labels:
        app: ${safeSlug}
    spec:
      containers:
        - name: agent-runtime
          image: ghcr.io/your-org/${safeSlug}:${target.version}
          ports:
            - containerPort: 8080
          env:
            - name: AI_TARGET_ID
              value: "${target.targetAgentOrWorkflowId}"
          resources:
            requests:
              cpu: "100m"
              memory: "256Mi"
            limits:
              cpu: "500m"
              memory: "512Mi"
          readinessProbe:
            httpGet:
              path: /health
              port: 8080
            initialDelaySeconds: 5
            periodSeconds: 10
---
apiVersion: v1
kind: Service
metadata:
  name: ${safeSlug}
spec:
  selector:
    app: ${safeSlug}
  ports:
    - port: 80
      targetPort: 8080
`;
  }
  if (target.environment === 'nodejs') {
    return `// Valdevra AI Platform — Node.js Runtime Entry (${target.name})
import express from 'express';

const app = express();
app.use(express.json({ limit: '1mb' }));

const TARGET_ID = process.env.AI_TARGET_ID || ${JSON.stringify(target.targetAgentOrWorkflowId)};
const PORT = Number(process.env.PORT || 8080);

app.get('/health', (_req, res) => {
  res.json({ ok: true, targetId: TARGET_ID, version: ${JSON.stringify(target.version)} });
});

app.post(${JSON.stringify(target.endpointHint || '/api/ai/run')}, async (req, res) => {
  const input = String(req.body?.input ?? '');
  if (!input.trim()) {
    return res.status(400).json({ error: 'Request body must include non-empty input.' });
  }
  // Wire your server-side @valdevra/agents runner here
  return res.json({ targetId: TARGET_ID, status: 'accepted', receivedChars: input.length });
});

app.listen(PORT, () => {
  console.log(\`Valdevra AI worker (\${TARGET_ID}) listening on :\${PORT}\`);
});
`;
  }
  if (target.environment === 'serverless') {
    return JSON.stringify(
      {
        service: safeSlug,
        runtime: 'nodejs22.x',
        region: 'us-central1',
        timeoutSeconds: 30,
        memoryMb: 512,
        routes: [
          {
            method: 'POST',
            path: target.endpointHint || `/api/ai/${safeSlug}`,
            handler: 'dist/handler.execute',
          },
        ],
        env: {
          AI_TARGET_ID: target.targetAgentOrWorkflowId,
          AI_DEPLOYMENT_VERSION: target.version,
        },
        secretsRef: ['AI_PROVIDER_API_KEY'],
      },
      null,
      2
    );
  }
  return JSON.stringify(
    {
      platform: 'valdevra-ai-agent-development-platform',
      name: target.name,
      environment: target.environment,
      targetId: target.targetAgentOrWorkflowId,
      version: target.version,
      endpointHint: target.endpointHint,
      status: target.status,
      mode: target.environment === 'cms-hosted' ? 'in-process-cms-plugin' : 'remote-worker-queue',
      generatedAt: new Date().toISOString(),
    },
    null,
    2
  );
}

/* -------------------------------------------------------------------------- */
/* Evaluation Safety & Execution Observability Metrics                        */
/* -------------------------------------------------------------------------- */

const MAX_EVAL_REGEX_LENGTH = 160;
const NESTED_QUANTIFIER_PATTERN = /\((?:[^()\\]|\\.)*[+*](?:[^()\\]|\\.)*\)[+*{]/;

export function validateEvaluationRegex(
  pattern: string
): { ok: true; regex: RegExp } | { ok: false; error: string } {
  const trimmed = pattern.trim();
  if (!trimmed) {
    return { ok: false, error: 'Regex pattern cannot be empty.' };
  }
  if (trimmed.length > MAX_EVAL_REGEX_LENGTH) {
    return { ok: false, error: `Regex pattern exceeds ${MAX_EVAL_REGEX_LENGTH} characters.` };
  }
  if (NESTED_QUANTIFIER_PATTERN.test(trimmed)) {
    return { ok: false, error: 'Regex pattern rejected: nested quantifiers may cause excessive backtracking.' };
  }
  try {
    return { ok: true, regex: new RegExp(trimmed, 'i') };
  } catch (err) {
    return {
      ok: false,
      error: `Invalid regex: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

export interface TargetReliabilityStat {
  name: string;
  targetType: ExecutionRecord['targetType'];
  total: number;
  ok: number;
  failed: number;
  successRatePercent: number;
  avgLatencyMs: number;
  p95LatencyMs: number;
}

export interface ExecutionMetricsSummary {
  total: number;
  completed: number;
  failed: number;
  waiting: number;
  successRatePercent: number;
  avgLatencyMs: number;
  p50LatencyMs: number;
  p95LatencyMs: number;
  maxLatencyMs: number;
  byTarget: TargetReliabilityStat[];
}

function percentile(sorted: readonly number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Math.round(sorted[idx]);
}

export function computeExecutionMetrics(
  executions: readonly ExecutionRecord[]
): ExecutionMetricsSummary {
  if (executions.length === 0) {
    return {
      total: 0,
      completed: 0,
      failed: 0,
      waiting: 0,
      successRatePercent: 0,
      avgLatencyMs: 0,
      p50LatencyMs: 0,
      p95LatencyMs: 0,
      maxLatencyMs: 0,
      byTarget: [],
    };
  }

  let completed = 0;
  let failed = 0;
  let waiting = 0;
  let sumMs = 0;
  const durations: number[] = [];
  const targetMap = new Map<
    string,
    { name: string; targetType: ExecutionRecord['targetType']; ok: number; failed: number; durations: number[] }
  >();

  for (const run of executions) {
    const ms = Number.isFinite(run.durationMs) && run.durationMs >= 0 ? run.durationMs : 0;
    sumMs += ms;
    durations.push(ms);
    const isOk = run.state === 'completed';
    const isFail = run.state === 'failed' || run.state === 'cancelled' || run.state === 'timed_out';
    if (isOk) completed += 1;
    else if (isFail) failed += 1;
    else if (run.state === 'waiting') waiting += 1;

    const existing = targetMap.get(run.targetName) ?? {
      name: run.targetName,
      targetType: run.targetType,
      ok: 0,
      failed: 0,
      durations: [],
    };
    if (isOk) existing.ok += 1;
    if (isFail) existing.failed += 1;
    existing.durations.push(ms);
    targetMap.set(run.targetName, existing);
  }

  durations.sort((a, b) => a - b);

  const byTarget: TargetReliabilityStat[] = Array.from(targetMap.values())
    .map((item) => {
      const sorted = [...item.durations].sort((a, b) => a - b);
      const total = sorted.length;
      const avg = Math.round(sorted.reduce((acc, v) => acc + v, 0) / total);
      return {
        name: item.name,
        targetType: item.targetType,
        total,
        ok: item.ok,
        failed: item.failed,
        successRatePercent: Math.round((item.ok / total) * 100),
        avgLatencyMs: avg,
        p95LatencyMs: percentile(sorted, 95),
      };
    })
    .sort((a, b) => b.failed - a.failed || b.total - a.total);

  return {
    total: executions.length,
    completed,
    failed,
    waiting,
    successRatePercent: Math.round((completed / executions.length) * 100),
    avgLatencyMs: Math.round(sumMs / executions.length),
    p50LatencyMs: percentile(durations, 50),
    p95LatencyMs: percentile(durations, 95),
    maxLatencyMs: Math.round(durations[durations.length - 1]),
    byTarget,
  };
}

