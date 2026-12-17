/**
 * Machine-readable local SDK contract specification and token-efficient llms.txt
 * generator for ValdevraCMS Pro (@cmsvaldevra/sdk).
 *
 * ValdevraCMS Pro exposes ZERO external backend HTTP API routes. All extension
 * capabilities run strictly locally through the frozen @cmsvaldevra/sdk bridge,
 * and optional external HTTPS APIs may ONLY be approved visually by an
 * administrator inside Admin -> Settings -> External API Connections.
 */

import {
  API_VERSION,
  MANDATORY_THEME_SLOTS,
  PLUGIN_CACHE_MAX_ENTRIES,
  PLUGIN_JOBS_DEFAULT_CONCURRENCY,
  PLUGIN_JOBS_MAX_QUEUED,
  PLUGIN_SCHEDULER_MAX_TIMERS,
  PLUGIN_STORAGE_MAX_BYTES,
} from './types';

export function buildSdkOpenApiSpec(): Record<string, unknown> {
  return {
    openapi: '3.1.0',
    info: {
      title: 'ValdevraCMS Pro Local Internal SDK Contract',
      version: API_VERSION,
      summary:
        'Local-only internal microkernel SDK specification for user-built ValdevraCMS Pro plugins and themes (zero external backend HTTP APIs).',
      description:
        'ValdevraCMS Pro ships with zero built-in backend HTTP API endpoints. Build plugins and themes strictly against the local @cmsvaldevra/sdk bridge. Optional external HTTPS endpoints are blocked by default unless explicitly added visually inside Admin -> Settings -> External API Connections. Every package undergoes mandatory 6-gate local security and error verification before installation.',
    },
    servers: [],
    paths: {},
    'x-valdevra-architecture': {
      mode: 'local-only-internal-sdk',
      backendHttpApiRoutes: [],
      externalApiPolicy: 'deny-by-default-visual-settings-allowlist-only',
      preInstallVerification: {
        mandatory: true,
        rollbackOnActivationError: true,
        gates: [
          'schema-manifest',
          'security-payload',
          'source-audit',
          'deps-or-theme',
          'sandbox-dry-run',
          'integrity',
        ],
      },
      localSdkHelpers: [
        'verifyExtensionBeforeInstall',
        'scanPayloadSecurity',
        'certifyExternalExtension',
        'auditPluginSourceCode',
        'auditThemeTokens',
        'validateExtensionFolderFiles',
        'isSafeExternalApiUrl',
        'isUrlAllowedByExternalApis',
        'buildExternalPluginPackageJsonSchema',
        'buildExternalThemePackageJsonSchema',
      ],
    },
  };
}

