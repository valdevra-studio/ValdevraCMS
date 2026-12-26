import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import { afterEach, describe, expect, it } from 'vitest';
import { validateExternalPlugin } from '@cmsvaldevra/sdk';
import {
  createValdevraComputeEngine,
  ValdevraComputeError,
} from '@/src/valdevra/compute';
import {
  valdevraWebAiPlugin,
  WEB_AI_LOGICAL_MODULES,
  WEB_AI_PLUGIN_ID,
  WebAiController,
} from '@/src/plugins/valdevra-web-ai';
import {
  countTokens,
  redactSecrets,
  tokenizeText,
  WebAiModelEngine,
} from '@/src/plugins/valdevra-web-ai/core/aiEngine';
import { EcosystemRegistryManager, scanCodeSecurity } from '@/src/plugins/valdevra-web-ai/core/ecosystemRegistry';
import { cloneModulesCatalog } from '@/src/plugins/valdevra-web-ai/core/modulesCatalog';
import { WEB_AI_DEFAULTS } from '@/src/plugins/valdevra-web-ai/settings';
import {
  mountWebAiRoutes,
  validateLoopbackEndpointUrl,
} from '@/src/server/webAiRoutes';
import type { StudioAuthService } from '@/src/server/studioAuth';

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir && fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe('Valdevra Web AI Master Plugin & SDK Compliance', () => {
  it('passes official @cmsvaldevra/sdk validateExternalPlugin validation', () => {
    const report = validateExternalPlugin(valdevraWebAiPlugin);
    expect(report.valid).toBe(true);
    expect(report.errors).toEqual([]);
    expect(valdevraWebAiPlugin.manifest.id).toBe(WEB_AI_PLUGIN_ID);
  });

  it('declares all 45 unique logical modules across Groups A–F with valid internal dependencies', () => {
    expect(WEB_AI_LOGICAL_MODULES.length).toBe(45);
    const ids = new Set(WEB_AI_LOGICAL_MODULES.map((m) => m.id));
    expect(ids.size).toBe(45);
    for (const mod of WEB_AI_LOGICAL_MODULES) {
      for (const dep of mod.dependencies) {
        expect(ids.has(dep)).toBe(true);
      }
      expect(mod.publicContract.length).toBeGreaterThan(0);
      expect(mod.responsibility.length).toBeGreaterThan(0);
    }
  });

  it('isolates optional module errors via boundary without crashing controller', () => {
    const ctrl = new WebAiController(null, () => WEB_AI_DEFAULTS);
    const fallbackResult = ctrl.runWithModuleBoundary(
      'web-ai-accessibility',
      () => {
        throw new Error('simulated module crash');
      },
      'safe-fallback'
    );
    expect(fallbackResult).toBe('safe-fallback');
    const snap = ctrl.getSnapshot();
    const broken = snap.modules.find((m) => m.id === 'web-ai-accessibility');
    expect(broken?.status).toBe('error');
    expect(broken?.lastError).toContain('simulated module crash');
    expect(snap.modules.find((m) => m.id === 'web-ai-core')?.status).toBe('active');
  });
});

