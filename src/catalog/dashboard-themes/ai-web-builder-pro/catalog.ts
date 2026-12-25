import { cmsRoutes } from '@/src/core/routes';

export type DeveloperToolCategory = 'Workspace' | 'AI & Automation' | 'Engineering' | 'Operations';

export interface DeveloperToolDefinition {
  id: string;
  name: string;
  shortDesc: string;
  category: DeveloperToolCategory;
  accentHex: string;
  iconName:
    | 'Layers'
    | 'Bot'
    | 'Network'
    | 'Code2'
    | 'FileCode2'
    | 'FolderTree'
    | 'Monitor'
    | 'Terminal'
    | 'Webhook'
    | 'GitBranch'
    | 'Settings';
  requiresProject: boolean;
  pluginId?: string;
  getRoute: (projectId: string | null) => string;
  unavailableReason?: string;
}

export const DEVELOPER_WORKSPACE_TOOLS: readonly DeveloperToolDefinition[] = Object.freeze([
  {
    id: 'projects',
    name: 'Projects',
    shortDesc: 'Switch, create, and manage isolated Valdevra Studio projects.',
    category: 'Workspace',
    accentHex: '#06b6d4',
    iconName: 'Layers',
    requiresProject: false,
    getRoute: () => cmsRoutes.projects(),
  },
  {
    id: 'agent-builder',
    name: 'Agent Builder',
    shortDesc: 'Configure autonomous agents via installed Valdevra AI plugins.',
    category: 'AI & Automation',
    accentHex: '#8b5cf6',
    iconName: 'Bot',
    requiresProject: false,
    pluginId: 'valdevra-ai-agent-development-platform',
    getRoute: () => '/admin/agent-studio',
  },
  {
    id: 'workflow-builder',
    name: 'Workflow Builder',
    shortDesc: 'Orchestrate multi-step build and publishing automation flows.',
    category: 'AI & Automation',
    accentHex: '#10b981',
    iconName: 'Network',
    requiresProject: false,
    pluginId: 'valdevra-ai-software-engineering',
    getRoute: () => '/admin/agent-studio?tab=workflows',
  },
  {
    id: 'valdevra-sdk',
    name: 'Valdevra SDK',
    shortDesc: 'Inspect public APIs, plugin manifests, contracts, and validator.',
    category: 'Engineering',
    accentHex: '#38bdf8',
    iconName: 'Code2',
    requiresProject: false,
    getRoute: (pid) => (pid ? cmsRoutes.projectApi(pid, 'builder') : cmsRoutes.api('builder')),
  },
  {
    id: 'code-editor',
    name: 'Code Editor',
    shortDesc: 'Inspect project content schemas, blocks, and template code.',
    category: 'Engineering',
    accentHex: '#06b6d4',
    iconName: 'FileCode2',
    requiresProject: true,
    getRoute: (pid) => (pid ? cmsRoutes.projectContent(pid) : cmsRoutes.projects()),
  },
  {
    id: 'file-explorer',
    name: 'File Explorer',
    shortDesc: 'Browse isolated project media assets, content types, and menus.',
    category: 'Engineering',
    accentHex: '#f59e0b',
    iconName: 'FolderTree',
    requiresProject: true,
    getRoute: (pid) => (pid ? cmsRoutes.projectMedia(pid) : cmsRoutes.projects()),
  },
  {
    id: 'live-preview',
    name: 'Live Preview',
    shortDesc: 'Open the live storefront bound to the selected project context.',
    category: 'Workspace',
    accentHex: '#10b981',
    iconName: 'Monitor',
    requiresProject: true,
    getRoute: (pid) => (pid ? cmsRoutes.project(pid) : cmsRoutes.projects()),
  },
  {
    id: 'terminal',
    name: 'Terminal',
    shortDesc: 'Runtime diagnostics, logs, and extension health inspection.',
    category: 'Operations',
    accentHex: '#94a3b8',
    iconName: 'Terminal',
    requiresProject: false,
    getRoute: (pid) => (pid ? cmsRoutes.projectSection(pid, 'monitoring') : cmsRoutes.health()),
  },
  {
    id: 'api-manager',
    name: 'API Manager',
    shortDesc: 'Manage scoped project API keys, webhooks, and SDK endpoints.',
    category: 'Operations',
    accentHex: '#8b5cf6',
    iconName: 'Webhook',
    requiresProject: true,
    getRoute: (pid) => (pid ? cmsRoutes.projectSection(pid, 'apis') : cmsRoutes.projects()),
  },
  {
    id: 'git-control',
    name: 'Git Control',
    shortDesc: 'Review deployments, snapshots, and rollback history.',
    category: 'Operations',
    accentHex: '#f59e0b',
    iconName: 'GitBranch',
    requiresProject: true,
    getRoute: (pid) => (pid ? cmsRoutes.projectSection(pid, 'deployments') : cmsRoutes.projects()),
  },
  {
    id: 'settings-ai',
    name: 'Settings & AI',
    shortDesc: 'Configure Valdevra Web AI, Studio theme appearance, and governance.',
    category: 'AI & Automation',
    accentHex: '#06b6d4',
    iconName: 'Settings',
    requiresProject: false,
    getRoute: () => cmsRoutes.dashboardTheme('appearance'),
  },
]);

