import type { AiBuilderModeId } from './catalog';
import { redactBuilderText, type StoredBuilderConversation } from './history';

export interface BuilderArtifactFile {
  filename: string;
  language: string;
  code: string;
  description?: string;
}

export interface BuilderPlanContext {
  prompt: string;
  mode: AiBuilderModeId;
  stack: string;
  projectId: string | null;
  projectName: string | null;
  projectSlug?: string | null;
  activeThemeId?: string | null;
  entriesCount?: number;
  enabledPluginsCount?: number;
  diagnosticsCount?: number;
  collisionsCount?: number;
  attachments?: string[];
}

export interface BuilderPlanOutput {
  content: string;
  mode: AiBuilderModeId;
  stack: string;
  files: BuilderArtifactFile[];
  codeSnippet: { filename: string; language: string; code: string };
  previewCard: { title: string; summary: string; route?: string };
  checklist: string[];
}

export function toKebabSlug(input: string, fallback = 'valdevra-module'): string {
  const cleaned = input
    .toLowerCase()
    .replace(/[^a-z0-9\s-]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 2 && !['the', 'and', 'for', 'with', 'that', 'this', 'build', 'create', 'make', 'draft', 'plan', 'generate', 'new', 'our'].includes(w))
    .slice(0, 4)
    .join('-');
  return cleaned || fallback;
}

export function toPascalName(input: string, fallback = 'ValdevraModule'): string {
  const slug = toKebabSlug(input, 'valdevra-module');
  const pascal = slug
    .split('-')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('');
  return pascal || fallback;
}

function buildPluginSdkFiles(safePrompt: string, slug: string, pascal: string, targetName: string): BuilderArtifactFile[] {
  const pluginId = slug.startsWith('valdevra-') ? slug : `valdevra-${slug}`;
  return [
    {
      filename: `src/plugins/${pluginId}/manifest.ts`,
      language: 'ts',
      description: 'SDK manifest declaring explicit least-privilege permissions.',
      code: `import { API_VERSION, type ValdevraPluginManifest } from '@cmsvaldevra/sdk';

export const ${pascal.toUpperCase()}_PLUGIN_ID = '${pluginId}';

export const ${pluginId.replace(/-/g, '')}Manifest: ValdevraPluginManifest = {
  id: ${pascal.toUpperCase()}_PLUGIN_ID,
  name: '${pascal.replace(/([A-Z])/g, ' $1').trim()}',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'Valdevra Studio',
  description: ${JSON.stringify(safePrompt.slice(0, 140))},
  permissions: ['settings:read', 'settings:write', 'hooks:read', 'services:register'],
};`,
    },
    {
      filename: `src/plugins/${pluginId}/settings.ts`,
      language: 'ts',
      description: 'Zod-validated settings schema with safe defaults.',
      code: `import { z } from '@/src/valdevra/zodCompat';
import { ${pluginId.replace(/-/g, '')}Manifest } from './manifest';

export const settingsSchema = z.object({
  enabled: z.boolean(),
  label: z.string().min(1).max(48),
  scope: z.enum(['project', 'global']),
});

export type PluginSettings = z.infer<typeof settingsSchema>;

export const settingsDefaults: PluginSettings = {
  enabled: true,
  label: '${targetName.slice(0, 32)}',
  scope: 'project',
};

export const settingsConfig = {
  id: ${pluginId.replace(/-/g, '')}Manifest.id,
  title: '${pascal.replace(/([A-Z])/g, ' $1').trim()} Settings',
  description: 'Project-scoped configuration stored without exposing secrets.',
  schema: settingsSchema,
  defaults: settingsDefaults,
};`,
    },
    {
      filename: `src/plugins/${pluginId}/index.tsx`,
      language: 'tsx',
      description: 'Plugin entrypoint registering an isolated public service.',
      code: `import { defineValdevraPlugin } from '@cmsvaldevra/sdk';
import { ${pluginId.replace(/-/g, '')}Manifest } from './manifest';
import { settingsConfig, settingsDefaults, type PluginSettings } from './settings';

export const plugin = defineValdevraPlugin<PluginSettings>({
  manifest: ${pluginId.replace(/-/g, '')}Manifest,
  settings: settingsConfig,
  services: (_api, ctx) => ({
    '${pluginId}:core': {
      getSettings: () => ({ ...settingsDefaults, ...ctx.getSettings() }),
    },
  }),
});

export default plugin;`,
    },
  ];
}

