export type ProductLifecycleStatus =
  | 'NOT IMPLEMENTED'
  | 'PLANNED'
  | 'IMPLEMENTED'
  | 'TESTED'
  | 'VERIFIED'
  | 'PRODUCTION READY';

export type BuilderSubPluginCategory =
  | 'core'
  | 'intelligence'
  | 'quality'
  | 'generation'
  | 'infrastructure'
  | 'governance';

export interface BlueprintSubPluginSpec {
  id: string;
  name: string;
  version: string;
  category: BuilderSubPluginCategory;
  capability: string;
  description: string;
  dependencies: string[];
  permissions: string[];
  eventsEmitted: string[];
  configFields: Array<{ key: string; label: string; type: 'boolean' | 'string' | 'select'; defaultValue: string | boolean; options?: string[] }>;
  status: ProductLifecycleStatus;
  customized?: boolean;
}

export interface GeneratedArtifactFile {
  path: string;
  language: 'typescript' | 'tsx' | 'json' | 'markdown' | 'sql';
  productId: string;
  moduleId?: string;
  content: string;
  hash: string;
  generatedAt: string;
  customModified?: boolean;
}

export interface ValidationCheckResult {
  id: string;
  suite: 'unit' | 'integration' | 'plugin' | 'theme' | 'contract' | 'security' | 'install' | 'upgrade' | 'e2e';
  label: string;
  status: 'pass' | 'warn' | 'fail';
  detail: string;
  durationMs: number;
}

export interface ProductPackageRelease {
  id: string;
  product: 'master-plugin' | 'sub-plugin' | 'theme' | 'ecosystem';
  productId: string;
  version: string;
  previousVersion: string | null;
  integrityHash: string;
  fileCount: number;
  releaseNotes: string;
  dependencies: Record<string, string>;
  approved: boolean;
  createdAt: string;
  files: GeneratedArtifactFile[];
}

export interface WorkflowStepState {
  step: number;
  title: string;
  description: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  logs: string[];
  completedAt?: string;
}

export interface BuilderRollbackSnapshot {
  id: string;
  label: string;
  version: string;
  themeVersion?: string;
  createdAt: string;
  artifacts: GeneratedArtifactFile[];
  subPlugins: BlueprintSubPluginSpec[];
}

export interface BuilderStateSnapshot {
  contractVersion: string;
  masterPluginId: string;
  masterPluginVersion: string;
  themeId: string;
  themeVersion: string;
  aiPlatformContractId: string;
  subPlugins: BlueprintSubPluginSpec[];
  artifacts: GeneratedArtifactFile[];
  workflowSteps: WorkflowStepState[];
  lastValidation: ValidationCheckResult[];
  lastValidatedAt: string | null;
  releases: ProductPackageRelease[];
  rollbacks: BuilderRollbackSnapshot[];
  updatedAt: string;
}

