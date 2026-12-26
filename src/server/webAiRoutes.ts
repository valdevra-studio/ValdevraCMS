import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express, { type Express, type Request, type Response } from 'express';
import type { ProjectPermission } from '../../packages/cms/projects/src/types.ts';
import type { StudioAuthService } from './studioAuth.ts';
import {
  createValdevraComputeEngine,
  discoverDefaultHardware,
  type HardwareDeviceInfo,
} from '../valdevra/compute.ts';
import { redactSecrets, WebAiModelEngine } from '../plugins/valdevra-web-ai/core/aiEngine.ts';
import { EcosystemRegistryManager, scanCodeSecurity } from '../plugins/valdevra-web-ai/core/ecosystemRegistry.ts';
import { cloneModulesCatalog } from '../plugins/valdevra-web-ai/core/modulesCatalog.ts';

const SAFE_PROJECT_ID_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,79}$/;
const UNSAFE_JSON_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);

export interface WebAiRoutesOptions {
  dataDir?: string;
  authService: StudioAuthService;
  projectExists: (projectId: string) => boolean;
  authorizeProjectPermission: (
    req: Request,
    res: Response,
    projectId: string,
    permission: ProjectPermission
  ) => { ok: true; actorId: string } | { ok: false };
  fetchImpl?: typeof fetch;
  logger?: {
    info: (msg: string, meta?: Record<string, unknown>) => void;
    warn: (msg: string, meta?: Record<string, unknown>) => void;
  };
}

interface PersistedProjectArtifact {
  id: string;
  name: string;
  version: string;
  target: string;
  validationStatus: 'verified' | 'warning' | 'failed';
  files: Array<{ path: string; content: string }>;
  criticalFindingsCount: number;
  savedAt: string;
}

interface PersistedProjectWebAiState {
  projectId: string;
  notes: Array<{ id: string; title: string; kind: string; content: string; trainingConsent: false; updatedAt: string }>;
  artifacts?: PersistedProjectArtifact[];
  audits: Array<{ id: string; actorId: string; action: string; detail: string; timestamp: string }>;
  updatedAt: string;
}

function hasUnsafeKey(value: unknown, depth = 0): boolean {
  if (depth > 12 || value === null || typeof value !== 'object') return false;
  if (Array.isArray(value)) {
    return value.some((item) => hasUnsafeKey(item, depth + 1));
  }
  for (const key of Object.keys(value as Record<string, unknown>)) {
    if (UNSAFE_JSON_KEYS.has(key)) return true;
    if (hasUnsafeKey((value as Record<string, unknown>)[key], depth + 1)) return true;
  }
  return false;
}

function writeJsonAtomic(filePath: string, data: unknown): void {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  try {
    fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmpPath, filePath);
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // ignore cleanup error
    }
    throw err;
  }
}

function readJsonSafe<T>(filePath: string): T | null {
  try {
    if (!fs.existsSync(filePath)) return null;
    return JSON.parse(fs.readFileSync(filePath, 'utf8')) as T;
  } catch {
    return null;
  }
}

export function validateLoopbackEndpointUrl(rawUrl: string): { ok: true; url: URL } | { ok: false; error: string } {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { ok: false, error: 'Invalid endpoint URL.' };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, error: 'Embedded URL credentials are not allowed.' };
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, error: `Unsupported protocol "${parsed.protocol}". Use http:// or https://.` };
  }
  const host = parsed.hostname.toLowerCase();
  if (!LOOPBACK_HOSTS.has(host)) {
    return {
      ok: false,
      error: `Blocked non-loopback host "${host}". Local model probes are restricted to 127.0.0.1, localhost, or [::1].`,
    };
  }
  return { ok: true, url: parsed };
}

