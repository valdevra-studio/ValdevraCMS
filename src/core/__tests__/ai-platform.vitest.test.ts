import { describe, expect, it } from 'vitest';
import { validateExternalPlugin } from '@cmsvaldevra/sdk';
import { PLUGIN_CATALOG_DATABASE } from '@/src/catalog/pluginsCatalog';
import {
  AI_PLATFORM_MODULES,
  AI_PLATFORM_PLUGIN_ID,
  AiPlatformController,
  valdevraAiPlatformPlugin,
} from '@/src/plugins/valdevra-ai-agent-development-platform';
import {
  chunkDocumentText,
  computeExecutionMetrics,
  generateDeploymentManifest,
  runWorkflowExecution,
  safeEvaluateMath,
  searchKnowledgeBases,
  validateEvaluationRegex,
} from '@/src/plugins/valdevra-ai-agent-development-platform/core/runtimeEngine';
import {
  computeWorkflowTiers,
  parseAndValidateAgentImport,
  parseAndValidateWorkflowImport,
  validateWorkspaceProject,
  workflowHasCycle,
} from '@/src/plugins/valdevra-ai-agent-development-platform/core/ioValidation';
import { AiEventBus } from '@/src/plugins/valdevra-ai-agent-development-platform/core/eventBus';
import { AiModuleRegistry } from '@/src/plugins/valdevra-ai-agent-development-platform/core/moduleRegistry';
import { AiServiceContainer } from '@/src/plugins/valdevra-ai-agent-development-platform/core/serviceContainer';
import { aiPlatformSettingsDefaults } from '@/src/plugins/valdevra-ai-agent-development-platform/settings';
import { ValdevraKernel } from '../kernel';
import { createSeedState, MemoryDataAdapter } from '../storage/adapter';

async function createKernelWithAiPlatform() {
  const kernel = new ValdevraKernel({
    adapter: new MemoryDataAdapter(createSeedState()),
  });
  await kernel.boot({ safeMode: false });
  for (const entry of PLUGIN_CATALOG_DATABASE) {
    kernel.registerCatalogPlugin(entry);
  }
  return kernel;
}

