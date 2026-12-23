import {
  API_VERSION,
  BUILTIN_NPM_LIBRARIES_META,
  MANDATORY_THEME_SLOTS,
  PluginManifestSchema,
  ResponsiveContractSchema,
  ThemeManifestSchema,
  ThemeTokensSchema,
  checkNpmDependenciesCompatibility,
  safeParseSettingsSchema,
} from '@cmsvaldevra/sdk';
import type {
  ValdevraComplianceCheckItem,
  ValdevraComplianceReport,
  ValdevraPlugin,
  ValdevraResponsiveContract,
  ValdevraTheme,
} from '@cmsvaldevra/sdk';
import { isApiVersionCompatible } from './semver';

function evaluateResponsiveContract(
  targetType: 'plugin' | 'theme',
  responsive: ValdevraResponsiveContract | undefined
): ValdevraComplianceCheckItem {
  const label =
    targetType === 'theme' ? 'Responsive Theme Contract' : 'Responsive Plugin Contract';
  if (!responsive) {
    return {
      id: 'responsive-contract',
      label,
      status: 'warn',
      detail:
        targetType === 'theme'
          ? 'No explicit manifest.responsive contract declared. Declare mobile, tablet, desktop, and ultrawide support with fluidLayout: true.'
          : 'No explicit manifest.responsive contract declared. Containment is enforced by ValdevraSlot, but explicit responsive metadata is recommended.',
    };
  }
  const parsed = ResponsiveContractSchema.safeParse(responsive);
  if (!parsed.success) {
    return {
      id: 'responsive-contract',
      label,
      status: 'fail',
      detail: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '),
    };
  }
  const contract = parsed.data;
  const viewports = new Set(contract.supportedViewports);
  const requiredViewports =
    targetType === 'theme'
      ? (['mobile', 'tablet', 'desktop', 'ultrawide'] as const)
      : (['mobile', 'tablet', 'desktop'] as const);
  const missing = requiredViewports.filter((v) => !viewports.has(v));
  if (!contract.fluidLayout) {
    return {
      id: 'responsive-contract',
      label,
      status: 'fail',
      detail: `Declares fluidLayout: false. All ${targetType}s must use fluid responsive containers without fixed desktop widths.`,
    };
  }
  if (missing.length > 0) {
    return {
      id: 'responsive-contract',
      label,
      status: missing.includes('mobile') ? 'fail' : 'warn',
      detail: `Missing viewport declarations: ${missing.join(', ')}.`,
    };
  }
  if (contract.minViewportPx !== undefined && contract.minViewportPx > 360) {
    return {
      id: 'responsive-contract',
      label,
      status: 'warn',
      detail: `Declares minViewportPx=${contract.minViewportPx}px; recommended minimum is 320px for small phones.`,
    };
  }
  const extras = [
    contract.mobileNavigation ? `nav:${contract.mobileNavigation}` : null,
    contract.touchFriendly ? 'touch-friendly' : null,
    contract.containerQueries ? 'container-queries' : null,
  ].filter(Boolean);
  return {
    id: 'responsive-contract',
    label,
    status: 'pass',
    detail: `Fluid responsive contract verified (${contract.supportedViewports.join(', ')}${extras.length > 0 ? ` · ${extras.join(', ')}` : ''}).`,
  };
}

