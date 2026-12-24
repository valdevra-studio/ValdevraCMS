import { describe, expect, it } from 'vitest';
import { API_VERSION, validateExternalPlugin, type ValdevraPluginAPI } from '@cmsvaldevra/sdk';
import { valdevraPackagesRegistryPlugin } from '../../plugins/valdevra-packages-registry';
import { REGISTRY_INTERNAL_MODULES } from '../../plugins/valdevra-packages-registry/catalog/internalModules';
import {
  PACKAGE_CATEGORIES,
  PACKAGES_150_BY_ID,
  PACKAGES_150_CATALOG,
} from '../../plugins/valdevra-packages-registry/catalog/packages150';
import {
  calculateOverallProgress,
  compareSemVer,
  computePackageChecksum,
  detectFactoryDuplicates,
  evaluateCompatibility,
  filterAndSortPackages,
  recommendPackagesForBuilder,
  resolveDependencies,
  scanPackageSecurity,
  validateBackupPayload,
} from '../../plugins/valdevra-packages-registry/core/engines';
import { PackagesRegistryController } from '../../plugins/valdevra-packages-registry/core/registryController';
import type { RegistryPackageSpec } from '../../plugins/valdevra-packages-registry/core/types';
import { DEFAULT_PACKAGES_REGISTRY_SETTINGS } from '../../plugins/valdevra-packages-registry/settings';

function createMockPluginApi(): ValdevraPluginAPI {
  const store = new Map<string, unknown>();
  const services = new Map<string, unknown>();
  return {
    manifest: valdevraPackagesRegistryPlugin.manifest,
    storage: {
      get: (k: string) => store.get(k),
      set: (k: string, v: unknown) => {
        store.set(k, v);
      },
      remove: (k: string) => {
        store.delete(k);
      },
      keys: () => Array.from(store.keys()),
    },
    settings: {
      get: (k: string) => (DEFAULT_PACKAGES_REGISTRY_SETTINGS as Record<string, unknown>)[k],
      getAll: () => ({ ...DEFAULT_PACKAGES_REGISTRY_SETTINGS }),
      set: () => {},
      subscribe: () => () => {},
    },
    services: {
      register: (id: string, impl: unknown) => {
        services.set(id, impl);
      },
      get: (id: string) => services.get(id),
    },
    admin: {
      registerRoute: () => {},
      registerMenu: () => {},
      registerSlot: () => {},
    },
    commands: {
      register: () => {},
    },
    hooks: {
      on: () => () => {},
      emit: () => {},
      filter: async (_e: string, v: unknown) => v,
    },
  } as unknown as ValdevraPluginAPI;
}