describe('Valdevra Compute Engine (Independent, CPU-First, Zero WebGPU)', () => {
  it('explicitly prohibits WebGPU backend execution and registration', async () => {
    const engine = createValdevraComputeEngine();
    const caps = engine.getCapabilities();
    expect(caps.webgpuSupported).toBe(false);
    expect(caps.webgpuFallbackAllowed).toBe(false);
    expect(caps.cpuAvailable).toBe(true);
    expect(caps.activeBackend).toBe('cpu-native');

    expect(() =>
      engine.registerBackend({
        id: 'webgpu',
        description: 'Attempted WebGPU',
        status: 'available',
        honestNote: 'should throw',
        execute: async () => undefined as never,
      })
    ).toThrow(ValdevraComputeError);

    expect(() =>
      engine.submit({
        name: 'illegal-webgpu',
        backend: 'webgpu',
        input: 1,
        run: (x) => x,
      })
    ).toThrow(ValdevraComputeError);
  });

  it('executes CPU tasks, pipelines, and measurable CPU benchmark while enforcing memory limits', async () => {
    const engine = createValdevraComputeEngine({
      memoryLimitBytes: 2 * 1024 * 1024, // 2 MiB
      maxConcurrency: 2,
    });

    const pipe = await engine.runPipeline(
      'math-pipeline',
      2,
      [
        { id: 's1', name: 'double', run: (x) => x * 2 },
        { id: 's2', name: 'add-ten', run: (x) => x + 10 },
      ],
      { owner: 'unit-test' }
    );
    expect(pipe.state).toBe('completed');
    expect(pipe.output).toBe(14);

    // Exceeding soft memory budget fails cleanly
    const over = await engine.submit({
      name: 'too-big',
      estimatedMemoryBytes: 8 * 1024 * 1024,
      input: null,
      run: () => 'never',
    });
    expect(over.state).toBe('failed');
    expect(over.error).toContain('memory limit exceeded');

    // Cancellation works cleanly
    const ac = new AbortController();
    ac.abort();
    const cancelled = await engine.submit({
      name: 'pre-cancelled',
      signal: ac.signal,
      input: null,
      run: () => 'never',
    });
    expect(cancelled.state).toBe('cancelled');

    const bench = await engine.runCpuBenchmark({ matrixSize: 24, iterations: 2, owner: 'test' });
    expect(bench.backend).toBe('cpu-native');
    expect(bench.operationsExecuted).toBe(2 * 24 * 24 * 24 * 2);
    expect(bench.durationMs).toBeGreaterThanOrEqual(0);
    expect(bench.mflops).toBeGreaterThan(0);
  });
});

describe('AI / LLM Engine, Secret Redaction & Training Consent Guard', () => {
  it('tokenizes text, redacts secrets, and blocks catalog-spec fake loading', async () => {
    expect(tokenizeText('ValdevraCMS TypeScript 2026').length).toBeGreaterThan(0);
    expect(countTokens('')).toBe(0);

    const leaked = 'Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.abcdef12345 and sk-1234567890abcdefghijklmnop';
    const red = redactSecrets(leaked);
    expect(red.redactedCount).toBeGreaterThanOrEqual(2);
    expect(red.text).not.toContain('sk-1234567890');
    expect(red.text).not.toContain('eyJhbGciOiJIUzI1NiJ9');

    const engine = new WebAiModelEngine();
    expect(() => engine.loadModel('spec-qwen2.5-coder-7b-q4')).toThrow(/catalog specification only/i);

    const verified = await engine.verifyModelIntegrity('valdevra-web-planner-v1');
    expect(verified.checksumVerified).toBe(true);
    expect(verified.checksumSha256).toBeTruthy();

    const result = await engine.runDeterministicInference({
      projectId: 'proj-alpha',
      prompt: `Review api_key=SUPERSECRETTOKEN12345 for security`,
      taskKind: 'security',
    });
    expect(result.redactedSecretsCount).toBeGreaterThanOrEqual(1);
    expect(result.text).not.toContain('SUPERSECRETTOKEN12345');
    expect(result.executionMode).toBe('deterministic-local');
  });

  it('blocks private project source code from training datasets without explicit consent', () => {
    const engine = new WebAiModelEngine();
    const blockedDs = engine.registerDataset(
      {
        name: 'Private App Repo',
        source: 'project-code',
        license: 'Proprietary',
        projectId: 'proj-a',
        trainingConsent: false,
        recordCount: 10,
        tokenEstimate: 5000,
      },
      false
    );
    expect(blockedDs.status).toBe('blocked-no-consent');
    expect(blockedDs.trainingConsent).toBe(false);

    const blockedJob = engine.createTrainingJob({
      name: 'Unauthorized Finetune',
      method: 'lora',
      baseModelId: 'spec-qwen2.5-coder-7b-q4',
      datasetId: blockedDs.id,
      versionTag: 'v0.1',
    });
    expect(blockedJob.status).toBe('blocked');
  });
});

