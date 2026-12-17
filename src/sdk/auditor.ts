/**
 * Static Least-Privilege Permission & Security Auditor for @cmsvaldevra/sdk.
 *
 * Scans external plugin TypeScript/TSX source files using safe linear-time checks
 * to detect missing manifest permissions (preventing runtime ValdevraPermissionError),
 * unused declared permissions (enforcing least privilege), architectural boundary
 * violations, and unsafe browser/JS patterns.
 */

import {
  BUILTIN_NPM_LIBRARIES_META,
  extractNpmImportsFromSource,
  isBlockedNpmPackage,
} from './npmLibraries';
import type { ValdevraPermission } from './types';

const BUNDLED_NPM_SET = new Set(BUILTIN_NPM_LIBRARIES_META.map((m) => m.name));

export interface PluginAuditSourceFile {
  relativePath: string;
  content: string;
}

export interface PluginAuditFinding {
  id: string;
  severity: 'error' | 'warning' | 'info';
  category: 'permission' | 'security' | 'architecture' | 'lifecycle';
  file: string;
  message: string;
  recommendation: string;
}

export type PluginAuditRiskLevel = 'low' | 'medium' | 'high';

export interface PluginPermissionAuditReport {
  readonly valid: boolean;
  readonly score: number;
  readonly grade: 'A' | 'B' | 'C' | 'D' | 'F';
  readonly riskLevel: PluginAuditRiskLevel;
  readonly declaredPermissions: ValdevraPermission[];
  readonly detectedPermissions: ValdevraPermission[];
  readonly missingPermissions: ValdevraPermission[];
  readonly unusedPermissions: ValdevraPermission[];
  readonly recommendedPermissions: ValdevraPermission[];
  readonly findings: PluginAuditFinding[];
}

interface PermissionRule {
  pattern: RegExp;
  permissions: readonly ValdevraPermission[];
  label: string;
}

