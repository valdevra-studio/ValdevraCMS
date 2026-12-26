import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type Express, type Request, type Response } from 'express';
import type { StudioAuthService } from './studioAuth.ts';
import type { ProjectPermission } from '../../packages/cms/projects/src/types.ts';
import {
  runProjectTests,
  scanProjectSecurity,
} from '../plugins/valdevra-ai-software-engineering/core/engineeringEngine.ts';
import type { ProjectWorkspaceState } from '../plugins/valdevra-ai-software-engineering/core/contracts.ts';

const SAFE_PROJECT_ID_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,79}$/;
const ALLOWED_COMMANDS = new Set(['ls', 'files', 'test', 'scan', 'status']);

export interface AiEngineeringRoutesOptions {
  dataDir?: string;
  authService: StudioAuthService;
  projectExists: (projectId: string) => boolean;
  authorizeProjectPermission: (
    req: Request,
    res: Response,
    projectId: string,
    permission: ProjectPermission
  ) => { ok: true; actorId: string } | { ok: false };
  logger?: { info: (msg: string, meta?: Record<string, unknown>) => void; warn: (msg: string, meta?: Record<string, unknown>) => void };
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
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

const UNSAFE_JSON_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function hasUnsafeKey(value: unknown, depth = 0): boolean {
  if (depth > 12 || value === null || typeof value !== 'object') return false;
  if (Array.isArray(value)) return value.some((item) => hasUnsafeKey(item, depth + 1));
  for (const key of Object.keys(value as Record<string, unknown>)) {
    if (UNSAFE_JSON_KEYS.has(key)) return true;
    if (hasUnsafeKey((value as Record<string, unknown>)[key], depth + 1)) return true;
  }
  return false;
}

function isSafeWorkspaceFilePath(rawPath: string): boolean {
  if (!rawPath || rawPath.length > 260) return false;
  if (rawPath.includes('..') || rawPath.includes('\\') || rawPath.includes('\0')) return false;
  if (rawPath.startsWith('/') || /^[a-zA-Z]:/.test(rawPath)) return false;
  return true;
}

export function mountAiEngineeringRoutes(
  app: Express,
  options: AiEngineeringRoutesOptions
): { routes: string[]; purgeProjectData: (projectId: string) => boolean } {
  const rootDir = options.dataDir ?? path.resolve(process.cwd(), '.valdevra-data', 'ai-engineering');
  const builderFile = path.join(rootDir, 'builder-state.json');
  const projectsDir = path.join(rootDir, 'projects');
  const jsonParser = express.json({ limit: '2mb' });

  const resolveProjectFile = (rawProjectId: string): string | null => {
    const id = rawProjectId.trim();
    if (!SAFE_PROJECT_ID_RE.test(id) || id.includes('..')) return null;
    const base = path.resolve(projectsDir);
    const full = path.resolve(base, `${id}.json`);
    if (!full.startsWith(`${base}${path.sep}`)) return null;
    return full;
  };

  const requireAuthenticatedActor = (req: Request, res: Response) => {
    const actor = options.authService.resolveRequestActor(req);
    if (!actor) {
      res.status(401).json({
        code: 'AUTH_REQUIRED',
        error: 'Studio authentication required. Sign in to continue.',
      });
      return null;
    }
    return actor;
  };

  const requireStudioAdmin = (req: Request, res: Response): boolean => {
    const actor = requireAuthenticatedActor(req, res);
    if (!actor) return false;
    if (!actor.isSuperAdmin && actor.role !== 'superadmin') {
      res.status(403).json({
        code: 'FORBIDDEN',
        error: 'Studio superadmin role required for AI Engineering Builder operations.',
      });
      return false;
    }
    return true;
  };

  const requireProjectAccess = (
    req: Request,
    res: Response,
    permission: ProjectPermission
  ): { projectId: string; filePath: string } | null => {
    const rawId = typeof req.params.projectId === 'string' ? req.params.projectId : '';
    // Authenticate before validating project existence (401 before 404).
    const actor = requireAuthenticatedActor(req, res);
    if (!actor) return null;
    const filePath = resolveProjectFile(rawId);
    if (!filePath) {
      res.status(400).json({ error: 'Invalid project identifier.' });
      return null;
    }
    if (!options.projectExists(rawId)) {
      res.status(404).json({ error: `Project "${rawId}" was not found.` });
      return null;
    }
    const auth = options.authorizeProjectPermission(req, res, rawId, permission);
    if (!auth.ok) {
      return null;
    }
    return { projectId: rawId, filePath };
  };

  app.get('/api/ai-engineering/builder/state', (req: Request, res: Response) => {
    if (!requireStudioAdmin(req, res)) return;
    const state = readJsonSafe<Record<string, unknown>>(builderFile);
    res.status(200).json({ ok: true, state });
  });

  app.put('/api/ai-engineering/builder/state', jsonParser, (req: Request, res: Response) => {
    if (!requireStudioAdmin(req, res)) return;
    const body = req.body as { state?: unknown } | undefined;
    if (!body || typeof body.state !== 'object' || body.state === null || Array.isArray(body.state)) {
      res.status(400).json({ error: 'Request body must include a valid "state" object.' });
      return;
    }
    if (hasUnsafeKey(body.state)) {
      res.status(400).json({ code: 'UNSAFE_PAYLOAD', error: 'Rejected unsafe object key in JSON payload.' });
      return;
    }
    writeJsonAtomic(builderFile, body.state);
    res.status(200).json({ ok: true, savedAt: new Date().toISOString() });
  });

  app.get('/api/ai-engineering/projects/:projectId/workspace', (req: Request, res: Response) => {
    const ctx = requireProjectAccess(req, res, 'projects:read');
    if (!ctx) return;
    const workspace = readJsonSafe<ProjectWorkspaceState>(ctx.filePath);
    res.status(200).json({ ok: true, projectId: ctx.projectId, workspace });
  });

  app.put('/api/ai-engineering/projects/:projectId/workspace', jsonParser, (req: Request, res: Response) => {
    const ctx = requireProjectAccess(req, res, 'projects:write');
    if (!ctx) return;
    const body = req.body as { workspace?: ProjectWorkspaceState } | undefined;
    if (!body?.workspace || typeof body.workspace !== 'object' || !Array.isArray(body.workspace.files)) {
      res.status(400).json({ error: 'Valid "workspace" object with files array is required.' });
      return;
    }
    if (hasUnsafeKey(body.workspace)) {
      res.status(400).json({ code: 'UNSAFE_PAYLOAD', error: 'Rejected unsafe object key in JSON payload.' });
      return;
    }
    const sanitized: ProjectWorkspaceState = {
      ...body.workspace,
      projectId: ctx.projectId,
      files: body.workspace.files
        .filter((f) => f && typeof f.path === 'string' && isSafeWorkspaceFilePath(f.path) && typeof f.content === 'string')
        .slice(0, 200),
      updatedAt: new Date().toISOString(),
    };
    writeJsonAtomic(ctx.filePath, sanitized);
    res.status(200).json({ ok: true, projectId: ctx.projectId, fileCount: sanitized.files.length, savedAt: sanitized.updatedAt });
  });

  app.post('/api/ai-engineering/projects/:projectId/scan', jsonParser, (req: Request, res: Response) => {
    const ctx = requireProjectAccess(req, res, 'projects:read');
    if (!ctx) return;
    const body = req.body as { files?: ProjectWorkspaceState['files'] } | undefined;
    const ws = readJsonSafe<ProjectWorkspaceState>(ctx.filePath);
    const files = Array.isArray(body?.files) ? body.files : (ws?.files ?? []);
    const findings = scanProjectSecurity(files);
    res.status(200).json({
      ok: true,
      projectId: ctx.projectId,
      fileCount: files.length,
      findings,
      criticalCount: findings.filter((f) => f.severity === 'critical').length,
      scannedAt: new Date().toISOString(),
    });
  });

  app.post('/api/ai-engineering/projects/:projectId/safe-command', jsonParser, (req: Request, res: Response) => {
    const ctx = requireProjectAccess(req, res, 'projects:read');
    if (!ctx) return;
    const body = req.body as { command?: unknown } | undefined;
    const cmd = typeof body?.command === 'string' ? body.command.trim() : '';
    if (!ALLOWED_COMMANDS.has(cmd)) {
      res.status(403).json({
        ok: false,
        error: 'Command rejected by execution policy. Allowed commands: ls, files, test, scan, status.',
      });
      return;
    }
    const ws = readJsonSafe<ProjectWorkspaceState>(ctx.filePath);
    if (!ws) {
      res.status(200).json({ ok: true, command: cmd, output: 'Workspace is empty.' });
      return;
    }
    if (cmd === 'ls' || cmd === 'files') {
      res.status(200).json({ ok: true, command: cmd, output: ws.files.map((f) => f.path).join('\n') });
      return;
    }
    if (cmd === 'test') {
      const results = runProjectTests(ws);
      res.status(200).json({
        ok: results.every((r) => r.status === 'pass'),
        command: cmd,
        output: results.map((r) => `[${r.status.toUpperCase()}] ${r.suite}: ${r.detail}`).join('\n'),
        results,
      });
      return;
    }
    if (cmd === 'scan') {
      const findings = scanProjectSecurity(ws.files);
      res.status(200).json({
        ok: findings.filter((f) => f.severity === 'critical').length === 0,
        command: cmd,
        output: findings.length === 0 ? 'Security scan clean (0 findings).' : findings.map((f) => `${f.severity.toUpperCase()} ${f.filePath}:${f.line} ${f.message}`).join('\n'),
        findings,
      });
      return;
    }
    res.status(200).json({
      ok: true,
      command: cmd,
      output: `project=${ctx.projectId} branch=${ws.activeBranch} files=${ws.files.length} commits=${ws.commits.length}`,
    });
  });

  app.get('/api/ai-engineering/projects/:projectId/audit', (req: Request, res: Response) => {
    const ctx = requireProjectAccess(req, res, 'projects:read');
    if (!ctx) return;
    const ws = readJsonSafe<ProjectWorkspaceState>(ctx.filePath);
    res.status(200).json({
      ok: true,
      projectId: ctx.projectId,
      audits: ws?.audits ?? [],
    });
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
      'GET /api/ai-engineering/builder/state',
      'PUT /api/ai-engineering/builder/state',
      'GET /api/ai-engineering/projects/:projectId/workspace',
      'PUT /api/ai-engineering/projects/:projectId/workspace',
      'POST /api/ai-engineering/projects/:projectId/scan',
      'POST /api/ai-engineering/projects/:projectId/safe-command',
      'GET /api/ai-engineering/projects/:projectId/audit',
    ],
    purgeProjectData,
  };
}
