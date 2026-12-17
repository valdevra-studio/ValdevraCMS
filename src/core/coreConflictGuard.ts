import {
  type ValdevraNpmCompatibilityReport,
  type ValdevraPlugin,
} from '@cmsvaldevra/sdk';
import {
  isProtectedCoreAdminRoute,
  normalizeRoutePath,
  normalizeShortcut,
  type ActivationResolutionChoice,
  type ConflictResolutionMode,
  type PluginActivationAnalysis,
  type PluginActivationIssue,
  type ProbedPluginFingerprint,
} from './pluginGuard';

export interface CoreStackConflictEntry {
  id: string;
  scope: 'core-sdk-to-module' | 'module-to-module';
  severity: 'block' | 'warning';
  sourceId: string;
  sourceName: string;
  targetId: string;
  targetName: string;
  title: string;
  reason: string;
  recommendation: string;
  exclusiveDomain?: string;
}

export interface CoreConflictAuditReport {
  checkedAt: string;
  valid: boolean;
  coreProActive: boolean;
  safeMode: boolean;
  mode: ConflictResolutionMode;
  activeCoreModuleCount: number;
  blockingConflicts: CoreStackConflictEntry[];
  warnings: CoreStackConflictEntry[];
  summary: string;
}

export interface CoreSdkPolicySnapshot {
  autoTrimSlugs: boolean;
  enforceRevisionNotes: boolean;
  autoGenerateExcerpt: boolean;
  strictPreInstallVerification: boolean;
}

export interface EvaluateCoreModuleConflictsInput {
  incoming: ValdevraPlugin;
  incomingFingerprint: ProbedPluginFingerprint | null;
  activeCoreModules: readonly ValdevraPlugin[];
  activeCoreFingerprints: ReadonlyMap<string, ProbedPluginFingerprint>;
  mode: ConflictResolutionMode;
  coreProActive: boolean;
  safeMode: boolean;
  coreProSettings: CoreSdkPolicySnapshot;
  npmCompatibility?: ValdevraNpmCompatibilityReport | null;
  resolution?: ActivationResolutionChoice;
  linkToCoreProOnResolve?: boolean;
  preExistingIssues?: readonly PluginActivationIssue[];
}

const PROTECTED_CORE_SDK_IDS = new Set([
  'valdevra-core-pro',
  'valdevra-core-content',
  'valdevra-core-admin',
]);

const RESERVED_CORE_EXCLUSIVE_DOMAINS = new Set([
  'core-sdk',
  'core-sdk-pro',
  'core-pro',
  'core-content',
  'core-admin',
  'core-mesh',
  'core-npm-bridge',
]);

const PROTECTED_CORE_CONTENT_TYPE_IDS = new Set(['page', 'post']);

const PROTECTED_CORE_BLOCK_TYPES = new Set([
  'heading',
  'paragraph',
  'image',
  'list',
  'code',
  'quote',
  'divider',
  'video',
]);

const PROTECTED_CORE_COMMAND_IDS = new Set([
  'nav-dashboard',
  'nav-content',
  'nav-media',
  'nav-themes',
  'nav-plugins',
  'nav-developer-api',
  'nav-docs',
  'nav-catalog',
  'nav-users',
  'nav-settings',
  'nav-core-pro',
]);

function normalizeKey(raw: string | undefined): string {
  return (raw ?? '').trim().toLowerCase();
}