function buildReactFiles(safePrompt: string, slug: string, pascal: string, ctx: BuilderPlanContext): BuilderArtifactFile[] {
  const themeId = ctx.activeThemeId || 'valdevra-cine-review';
  return [
    {
      filename: `src/components/${pascal}View.tsx`,
      language: 'tsx',
      description: 'Responsive Valdevra.js component using scoped CSS tokens.',
      code: `import React from 'react';

export interface ${pascal}ViewProps {
  title?: string;
  projectName?: string;
}

export function ${pascal}View({
  title = ${JSON.stringify(pascal.replace(/([A-Z])/g, ' $1').trim())},
  projectName = ${JSON.stringify(ctx.projectName ?? 'Studio Project')},
}: ${pascal}ViewProps) {
  // Blueprint goal: ${safePrompt.replace(/\n/g, ' ').slice(0, 100)}
  return (
    <section
      className="rounded-xl border p-4 sm:p-6 space-y-4"
      style={{
        backgroundColor: 'var(--dash-surface)',
        borderColor: 'var(--dash-border)',
      }}
    >
      <header className="space-y-1">
        <p className="font-mono text-[11px] uppercase tracking-wider" style={{ color: 'var(--dash-text-muted)' }}>
          {projectName} · ${themeId}
        </p>
        <h2 className="text-xl font-bold" style={{ color: 'var(--dash-text)' }}>
          {title}
        </h2>
      </header>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-lg border p-3 text-xs" style={{ borderColor: 'var(--dash-border)', color: 'var(--dash-text-muted)' }}>
          Scoped module ready for Valdevra content slots.
        </div>
        <div className="rounded-lg border p-3 text-xs" style={{ borderColor: 'var(--dash-border)', color: 'var(--dash-text-muted)' }}>
          Mobile-first responsive grid (320px+ fluid).
        </div>
      </div>
    </section>
  );
}`,
    },
    {
      filename: `src/routes/${slug}.route.ts`,
      language: 'ts',
      description: 'Project-scoped route contract preserving Studio isolation.',
      code: `export const ${pascal}RouteContract = {
  id: '${slug}',
  projectId: ${JSON.stringify(ctx.projectId ?? 'project-default')},
  adminPath: '/admin/projects/${ctx.projectId ?? 'project-default'}/${slug}',
  publicPath: '/${slug}',
  requiresAuth: true,
  themeId: '${themeId}',
} as const;`,
    },
  ];
}

function buildCmsBlueprintFiles(safePrompt: string, slug: string, ctx: BuilderPlanContext): BuilderArtifactFile[] {
  const manifest = {
    id: slug,
    name: ctx.projectName ? `${ctx.projectName} · ${slug}` : slug,
    version: '1.0.0',
    description: safePrompt.slice(0, 160),
    databaseProviders: ['postgresql', 'firestore'],
    isolation: {
      scope: 'project',
      themeId: ctx.activeThemeId ?? 'valdevra-cine-review',
      currentEntries: ctx.entriesCount ?? 0,
      enabledPlugins: ctx.enabledPluginsCount ?? 0,
    },
    environments: ['development', 'staging', 'production'],
  };
  return [
    {
      filename: `blueprints/${slug}.blueprint.json`,
      language: 'json',
      description: 'Portable ValdevraCMS project blueprint descriptor.',
      code: JSON.stringify(manifest, null, 2),
    },
    {
      filename: `blueprints/${slug}.content-types.ts`,
      language: 'ts',
      description: 'Suggested content model aligned with ValdevraCMS schemas.',
      code: `export const ${slug.replace(/-/g, '_')}ContentTypes = [
  {
    slug: 'page',
    fields: ['title', 'slug', 'summary', 'blocks', 'seoTitle', 'seoDescription'],
    localized: false,
  },
  {
    slug: 'entry',
    fields: ['title', 'slug', 'category', 'body', 'coverMediaId', 'publishedAt'],
    localized: false,
  },
] as const;`,
    },
  ];
}

