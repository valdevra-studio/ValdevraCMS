/**
 * Official JSON Schema (Draft 2020-12) documents for ValdevraCMS Pro portable
 * `.valdevra.json` external plugin and theme packages.
 *
 * Exported directly inside Admin -> Developer API -> SDK Types & Runtime (and
 * via `buildExternalPluginPackageJsonSchema` / `buildExternalThemePackageJsonSchema`)
 * so external IDEs get instant autocomplete and validation with zero backend HTTP APIs.
 */

import { API_VERSION, MANDATORY_THEME_SLOTS } from './types';

const PERMISSION_VALUES = [
  'content:read',
  'content:write',
  'content:schema',
  'hooks:read',
  'hooks:write',
  'ui:slots',
  'ui:menus',
  'ui:notify',
  'commands:register',
  'routes:admin',
  'routes:public',
  'editor:blocks',
  'editor:fields',
  'settings:read',
  'settings:write',
  'storage:read',
  'storage:write',
  'services:register',
  'services:consume',
  'auth:read',
  'auth:manage',
  'media:read',
  'media:write',
  'menus:read',
  'menus:write',
] as const;

const SLOT_VALUES = [
  'frontend.head',
  'frontend.header',
  'frontend.beforeContent',
  'frontend.afterContent',
  'frontend.sidebar',
  'frontend.footer',
  'admin.sidebar.footer',
  'admin.topbar.actions',
  'admin.dashboard.widgets',
  'editor.sidebar',
  'editor.toolbar',
] as const;

const SEMVER_PATTERN = '^\\d+\\.\\d+\\.\\d+(?:-[0-9A-Za-z.-]+)?$';
const KEBAB_ID_PATTERN = '^[a-z0-9]+(?:-[a-z0-9]+)*$';