describe('Three-Level Registry, Reuse Engine & 12-Step Component Generator', () => {
  it('separates owned vs external references, isolates projects, and blocks external publication', () => {
    const registry = new EcosystemRegistryManager(cloneModulesCatalog());
    const master = registry.getMasterRegistry();
    expect(master.some((m) => m.ownership === 'owned')).toBe(true);
    expect(master.some((m) => m.ownership === 'external-reference')).toBe(true);

    // Cannot publish external reference plugins owned by someone else
    expect(() => registry.requestGlobalPublication('valdevra-ai-software-engineering')).toThrow(/external/i);

    // Project isolation
    registry.installIntoProject('proj-one', 'valdevra-seo-pro');
    expect(registry.getProjectRegistry('proj-one').some((r) => r.id === 'valdevra-seo-pro')).toBe(true);
    expect(registry.getProjectRegistry('proj-two').some((r) => r.id === 'valdevra-seo-pro')).toBe(false);

    // Reuse decisions
    expect(registry.recommendReuse('seo meta tags opengraph', 'proj-one').decision).toBe('CONFIGURE');
    expect(registry.recommendReuse('database migration postgres', 'proj-two').decision).toBe('REUSE');
    expect(registry.recommendReuse('connect adapter for commerce checkout', 'proj-two').decision).toBe('ADAPT');
    expect(registry.recommendReuse('quantum blockchain hologram widget', 'proj-two').decision).toBe('CREATE');
  });

  it('generates validated components and flags eval/WebGPU/secrets in security scan', () => {
    const registry = new EcosystemRegistryManager(cloneModulesCatalog());
    const clean = registry.generateComponent({
      name: 'Valdevra Audit Reporter',
      description: 'Standalone audit report exporter.',
      target: 'independent-plugin',
    });
    expect(clean.steps.length).toBe(12);
    expect(clean.validationStatus).toBe('verified');
    expect(clean.registeredInMaster).toBe(true);

    const reqPub = registry.requestGlobalPublication(clean.id);
    expect(reqPub.publicationStatus).toBe('requested');
    const published = registry.approveAndPublish(clean.id);
    expect(published.publicationStatus).toBe('published');
    expect(registry.getGlobalRegistry().some((g) => g.id === clean.id)).toBe(true);

    const bad = scanCodeSecurity(
      'const x = eval("1"); navigator.gpu.requestAdapter(); const k = "sk-1234567890abcdefghijklmnop";',
      'bad.ts'
    );
    expect(bad.some((f) => f.category === 'eval')).toBe(true);
    expect(bad.some((f) => f.category === 'secret')).toBe(true);
    expect(bad.some((f) => f.message.includes('WebGPU'))).toBe(true);
  });
});