describe('Valdevra AI Agent Development Platform master plugin', () => {
  it('registers exactly one AI platform master plugin and keeps internal modules internal', () => {
    const aiMatches = PLUGIN_CATALOG_DATABASE.filter(
      (entry) =>
        entry.id === AI_PLATFORM_PLUGIN_ID ||
        entry.plugin.manifest.name.includes('Valdevra AI Agent Development Platform')
    );
    expect(aiMatches).toHaveLength(1);
    expect(aiMatches[0]?.id).toBe('valdevra-ai-agent-development-platform');
    expect(aiMatches[0]?.plugin.manifest.name).toBe('Valdevra AI Agent Development Platform');

    const catalogIdSet = new Set(PLUGIN_CATALOG_DATABASE.map((e) => e.id));
    for (const mod of AI_PLATFORM_MODULES) {
      expect(
        catalogIdSet.has(mod.manifest.id),
        `Internal module "${mod.manifest.id}" must not be registered as an independent CMS plugin`
      ).toBe(false);
    }

    const contract = validateExternalPlugin(valdevraAiPlatformPlugin);
    expect(contract.valid, contract.errors.join(', ')).toBe(true);
  });

  it('ships installed and enabled by default in seed state and boots active with catalog registration', async () => {
    const seed = createSeedState();
    expect(seed.enabledPlugins).toContain(AI_PLATFORM_PLUGIN_ID);
    expect(seed.installedPlugins).toContain(AI_PLATFORM_PLUGIN_ID);
    expect(seed.userPluginLibrary?.['user-superadmin']).toContain(AI_PLATFORM_PLUGIN_ID);

    const kernel = new ValdevraKernel({ adapter: new MemoryDataAdapter(seed) });
    for (const entry of PLUGIN_CATALOG_DATABASE) {
      kernel.registerCatalogPlugin(entry);
    }
    await kernel.boot({ safeMode: false });

    const snap = kernel.getSnapshot();
    expect(snap.enabledPlugins).toContain(AI_PLATFORM_PLUGIN_ID);
    expect(snap.adminMenuItems.some((m) => m.path === '/admin/ai-platform')).toBe(true);
    expect(snap.adminRoutes.some((r) => r.path === '/admin/ai-platform')).toBe(true);
    expect(kernel.getRegisteredService<AiPlatformController>('ai-platform:core')).toBeDefined();
  });

  it('activates cleanly inside ValdevraKernel and exposes its core service', async () => {
    const kernel = await createKernelWithAiPlatform();
    const ok = await kernel.activatePlugin(AI_PLATFORM_PLUGIN_ID);
    expect(ok).toBe(true);
    expect(kernel.getSnapshot().enabledPlugins).toContain(AI_PLATFORM_PLUGIN_ID);

    const controller = kernel.getRegisteredService<AiPlatformController>('ai-platform:core');
    expect(controller).toBeDefined();
    expect(controller?.moduleRegistry.listDefinitions()).toHaveLength(25);

    // All mandatory core modules are active
    for (const mandatoryId of ['agent-core', 'agent-runtime', 'agent-storage', 'agent-security']) {
      expect(controller?.moduleRegistry.isActive(mandatoryId)).toBe(true);
    }

    // Honest health status for browser/computer automation in non-attached environments
    const browserHealth = await controller!.runModuleHealthCheck('browser-automation');
    expect(browserHealth.status).toBe('degraded');
    const desktopHealth = await controller!.runModuleHealthCheck('computer-automation');
    expect(desktopHealth.status).toBe('degraded');

    // Mandatory core module cannot be deactivated
    const lockRes = await controller!.deactivateModule('agent-core');
    expect(lockRes.ok).toBe(false);

    // Dependency guard blocks disabling tool-hub while dependents are active
    const blocked = await controller!.deactivateModule('tool-hub', false);
    expect(blocked.ok).toBe(false);
    expect(blocked.blockedByDependents?.length).toBeGreaterThan(0);

    // Persist config across cascade deactivation & reactivation
    controller!.updateModuleConfig('knowledge', { defaultChunkSize: 640 });
    const cascaded = await controller!.deactivateModule('tool-hub', true);
    expect(cascaded.ok).toBe(true);
    expect(controller!.moduleRegistry.isActive('tool-hub')).toBe(false);

    const reactivated = await controller!.activateModule('workflow-studio', true);
    expect(reactivated.ok).toBe(true);
    expect(controller!.moduleRegistry.isActive('tool-hub')).toBe(true);
    expect(controller!.moduleRegistry.isActive('workflow-studio')).toBe(true);
    expect(controller!.moduleRegistry.getState('knowledge')?.config.defaultChunkSize).toBe(640);

    await kernel.deactivatePlugin(AI_PLATFORM_PLUGIN_ID);
    expect(kernel.getSnapshot().enabledPlugins).not.toContain(AI_PLATFORM_PLUGIN_ID);
  });

  it('executes real native tools, agents, multi-agent teams, workflows, RAG, evaluations, and secret guards', async () => {
    // Safe math evaluator (no eval)
    expect(safeEvaluateMath('(12 + 8) * 3 - 5')).toBe(55);
    expect(() => safeEvaluateMath('process.exit(1)')).toThrow();
    expect(() => safeEvaluateMath('10 / 0')).toThrow(/zero/i);

    // Local knowledge chunking & citation retrieval
    const chunks = chunkDocumentText(
      'doc_1',
      'Architecture Spec',
      'Valdevra AI uses zero mandatory runtime dependencies and protects secret API keys.',
      200,
      40
    );
    expect(chunks.length).toBeGreaterThan(0);
    const hits = searchKnowledgeBases(
      [
        {
          id: 'kb_test',
          name: 'Test KB',
          description: 'desc',
          chunkSize: 200,
          chunkOverlap: 40,
          documents: [],
          chunks,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      ],
      'zero runtime dependencies'
    );
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0]?.documentTitle).toBe('Architecture Spec');

    const kernel = await createKernelWithAiPlatform();
    await kernel.activatePlugin(AI_PLATFORM_PLUGIN_ID);
    const controller = kernel.getRegisteredService<AiPlatformController>('ai-platform:core')!;

    // Raw secret blocked in provider envSecretRef
    const secretAttempt = controller.updateProvider('prov_openai', { envSecretRef: 'sk-1234567890abcdef' });
    expect(secretAttempt.ok).toBe(false);

    // Valid env var name accepted
    const envAttempt = controller.updateProvider('prov_openai', { envSecretRef: 'OPENAI_API_KEY', enabled: true });
    expect(envAttempt.ok).toBe(true);

    // Execute real starter agent
    const run = await controller.executeAgent('agent_cms_researcher', 'master plugin');
    expect(run.state).toBe('completed');
    expect(run.output).toContain('Master Plugin Architecture');

    // Execute real starter multi-agent team
    const teamRun = await controller.executeTeam('team_editorial_ops', 'master plugin');
    expect(teamRun.state).toBe('completed');
    expect(teamRun.steps).toHaveLength(2);

    // Execute real evaluation suite
    const evalRes = await controller.runEvaluation('eval_native_math');
    expect(evalRes.total).toBe(3);
    expect(evalRes.passed).toBe(3);
    expect(evalRes.scorePercent).toBe(100);

    // Emergency stop blocks execution cleanly
    await controller.updatePlatformSettings({ ...aiPlatformSettingsDefaults, emergencyStop: true });
    const stoppedRun = await controller.executeAgent('agent_cms_researcher', 'blocked');
    expect(stoppedRun.state).toBe('cancelled');

    // Cycle detection in workflow DAG
    const cyclicRun = await runWorkflowExecution({
      workflow: {
        id: 'wf_cycle',
        name: 'Cycle',
        description: 'test cycle',
        version: 1,
        status: 'draft',
        nodes: [
          { id: 'a', type: 'input', label: 'A', config: {}, x: 0, y: 0 },
          { id: 'b', type: 'output', label: 'B', config: {}, x: 100, y: 0 },
        ],
        edges: [
          { id: 'e1', from: 'a', to: 'b' },
          { id: 'e2', from: 'b', to: 'a' },
        ],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      input: 'hello',
      agents: [],
      tools: [],
      knowledgeBases: [],
      emergencyStop: false,
      requireApprovalForExternal: true,
      deps: {
        searchCmsContent: async () => [],
        getCmsStats: async () => ({ contentTypes: 0, totalEntries: 0, byType: {} }),
        getKnowledgeBases: () => [],
      },
    });
    expect(cyclicRun.state).toBe('failed');
    expect(cyclicRun.error).toMatch(/cycle/i);
  });

  it('supports planning, approvals, custom tool/KB/eval/deployment CRUD, and secret-safe backup import', async () => {
    const kernel = await createKernelWithAiPlatform();
    await kernel.activatePlugin(AI_PLATFORM_PLUGIN_ID);
    const controller = kernel.getRegisteredService<AiPlatformController>('ai-platform:core')!;

    // Planning Engine CRUD
    const plan = controller.createPlan('Audit published content');
    expect(plan.tasks.length).toBeGreaterThanOrEqual(4);
    controller.addPlanTask(plan.id, 'Verify sitemap');
    controller.updatePlanTask(plan.id, plan.tasks[1]!.id, { status: 'completed' });
    expect(controller.getSnapshot().plans[0]?.tasks).toHaveLength(plan.tasks.length + 1);
    controller.deletePlan(plan.id);
    expect(controller.getSnapshot().plans).toHaveLength(0);

    // Approvals queue
    const apr = controller.requestApproval({
      title: 'Allow browser policy',
      targetType: 'tool',
      targetId: 'browser-automation',
      summary: 'Policy test',
    });
    expect(apr.status).toBe('pending');
    controller.resolveApproval(apr.id, 'approved');
    expect(controller.getSnapshot().approvals[0]?.status).toBe('approved');

    // Custom tool CRUD (builtin protected)
    expect(controller.deleteTool('math.evaluate').ok).toBe(false);
    const customTool = controller.saveTool({
      id: 'custom.echo',
      name: 'Echo',
      description: 'Echoes input',
      category: 'custom',
      kind: 'custom-template',
      parameters: [{ name: 'input', type: 'string', required: false, description: 'text' }],
      permissions: [],
      timeoutMs: 2000,
      retryCount: 0,
      requireApproval: false,
      templateOutput: 'ECHO:{{input}}',
      enabled: true,
    });
    expect(controller.deleteTool(customTool.id).ok).toBe(true);

    // Snapshot export & secret-blocking import
    const exported = controller.exportWorkspaceSnapshot();
    expect(controller.importWorkspaceSnapshot(exported).ok).toBe(true);
    const poisoned = JSON.stringify({
      schemaVersion: 1,
      state: {
        providers: [
          {
            id: 'prov_openai',
            name: 'OpenAI',
            type: 'openai',
            baseUrl: 'https://api.openai.com/v1',
            envSecretRef: 'sk-rawsecretkey12345',
            models: [],
            capabilities: ['chat'],
            status: 'unconfigured',
            enabled: false,
          },
        ],
      },
    });
    expect(controller.importWorkspaceSnapshot(poisoned).ok).toBe(false);
    expect(
      controller.importWorkspaceSnapshot('{"schemaVersion":1,"__proto__":{"admin":true},"state":{}}').ok
    ).toBe(false);
    expect(
      controller.importWorkspaceSnapshot('{"schemaVersion":1,"state":{"agents":[{"constructor":{"prototype":{}}}]}}').ok
    ).toBe(false);

    // Project file CRUD
    const proj = controller.createProject('Test Bundle', 'Bundle desc');
    controller.addProjectFile(proj.id, 'src/helper.ts', 'typescript', 'export const x = 1;');
    expect(controller.getSnapshot().projects.find((p) => p.id === proj.id)?.files).toHaveLength(2);
    controller.deleteProjectFile(proj.id, 'src/helper.ts');
    expect(controller.getSnapshot().projects.find((p) => p.id === proj.id)?.files).toHaveLength(1);
    controller.deleteProject(proj.id);

    // Deployment CRUD
    controller.saveDeployment({
      name: 'Edge Test',
      environment: 'serverless',
      targetAgentOrWorkflowId: 'agent_cms_researcher',
      endpointHint: '/api/ai',
      status: 'configured',
      version: '1.0.0',
    });
    const dep = controller.getSnapshot().deployments.find((d) => d.name === 'Edge Test');
    expect(dep).toBeDefined();
    controller.markDeploymentExported(dep!.id);
    expect(controller.getSnapshot().deployments.find((d) => d.id === dep!.id)?.status).toBe('exported');
    controller.deleteDeployment(dep!.id);
  });

  it('activates full transitive dependency closure and strictly validates module config updates', async () => {
    const events = new AiEventBus();
    const services = new AiServiceContainer();
    const registry = new AiModuleRegistry(events, services, () => {});
    registry.registerAll(AI_PLATFORM_MODULES);
    registry.hydrate(undefined);

    // Without autoEnableDependencies, missing deps are reported cleanly
    const blocked = await registry.activate('workflow-studio', { autoEnableDependencies: false });
    expect(blocked.ok).toBe(false);
    expect(blocked.missingDependencies?.length).toBeGreaterThan(0);

    // With autoEnableDependencies, transitive chain activates from cold registry
    const activated = await registry.activate('workflow-studio', { autoEnableDependencies: true });
    expect(activated.ok).toBe(true);
    for (const id of ['agent-core', 'agent-storage', 'agent-security', 'agent-runtime', 'tool-hub', 'workflow-studio']) {
      expect(registry.isActive(id), `Expected ${id} to be active after transitive activation`).toBe(true);
    }

    // Strict config validation rejects wrong types and non-finite numbers, accepts valid values
    const before = registry.getState('knowledge')!.config.defaultChunkSize;
    expect(
      registry.updateConfig('knowledge', { defaultChunkSize: 'not-a-number' as unknown as number })?.config.defaultChunkSize
    ).toBe(before);
    expect(
      registry.updateConfig('knowledge', { defaultChunkSize: Number.NaN })?.config.defaultChunkSize
    ).toBe(before);
    expect(registry.getState('knowledge')!.config.defaultChunkSize).toBe(before);

    expect(registry.updateConfig('knowledge', { defaultChunkSize: 512 })?.config.defaultChunkSize).toBe(512);
    expect(registry.getState('knowledge')!.config.defaultChunkSize).toBe(512);

    expect(
      registry.updateConfig('marketplace', { requireVerifiedTemplates: 'yes' as unknown as boolean })?.config.requireVerifiedTemplates
    ).toBe(true);
    expect(
      registry.updateConfig('marketplace', { requireVerifiedTemplates: false })?.config.requireVerifiedTemplates
    ).toBe(false);
    expect(registry.getState('marketplace')!.config.requireVerifiedTemplates).toBe(false);
  });

  it('enforces supervisor & sequential orchestration, approval gates, condition branching, and maxNodesPerRun', async () => {
    const kernel = await createKernelWithAiPlatform();
    await kernel.activatePlugin(AI_PLATFORM_PLUGIN_ID);
    const controller = kernel.getRegisteredService<AiPlatformController>('ai-platform:core')!;

    // Supervisor orchestration: plan -> specialists -> synthesize
    const supTeam = controller.saveTeam({
      name: 'Supervisor Test Team',
      description: 'Validates supervisor flow',
      strategy: 'supervisor',
      supervisorAgentId: 'agent_cms_researcher',
      memberAgentIds: ['agent_cms_researcher', 'agent_data_validator'],
      maxDelegationDepth: 2,
      sharedMemory: true,
    });
    const supRun = await controller.executeTeam(supTeam.id, 'master plugin');
    expect(supRun.state).toBe('completed');
    expect(supRun.steps.some((s) => s.name.toLowerCase().includes('plan'))).toBe(true);
    expect(supRun.steps.some((s) => s.name.toLowerCase().includes('synth'))).toBe(true);
    expect(supRun.steps.length).toBe(3);

    // Sequential handoff chaining
    const seqTeam = controller.saveTeam({
      name: 'Sequential Chain Team',
      description: 'Validates sequential handoff',
      strategy: 'sequential',
      memberAgentIds: ['agent_cms_researcher', 'agent_data_validator'],
      maxDelegationDepth: 2,
      sharedMemory: true,
    });
    const seqRun = await controller.executeTeam(seqTeam.id, '12 + 30');
    expect(seqRun.state).toBe('completed');
    expect(seqRun.steps.length).toBe(2);
    expect(seqRun.steps[1]?.inputSummary).toContain('Previous');

    // Agent requireApproval gate queues approval and completes once preApproved
    const gatedAgent = controller.saveAgent({
      name: 'Gated Agent',
      slug: 'gated-agent',
      role: 'Compliance',
      goal: 'Wait for human approval before executing.',
      instructions: 'Wait for approval.',
      constraints: [],
      model: {
        providerId: 'prov_local',
        modelId: 'local-deterministic-v1',
        temperature: 0,
        maxTokens: 256,
      },
      toolIds: [],
      memoryScope: 'session',
      knowledgeBaseIds: [],
      inputSchema: '{}',
      outputSchema: '{}',
      tags: ['test'],
      status: 'published',
      requireApproval: true,
      timeoutMs: 5000,
      maxSteps: 4,
    });
    const approvalsBefore = controller.getSnapshot().approvals.length;
    const waitingRun = await controller.executeAgent(gatedAgent.id, 'run gated');
    expect(waitingRun.state).toBe('waiting');
    expect(controller.getSnapshot().approvals.length).toBe(approvalsBefore + 1);

    const approvedRun = await controller.executeAgent(gatedAgent.id, 'run gated', { preApproved: true });
    expect(approvedRun.state).toBe('completed');

    // Workflow approval node pauses in waiting state and completes with preApproved
    const approvalWf = controller.saveWorkflow({
      name: 'Approval Workflow',
      description: 'Pauses at approval node',
      status: 'active',
      nodes: [
        { id: 'in', type: 'input', label: 'Start', config: {}, x: 0, y: 0 },
        { id: 'apr', type: 'approval', label: 'Human Sign-off', config: {}, x: 180, y: 0 },
        { id: 'out', type: 'output', label: 'Finish', config: {}, x: 360, y: 0 },
      ],
      edges: [
        { id: 'e1', from: 'in', to: 'apr' },
        { id: 'e2', from: 'apr', to: 'out' },
      ],
    });
    const wfWaiting = await controller.executeWorkflow(approvalWf.id, 'deploy request');
    expect(wfWaiting.state).toBe('waiting');
    const wfApproved = await controller.executeWorkflow(approvalWf.id, 'deploy request', { preApproved: true });
    expect(wfApproved.state).toBe('completed');

    // Condition branch gating skips unmatched branch
    const branchWf = controller.saveWorkflow({
      name: 'Branch Workflow',
      description: 'Routes on contains condition',
      status: 'active',
      nodes: [
        { id: 'in', type: 'input', label: 'Start', config: {}, x: 0, y: 0 },
        { id: 'cond', type: 'condition', label: 'Check urgent', config: { contains: 'urgent' }, x: 160, y: 0 },
        { id: 'yes', type: 'output', label: 'Urgent Path', config: {}, x: 320, y: -40 },
        { id: 'no', type: 'output', label: 'Normal Path', config: {}, x: 320, y: 40 },
      ],
      edges: [
        { id: 'e1', from: 'in', to: 'cond' },
        { id: 'e2', from: 'cond', to: 'yes', condition: 'true' },
        { id: 'e3', from: 'cond', to: 'no', condition: 'false' },
      ],
    });
    const normalRun = await controller.executeWorkflow(branchWf.id, 'routine update');
    expect(normalRun.state).toBe('completed');
    expect(normalRun.steps.some((s) => s.name.includes('Normal Path') && s.status === 'completed')).toBe(true);
    expect(normalRun.steps.some((s) => s.name.includes('Urgent Path') && s.status === 'skipped')).toBe(true);

    // maxNodesPerRun enforcement
    controller.updateModuleConfig('workflow-studio', { maxNodesPerRun: 2 });
    const cappedRun = await controller.executeWorkflow(branchWf.id, 'urgent item');
    expect(cappedRun.state).toBe('failed');
    expect(cappedRun.error).toMatch(/limit/i);
    controller.updateModuleConfig('workflow-studio', { maxNodesPerRun: 50 });

    // Module-inactive runtime guards
    await controller.deactivateModule('workflow-studio', true);
    const wfBlocked = await controller.executeWorkflow(branchWf.id, 'blocked');
    expect(wfBlocked.state).toBe('cancelled');
    expect(wfBlocked.error).toMatch(/workflow-studio/i);

    await controller.deactivateModule('multi-agent', true);
    const teamBlocked = await controller.executeTeam(seqTeam.id, 'blocked');
    expect(teamBlocked.state).toBe('cancelled');
    expect(teamBlocked.error).toMatch(/multi-agent/i);
  });

  it('rejects raw secrets in MCP/A2A & snapshots, enforces marketplace verification, and renders deployment manifests', async () => {
    const kernel = await createKernelWithAiPlatform();
    await kernel.activatePlugin(AI_PLATFORM_PLUGIN_ID);
    const controller = kernel.getRegisteredService<AiPlatformController>('ai-platform:core')!;

    // Raw secret rejected in MCP server authEnvRef
    const badMcp = controller.saveMcpServer({
      name: 'Unsafe MCP',
      transport: 'streamable-http',
      endpointOrCommand: 'https://mcp.example.com',
      authEnvRef: 'sk-1234567890abcdef1234',
      status: 'configured',
      declaredTools: ['search'],
    });
    expect(badMcp.ok).toBe(false);
    expect(controller.getSnapshot().auditEvents.some((a) => a.action === 'security:secret-blocked')).toBe(true);

    // Valid env ref accepted in MCP and A2A
    const okMcp = controller.saveMcpServer({
      name: 'Safe MCP',
      transport: 'streamable-http',
      endpointOrCommand: 'https://mcp.example.com',
      authEnvRef: 'MCP_API_TOKEN',
      status: 'configured',
      declaredTools: ['search'],
    });
    expect(okMcp.ok).toBe(true);

    const badA2a = controller.saveA2aPeer({
      name: 'Unsafe Peer',
      agentCardUrl: 'https://peer.example.com/.well-known/agent.json',
      authEnvRef: 'ghp_1234567890abcdefghijklmno',
      capabilities: ['research'],
      status: 'configured',
    });
    expect(badA2a.ok).toBe(false);

    // Malformed snapshot & raw secrets in mcpServers/a2aPeers rejected
    expect(
      controller.importWorkspaceSnapshot(JSON.stringify({ schemaVersion: 1, state: { agents: 'bad' } })).ok
    ).toBe(false);
    expect(
      controller.importWorkspaceSnapshot(
        JSON.stringify({
          schemaVersion: 1,
          state: {
            mcpServers: [
              {
                id: 'm1',
                name: 'Leak',
                transport: 'streamable-http',
                endpointOrCommand: 'https://x.test',
                authEnvRef: 'sk-leaksecret1234567890',
                status: 'configured',
                declaredTools: [],
                createdAt: new Date().toISOString(),
              },
            ],
          },
        })
      ).ok
    ).toBe(false);

    // Marketplace verification policy enforced
    const snapshotWithUnverified = JSON.parse(controller.exportWorkspaceSnapshot());
    snapshotWithUnverified.state.marketplace.push({
      id: 'mkt_unverified_test',
      name: 'Unverified Pack',
      kind: 'agent-template',
      version: '0.1.0',
      author: 'External',
      description: 'Test unverified template',
      permissions: [],
      verified: false,
      installed: false,
    });
    expect(controller.importWorkspaceSnapshot(JSON.stringify(snapshotWithUnverified)).ok).toBe(true);

    controller.updateModuleConfig('marketplace', { requireVerifiedTemplates: true });
    const blockedInstall = controller.installMarketplaceTemplate('mkt_unverified_test');
    expect(blockedInstall.ok).toBe(false);

    controller.updateModuleConfig('marketplace', { requireVerifiedTemplates: false });
    const allowedInstall = controller.installMarketplaceTemplate('mkt_unverified_test');
    expect(allowedInstall.ok).toBe(true);

    // Production deployment manifests
    const baseTarget = {
      id: 'dep_test',
      name: 'Agent API',
      targetAgentOrWorkflowId: 'agent_cms_researcher',
      endpointHint: '/api/ai/agent',
      status: 'configured' as const,
      version: '1.0.0',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const dockerOut = generateDeploymentManifest({ ...baseTarget, environment: 'docker' });
    expect(dockerOut).toContain('HEALTHCHECK');
    expect(dockerOut).toContain('USER node');

    const k8sOut = generateDeploymentManifest({ ...baseTarget, environment: 'kubernetes' });
    expect(k8sOut).toContain('apiVersion: apps/v1');

    const nodeOut = generateDeploymentManifest({ ...baseTarget, environment: 'nodejs' });
    expect(nodeOut).toContain('express');

    const serverlessOut = generateDeploymentManifest({ ...baseTarget, environment: 'serverless' });
    expect(serverlessOut).toContain('secretsRef');
  });

  it('provides configurable settings on all 25 internal modules and enforces select option allowlists', async () => {
    const kernel = await createKernelWithAiPlatform();
    await kernel.activatePlugin(AI_PLATFORM_PLUGIN_ID);
    const controller = kernel.getRegisteredService<AiPlatformController>('ai-platform:core')!;

    for (const def of AI_PLATFORM_MODULES) {
      const m = def.manifest;
      expect(m.configSchema.length, `Module "${m.id}" should expose settings`).toBeGreaterThan(0);
      for (const field of m.configSchema) {
        expect(m.defaultConfig[field.key], `Missing default for "${m.id}.${field.key}"`).toBe(field.defaultValue);
        if (field.type === 'select') {
          expect(field.options?.length ?? 0, `Select field "${m.id}.${field.key}" needs options`).toBeGreaterThan(0);
          expect(field.options).toContain(String(field.defaultValue));
        }
      }
    }

    // Reject invalid select option, accept valid option
    const invalidSelect = controller.updateModuleConfig('deployment', { defaultTargetEnvironment: 'ftp-invalid' });
    expect(invalidSelect?.config.defaultTargetEnvironment).toBe('docker');

    const validSelect = controller.updateModuleConfig('deployment', { defaultTargetEnvironment: 'kubernetes' });
    expect(validSelect?.config.defaultTargetEnvironment).toBe('kubernetes');

    const mcpSelect = controller.updateModuleConfig('mcp', { defaultTransport: 'sse' });
    expect(mcpSelect?.config.defaultTransport).toBe('sse');
  });

  it('strictly validates workflow and agent JSON imports and blocks unsafe payloads', () => {
    // Valid workflow import
    const validWf = parseAndValidateWorkflowImport(
      JSON.stringify({
        name: 'Editorial QA Pipeline',
        description: 'Checks draft copy',
        status: 'active',
        nodes: [
          { id: 'in', type: 'input', label: 'Start', config: {}, x: 0, y: 0 },
          { id: 'tx', type: 'transform', label: 'Trim', config: { mode: 'trim', retries: 2, strict: true }, x: 160, y: 0 },
          { id: 'out', type: 'output', label: 'Done', config: {}, x: 320, y: 0 },
        ],
        edges: [
          { id: 'e1', from: 'in', to: 'tx' },
          { id: 'e2', from: 'tx', to: 'out', condition: 'true' },
        ],
      })
    );
    expect(validWf.ok).toBe(true);
    if (validWf.ok) {
      expect(validWf.data.nodes).toHaveLength(3);
      expect(validWf.data.edges).toHaveLength(2);
      expect(workflowHasCycle(validWf.data.nodes, validWf.data.edges)).toBe(false);
    }

    // Reject prototype pollution, cycle, self-loop, unknown node, invalid type, embedded secret in config
    expect(parseAndValidateWorkflowImport('{"name":"X","__proto__":{"polluted":true},"nodes":[],"edges":[]}').ok).toBe(false);
    expect(
      parseAndValidateWorkflowImport(
        JSON.stringify({
          name: 'Cyclic',
          nodes: [
            { id: 'a', type: 'input', label: 'A' },
            { id: 'b', type: 'output', label: 'B' },
          ],
          edges: [
            { from: 'a', to: 'b' },
            { from: 'b', to: 'a' },
          ],
        })
      ).ok
    ).toBe(false);
    expect(
      parseAndValidateWorkflowImport(
        JSON.stringify({
          name: 'SelfLoop',
          nodes: [{ id: 'a', type: 'input', label: 'A' }],
          edges: [{ from: 'a', to: 'a' }],
        })
      ).ok
    ).toBe(false);
    expect(
      parseAndValidateWorkflowImport(
        JSON.stringify({
          name: 'BadType',
          nodes: [{ id: 'a', type: 'shell-exec', label: 'Bad' }],
          edges: [],
        })
      ).ok
    ).toBe(false);
    expect(
      parseAndValidateWorkflowImport(
        JSON.stringify({
          name: 'SecretCfg',
          nodes: [{ id: 'a', type: 'tool', label: 'T', config: { token: 'sk-proj1234567890abcdef' } }],
          edges: [],
        })
      ).ok
    ).toBe(false);

    // Valid agent import with unknown provider/tool/KB warnings
    const validAgent = parseAndValidateAgentImport(
      JSON.stringify({
        name: 'Release Reviewer',
        role: 'QA',
        goal: 'Review release notes accurately.',
        instructions: 'Check changelog formatting and clarity.',
        constraints: ['Never fabricate metrics.'],
        model: { providerId: 'unknown-provider', modelId: 'gpt-4.1-mini', temperature: 0.3, maxTokens: 2048 },
        toolIds: ['cms.content.stats', 'missing.tool'],
        knowledgeBaseIds: ['kb_missing'],
        memoryScope: 'session',
        status: 'draft',
        requireApproval: true,
        timeoutMs: 15000,
        maxSteps: 6,
        tags: ['release', 'qa'],
      }),
      {
        validProviderIds: new Set(['native-runtime', 'prov_openai']),
        validToolIds: new Set(['cms.content.stats']),
        validKbIds: new Set(['kb_docs']),
      }
    );
    expect(validAgent.ok).toBe(true);
    if (validAgent.ok) {
      expect(validAgent.data.slug).toBe('release-reviewer');
      expect(validAgent.data.model.providerId).toBe('native-runtime');
      expect(validAgent.data.toolIds).toEqual(['cms.content.stats']);
      expect(validAgent.data.knowledgeBaseIds).toEqual([]);
      expect(validAgent.warnings).toHaveLength(3);
    }

    // Reject raw secret in agent instructions, prototype key, bad modelId, out-of-range temperature
    expect(
      parseAndValidateAgentImport(
        JSON.stringify({ name: 'Leak', instructions: 'Use key sk-live1234567890abcdef' })
      ).ok
    ).toBe(false);
    expect(
      parseAndValidateAgentImport('{"name":"Bad","constructor":{"prototype":{}}}').ok
    ).toBe(false);
    expect(
      parseAndValidateAgentImport(
        JSON.stringify({ name: 'BadModel', model: { modelId: 'bad model;rm -rf' } })
      ).ok
    ).toBe(false);
    expect(
      parseAndValidateAgentImport(
        JSON.stringify({ name: 'Hot', model: { temperature: 5 } })
      ).ok
    ).toBe(false);
  });

  it('computes acyclic topological dependency tiers across all 25 internal modules and validates workspace projects', () => {
    const registry = new AiModuleRegistry(new AiEventBus(), new AiServiceContainer(), () => {});
    registry.registerAll(AI_PLATFORM_MODULES);

    const tiers = registry.computeDependencyTiers();
    expect(tiers.length).toBeGreaterThanOrEqual(2);
    const tierByModule = new Map<string, number>();
    tiers.forEach((ids, tierIndex) => {
      for (const id of ids) {
        tierByModule.set(id, tierIndex);
      }
    });
    expect(tierByModule.size).toBe(25);
    for (const mod of AI_PLATFORM_MODULES) {
      const modTier = tierByModule.get(mod.manifest.id)!;
      for (const dep of mod.manifest.dependencies) {
        expect(tierByModule.get(dep)!).toBeLessThan(modTier);
      }
    }

    const cleanReport = validateWorkspaceProject([
      { path: 'agent.json', language: 'json', content: '{"name":"ok"}' },
      { path: 'src/index.ts', language: 'typescript', content: 'export const version = "1.0.0";' },
    ]);
    expect(cleanReport.valid).toBe(true);
    expect(cleanReport.issues).toHaveLength(0);

    const badReport = validateWorkspaceProject([
      { path: '../escape.ts', language: 'typescript', content: 'const fn = new Function("return 1");' },
      { path: 'secrets.json', language: 'json', content: '{"key":"sk-live1234567890abcdef"}' },
      { path: 'broken.json', language: 'json', content: '{bad' },
      { path: 'empty.ts', language: 'typescript', content: '   ' },
    ]);
    expect(badReport.valid).toBe(false);
    expect(badReport.issues.some((i) => i.path === '../escape.ts' && i.severity === 'error')).toBe(true);
    expect(badReport.issues.some((i) => i.path === 'secrets.json' && i.severity === 'error')).toBe(true);
    expect(badReport.issues.some((i) => i.path === 'broken.json' && i.severity === 'error')).toBe(true);
    expect(badReport.issues.some((i) => i.path === 'empty.ts' && i.severity === 'warning')).toBe(true);
  });

  it('computes p50/p95 execution metrics and blocks invalid or backtracking evaluation regex patterns', () => {
    expect(validateEvaluationRegex('').ok).toBe(false);
    expect(validateEvaluationRegex('[unclosed').ok).toBe(false);
    expect(validateEvaluationRegex('(a+)+$').ok).toBe(false);
    expect(validateEvaluationRegex('a'.repeat(180)).ok).toBe(false);
    const valid = validateEvaluationRegex('^status:\\s+ok$');
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.regex.test('Status: OK')).toBe(true);
    }

    const emptyMetrics = computeExecutionMetrics([]);
    expect(emptyMetrics.total).toBe(0);
    expect(emptyMetrics.p95LatencyMs).toBe(0);

    const now = new Date().toISOString();
    const base = {
      correlationId: 'corr-1',
      input: '',
      startedAt: now,
      steps: [],
      stateHistory: [],
      tokensUsed: 0,
      estimatedCostUsd: 0,
      providerMode: 'native-tools' as const,
    };
    const metrics = computeExecutionMetrics([
      { ...base, id: '1', traceId: 't1', targetType: 'agent', targetId: 'a1', targetName: 'Alpha', state: 'completed', durationMs: 100 },
      { ...base, id: '2', traceId: 't2', targetType: 'agent', targetId: 'a1', targetName: 'Alpha', state: 'completed', durationMs: 200 },
      { ...base, id: '3', traceId: 't3', targetType: 'agent', targetId: 'a1', targetName: 'Alpha', state: 'failed', durationMs: 500 },
      { ...base, id: '4', traceId: 't4', targetType: 'workflow', targetId: 'w1', targetName: 'Beta', state: 'waiting', durationMs: 40 },
    ]);
    expect(metrics.total).toBe(4);
    expect(metrics.completed).toBe(2);
    expect(metrics.failed).toBe(1);
    expect(metrics.waiting).toBe(1);
    expect(metrics.successRatePercent).toBe(50);
    expect(metrics.avgLatencyMs).toBe(210);
    expect(metrics.p50LatencyMs).toBe(100);
    expect(metrics.p95LatencyMs).toBe(500);
    expect(metrics.maxLatencyMs).toBe(500);
    expect(metrics.byTarget[0]?.name).toBe('Alpha');
    expect(metrics.byTarget[0]?.failed).toBe(1);
    expect(metrics.byTarget[0]?.p95LatencyMs).toBe(500);
  });

  it('computes branching workflow DAG tiers, flags unreachable nodes and cycles, and updates memory entries inline', async () => {
    const branchingLayout = computeWorkflowTiers(
      [
        { id: 'in', type: 'input', label: 'Start', config: {}, x: 0, y: 0 },
        { id: 'cond', type: 'condition', label: 'Branch', config: {}, x: 100, y: 0 },
        { id: 'yes', type: 'transform', label: 'Yes', config: {}, x: 200, y: 0 },
        { id: 'no', type: 'transform', label: 'No', config: {}, x: 200, y: 80 },
        { id: 'orphan', type: 'output', label: 'Orphan', config: {}, x: 200, y: 160 },
      ],
      [
        { from: 'in', to: 'cond' },
        { from: 'cond', to: 'yes' },
        { from: 'cond', to: 'no' },
      ]
    );
    expect(branchingLayout.hasCycle).toBe(false);
    expect(branchingLayout.tiers[0]).toContain('in');
    expect(branchingLayout.tiers[1]).toContain('cond');
    expect(branchingLayout.tiers[2]).toEqual(['yes', 'no']);
    expect(branchingLayout.unreachableIds).toEqual(['orphan']);

    const cyclicLayout = computeWorkflowTiers(
      [
        { id: 'a', type: 'transform', label: 'A', config: {}, x: 0, y: 0 },
        { id: 'b', type: 'transform', label: 'B', config: {}, x: 100, y: 0 },
      ],
      [
        { from: 'a', to: 'b' },
        { from: 'b', to: 'a' },
      ]
    );
    expect(cyclicLayout.hasCycle).toBe(true);

    const kernel = await createKernelWithAiPlatform();
    await kernel.activatePlugin(AI_PLATFORM_PLUGIN_ID);
    const controller = kernel.getRegisteredService<AiPlatformController>('ai-platform:core')!;
    const created = controller.addMemoryEntry({
      scope: 'semantic',
      namespace: 'ops',
      key: 'sla',
      value: '99.5%',
      tags: ['semantic'],
    });
    const updated = controller.updateMemoryEntry(created.id, { value: '99.95%' });
    expect(updated?.value).toBe('99.95%');
    expect(updated?.namespace).toBe('ops');
    expect(controller.updateMemoryEntry('missing-id', { value: 'x' })).toBeNull();
  });

  it('clears event bus history without dropping listeners, prunes deleted plan dependencies, and exports remote-worker manifests', async () => {
    const bus = new AiEventBus();
    const seen: string[] = [];
    bus.on('module:activated', (ev) => seen.push(ev.type));
    bus.emit('module:activated', 'test', { id: 'a' });
    expect(bus.getHistory()).toHaveLength(1);
    bus.clearHistory();
    expect(bus.getHistory()).toHaveLength(0);
    bus.emit('module:activated', 'test', { id: 'b' });
    expect(seen).toEqual(['module:activated', 'module:activated']);
    expect(bus.getHistory()).toHaveLength(1);

    const kernel = await createKernelWithAiPlatform();
    await kernel.activatePlugin(AI_PLATFORM_PLUGIN_ID);
    const controller = kernel.getRegisteredService<AiPlatformController>('ai-platform:core')!;

    const plan = controller.createPlan('Verify dependency pruning');
    const firstId = plan.tasks[0]!.id;
    const secondId = plan.tasks[1]!.id;
    expect(controller.getSnapshot().plans[0]?.tasks.find((t) => t.id === secondId)?.dependsOn).toContain(firstId);
    controller.deletePlanTask(plan.id, firstId);
    expect(controller.getSnapshot().plans[0]?.tasks.find((t) => t.id === secondId)?.dependsOn).not.toContain(firstId);

    const remoteManifest = generateDeploymentManifest({
      id: 'dep_remote',
      name: 'Remote Worker',
      environment: 'remote-worker',
      targetAgentOrWorkflowId: 'agent_cms_researcher',
      endpointHint: '/api/ai/remote-worker',
      status: 'configured',
      version: '1.2.0',
      createdAt: new Date().toISOString(),
    });
    expect(remoteManifest).toContain('remote-worker');
    expect(remoteManifest).toContain('1.2.0');
  });

  it('supports automation rule execution, artifact versioning/deletion, and workspace settings persistence', async () => {
    const kernel = await createKernelWithAiPlatform();
    await kernel.activatePlugin(AI_PLATFORM_PLUGIN_ID);
    const controller = kernel.getRegisteredService<AiPlatformController>('ai-platform:core')!;

    // Automation rule save, run, and delete
    controller.saveAutomation({
      name: 'Research Trigger',
      trigger: 'manual',
      scheduleOrEvent: 'manual',
      targetType: 'agent',
      targetId: 'agent_cms_researcher',
      inputPayload: 'master plugin',
      enabled: true,
    });
    const rule = controller.getSnapshot().automations.find((a) => a.name === 'Research Trigger');
    expect(rule).toBeDefined();
    const autoRun = await controller.runAutomationNow(rule!.id);
    expect(autoRun?.state).toBe('completed');
    expect(controller.getSnapshot().automations.find((a) => a.id === rule!.id)?.lastRunAt).toBeDefined();
    controller.deleteAutomation(rule!.id);
    expect(controller.getSnapshot().automations.some((a) => a.id === rule!.id)).toBe(false);

    // Artifact create, update, and delete
    const art = controller.saveArtifact({
      name: 'release-notes.md',
      kind: 'report',
      content: 'v1 content',
      mimeType: 'text/plain',
    });
    expect(art.sizeBytes).toBe('v1 content'.length);
    controller.updateArtifact(art.id, { content: 'v2 expanded content' });
    const updatedArt = controller.getSnapshot().artifacts.find((a) => a.id === art.id);
    expect(updatedArt?.version).toBeGreaterThanOrEqual(art.version);
    expect(updatedArt?.sizeBytes).toBe('v2 expanded content'.length);
    controller.deleteArtifact(art.id);
    expect(controller.getSnapshot().artifacts.some((a) => a.id === art.id)).toBe(false);

    // Platform settings update & emergency stop toggle
    await controller.updatePlatformSettings({
      ...aiPlatformSettingsDefaults,
      workspaceName: 'Production AI Ops',
      maxConcurrentExecutions: 8,
      emergencyStop: false,
    });
    const saved = controller.getPlatformSettings();
    expect(saved.workspaceName).toBe('Production AI Ops');
    expect(saved.maxConcurrentExecutions).toBe(8);
    expect(saved.emergencyStop).toBe(false);

    // Prototype-safe json.validate tool check
    const okJson = await controller.testTool('json.validate', { input: '{"ok":true}' });
    expect(okJson.ok).toBe(true);
    const badJson = await controller.testTool('json.validate', { input: '{"__proto__":{"polluted":true}}' });
    expect(badJson.ok).toBe(false);
    expect(badJson.error).toMatch(/forbidden|__proto__|unsafe/i);
  });
});


