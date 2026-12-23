import type {
  AgentDefinition,
  WorkflowEdge,
  WorkflowNode,
  WorkflowNodeType,
} from './contracts';

export const MAX_IMPORT_BYTES = 512 * 1024;
const MAX_WORKFLOW_NODES = 100;
const MAX_WORKFLOW_EDGES = 300;
const FORBIDDEN_JSON_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const ALLOWED_WORKFLOW_NODE_TYPES = new Set<WorkflowNodeType>([
  'input',
  'agent',
  'tool',
  'condition',
  'transform',
  'delay',
  'approval',
  'output',
]);
const ALLOWED_WORKFLOW_STATUSES = new Set<'draft' | 'active' | 'archived'>([
  'draft',
  'active',
  'archived',
]);
const ALLOWED_AGENT_STATUSES = new Set<AgentDefinition['status']>([
  'draft',
  'published',
  'archived',
]);
const ALLOWED_MEMORY_SCOPES = new Set<AgentDefinition['memoryScope']>([
  'none',
  'working',
  'session',
  'episodic',
  'semantic',
  'procedural',
]);
const SAFE_MODEL_ID_RE = /^[a-zA-Z0-9._:/-]{1,80}$/;
const RAW_SECRET_RE = /\b(sk-[a-zA-Z0-9_-]{12,}|AIza[0-9A-Za-z_-]{20,}|ghp_[a-zA-Z0-9]{20,}|xoxb-[0-9A-Za-z-]{12,}|pk_live_[a-zA-Z0-9]{12,}|rk_live_[a-zA-Z0-9]{12,})\b/;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function parseSafeJson(
  rawText: string
): { ok: true; value: unknown } | { ok: false; error: string } {
  try {
    const value = JSON.parse(rawText, (key, val) => {
      if (FORBIDDEN_JSON_KEYS.has(key)) {
        throw new Error(`Forbidden key "${key}" detected in JSON.`);
      }
      return val;
    });
    return { ok: true, value };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Invalid JSON syntax.',
    };
  }
}

export function containsEmbeddedSecret(text: string): boolean {
  return RAW_SECRET_RE.test(text);
}

export function workflowHasCycle(
  nodes: WorkflowNode[],
  edges: Array<{ from: string; to: string }>
): boolean {
  const inDeg = new Map<string, number>();
  const out = new Map<string, string[]>();
  for (const n of nodes) {
    inDeg.set(n.id, 0);
    out.set(n.id, []);
  }
  for (const e of edges) {
    if (inDeg.has(e.to) && out.has(e.from)) {
      inDeg.set(e.to, (inDeg.get(e.to) ?? 0) + 1);
      out.get(e.from)!.push(e.to);
    }
  }
  const q = Array.from(inDeg.entries())
    .filter(([, d]) => d === 0)
    .map(([id]) => id);
  let visited = 0;
  while (q.length > 0) {
    const id = q.shift()!;
    visited += 1;
    for (const next of out.get(id) ?? []) {
      const nd = (inDeg.get(next) ?? 1) - 1;
      inDeg.set(next, nd);
      if (nd === 0) q.push(next);
    }
  }
  return visited < nodes.length;
}

export interface WorkflowTierLayout {
  tiers: string[][];
  hasCycle: boolean;
  unreachableIds: string[];
}