export function buildExternalPluginPackageJsonSchema(): Record<string, unknown> {
  return {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    $id: `https://valdevracms.dev/schemas/plugin-package-v${API_VERSION}.schema.json`,
    title: 'ValdevraCMS Pro External Plugin Package (.valdevra.json)',
    description: `Standard v1.1 portable external plugin package validated against @cmsvaldevra/sdk v${API_VERSION}.`,
    type: 'object',
    required: ['packageFormat', 'manifest'],
    additionalProperties: false,
    properties: {
      $schema: { type: 'string', description: 'Optional IDE schema URI.' },
      packageFormat: { const: 'valdevra-external-plugin' },
      packageVersion: { enum: ['1.0', '1.1'], default: '1.1' },
      category: { type: 'string', minLength: 1, maxLength: 60 },
      tags: {
        type: 'array',
        maxItems: 12,
        items: { type: 'string', minLength: 1, maxLength: 40 },
      },
      manifest: {
        type: 'object',
        required: ['id', 'name', 'version', 'apiVersion', 'author', 'description', 'permissions'],
        additionalProperties: false,
        properties: {
          id: { type: 'string', minLength: 3, maxLength: 64, pattern: KEBAB_ID_PATTERN },
          name: { type: 'string', minLength: 2, maxLength: 80 },
          version: { type: 'string', pattern: SEMVER_PATTERN },
          apiVersion: { type: 'string', pattern: SEMVER_PATTERN, examples: [API_VERSION] },
          author: { type: 'string', minLength: 2, maxLength: 80 },
          description: { type: 'string', minLength: 4, maxLength: 300 },
          permissions: {
            type: 'array',
            uniqueItems: true,
            items: { enum: [...PERMISSION_VALUES] },
          },
          dependencies: {
            type: 'object',
            additionalProperties: { type: 'string' },
          },
          npmDependencies: {
            type: 'object',
            description:
              'Optional map of verified local npm package names to SemVer ranges (e.g. { "zod": "^4.0.0", "clsx": "^2.1.0" }).',
            additionalProperties: { type: 'string', minLength: 1, maxLength: 64 },
          },
        },
      },
      locales: {
        type: 'object',
        description: 'Locale translation map keyed by ISO language code (e.g. "en", "fr").',
        additionalProperties: {
          type: 'object',
          additionalProperties: { type: 'string', maxLength: 500 },
        },
      },
      settings: {
        type: 'object',
        required: ['title', 'fields'],
        properties: {
          title: { type: 'string', minLength: 2, maxLength: 100 },
          description: { type: 'string', maxLength: 300 },
          fields: {
            type: 'array',
            items: {
              type: 'object',
              required: ['key', 'label', 'type', 'defaultValue'],
              properties: {
                key: { type: 'string', minLength: 1, maxLength: 60 },
                label: { type: 'string', minLength: 1, maxLength: 100 },
                type: { enum: ['boolean', 'string', 'number', 'select'] },
                defaultValue: { type: ['boolean', 'string', 'number'] },
                description: { type: 'string', maxLength: 240 },
                options: {
                  type: 'array',
                  items: {
                    type: 'object',
                    required: ['label', 'value'],
                    properties: {
                      label: { type: 'string', minLength: 1 },
                      value: { type: 'string', minLength: 1 },
                    },
                  },
                },
              },
            },
          },
        },
      },
      features: {
        type: 'object',
        properties: {
          slot: { $ref: '#/$defs/slotFeature' },
          slots: {
            type: 'array',
            maxItems: 8,
            items: { $ref: '#/$defs/slotFeature' },
          },
          adminPage: {
            type: 'object',
            required: ['route', 'menuLabel', 'heading', 'body'],
            properties: {
              route: { type: 'string', pattern: '^/admin/[a-z0-9-/]+$' },
              menuLabel: { type: 'string', minLength: 2, maxLength: 50 },
              heading: { type: 'string', minLength: 2, maxLength: 120 },
              body: { type: 'string', minLength: 2, maxLength: 1000 },
              highlights: { type: 'array', maxItems: 8, items: { type: 'string', maxLength: 180 } },
            },
          },
          publicPage: {
            type: 'object',
            required: ['route', 'title', 'heading', 'body'],
            properties: {
              route: { type: 'string', pattern: '^/(?!admin(?:/|$)|api(?:/|$))[a-z0-9-/]+$' },
              title: { type: 'string', minLength: 2, maxLength: 80 },
              eyebrow: { type: 'string', maxLength: 60 },
              heading: { type: 'string', minLength: 2, maxLength: 120 },
              body: { type: 'string', minLength: 2, maxLength: 2000 },
              ctaLabel: { type: 'string', maxLength: 50 },
              ctaHref: { type: 'string', maxLength: 300 },
            },
          },
          block: {
            type: 'object',
            required: ['type', 'label', 'defaultHeading', 'defaultBody'],
            properties: {
              type: { type: 'string', pattern: KEBAB_ID_PATTERN },
              label: { type: 'string', minLength: 2, maxLength: 60 },
              category: { type: 'string', maxLength: 40 },
              description: { type: 'string', maxLength: 200 },
              defaultHeading: { type: 'string', maxLength: 120 },
              defaultBody: { type: 'string', maxLength: 600 },
              defaultCtaLabel: { type: 'string', maxLength: 50 },
              defaultCtaHref: { type: 'string', maxLength: 300 },
            },
          },
          contentType: {
            type: 'object',
            required: ['id', 'name', 'singularName', 'slugPrefix', 'fields'],
            properties: {
              id: { type: 'string', pattern: KEBAB_ID_PATTERN },
              name: { type: 'string', minLength: 2, maxLength: 60 },
              singularName: { type: 'string', minLength: 2, maxLength: 60 },
              slugPrefix: { type: 'string', pattern: '^/[a-z0-9-/]*$' },
              description: { type: 'string', maxLength: 240 },
              supportsBlocks: { type: 'boolean' },
              supportsI18n: { type: 'boolean' },
              fields: { type: 'array', items: { type: 'object' } },
            },
          },
          command: {
            type: 'object',
            required: ['id', 'label', 'message'],
            properties: {
              id: { type: 'string', minLength: 2, maxLength: 60 },
              label: { type: 'string', minLength: 2, maxLength: 80 },
              message: { type: 'string', minLength: 2, maxLength: 300 },
            },
          },
          serviceKey: { type: 'string', minLength: 3, maxLength: 80 },
        },
      },
    },
    $defs: {
      slotFeature: {
        type: 'object',
        required: ['slotName', 'heading', 'body'],
        properties: {
          slotName: { enum: [...SLOT_VALUES] },
          heading: { type: 'string', minLength: 1, maxLength: 120 },
          body: { type: 'string', minLength: 1, maxLength: 600 },
          badge: { type: 'string', maxLength: 32 },
          tone: { enum: ['neutral', 'info', 'success', 'warning'] },
          ctaLabel: { type: 'string', maxLength: 50 },
          ctaHref: { type: 'string', maxLength: 300 },
          priority: { type: 'number', minimum: 0, maximum: 1000 },
        },
      },
    },
  };
}