export const BUILDER_SUB_PLUGIN_BLUEPRINTS: readonly BlueprintSubPluginSpec[] = Object.freeze([
  {
    id: 'eng-core',
    name: 'Engineering Core & Orchestrator',
    version: '1.0.0',
    category: 'core',
    capability: 'engineering.core',
    description: 'Central engineering runtime, capability discovery, project context resolution, and sub-plugin lifecycle coordination.',
    dependencies: [],
    permissions: ['services:register', 'services:consume', 'storage:read', 'storage:write'],
    eventsEmitted: ['engineering.core.ready', 'engineering.capability.changed'],
    configFields: [{ key: 'strictProjectIsolation', label: 'Strict Project Isolation', type: 'boolean', defaultValue: true }],
    status: 'IMPLEMENTED',
  },
  {
    id: 'eng-codegen',
    name: 'AI Code Generation',
    version: '1.0.0',
    category: 'generation',
    capability: 'engineering.code-generation',
    description: 'Generates executable TypeScript, Valdevra.js, API, and UI source files from requirements and incremental specs.',
    dependencies: ['eng-core'],
    permissions: ['storage:read', 'storage:write', 'services:consume'],
    eventsEmitted: ['engineering.codegen.completed'],
    configFields: [{ key: 'preserveComments', label: 'Preserve User Comments', type: 'boolean', defaultValue: true }],
    status: 'IMPLEMENTED',
  },
  {
    id: 'eng-completion',
    name: 'Intelligent Code Completion',
    version: '1.0.0',
    category: 'intelligence',
    capability: 'engineering.code-completion',
    description: 'Context-aware inline completions for Valdevra.js signals, typed contracts, routes, and components.',
    dependencies: ['eng-core'],
    permissions: ['services:consume'],
    eventsEmitted: ['engineering.completion.suggested'],
    configFields: [{ key: 'triggerChars', label: 'Trigger Mode', type: 'select', defaultValue: 'auto', options: ['auto', 'manual'] }],
    status: 'IMPLEMENTED',
  },
  {
    id: 'eng-intelligence',
    name: 'Project Intelligence',
    version: '1.0.0',
    category: 'intelligence',
    capability: 'engineering.project-intelligence',
    description: 'Indexes workspace files, symbol exports, import graphs, and architectural dependency boundaries.',
    dependencies: ['eng-core'],
    permissions: ['storage:read'],
    eventsEmitted: ['engineering.index.updated'],
    configFields: [{ key: 'maxIndexFiles', label: 'Max Indexed Files', type: 'string', defaultValue: '500' }],
    status: 'IMPLEMENTED',
  },
  {
    id: 'eng-debugging',
    name: 'AI Debugging',
    version: '1.0.0',
    category: 'quality',
    capability: 'engineering.debugging',
    description: 'Parses runtime and build errors, pinpoints root causes, and proposes reviewable verified patches.',
    dependencies: ['eng-core', 'eng-intelligence'],
    permissions: ['storage:read', 'storage:write'],
    eventsEmitted: ['engineering.debug.patch-proposed', 'engineering.debug.verified'],
    configFields: [{ key: 'requirePatchApproval', label: 'Require Approval Before Patch', type: 'boolean', defaultValue: true }],
    status: 'IMPLEMENTED',
  },
  {
    id: 'eng-explain',
    name: 'Code Explanation',
    version: '1.0.0',
    category: 'intelligence',
    capability: 'engineering.code-explanation',
    description: 'Produces structured plain-language walkthroughs of modules, routes, schemas, and data flows.',
    dependencies: ['eng-core', 'eng-intelligence'],
    permissions: ['storage:read'],
    eventsEmitted: ['engineering.explain.generated'],
    configFields: [{ key: 'detailLevel', label: 'Detail Level', type: 'select', defaultValue: 'balanced', options: ['concise', 'balanced', 'deep'] }],
    status: 'IMPLEMENTED',
  },
  {
    id: 'eng-refactor',
    name: 'Code Refactoring',
    version: '1.0.0',
    category: 'generation',
    capability: 'engineering.refactoring',
    description: 'Applies safe incremental refactors with line-by-line diff preview and instant rollback.',
    dependencies: ['eng-core', 'eng-intelligence'],
    permissions: ['storage:read', 'storage:write'],
    eventsEmitted: ['engineering.refactor.applied'],
    configFields: [{ key: 'dryRunFirst', label: 'Always Preview Diff First', type: 'boolean', defaultValue: true }],
    status: 'IMPLEMENTED',
  },
  {
    id: 'eng-testing',
    name: 'AI Test Engineering',
    version: '1.0.0',
    category: 'quality',
    capability: 'engineering.testing',
    description: 'Generates and runs unit, integration, contract, and regression checks with structured pass/fail reports.',
    dependencies: ['eng-core'],
    permissions: ['storage:read', 'storage:write'],
    eventsEmitted: ['engineering.tests.completed'],
    configFields: [{ key: 'failOnSecurityWarn', label: 'Block on Security Findings', type: 'boolean', defaultValue: true }],
    status: 'IMPLEMENTED',
  },
  {
    id: 'eng-docs',
    name: 'Documentation Generator',
    version: '1.0.0',
    category: 'generation',
    capability: 'engineering.documentation',
    description: 'Maintains README, OpenAPI specs, architecture notes, developer guides, and changelogs from real code.',
    dependencies: ['eng-core', 'eng-intelligence'],
    permissions: ['storage:read', 'storage:write'],
    eventsEmitted: ['engineering.docs.updated'],
    configFields: [{ key: 'includeChangelog', label: 'Include Changelog', type: 'boolean', defaultValue: true }],
    status: 'IMPLEMENTED',
  },
  {
    id: 'eng-architecture',
    name: 'Architecture Intelligence',
    version: '1.0.0',
    category: 'intelligence',
    capability: 'engineering.architecture',
    description: 'Generates system diagrams, ERD schemas, API topology maps, and detects boundary violations.',
    dependencies: ['eng-core', 'eng-intelligence'],
    permissions: ['storage:read'],
    eventsEmitted: ['engineering.architecture.analyzed'],
    configFields: [{ key: 'detectCircularDeps', label: 'Detect Circular Imports', type: 'boolean', defaultValue: true }],
    status: 'IMPLEMENTED',
  },
  {
    id: 'eng-review',
    name: 'AI Code Review',
    version: '1.0.0',
    category: 'quality',
    capability: 'engineering.code-review',
    description: 'Reviews diffs for correctness, security, maintainability, accessibility, and SDK compliance.',
    dependencies: ['eng-core'],
    permissions: ['storage:read'],
    eventsEmitted: ['engineering.review.completed'],
    configFields: [{ key: 'blockOnSecrets', label: 'Block Hardcoded Secrets', type: 'boolean', defaultValue: true }],
    status: 'IMPLEMENTED',
  },
  {
    id: 'eng-nl',
    name: 'Natural Language Engineering',
    version: '1.0.0',
    category: 'generation',
    capability: 'engineering.nl-engineering',
    description: 'Translates natural-language product briefs into structured specs, tasks, and reviewable code changes.',
    dependencies: ['eng-core', 'eng-codegen'],
    permissions: ['services:consume', 'storage:read'],
    eventsEmitted: ['engineering.nl.planned'],
    configFields: [{ key: 'maxPromptChars', label: 'Max Prompt Characters', type: 'string', defaultValue: '8000' }],
    status: 'IMPLEMENTED',
  },
  {
    id: 'eng-scaffold',
    name: 'Application Scaffolding',
    version: '1.0.0',
    category: 'generation',
    capability: 'engineering.scaffolding',
    description: 'Runs the 10-stage application pipeline targeting native Valdevra.js (plus React/TS adapter) with auth, profiles, admin, DB, APIs, UI, tests, and docs.',
    dependencies: ['eng-core', 'eng-codegen', 'eng-database', 'eng-api', 'eng-ui'],
    permissions: ['storage:read', 'storage:write'],
    eventsEmitted: ['engineering.scaffold.completed'],
    configFields: [{ key: 'defaultAdapter', label: 'Target Adapter', type: 'select', defaultValue: 'valdevra-js', options: ['valdevra-js', 'react-typescript'] }],
    status: 'IMPLEMENTED',
  },
  {
    id: 'eng-build',
    name: 'Build & Runtime Manager',
    version: '1.0.0',
    category: 'infrastructure',
    capability: 'engineering.build',
    description: 'Coordinates validated builds, bundle inspection, controlled previews, and build failure diagnostics.',
    dependencies: ['eng-core'],
    permissions: ['storage:read'],
    eventsEmitted: ['engineering.build.completed'],
    configFields: [{ key: 'timeoutSeconds', label: 'Build Timeout (s)', type: 'string', defaultValue: '120' }],
    status: 'IMPLEMENTED',
  },
  {
    id: 'eng-git',
    name: 'Git & Version Control',
    version: '1.0.0',
    category: 'infrastructure',
    capability: 'engineering.git',
    description: 'Tracks branches, staged file diffs, commit history, merge assistance, and safe rollback snapshots.',
    dependencies: ['eng-core'],
    permissions: ['storage:read', 'storage:write'],
    eventsEmitted: ['engineering.git.committed', 'engineering.git.rolled-back'],
    configFields: [{ key: 'requireApprovalForReset', label: 'Approval for Hard Reset', type: 'boolean', defaultValue: true }],
    status: 'IMPLEMENTED',
  },
  {
    id: 'eng-security',
    name: 'Security Engineering',
    version: '1.0.0',
    category: 'governance',
    capability: 'engineering.security',
    description: 'Scans code for secret leaks, prompt-injection payloads, unsafe DOM/eval patterns, and permission gaps.',
    dependencies: ['eng-core'],
    permissions: ['storage:read'],
    eventsEmitted: ['engineering.security.scanned'],
    configFields: [{ key: 'promptInjectionGuard', label: 'Treat Repo Text as Untrusted', type: 'boolean', defaultValue: true }],
    status: 'IMPLEMENTED',
  },
  {
    id: 'eng-database',
    name: 'Database Engineering',
    version: '1.0.0',
    category: 'infrastructure',
    capability: 'engineering.database',
    description: 'Designs relational PostgreSQL and document Firebase Firestore schemas, indexes, constraints, and migrations.',
    dependencies: ['eng-core'],
    permissions: ['storage:read', 'storage:write'],
    eventsEmitted: ['engineering.database.schema-updated'],
    configFields: [{ key: 'provider', label: 'Primary Database', type: 'select', defaultValue: 'postgresql', options: ['postgresql', 'firestore'] }],
    status: 'IMPLEMENTED',
  },
  {
    id: 'eng-api',
    name: 'API & Integration Builder',
    version: '1.0.0',
    category: 'generation',
    capability: 'engineering.api',
    description: 'Generates typed HTTP routes, validation schemas, OpenAPI 3.1 docs, webhooks, and safe request testers.',
    dependencies: ['eng-core'],
    permissions: ['storage:read', 'storage:write'],
    eventsEmitted: ['engineering.api.updated'],
    configFields: [{ key: 'enforceAuthByDefault', label: 'Enforce Auth by Default', type: 'boolean', defaultValue: true }],
    status: 'IMPLEMENTED',
  },
  {
    id: 'eng-ui',
    name: 'UI & Design Engineering',
    version: '1.0.0',
    category: 'generation',
    capability: 'engineering.ui',
    description: 'Builds accessible, responsive components using design tokens, light/dark pairs, and Valdevra primitives.',
    dependencies: ['eng-core'],
    permissions: ['storage:read', 'storage:write'],
    eventsEmitted: ['engineering.ui.generated'],
    configFields: [{ key: 'enforceWcagAa', label: 'Enforce WCAG AA Contrast', type: 'boolean', defaultValue: true }],
    status: 'IMPLEMENTED',
  },
  {
    id: 'eng-devops',
    name: 'Deployment & DevOps',
    version: '1.0.0',
    category: 'infrastructure',
    capability: 'engineering.deployment',
    description: 'Prepares environment manifests, release checklists, preview configs, health checks, and human-gated rollouts.',
    dependencies: ['eng-core', 'eng-build'],
    permissions: ['storage:read'],
    eventsEmitted: ['engineering.deploy.prepared'],
    configFields: [{ key: 'requireProdApproval', label: 'Require Production Approval', type: 'boolean', defaultValue: true }],
    status: 'IMPLEMENTED',
  },
  {
    id: 'eng-memory',
    name: 'Engineering Memory',
    version: '1.0.0',
    category: 'intelligence',
    capability: 'engineering.memory',
    description: 'Retains project-isolated architectural decisions, coding conventions, and solved debugging lessons.',
    dependencies: ['eng-core'],
    permissions: ['storage:read', 'storage:write'],
    eventsEmitted: ['engineering.memory.recorded'],
    configFields: [{ key: 'maxMemories', label: 'Max Entries per Project', type: 'string', defaultValue: '200' }],
    status: 'IMPLEMENTED',
  },
  {
    id: 'eng-observability',
    name: 'Engineering Observability',
    version: '1.0.0',
    category: 'governance',
    capability: 'engineering.observability',
    description: 'Tracks agent execution traces, durations, retries, token/model usage, and tamper-evident audit logs.',
    dependencies: ['eng-core'],
    permissions: ['storage:read'],
    eventsEmitted: ['engineering.trace.recorded'],
    configFields: [{ key: 'retainAuditDays', label: 'Audit Retention (days)', type: 'string', defaultValue: '30' }],
    status: 'IMPLEMENTED',
  },
  {
    id: 'eng-automation',
    name: 'Engineering Workflow Automation',
    version: '1.0.0',
    category: 'core',
    capability: 'engineering.automation',
    description: 'Coordinates multi-agent engineering pipelines with parallel steps, pause/resume/cancel, and retry policies.',
    dependencies: ['eng-core'],
    permissions: ['storage:read', 'storage:write', 'services:consume'],
    eventsEmitted: ['engineering.workflow.state-changed'],
    configFields: [{ key: 'maxRetries', label: 'Max Retry Attempts', type: 'string', defaultValue: '2' }],
    status: 'IMPLEMENTED',
  },
  {
    id: 'eng-quality',
    name: 'Engineering Quality Gates',
    version: '1.0.0',
    category: 'governance',
    capability: 'engineering.quality-gates',
    description: 'Enforces release gates across tests, security scans, SDK compliance, documentation, and human approvals.',
    dependencies: ['eng-core', 'eng-testing', 'eng-security', 'eng-review'],
    permissions: ['storage:read'],
    eventsEmitted: ['engineering.gate.evaluated'],
    configFields: [{ key: 'requireReviewApproval', label: 'Require Review Sign-Off', type: 'boolean', defaultValue: true }],
    status: 'IMPLEMENTED',
  },
]);