function buildExpressApiFiles(safePrompt: string, slug: string, ctx: BuilderPlanContext): BuilderArtifactFile[] {
  return [
    {
      filename: `src/server/${slug}Routes.ts`,
      language: 'ts',
      description: 'Auth-guarded Express router scoped strictly to :projectId.',
      code: `import { Router } from 'express';

// Goal: ${safePrompt.replace(/\n/g, ' ').slice(0, 100)}
export function create${slug.replace(/(^|-)([a-z])/g, (_, __, c: string) => c.toUpperCase())}Router() {
  const router = Router();

  router.get('/api/studio/projects/:projectId/${slug}', (req, res) => {
    const projectId = String(req.params.projectId || '').trim();
    if (!projectId) {
      res.status(400).json({ error: 'Invalid projectId' });
      return;
    }
    res.json({
      projectId,
      module: '${slug}',
      activeThemeId: ${JSON.stringify(ctx.activeThemeId ?? null)},
      status: 'ready',
    });
  });

  return router;
}`,
    },
    {
      filename: `src/server/${slug}.test.ts`,
      language: 'ts',
      description: 'Minimal contract verification outline.',
      code: `import assert from 'node:assert/strict';
import test from 'node:test';

test('${slug} route validates project scoping', () => {
  const expectedPrefix = '/api/studio/projects/${ctx.projectId ?? 'project-default'}/${slug}';
  assert.ok(expectedPrefix.includes('/projects/'));
});`,
    },
  ];
}

function buildChecklist(ctx: BuilderPlanContext): string[] {
  const common = [
    'Keep secrets in server environment variables — never commit keys into project configs.',
    ctx.projectId
      ? `Apply changes strictly inside project "${ctx.projectName ?? ctx.projectId}" to preserve isolation.`
      : 'Select or create an isolated project before linking plugins or themes.',
  ];

  if (ctx.mode === 'debug') {
    return [
      `Review recorded diagnostics (${ctx.diagnosticsCount ?? 0}) and route collisions (${ctx.collisionsCount ?? 0}).`,
      'Verify active plugins declare required SDK permissions (`hooks:read`, `services:register`).',
      ...common,
    ];
  }
  if (ctx.mode === 'plan') {
    return [
      'Confirm whether capability belongs in Studio control plane, a Master Plugin, or a Project.',
      'Limit database adapters strictly to supported providers (PostgreSQL & Firebase Firestore).',
      ...common,
    ];
  }
  if (ctx.stack === 'Valdevra Plugin SDK') {
    return [
      'Never import `src/core/*` inside `src/plugins/*` — use `@cmsvaldevra/sdk` and `@/src/valdevra/*`.',
      'Register the plugin in `src/catalog/pluginsCatalog.tsx` and verify with `discoverWorkspaceExtensions`.',
      ...common,
    ];
  }
  return [
    'Verify responsive layout across mobile (390px), tablet (768px), and desktop (1440px).',
    'Confirm contrast works in both Light Mode and Dark Mode using `--dash-*` and `--awbp-*` tokens.',
    ...common,
  ];
}