export function buildExternalThemePackageJsonSchema(): Record<string, unknown> {
  return {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    $id: `https://valdevracms.dev/schemas/theme-package-v${API_VERSION}.schema.json`,
    title: 'ValdevraCMS Pro External Theme Package (.valdevra.json)',
    description: `Standard v1.1 portable external theme package with mandatory 6 frontend slots, safe CSS tokens, layout presets, and locales (@cmsvaldevra/sdk v${API_VERSION}).`,
    type: 'object',
    required: ['packageFormat', 'manifest', 'tokens', 'customizerDefaults'],
    additionalProperties: false,
    properties: {
      $schema: { type: 'string', description: 'Optional IDE schema URI.' },
      packageFormat: { const: 'valdevra-external-theme' },
      packageVersion: { enum: ['1.0', '1.1'], default: '1.1' },
      category: { type: 'string', minLength: 1, maxLength: 60 },
      tags: {
        type: 'array',
        maxItems: 12,
        items: { type: 'string', minLength: 1, maxLength: 40 },
      },
      manifest: {
        type: 'object',
        required: ['id', 'name', 'version', 'apiVersion', 'author', 'description', 'supports'],
        additionalProperties: false,
        properties: {
          id: { type: 'string', minLength: 3, maxLength: 64, pattern: KEBAB_ID_PATTERN },
          name: { type: 'string', minLength: 2, maxLength: 80 },
          version: { type: 'string', pattern: SEMVER_PATTERN },
          apiVersion: { type: 'string', pattern: SEMVER_PATTERN, examples: [API_VERSION] },
          author: { type: 'string', minLength: 2, maxLength: 80 },
          description: { type: 'string', minLength: 4, maxLength: 300 },
          supports: {
            type: 'object',
            required: ['darkMode', 'menus', 'widgetAreas'],
            properties: {
              darkMode: { type: 'boolean' },
              menus: { type: 'array', items: { type: 'string' } },
              widgetAreas: {
                type: 'array',
                description: `Must include all 6 mandatory frontend slots: ${MANDATORY_THEME_SLOTS.join(', ')}`,
                items: { type: 'string' },
              },
            },
          },
        },
      },
      layout: {
        type: 'object',
        properties: {
          variant: { enum: ['editorial', 'minimal', 'magazine', 'docs', 'portfolio'] },
          headerStyle: { enum: ['classic', 'centered', 'split'] },
          cardColumns: { enum: [1, 2, 3] },
          showSearch: { type: 'boolean' },
          showReadingTime: { type: 'boolean' },
        },
      },
      locales: {
        type: 'object',
        additionalProperties: {
          type: 'object',
          additionalProperties: { type: 'string', maxLength: 300 },
        },
      },
      tokens: {
        type: 'object',
        required: ['colors', 'typography', 'spacing', 'radii'],
        properties: {
          colors: {
            type: 'object',
            required: [
              'background',
              'surface',
              'surfaceMuted',
              'text',
              'textMuted',
              'border',
              'accent',
              'accentText',
            ],
            additionalProperties: false,
            properties: {
              background: { type: 'string', maxLength: 80 },
              surface: { type: 'string', maxLength: 80 },
              surfaceMuted: { type: 'string', maxLength: 80 },
              text: { type: 'string', maxLength: 80 },
              textMuted: { type: 'string', maxLength: 80 },
              border: { type: 'string', maxLength: 80 },
              accent: { type: 'string', maxLength: 80 },
              accentText: { type: 'string', maxLength: 80 },
            },
          },
          typography: {
            type: 'object',
            required: ['displayFont', 'bodyFont', 'monoFont'],
            additionalProperties: false,
            properties: {
              displayFont: { type: 'string', maxLength: 160 },
              bodyFont: { type: 'string', maxLength: 160 },
              monoFont: { type: 'string', maxLength: 160 },
            },
          },
          spacing: {
            type: 'object',
            required: ['containerMax', 'sectionGap'],
            additionalProperties: false,
            properties: {
              containerMax: { type: 'string', maxLength: 40 },
              sectionGap: { type: 'string', maxLength: 40 },
            },
          },
          radii: {
            type: 'object',
            required: ['card', 'button'],
            additionalProperties: false,
            properties: {
              card: { type: 'string', maxLength: 40 },
              button: { type: 'string', maxLength: 40 },
            },
          },
        },
      },
      customizerDefaults: {
        type: 'object',
        required: ['accentColor', 'containerWidth', 'showSidebar'],
        properties: {
          accentColor: { type: 'string', maxLength: 80 },
          containerWidth: { enum: ['1040px', '1200px', '1280px'] },
          showSidebar: { type: 'boolean' },
          heroEyebrow: { type: 'string', maxLength: 80 },
          footerNote: { type: 'string', maxLength: 200 },
        },
      },
    },
  };
}