export function computeWorkflowTiers(
  nodes: WorkflowNode[],
  edges: Array<{ from: string; to: string }>
): WorkflowTierLayout {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const inDeg = new Map<string, number>();
  const out = new Map<string, string[]>();
  for (const n of nodes) {
    inDeg.set(n.id, 0);
    out.set(n.id, []);
  }
  for (const e of edges) {
    if (byId.has(e.from) && byId.has(e.to)) {
      inDeg.set(e.to, (inDeg.get(e.to) ?? 0) + 1);
      out.get(e.from)!.push(e.to);
    }
  }

  const tiers: string[][] = [];
  let frontier = Array.from(inDeg.entries())
    .filter(([, d]) => d === 0)
    .map(([id]) => id);
  const placed = new Set<string>();

  while (frontier.length > 0) {
    tiers.push(frontier);
    for (const id of frontier) placed.add(id);
    const nextSet = new Set<string>();
    for (const id of frontier) {
      for (const target of out.get(id) ?? []) {
        const nd = (inDeg.get(target) ?? 1) - 1;
        inDeg.set(target, nd);
        if (nd === 0) nextSet.add(target);
      }
    }
    frontier = Array.from(nextSet);
  }

  const hasCycle = placed.size < nodes.length;
  if (hasCycle) {
    const remaining = nodes.map((n) => n.id).filter((id) => !placed.has(id));
    tiers.push(remaining);
  }

  // Detect nodes unreachable from any input/root node when input nodes exist
  const roots = nodes.filter((n) => n.type === 'input').map((n) => n.id);
  const unreachableIds: string[] = [];
  if (roots.length > 0) {
    const reachable = new Set<string>(roots);
    const queue = [...roots];
    while (queue.length > 0) {
      const cur = queue.shift()!;
      for (const next of out.get(cur) ?? []) {
        if (!reachable.has(next)) {
          reachable.add(next);
          queue.push(next);
        }
      }
    }
    for (const n of nodes) {
      if (!reachable.has(n.id)) unreachableIds.push(n.id);
    }
  }

  return { tiers, hasCycle, unreachableIds };
}

export interface ValidatedWorkflowImport {
  name: string;
  description: string;
  status: 'draft' | 'active' | 'archived';
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
}