export function checkPluginCompliance(
  plugin: ValdevraPlugin,
  installedPluginIds?: Set<string>
): ValdevraComplianceReport {
  const items: ValdevraComplianceCheckItem[] = [];
  const manifestResult = PluginManifestSchema.safeParse(plugin.manifest);

  if (manifestResult.success) {
    items.push({
      id: 'manifest-schema',
      label: 'Plugin Manifest Zod Validation',
      status: 'pass',
      detail: `Manifest "${plugin.manifest.id}" v${plugin.manifest.version} matches PluginManifestSchema.`,
    });
  } else {
    items.push({
      id: 'manifest-schema',
      label: 'Plugin Manifest Zod Validation',
      status: 'fail',
      detail: manifestResult.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '),
    });
  }

  const apiVersionOk = isApiVersionCompatible(plugin.manifest?.apiVersion ?? '', API_VERSION);
  items.push({
    id: 'api-version',
    label: 'SDK API Version Compatibility',
    status: apiVersionOk ? 'pass' : 'fail',
    detail: apiVersionOk
      ? `Target apiVersion ${plugin.manifest.apiVersion} is compatible with SDK ${API_VERSION}.`
      : `Target apiVersion "${plugin.manifest?.apiVersion ?? 'missing'}" is incompatible with SDK ${API_VERSION}.`,
  });

  const hasActivate = typeof plugin.onActivate === 'function';
  items.push({
    id: 'lifecycle-activate',
    label: 'Required Lifecycle Hook (onActivate)',
    status: hasActivate ? 'pass' : 'fail',
    detail: hasActivate
      ? 'onActivate(api) lifecycle function is exported.'
      : 'Missing required onActivate(api) function.',
  });

  const perms = plugin.manifest?.permissions ?? [];
  items.push({
    id: 'capability-declarations',
    label: 'Capability Permission Declarations',
    status: perms.length > 0 ? 'pass' : 'warn',
    detail:
      perms.length > 0
        ? `Declares ${perms.length} explicit capability permissions.`
        : 'Declares zero permissions; any protected SDK call will throw ValdevraPermissionError.',
  });

  if (installedPluginIds && plugin.manifest?.dependencies) {
    const missing = Object.keys(plugin.manifest.dependencies).filter(
      (dep) => !installedPluginIds.has(dep)
    );
    items.push({
      id: 'dependencies',
      label: 'Dependency Graph Availability',
      status: missing.length === 0 ? 'pass' : 'fail',
      detail:
        missing.length === 0
          ? 'All declared plugin dependencies are present.'
          : `Missing dependencies: ${missing.join(', ')}.`,
    });
  }

  if (plugin.manifest?.npmDependencies && Object.keys(plugin.manifest.npmDependencies).length > 0) {
    const npmReport = checkNpmDependenciesCompatibility(
      plugin.manifest.npmDependencies,
      BUILTIN_NPM_LIBRARIES_META
    );
    const hasBlockedOrBadVer = npmReport.blocked.length > 0 || npmReport.versionMismatches.length > 0;
    const hasMissing = npmReport.missing.length > 0;
    items.push({
      id: 'npm-dependencies',
      label: 'NPM Library Compatibility (api.libs)',
      status: hasBlockedOrBadVer ? 'fail' : hasMissing ? 'warn' : 'pass',
      detail: npmReport.compatible
        ? `All ${npmReport.satisfied.length} declared npm package(s) match Core Pro bundled versions.`
        : [
            ...npmReport.blocked.map((b) => `Blocked: ${b.name}`),
            ...npmReport.versionMismatches.map((v) => `Version mismatch: ${v.name} (needs ${v.requiredRange}, has ${v.installedVersion})`),
            ...npmReport.missing.map((m) => `Needs host registration: ${m.name}@${m.requiredRange}`),
          ].join('; '),
    });
  }

  const withSettings = plugin as ValdevraPlugin & {
    settingsConfig?: { id: string; schema: Parameters<typeof safeParseSettingsSchema>[0]; defaults: unknown };
  };
  if (withSettings.settingsConfig) {
    const checkResult = safeParseSettingsSchema(
      withSettings.settingsConfig.schema,
      withSettings.settingsConfig.defaults
    );
    const validDefaults = checkResult.success;
    items.push({
      id: 'plugin-settings-contract',
      label: 'Plugin Settings Schema & Defaults',
      status: validDefaults ? 'pass' : 'fail',
      detail: validDefaults
        ? `Settings schema "${withSettings.settingsConfig.id}" defaults validated cleanly.`
        : `Settings defaults failed schema validation for "${withSettings.settingsConfig.id}": ${checkResult.error.message}`,
    });
  }

  if (plugin.manifest?.isCoreSdkPlugin) {
    const exclusiveOk = plugin.manifest.isCoreModule !== true;
    const selfConflict = Boolean(
      plugin.manifest.id && plugin.manifest.conflicts?.[plugin.manifest.id]
    );
    const validCoreMeta = exclusiveOk && !selfConflict;
    items.push({
      id: 'core-sdk-pro-only',
      label: 'Core SDK Pro Exclusivity',
      status: validCoreMeta ? 'pass' : 'fail',
      detail: !exclusiveOk
        ? 'Core SDK Pro modules cannot also mark manifest.isCoreModule = true.'
        : selfConflict
          ? `Core SDK Pro module "${plugin.manifest.id}" cannot list itself in manifest.conflicts.`
          : `Exclusive Core SDK Pro module (${plugin.manifest.coreSubsystem ?? 'Core Pro'}); isolated from user plugins and themes.`,
    });
  }

  items.push(evaluateResponsiveContract('plugin', plugin.manifest?.responsive));

  return {
    targetId: plugin.manifest?.id ?? 'unknown-plugin',
    targetType: 'plugin',
    valid: items.every((item) => item.status !== 'fail'),
    checkedAt: new Date().toISOString(),
    items,
  };
}