export function buildSdkLlmsTxt(): string {
  return [
    `# ValdevraCMS Pro SDK (@cmsvaldevra/sdk v${API_VERSION})`,
    '',
    '> Zero-core, local-only, permission-sandboxed microkernel extension SDK for user-built plugins and themes. Zero external backend HTTP APIs.',
    '',
    '## Hard Architectural & Security Rules',
    '- Import ONLY from "@cmsvaldevra/sdk" (and React / Zod / Lucide). NEVER import from @valdevra/core, src/core/*, src/modules/*, or sibling extensions.',
    '- ValdevraCMS Pro has ZERO external backend HTTP API routes. Do NOT call /api/* or external servers directly.',
    '- Direct fetch(), XMLHttpRequest, WebSocket, EventSource, navigator.sendBeacon(), and axios calls are flagged as security errors during pre-install auditing.',
    '- Optional external HTTPS APIs are blocked by default and may ONLY be added visually by an administrator in Admin -> Settings -> External API Connections (inspectable via api.settings.getAllowedExternalApis() and api.security.isExternalApiAllowed(url)).',
    '- Set manifest.apiVersion to match host major version ("1.x") with minor <= host minor ("' + API_VERSION + '").',
    '- Declare every capability strictly in manifest.permissions; missing permissions throw ValdevraPermissionError.',
    '- Never set manifest.isCoreModule = true on external extensions.',
    '- Never use eval(), new Function(), .innerHTML =, document.cookie, or inline <script> payloads.',
    `- Themes must define all 6 mandatory widgetAreas: ${MANDATORY_THEME_SLOTS.join(', ')}.`,
    '',
    '## Mandatory Pre-Install Verification (6 Local Gates)',
    '1. Schema, Manifest & Core Protection (Zod, SemVer, API compatibility, blocks core ID overwrites)',
    '2. Payload Security & External API Allowlist Scan (blocks XSS, prototype pollution, unapproved API URLs)',
    '3. Folder Structure & Source Code Audit (blocks core/sibling imports, missing permissions, raw network calls)',
    '4. Plugin Dependency Graph or Theme Tokens & WCAG 2.1 Contrast Audit',
    '5. Isolated Sandbox Runtime Error Dry-Run (activates & disposes cleanly before install)',
    '6. Canonical SHA-256 Integrity Digest & Optional Publisher Signature (+ automatic rollback on live activation error)',
    '',
    '## Runtime Limits & Isolation Guarantees',
    `- Isolated IndexedDB plugin storage bucket: ${Math.round(PLUGIN_STORAGE_MAX_BYTES / (1024 * 1024))} MB max per plugin (schema versioned + migrate()).`,
    `- Scoped TTL LRU memory cache (api.cache): ${PLUGIN_CACHE_MAX_ENTRIES} entries max, auto-cleared on deactivation.`,
    `- Scoped scheduler (api.scheduler): ${PLUGIN_SCHEDULER_MAX_TIMERS} concurrent timers max, error-contained, auto-cancelled on deactivation.`,
    `- Scoped background job queue (api.jobs): ${PLUGIN_JOBS_MAX_QUEUED} queued/active jobs max, concurrency ${PLUGIN_JOBS_DEFAULT_CONCURRENCY}, built-in exponential retry, AbortSignal & auto-cancel on deactivation.`,
    '- All registrations (hooks, events, slots, routes, menus, commands, blocks, services, timers, jobs, disposables) roll back automatically in LIFO order.',
    '',
    '## Canonical Folder Layout',
    '- Plugin: src/plugins/<kebab-id>/{manifest.ts, index.tsx, settings.ts?, types.ts?, components/*, locales/*, assets/*, README.md}',
    '- Theme:  src/themes/<kebab-id>/{manifest.ts, tokens.ts, customizer.ts, templates/index.tsx, index.tsx, components/*, assets/*, README.md}',
    '',
    '## Core Factories & Helpers',
    '- Plugins: defineValdevraPlugin, definePluginManifest, definePluginSettings, definePluginBlock, defineTypedService, defineTypedHook, defineTypedStorageKey',
    '- Themes:  defineValdevraTheme, defineThemeManifest, defineThemeCustomizer, ThemeBlockRenderer, ValdevraSlot, themeTokensToCssVars, formatThemeTokensCssBlock',
    '- Runtime: api.settings.getAllowedExternalApis, api.security.isExternalApiAllowed, api.storage.getTyped/setTyped/update/has, api.jobs.enqueue/list/cancel/cancelAll/stats, api.runtime.hasPermission/getPermissions/getDiagnostics',
    '- Signing: signWebhookPayload, verifyWebhookSignature, signExtensionPackage, verifyExtensionPackageSignature, timingSafeEqualHex (Web Crypto HMAC-SHA256, constant-time)',
    '- Utils:   isSafeExternalApiUrl, isUrlAllowedByExternalApis, createScopedTaskQueue, createRateLimiter, withRetry, resolvePluginLoadOrder, computeReadingTime, extractPlainTextFromBlocks, slugify',
    '- Testing: createMockPluginAPI, testValdevraPlugin (zero-core unit tests)',
    '- Quality: verifyExtensionBeforeInstall, scanPayloadSecurity, certifyExternalExtension, buildGithubActionsCiWorkflow, validateExternalPlugin, validateExternalTheme, auditPluginSourceCode, auditThemeTokens, getContrastRatio, validateExtensionFolderFiles, computePackageIntegrity, verifyPackageIntegrity',
    '',
    '## Local Offline Contract Exports (Admin -> Developer API -> SDK Types & Runtime)',
    '- Export JSON Spec, SDK Handbook (.md), TypeScript Declarations (.d.ts), Draft 2020-12 Plugin/Theme JSON Schemas, and llms.txt directly from the browser with zero HTTP backend dependencies.',
  ].join('\n');
}