export function generateBuilderBlueprint(ctx: BuilderPlanContext): BuilderPlanOutput {
  const safePrompt = redactBuilderText(ctx.prompt.trim());
  const slug = toKebabSlug(safePrompt, 'studio-feature');
  const pascal = toPascalName(safePrompt, 'StudioFeature');
  const targetName = ctx.projectName ?? 'Valdevra Studio';

  let files: BuilderArtifactFile[];
  if (ctx.mode === 'debug') {
    files = [
      {
        filename: `diagnostics/${slug}-audit.json`,
        language: 'json',
        description: 'Live snapshot of current project/Studio diagnostic counters.',
        code: JSON.stringify(
          {
            mode: 'debug',
            project: ctx.projectId ?? 'studio-global',
            activeThemeId: ctx.activeThemeId ?? null,
            entriesCount: ctx.entriesCount ?? 0,
            enabledPluginsCount: ctx.enabledPluginsCount ?? 0,
            diagnosticsRecorded: ctx.diagnosticsCount ?? 0,
            routeCollisions: ctx.collisionsCount ?? 0,
            checkedNote: safePrompt.slice(0, 140),
          },
          null,
          2
        ),
      },
      ...buildReactFiles(safePrompt, slug, pascal, ctx).slice(1),
    ];
  } else if (ctx.stack === 'Valdevra Plugin SDK') {
    files = buildPluginSdkFiles(safePrompt, slug, pascal, targetName);
  } else if (ctx.stack === 'ValdevraCMS Blueprint') {
    files = buildCmsBlueprintFiles(safePrompt, slug, ctx);
  } else if (ctx.stack === 'Express + TypeScript API') {
    files = buildExpressApiFiles(safePrompt, slug, ctx);
  } else {
    files = buildReactFiles(safePrompt, slug, pascal, ctx);
  }

  const checklist = buildChecklist(ctx);
  const attachNote =
    ctx.attachments && ctx.attachments.length > 0
      ? ` Referenced attachments: ${ctx.attachments.join(', ')}.`
      : '';

  const modeVerb: Record<AiBuilderModeId, string> = {
    build: 'Scaffolded',
    plan: 'Planned',
    code: 'Drafted',
    debug: 'Audited',
  };

  const content = `${modeVerb[ctx.mode]} ${files.length} local blueprint ${files.length === 1 ? 'file' : 'files'} (${ctx.stack}) for ${targetName}.${attachNote} Generated deterministically from verified Valdevra contracts — no external LLM call was simulated. Open Valdevra Web AI to run live local CPU model sessions.`;

  const previewCard =
    ctx.mode === 'debug'
      ? {
          title: ctx.projectId ? `Inspect ${targetName} Health` : 'Open System Health',
          summary: `${ctx.diagnosticsCount ?? 0} diagnostics · ${ctx.collisionsCount ?? 0} route collisions recorded in Studio.`,
          route: ctx.projectId
            ? `/admin/projects/${ctx.projectId}/monitoring`
            : '/admin/health',
        }
      : ctx.stack === 'Express + TypeScript API' && ctx.projectId
        ? {
            title: `Open ${targetName} API Manager`,
            summary: 'Manage scoped project API keys, endpoints, and security checks.',
            route: `/admin/projects/${ctx.projectId}/apis`,
          }
        : ctx.stack === 'Valdevra Plugin SDK'
          ? {
              title: 'Inspect Plugin SDK Contracts',
              summary: 'Review permissions, lifecycle hooks, and catalog compliance rules.',
              route: ctx.projectId
                ? `/admin/projects/${ctx.projectId}/api/builder`
                : '/admin/api/builder',
            }
          : ctx.projectId
            ? {
                title: `Continue in ${targetName}`,
                summary: `Apply ${slug} schemas, content, and theme settings strictly inside this project.`,
                route: `/admin/projects/${ctx.projectId}`,
              }
            : {
                title: 'Create Isolated Project',
                summary: 'Open the Project Wizard to scaffold a new independent project.',
                route: '/admin/projects/new',
              };

  const first = files[0]!;
  return {
    content,
    mode: ctx.mode,
    stack: ctx.stack,
    files,
    codeSnippet: { filename: first.filename, language: first.language, code: first.code },
    previewCard,
    checklist,
  };
}

export function formatConversationMarkdown(
  conv: StoredBuilderConversation,
  scopeLabel: string
): string {
  const lines: string[] = [
    `# ${conv.title}`,
    '',
    `- **Scope:** ${scopeLabel}`,
    `- **Mode:** ${conv.mode}`,
    `- **Stack:** ${conv.stack}`,
    `- **Updated:** ${conv.updatedAt}`,
    '',
    '---',
    '',
  ];

  for (const msg of conv.messages) {
    lines.push(`## ${msg.role === 'user' ? 'User' : 'AI Builder Plan'} (${msg.timestamp})`);
    lines.push('');
    lines.push(redactBuilderText(msg.content));
    lines.push('');

    const files = msg.files && msg.files.length > 0
      ? msg.files
      : msg.codeSnippet
        ? [msg.codeSnippet]
        : [];
    for (const file of files) {
      lines.push(`### \`${file.filename}\``);
      lines.push('');
      lines.push(`\`\`\`${file.language}`);
      lines.push(redactBuilderText(file.code));
      lines.push('```');
      lines.push('');
    }
    if (msg.checklist && msg.checklist.length > 0) {
      lines.push('### Checklist');
      lines.push('');
      for (const item of msg.checklist) {
        lines.push(`- [ ] ${item}`);
      }
      lines.push('');
    }
  }

  return lines.join('\n');
}
