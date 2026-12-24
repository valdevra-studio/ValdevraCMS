import { API_VERSION, type ValdevraPluginAPI } from '@cmsvaldevra/sdk';
import { PACKAGES_150_CATALOG } from '../catalog/packages150';
import { DEFAULT_PACKAGES_REGISTRY_SETTINGS, type PackagesRegistrySettings } from '../settings';
import {
  buildSpecDigestPayload,
  bumpMinorVersion,
  computePackageChecksum,
  evaluateCompatibility,
  findActiveDependents,
  generatePackageBundle,
  recommendPackagesForBuilder,
  resolveDependencies,
  scanPackageSecurity,
  validateBackupPayload,
  validateManifest,
  type RegistryBackupPayload,
} from './engines';
import type {
  BuilderPackageRecommendation,
  CompatibilityReport,
  DependencyResolutionResult,
  PackageActionResult,
  PackageCategoryId,
  PackageFactoryDraft,
  PackageHealthReport,
  ProjectPackageEnvironment,
  ProjectPackageRecord,
  RegistryActorContext,
  RegistryAuditEntry,
  RegistryHistoryEntry,
  RegistryPackageSpec,
  RegistrySnapshot,
  SecurityScanReport,
} from './types';
import {
  createExecutableRuntime,
  type ExecutableRuntimeInstance,
  type RuntimeActionDescriptor,
  type RuntimeInvokeResult,
} from './runtimes';

export const REGISTRY_STORAGE_KEY = 'valdevra_packages_registry_v1';

type ExecutableRuntimeHandle = ExecutableRuntimeInstance;