describe('Valdevra Packages Registry — Master Plugin Suite', () => {
  it('passes SDK contract validation and ships 150 packages, 14 categories, and 34 internal modules', () => {
    const report = validateExternalPlugin(valdevraPackagesRegistryPlugin);
    expect(report.valid).toBe(true);
    expect(PACKAGES_150_CATALOG.length).toBe(150);
    expect(new Set(PACKAGES_150_CATALOG.map((p) => p.id)).size).toBe(150);
    expect(PACKAGE_CATEGORIES.length).toBe(14);
    expect(REGISTRY_INTERNAL_MODULES.length).toBe(34);
  });

  it('keeps honest development status with 11 executable reference modules and 139 tracked specs', () => {
    const executable = PACKAGES_150_CATALOG.filter((p) => p.hasExecutableRuntime);
    expect(executable.length).toBe(11);
    expect(PACKAGES_150_CATALOG.every((p) => p.devStatus !== 'RELEASED')).toBe(true);

    const overall = calculateOverallProgress(PACKAGES_150_CATALOG, {});
    expect(overall.executableCount).toBe(11);
    expect(overall.totalPackages).toBe(150);
    expect(overall.percent).toBeGreaterThan(0);
    expect(overall.percent).toBeLessThan(100);
  });

  it('starts with all 150 packages uninstalled and inactive by default', () => {
    const ctrl = new PackagesRegistryController(createMockPluginApi());
    const diag = ctrl.getDiagnosticsReport('root');
    expect(diag.installedCount).toBe(0);
    expect(diag.activeCount).toBe(0);
    expect(diag.mountedRuntimes.length).toBe(0);
  });

  it('separates Install from Activate strictly', () => {
    const ctrl = new PackagesRegistryController(createMockPluginApi());
    const installRes = ctrl.installPackage('app-feature-flags', { projectId: 'proj-a' });
    expect(installRes.ok).toBe(true);

    let env = ctrl.getProjectEnvironment('proj-a');
    expect(env.packages['app-feature-flags']?.installed).toBe(true);
    expect(env.packages['app-feature-flags']?.active).toBe(false);
    expect(ctrl.getMountedRuntimeIds('proj-a')).toEqual([]);

    const actRes = ctrl.activatePackage('app-feature-flags', { projectId: 'proj-a' });
    expect(actRes.ok).toBe(true);
    env = ctrl.getProjectEnvironment('proj-a');
    expect(env.packages['app-feature-flags']?.active).toBe(true);
    expect(ctrl.getMountedRuntimeIds('proj-a')).toContain('app-feature-flags');
  });

  it('enforces strict per-project isolation between Project A and Project B', () => {
    const ctrl = new PackagesRegistryController(createMockPluginApi());
    ctrl.ensureProject('project-a', 'Project A');
    ctrl.ensureProject('project-b', 'Project B');

    expect(ctrl.installPackage('app-feature-flags', { projectId: 'project-a' }).ok).toBe(true);
    expect(ctrl.activatePackage('app-feature-flags', { projectId: 'project-a' }).ok).toBe(true);
    expect(
      ctrl.configurePackage('app-feature-flags', { defaultFlagState: true }, { projectId: 'project-a' }).ok
    ).toBe(true);

    const envB = ctrl.getProjectEnvironment('project-b');
    expect(envB.packages['app-feature-flags']).toBeUndefined();
    expect(ctrl.getMountedRuntimeIds('project-b')).toEqual([]);

    // Failure in Project A must not affect Project B
    ctrl.installPackage('app-feature-flags', { projectId: 'project-b' });
    ctrl.activatePackage('app-feature-flags', { projectId: 'project-b' });
    ctrl.recordRuntimeFailure('app-feature-flags', 'Crash 1', 'project-a');
    ctrl.recordRuntimeFailure('app-feature-flags', 'Crash 2', 'project-a');

    expect(ctrl.getProjectEnvironment('project-a').packages['app-feature-flags']?.circuitBreakerOpen).toBe(true);
    expect(ctrl.getProjectEnvironment('project-b').packages['app-feature-flags']?.active).toBe(true);
    expect(ctrl.getProjectEnvironment('project-b').packages['app-feature-flags']?.circuitBreakerOpen).toBe(false);
  });

  it('rolls back partial registrations when activation fails midway', () => {
    const ctrl = new PackagesRegistryController(createMockPluginApi());
    ctrl.installPackage('app-health-manager', { projectId: 'tx-proj' });

    const res = ctrl.activatePackage('app-health-manager', {
      projectId: 'tx-proj',
      simulateFailureOnPackageId: 'app-health-manager',
    });
    expect(res.ok).toBe(false);
    expect(res.code).toBe('ACTIVATION_ROLLED_BACK');
    expect(ctrl.getMountedRuntimeIds('tx-proj')).toEqual([]);
    expect(ctrl.getProjectEnvironment('tx-proj').packages['app-core-services']?.active).toBe(false);
    expect(ctrl.getProjectEnvironment('tx-proj').packages['app-health-manager']?.state).toBe('failed');
  });

  it('isolates runtime failures with per-package circuit breaker without disabling unrelated packages', () => {
    const ctrl = new PackagesRegistryController(createMockPluginApi());
    ctrl.installPackage('app-core-services', { projectId: 'p1' });
    ctrl.activatePackage('app-core-services', { projectId: 'p1' });
    ctrl.installPackage('app-feature-flags', { projectId: 'p1' });
    ctrl.activatePackage('app-feature-flags', { projectId: 'p1' });

    ctrl.recordRuntimeFailure('app-feature-flags', 'Boom 1', 'p1');
    ctrl.recordRuntimeFailure('app-feature-flags', 'Boom 2', 'p1');

    const flagsRec = ctrl.getProjectEnvironment('p1').packages['app-feature-flags'];
    expect(flagsRec?.circuitBreakerOpen).toBe(true);
    expect(flagsRec?.active).toBe(false);
    expect(ctrl.getProjectEnvironment('p1').packages['app-core-services']?.active).toBe(true);

    expect(ctrl.activatePackage('app-feature-flags', { projectId: 'p1' }).code).toBe('CIRCUIT_BREAKER_OPEN');
    expect(ctrl.resetCircuitBreaker('app-feature-flags', 'p1').ok).toBe(true);
    expect(ctrl.activatePackage('app-feature-flags', { projectId: 'p1' }).ok).toBe(true);
  });

  it('supports controlled updates with snapshot rollback and safe uninstall confirmation', () => {
    const ctrl = new PackagesRegistryController(createMockPluginApi());
    ctrl.installPackage('app-configuration', { projectId: 'up-proj' });
    ctrl.configurePackage('app-configuration', { environmentProfile: 'staging' }, { projectId: 'up-proj' });
    ctrl.updatePackage('app-configuration', '1.2.0', { projectId: 'up-proj' });

    let rec = ctrl.getProjectEnvironment('up-proj').packages['app-configuration'];
    expect(rec?.installedVersion).toBe('1.2.0');
    expect(rec?.rollbackSnapshots.length).toBe(1);

    ctrl.configurePackage('app-configuration', { environmentProfile: 'production' }, { projectId: 'up-proj' });
    expect(ctrl.rollbackPackage('app-configuration', { projectId: 'up-proj' }).ok).toBe(true);
    rec = ctrl.getProjectEnvironment('up-proj').packages['app-configuration'];
    expect(rec?.installedVersion).toBe('1.0.0');
    expect(rec?.config.environmentProfile).toBe('staging');

    // Requires confirmation when custom config exists
    const blocked = ctrl.uninstallPackage('app-configuration', { projectId: 'up-proj' });
    expect(blocked.ok).toBe(false);
    expect(blocked.code).toBe('DATA_RETENTION_CONFIRM_REQUIRED');

    // Preserve config option retains record un-installed
    expect(
      ctrl.uninstallPackage('app-configuration', { projectId: 'up-proj', preserveConfig: true }).ok
    ).toBe(true);
    expect(ctrl.getProjectEnvironment('up-proj').packages['app-configuration']?.installed).toBe(false);
    expect(ctrl.getProjectEnvironment('up-proj').packages['app-configuration']?.config.environmentProfile).toBe('staging');
  });

  it('resolves DAG order, detects cycles/missing deps, and never auto-installs optional deps', () => {
    const okRes = resolveDependencies(['order-management'], PACKAGES_150_BY_ID);
    expect(okRes.ok).toBe(true);
    expect(okRes.activationOrder.indexOf('ecommerce-core')).toBeLessThan(
      okRes.activationOrder.indexOf('order-management')
    );

    const optRes = resolveDependencies(['app-core-services'], PACKAGES_150_BY_ID);
    expect(optRes.activationOrder).toEqual(['app-core-services']);
    expect(optRes.optionalSuggested).toContain('app-health-manager');

    // Synthetic circular + missing graph
    const synth = new Map<string, RegistryPackageSpec>();
    const make = (id: string, requiredDeps: string[]): RegistryPackageSpec => ({
      ...PACKAGES_150_CATALOG[0]!,
      id,
      name: id,
      requiredDeps,
      optionalDeps: [],
      checksum: computePackageChecksum(`${id}@1.0.0:${requiredDeps.join(',')}:${API_VERSION}`),
    });
    synth.set('pkg-a', make('pkg-a', ['pkg-b']));
    synth.set('pkg-b', make('pkg-b', ['pkg-a']));
    synth.set('pkg-c', make('pkg-c', ['does-not-exist']));

    const cycleRes = resolveDependencies(['pkg-a'], synth);
    expect(cycleRes.ok).toBe(false);
    expect(cycleRes.circular.length).toBeGreaterThan(0);

    const missingRes = resolveDependencies(['pkg-c'], synth);
    expect(missingRes.ok).toBe(false);
    expect(missingRes.missing.some((m) => m.dependencyId === 'does-not-exist')).toBe(true);
  });

  it('enforces honest integrity checksums, detects unsafe code, and evaluates compatibility', () => {
    const tampered: RegistryPackageSpec = {
      ...PACKAGES_150_CATALOG[0]!,
      checksum: 'vdr-0000000000000000',
    };
    const tamperScan = scanPackageSecurity(tampered);
    expect(tamperScan.passed).toBe(false);
    expect(tamperScan.checksumValid).toBe(false);

    const badCodeScan = scanPackageSecurity(PACKAGES_150_CATALOG[0]!, [
      { path: '../evil.ts', content: 'eval("1+1"); const k = "sk_live_12345";' },
    ]);
    expect(badCodeScan.passed).toBe(false);
    expect(badCodeScan.pathTraversalSafe).toBe(false);
    expect(badCodeScan.unsafeApiDetected).toBe(true);
    expect(badCodeScan.secretRiskDetected).toBe(true);

    expect(evaluateCompatibility(PACKAGES_150_CATALOG[0]!, '1.1.0').status).toBe('compatible');
    expect(evaluateCompatibility(PACKAGES_150_CATALOG[0]!, '2.0.0').status).toBe('incompatible');
    expect(compareSemVer('1.2.0', '1.10.0')).toBeLessThan(0);
  });

  it('blocks sensitive packages without approval and rejects unauthorized actors', () => {
    const ctrl = new PackagesRegistryController(createMockPluginApi());

    const noApproval = ctrl.installPackage('payment-gateway-connectors', { projectId: 'pay' });
    expect(noApproval.ok).toBe(false);
    expect(noApproval.code).toBe('APPROVAL_REQUIRED');

    const denied = ctrl.installPackage('app-feature-flags', {
      projectId: 'pay',
      actor: { actor: 'viewer', canManage: false },
    });
    expect(denied.ok).toBe(false);
    expect(denied.code).toBe('UNAUTHORIZED');
    expect(ctrl.getSnapshot().audit.some((a) => a.outcome === 'denied' && a.actor === 'viewer')).toBe(true);

    expect(
      ctrl.installPackage('app-feature-flags', {
        projectId: 'pay',
        actor: { actor: 'scoped-admin', canManage: true, allowedProjects: ['other-proj'] },
      }).code
    ).toBe('UNAUTHORIZED');
  });

  it('runs Package Factory duplicate detection, approval gating, and catalog publishing', () => {
    const ctrl = new PackagesRegistryController(createMockPluginApi());
    const dupes = detectFactoryDuplicates('Invoice Management', 'Create and track invoices and billing', 'business', PACKAGES_150_CATALOG);
    expect(dupes.some((d) => d.id === 'invoice-management')).toBe(true);

    const draftRes = ctrl.createFactoryDraft({
      name: 'Loyalty Rewards Engine',
      category: 'ecommerce',
      description: 'Points ledger, referral rewards, and redemption tiers.',
      requiredDeps: ['app-core-services'],
    });
    expect(draftRes.ok).toBe(true);
    const draft = draftRes.draft!;
    expect(draft.files.length).toBe(6);

    // Must be approved before publishing
    expect(ctrl.publishFactoryDraft(draft.id).code).toBe('APPROVAL_REQUIRED');
    expect(ctrl.approveFactoryDraft(draft.id).ok).toBe(true);
    expect(ctrl.publishFactoryDraft(draft.id).ok).toBe(true);
    expect(ctrl.getCatalog().length).toBe(151);
  });

  it('recommends only a minimal subset for AI Builder and validates backup/restore', () => {
    const recs = recommendPackagesForBuilder(
      'Build an online store with product catalog and cart',
      PACKAGES_150_BY_ID,
      new Set()
    );
    expect(recs.length).toBeGreaterThan(0);
    expect(recs.length).toBeLessThan(15);
    expect(recs.some((r) => r.packageId === 'ecommerce-core')).toBe(true);

    const ctrl = new PackagesRegistryController(createMockPluginApi());
    ctrl.installPackage('app-feature-flags', { projectId: 'bk-proj' });
    const exported = ctrl.exportBackup();
    expect(validateBackupPayload(exported).ok).toBe(true);
    expect(validateBackupPayload('{"schemaVersion":99}').ok).toBe(false);

    const freshCtrl = new PackagesRegistryController(createMockPluginApi());
    expect(freshCtrl.restoreBackup(exported).ok).toBe(true);
    expect(freshCtrl.getProjectEnvironment('bk-proj').packages['app-feature-flags']?.installed).toBe(true);
  });

  it('supports search, category filtering, and sorting across all 150 packages', () => {
    const ctrl = new PackagesRegistryController(createMockPluginApi());
    const env = ctrl.getProjectEnvironment('root');
    const ecom = filterAndSortPackages(ctrl.getCatalog(), { category: 'ecommerce', sortBy: 'name' }, env);
    expect(ecom.length).toBe(10);
    expect(ecom[0]!.name.localeCompare(ecom[1]!.name)).toBeLessThanOrEqual(0);
  });

  it('executes real isolated callable runtimes for all 11 Foundation & validation packages', () => {
    const ctrl = new PackagesRegistryController(createMockPluginApi());
    const ids = [
      'app-core-services',
      'app-configuration',
      'app-module-manager',
      'app-lifecycle',
      'app-feature-flags',
      'app-event-manager',
      'app-service-registry',
      'app-health-manager',
      'app-permissions',
      'app-environment-profiles',
      'data-validation-manager',
    ];

    for (const id of ids) {
      expect(ctrl.installPackage(id, { projectId: 'rt-a' }).ok).toBe(true);
      expect(ctrl.activatePackage(id, { projectId: 'rt-a' }).ok).toBe(true);
      expect(ctrl.getRuntimeActions(id, 'rt-a').length).toBeGreaterThan(0);
      expect(ctrl.getRuntimeHealth(id, 'rt-a')?.ok).toBe(true);
    }

    // Core Services DI isolation
    expect(ctrl.invokeRuntimeAction('app-core-services', 'register', { id: 'svc:only-a' }, 'rt-a').ok).toBe(true);
    ctrl.installPackage('app-core-services', { projectId: 'rt-b' });
    ctrl.activatePackage('app-core-services', { projectId: 'rt-b' });
    expect(ctrl.invokeRuntimeAction('app-core-services', 'get', { id: 'svc:only-a' }, 'rt-b').ok).toBe(false);

    // Feature Flags targeting & kill switch
    ctrl.invokeRuntimeAction('app-feature-flags', 'defineFlag', { key: 'beta', enabled: true, rolloutPercent: 100, roles: ['admin'] }, 'rt-a');
    expect((ctrl.invokeRuntimeAction('app-feature-flags', 'evaluate', { key: 'beta', role: 'viewer' }, 'rt-a').output as { value: boolean }).value).toBe(false);
    expect((ctrl.invokeRuntimeAction('app-feature-flags', 'evaluate', { key: 'beta', role: 'admin' }, 'rt-a').output as { value: boolean }).value).toBe(true);
    ctrl.invokeRuntimeAction('app-feature-flags', 'killSwitch', { key: 'beta', active: true }, 'rt-a');
    expect((ctrl.invokeRuntimeAction('app-feature-flags', 'evaluate', { key: 'beta', role: 'admin' }, 'rt-a').output as { value: boolean }).value).toBe(false);

    // Event Manager emit & replay
    ctrl.invokeRuntimeAction('app-event-manager', 'emit', { channel: 'user:signup', payload: { id: 1 } }, 'rt-a');
    expect((ctrl.invokeRuntimeAction('app-event-manager', 'replay', { channel: 'user:signup' }, 'rt-a').output as { count: number }).count).toBe(1);

    // Permissions RBAC evaluation
    expect((ctrl.invokeRuntimeAction('app-permissions', 'evaluate', { role: 'viewer', resource: 'articles', action: 'write' }, 'rt-a').output as { allowed: boolean }).allowed).toBe(false);
    expect((ctrl.invokeRuntimeAction('app-permissions', 'evaluate', { role: 'editor', resource: 'articles', action: 'write' }, 'rt-a').output as { allowed: boolean }).allowed).toBe(true);

    // Environment Profiles compare & promote
    const cmp = ctrl.invokeRuntimeAction('app-environment-profiles', 'compare', { source: 'staging', target: 'production' }, 'rt-a').output as { diffs: unknown[] };
    expect(cmp.diffs.length).toBeGreaterThan(0);
    expect(ctrl.invokeRuntimeAction('app-environment-profiles', 'promote', { source: 'staging', target: 'production' }, 'rt-a').ok).toBe(true);

    // Data Validation Manager real schema check
    const bad = ctrl.invokeRuntimeAction('data-validation-manager', 'validate', { schema: { email: 'email', age: 'number' }, data: { email: 'bad', age: 'nope' } }, 'rt-a').output as { valid: boolean; errors: unknown[] };
    expect(bad.valid).toBe(false);
    expect(bad.errors.length).toBe(2);

    // Health Manager threshold degradation
    ctrl.invokeRuntimeAction('app-health-manager', 'setProbe', { name: 'db', latencyMs: 500 }, 'rt-a');
    expect(ctrl.getRuntimeHealth('app-health-manager', 'rt-a')?.ok).toBe(false);

    // Clean disposal removes callable runtime
    expect(ctrl.deactivatePackage('data-validation-manager', { projectId: 'rt-a' }).ok).toBe(true);
    expect(ctrl.invokeRuntimeAction('data-validation-manager', 'validate', {}, 'rt-a').ok).toBe(false);
  });
});