function discoverServerHardware(): HardwareDeviceInfo[] {
  const cpus = os.cpus();
  const primaryModel = cpus[0]?.model?.trim() || 'Server CPU';
  return discoverDefaultHardware({
    id: `cpu-node-${os.arch()}`,
    name: primaryModel,
    architecture: os.arch(),
    platform: os.platform(),
    logicalCores: Math.max(1, cpus.length),
    totalMemoryBytes: os.totalmem(),
    freeMemoryBytes: os.freemem(),
    runtime: `Node.js ${process.version}`,
  });
}

export function mountWebAiRoutes(
  app: Express,
  options: WebAiRoutesOptions
): { routes: string[]; purgeProjectData: (projectId: string) => boolean } {
  const rootDir = options.dataDir ?? path.resolve(process.cwd(), '.valdevra-data', 'web-ai');
  const projectsDir = path.join(rootDir, 'projects');
  const jsonParser = express.json({ limit: '1mb' });
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;

  const computeEngine = createValdevraComputeEngine({
    memoryLimitBytes: 512 * 1024 * 1024,
    maxConcurrency: 2,
    hardwareProbe: discoverServerHardware,
  });
  const modelEngine = new WebAiModelEngine();
  const registry = new EcosystemRegistryManager(cloneModulesCatalog());

  const rejectUnsafeKeys = (req: Request, res: Response, next: express.NextFunction) => {
    if (hasUnsafeKey(req.body)) {
      res.status(400).json({ code: 'UNSAFE_PAYLOAD', error: 'Rejected unsafe object key in JSON payload.' });
      return;
    }
    next();
  };

  const resolveProjectFile = (rawId: string): string | null => {
    const id = rawId.trim();
    if (!SAFE_PROJECT_ID_RE.test(id) || id.includes('..')) return null;
    const base = path.resolve(projectsDir);
    const full = path.resolve(base, `${id}.json`);
    if (!full.startsWith(`${base}${path.sep}`)) return null;
    return full;
  };

  const requireActor = (req: Request, res: Response) => {
    const actor = options.authService.resolveRequestActor(req);
    if (!actor) {
      res.status(401).json({
        code: 'AUTH_REQUIRED',
        error: 'Studio authentication required.',
      });
      return null;
    }
    return actor;
  };

  const requireSuperAdmin = (req: Request, res: Response): { id: string } | null => {
    const actor = requireActor(req, res);
    if (!actor) return null;
    if (!actor.isSuperAdmin && actor.role !== 'superadmin') {
      res.status(403).json({
        code: 'FORBIDDEN',
        error: 'Studio superadmin role required for global Web AI mutations.',
      });
      return null;
    }
    return { id: actor.id };
  };

  const requireProject = (req: Request, res: Response, permission: ProjectPermission) => {
    const rawId = typeof req.params.projectId === 'string' ? req.params.projectId : '';
    // Authenticate BEFORE validating project existence (401 before 404).
    const actor = requireActor(req, res);
    if (!actor) return null;
    const filePath = resolveProjectFile(rawId);
    if (!filePath) {
      res.status(400).json({ code: 'INVALID_PROJECT_ID', error: 'Invalid project identifier.' });
      return null;
    }
    if (!options.projectExists(rawId)) {
      res.status(404).json({ code: 'PROJECT_NOT_FOUND', error: `Project "${rawId}" was not found.` });
      return null;
    }
    const auth = options.authorizeProjectPermission(req, res, rawId, permission);
    if (!auth.ok) return null;
    return { projectId: rawId, actorId: auth.actorId, filePath };
  };

  // Studio-level hardware discovery (real node:os probe, honest no-WebGPU report)
  app.get('/api/studio/web-ai/hardware', (req: Request, res: Response) => {
    if (!requireActor(req, res)) return;
    const hardware = computeEngine.discoverHardware();
    const caps = computeEngine.getCapabilities();
    res.status(200).json({
      ok: true,
      hardware,
      webgpuSupported: false,
      webgpuFallbackAllowed: false,
      gpuAvailable: caps.gpuAvailable,
      npuAvailable: caps.npuAvailable,
      activeBackend: caps.activeBackend,
      probedAt: new Date().toISOString(),
    });
  });

  // Studio-level real CPU compute diagnostics
  app.get('/api/studio/web-ai/compute/diagnostics', (req: Request, res: Response) => {
    if (!requireActor(req, res)) return;
    res.status(200).json({
      ok: true,
      diagnostics: computeEngine.getDiagnostics(),
    });
  });

  // Studio-level real CPU benchmark execution (explicitly refuses WebGPU backend)
  app.post('/api/studio/web-ai/compute/benchmark', jsonParser, rejectUnsafeKeys, async (req: Request, res: Response) => {
    const actor = requireSuperAdmin(req, res);
    if (!actor) return;
    const body = (req.body ?? {}) as { backend?: string; matrixSize?: number; iterations?: number };
    if (body.backend && body.backend !== 'cpu-native') {
      res.status(400).json({
        code: 'UNSUPPORTED_BACKEND',
        error:
          body.backend === 'webgpu'
            ? 'WebGPU is explicitly prohibited as a Valdevra Compute Engine backend or fallback.'
            : `Backend "${body.backend}" is not supported in this runtime. Use "cpu-native".`,
      });
      return;
    }
    const result = await computeEngine.runCpuBenchmark({
      matrixSize: typeof body.matrixSize === 'number' ? body.matrixSize : 64,
      iterations: typeof body.iterations === 'number' ? body.iterations : 6,
      owner: actor.id,
    });
    res.status(200).json({ ok: true, result });
  });

  // Studio-level global + master registry overview
  app.get('/api/studio/web-ai/registry', (req: Request, res: Response) => {
    if (!requireActor(req, res)) return;
    res.status(200).json({
      ok: true,
      global: registry.getGlobalRegistry(),
      master: registry.getMasterRegistry(),
    });
  });

  // Loopback-only SSRF-guarded probe for user-run Ollama or OpenAI-compatible server
  app.post('/api/studio/web-ai/models/probe-local', jsonParser, rejectUnsafeKeys, async (req: Request, res: Response) => {
    if (!requireSuperAdmin(req, res)) return;
    const body = (req.body ?? {}) as { endpointUrl?: string; kind?: string };
    const rawUrl = typeof body.endpointUrl === 'string' ? body.endpointUrl.trim() : '';
    const check = validateLoopbackEndpointUrl(rawUrl);
    if (!check.ok) {
      res.status(400).json({ code: 'INVALID_LOCAL_ENDPOINT', error: check.error });
      return;
    }
    const probePath = body.kind === 'openai' ? '/models' : '/api/tags';
    const targetUrl = new URL(probePath, check.url.origin);
    const started = Date.now();
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3000);
      try {
        const resp = await fetchImpl(targetUrl.toString(), {
          method: 'GET',
          redirect: 'error',
          signal: controller.signal,
        });
        res.status(200).json({
          ok: true,
          reachable: resp.ok,
          httpStatus: resp.status,
          latencyMs: Math.max(0, Date.now() - started),
          endpoint: targetUrl.origin,
          message: resp.ok
            ? 'Local loopback model server responded.'
            : `Local loopback server responded with HTTP ${resp.status}.`,
        });
      } finally {
        clearTimeout(timeout);
      }
    } catch {
      res.status(200).json({
        ok: true,
        reachable: false,
        latencyMs: Math.max(0, Date.now() - started),
        endpoint: targetUrl.origin,
        message: 'No local inference server responded on loopback endpoint.',
      });
    }
  });

  // Project-isolated Web AI state read
  app.get('/api/studio/projects/:projectId/web-ai/state', (req: Request, res: Response) => {
    const ctx = requireProject(req, res, 'projects:read');
    if (!ctx) return;
    const existing = readJsonSafe<PersistedProjectWebAiState>(ctx.filePath);
    res.status(200).json({
      ok: true,
      projectId: ctx.projectId,
      state: existing ?? {
        projectId: ctx.projectId,
        notes: [],
        artifacts: [],
        audits: [],
        updatedAt: new Date().toISOString(),
      },
      installedRegistry: registry.getProjectRegistry(ctx.projectId),
    });
  });

  // Project-isolated knowledge note creation (trainingConsent locked false)
  app.post('/api/studio/projects/:projectId/web-ai/knowledge', jsonParser, rejectUnsafeKeys, (req: Request, res: Response) => {
    const ctx = requireProject(req, res, 'projects:write');
    if (!ctx) return;
    const body = (req.body ?? {}) as { title?: unknown; kind?: unknown; content?: unknown };
    const title = typeof body.title === 'string' ? body.title.trim().slice(0, 120) : '';
    const content = typeof body.content === 'string' ? body.content.trim().slice(0, 20_000) : '';
    if (!title || !content) {
      res.status(400).json({ code: 'INVALID_INPUT', error: 'Both "title" and "content" are required.' });
      return;
    }
    const safe = redactSecrets(content);
    const current = readJsonSafe<PersistedProjectWebAiState>(ctx.filePath) ?? {
      projectId: ctx.projectId,
      notes: [],
      audits: [],
      updatedAt: new Date().toISOString(),
    };
    const entry = {
      id: `know-${crypto.randomBytes(6).toString('hex')}`,
      title,
      kind: typeof body.kind === 'string' ? body.kind.slice(0, 32) : 'note',
      content: safe.text,
      trainingConsent: false as const,
      updatedAt: new Date().toISOString(),
    };
    current.notes.unshift(entry);
    current.notes = current.notes.slice(0, 200);
    current.audits.unshift({
      id: `aud-${crypto.randomBytes(6).toString('hex')}`,
      actorId: ctx.actorId,
      action: 'knowledge.add',
      detail: redactSecrets(`Added "${title}" (trainingConsent=false, redacted=${safe.redactedCount}).`).text,
      timestamp: entry.updatedAt,
    });
    current.audits = current.audits.slice(0, 200);
    current.updatedAt = entry.updatedAt;
    writeJsonAtomic(ctx.filePath, current);
    res.status(201).json({ ok: true, entry, redactedSecretsCount: safe.redactedCount });
  });

  // Project-isolated knowledge note deletion
  app.delete('/api/studio/projects/:projectId/web-ai/knowledge/:entryId', (req: Request, res: Response) => {
    const ctx = requireProject(req, res, 'projects:write');
    if (!ctx) return;
    const entryId = typeof req.params.entryId === 'string' ? req.params.entryId.trim() : '';
    if (!SAFE_PROJECT_ID_RE.test(entryId)) {
      res.status(400).json({ code: 'INVALID_ENTRY_ID', error: 'Invalid knowledge entry identifier.' });
      return;
    }
    const current = readJsonSafe<PersistedProjectWebAiState>(ctx.filePath);
    if (!current) {
      res.status(404).json({ code: 'ENTRY_NOT_FOUND', error: `Knowledge entry "${entryId}" was not found.` });
      return;
    }
    const idx = current.notes.findIndex((n) => n.id === entryId);
    if (idx === -1) {
      res.status(404).json({ code: 'ENTRY_NOT_FOUND', error: `Knowledge entry "${entryId}" was not found.` });
      return;
    }
    const [removed] = current.notes.splice(idx, 1);
    const now = new Date().toISOString();
    current.audits.unshift({
      id: `aud-${crypto.randomBytes(6).toString('hex')}`,
      actorId: ctx.actorId,
      action: 'knowledge.delete',
      detail: redactSecrets(`Deleted "${removed?.title ?? entryId}".`).text,
      timestamp: now,
    });
    current.audits = current.audits.slice(0, 200);
    current.updatedAt = now;
    writeJsonAtomic(ctx.filePath, current);
    res.status(200).json({ ok: true, deletedId: entryId });
  });

  // Project-isolated generated artifacts read
  app.get('/api/studio/projects/:projectId/web-ai/artifacts', (req: Request, res: Response) => {
    const ctx = requireProject(req, res, 'projects:read');
    if (!ctx) return;
    const current = readJsonSafe<PersistedProjectWebAiState>(ctx.filePath);
    res.status(200).json({
      ok: true,
      projectId: ctx.projectId,
      artifacts: current?.artifacts ?? [],
    });
  });

  // Project-isolated generated artifacts save (runs server-side static security scan & redacts secrets)
  app.post('/api/studio/projects/:projectId/web-ai/artifacts', jsonParser, rejectUnsafeKeys, (req: Request, res: Response) => {
    const ctx = requireProject(req, res, 'projects:write');
    if (!ctx) return;
    const body = (req.body ?? {}) as {
      id?: unknown;
      name?: unknown;
      version?: unknown;
      target?: unknown;
      files?: unknown;
    };
    const id = typeof body.id === 'string' ? body.id.trim() : '';
    const name = typeof body.name === 'string' ? body.name.trim().slice(0, 120) : '';
    const version = typeof body.version === 'string' ? body.version.trim().slice(0, 32) : '0.1.0';
    const target = typeof body.target === 'string' ? body.target.trim().slice(0, 48) : 'independent-plugin';
    if (!SAFE_PROJECT_ID_RE.test(id) || !name || !Array.isArray(body.files) || body.files.length === 0) {
      res.status(400).json({ code: 'INVALID_ARTIFACT', error: 'Valid "id", "name", and non-empty "files" are required.' });
      return;
    }
    const rawFiles = body.files
      .slice(0, 20)
      .filter((f): f is { path: string; content: string } => Boolean(f && typeof f === 'object' && typeof (f as { path?: unknown }).path === 'string' && typeof (f as { content?: unknown }).content === 'string'));
    const hasUnsafePath = rawFiles.some((f) => {
      const p = f.path.trim();
      return (
        !p ||
        p.includes('\0') ||
        p.includes('\\') ||
        p.startsWith('/') ||
        /^[a-zA-Z]:/.test(p) ||
        p.split('/').includes('..')
      );
    });
    if (hasUnsafePath) {
      res.status(400).json({ code: 'INVALID_FILE_PATH', error: 'Artifact file paths must be relative without traversal or backslashes.' });
      return;
    }
    const sanitizedFiles = rawFiles.map((f) => ({
      path: f.path.trim().slice(0, 180),
      content: redactSecrets(f.content.slice(0, 64_000)).text,
    }));
    if (sanitizedFiles.length === 0) {
      res.status(400).json({ code: 'INVALID_FILES', error: 'No valid artifact files provided.' });
      return;
    }
    const findings = sanitizedFiles.flatMap((f) => scanCodeSecurity(f.content, f.path));
    const criticalCount = findings.filter((f) => f.severity === 'critical').length;
    const saved: PersistedProjectArtifact = {
      id,
      name,
      version,
      target,
      validationStatus: criticalCount > 0 ? 'failed' : findings.length > 0 ? 'warning' : 'verified',
      files: sanitizedFiles,
      criticalFindingsCount: criticalCount,
      savedAt: new Date().toISOString(),
    };
    const current = readJsonSafe<PersistedProjectWebAiState>(ctx.filePath) ?? {
      projectId: ctx.projectId,
      notes: [],
      artifacts: [],
      audits: [],
      updatedAt: saved.savedAt,
    };
    const list = (current.artifacts ?? []).filter((a) => a.id !== saved.id);
    list.unshift(saved);
    current.artifacts = list.slice(0, 50);
    current.audits.unshift({
      id: `aud-${crypto.randomBytes(6).toString('hex')}`,
      actorId: ctx.actorId,
      action: 'artifact.save',
      detail: `Saved artifact "${saved.id}" v${saved.version} (${saved.validationStatus}, critical=${criticalCount}).`,
      timestamp: saved.savedAt,
    });
    current.audits = current.audits.slice(0, 200);
    current.updatedAt = saved.savedAt;
    writeJsonAtomic(ctx.filePath, current);
    res.status(201).json({ ok: true, artifact: saved, findings });
  });

  // Project-isolated deterministic inference endpoint (with secret redaction)
  app.post('/api/studio/projects/:projectId/web-ai/infer', jsonParser, rejectUnsafeKeys, async (req: Request, res: Response) => {
    const ctx = requireProject(req, res, 'projects:read');
    if (!ctx) return;
    const body = (req.body ?? {}) as { prompt?: unknown; taskKind?: unknown; modelId?: unknown };
    const prompt = typeof body.prompt === 'string' ? body.prompt.trim().slice(0, 20_000) : '';
    if (!prompt) {
      res.status(400).json({ code: 'INVALID_PROMPT', error: 'Non-empty "prompt" is required.' });
      return;
    }
    const result = await modelEngine.runDeterministicInference(
      {
        projectId: ctx.projectId,
        prompt,
        taskKind: typeof body.taskKind === 'string' ? (body.taskKind as 'general') : 'general',
        ...(typeof body.modelId === 'string' ? { modelId: body.modelId } : {}),
      },
      {
        redact: true,
        ecosystemSummary: `Reuse Engine: ${registry.recommendReuse(prompt, ctx.projectId).decision}`,
      }
    );
    res.status(200).json({ ok: true, result });
  });

  // Project-isolated security scan endpoint
  app.post('/api/studio/projects/:projectId/web-ai/scan', jsonParser, rejectUnsafeKeys, (req: Request, res: Response) => {
    const ctx = requireProject(req, res, 'projects:read');
    if (!ctx) return;
    const body = (req.body ?? {}) as { source?: unknown; location?: unknown };
    const source = typeof body.source === 'string' ? body.source : '';
    const location = typeof body.location === 'string' ? body.location.slice(0, 160) : 'input.ts';
    const findings = scanCodeSecurity(source, location);
    res.status(200).json({
      ok: true,
      projectId: ctx.projectId,
      findings,
      criticalCount: findings.filter((f) => f.severity === 'critical').length,
      scannedAt: new Date().toISOString(),
    });
  });

  // Project-isolated reuse recommendation endpoint
  app.post('/api/studio/projects/:projectId/web-ai/reuse', jsonParser, rejectUnsafeKeys, (req: Request, res: Response) => {
    const ctx = requireProject(req, res, 'projects:read');
    if (!ctx) return;
    const body = (req.body ?? {}) as { query?: unknown };
    const query = typeof body.query === 'string' ? body.query.trim().slice(0, 500) : '';
    if (!query) {
      res.status(400).json({ code: 'INVALID_QUERY', error: 'Non-empty "query" is required.' });
      return;
    }
    const recommendation = registry.recommendReuse(query, ctx.projectId);
    res.status(200).json({ ok: true, recommendation });
  });

  const purgeProjectData = (projectId: string): boolean => {
    const filePath = resolveProjectFile(projectId);
    if (!filePath || !fs.existsSync(filePath)) return false;
    try {
      fs.unlinkSync(filePath);
      return true;
    } catch {
      return false;
    }
  };

  return {
    routes: [
      'GET /api/studio/web-ai/hardware',
      'GET /api/studio/web-ai/compute/diagnostics',
      'POST /api/studio/web-ai/compute/benchmark',
      'GET /api/studio/web-ai/registry',
      'POST /api/studio/web-ai/models/probe-local',
      'GET /api/studio/projects/:projectId/web-ai/state',
      'POST /api/studio/projects/:projectId/web-ai/knowledge',
      'DELETE /api/studio/projects/:projectId/web-ai/knowledge/:entryId',
      'GET /api/studio/projects/:projectId/web-ai/artifacts',
      'POST /api/studio/projects/:projectId/web-ai/artifacts',
      'POST /api/studio/projects/:projectId/web-ai/infer',
      'POST /api/studio/projects/:projectId/web-ai/scan',
      'POST /api/studio/projects/:projectId/web-ai/reuse',
    ],
    purgeProjectData,
  };
}