export function parseAndValidateWorkflowImport(
  rawText: string
): { ok: true; data: ValidatedWorkflowImport } | { ok: false; error: string } {
  const parsedRes = parseSafeJson(rawText);
  if (!parsedRes.ok) return parsedRes;
  const parsed = parsedRes.value;

  if (!isPlainObject(parsed)) {
    return { ok: false, error: 'Workflow JSON must be a plain object.' };
  }

  const name = typeof parsed.name === 'string' ? parsed.name.trim() : '';
  if (!name || name.length > 120) {
    return { ok: false, error: 'Workflow "name" must be a non-empty string (max 120 characters).' };
  }

  const description =
    parsed.description === undefined
      ? ''
      : typeof parsed.description === 'string'
        ? parsed.description.trim().slice(0, 500)
        : null;
  if (description === null) {
    return { ok: false, error: 'Workflow "description" must be a string.' };
  }

  const statusCandidate = parsed.status === undefined ? 'draft' : parsed.status;
  if (
    typeof statusCandidate !== 'string' ||
    !ALLOWED_WORKFLOW_STATUSES.has(statusCandidate as 'draft' | 'active' | 'archived')
  ) {
    return { ok: false, error: 'Workflow "status" must be draft, active, or archived.' };
  }
  const status = statusCandidate as 'draft' | 'active' | 'archived';

  if (
    !Array.isArray(parsed.nodes) ||
    parsed.nodes.length === 0 ||
    parsed.nodes.length > MAX_WORKFLOW_NODES
  ) {
    return { ok: false, error: `Workflow "nodes" must be an array with 1 to ${MAX_WORKFLOW_NODES} items.` };
  }

  const nodeIds = new Set<string>();
  const nodes: WorkflowNode[] = [];
  for (let i = 0; i < parsed.nodes.length; i++) {
    const rawNode = parsed.nodes[i];
    if (!isPlainObject(rawNode)) {
      return { ok: false, error: `Node at index ${i} must be an object.` };
    }
    const id = typeof rawNode.id === 'string' ? rawNode.id.trim() : '';
    if (!id || id.length > 80) {
      return { ok: false, error: `Node at index ${i} must have a non-empty string "id" (max 80 chars).` };
    }
    if (nodeIds.has(id)) {
      return { ok: false, error: `Duplicate node id "${id}" in workflow JSON.` };
    }
    if (typeof rawNode.type !== 'string' || !ALLOWED_WORKFLOW_NODE_TYPES.has(rawNode.type as WorkflowNodeType)) {
      return { ok: false, error: `Node "${id}" has unsupported type "${String(rawNode.type)}".` };
    }
    const label = typeof rawNode.label === 'string' ? rawNode.label.trim() : '';
    if (!label || label.length > 120) {
      return { ok: false, error: `Node "${id}" must have a non-empty string "label" (max 120 chars).` };
    }

    const config: Record<string, string | number | boolean> = {};
    if (rawNode.config !== undefined) {
      if (!isPlainObject(rawNode.config)) {
        return { ok: false, error: `Node "${id}" config must be a plain object.` };
      }
      for (const [k, v] of Object.entries(rawNode.config)) {
        if (FORBIDDEN_JSON_KEYS.has(k)) {
          return { ok: false, error: `Node "${id}" config contains forbidden key "${k}".` };
        }
        if (typeof v === 'string' || typeof v === 'boolean') {
          if (typeof v === 'string' && containsEmbeddedSecret(v)) {
            return { ok: false, error: `Node "${id}" config value for "${k}" appears to contain a raw secret.` };
          }
          config[k] = typeof v === 'string' ? v.slice(0, 1000) : v;
        } else if (typeof v === 'number' && Number.isFinite(v)) {
          config[k] = v;
        } else {
          return {
            ok: false,
            error: `Node "${id}" config value for "${k}" must be a string, finite number, or boolean.`,
          };
        }
      }
    }

    const x = typeof rawNode.x === 'number' && Number.isFinite(rawNode.x) ? rawNode.x : 40 + i * 160;
    const y = typeof rawNode.y === 'number' && Number.isFinite(rawNode.y) ? rawNode.y : 80;

    nodeIds.add(id);
    nodes.push({ id, type: rawNode.type as WorkflowNodeType, label, config, x, y });
  }

  if (!Array.isArray(parsed.edges) || parsed.edges.length > MAX_WORKFLOW_EDGES) {
    return { ok: false, error: `Workflow "edges" must be an array with at most ${MAX_WORKFLOW_EDGES} items.` };
  }

  const edgeIds = new Set<string>();
  const edges: WorkflowEdge[] = [];
  for (let i = 0; i < parsed.edges.length; i++) {
    const rawEdge = parsed.edges[i];
    if (!isPlainObject(rawEdge)) {
      return { ok: false, error: `Edge at index ${i} must be an object.` };
    }
    const from = typeof rawEdge.from === 'string' ? rawEdge.from.trim() : '';
    const to = typeof rawEdge.to === 'string' ? rawEdge.to.trim() : '';
    if (!nodeIds.has(from) || !nodeIds.has(to)) {
      return { ok: false, error: `Edge at index ${i} references an unknown node id.` };
    }
    if (from === to) {
      return { ok: false, error: `Edge at index ${i} creates a self-loop on node "${from}".` };
    }
    const rawId = typeof rawEdge.id === 'string' ? rawEdge.id.trim() : '';
    const id = rawId && rawId.length <= 80 && !edgeIds.has(rawId) ? rawId : `e_imp_${i}_${Date.now().toString(36)}`;
    edgeIds.add(id);
    const condition =
      typeof rawEdge.condition === 'string' ? rawEdge.condition.trim().slice(0, 200) : undefined;
    edges.push(condition ? { id, from, to, condition } : { id, from, to });
  }

  if (workflowHasCycle(nodes, edges)) {
    return { ok: false, error: 'Workflow graph contains a cycle. Only acyclic DAG workflows are allowed.' };
  }

  return { ok: true, data: { name, description, status, nodes, edges } };
}

export interface AgentImportOptions {
  validProviderIds?: Set<string>;
  validToolIds?: Set<string>;
  validKbIds?: Set<string>;
}

export type ValidatedAgentImport = Omit<
  AgentDefinition,
  'id' | 'createdAt' | 'updatedAt' | 'version' | 'history'
>;