describe('Engineering Intelligence & 12-Step Workflows', () => {
  it('enforces approval gates, conflict detection, cancellation, and rollback', () => {
    const ctrl = new WebAiController(null, () => ({ ...WEB_AI_DEFAULTS, requireApprovalForWrites: true }));
    ctrl.setContext('project', 'proj-wf');

    const analysis = ctrl.analyzeProject();
    expect(analysis.projectId).toBe('proj-wf');
    expect(analysis.implementationOrder.length).toBeGreaterThan(0);

    const wf1 = ctrl.startWorkflow('Build invoice export plugin');
    expect(wf1.status).toBe('awaiting-approval');
    expect(wf1.steps.length).toBe(12);

    const wf2 = ctrl.startWorkflow('Modify invoice API contract');
    expect(wf2.conflictsDetected.length).toBeGreaterThan(0);

    const approved = ctrl.approveWorkflow(wf1.id);
    expect(approved.status).toBe('completed');
    expect(ctrl.rollbackWorkflow(wf1.id).status).toBe('rolled-back');

    const cancelled = ctrl.cancelWorkflow(wf2.id);
    expect(cancelled.status).toBe('cancelled');
  });

  it('runs self-test diagnostics, live evaluation suite, and secret-redacted error diagnosis', async () => {
    const ctrl = new WebAiController(null, () => WEB_AI_DEFAULTS);
    ctrl.setContext('project', 'proj-diag');

    const selfTests = await ctrl.runSelfTestDiagnostics();
    expect(selfTests.length).toBe(6);
    expect(selfTests.every((t) => t.status === 'verified')).toBe(true);
    expect(ctrl.getLastSelfTestResults().length).toBe(6);

    const evalRecord = await ctrl.runLiveEvaluationSuite();
    expect(evalRecord.status).toBe('verified');
    expect(evalRecord.score).toBe(100);
    expect(ctrl.getSnapshot().evaluations.some((e) => e.id === evalRecord.id)).toBe(true);

    const authDiag = ctrl.diagnoseError('HTTP 401 Unauthorized Bearer eyJhbGciOiJIUzI1NiJ9.secret');
    expect(authDiag.category).toBe('auth');
    expect(authDiag.verifiedFixed).toBe(false);
    expect(authDiag.redactedSecretsCount).toBeGreaterThanOrEqual(1);
    expect(authDiag.redactedInput).not.toContain('eyJhbGciOiJIUzI1NiJ9');

    expect(ctrl.diagnoseError('WebGPU navigator.gpu unavailable').category).toBe('webgpu-policy');
    expect(ctrl.diagnoseError('Compute memory limit exceeded').category).toBe('compute-memory');
    expect(ctrl.diagnoseError('Blocked non-loopback SSRF host').category).toBe('network-ssrf');
    expect(ctrl.diagnoseError('PostgreSQL relation does not exist').category).toBe('database');
    expect(ctrl.diagnoseError('TS2345 type is not assignable').category).toBe('typescript-contract');
  });

  it('enforces loopback-only local model profiles, live runtime tuning, and safe component removal', () => {
    const ctrl = new WebAiController(null, () => WEB_AI_DEFAULTS);
    ctrl.setContext('project', 'proj-ops');

    // Accepts valid loopback profile
    const localProfile = ctrl.registerLocalModelProfile({
      id: 'local-ollama-coder',
      name: 'Local Ollama Coder',
      kind: 'local-loopback-ollama',
      endpointUrl: 'http://127.0.0.1:11434/',
      contextWindowTokens: 8192,
      estimatedRamMb: 4096,
    });
    expect(localProfile.endpointUrl).toBe('http://127.0.0.1:11434');
    expect(ctrl.getSnapshot().models.some((m) => m.id === 'local-ollama-coder')).toBe(true);

    // Rejects non-loopback and embedded credentials
    expect(() =>
      ctrl.registerLocalModelProfile({
        id: 'bad-remote',
        name: 'Bad Remote',
        kind: 'local-loopback-openai',
        endpointUrl: 'https://evil.example.com/v1',
      })
    ).toThrow(/non-loopback/i);
    expect(() =>
      ctrl.registerLocalModelProfile({
        id: 'bad-creds',
        name: 'Bad Creds',
        kind: 'local-loopback-openai',
        endpointUrl: 'http://user:pass@127.0.0.1:8080/v1',
      })
    ).toThrow(/credentials/i);

    // Live runtime tuning
    expect(ctrl.setComputeConcurrency(4)).toBe(4);
    expect(ctrl.setComputeMemoryLimitMb(256)).toBe(256);
    const updated = ctrl.updateRuntimeOverrides({ maxContextTokens: 8192, requireApprovalForWrites: false });
    expect(updated.maxContextTokens).toBe(8192);
    expect(updated.requireApprovalForWrites).toBe(false);
    expect(ctrl.getEffectiveSettings().cpuMaxConcurrency).toBe(4);
    const reset = ctrl.resetRuntimeOverrides();
    expect(reset.cpuMaxConcurrency).toBe(WEB_AI_DEFAULTS.cpuMaxConcurrency);
    expect(reset.memoryBudgetMb).toBe(WEB_AI_DEFAULTS.memoryBudgetMb);
    expect(reset.requireApprovalForWrites).toBe(WEB_AI_DEFAULTS.requireApprovalForWrites);

    // Install & remove component cleanly while protecting valdevra-web-ai itself
    ctrl.installComponent('valdevra-seo-pro');
    expect(ctrl.getSnapshot().projectRegistry.some((r) => r.id === 'valdevra-seo-pro')).toBe(true);
    ctrl.removeComponent('valdevra-seo-pro');
    expect(ctrl.getSnapshot().projectRegistry.some((r) => r.id === 'valdevra-seo-pro')).toBe(false);

    expect(ctrl.getSnapshot().projectRegistry.some((r) => r.id === 'valdevra-web-ai')).toBe(true);
    ctrl.removeComponent('valdevra-web-ai');
    expect(ctrl.getSnapshot().projectRegistry.some((r) => r.id === 'valdevra-web-ai')).toBe(true);

    // Knowledge deletion + audit export / traceable clear
    const note = ctrl.addKnowledge({ title: 'API Convention', kind: 'api', content: 'Always enforce 401 before 404.' });
    expect(ctrl.getSnapshot().knowledge.entries.some((e) => e.id === note.id)).toBe(true);
    expect(ctrl.removeKnowledge(note.id)).toBe(true);
    expect(ctrl.removeKnowledge('missing-id')).toBe(false);
    expect(ctrl.getSnapshot().knowledge.entries.some((e) => e.id === note.id)).toBe(false);

    const exported = JSON.parse(ctrl.exportAuditLogJson()) as { entries: Array<{ action: string }> };
    expect(exported.entries.some((e) => e.action === 'knowledge.remove')).toBe(true);
    ctrl.clearAuditLog();
    const afterClear = ctrl.getSnapshot().audits;
    expect(afterClear.length).toBe(1);
    expect(afterClear[0]?.action).toBe('audit.cleared');

    // Security findings clear for re-verification
    ctrl.scanSnippet('eval("x")', 'check.ts');
    expect(ctrl.getSnapshot().securityFindings.length).toBeGreaterThanOrEqual(1);
    ctrl.clearSecurityFindings();
    expect(ctrl.getSnapshot().securityFindings.length).toBe(0);
  });

  it('continues inference sessions across turns and supports deleting sessions', async () => {
    const ctrl = new WebAiController(null, () => WEB_AI_DEFAULTS);
    ctrl.setContext('project', 'proj-sess');

    const r1 = await ctrl.infer({ prompt: 'Design database table schema', taskKind: 'database' });
    const r2 = await ctrl.infer({
      sessionId: r1.sessionId,
      prompt: 'Now add API validation rules',
      taskKind: 'api',
    });
    expect(r2.sessionId).toBe(r1.sessionId);
    const sessions = ctrl.getSnapshot().sessions;
    expect(sessions.length).toBe(1);
    expect(sessions[0]?.messages.length).toBe(4);
    expect(sessions[0]?.usedContextTokens).toBeGreaterThan(0);

    expect(ctrl.deleteSession(r1.sessionId)).toBe(true);
    expect(ctrl.deleteSession(r1.sessionId)).toBe(false);
    expect(ctrl.getSnapshot().sessions.length).toBe(0);

    // Server sync helpers refuse studio-global calls without throwing
    ctrl.setContext('studio');
    expect((await ctrl.syncKnowledgeFromServer()).ok).toBe(false);
    expect((await ctrl.saveKnowledgeToServer({ title: 'x', kind: 'note', content: 'y' })).ok).toBe(false);
    const sampleArt = ctrl.generateComponent({
      name: 'Sync Guard Test',
      description: 'Validates studio-scope guard on saveArtifactToServer.',
      target: 'independent-plugin',
    });
    expect((await ctrl.saveArtifactToServer(sampleArt)).ok).toBe(false);
  });
});