export function evaluateCoreModuleConflicts(
  input: EvaluateCoreModuleConflictsInput
): PluginActivationAnalysis {
  const {
    incoming,
    incomingFingerprint,
    activeCoreModules,
    activeCoreFingerprints,
    mode,
    coreProActive,
    safeMode,
    coreProSettings,
    npmCompatibility,
    resolution = 'default',
    linkToCoreProOnResolve = false,
    preExistingIssues = [],
  } = input;

  const incomingId = incoming.manifest.id;
  const incomingName = incoming.manifest.name;
  const issues: PluginActivationIssue[] = [...preExistingIssues];

  // 1. Core SDK Pro Engine Availability & Boundary Gate
  if (safeMode) {
    issues.push({
      id: `core-safe-mode:${incomingId}`,
      severity: 'block',
      kind: 'core-sdk-conflict',
      title: 'Safe Mode Active — Core Modules Paused',
      reason: `Cannot activate Core Module "${incomingName}" while ValdevraCMS Core Pro is running in Safe Mode (?safeMode=true).`,
      recommendation: 'Exit Safe Mode in System Recovery or reload without ?safeMode=true.',
      conflictingPluginId: 'valdevra-core-pro',
      conflictingPluginName: 'ValdevraCMS Core Pro',
      canSmartCoexist: false,
      canReplaceConflict: false,
    });
  } else if (!coreProActive) {
    issues.push({
      id: `core-engine-missing:${incomingId}`,
      severity: 'block',
      kind: 'core-sdk-conflict',
      title: 'ValdevraCMS Core Pro Engine Inactive',
      reason: `Core Module "${incomingName}" exclusively extends ValdevraCMS Core Pro (valdevra-core-pro), which is not active.`,
      recommendation: 'Ensure valdevra-core-pro is registered and active before activating Core Modules.',
      conflictingPluginId: 'valdevra-core-pro',
      conflictingPluginName: 'ValdevraCMS Core Pro',
      canSmartCoexist: false,
      canReplaceConflict: false,
    });
  }

  if (!incoming.manifest.isCoreSdkPlugin || incoming.manifest.isCoreModule === true) {
    issues.push({
      id: `core-boundary:${incomingId}`,
      severity: 'block',
      kind: 'core-sdk-conflict',
      title: 'Invalid Core Module Manifest Boundary',
      reason: `"${incomingName}" must set isCoreSdkPlugin: true and omit isCoreModule: true to run as a Core Module Pro extension.`,
      recommendation: 'Declare isCoreSdkPlugin: true in manifest.ts and keep isCoreModule false/undefined.',
      conflictingPluginId: 'valdevra-core-pro',
      conflictingPluginName: 'ValdevraCMS Core Pro',
      canSmartCoexist: false,
      canReplaceConflict: false,
    });
  }

  if (incoming.manifest.conflicts?.[incomingId]) {
    issues.push({
      id: `core-self-conflict:${incomingId}`,
      severity: 'block',
      kind: 'core-sdk-conflict',
      title: 'Invalid Self-Conflict Declaration',
      reason: `Core Module "${incomingName}" declares a conflict with its own ID (${incomingId}).`,
      recommendation: 'Remove self-reference from manifest.conflicts.',
      canSmartCoexist: false,
      canReplaceConflict: false,
    });
  }

  const incomingDomain = normalizeKey(incoming.manifest.exclusiveDomain);
  if (incomingDomain && RESERVED_CORE_EXCLUSIVE_DOMAINS.has(incomingDomain)) {
    issues.push({
      id: `core-reserved-domain:${incomingId}:${incomingDomain}`,
      severity: 'block',
      kind: 'core-sdk-conflict',
      title: `Reserved Core SDK Domain ("${incomingDomain}")`,
      reason: `Core Module "${incomingName}" declares exclusiveDomain "${incomingDomain}", which is reserved exclusively for ValdevraCMS Core Pro's internal runtime.`,
      recommendation: `Assign a module-scoped exclusiveDomain (for example "core-${incomingId.replace(/^valdevra-core-/, '')}") in manifest.ts.`,
      requestedKey: incomingDomain,
      conflictingPluginId: 'valdevra-core-pro',
      conflictingPluginName: 'ValdevraCMS Core Pro',
      capabilityLabel: incomingDomain,
      canSmartCoexist: false,
      canReplaceConflict: false,
    });
  }

  // 2. Core SDK Pro <-> Core Module Pro Conflict Checks
  for (const coreId of PROTECTED_CORE_SDK_IDS) {
    const coreReason = incoming.manifest.conflicts?.[coreId];
    if (coreReason) {
      issues.push({
        id: `core-sdk-declared:${incomingId}:${coreId}`,
        severity: 'block',
        kind: 'core-sdk-conflict',
        title: `Incompatible with ValdevraCMS Core Pro (${coreId})`,
        reason: coreReason,
        recommendation:
          'This Core Module is explicitly marked incompatible with the active Core SDK Pro runtime and cannot be enabled.',
        conflictingPluginId: coreId,
        conflictingPluginName: 'ValdevraCMS Core Pro',
        canSmartCoexist: false,
        canReplaceConflict: false,
      });
    }
  }

  // NPM Bridge Compatibility against Core Pro Policy
  if (npmCompatibility && !npmCompatibility.compatible) {
    for (const b of npmCompatibility.blocked) {
      issues.push({
        id: `core-npm-blocked:${incomingId}:${b.name}`,
        severity: 'block',
        kind: 'npm-library-blocked',
        title: `Core Pro NPM Policy Blocked "${b.name}"`,
        reason: b.reason,
        recommendation:
          'Remove restricted npm packages from manifest.npmDependencies. Approved endpoints live in Settings -> External APIs.',
        requestedKey: `${b.name}@${b.requiredRange}`,
        conflictingPluginId: 'valdevra-core-pro',
        conflictingPluginName: 'ValdevraCMS Core Pro',
        canSmartCoexist: false,
        canReplaceConflict: false,
      });
    }
    for (const m of npmCompatibility.missing) {
      issues.push({
        id: `core-npm-missing:${incomingId}:${m.name}`,
        severity: 'block',
        kind: 'npm-library-missing',
        title: `Missing Core Pro NPM Library "${m.name}"`,
        reason: m.reason,
        recommendation: `Register "${m.name}" in Core Pro -> NPM Libraries before activating "${incomingName}".`,
        requestedKey: `${m.name}@${m.requiredRange}`,
        conflictingPluginId: 'valdevra-core-pro',
        conflictingPluginName: 'ValdevraCMS Core Pro',
        canSmartCoexist: false,
        canReplaceConflict: false,
      });
    }
    for (const d of npmCompatibility.disabled) {
      issues.push({
        id: `core-npm-disabled:${incomingId}:${d.name}`,
        severity: 'block',
        kind: 'npm-library-missing',
        title: `Disabled Core Pro NPM Library "${d.name}"`,
        reason: d.reason,
        recommendation: `Re-enable "${d.name}" (or enable the NPM Bridge) in Core Pro -> NPM Libraries.`,
        requestedKey: `${d.name}@${d.requiredRange}`,
        conflictingPluginId: 'valdevra-core-pro',
        conflictingPluginName: 'ValdevraCMS Core Pro',
        canSmartCoexist: false,
        canReplaceConflict: false,
      });
    }
    for (const v of npmCompatibility.versionMismatches) {
      issues.push({
        id: `core-npm-version:${incomingId}:${v.name}`,
        severity: 'block',
        kind: 'npm-library-version-mismatch',
        title: `Core Pro NPM SemVer Conflict "${v.name}"`,
        reason: v.reason,
        recommendation: `Update "${v.name}" in manifest.npmDependencies to match Core Pro v${v.installedVersion}.`,
        requestedKey: `${v.name}@${v.requiredRange}`,
        resolvedKey: v.installedVersion ? `${v.name}@${v.installedVersion}` : undefined,
        conflictingPluginId: 'valdevra-core-pro',
        conflictingPluginName: 'ValdevraCMS Core Pro',
        canSmartCoexist: false,
        canReplaceConflict: false,
      });
    }
  }

  // Protected Core SDK Surface Collisions (cannot override Valdevra Core Pro primitives)
  if (incomingFingerprint) {
    for (const schemaId of incomingFingerprint.settingsSchemas) {
      if (PROTECTED_CORE_SDK_IDS.has(schemaId)) {
        issues.push({
          id: `core-protected-settings:${incomingId}:${schemaId}`,
          severity: 'block',
          kind: 'core-sdk-conflict',
          title: `Overrides Protected Core Pro Settings ("${schemaId}")`,
          reason: `"${incomingName}" attempts to overwrite reserved Core SDK Pro settings schema "${schemaId}".`,
          recommendation: `Use your module's own ID ("${incomingId}") for registerSettingsSchema().`,
          requestedKey: schemaId,
          conflictingPluginId: 'valdevra-core-pro',
          conflictingPluginName: 'ValdevraCMS Core Pro',
          canSmartCoexist: false,
          canReplaceConflict: false,
        });
      }
    }

    for (const ctId of incomingFingerprint.contentTypes) {
      if (PROTECTED_CORE_CONTENT_TYPE_IDS.has(ctId)) {
        issues.push({
          id: `core-protected-type:${incomingId}:${ctId}`,
          severity: 'block',
          kind: 'core-sdk-conflict',
          title: `Overrides Protected Core Content Type ("${ctId}")`,
          reason: `"${incomingName}" conflicts with built-in Core SDK Pro content type "${ctId}".`,
          recommendation: 'Register a distinct content type ID or inspect existing types read-only.',
          requestedKey: ctId,
          conflictingPluginId: 'valdevra-core-pro',
          conflictingPluginName: 'ValdevraCMS Core Pro',
          canSmartCoexist: false,
          canReplaceConflict: false,
        });
      }
    }

    for (const blockType of incomingFingerprint.blocks) {
      if (PROTECTED_CORE_BLOCK_TYPES.has(blockType)) {
        issues.push({
          id: `core-protected-block:${incomingId}:${blockType}`,
          severity: 'block',
          kind: 'core-sdk-conflict',
          title: `Overrides Built-in Core Block ("${blockType}")`,
          reason: `"${incomingName}" conflicts with Core SDK Pro built-in block "${blockType}".`,
          recommendation: 'Namespace custom blocks (e.g. "pro-code" or "callouts").',
          requestedKey: blockType,
          conflictingPluginId: 'valdevra-core-pro',
          conflictingPluginName: 'ValdevraCMS Core Pro',
          canSmartCoexist: false,
          canReplaceConflict: false,
        });
      }
    }

    for (const route of incomingFingerprint.adminRoutes) {
      if (isProtectedCoreAdminRoute(route.path)) {
        issues.push({
          id: `core-protected-route:${incomingId}:${route.path}`,
          severity: 'block',
          kind: 'core-route-protected',
          title: `Collides with Protected Core Admin Route (${route.path})`,
          reason: `"${incomingName}" registers admin route "${route.path}", which belongs to ValdevraCMS Core Pro.`,
          recommendation: `Move module admin views under "/admin/${incomingId}" or dock settings in Core Pro.`,
          requestedKey: route.path,
          conflictingPluginId: 'valdevra-core-pro',
          conflictingPluginName: 'ValdevraCMS Core Pro',
          canSmartCoexist: false,
          canReplaceConflict: false,
        });
      }
    }

    for (const cmd of incomingFingerprint.commands) {
      if (PROTECTED_CORE_COMMAND_IDS.has(cmd.id)) {
        issues.push({
          id: `core-protected-cmd:${incomingId}:${cmd.id}`,
          severity: 'block',
          kind: 'core-sdk-conflict',
          title: `Collides with Core SDK Command ("${cmd.id}")`,
          reason: `"${incomingName}" re-registers built-in Core Pro command "${cmd.id}".`,
          recommendation: `Prefix command IDs with "${incomingId}-".`,
          requestedKey: cmd.id,
          conflictingPluginId: 'valdevra-core-pro',
          conflictingPluginName: 'ValdevraCMS Core Pro',
          canSmartCoexist: false,
          canReplaceConflict: false,
        });
      }
    }

    // Policy overlap checks: Strict-block halts concurrent pipeline ownership; Smart mode surfaces cooperative coordination notice
    if (
      mode !== 'coexist-all' &&
      coreProSettings.autoTrimSlugs &&
      incomingId === 'valdevra-core-schema-architect'
    ) {
      const isStrict = mode === 'strict-block';
      issues.push({
        id: `core-policy-slug-overlap:${incomingId}`,
        severity: isStrict ? 'block' : 'warning',
        kind: 'core-sdk-conflict',
        title: isStrict
          ? 'Strict Policy Overlap: Slug Normalization vs Core Pro'
          : 'Coordinated Pipeline: Slug Normalization with Core Pro',
        reason: isStrict
          ? 'Strict Conflict Mode detected both Core Pro ("autoTrimSlugs") and Schema Architect modifying entry slugs during content:beforeSave.'
          : 'Both Core Pro ("autoTrimSlugs") and Schema Architect participate in content:beforeSave slug normalization cooperatively in Smart mode.',
        recommendation: isStrict
          ? 'Disable "Auto-Trim Slugs" in Core Pro -> Content & Blocks or switch Conflict Policy to Smart.'
          : 'Keep Smart mode for cooperative chaining, or disable "Auto-Trim Slugs" in Core Pro if Schema Architect should own slugs exclusively.',
        conflictingPluginId: 'valdevra-core-pro',
        conflictingPluginName: 'ValdevraCMS Core Pro',
        capabilityLabel: 'Slug & Save Pipeline',
        canSmartCoexist: false,
        canReplaceConflict: false,
      });
    }

    if (
      mode !== 'coexist-all' &&
      coreProSettings.enforceRevisionNotes &&
      incomingId === 'valdevra-core-revisions-pro'
    ) {
      const isStrict = mode === 'strict-block';
      issues.push({
        id: `core-policy-rev-overlap:${incomingId}`,
        severity: isStrict ? 'block' : 'warning',
        kind: 'core-sdk-conflict',
        title: isStrict
          ? 'Strict Policy Overlap: Revision Governance vs Core Pro'
          : 'Coordinated Governance: Revisions Pro with Core Pro',
        reason: isStrict
          ? 'Strict Conflict Mode detected both Core Pro ("enforceRevisionNotes") and Revisions Pro managing revision notes and retention caps.'
          : 'Both Core Pro ("enforceRevisionNotes") and Revisions Pro enforce revision governance cleanly in Smart priority order.',
        recommendation: isStrict
          ? 'Turn off "Enforce Revision Notes" in Core Pro -> Admin & Governance or switch Conflict Policy to Smart.'
          : 'Keep Smart mode for layered governance, or turn off "Enforce Revision Notes" in Core Pro if Revisions Pro leads.',
        conflictingPluginId: 'valdevra-core-pro',
        conflictingPluginName: 'ValdevraCMS Core Pro',
        capabilityLabel: 'Revision Governance',
        canSmartCoexist: false,
        canReplaceConflict: false,
      });
    }
  }

  // 3. Core Module Pro <-> Core Module Pro Conflict Checks (even when both work independently)
  for (const active of activeCoreModules) {
    const activeId = active.manifest.id;
    if (activeId === incomingId) continue;

    // 3a. Explicit declared mutual/one-way conflict
    const declaredForward = incoming.manifest.conflicts?.[activeId];
    const declaredReverse = active.manifest.conflicts?.[incomingId];
    if (declaredForward || declaredReverse) {
      issues.push({
        id: `core-mod-declared:${incomingId}:${activeId}`,
        severity: 'block',
        kind: 'core-module-conflict',
        title: `Conflicts with Active Core Module: ${active.manifest.name}`,
        reason: declaredForward ?? declaredReverse ?? `Declared incompatible with "${activeId}".`,
        recommendation: `Deactivate "${active.manifest.name}" or choose Replace to swap in "${incomingName}".`,
        conflictingPluginId: activeId,
        conflictingPluginName: active.manifest.name,
        canSmartCoexist: false,
        canReplaceConflict: true,
      });
    }

    // 3b. Exclusive Domain collision (e.g. two competing cache engines or search providers)
    const activeDomain = normalizeKey(active.manifest.exclusiveDomain);
    if (incomingDomain && activeDomain && incomingDomain === activeDomain) {
      issues.push({
        id: `core-mod-domain:${incomingId}:${activeId}:${incomingDomain}`,
        severity: 'block',
        kind: 'core-module-conflict',
        title: `Competing Core Subsystem (${incomingDomain})`,
        reason: `Both "${incomingName}" and active "${active.manifest.name}" claim the exclusive "${incomingDomain}" Core SDK domain. Running both simultaneously would produce conflicting hooks and services.`,
        recommendation: `Keep "${active.manifest.name}" or replace it with "${incomingName}".`,
        conflictingPluginId: activeId,
        conflictingPluginName: active.manifest.name,
        capabilityLabel: incomingDomain,
        canSmartCoexist: false,
        canReplaceConflict: true,
      });
    }

    // 3c. Dry-run Runtime Footprint Collision (services, commands, settings schemas, blocks, routes)
    const activeFp = activeCoreFingerprints.get(activeId);
    if (!incomingFingerprint || !activeFp) continue;

    for (const svcKey of incomingFingerprint.services) {
      if (activeFp.services.includes(svcKey)) {
        issues.push({
          id: `core-mod-svc:${incomingId}:${activeId}:${svcKey}`,
          severity: 'block',
          kind: 'core-module-conflict',
          title: `Shared Core Service Key Conflict (${svcKey})`,
          reason: `Both "${incomingName}" and "${active.manifest.name}" register Core service "${svcKey}" on api.services.`,
          recommendation: `Replace "${active.manifest.name}" with "${incomingName}" or assign a unique service key.`,
          conflictingPluginId: activeId,
          conflictingPluginName: active.manifest.name,
          requestedKey: svcKey,
          canSmartCoexist: false,
          canReplaceConflict: true,
        });
      }
    }

    for (const schemaId of incomingFingerprint.settingsSchemas) {
      if (activeFp.settingsSchemas.includes(schemaId)) {
        issues.push({
          id: `core-mod-settings:${incomingId}:${activeId}:${schemaId}`,
          severity: 'block',
          kind: 'core-module-conflict',
          title: `Shared Core Settings Schema (${schemaId})`,
          reason: `Both "${incomingName}" and "${active.manifest.name}" register settings schema "${schemaId}".`,
          recommendation: `Replace "${active.manifest.name}" or give each module its own settings schema ID.`,
          conflictingPluginId: activeId,
          conflictingPluginName: active.manifest.name,
          requestedKey: schemaId,
          canSmartCoexist: false,
          canReplaceConflict: true,
        });
      }
    }

    for (const cmd of incomingFingerprint.commands) {
      if (activeFp.commands.some((c) => c.id === cmd.id)) {
        issues.push({
          id: `core-mod-cmd:${incomingId}:${activeId}:${cmd.id}`,
          severity: 'block',
          kind: 'core-module-conflict',
          title: `Duplicate Core Command ID (${cmd.id})`,
          reason: `Both "${incomingName}" and "${active.manifest.name}" register command "${cmd.id}".`,
          recommendation: `Replace "${active.manifest.name}" or rename command "${cmd.id}".`,
          conflictingPluginId: activeId,
          conflictingPluginName: active.manifest.name,
          requestedKey: cmd.id,
          canSmartCoexist: false,
          canReplaceConflict: true,
        });
      }

      const incomingShortcut = normalizeShortcut(cmd.shortcut);
      if (incomingShortcut) {
        const clash = activeFp.commands.find(
          (c) => normalizeShortcut(c.shortcut) === incomingShortcut
        );
        if (clash) {
          issues.push({
            id: `core-mod-shortcut:${incomingId}:${activeId}:${incomingShortcut}`,
            severity: mode === 'strict-block' ? 'block' : 'warning',
            kind: 'shortcut-collision',
            title: `Keyboard Shortcut Overlap (${incomingShortcut})`,
            reason: `"${incomingName}" and "${active.manifest.name}" both bind shortcut "${incomingShortcut}".`,
            recommendation: 'Use unique shortcuts across Core SDK modules.',
            conflictingPluginId: activeId,
            conflictingPluginName: active.manifest.name,
            requestedKey: incomingShortcut,
            canSmartCoexist: false,
            canReplaceConflict: mode === 'strict-block',
          });
        }
      }
    }

    for (const route of incomingFingerprint.adminRoutes) {
      const norm = normalizeRoutePath(route.path);
      if (activeFp.adminRoutes.some((r) => normalizeRoutePath(r.path) === norm)) {
        issues.push({
          id: `core-mod-aroute:${incomingId}:${activeId}:${norm}`,
          severity: 'block',
          kind: 'route-conflict',
          title: `Duplicate Core Admin Route (${norm})`,
          reason: `Both "${incomingName}" and "${active.manifest.name}" register admin route "${norm}".`,
          recommendation: `Replace "${active.manifest.name}" or move to a module-scoped path.`,
          conflictingPluginId: activeId,
          conflictingPluginName: active.manifest.name,
          requestedKey: norm,
          canSmartCoexist: false,
          canReplaceConflict: true,
        });
      }
    }

    for (const route of incomingFingerprint.publicRoutes) {
      const norm = normalizeRoutePath(route.path);
      if (activeFp.publicRoutes.some((r) => normalizeRoutePath(r.path) === norm)) {
        issues.push({
          id: `core-mod-proute:${incomingId}:${activeId}:${norm}`,
          severity: 'block',
          kind: 'route-conflict',
          title: `Duplicate Core Public Route (${norm})`,
          reason: `Both "${incomingName}" and "${active.manifest.name}" register public route "${norm}".`,
          recommendation: `Replace "${active.manifest.name}" or assign distinct route paths.`,
          conflictingPluginId: activeId,
          conflictingPluginName: active.manifest.name,
          requestedKey: norm,
          canSmartCoexist: false,
          canReplaceConflict: true,
        });
      }
    }

    for (const blk of incomingFingerprint.blocks) {
      if (activeFp.blocks.includes(blk)) {
        issues.push({
          id: `core-mod-block:${incomingId}:${activeId}:${blk}`,
          severity: 'block',
          kind: 'core-module-conflict',
          title: `Duplicate Core Block Type (${blk})`,
          reason: `Both "${incomingName}" and "${active.manifest.name}" register block type "${blk}".`,
          recommendation: `Replace "${active.manifest.name}" or namespace the block type.`,
          conflictingPluginId: activeId,
          conflictingPluginName: active.manifest.name,
          requestedKey: blk,
          canSmartCoexist: false,
          canReplaceConflict: true,
        });
      }
    }

    // Mutating filter hook contention (strict-block halts chained content:beforeSave mutations)
    const sharedFilters = incomingFingerprint.filterHooks.filter((fh) =>
      activeFp.filterHooks.includes(fh)
    );
    for (const fh of sharedFilters) {
      if (mode === 'strict-block') {
        issues.push({
          id: `core-mod-filter:${incomingId}:${activeId}:${fh}`,
          severity: 'block',
          kind: 'core-module-conflict',
          title: `Shared Mutating Filter Hook (${fh})`,
          reason: `Strict Conflict Mode blocks both "${incomingName}" and "${active.manifest.name}" mutating filter "${fh}" simultaneously.`,
          recommendation: `Switch Conflict Policy to Smart for cooperative priority chaining, or replace "${active.manifest.name}".`,
          conflictingPluginId: activeId,
          conflictingPluginName: active.manifest.name,
          requestedKey: fh,
          canSmartCoexist: false,
          canReplaceConflict: true,
        });
      }
    }
  }

  // If resolution === 'replace-conflicts' and ONLY replaceable Core Module conflicts remain, filter them out so replacement proceeds
  const effectiveIssues =
    resolution === 'replace-conflicts'
      ? issues.filter((issue) => !(issue.severity === 'block' && issue.canReplaceConflict))
      : issues;

  const blockingIssues = effectiveIssues.filter((i) => i.severity === 'block');
  const autoManagedIssues = effectiveIssues.filter((i) => i.severity === 'auto-managed');
  const warnings = effectiveIssues.filter((i) => i.severity === 'warning');

  const conflictingPluginIds = Array.from(
    new Set(
      blockingIssues
        .filter((i) => i.canReplaceConflict && i.conflictingPluginId)
        .map((i) => i.conflictingPluginId!)
    )
  );

  const hasNonReplaceableBlock = blockingIssues.some((i) => !i.canReplaceConflict);
  const canReplaceConflicts = !hasNonReplaceableBlock && conflictingPluginIds.length > 0;

  const allowed = blockingIssues.length === 0;
  const summary = allowed
    ? `Core Module "${incomingName}" verified with zero blocking Core SDK Pro or module conflicts.`
    : `${blockingIssues.length} Core conflict${blockingIssues.length === 1 ? '' : 's'} detected (${blockingIssues[0]?.title ?? 'Blocked'}).`;

  return {
    pluginId: incomingId,
    pluginName: incomingName,
    pluginVersion: incoming.manifest.version,
    isCoreModuleTarget: true,
    linkToCoreProOnResolve,
    allowed,
    mode,
    summary,
    detectedCapabilities: incoming.manifest.exclusiveDomain
      ? [{ id: incoming.manifest.exclusiveDomain, label: incoming.manifest.exclusiveDomain }]
      : [],
    autoDependencies: [],
    probed: incomingFingerprint,
    issues: effectiveIssues,
    blockingIssues,
    autoManagedIssues,
    warnings,
    conflictingPluginIds,
    canSmartCoexist: false,
    canReplaceConflicts,
    isQuarantinedOnly: false,
    checkedAt: new Date().toISOString(),
  };
}