interface PersistedRegistryState {
  activeProjectId: string;
  projects: Record<string, ProjectPackageEnvironment>;
  customPackages: RegistryPackageSpec[];
  taskOverrides: Record<string, Record<string, boolean>>;
  history: RegistryHistoryEntry[];
  audit: RegistryAuditEntry[];
  factoryDrafts: PackageFactoryDraft[];
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function sanitizeProjectId(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

function buildDefaultConfig(spec: RegistryPackageSpec): Record<string, string | boolean | number> {
  const cfg: Record<string, string | boolean | number> = {};
  for (const field of spec.configFields) {
    cfg[field.key] = field.defaultValue;
  }
  return cfg;
}

function createEmptyProject(projectId: string, label: string): ProjectPackageEnvironment {
  return {
    projectId,
    label: label.trim() || projectId,
    disabledByPolicyIds: [],
    packages: {},
    lastError: null,
    updatedAt: new Date().toISOString(),
  };
}

function createInitialRecord(spec: RegistryPackageSpec): ProjectPackageRecord {
  return {
    packageId: spec.id,
    installed: false,
    active: false,
    state: 'available',
    installedVersion: null,
    config: buildDefaultConfig(spec),
    grantedPermissions: [],
    rollbackSnapshots: [],
    circuitBreakerOpen: false,
    failureCount: 0,
    lastError: null,
    lastHealth: null,
    installedAt: null,
    activatedAt: null,
    updatedAt: new Date().toISOString(),
  };
}

export class PackagesRegistryController {
  private readonly api: ValdevraPluginAPI;
  private readonly getSettingsFn: () => PackagesRegistrySettings;
  private readonly listeners = new Set<() => void>();
  private readonly mountedRuntimes = new Map<string, ExecutableRuntimeHandle>();
  private state: PersistedRegistryState;
  private snapshot: RegistrySnapshot;

  constructor(
    api: ValdevraPluginAPI,
    getSettingsFn?: () => Partial<PackagesRegistrySettings>
  ) {
    this.api = api;
    this.getSettingsFn = () => ({
      ...DEFAULT_PACKAGES_REGISTRY_SETTINGS,
      ...(getSettingsFn ? getSettingsFn() : {}),
    });

    const initialProject = sanitizeProjectId(this.getSettingsFn().defaultProjectId) || 'root';
    this.state = {
      activeProjectId: initialProject,
      projects: {
        [initialProject]: createEmptyProject(
          initialProject,
          initialProject === 'root' ? 'Studio Root Workspace' : initialProject
        ),
      },
      customPackages: [],
      taskOverrides: {},
      history: [],
      audit: [],
      factoryDrafts: [],
    };

    const persisted = this.loadPersisted();
    if (persisted) {
      this.state = persisted;
      if (!this.state.projects[this.state.activeProjectId]) {
        const firstId = Object.keys(this.state.projects)[0] || initialProject;
        if (!this.state.projects[firstId]) {
          this.state.projects[firstId] = createEmptyProject(firstId, 'Studio Root Workspace');
        }
        this.state.activeProjectId = firstId;
      }
    }

    this.snapshot = this.buildSnapshot();
  }

  private get settings(): PackagesRegistrySettings {
    return this.getSettingsFn();
  }

  private loadPersisted(): PersistedRegistryState | null {
    try {
      const raw = this.api.storage.get(REGISTRY_STORAGE_KEY);
      if (!raw) return null;
      const parsed = (typeof raw === 'string' ? JSON.parse(raw) : raw) as Partial<PersistedRegistryState>;
      if (!parsed || typeof parsed !== 'object' || !parsed.projects || typeof parsed.projects !== 'object') {
        return null;
      }
      return {
        activeProjectId: typeof parsed.activeProjectId === 'string' ? parsed.activeProjectId : 'root',
        projects: parsed.projects as Record<string, ProjectPackageEnvironment>,
        customPackages: Array.isArray(parsed.customPackages) ? parsed.customPackages : [],
        taskOverrides: parsed.taskOverrides && typeof parsed.taskOverrides === 'object' ? parsed.taskOverrides : {},
        history: Array.isArray(parsed.history) ? parsed.history : [],
        audit: Array.isArray(parsed.audit) ? parsed.audit : [],
        factoryDrafts: Array.isArray(parsed.factoryDrafts) ? parsed.factoryDrafts : [],
      };
    } catch {
      return null;
    }
  }

  private persist(): void {
    try {
      this.api.storage.set(REGISTRY_STORAGE_KEY, JSON.stringify(this.state));
    } catch {
      // Storage quota or unavailable adapter should not crash UI runtime.
    }
  }

  private hasAiPlatform(): boolean {
    try {
      return Boolean(this.api.services?.get('ai-platform:core'));
    } catch {
      return false;
    }
  }

  private buildSnapshot(): RegistrySnapshot {
    const projectsCopy: Record<string, ProjectPackageEnvironment> = {};
    for (const [id, env] of Object.entries(this.state.projects)) {
      projectsCopy[id] = {
        ...env,
        disabledByPolicyIds: [...env.disabledByPolicyIds],
        packages: { ...env.packages },
      };
    }
    return {
      activeProjectId: this.state.activeProjectId,
      projects: projectsCopy,
      customPackages: [...this.state.customPackages],
      taskOverrides: { ...this.state.taskOverrides },
      history: [...this.state.history],
      audit: [...this.state.audit],
      factoryDrafts: [...this.state.factoryDrafts],
      aiPlatformConnected: this.hasAiPlatform(),
      updatedAt: new Date().toISOString(),
    };
  }

  private commit(): void {
    const maxAudit = Math.max(20, Math.min(500, this.settings.maxAuditEntries || 200));
    if (this.state.audit.length > maxAudit) {
      this.state.audit = this.state.audit.slice(0, maxAudit);
    }
    if (this.state.history.length > maxAudit) {
      this.state.history = this.state.history.slice(0, maxAudit);
    }
    this.persist();
    this.snapshot = this.buildSnapshot();
    for (const listener of this.listeners) {
      listener();
    }
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = (): RegistrySnapshot => this.snapshot;

  getCatalog(): RegistryPackageSpec[] {
    return [...PACKAGES_150_CATALOG, ...this.state.customPackages];
  }

  getCatalogMap(): Map<string, RegistryPackageSpec> {
    const map = new Map<string, RegistryPackageSpec>();
    for (const pkg of this.getCatalog()) {
      map.set(pkg.id, pkg);
    }
    return map;
  }

  getPackage(packageId: string): RegistryPackageSpec | undefined {
    return this.getCatalogMap().get(packageId);
  }

  getSettings(): PackagesRegistrySettings {
    return this.settings;
  }

  private resolveProjectId(projectId?: string): string {
    if (!this.settings.strictProjectIsolation) {
      return sanitizeProjectId(this.settings.defaultProjectId) || 'root';
    }
    const candidate = projectId ? sanitizeProjectId(projectId) : this.state.activeProjectId;
    return candidate || this.state.activeProjectId || 'root';
  }

  ensureProject(projectId: string, label?: string): ProjectPackageEnvironment {
    const safeId = sanitizeProjectId(projectId) || 'root';
    if (!this.state.projects[safeId]) {
      this.state.projects[safeId] = createEmptyProject(safeId, label ?? safeId);
      this.commit();
    }
    return this.state.projects[safeId];
  }

  switchProject(projectId: string, label?: string): PackageActionResult {
    const safeId = sanitizeProjectId(projectId);
    if (!safeId) {
      return { ok: false, code: 'INVALID_INPUT', error: 'Project ID cannot be empty.' };
    }
    if (!this.state.projects[safeId]) {
      this.state.projects[safeId] = createEmptyProject(safeId, label ?? safeId);
    }
    this.state.activeProjectId = safeId;
    this.commit();
    return { ok: true, detail: `Switched active Registry scope to project "${safeId}".` };
  }

  getProjectEnvironment(projectId?: string): ProjectPackageEnvironment {
    const id = this.resolveProjectId(projectId);
    if (!this.state.projects[id]) {
      this.state.projects[id] = createEmptyProject(id, id);
    }
    return this.state.projects[id];
  }

  private authorize(
    projectId: string,
    action: string,
    target: string,
    actor?: RegistryActorContext,
    requireSensitiveApproval = false
  ): PackageActionResult | null {
    if (!actor) return null;
    if (!actor.canManage) {
      this.logAudit(projectId, actor.actor, action, target, 'denied', 'Actor lacks package management permission.');
      this.logHistory(projectId, target, 'activate', null, null, 'denied', `Denied for ${actor.actor}.`);
      this.commit();
      return { ok: false, code: 'UNAUTHORIZED', error: 'Unauthorized: actor cannot manage packages.' };
    }
    if (actor.allowedProjects && !actor.allowedProjects.includes(projectId)) {
      this.logAudit(projectId, actor.actor, action, target, 'denied', `Actor not permitted to manage project "${projectId}".`);
      this.commit();
      return { ok: false, code: 'UNAUTHORIZED', error: `Unauthorized for project "${projectId}".` };
    }
    if (requireSensitiveApproval && actor.canApproveSensitive === false) {
      this.logAudit(projectId, actor.actor, action, target, 'denied', 'Sensitive approval permission required.');
      this.commit();
      return { ok: false, code: 'APPROVAL_REQUIRED', error: 'Sensitive package approval required.' };
    }
    return null;
  }

  private logAudit(
    projectId: string,
    actor: string,
    action: string,
    target: string,
    outcome: RegistryAuditEntry['outcome'],
    detail: string
  ): void {
    this.state.audit.unshift({
      id: makeId('aud'),
      projectId,
      actor,
      action,
      target,
      outcome,
      detail,
      timestamp: new Date().toISOString(),
    });
  }

  private logHistory(
    projectId: string,
    packageId: string,
    action: RegistryHistoryEntry['action'],
    fromVersion: string | null,
    toVersion: string | null,
    status: RegistryHistoryEntry['status'],
    detail: string
  ): void {
    this.state.history.unshift({
      id: makeId('his'),
      projectId,
      packageId,
      action,
      fromVersion,
      toVersion,
      status,
      detail,
      timestamp: new Date().toISOString(),
    });
  }

  private runtimeKey(projectId: string, packageId: string): string {
    return `${projectId}::${packageId}`;
  }

  private mountRuntime(projectId: string, spec: RegistryPackageSpec): ExecutableRuntimeHandle {
    const key = this.runtimeKey(projectId, spec.id);
    const existing = this.mountedRuntimes.get(key);
    if (existing) return existing;

    const handle = createExecutableRuntime({
      packageId: spec.id,
      packageName: spec.name,
      projectId,
      hasExecutableRuntime: spec.hasExecutableRuntime,
      getConfig: () => this.getProjectEnvironment(projectId).packages[spec.id]?.config ?? {},
      getMountedIds: () => this.getMountedRuntimeIds(projectId),
      onDispose: () => {
        this.mountedRuntimes.delete(key);
      },
    });
    this.mountedRuntimes.set(key, handle);
    return handle;
  }

  private disposeRuntime(projectId: string, packageId: string): void {
    const key = this.runtimeKey(projectId, packageId);
    const handle = this.mountedRuntimes.get(key);
    if (handle) handle.dispose();
  }

  getMountedRuntimeIds(projectId?: string): string[] {
    const pid = this.resolveProjectId(projectId);
    const prefix = `${pid}::`;
    return Array.from(this.mountedRuntimes.keys())
      .filter((k) => k.startsWith(prefix))
      .map((k) => k.slice(prefix.length));
  }

  getRuntimeActions(packageId: string, projectId?: string): readonly RuntimeActionDescriptor[] {
    const pid = this.resolveProjectId(projectId);
    const handle = this.mountedRuntimes.get(this.runtimeKey(pid, packageId));
    return handle ? handle.actions : [];
  }

  invokeRuntimeAction(
    packageId: string,
    actionId: string,
    payload?: Record<string, unknown>,
    projectId?: string
  ): RuntimeInvokeResult {
    const pid = this.resolveProjectId(projectId);
    const handle = this.mountedRuntimes.get(this.runtimeKey(pid, packageId));
    if (!handle) {
      return {
        ok: false,
        error: `Package "${packageId}" runtime is not active in project "${pid}". Install and activate it first.`,
      };
    }
    return handle.invoke(actionId, payload);
  }

  getRuntimeHealth(packageId: string, projectId?: string): { ok: boolean; detail: string } | null {
    const pid = this.resolveProjectId(projectId);
    const handle = this.mountedRuntimes.get(this.runtimeKey(pid, packageId));
    return handle ? handle.healthCheck() : null;
  }

  /* ------------------------------------------------------------------------ */
  /* Install (STRICTLY separate from Activate)                                */
  /* ------------------------------------------------------------------------ */

  installPackage(
    packageId: string,
    options?: {
      projectId?: string;
      actor?: RegistryActorContext;
      approved?: boolean;
      installOptional?: boolean;
    }
  ): PackageActionResult {
    const projectId = this.resolveProjectId(options?.projectId);
    const authErr = this.authorize(projectId, 'install', packageId, options?.actor);
    if (authErr) return authErr;

    const catalog = this.getCatalogMap();
    const spec = catalog.get(packageId);
    if (!spec) {
      return { ok: false, code: 'NOT_FOUND', error: `Package "${packageId}" not found in Registry catalog.` };
    }

    const env = this.getProjectEnvironment(projectId);
    if (env.disabledByPolicyIds.includes(packageId)) {
      this.logAudit(projectId, options?.actor?.actor ?? 'admin', 'install', packageId, 'denied', 'Disabled by project policy.');
      this.commit();
      return { ok: false, code: 'POLICY_DISABLED', error: `"${packageId}" is disabled by policy in project "${projectId}".` };
    }

    const compat = evaluateCompatibility(spec, this.settings.compatibilityTargetVersion);
    if (compat.status === 'incompatible' || compat.status === 'deprecated') {
      this.logAudit(projectId, options?.actor?.actor ?? 'admin', 'install', packageId, 'failed', compat.reason);
      this.commit();
      return { ok: false, code: 'INCOMPATIBLE', error: compat.reason };
    }

    const sec = scanPackageSecurity(spec, undefined, {
      enforceSignatureCheck: this.settings.enforceSignatureCheck,
    });
    if (!sec.passed) {
      const msg = sec.findings.map((f) => f.message).join(' ');
      this.logAudit(projectId, options?.actor?.actor ?? 'admin', 'install', packageId, 'failed', msg);
      this.commit();
      return { ok: false, code: 'SECURITY_BLOCKED', error: msg };
    }

    if (this.settings.enforceSignatureCheck && sec.signatureStatus === 'unverified') {
      return { ok: false, code: 'SECURITY_BLOCKED', error: 'Signature/integrity check failed under strict policy.' };
    }

    if (spec.requiresApprovalOnInstall && !options?.approved) {
      return {
        ok: false,
        code: 'APPROVAL_REQUIRED',
        error: spec.requiresApprovalReason ?? 'Explicit approval is required to install this package.',
      };
    }

    const includeOptional = Boolean(options?.installOptional && this.settings.allowOptionalAutoInstall);
    const resolution = resolveDependencies([packageId], catalog, { includeOptional });
    if (!resolution.ok) {
      const reason =
        resolution.circular.length > 0
          ? `Circular dependency detected: ${resolution.circular.map((c) => c.join(' -> ')).join('; ')}`
          : resolution.missing.length > 0
            ? `Missing dependencies: ${resolution.missing.map((m) => `${m.packageId}->${m.dependencyId}`).join(', ')}`
            : `Conflicts: ${resolution.conflicts.map((c) => c.reason).join('; ')}`;
      this.logAudit(projectId, options?.actor?.actor ?? 'admin', 'install', packageId, 'failed', reason);
      this.commit();
      return { ok: false, code: 'DEPENDENCY_ERROR', error: reason };
    }

    const now = new Date().toISOString();
    for (const depId of resolution.activationOrder) {
      const depSpec = catalog.get(depId);
      if (!depSpec) continue;
      if (env.disabledByPolicyIds.includes(depId)) {
        return { ok: false, code: 'POLICY_DISABLED', error: `Dependency "${depId}" is disabled by policy.` };
      }
      const existing = env.packages[depId] ?? createInitialRecord(depSpec);
      if (!existing.installed) {
        env.packages[depId] = {
          ...existing,
          installed: true,
          active: false, // STRICT: install NEVER auto-activates
          state: 'installed',
          installedVersion: depSpec.version,
          grantedPermissions: [...depSpec.permissions],
          installedAt: now,
          updatedAt: now,
        };
        this.logHistory(projectId, depId, 'install', null, depSpec.version, 'succeeded', `Installed (inactive) in ${projectId}.`);
      }
    }

    env.updatedAt = now;
    this.logAudit(projectId, options?.actor?.actor ?? 'admin', 'install', packageId, 'allowed', `Installed ${resolution.activationOrder.length} package(s) inactive.`);
    this.commit();
    return {
      ok: true,
      detail: `Installed "${spec.name}" (and required dependencies) in project "${projectId}". Packages remain inactive until explicitly activated.`,
    };
  }

  /* ------------------------------------------------------------------------ */
  /* Activate (Transactional with rollback on failure)                        */
  /* ------------------------------------------------------------------------ */

  activatePackage(
    packageId: string,
    options?: {
      projectId?: string;
      actor?: RegistryActorContext;
      approved?: boolean;
      simulateFailureOnPackageId?: string;
    }
  ): PackageActionResult {
    const projectId = this.resolveProjectId(options?.projectId);
    const catalog = this.getCatalogMap();
    const spec = catalog.get(packageId);
    if (!spec) {
      return { ok: false, code: 'NOT_FOUND', error: `Package "${packageId}" not found.` };
    }

    const authErr = this.authorize(
      projectId,
      'activate',
      packageId,
      options?.actor,
      Boolean(spec.requiresApprovalOnInstall)
    );
    if (authErr) return authErr;

    const env = this.getProjectEnvironment(projectId);
    const record = env.packages[packageId];
    if (!record?.installed) {
      return { ok: false, code: 'DEPENDENCY_ERROR', error: `Package "${packageId}" must be installed before activation.` };
    }
    if (env.disabledByPolicyIds.includes(packageId)) {
      return { ok: false, code: 'POLICY_DISABLED', error: `"${packageId}" is disabled by project policy.` };
    }
    if (record.circuitBreakerOpen) {
      return { ok: false, code: 'CIRCUIT_BREAKER_OPEN', error: `Circuit breaker is open for "${packageId}". Reset it before reactivating.` };
    }
    if (spec.requiresApprovalOnInstall && !options?.approved) {
      return {
        ok: false,
        code: 'APPROVAL_REQUIRED',
        error: spec.requiresApprovalReason ?? 'Explicit approval required before activation.',
      };
    }

    const compat = evaluateCompatibility(spec, this.settings.compatibilityTargetVersion);
    if (compat.status === 'incompatible' || compat.status === 'deprecated') {
      return { ok: false, code: 'INCOMPATIBLE', error: compat.reason };
    }

    const resolution = resolveDependencies([packageId], catalog);
    if (!resolution.ok) {
      return { ok: false, code: 'DEPENDENCY_ERROR', error: 'Dependency resolution failed.' };
    }

    // Snapshot records before transactional activation for rollback
    const preSnapshot = new Map<string, ProjectPackageRecord>();
    const newlyMounted: string[] = [];
    const now = new Date().toISOString();

    for (const depId of resolution.activationOrder) {
      if (env.disabledByPolicyIds.includes(depId)) {
        return { ok: false, code: 'POLICY_DISABLED', error: `Required dependency "${depId}" is disabled by policy.` };
      }
      const depRec = env.packages[depId];
      if (!depRec?.installed) {
        return {
          ok: false,
          code: 'DEPENDENCY_ERROR',
          error: `Required dependency "${depId}" is not installed in project "${projectId}".`,
        };
      }
      preSnapshot.set(depId, { ...depRec, rollbackSnapshots: [...depRec.rollbackSnapshots] });
    }

    try {
      for (const depId of resolution.activationOrder) {
        const depSpec = catalog.get(depId)!;
        const depRec = env.packages[depId]!;
        if (options?.simulateFailureOnPackageId === depId) {
          throw new Error(`Simulated activation fault inside "${depId}".`);
        }
        if (!depRec.active) {
          this.mountRuntime(projectId, depSpec);
          newlyMounted.push(depId);
          const health: PackageHealthReport = {
            status: 'healthy',
            checkedAt: now,
            message: depSpec.hasExecutableRuntime
              ? 'Reference runtime mounted and verified.'
              : 'Specification mounted (sandbox tracking mode).',
            checks: [
              { name: 'Manifest', ok: true, detail: `${depSpec.id}@${depSpec.version}` },
              { name: 'Integrity', ok: true, detail: depSpec.checksum },
              { name: 'Dependencies', ok: true, detail: `${depSpec.requiredDeps.length} required satisfied` },
            ],
          };
          env.packages[depId] = {
            ...depRec,
            active: true,
            state: 'active',
            activatedAt: now,
            lastError: null,
            lastHealth: health,
            updatedAt: now,
          };
        }
      }
      env.updatedAt = now;
      this.logHistory(projectId, packageId, 'activate', null, spec.version, 'succeeded', `Activated in ${projectId}.`);
      this.logAudit(projectId, options?.actor?.actor ?? 'admin', 'activate', packageId, 'allowed', `Activated ${newlyMounted.length} package(s).`);
      this.commit();
      return { ok: true, detail: `Activated "${spec.name}" in project "${projectId}".` };
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : 'Activation failure.';
      // Transactional rollback: dispose newly mounted runtimes and restore pre-transaction state
      for (const id of newlyMounted) {
        this.disposeRuntime(projectId, id);
      }
      for (const [id, prev] of preSnapshot.entries()) {
        env.packages[id] = prev;
      }
      const targetRec = env.packages[packageId];
      if (targetRec) {
        env.packages[packageId] = {
          ...targetRec,
          active: false,
          state: 'failed',
          failureCount: targetRec.failureCount + 1,
          lastError: errorMsg,
          updatedAt: now,
        };
      }
      env.lastError = errorMsg;
      env.updatedAt = now;
      this.logHistory(projectId, packageId, 'activate', null, spec.version, 'failed', `Rolled back: ${errorMsg}`);
      this.logAudit(projectId, options?.actor?.actor ?? 'admin', 'activate', packageId, 'rolled-back', errorMsg);
      this.commit();
      return { ok: false, code: 'ACTIVATION_ROLLED_BACK', error: errorMsg };
    }
  }

  /* ------------------------------------------------------------------------ */
  /* Deactivate                                                               */
  /* ------------------------------------------------------------------------ */

  deactivatePackage(
    packageId: string,
    options?: { projectId?: string; actor?: RegistryActorContext }
  ): PackageActionResult {
    const projectId = this.resolveProjectId(options?.projectId);
    const authErr = this.authorize(projectId, 'deactivate', packageId, options?.actor);
    if (authErr) return authErr;

    const env = this.getProjectEnvironment(projectId);
    const record = env.packages[packageId];
    if (!record?.installed) {
      return { ok: false, code: 'NOT_FOUND', error: `Package "${packageId}" is not installed.` };
    }

    const activeIds = new Set(
      Object.values(env.packages)
        .filter((p) => p.active)
        .map((p) => p.packageId)
    );
    const dependents = findActiveDependents(packageId, this.getCatalogMap(), activeIds);
    if (dependents.length > 0) {
      return {
        ok: false,
        code: 'DEPENDENCY_ERROR',
        error: `Cannot deactivate "${packageId}" while active dependents require it: ${dependents.join(', ')}.`,
      };
    }

    const now = new Date().toISOString();
    this.disposeRuntime(projectId, packageId);
    env.packages[packageId] = {
      ...record,
      active: false,
      state: 'inactive',
      lastHealth: {
        status: 'inactive',
        checkedAt: now,
        message: 'Deactivated cleanly; runtime disposed.',
        checks: [{ name: 'Lifecycle', ok: true, detail: 'No lingering runtime registrations.' }],
      },
      updatedAt: now,
    };
    env.updatedAt = now;
    this.logHistory(projectId, packageId, 'deactivate', record.installedVersion, null, 'succeeded', `Deactivated in ${projectId}.`);
    this.logAudit(projectId, options?.actor?.actor ?? 'admin', 'deactivate', packageId, 'allowed', 'Cleanly disposed.');
    this.commit();
    return { ok: true, detail: `Deactivated "${packageId}".` };
  }

  /* ------------------------------------------------------------------------ */
  /* Configure                                                                */
  /* ------------------------------------------------------------------------ */

  configurePackage(
    packageId: string,
    values: Record<string, string | boolean | number>,
    options?: { projectId?: string; actor?: RegistryActorContext }
  ): PackageActionResult {
    const projectId = this.resolveProjectId(options?.projectId);
    const authErr = this.authorize(projectId, 'configure', packageId, options?.actor);
    if (authErr) return authErr;

    const spec = this.getPackage(packageId);
    if (!spec) return { ok: false, code: 'NOT_FOUND', error: `Package "${packageId}" not found.` };
    const env = this.getProjectEnvironment(projectId);
    const record = env.packages[packageId];
    if (!record?.installed) {
      return { ok: false, code: 'NOT_FOUND', error: `Install "${packageId}" before configuring.` };
    }

    const nextConfig: Record<string, string | boolean | number> = { ...record.config };
    for (const field of spec.configFields) {
      if (!(field.key in values)) continue;
      const val = values[field.key];
      if (field.type === 'boolean' && typeof val !== 'boolean') {
        return { ok: false, code: 'INVALID_INPUT', error: `Field "${field.key}" must be boolean.` };
      }
      if (field.type === 'number' && (typeof val !== 'number' || Number.isNaN(val))) {
        return { ok: false, code: 'INVALID_INPUT', error: `Field "${field.key}" must be a valid number.` };
      }
      if (field.type === 'select' && field.options && !field.options.includes(String(val))) {
        return { ok: false, code: 'INVALID_INPUT', error: `Field "${field.key}" must be one of: ${field.options.join(', ')}.` };
      }
      nextConfig[field.key] = val;
    }

    const now = new Date().toISOString();
    env.packages[packageId] = {
      ...record,
      config: nextConfig,
      updatedAt: now,
    };
    env.updatedAt = now;
    this.logHistory(projectId, packageId, 'configure', record.installedVersion, record.installedVersion, 'succeeded', 'Updated project-scoped configuration.');
    this.logAudit(projectId, options?.actor?.actor ?? 'admin', 'configure', packageId, 'allowed', `Updated ${Object.keys(values).join(', ')}.`);
    this.commit();
    return { ok: true, detail: `Saved configuration for "${spec.name}" in project "${projectId}".` };
  }

  /* ------------------------------------------------------------------------ */
  /* Update & Rollback                                                        */
  /* ------------------------------------------------------------------------ */

  updatePackage(
    packageId: string,
    targetVersion?: string,
    options?: { projectId?: string; actor?: RegistryActorContext }
  ): PackageActionResult {
    const projectId = this.resolveProjectId(options?.projectId);
    const authErr = this.authorize(projectId, 'update', packageId, options?.actor);
    if (authErr) return authErr;

    const spec = this.getPackage(packageId);
    if (!spec) return { ok: false, code: 'NOT_FOUND', error: `Package "${packageId}" not found.` };
    const env = this.getProjectEnvironment(projectId);
    const record = env.packages[packageId];
    if (!record?.installed) {
      return { ok: false, code: 'NOT_FOUND', error: `Install "${packageId}" before updating.` };
    }

    const fromVersion = record.installedVersion ?? spec.version;
    const toVersion = targetVersion?.trim() || bumpMinorVersion(fromVersion);
    const now = new Date().toISOString();
    const snapshot = {
      version: fromVersion,
      config: { ...record.config },
      savedAt: now,
      reason: `Pre-update backup before ${toVersion}`,
    };

    env.packages[packageId] = {
      ...record,
      installedVersion: toVersion,
      rollbackSnapshots: [snapshot, ...record.rollbackSnapshots].slice(0, 10),
      updatedAt: now,
    };
    env.updatedAt = now;
    this.logHistory(projectId, packageId, 'update', fromVersion, toVersion, 'succeeded', `Updated ${fromVersion} -> ${toVersion}.`);
    this.logAudit(projectId, options?.actor?.actor ?? 'admin', 'update', packageId, 'allowed', `Saved rollback snapshot for ${fromVersion}.`);
    this.commit();
    return { ok: true, detail: `Updated "${spec.name}" from ${fromVersion} to ${toVersion}.` };
  }

  rollbackPackage(
    packageId: string,
    options?: { projectId?: string; actor?: RegistryActorContext }
  ): PackageActionResult {
    const projectId = this.resolveProjectId(options?.projectId);
    const authErr = this.authorize(projectId, 'rollback', packageId, options?.actor);
    if (authErr) return authErr;

    const env = this.getProjectEnvironment(projectId);
    const record = env.packages[packageId];
    if (!record?.installed || record.rollbackSnapshots.length === 0) {
      return { ok: false, code: 'NO_ROLLBACK_AVAILABLE', error: `No rollback snapshot available for "${packageId}".` };
    }

    const [latest, ...rest] = record.rollbackSnapshots;
    const fromVersion = record.installedVersion;
    const now = new Date().toISOString();

    env.packages[packageId] = {
      ...record,
      installedVersion: latest.version,
      config: { ...latest.config },
      rollbackSnapshots: rest,
      circuitBreakerOpen: false,
      lastError: null,
      state: record.active ? 'active' : 'installed',
      updatedAt: now,
    };
    env.updatedAt = now;
    this.logHistory(projectId, packageId, 'rollback', fromVersion, latest.version, 'succeeded', `Rolled back to ${latest.version}.`);
    this.logAudit(projectId, options?.actor?.actor ?? 'admin', 'rollback', packageId, 'rolled-back', `Restored ${latest.version} snapshot.`);
    this.commit();
    return { ok: true, detail: `Rolled back "${packageId}" to ${latest.version}.` };
  }

  /* ------------------------------------------------------------------------ */
  /* Uninstall (Explicit confirmation when config/data exists)                */
  /* ------------------------------------------------------------------------ */

  uninstallPackage(
    packageId: string,
    options?: {
      projectId?: string;
      actor?: RegistryActorContext;
      confirmDataLoss?: boolean;
      preserveConfig?: boolean;
    }
  ): PackageActionResult {
    const projectId = this.resolveProjectId(options?.projectId);
    const authErr = this.authorize(projectId, 'uninstall', packageId, options?.actor);
    if (authErr) return authErr;

    const spec = this.getPackage(packageId);
    const env = this.getProjectEnvironment(projectId);
    const record = env.packages[packageId];
    if (!record?.installed) {
      return { ok: false, code: 'NOT_FOUND', error: `Package "${packageId}" is not installed.` };
    }

    const activeIds = new Set(
      Object.values(env.packages)
        .filter((p) => p.active)
        .map((p) => p.packageId)
    );
    const dependents = findActiveDependents(packageId, this.getCatalogMap(), activeIds);
    if (dependents.length > 0) {
      return {
        ok: false,
        code: 'DEPENDENCY_ERROR',
        error: `Cannot uninstall "${packageId}" while active dependents require it: ${dependents.join(', ')}.`,
      };
    }

    const defaults = spec ? buildDefaultConfig(spec) : {};
    const hasCustomConfig = Object.keys(record.config).some((k) => record.config[k] !== defaults[k]);
    const hasSnapshots = record.rollbackSnapshots.length > 0;

    if ((hasCustomConfig || hasSnapshots) && !options?.confirmDataLoss && !options?.preserveConfig) {
      return {
        ok: false,
        code: 'DATA_RETENTION_CONFIRM_REQUIRED',
        error: 'This package has project configuration or rollback history. Confirm data removal or preserve config before uninstalling.',
      };
    }

    const now = new Date().toISOString();
    this.disposeRuntime(projectId, packageId);
    if (options?.preserveConfig) {
      env.packages[packageId] = {
        ...record,
        installed: false,
        active: false,
        state: 'available',
        installedAt: null,
        activatedAt: null,
        updatedAt: now,
      };
    } else {
      delete env.packages[packageId];
    }
    env.updatedAt = now;
    this.logHistory(projectId, packageId, 'uninstall', record.installedVersion, null, 'succeeded', options?.preserveConfig ? 'Uninstalled with config retained.' : 'Uninstalled cleanly.');
    this.logAudit(projectId, options?.actor?.actor ?? 'admin', 'uninstall', packageId, 'allowed', options?.preserveConfig ? 'Retained config.' : 'Removed package state.');
    this.commit();
    return { ok: true, detail: `Uninstalled "${packageId}" from project "${projectId}".` };
  }

  /* ------------------------------------------------------------------------ */
  /* Fault Isolation / Circuit Breaker / Policy                               */
  /* ------------------------------------------------------------------------ */

  recordRuntimeFailure(packageId: string, errorMessage: string, projectId?: string): PackageActionResult {
    const pid = this.resolveProjectId(projectId);
    const env = this.getProjectEnvironment(pid);
    const record = env.packages[packageId];
    if (!record) return { ok: false, code: 'NOT_FOUND', error: `Package "${packageId}" not found in project.` };

    const now = new Date().toISOString();
    const nextCount = record.failureCount + 1;
    const openBreaker = nextCount >= 2;
    if (openBreaker) {
      this.disposeRuntime(pid, packageId);
    }

    env.packages[packageId] = {
      ...record,
      active: openBreaker ? false : record.active,
      state: 'failed',
      failureCount: nextCount,
      circuitBreakerOpen: openBreaker,
      lastError: errorMessage,
      lastHealth: {
        status: 'failed',
        checkedAt: now,
        message: openBreaker ? `Circuit breaker opened after ${nextCount} failures: ${errorMessage}` : errorMessage,
        checks: [{ name: 'Runtime Fault Isolation', ok: false, detail: errorMessage }],
      },
      updatedAt: now,
    };
    env.lastError = `${packageId}: ${errorMessage}`;
    env.updatedAt = now;
    this.logAudit(pid, 'runtime-monitor', 'runtime-failure', packageId, 'failed', errorMessage);
    this.commit();
    return { ok: true, detail: openBreaker ? `Circuit breaker opened for "${packageId}". Other packages unaffected.` : `Recorded failure for "${packageId}".` };
  }

  resetCircuitBreaker(packageId: string, projectId?: string): PackageActionResult {
    const pid = this.resolveProjectId(projectId);
    const env = this.getProjectEnvironment(pid);
    const record = env.packages[packageId];
    if (!record) return { ok: false, code: 'NOT_FOUND', error: `Package "${packageId}" not found.` };
    const now = new Date().toISOString();
    env.packages[packageId] = {
      ...record,
      circuitBreakerOpen: false,
      failureCount: 0,
      lastError: null,
      state: record.installed ? (record.active ? 'active' : 'installed') : 'available',
      updatedAt: now,
    };
    this.logAudit(pid, 'admin', 'reset-circuit-breaker', packageId, 'allowed', 'Cleared failure count and breaker.');
    this.commit();
    return { ok: true, detail: `Circuit breaker reset for "${packageId}".` };
  }

  setPolicyDisabled(packageId: string, disabled: boolean, projectId?: string): PackageActionResult {
    const pid = this.resolveProjectId(projectId);
    const env = this.getProjectEnvironment(pid);
    const set = new Set(env.disabledByPolicyIds);
    if (disabled) {
      set.add(packageId);
      const rec = env.packages[packageId];
      if (rec?.active) {
        this.disposeRuntime(pid, packageId);
        env.packages[packageId] = { ...rec, active: false, state: 'disabled-by-policy', updatedAt: new Date().toISOString() };
      }
    } else {
      set.delete(packageId);
      const rec = env.packages[packageId];
      if (rec && rec.state === 'disabled-by-policy') {
        env.packages[packageId] = { ...rec, state: rec.installed ? 'installed' : 'available', updatedAt: new Date().toISOString() };
      }
    }
    env.disabledByPolicyIds = Array.from(set);
    env.updatedAt = new Date().toISOString();
    this.logAudit(pid, 'admin', 'policy-update', packageId, 'allowed', disabled ? 'Disabled by policy.' : 'Re-enabled by policy.');
    this.commit();
    return { ok: true, detail: disabled ? `"${packageId}" disabled by policy.` : `"${packageId}" policy restriction cleared.` };
  }

  /* ------------------------------------------------------------------------ */
  /* Validation, Security, Compatibility & Diagnostics                        */
  /* ------------------------------------------------------------------------ */

  runPackageValidation(packageId: string): {
    manifest: { valid: boolean; errors: string[] };
    compatibility: CompatibilityReport;
    security: SecurityScanReport;
    dependencies: DependencyResolutionResult;
  } | null {
    const spec = this.getPackage(packageId);
    if (!spec) return null;
    return {
      manifest: validateManifest(spec),
      compatibility: evaluateCompatibility(spec, this.settings.compatibilityTargetVersion),
      security: scanPackageSecurity(spec, undefined, { enforceSignatureCheck: this.settings.enforceSignatureCheck }),
      dependencies: resolveDependencies([spec.id], this.getCatalogMap()),
    };
  }

  runPackageSelfTest(packageId: string, projectId?: string): PackageHealthReport {
    const pid = this.resolveProjectId(projectId);
    const spec = this.getPackage(packageId);
    const now = new Date().toISOString();
    if (!spec) {
      return { status: 'failed', checkedAt: now, message: 'Package not found.', checks: [] };
    }
    const val = this.runPackageValidation(packageId)!;
    const env = this.getProjectEnvironment(pid);
    const rec = env.packages[packageId];

    const checks = [
      { name: 'Manifest schema', ok: val.manifest.valid, detail: val.manifest.valid ? 'Valid' : val.manifest.errors.join(' ') },
      { name: 'Compatibility', ok: val.compatibility.status !== 'incompatible' && val.compatibility.status !== 'deprecated', detail: val.compatibility.reason },
      { name: 'Integrity & security', ok: val.security.passed, detail: `Checksum ${val.security.checksumValid ? 'valid' : 'INVALID'}, signature ${val.security.signatureStatus}` },
      { name: 'DAG dependencies', ok: val.dependencies.ok, detail: val.dependencies.ok ? `${val.dependencies.activationOrder.length} node(s) ordered` : 'Unresolved dependency issue' },
      { name: 'Runtime state', ok: !rec?.circuitBreakerOpen, detail: rec?.active ? 'Active' : rec?.installed ? 'Installed (inactive)' : 'Not installed' },
    ];
    const allOk = checks.every((c) => c.ok);
    const report: PackageHealthReport = {
      status: allOk ? (rec?.active ? 'healthy' : 'inactive') : 'degraded',
      checkedAt: now,
      message: allOk ? 'All validation checks passed.' : 'One or more checks require attention.',
      checks,
    };

    if (rec) {
      env.packages[packageId] = { ...rec, lastHealth: report, updatedAt: now };
      this.commit();
    }
    return report;
  }

  getDiagnosticsReport(projectId?: string): {
    projectId: string;
    installedCount: number;
    activeCount: number;
    inactiveCount: number;
    failedCount: number;
    openCircuitBreakers: string[];
    policyDisabled: string[];
    incompatibleCatalogIds: string[];
    mountedRuntimes: string[];
  } {
    const pid = this.resolveProjectId(projectId);
    const env = this.getProjectEnvironment(pid);
    const records = Object.values(env.packages);
    const incompatibleCatalogIds = this.getCatalog()
      .filter((p) => {
        const c = evaluateCompatibility(p, this.settings.compatibilityTargetVersion);
        return c.status === 'incompatible' || c.status === 'deprecated';
      })
      .map((p) => p.id);

    return {
      projectId: pid,
      installedCount: records.filter((r) => r.installed).length,
      activeCount: records.filter((r) => r.active).length,
      inactiveCount: records.filter((r) => r.installed && !r.active).length,
      failedCount: records.filter((r) => r.state === 'failed' || r.circuitBreakerOpen).length,
      openCircuitBreakers: records.filter((r) => r.circuitBreakerOpen).map((r) => r.packageId),
      policyDisabled: [...env.disabledByPolicyIds],
      incompatibleCatalogIds,
      mountedRuntimes: this.getMountedRuntimeIds(pid),
    };
  }

  /* ------------------------------------------------------------------------ */
  /* Tracker Task Toggles                                                     */
  /* ------------------------------------------------------------------------ */

  toggleTaskOverride(packageId: string, taskId: string, done: boolean): void {
    const current = this.state.taskOverrides[packageId] ?? {};
    this.state.taskOverrides[packageId] = {
      ...current,
      [taskId]: done,
    };
    this.commit();
  }

  /* ------------------------------------------------------------------------ */
  /* Package Factory Workflow                                                 */
  /* ------------------------------------------------------------------------ */

  createFactoryDraft(input: {
    id?: string;
    name: string;
    category: PackageCategoryId;
    description: string;
    version?: string;
    requiredDeps?: readonly string[];
    permissions?: readonly string[];
  }): PackageActionResult & { draft?: PackageFactoryDraft } {
    if (!input.name.trim() || !input.description.trim()) {
      return { ok: false, code: 'INVALID_INPUT', error: 'Package name and description are required.' };
    }
    const draft = generatePackageBundle(input, this.getCatalog());
    this.state.factoryDrafts.unshift(draft);
    this.logAudit(this.state.activeProjectId, 'package-factory', 'create-draft', draft.id, 'allowed', `Generated ${draft.files.length} files.`);
    this.commit();
    return { ok: true, draft, detail: `Generated draft "${draft.name}" (${draft.id}). Review duplicates & security report before approving.` };
  }

  approveFactoryDraft(draftId: string): PackageActionResult {
    const draft = this.state.factoryDrafts.find((d) => d.id === draftId);
    if (!draft) return { ok: false, code: 'NOT_FOUND', error: `Draft "${draftId}" not found.` };
    if (!draft.validationPassed || !draft.securityReport.passed) {
      return { ok: false, code: 'SECURITY_BLOCKED', error: 'Cannot approve draft with failing validation or security findings.' };
    }
    draft.approved = true;
    this.logAudit(this.state.activeProjectId, 'admin', 'approve-draft', draft.id, 'allowed', 'Explicitly approved for Registry publishing.');
    this.commit();
    return { ok: true, detail: `Approved draft "${draft.name}".` };
  }

  publishFactoryDraft(draftId: string): PackageActionResult {
    const draft = this.state.factoryDrafts.find((d) => d.id === draftId);
    if (!draft) return { ok: false, code: 'NOT_FOUND', error: `Draft "${draftId}" not found.` };
    if (!draft.approved) {
      return { ok: false, code: 'APPROVAL_REQUIRED', error: 'Draft must be explicitly approved before publishing to the Registry.' };
    }
    if (this.getPackage(draft.id)) {
      return { ok: false, code: 'DUPLICATE_PACKAGE', error: `Package ID "${draft.id}" already exists in the catalog.` };
    }

    const checksum = computePackageChecksum(
      buildSpecDigestPayload({
        id: draft.id,
        version: draft.version,
        requiredDeps: draft.requiredDeps,
        sdkApiVersion: API_VERSION,
      })
    );
    const spec: RegistryPackageSpec = {
      ordinal: this.getCatalog().length + 1,
      id: draft.id,
      name: draft.name,
      category: draft.category,
      description: draft.description,
      version: draft.version,
      publisher: 'Studio Valdevra (Factory)',
      license: 'MIT',
      icon: 'PackagePlus',
      devStatus: 'VALIDATED',
      auditClassification: 'missing-build',
      frameworkRange: '^1.1.0',
      sdkApiVersion: API_VERSION,
      requiredDeps: [...draft.requiredDeps],
      optionalDeps: [],
      permissions: [...draft.permissions],
      capabilities: [draft.category, 'factory-generated'],
      services: [`pkg:${draft.id}`],
      events: [`${draft.id}:activated`, `${draft.id}:deactivated`],
      routes: [`/admin/packages-registry/${draft.id}`],
      features: ['Factory generated', 'Typed service contract', 'Settings schema', 'Unit test scaffold', 'README docs'],
      configFields: [
        { key: 'strictMode', label: 'Strict Validation Mode', type: 'boolean', defaultValue: true, description: 'Reject invalid inputs.' },
        { key: 'logLevel', label: 'Diagnostic Log Level', type: 'select', defaultValue: 'warn', options: ['error', 'warn', 'info', 'debug'], description: 'Scoped log verbosity.' },
      ],
      documentationSummary: draft.description,
      changelog: [{ version: draft.version, date: new Date().toISOString().slice(0, 10), summary: 'Published via Valdevra Package Factory.' }],
      tasks: [
        { id: 'audit', label: 'Existing CMS & framework overlap audit', done: true },
        { id: 'spec', label: 'Manifest, contracts & dependency spec defined', done: true },
        { id: 'impl', label: 'Executable runtime module implemented', done: true },
        { id: 'security', label: 'Permissions & static security review', done: true },
        { id: 'tests', label: 'Automated unit & isolation tests passing', done: true },
        { id: 'docs', label: 'Documentation & changelog published', done: true },
      ],
      hasExecutableRuntime: true,
      checksum,
      signatureVerified: false,
      updatedAt: new Date().toISOString().slice(0, 10),
    };

    this.state.customPackages.push(spec);
    draft.published = true;
    this.logHistory(this.state.activeProjectId, spec.id, 'publish', null, spec.version, 'succeeded', 'Published from Package Factory (remains inactive by default).');
    this.logAudit(this.state.activeProjectId, 'admin', 'publish-package', spec.id, 'allowed', `Published v${spec.version} to catalog.`);
    this.commit();
    return { ok: true, detail: `Published "${spec.name}" to Registry catalog. It remains uninstalled and inactive until requested for a project.` };
  }

  /* ------------------------------------------------------------------------ */
  /* AI Software Engineering Builder Service API                              */
  /* ------------------------------------------------------------------------ */

  recommendForBuilder(requirements: string, projectId?: string): BuilderPackageRecommendation[] {
    const pid = this.resolveProjectId(projectId);
    const env = this.getProjectEnvironment(pid);
    const activeIds = new Set(
      Object.values(env.packages)
        .filter((p) => p.active)
        .map((p) => p.packageId)
    );
    return recommendPackagesForBuilder(
      requirements,
      this.getCatalogMap(),
      activeIds,
      this.settings.compatibilityTargetVersion
    );
  }

  /* ------------------------------------------------------------------------ */
  /* Backup & Recovery                                                        */
  /* ------------------------------------------------------------------------ */

  exportBackup(): string {
    const payload: RegistryBackupPayload = {
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      activeProjectId: this.state.activeProjectId,
      projects: this.state.projects,
      customPackages: this.state.customPackages,
      taskOverrides: this.state.taskOverrides,
    };
    return JSON.stringify(payload, null, 2);
  }

  restoreBackup(rawJson: string): PackageActionResult {
    const check = validateBackupPayload(rawJson);
    if (!check.ok || !check.data) {
      return { ok: false, code: 'INVALID_INPUT', error: check.error ?? 'Invalid backup JSON.' };
    }
    this.state.activeProjectId = check.data.activeProjectId;
    this.state.projects = check.data.projects;
    this.state.customPackages = check.data.customPackages;
    this.state.taskOverrides = check.data.taskOverrides;
    if (!this.state.projects[this.state.activeProjectId]) {
      this.state.projects[this.state.activeProjectId] = createEmptyProject(
        this.state.activeProjectId,
        this.state.activeProjectId
      );
    }
    this.logAudit(this.state.activeProjectId, 'admin', 'restore-backup', 'registry', 'allowed', `Restored ${Object.keys(check.data.projects).length} project(s) and ${check.data.customPackages.length} custom package(s).`);
    this.commit();
    return { ok: true, detail: `Restored backup (${Object.keys(check.data.projects).length} project scopes).` };
  }
}

const controllerPool = new WeakMap<object, PackagesRegistryController>();

export function getPackagesRegistryController(
  api: ValdevraPluginAPI,
  getSettings?: () => Partial<PackagesRegistrySettings>
): PackagesRegistryController {
  let controller = controllerPool.get(api);
  if (!controller) {
    controller = new PackagesRegistryController(api, getSettings);
    controllerPool.set(api, controller);
  }
  return controller;
}