export function parseAndValidateAgentImport(
  rawText: string,
  options: AgentImportOptions = {}
):
  | { ok: true; data: ValidatedAgentImport; warnings: string[] }
  | { ok: false; error: string } {
  const parsedRes = parseSafeJson(rawText);
  if (!parsedRes.ok) return parsedRes;
  const parsed = parsedRes.value;

  if (!isPlainObject(parsed)) {
    return { ok: false, error: 'Agent JSON must be a plain object.' };
  }

  const name = typeof parsed.name === 'string' ? parsed.name.trim() : '';
  if (!name || name.length > 120) {
    return { ok: false, error: 'Agent "name" must be a non-empty string (max 120 characters).' };
  }

  const rawSlug =
    typeof parsed.slug === 'string' && parsed.slug.trim()
      ? parsed.slug.trim().toLowerCase()
      : name.toLowerCase();
  const slug = rawSlug.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80) || 'imported-agent';

  const role =
    parsed.role === undefined
      ? 'Assistant'
      : typeof parsed.role === 'string'
        ? parsed.role.trim().slice(0, 120)
        : null;
  if (role === null) return { ok: false, error: 'Agent "role" must be a string.' };

  const goal =
    parsed.goal === undefined
      ? ''
      : typeof parsed.goal === 'string'
        ? parsed.goal.trim().slice(0, 1000)
        : null;
  if (goal === null) return { ok: false, error: 'Agent "goal" must be a string.' };

  const instructions =
    parsed.instructions === undefined
      ? ''
      : typeof parsed.instructions === 'string'
        ? parsed.instructions.trim().slice(0, 8000)
        : null;
  if (instructions === null) return { ok: false, error: 'Agent "instructions" must be a string.' };

  if (containsEmbeddedSecret(goal) || containsEmbeddedSecret(instructions)) {
    return { ok: false, error: 'Agent JSON appears to contain a raw API key or token in goal/instructions.' };
  }

  const constraints: string[] = [];
  if (parsed.constraints !== undefined) {
    if (!Array.isArray(parsed.constraints) || parsed.constraints.length > 30) {
      return { ok: false, error: 'Agent "constraints" must be an array of at most 30 strings.' };
    }
    for (const c of parsed.constraints) {
      if (typeof c !== 'string') {
        return { ok: false, error: 'All agent constraints must be strings.' };
      }
      if (containsEmbeddedSecret(c)) {
        return { ok: false, error: 'Agent JSON appears to contain a raw API key or token in constraints.' };
      }
      const trimmed = c.trim().slice(0, 400);
      if (trimmed) constraints.push(trimmed);
    }
  }

  const warnings: string[] = [];
  let providerId = 'native-runtime';
  let modelId = 'native-tools-v1';
  let temperature = 0.2;
  let maxTokens = 1024;
  if (parsed.model !== undefined) {
    if (!isPlainObject(parsed.model)) {
      return { ok: false, error: 'Agent "model" must be an object.' };
    }
    if (parsed.model.providerId !== undefined) {
      if (typeof parsed.model.providerId !== 'string' || !parsed.model.providerId.trim()) {
        return { ok: false, error: 'Agent "model.providerId" must be a non-empty string.' };
      }
      const candidateProvider = parsed.model.providerId.trim().slice(0, 80);
      if (options.validProviderIds && !options.validProviderIds.has(candidateProvider)) {
        warnings.push(`Unknown provider "${candidateProvider}" replaced with "native-runtime".`);
        providerId = 'native-runtime';
      } else {
        providerId = candidateProvider;
      }
    }
    if (parsed.model.modelId !== undefined) {
      if (typeof parsed.model.modelId !== 'string' || !SAFE_MODEL_ID_RE.test(parsed.model.modelId.trim())) {
        return { ok: false, error: 'Agent "model.modelId" contains invalid characters or exceeds 80 chars.' };
      }
      modelId = parsed.model.modelId.trim();
    }
    if (parsed.model.temperature !== undefined) {
      if (
        typeof parsed.model.temperature !== 'number' ||
        !Number.isFinite(parsed.model.temperature) ||
        parsed.model.temperature < 0 ||
        parsed.model.temperature > 2
      ) {
        return { ok: false, error: 'Agent "model.temperature" must be a finite number between 0 and 2.' };
      }
      temperature = parsed.model.temperature;
    }
    if (parsed.model.maxTokens !== undefined) {
      if (
        typeof parsed.model.maxTokens !== 'number' ||
        !Number.isInteger(parsed.model.maxTokens) ||
        parsed.model.maxTokens < 1 ||
        parsed.model.maxTokens > 65536
      ) {
        return { ok: false, error: 'Agent "model.maxTokens" must be an integer between 1 and 65536.' };
      }
      maxTokens = parsed.model.maxTokens;
    }
  }

  const toolIds: string[] = [];
  if (parsed.toolIds !== undefined) {
    if (!Array.isArray(parsed.toolIds) || parsed.toolIds.length > 50) {
      return { ok: false, error: 'Agent "toolIds" must be an array of at most 50 strings.' };
    }
    const droppedTools: string[] = [];
    for (const tid of parsed.toolIds) {
      if (typeof tid !== 'string' || !tid.trim()) {
        return { ok: false, error: 'All entries in "toolIds" must be non-empty strings.' };
      }
      const cleanId = tid.trim().slice(0, 80);
      if (options.validToolIds && !options.validToolIds.has(cleanId)) {
        droppedTools.push(cleanId);
      } else if (!toolIds.includes(cleanId)) {
        toolIds.push(cleanId);
      }
    }
    if (droppedTools.length > 0) {
      warnings.push(`Skipped unknown tool(s): ${droppedTools.join(', ')}.`);
    }
  }

  const knowledgeBaseIds: string[] = [];
  if (parsed.knowledgeBaseIds !== undefined) {
    if (!Array.isArray(parsed.knowledgeBaseIds) || parsed.knowledgeBaseIds.length > 30) {
      return { ok: false, error: 'Agent "knowledgeBaseIds" must be an array of at most 30 strings.' };
    }
    const droppedKbs: string[] = [];
    for (const kbid of parsed.knowledgeBaseIds) {
      if (typeof kbid !== 'string' || !kbid.trim()) {
        return { ok: false, error: 'All entries in "knowledgeBaseIds" must be non-empty strings.' };
      }
      const cleanId = kbid.trim().slice(0, 80);
      if (options.validKbIds && !options.validKbIds.has(cleanId)) {
        droppedKbs.push(cleanId);
      } else if (!knowledgeBaseIds.includes(cleanId)) {
        knowledgeBaseIds.push(cleanId);
      }
    }
    if (droppedKbs.length > 0) {
      warnings.push(`Skipped unknown knowledge base(s): ${droppedKbs.join(', ')}.`);
    }
  }

  const memoryCandidate = parsed.memoryScope === undefined ? 'session' : parsed.memoryScope;
  if (
    typeof memoryCandidate !== 'string' ||
    !ALLOWED_MEMORY_SCOPES.has(memoryCandidate as AgentDefinition['memoryScope'])
  ) {
    return { ok: false, error: 'Agent "memoryScope" is invalid.' };
  }
  const memoryScope = memoryCandidate as AgentDefinition['memoryScope'];

  const statusCandidate = parsed.status === undefined ? 'draft' : parsed.status;
  if (
    typeof statusCandidate !== 'string' ||
    !ALLOWED_AGENT_STATUSES.has(statusCandidate as AgentDefinition['status'])
  ) {
    return { ok: false, error: 'Agent "status" must be draft, published, or archived.' };
  }
  const status = statusCandidate as AgentDefinition['status'];

  const requireApproval =
    parsed.requireApproval === undefined ? false : Boolean(parsed.requireApproval);
  if (parsed.requireApproval !== undefined && typeof parsed.requireApproval !== 'boolean') {
    return { ok: false, error: 'Agent "requireApproval" must be a boolean.' };
  }

  const timeoutMs = parsed.timeoutMs === undefined ? 30000 : parsed.timeoutMs;
  if (typeof timeoutMs !== 'number' || !Number.isInteger(timeoutMs) || timeoutMs < 1000 || timeoutMs > 300000) {
    return { ok: false, error: 'Agent "timeoutMs" must be an integer between 1000 and 300000.' };
  }

  const maxSteps = parsed.maxSteps === undefined ? 8 : parsed.maxSteps;
  if (typeof maxSteps !== 'number' || !Number.isInteger(maxSteps) || maxSteps < 1 || maxSteps > 50) {
    return { ok: false, error: 'Agent "maxSteps" must be an integer between 1 and 50.' };
  }

  const tags: string[] = [];
  if (parsed.tags !== undefined) {
    if (!Array.isArray(parsed.tags) || parsed.tags.length > 20) {
      return { ok: false, error: 'Agent "tags" must be an array of at most 20 strings.' };
    }
    for (const tag of parsed.tags) {
      if (typeof tag !== 'string') {
        return { ok: false, error: 'All agent tags must be strings.' };
      }
      const cleanTag = tag.trim().slice(0, 40);
      if (cleanTag && !tags.includes(cleanTag)) tags.push(cleanTag);
    }
  }

  const inputSchema =
    parsed.inputSchema === undefined
      ? '{}'
      : typeof parsed.inputSchema === 'string'
        ? parsed.inputSchema.slice(0, 4000)
        : null;
  if (inputSchema === null) return { ok: false, error: 'Agent "inputSchema" must be a string.' };

  const outputSchema =
    parsed.outputSchema === undefined
      ? '{}'
      : typeof parsed.outputSchema === 'string'
        ? parsed.outputSchema.slice(0, 4000)
        : null;
  if (outputSchema === null) return { ok: false, error: 'Agent "outputSchema" must be a string.' };

  return {
    ok: true,
    data: {
      name,
      slug,
      role,
      goal,
      instructions,
      constraints,
      model: { providerId, modelId, temperature, maxTokens },
      toolIds,
      memoryScope,
      knowledgeBaseIds,
      inputSchema,
      outputSchema,
      tags,
      status,
      requireApproval,
      timeoutMs,
      maxSteps,
    },
    warnings,
  };
}