export interface AiBuilderTemplate {
  id: string;
  title: string;
  description: string;
  stack: string;
  prompt: string;
  accentHex: string;
}

export const AI_BUILDER_TEMPLATES: readonly AiBuilderTemplate[] = Object.freeze([
  {
    id: 'saas-landing',
    title: 'SaaS Product Workspace',
    description: 'Clean multi-section product site with docs route and pricing grid.',
    stack: 'Valdevra.js + React',
    prompt: 'Scaffold a SaaS product workspace with isolated project routing, docs navigation, and responsive pricing sections.',
    accentHex: '#06b6d4',
  },
  {
    id: 'plugin-package',
    title: 'Independent Studio Plugin',
    description: 'SDK-compliant plugin manifest, public API service, and admin view.',
    stack: 'Valdevra Plugin SDK',
    prompt: 'Design an independent Valdevra plugin with explicit manifest capabilities, settings schema, and unit tests.',
    accentHex: '#8b5cf6',
  },
  {
    id: 'editorial-portal',
    title: 'Editorial Publishing Hub',
    description: 'Content types, navigation menus, and media-rich article layout.',
    stack: 'ValdevraCMS Blueprint',
    prompt: 'Create an editorial hub blueprint with article content types, category menus, and SEO metadata slots.',
    accentHex: '#10b981',
  },
  {
    id: 'api-dashboard',
    title: 'Internal Operations Console',
    description: 'High-density tables, RBAC guards, and API monitoring views.',
    stack: 'Express + TypeScript API',
    prompt: 'Plan an operations console using Valdevra RBAC permissions, project API keys, and audit event logs.',
    accentHex: '#f59e0b',
  },
]);

export const AI_BUILDER_SUGGESTED_PROMPTS: readonly string[] = Object.freeze([
  'Plan a reusable plugin for custom SEO checklists',
  'Draft a responsive dashboard layout for our active project',
  'Generate a project migration checklist before publishing',
  'Explain how Valdevra project isolation protects settings',
]);

export const AI_BUILDER_MODES = [
  { id: 'build', label: 'Build App' },
  { id: 'plan', label: 'Architecture' },
  { id: 'code', label: 'Edit Code' },
  { id: 'debug', label: 'Inspect' },
] as const;

export type AiBuilderModeId = (typeof AI_BUILDER_MODES)[number]['id'];

export const AI_BUILDER_STACKS = [
  'Valdevra.js + React',
  'Valdevra Plugin SDK',
  'ValdevraCMS Blueprint',
  'Express + TypeScript API',
] as const;
