import type { WebAiLogicalModule } from './contracts';

const BASE_VERSION = '1.0.0';

function mod(
  order: number,
  group: WebAiLogicalModule['group'],
  id: string,
  name: string,
  responsibility: string,
  publicContract: string,
  dependencies: string[],
  permissions: string[],
  optional: boolean,
  extractionReadiness: WebAiLogicalModule['extractionReadiness']
): WebAiLogicalModule {
  return {
    id,
    order,
    group,
    name,
    version: BASE_VERSION,
    responsibility,
    publicContract,
    dependencies,
    permissions,
    optional,
    extractionReadiness,
    status: 'active',
  };
}

/**
 * Complete 45 logical modules catalog from the Valdevra Web AI specification (Part XI, Section 35).
 * Initially packaged inside `valdevra-web-ai` with independent public contracts, versions,
 * dependencies, permissions, and error boundaries for future extraction.
 */
export const WEB_AI_LOGICAL_MODULES: readonly WebAiLogicalModule[] = Object.freeze([
  // Group A — AI infrastructure (1–7)
  mod(1, 'A — AI infrastructure', 'web-ai-core', 'Web AI Core', 'Master plugin lifecycle, module orchestration, error boundaries, and service wiring.', 'web-ai:core', [], ['services:register', 'services:consume'], false, 'core-bound'),
  mod(2, 'A — AI infrastructure', 'web-ai-model-manager', 'Model Manager', 'Model registry, metadata, quantization info, SHA-256 verification, and load/unload.', 'WebAiModelEngine.models', ['web-ai-core'], ['storage:read', 'storage:write'], false, 'ready'),
  mod(3, 'A — AI infrastructure', 'web-ai-runtime', 'Inference Runtime', 'Deterministic local planner and loopback-only HTTP model execution with streaming.', 'WebAiModelEngine.infer', ['web-ai-model-manager', 'web-ai-compute-engine'], ['services:register'], false, 'ready'),
  mod(4, 'A — AI infrastructure', 'web-ai-model-router', 'Model Router', 'Task-aware model selection across deterministic, Ollama, and OpenAI-compatible profiles.', 'WebAiModelEngine.routeModel', ['web-ai-model-manager'], ['settings:read'], false, 'ready'),
  mod(5, 'A — AI infrastructure', 'web-ai-compute-engine', 'Compute Engine', 'Valdevra-owned CPU-first execution runtime with zero WebGPU policy.', 'web-ai:compute', [], ['services:register'], false, 'ready'),
  mod(6, 'A — AI infrastructure', 'web-ai-hardware-manager', 'Hardware Manager', 'Honest discovery of CPU cores, memory, platform, and unsupported GPU/NPU/WebGPU.', 'ValdevraComputeEngine.discoverHardware', ['web-ai-compute-engine'], ['hooks:read'], false, 'ready'),
  mod(7, 'A — AI infrastructure', 'web-ai-session-manager', 'Session Manager', 'Context-window token budgeting, KV-cache estimates, and isolated conversation sessions.', 'WebAiModelEngine.sessions', ['web-ai-core'], ['storage:read', 'storage:write'], false, 'ready'),

  // Group B — Web engineering intelligence (8–15)
  mod(8, 'B — Web engineering intelligence', 'web-ai-architect', 'Architecture Intelligence', 'Application architecture, module boundaries, dependency graphs, and implementation ordering.', 'EngineeringIntelligence.planArchitecture', ['web-ai-core', 'web-ai-project-understanding'], ['storage:read'], false, 'ready'),
  mod(9, 'B — Web engineering intelligence', 'web-ai-frontend', 'Frontend Specialist', 'React 19, TypeScript, HTML, CSS, responsive layout, forms, and state architecture.', 'SpecialistAgent(frontend)', ['web-ai-architect'], ['storage:read'], true, 'ready'),
  mod(10, 'B — Web engineering intelligence', 'web-ai-backend', 'Backend Specialist', 'Express service routes, auth-first middleware, validation, logging, and error handling.', 'SpecialistAgent(backend)', ['web-ai-architect'], ['storage:read'], true, 'ready'),
  mod(11, 'B — Web engineering intelligence', 'web-ai-database', 'Database Specialist', 'PostgreSQL and Firestore schema guidance, indexes, migrations, and security rules.', 'SpecialistAgent(database)', ['web-ai-architect'], ['services:consume'], true, 'adapter-needed'),
  mod(12, 'B — Web engineering intelligence', 'web-ai-api', 'API Specialist', 'REST/GraphQL contract design, versioning, authZ checks, and error semantics.', 'SpecialistAgent(api)', ['web-ai-architect'], ['storage:read'], true, 'ready'),
  mod(13, 'B — Web engineering intelligence', 'web-ai-fullstack', 'Full-Stack Coordinator', 'Coordinates frontend, backend, database, and API plans into one coherent build.', 'EngineeringIntelligence.planArchitecture', ['web-ai-frontend', 'web-ai-backend', 'web-ai-database', 'web-ai-api'], ['storage:read'], true, 'ready'),
  mod(14, 'B — Web engineering intelligence', 'web-ai-framework-specialist', 'Framework Specialist', 'Verified Valdevra.js, ValdevraCMS, and @cmsvaldevra/sdk conventions.', 'FrameworkKnowledgeAdapter', ['web-ai-core'], ['storage:read'], false, 'adapter-needed'),
  mod(15, 'B — Web engineering intelligence', 'web-ai-web-standards', 'Web Standards', 'Semantic HTML, HTTP semantics, CSP/security headers, and WCAG baseline rules.', 'WebStandardsChecker', ['web-ai-core'], ['hooks:read'], true, 'ready'),

  // Group C — Application generation (16–24)
  mod(16, 'C — Application generation', 'web-ai-project-understanding', 'Project Understanding', 'Analyzes active project metadata, plugins, dependencies, DB config, and conventions.', 'EngineeringIntelligence.analyzeProject', ['web-ai-core'], ['storage:read'], false, 'ready'),
  mod(17, 'C — Application generation', 'web-ai-planner', 'Implementation Planner', 'Generates ordered task plans, reuse decisions, and risk checklists before edits.', 'EcosystemRegistry.recommendReuse', ['web-ai-project-understanding', 'web-ai-architect'], ['storage:read'], false, 'ready'),
  mod(18, 'C — Application generation', 'web-ai-code-generator', 'Code Generator', 'Produces deterministic TypeScript/TSX scaffolding aligned to verified SDK APIs.', 'ComponentGenerator.generate', ['web-ai-planner', 'web-ai-framework-specialist'], ['storage:write'], false, 'ready'),
  mod(19, 'C — Application generation', 'web-ai-component-generator', 'Component Generator', '12-step generator for packages, independent plugins, adapters, themes, and agents.', 'EcosystemRegistry.generateComponent', ['web-ai-code-generator', 'web-ai-security'], ['storage:write'], false, 'ready'),
  mod(20, 'C — Application generation', 'web-ai-application-builder', 'Application Builder', 'Coordinates full-stack app plans reusing existing ecosystem plugins and packages.', 'EngineeringIntelligence.createWorkflow', ['web-ai-fullstack', 'web-ai-component-generator'], ['storage:write'], true, 'adapter-needed'),
  mod(21, 'C — Application generation', 'web-ai-code-editor', 'Code Editor Adapter', 'Diff-oriented editing contract with approval gates and rollback metadata.', 'EditorPatchContract', ['web-ai-core'], ['storage:write'], true, 'adapter-needed'),
  mod(22, 'C — Application generation', 'web-ai-extension-builder', 'Plugin Builder', 'Generates SDK-compliant Valdevra plugin manifests, settings, lifecycle, and docs.', 'EcosystemRegistry.generateComponent(independent-plugin)', ['web-ai-component-generator', 'web-ai-framework-specialist'], ['storage:write'], true, 'ready'),
  mod(23, 'C — Application generation', 'web-ai-theme-builder', 'Theme Builder', 'Generates responsive design-token theme packages compatible with ValdevraCMS.', 'EcosystemRegistry.generateComponent(theme)', ['web-ai-component-generator'], ['storage:write'], true, 'ready'),
  mod(24, 'C — Application generation', 'web-ai-integration-builder', 'Integration Builder', 'Builds public-contract adapters for existing plugins without copying internals.', 'EcosystemRegistry.generateComponent(integration-adapter)', ['web-ai-component-generator'], ['services:consume'], true, 'ready'),

  // Group D — Training and knowledge (25–31)
  mod(25, 'D — Training and knowledge', 'web-ai-training', 'Training Orchestrator', 'Plans and tracks specialization runs separately from project RAG and session state.', 'WebAiModelEngine.trainingJobs', ['web-ai-datasets', 'web-ai-model-manager'], ['settings:read', 'storage:write'], true, 'ready'),
  mod(26, 'D — Training and knowledge', 'web-ai-datasets', 'Dataset Manager', 'Curates licensed datasets and blocks private project code without explicit consent.', 'WebAiModelEngine.registerDataset', ['web-ai-core'], ['storage:read', 'storage:write'], true, 'ready'),
  mod(27, 'D — Training and knowledge', 'web-ai-finetuning', 'Fine-Tuning Manager', 'LoRA / QLoRA / SFT metadata, adapter tracking, and version rollback specs.', 'WebAiModelEngine.createTrainingJob', ['web-ai-training', 'web-ai-datasets'], ['storage:write'], true, 'ready'),
  mod(28, 'D — Training and knowledge', 'web-ai-knowledge', 'Project Knowledge', 'Isolated per-project knowledge entries kept strictly separate from training data.', 'EngineeringIntelligence.knowledge', ['web-ai-project-isolation'], ['storage:read', 'storage:write'], false, 'ready'),
  mod(29, 'D — Training and knowledge', 'web-ai-code-knowledge', 'Code Knowledge Base', 'Verified TypeScript, React 19, Valdevra.js, SDK, PostgreSQL, and Firestore knowledge.', 'CodeKnowledgeCatalog', ['web-ai-framework-specialist'], ['storage:read'], false, 'ready'),
  mod(30, 'D — Training and knowledge', 'web-ai-evaluation', 'Evaluation Suite', 'Records honest benchmark results distinguishing verified, failed, skipped, and untested.', 'WebAiModelEngine.evaluations', ['web-ai-model-manager'], ['storage:read', 'storage:write'], true, 'ready'),
  mod(31, 'D — Training and knowledge', 'web-ai-model-versioning', 'Model Versioning', 'Tracks model versions, SHA-256 checksums, checkpoints, and rollback references.', 'WebAiModelEngine.verifyModelIntegrity', ['web-ai-model-manager'], ['storage:write'], true, 'ready'),

  // Group E — Quality and security (32–38)
  mod(32, 'E — Quality and security', 'web-ai-testing', 'Testing Engine', 'Unit, integration, API, database, component, and compatibility test planning.', 'QualityEngine.runChecks', ['web-ai-core'], ['hooks:read'], true, 'ready'),
  mod(33, 'E — Quality and security', 'web-ai-debugging', 'Debugging Engine', 'Structured root-cause analysis and validation gating before marking issues fixed.', 'QualityEngine.diagnoseError', ['web-ai-project-understanding'], ['storage:read'], true, 'ready'),
  mod(34, 'E — Quality and security', 'web-ai-code-review', 'Code Review Engine', 'Evaluates architecture, duplication, security, accessibility, and SDK compliance.', 'QualityEngine.reviewCode', ['web-ai-security', 'web-ai-web-standards'], ['storage:read'], true, 'ready'),
  mod(35, 'E — Quality and security', 'web-ai-security', 'Security Engine', 'Secret detection/redaction, unsafe HTML/eval checks, SSRF & permission auditing.', 'SecurityEngine.scanText', ['web-ai-core'], ['hooks:read'], false, 'ready'),
  mod(36, 'E — Quality and security', 'web-ai-performance', 'Performance Analyzer', 'Tracks compute timings, token throughput estimates, memory usage, and queue depth.', 'ValdevraComputeEngine.getDiagnostics', ['web-ai-compute-engine'], ['hooks:read'], true, 'ready'),
  mod(37, 'E — Quality and security', 'web-ai-accessibility', 'Accessibility Checks', 'WCAG contrast, keyboard focus, semantic landmarks, and reduced-motion checks.', 'QualityEngine.reviewCode(a11y)', ['web-ai-web-standards'], ['hooks:read'], true, 'ready'),
  mod(38, 'E — Quality and security', 'web-ai-production-validator', 'Production Validator', 'Verifies readiness with explicit verified/failed/skipped/untested reporting.', 'QualityEngine.validateProduction', ['web-ai-security', 'web-ai-testing'], ['storage:read'], false, 'ready'),

  // Group F — Administration and operations (39–45)
  mod(39, 'F — Administration and operations', 'web-ai-agents', 'Agent Orchestrator', 'Manages 13 specialist agents, task ownership, budgets, and conflict detection.', 'EngineeringIntelligence.agents', ['web-ai-core'], ['storage:read', 'storage:write'], false, 'ready'),
  mod(40, 'F — Administration and operations', 'web-ai-workflows', 'Workflow Orchestrator', '12-step development workflows with approvals, cancellation, retries, and rollback.', 'EngineeringIntelligence.workflows', ['web-ai-agents', 'web-ai-planner'], ['storage:read', 'storage:write'], false, 'ready'),
  mod(41, 'F — Administration and operations', 'web-ai-integrations', 'Integrations Manager', 'Public-API integration references to existing Valdevra plugins and packages.', 'EcosystemRegistry.externalRefs', ['web-ai-core'], ['services:consume'], false, 'adapter-needed'),
  mod(42, 'F — Administration and operations', 'web-ai-project-isolation', 'Project Isolation', 'Enforces active-project boundaries across registries, sessions, logs, and settings.', 'ProjectIsolationGuard', ['web-ai-core'], ['storage:read', 'storage:write'], false, 'core-bound'),
  mod(43, 'F — Administration and operations', 'web-ai-resources', 'Resource Manager', 'CPU concurrency, memory soft limits, context budgets, and cancellation controls.', 'ValdevraComputeEngine.memory', ['web-ai-compute-engine'], ['settings:read'], false, 'ready'),
  mod(44, 'F — Administration and operations', 'web-ai-observability', 'Logs and Monitoring', 'Secret-redacted audit trail, module health state, and runtime diagnostics.', 'WebAiController.audits', ['web-ai-security'], ['storage:read', 'storage:write'], false, 'ready'),
  mod(45, 'F — Administration and operations', 'web-ai-configuration', 'Configuration Manager', 'Typed plugin settings, defaults, bounds validation, and Studio/Project scope split.', 'webAiSettingsConfig', ['web-ai-core'], ['settings:read', 'settings:write'], false, 'core-bound'),
]);

export function cloneModulesCatalog(): WebAiLogicalModule[] {
  return WEB_AI_LOGICAL_MODULES.map((m) => ({
    ...m,
    dependencies: [...m.dependencies],
    permissions: [...m.permissions],
  }));
}