export function checkThemeCompliance(theme: ValdevraTheme): ValdevraComplianceReport {
  const items: ValdevraComplianceCheckItem[] = [];
  const manifestResult = ThemeManifestSchema.safeParse(theme.manifest);

  items.push({
    id: 'theme-manifest',
    label: 'Theme Manifest Zod Validation',
    status: manifestResult.success ? 'pass' : 'fail',
    detail: manifestResult.success
      ? `Theme "${theme.manifest.id}" v${theme.manifest.version} matches ThemeManifestSchema.`
      : manifestResult.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '),
  });

  const tokensResult = ThemeTokensSchema.safeParse(theme.tokens);
  items.push({
    id: 'theme-tokens',
    label: 'Scoped Design Tokens Contract',
    status: tokensResult.success ? 'pass' : 'fail',
    detail: tokensResult.success
      ? 'All colors, typography, spacing, and radii tokens are defined for [data-valdevra-surface="frontend"].'
      : tokensResult.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '),
  });

  const apiVersionOk = isApiVersionCompatible(theme.manifest?.apiVersion ?? '', API_VERSION);
  items.push({
    id: 'theme-api-version',
    label: 'SDK API Version Compatibility',
    status: apiVersionOk ? 'pass' : 'fail',
    detail: apiVersionOk
      ? `Target apiVersion ${theme.manifest.apiVersion} is compatible with SDK ${API_VERSION}.`
      : `Incompatible apiVersion "${theme.manifest?.apiVersion ?? 'missing'}".`,
  });

  const requiredTemplates = ['Shell', 'Home', 'Single', 'Page', 'Archive', 'NotFound'] as const;
  const missingTemplates = requiredTemplates.filter(
    (key) => typeof theme.templates?.[key] !== 'function'
  );
  items.push({
    id: 'theme-templates',
    label: 'Required Page Templates',
    status: missingTemplates.length === 0 ? 'pass' : 'fail',
    detail:
      missingTemplates.length === 0
        ? 'All 6 core templates implemented (Shell, Home, Single, Page, Archive, NotFound).'
        : `Missing required template components: ${missingTemplates.join(', ')}.`,
  });

  const hasSearch = typeof theme.templates?.Search === 'function';
  items.push({
    id: 'theme-search-template',
    label: 'Recommended Search Template',
    status: hasSearch ? 'pass' : 'warn',
    detail: hasSearch
      ? 'Implements optional Search template for archive & catalog queries.'
      : 'Optional Search template omitted; Archive fallback will be used.',
  });

  const declaredSlots = new Set(theme.manifest?.supports?.widgetAreas ?? []);
  const missingSlots = MANDATORY_THEME_SLOTS.filter((slot) => !declaredSlots.has(slot));
  items.push({
    id: 'theme-slots',
    label: 'Standard 6-Slot Frontend Contract',
    status: missingSlots.length === 0 ? 'pass' : 'warn',
    detail:
      missingSlots.length === 0
        ? 'Declares all 6 mandatory frontend ValdevraSlot zones.'
        : `Missing recommended frontend slot declarations: ${missingSlots.join(', ')}.`,
  });

  const customizerOk =
    Boolean(theme.customizerSchema) &&
    typeof theme.customizerSchema.safeParse === 'function' &&
    safeParseSettingsSchema(theme.customizerSchema, theme.customizerDefaults).success;
  items.push({
    id: 'theme-customizer',
    label: 'Zod Customizer Schema & Defaults',
    status: customizerOk ? 'pass' : 'fail',
    detail: customizerOk
      ? 'customizerDefaults passes customizerSchema runtime validation.'
      : 'customizerDefaults failed customizerSchema validation.',
  });

  items.push(evaluateResponsiveContract('theme', theme.manifest?.responsive));

  return {
    targetId: theme.manifest?.id ?? 'unknown-theme',
    targetType: 'theme',
    valid: items.every((item) => item.status !== 'fail'),
    checkedAt: new Date().toISOString(),
    items,
  };
}