export interface WorkspaceProjectIssue {
  path: string;
  severity: 'error' | 'warning';
  message: string;
}

export interface WorkspaceProjectValidationReport {
  valid: boolean;
  fileCount: number;
  totalLines: number;
  totalBytes: number;
  issues: WorkspaceProjectIssue[];
}

export function validateWorkspaceProject(files: ReadonlyArray<{
  path: string;
  language: 'typescript' | 'json' | 'markdown' | 'yaml';
  content: string;
}>): WorkspaceProjectValidationReport {
  const issues: WorkspaceProjectIssue[] = [];
  let totalLines = 0;
  let totalBytes = 0;
  const seenPaths = new Set<string>();

  for (const file of files) {
    const cleanPath = file.path.trim();
    if (!cleanPath || cleanPath.includes('..') || cleanPath.startsWith('/')) {
      issues.push({
        path: file.path,
        severity: 'error',
        message: 'Invalid relative file path (must not start with "/" or contain "..").',
      });
    }
    if (seenPaths.has(cleanPath)) {
      issues.push({
        path: cleanPath,
        severity: 'error',
        message: 'Duplicate file path detected in project.',
      });
    }
    seenPaths.add(cleanPath);

    const lines = file.content ? file.content.split(/\r?\n/).length : 0;
    const bytes = new TextEncoder().encode(file.content).length;
    totalLines += lines;
    totalBytes += bytes;

    if (bytes > 256 * 1024) {
      issues.push({
        path: cleanPath,
        severity: 'warning',
        message: `Large file (${Math.round(bytes / 1024)} KB) may slow bundle export.`,
      });
    }

    if (containsEmbeddedSecret(file.content)) {
      issues.push({
        path: cleanPath,
        severity: 'error',
        message: 'Possible raw API key or secret token detected. Use server environment variable names instead.',
      });
    }

    if (file.language === 'json' || cleanPath.endsWith('.json')) {
      const parsed = parseSafeJson(file.content || '{}');
      if (!parsed.ok) {
        issues.push({
          path: cleanPath,
          severity: 'error',
          message: `Invalid JSON: ${parsed.error}`,
        });
      }
    }

    if (file.language === 'typescript' || cleanPath.endsWith('.ts') || cleanPath.endsWith('.tsx')) {
      if (/\b(eval\s*\(|new\s+Function\s*\()/.test(file.content)) {
        issues.push({
          path: cleanPath,
          severity: 'error',
          message: 'Dynamic code execution (eval / new Function) is forbidden in agent bundles.',
        });
      }
      if (!file.content.trim()) {
        issues.push({
          path: cleanPath,
          severity: 'warning',
          message: 'Empty TypeScript source file.',
        });
      }
    }
  }

  return {
    valid: !issues.some((i) => i.severity === 'error'),
    fileCount: files.length,
    totalLines,
    totalBytes,
    issues,
  };
}