export const INITIAL_WORKFLOW_STEPS: readonly Omit<WorkflowStepState, 'logs'>[] = Object.freeze([
  { step: 1, title: 'Audit ValdevraCMS and Valdevra.js', description: 'Verify SDK version, plugin/theme discovery, and zero-dependency core.', status: 'pending' },
  { step: 2, title: 'Analyze AI Agent Development Platform', description: 'Confirm public ai-platform:core contract and /api/ai/* server endpoints.', status: 'pending' },
  { step: 3, title: 'Generate Engineering Architecture', description: 'Resolve 3-layer separation and 24-module dependency graph.', status: 'pending' },
  { step: 4, title: 'Generate Master Plugin Contracts', description: 'Emit versioned TypeScript interfaces for Builder, Engine, Sub-Plugins, and Theme.', status: 'pending' },
  { step: 5, title: 'Generate Engineering Sub-Plugins', description: 'Scaffold independent manifests, lifecycle hooks, schemas, tests, and docs.', status: 'pending' },
  { step: 6, title: 'Generate Engineering Master Plugin', description: 'Compose runtime orchestrator, 12 agent configs, and capability registry.', status: 'pending' },
  { step: 7, title: 'Generate Engineering Studio Theme', description: 'Build responsive project-level theme manifest, tokens, customizer, and 14 views.', status: 'pending' },
  { step: 8, title: 'Integrate AI Agent Platform', description: 'Bind specialized agents to existing runtime without duplicating infrastructure.', status: 'pending' },
  { step: 9, title: 'Generate Database Schemas & Migrations', description: 'Emit PostgreSQL SQL and Firestore rule blueprints with project isolation.', status: 'pending' },
  { step: 10, title: 'Run Automated Tests', description: 'Execute contract, dependency, security, boundary, and schema validation suites.', status: 'pending' },
  { step: 11, title: 'Validate Complete Product', description: 'Check plugin/theme compatibility, permissions, and SemVer ranges.', status: 'pending' },
  { step: 12, title: 'Package Products', description: 'Produce deterministic integrity-hashed release bundles for both products.', status: 'pending' },
  { step: 13, title: 'Register with CMS Systems', description: 'Emit ValdevraCMS catalog, master suite, and theme recipe descriptors.', status: 'pending' },
  { step: 14, title: 'Prepare Dedicated Test Project Install', description: 'Generate project-scoped installation manifest preserving Studio root.', status: 'pending' },
  { step: 15, title: 'Run End-to-End Verification Matrix', description: 'Validate app scaffolding, incremental diffing, debug patch recovery, and isolation.', status: 'pending' },
  { step: 16, title: 'Prepare Production Release', description: 'Create release notes, rollback package, and wait for operator approval.', status: 'pending' },
]);