export function auditCoreStackConflicts(input: {
  activeCoreModules: readonly ValdevraPlugin[];
  activeCoreFingerprints: ReadonlyMap<string, ProbedPluginFingerprint>;
  mode: ConflictResolutionMode;
  coreProActive: boolean;
  safeMode: boolean;
  coreProSettings: CoreSdkPolicySnapshot;
  npmCompatByModule?: ReadonlyMap<string, ValdevraNpmCompatibilityReport>;
}): CoreConflictAuditReport {
  const {
    activeCoreModules,
    activeCoreFingerprints,
    mode,
    coreProActive,
    safeMode,
    coreProSettings,
    npmCompatByModule,
  } = input;

  const blockingMap = new Map<string, CoreStackConflictEntry>();
  const warningMap = new Map<string, CoreStackConflictEntry>();

  for (const mod of activeCoreModules) {
    const others = activeCoreModules.filter((m) => m.manifest.id !== mod.manifest.id);
    const analysis = evaluateCoreModuleConflicts({
      incoming: mod,
      incomingFingerprint: activeCoreFingerprints.get(mod.manifest.id) ?? null,
      activeCoreModules: others,
      activeCoreFingerprints,
      mode,
      coreProActive,
      safeMode,
      coreProSettings,
      npmCompatibility: npmCompatByModule?.get(mod.manifest.id) ?? null,
    });

    for (const issue of analysis.blockingIssues) {
      const targetId = issue.conflictingPluginId ?? 'valdevra-core-pro';
      const pairKey =
        issue.kind === 'core-sdk-conflict' || targetId === 'valdevra-core-pro'
          ? `sdk:${mod.manifest.id}:${issue.title}`
          : [mod.manifest.id, targetId].sort().join('<>') + `:${issue.requestedKey ?? issue.capabilityLabel ?? issue.kind}`;

      if (!blockingMap.has(pairKey)) {
        blockingMap.set(pairKey, {
          id: issue.id,
          scope:
            issue.kind === 'core-sdk-conflict' || PROTECTED_CORE_SDK_IDS.has(targetId)
              ? 'core-sdk-to-module'
              : 'module-to-module',
          severity: 'block',
          sourceId: mod.manifest.id,
          sourceName: mod.manifest.name,
          targetId,
          targetName: issue.conflictingPluginName ?? 'ValdevraCMS Core Pro',
          title: issue.title,
          reason: issue.reason,
          recommendation: issue.recommendation,
          ...(issue.capabilityLabel ? { exclusiveDomain: issue.capabilityLabel } : {}),
        });
      }
    }

    for (const warn of analysis.warnings) {
      const targetId = warn.conflictingPluginId ?? 'valdevra-core-pro';
      const pairKey = [mod.manifest.id, targetId].sort().join('<>') + `:${warn.id}`;
      if (!warningMap.has(pairKey)) {
        warningMap.set(pairKey, {
          id: warn.id,
          scope:
            warn.kind === 'core-sdk-conflict' || PROTECTED_CORE_SDK_IDS.has(targetId)
              ? 'core-sdk-to-module'
              : 'module-to-module',
          severity: 'warning',
          sourceId: mod.manifest.id,
          sourceName: mod.manifest.name,
          targetId,
          targetName: warn.conflictingPluginName ?? 'ValdevraCMS Core Pro',
          title: warn.title,
          reason: warn.reason,
          recommendation: warn.recommendation,
          ...(warn.capabilityLabel ? { exclusiveDomain: warn.capabilityLabel } : {}),
        });
      }
    }
  }

  const blockingConflicts = Array.from(blockingMap.values());
  const warnings = Array.from(warningMap.values());
  const valid = blockingConflicts.length === 0 && coreProActive && !safeMode;

  const summary = !coreProActive
    ? 'ValdevraCMS Core Pro engine is inactive.'
    : safeMode
      ? 'Safe Mode is active — Core Modules are isolated.'
      : blockingConflicts.length === 0
        ? `Verified Core Pro SDK + ${activeCoreModules.length} active Core Module${
            activeCoreModules.length === 1 ? '' : 's'
          } cleanly with 0 blocking conflicts.`
        : `Detected ${blockingConflicts.length} Core conflict${
            blockingConflicts.length === 1 ? '' : 's'
          } across Core SDK Pro and active Core Modules.`;

  return {
    checkedAt: new Date().toISOString(),
    valid,
    coreProActive,
    safeMode,
    mode,
    activeCoreModuleCount: activeCoreModules.length,
    blockingConflicts,
    warnings,
    summary,
  };
}