describe('Web AI Express Server Routes Security & Hardware Probe', () => {
  it('validates loopback-only local model endpoints against SSRF', () => {
    expect(validateLoopbackEndpointUrl('http://127.0.0.1:11434').ok).toBe(true);
    expect(validateLoopbackEndpointUrl('http://localhost:8080/v1').ok).toBe(true);
    expect(validateLoopbackEndpointUrl('http://169.254.169.254/latest/meta-data').ok).toBe(false);
    expect(validateLoopbackEndpointUrl('https://evil.example.com/v1').ok).toBe(false);
    expect(validateLoopbackEndpointUrl('http://user:pass@127.0.0.1:11434').ok).toBe(false);
    expect(validateLoopbackEndpointUrl('file:///etc/passwd').ok).toBe(false);
  });

  it('enforces 401 before 404, superadmin gate, no-WebGPU benchmark, prototype-pollution block, and project isolation', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'valdevra-web-ai-test-'));
    tempDirs.push(tmpDir);

    const app = express();
    const fakeAuth = {
      resolveRequestActor: (req: express.Request) => {
        const hdr = req.headers['x-test-actor'];
        if (hdr === 'admin') return { id: 'u-admin', role: 'superadmin', isSuperAdmin: true };
        if (hdr === 'editor') return { id: 'u-editor', role: 'editor', isSuperAdmin: false };
        return null;
      },
    } as unknown as StudioAuthService;

    const existingProjects = new Set(['proj-a']);
    mountWebAiRoutes(app, {
      dataDir: tmpDir,
      authService: fakeAuth,
      projectExists: (id) => existingProjects.has(id),
      authorizeProjectPermission: (_req, res, projectId) => {
        if (projectId === 'proj-a') return { ok: true, actorId: 'u-editor' };
        res.status(403).json({ error: 'Forbidden' });
        return { ok: false };
      },
    });

    const server = await new Promise<http.Server>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    const addr = server.address() as { port: number };
    const base = `http://127.0.0.1:${addr.port}`;

    try {
      // 401 before 404 for unauthenticated request to non-existent project
      const unauth = await fetch(`${base}/api/studio/projects/does-not-exist/web-ai/state`);
      expect(unauth.status).toBe(401);

      // Authenticated non-existent project -> 404
      const missing = await fetch(`${base}/api/studio/projects/does-not-exist/web-ai/state`, {
        headers: { 'x-test-actor': 'editor' },
      });
      expect(missing.status).toBe(404);

      // Real server hardware probe
      const hw = await fetch(`${base}/api/studio/web-ai/hardware`, {
        headers: { 'x-test-actor': 'editor' },
      });
      expect(hw.status).toBe(200);
      const hwJson = (await hw.json()) as { webgpuSupported: boolean; activeBackend: string; hardware: Array<{ logicalCores: number }> };
      expect(hwJson.webgpuSupported).toBe(false);
      expect(hwJson.activeBackend).toBe('cpu-native');
      expect(hwJson.hardware[0].logicalCores).toBeGreaterThanOrEqual(1);

      // Non-superadmin cannot run global benchmark -> 403
      const benchForbidden = await fetch(`${base}/api/studio/web-ai/compute/benchmark`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-test-actor': 'editor' },
        body: JSON.stringify({ matrixSize: 16, iterations: 1 }),
      });
      expect(benchForbidden.status).toBe(403);

      // WebGPU benchmark rejected -> 400
      const benchWebGpu = await fetch(`${base}/api/studio/web-ai/compute/benchmark`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-test-actor': 'admin' },
        body: JSON.stringify({ backend: 'webgpu' }),
      });
      expect(benchWebGpu.status).toBe(400);

      // Real CPU benchmark succeeds -> 200
      const benchOk = await fetch(`${base}/api/studio/web-ai/compute/benchmark`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-test-actor': 'admin' },
        body: JSON.stringify({ matrixSize: 16, iterations: 2 }),
      });
      expect(benchOk.status).toBe(200);

      // Prototype-pollution payload rejected -> 400
      const protoBad = await fetch(`${base}/api/studio/projects/proj-a/web-ai/knowledge`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-test-actor': 'editor' },
        body: '{"title":"x","content":"y","__proto__":{"polluted":true}}',
      });
      expect(protoBad.status).toBe(400);

      // SSRF non-loopback probe rejected -> 400
      const ssrfBad = await fetch(`${base}/api/studio/web-ai/models/probe-local`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-test-actor': 'admin' },
        body: JSON.stringify({ endpointUrl: 'http://169.254.169.254' }),
      });
      expect(ssrfBad.status).toBe(400);

      // Project knowledge persistence redacts secrets and forces trainingConsent: false
      const knowSave = await fetch(`${base}/api/studio/projects/proj-a/web-ai/knowledge`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-test-actor': 'editor' },
        body: JSON.stringify({
          title: 'API Rule',
          kind: 'api',
          content: 'Never commit sk-1234567890abcdefghijklmnop',
        }),
      });
      expect(knowSave.status).toBe(201);
      const savedJson = (await knowSave.json()) as {
        redactedSecretsCount: number;
        entry: { id: string; content: string; trainingConsent: boolean };
      };
      expect(savedJson.redactedSecretsCount).toBe(1);
      expect(savedJson.entry.trainingConsent).toBe(false);
      expect(savedJson.entry.content).not.toContain('sk-1234567890');

      // Knowledge deletion works and returns 404 on repeat
      const knowDel = await fetch(`${base}/api/studio/projects/proj-a/web-ai/knowledge/${savedJson.entry.id}`, {
        method: 'DELETE',
        headers: { 'x-test-actor': 'editor' },
      });
      expect(knowDel.status).toBe(200);
      const knowDelAgain = await fetch(`${base}/api/studio/projects/proj-a/web-ai/knowledge/${savedJson.entry.id}`, {
        method: 'DELETE',
        headers: { 'x-test-actor': 'editor' },
      });
      expect(knowDelAgain.status).toBe(404);

      // Artifacts persistence runs security scan + secret redaction + project isolation
      const artUnauth = await fetch(`${base}/api/studio/projects/proj-a/web-ai/artifacts`);
      expect(artUnauth.status).toBe(401);

      const artSave = await fetch(`${base}/api/studio/projects/proj-a/web-ai/artifacts`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-test-actor': 'editor' },
        body: JSON.stringify({
          id: 'valdevra-bad-art',
          name: 'Bad Artifact',
          version: '0.1.0',
          target: 'independent-plugin',
          files: [
            { path: 'index.ts', content: 'eval("1"); const key = "sk-1234567890abcdefghijklmnop";' },
          ],
        }),
      });
      expect(artSave.status).toBe(201);
      const artJson = (await artSave.json()) as {
        artifact: { id: string; validationStatus: string; criticalFindingsCount: number; files: Array<{ content: string }> };
      };
      expect(artJson.artifact.validationStatus).toBe('failed');
      expect(artJson.artifact.criticalFindingsCount).toBeGreaterThanOrEqual(1);
      expect(artJson.artifact.files[0]?.content).not.toContain('sk-1234567890');

      const artList = await fetch(`${base}/api/studio/projects/proj-a/web-ai/artifacts`, {
        headers: { 'x-test-actor': 'editor' },
      });
      expect(artList.status).toBe(200);
      const artListJson = (await artList.json()) as { artifacts: Array<{ id: string }> };
      expect(artListJson.artifacts.some((a) => a.id === 'valdevra-bad-art')).toBe(true);

      // Unsafe artifact file paths rejected cleanly with 400 INVALID_FILE_PATH
      const artBadPath = await fetch(`${base}/api/studio/projects/proj-a/web-ai/artifacts`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-test-actor': 'editor' },
        body: JSON.stringify({
          id: 'valdevra-traversal-art',
          name: 'Traversal Artifact',
          version: '0.1.0',
          target: 'independent-plugin',
          files: [{ path: '../escape/index.ts', content: 'export const bad = true;' }],
        }),
      });
      expect(artBadPath.status).toBe(400);
      expect(((await artBadPath.json()) as { code: string }).code).toBe('INVALID_FILE_PATH');

      const artWinPath = await fetch(`${base}/api/studio/projects/proj-a/web-ai/artifacts`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-test-actor': 'editor' },
        body: JSON.stringify({
          id: 'valdevra-win-art',
          name: 'Backslash Artifact',
          version: '0.1.0',
          target: 'independent-plugin',
          files: [{ path: 'src\\escape.ts', content: 'export const bad = true;' }],
        }),
      });
      expect(artWinPath.status).toBe(400);
      expect(((await artWinPath.json()) as { code: string }).code).toBe('INVALID_FILE_PATH');
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