const API_CALL_PERMISSION_RULES: readonly PermissionRule[] = [
  { pattern: /\bapi\.hooks\.(?:addAction|addFilter|applyFilters|applyFiltersAsync)\s*\(/, permissions: ['hooks:read'], label: 'api.hooks read' },
  { pattern: /\bapi\.hooks\.doAction\s*\(/, permissions: ['hooks:write'], label: 'api.hooks.doAction' },
  { pattern: /\bapi\.events\.(?:on|once|onToken|onceToken)\s*\(/, permissions: ['hooks:read'], label: 'api.events subscribe' },
  { pattern: /\bapi\.events\.(?:emit|emitToken)\s*\(/, permissions: ['hooks:write'], label: 'api.events emit' },
  { pattern: /\bapi\.ui\.registerSlot\s*\(/, permissions: ['ui:slots'], label: 'api.ui.registerSlot' },
  { pattern: /\bapi\.ui\.registerAdminMenuItem\s*\(/, permissions: ['ui:menus'], label: 'api.ui.registerAdminMenuItem' },
  { pattern: /\bapi\.ui\.notify\s*\(/, permissions: ['ui:notify'], label: 'api.ui.notify' },
  { pattern: /\bapi\.commands\.registerCommand\s*\(/, permissions: ['commands:register'], label: 'api.commands.registerCommand' },
  { pattern: /\bapi\.routes\.registerAdminRoute\s*\(/, permissions: ['routes:admin'], label: 'api.routes.registerAdminRoute' },
  { pattern: /\bapi\.routes\.registerPublicRoute\s*\(/, permissions: ['routes:public'], label: 'api.routes.registerPublicRoute' },
  { pattern: /\bapi\.content\.registerContentType\s*\(/, permissions: ['content:schema'], label: 'api.content.registerContentType' },
  { pattern: /\bapi\.content\.(?:listContentTypes|query|queryPaginated|count|getById|getBySlug|listRevisions)\s*\(/, permissions: ['content:read'], label: 'api.content read' },
  { pattern: /\bapi\.content\.(?:save|batchSave|publish|unpublish|restoreRevision|delete)\s*\(/, permissions: ['content:write'], label: 'api.content write' },
  { pattern: /\bapi\.content\.duplicate\s*\(/, permissions: ['content:read', 'content:write'], label: 'api.content.duplicate' },
  { pattern: /\bapi\.editor\.registerBlock\s*\(/, permissions: ['editor:blocks'], label: 'api.editor.registerBlock' },
  { pattern: /\bapi\.editor\.registerFieldType\s*\(/, permissions: ['editor:fields'], label: 'api.editor.registerFieldType' },
  { pattern: /\bapi\.settings\.registerSettingsSchema\s*\(/, permissions: ['settings:write'], label: 'api.settings.registerSettingsSchema' },
  { pattern: /\bapi\.settings\.(?:get|getSiteSettings|getThemeConfig|getAllowedExternalApis)\s*\(/, permissions: ['settings:read'], label: 'api.settings read' },
  { pattern: /\bapi\.settings\.update\s*\(/, permissions: ['settings:write'], label: 'api.settings.update' },
  { pattern: /\bapi\.settings\.watch\s*\(/, permissions: ['settings:read', 'hooks:read'], label: 'api.settings.watch' },
  { pattern: /\bapi\.services\.(?:register|registerToken)\s*\(/, permissions: ['services:register'], label: 'api.services register' },
  { pattern: /\bapi\.services\.(?:get|getToken|requireToken)\s*\(/, permissions: ['services:consume'], label: 'api.services consume' },
  { pattern: /\bapi\.storage\.(?:getSchemaVersion|getUsageBytes|has|get|getTyped|getAll|keys)\s*\(/, permissions: ['storage:read'], label: 'api.storage read' },
  { pattern: /\bapi\.storage\.(?:set|setTyped|remove|clear)\s*\(/, permissions: ['storage:write'], label: 'api.storage write' },
  { pattern: /\bapi\.storage\.(?:migrate|update)\s*\(/, permissions: ['storage:read', 'storage:write'], label: 'api.storage read+write' },
  { pattern: /\bapi\.auth\.registerPermission\s*\(/, permissions: ['auth:manage'], label: 'api.auth.registerPermission' },
  { pattern: /\bapi\.auth\.(?:getRoles|listUsers)\s*\(/, permissions: ['auth:read'], label: 'api.auth read' },
  { pattern: /\bapi\.media\.list\s*\(/, permissions: ['media:read'], label: 'api.media.list' },
  { pattern: /\bapi\.media\.(?:add|remove)\s*\(/, permissions: ['media:write'], label: 'api.media write' },
  { pattern: /\bapi\.menus\.list\s*\(/, permissions: ['menus:read'], label: 'api.menus.list' },
  { pattern: /\bapi\.menus\.save\s*\(/, permissions: ['menus:write'], label: 'api.menus.save' },
];

const DECLARATIVE_PLUGIN_RULES: readonly PermissionRule[] = [
  { pattern: /\bsettings\s*:\s*(?:\{|[A-Za-z_]\w*)/, permissions: ['settings:read', 'settings:write', 'hooks:read'], label: 'defineValdevraPlugin.settings' },
  { pattern: /\bservices\s*:\s*(?:async\s*)?\(/, permissions: ['services:register'], label: 'defineValdevraPlugin.services' },
  { pattern: /\bcontentTypes\s*:\s*\[/, permissions: ['content:schema'], label: 'defineValdevraPlugin.contentTypes' },
  { pattern: /\bfieldTypes\s*:\s*\[/, permissions: ['editor:fields'], label: 'defineValdevraPlugin.fieldTypes' },
  { pattern: /\bblocks\s*:\s*(?:async\s*)?\(/, permissions: ['editor:blocks'], label: 'defineValdevraPlugin.blocks' },
  { pattern: /\bslots\s*:\s*(?:async\s*)?\(/, permissions: ['ui:slots'], label: 'defineValdevraPlugin.slots' },
  { pattern: /\badminRoutes\s*:\s*(?:async\s*)?\(/, permissions: ['routes:admin'], label: 'defineValdevraPlugin.adminRoutes' },
  { pattern: /\bpublicRoutes\s*:\s*(?:async\s*)?\(/, permissions: ['routes:public'], label: 'defineValdevraPlugin.publicRoutes' },
  { pattern: /\badminMenus\s*:\s*\[/, permissions: ['ui:menus'], label: 'defineValdevraPlugin.adminMenus' },
  { pattern: /\bcommands\s*:\s*(?:async\s*)?\(/, permissions: ['commands:register'], label: 'defineValdevraPlugin.commands' },
  { pattern: /\bhooks\s*:\s*(?:async\s*)?\(/, permissions: ['hooks:read'], label: 'defineValdevraPlugin.hooks' },
];

interface SecurityPatternRule {
  id: string;
  pattern: RegExp;
  severity: 'error' | 'warning';
  category: 'security' | 'architecture' | 'lifecycle';
  penalty: number;
  message: string;
  recommendation: string;
}

const SECURITY_PATTERN_RULES: readonly SecurityPatternRule[] = [
  {
    id: 'no-eval',
    pattern: /\beval\s*\(/,
    severity: 'error',
    category: 'security',
    penalty: 35,
    message: 'Dynamic eval() execution detected.',
    recommendation: 'Remove eval() and use declarative Zod schemas or pure functions.',
  },
  {
    id: 'no-new-function',
    pattern: /\bnew\s+Function\s*\(/,
    severity: 'error',
    category: 'security',
    penalty: 35,
    message: 'Dynamic Function constructor detected.',
    recommendation: 'Replace dynamic code evaluation with static TypeScript logic.',
  },
  {
    id: 'no-core-import',
    pattern: /from\s+['"][^'"]*(?:\/core\/|@\/src\/core)/,
    severity: 'error',
    category: 'architecture',
    penalty: 30,
    message: 'Direct import from CMS core internals detected.',
    recommendation: 'Import exclusively from "@cmsvaldevra/sdk" to preserve isolation.',
  },
  {
    id: 'no-dangerously-set-html',
    pattern: /\bdangerouslySetInnerHTML\b/,
    severity: 'warning',
    category: 'security',
    penalty: 12,
    message: 'dangerouslySetInnerHTML usage detected.',
    recommendation: 'Always pass HTML through api.security.sanitizeHtml() before rendering, or prefer JSX.',
  },
  {
    id: 'no-inner-html',
    pattern: /\.innerHTML\s*=/,
    severity: 'error',
    category: 'security',
    penalty: 25,
    message: 'Direct DOM .innerHTML assignment detected.',
    recommendation: 'Use React JSX or sanitize markup via api.security.sanitizeHtml().',
  },
  {
    id: 'no-document-cookie',
    pattern: /\bdocument\.cookie\b/,
    severity: 'error',
    category: 'security',
    penalty: 25,
    message: 'Direct document.cookie access detected.',
    recommendation: 'Use api.auth for session context and api.storage for isolated plugin data.',
  },
  {
    id: 'no-raw-storage',
    pattern: /\b(?:window\.)?(?:localStorage|sessionStorage)\b/,
    severity: 'warning',
    category: 'architecture',
    penalty: 10,
    message: 'Unscoped browser localStorage/sessionStorage access detected.',
    recommendation: 'Use api.storage (isolated 2 MB bucket with versioning) or api.cache instead.',
  },
  {
    id: 'no-raw-timers',
    pattern: /(?<!api\.scheduler\.)\b(?:window\.|globalThis\.)?(?:setInterval|setTimeout)\s*\(/,
    severity: 'warning',
    category: 'lifecycle',
    penalty: 8,
    message: 'Unmanaged raw setTimeout/setInterval call detected.',
    recommendation: 'Use api.scheduler.setTimeout / api.scheduler.setInterval so timers auto-dispose on deactivation.',
  },
  {
    id: 'no-javascript-uri',
    pattern: /['"]\s*javascript:/i,
    severity: 'error',
    category: 'security',
    penalty: 30,
    message: 'Unsafe "javascript:" URI literal detected.',
    recommendation: 'Sanitize dynamic URLs via api.security.sanitizeUrl() and use https:// or relative paths.',
  },
  {
    id: 'no-raw-fetch',
    pattern: /\b(?:window\.|globalThis\.)?fetch\s*\(/,
    severity: 'error',
    category: 'security',
    penalty: 30,
    message: 'Direct external fetch() network call detected.',
    recommendation:
      'Use internal @cmsvaldevra/sdk APIs. External APIs are blocked by default unless explicitly approved visually in Admin -> Settings -> External APIs.',
  },
  {
    id: 'no-raw-xhr',
    pattern: /\bnew\s+XMLHttpRequest\s*\(/,
    severity: 'error',
    category: 'security',
    penalty: 30,
    message: 'Direct XMLHttpRequest network call detected.',
    recommendation:
      'Remove direct XHR network requests and rely on internal @cmsvaldevra/sdk capabilities.',
  },
  {
    id: 'no-raw-websocket',
    pattern: /\bnew\s+(?:WebSocket|EventSource)\s*\(/,
    severity: 'error',
    category: 'security',
    penalty: 25,
    message: 'Direct WebSocket or EventSource external connection detected.',
    recommendation:
      'Remove unapproved external sockets; use api.events for reactive intra-CMS messaging.',
  },
  {
    id: 'no-raw-beacon',
    pattern: /\bnavigator\.sendBeacon\s*\(/,
    severity: 'error',
    category: 'security',
    penalty: 25,
    message: 'Direct navigator.sendBeacon() external request detected.',
    recommendation:
      'Remove outbound beacon calls to prevent unapproved data exfiltration.',
  },
  {
    id: 'no-axios',
    pattern: /(?:from\s+['"]axios['"]|\baxios\s*\.\s*(?:get|post|put|patch|delete|request)\s*\()/i,
    severity: 'error',
    category: 'security',
    penalty: 30,
    message: 'External HTTP client (axios) usage detected.',
    recommendation:
      'Remove external HTTP client libraries and build exclusively against @cmsvaldevra/sdk.',
  },
];

const PRIVILEGED_PERMISSIONS = new Set<ValdevraPermission>([
  'auth:manage',
  'content:schema',
  'content:write',
  'settings:write',
  'storage:write',
]);

/**
 * Strips single-line and block comments safely without backtracking ReDoS risk
 * so commented examples do not cause false positives during static scanning.
 */
function stripComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/(^|[^:\\])\/\/[^\n]*/g, '$1 ');
}

function gradeFromScore(score: number): 'A' | 'B' | 'C' | 'D' | 'F' {
  if (score >= 90) return 'A';
  if (score >= 80) return 'B';
  if (score >= 65) return 'C';
  if (score >= 50) return 'D';
  return 'F';
}

/**
 * Audits one or more external plugin source files against declared `manifest.permissions`.
 */
export function auditPluginSourceCode(
  sourceOrFiles: string | readonly PluginAuditSourceFile[],
  declaredPermissions: readonly ValdevraPermission[]
): PluginPermissionAuditReport {
  const files: readonly PluginAuditSourceFile[] =
    typeof sourceOrFiles === 'string'
      ? [{ relativePath: 'index.tsx', content: sourceOrFiles }]
      : sourceOrFiles;

  const declared = Array.from(new Set(declaredPermissions));
  const declaredSet = new Set<ValdevraPermission>(declared);
  const detectedSet = new Set<ValdevraPermission>();
  const detectedSources = new Map<ValdevraPermission, { file: string; label: string }>();
  const findings: PluginAuditFinding[] = [];
  let score = 100;

  for (const file of files) {
    const cleaned = stripComments(file.content);

    for (const rule of API_CALL_PERMISSION_RULES) {
      if (rule.pattern.test(cleaned)) {
        for (const perm of rule.permissions) {
          detectedSet.add(perm);
          if (!detectedSources.has(perm)) {
            detectedSources.set(perm, { file: file.relativePath, label: rule.label });
          }
        }
      }
    }

    if (/\bdefineValdevraPlugin\s*(?:<[^>]+>\s*)?\(/.test(cleaned)) {
      for (const rule of DECLARATIVE_PLUGIN_RULES) {
        if (rule.pattern.test(cleaned)) {
          for (const perm of rule.permissions) {
            detectedSet.add(perm);
            if (!detectedSources.has(perm)) {
              detectedSources.set(perm, { file: file.relativePath, label: rule.label });
            }
          }
        }
      }
    }

    for (const sec of SECURITY_PATTERN_RULES) {
      if (sec.pattern.test(cleaned)) {
        // Reduce dangerouslySetInnerHTML penalty to info if sanitizeHtml is visibly called in the same file
        if (sec.id === 'no-dangerously-set-html' && /sanitizeHtml\s*\(/.test(cleaned)) {
          findings.push({
            id: `${sec.id}-sanitized`,
            severity: 'info',
            category: 'security',
            file: file.relativePath,
            message: 'dangerouslySetInnerHTML detected alongside sanitizeHtml(). Verify every injected string is sanitized.',
            recommendation: 'Keep sanitizeHtml() applied directly at the dangerouslySetInnerHTML boundary.',
          });
          continue;
        }
        score -= sec.penalty;
        findings.push({
          id: sec.id,
          severity: sec.severity,
          category: sec.category,
          file: file.relativePath,
          message: sec.message,
          recommendation: sec.recommendation,
        });
      }
    }

    // Verify bare npm imports and api.libs.* package requests against Core Pro policy
    const npmSpecs = extractNpmImportsFromSource(cleaned);
    for (const spec of npmSpecs) {
      const block = isBlockedNpmPackage(spec);
      if (block.blocked) {
        score -= 30;
        findings.push({
          id: `blocked-npm-${spec}`,
          severity: 'error',
          category: 'security',
          file: file.relativePath,
          message: `Blocked npm package "${spec}" referenced in plugin source.`,
          recommendation:
            block.reason ??
            'Remove the restricted package and use verified local npm libraries via api.libs.',
        });
      } else if (!BUNDLED_NPM_SET.has(spec)) {
        findings.push({
          id: `unbundled-npm-${spec}`,
          severity: 'info',
          category: 'architecture',
          file: file.relativePath,
          message: `External npm package "${spec}" is not pre-bundled in Core Pro defaults.`,
          recommendation: `Install "${spec}" locally in the host workspace, declare it in manifest.npmDependencies, and register it via kernel.registerNpmLibrary().`,
        });
      }
    }
  }

  // `services.has` / `services.listKeys` accept either services:consume or services:register
  const combinedSource = files.map((f) => stripComments(f.content)).join('\n');
  if (
    /\bapi\.services\.(?:has|listKeys)\s*\(/.test(combinedSource) &&
    !detectedSet.has('services:consume') &&
    !detectedSet.has('services:register')
  ) {
    detectedSet.add(declaredSet.has('services:register') ? 'services:register' : 'services:consume');
  }

  const detected = Array.from(detectedSet).sort();
  const missingPermissions = detected.filter((p) => {
    if (p === 'auth:read' && declaredSet.has('auth:manage')) return false;
    return !declaredSet.has(p);
  });
  const unusedPermissions = declared
    .filter((p) => !detectedSet.has(p))
    .sort();

  for (const perm of missingPermissions) {
    const origin = detectedSources.get(perm);
    score -= 15;
    findings.push({
      id: `missing-perm-${perm}`,
      severity: 'error',
      category: 'permission',
      file: origin?.file ?? 'manifest.ts',
      message: `Missing manifest permission "${perm}" required by ${origin?.label ?? 'SDK call'}.`,
      recommendation: `Add "${perm}" to manifest.permissions to prevent runtime ValdevraPermissionError.`,
    });
  }

  for (const perm of unusedPermissions) {
    const isPrivileged = PRIVILEGED_PERMISSIONS.has(perm);
    score -= isPrivileged ? 6 : 3;
    findings.push({
      id: `unused-perm-${perm}`,
      severity: 'warning',
      category: 'permission',
      file: 'manifest.ts',
      message: `Unused declared permission "${perm}" (${isPrivileged ? 'privileged write capability' : 'read/UI capability'}).`,
      recommendation: `Remove "${perm}" from manifest.permissions to follow least-privilege isolation.`,
    });
  }

  const clampedScore = Math.max(0, Math.min(100, score));
  const hasErrors = findings.some((f) => f.severity === 'error');
  const riskLevel: PluginAuditRiskLevel =
    clampedScore < 65 || findings.some((f) => f.category === 'security' && f.severity === 'error')
      ? 'high'
      : clampedScore < 88 || missingPermissions.length > 0 || unusedPermissions.some((p) => PRIVILEGED_PERMISSIONS.has(p))
        ? 'medium'
        : 'low';

  return Object.freeze({
    valid: !hasErrors,
    score: clampedScore,
    grade: gradeFromScore(clampedScore),
    riskLevel,
    declaredPermissions: declared.sort(),
    detectedPermissions: detected,
    missingPermissions,
    unusedPermissions,
    recommendedPermissions: detected,
    findings,
  });
}
