import { AI_PLATFORM_VERSION } from '../manifest';
import type {
  AiModuleDefinition,
  AiModuleHealthReport,
  AiModuleRuntimeContext,
  AiModuleStateRecord,
} from './contracts';
import type { AiEventBus } from './eventBus';
import type { AiServiceContainer } from './serviceContainer';

export interface ModuleOperationResult {
  ok: boolean;
  moduleId: string;
  changedIds: string[];
  error?: string;
  blockedByDependents?: string[];
  missingDependencies?: string[];
}

export class AiModuleRegistry {
  private readonly definitions = new Map<string, AiModuleDefinition>();
  private readonly states = new Map<string, AiModuleStateRecord>();
  private readonly listenerDisposers = new Map<string, Array<() => void>>();

  constructor(
    private readonly events: AiEventBus,
    private readonly services: AiServiceContainer,
    private readonly onPersist: (states: Record<string, AiModuleStateRecord>) => void
  ) {}

  registerAll(modules: readonly AiModuleDefinition[]): void {
    for (const def of modules) {
      this.validateManifest(def);
      this.definitions.set(def.manifest.id, def);
    }
    this.detectCycles();
  }

  hydrate(persisted: Record<string, AiModuleStateRecord> | undefined): void {
    const now = new Date().toISOString();
    for (const [id, def] of this.definitions.entries()) {
      const saved = persisted?.[id];
      const mergedConfig: Record<string, boolean | number | string> = {
        ...def.manifest.defaultConfig,
        ...(saved?.config ?? {}),
      };
      this.states.set(id, {
        moduleId: id,
        state: 'inactive',
        enabled: def.manifest.mandatory ? true : (saved?.enabled ?? true),
        version: def.manifest.version,
        config: mergedConfig,
        lastActivatedAt: saved?.lastActivatedAt,
        lastUpdatedAt: saved?.lastUpdatedAt ?? now,
        lastError: undefined,
        lastHealth: saved?.lastHealth,
      });
    }
  }

  async bootEnabledModules(): Promise<void> {
    const order = this.resolveActivationOrder(
      Array.from(this.states.values())
        .filter((s) => s.enabled || this.definitions.get(s.moduleId)?.manifest.mandatory)
        .map((s) => s.moduleId)
    );
    for (const id of order) {
      await this.activateInternal(id, false);
    }
    this.persist();
  }

  listDefinitions(): AiModuleDefinition[] {
    return Array.from(this.definitions.values());
  }

  getDefinition(moduleId: string): AiModuleDefinition | undefined {
    return this.definitions.get(moduleId);
  }

  getState(moduleId: string): AiModuleStateRecord | undefined {
    return this.states.get(moduleId);
  }

  getAllStates(): Record<string, AiModuleStateRecord> {
    const out: Record<string, AiModuleStateRecord> = {};
    for (const [id, rec] of this.states.entries()) {
      out[id] = { ...rec, config: { ...rec.config } };
    }
    return out;
  }

  isActive(moduleId: string): boolean {
    return this.states.get(moduleId)?.state === 'active';
  }

  getActiveDependents(moduleId: string): string[] {
    const dependents: string[] = [];
    for (const [id, def] of this.definitions.entries()) {
      if (id === moduleId) continue;
      if (def.manifest.dependencies.includes(moduleId) && this.isActive(id)) {
        dependents.push(id);
      }
    }
    return dependents;
  }

  getAllDependentsRecursive(moduleId: string): string[] {
    const visited = new Set<string>();
    const visit = (id: string) => {
      for (const [candidateId, def] of this.definitions.entries()) {
        if (visited.has(candidateId)) continue;
        if (def.manifest.dependencies.includes(id) && this.isActive(candidateId)) {
          visited.add(candidateId);
          visit(candidateId);
        }
      }
    };
    visit(moduleId);
    return Array.from(visited);
  }

  /**
   * Groups all registered modules into topological tiers so every dependency
   * appears in a strictly earlier tier than modules that depend on it.
   */
  computeDependencyTiers(): string[][] {
    const tierMemo = new Map<string, number>();
    const visiting = new Set<string>();

    const getTier = (id: string): number => {
      if (tierMemo.has(id)) return tierMemo.get(id)!;
      if (visiting.has(id)) return 0;
      visiting.add(id);
      const def = this.definitions.get(id);
      let maxDepTier = -1;
      if (def) {
        for (const dep of def.manifest.dependencies) {
          if (this.definitions.has(dep)) {
            maxDepTier = Math.max(maxDepTier, getTier(dep));
          }
        }
      }
      visiting.delete(id);
      const tier = maxDepTier + 1;
      tierMemo.set(id, tier);
      return tier;
    };

    const buckets = new Map<number, string[]>();
    for (const id of this.definitions.keys()) {
      const tier = getTier(id);
      const list = buckets.get(tier) ?? [];
      list.push(id);
      buckets.set(tier, list);
    }

    return Array.from(buckets.entries())
      .sort(([a], [b]) => a - b)
      .map(([, ids]) => ids.sort((a, b) => a.localeCompare(b)));
  }

  async activate(moduleId: string, options?: { autoEnableDependencies?: boolean }): Promise<ModuleOperationResult> {
    const def = this.definitions.get(moduleId);
    if (!def) {
      return { ok: false, moduleId, changedIds: [], error: `Module "${moduleId}" not found.` };
    }
    if (this.isActive(moduleId)) {
      return { ok: true, moduleId, changedIds: [] };
    }

    const missingDeps = def.manifest.dependencies.filter((depId) => !this.definitions.has(depId));
    if (missingDeps.length > 0) {
      return {
        ok: false,
        moduleId,
        changedIds: [],
        missingDependencies: missingDeps,
        error: `Missing unknown dependencies: ${missingDeps.join(', ')}`,
      };
    }

    const inactiveDeps = this.collectTransitiveInactiveDeps(moduleId);
    if (inactiveDeps.length > 0 && !options?.autoEnableDependencies) {
      const directInactive = def.manifest.dependencies.filter((depId) => !this.isActive(depId));
      return {
        ok: false,
        moduleId,
        changedIds: [],
        missingDependencies: directInactive.length > 0 ? directInactive : inactiveDeps,
        error: `Requires active module(s): ${(directInactive.length > 0 ? directInactive : inactiveDeps).join(', ')}`,
      };
    }

    const changedIds: string[] = [];
    const order = this.resolveActivationOrder([moduleId, ...inactiveDeps]);
    for (const id of order) {
      if (this.isActive(id)) continue;
      const result = await this.activateInternal(id, true);
      if (!result.ok) {
        return {
          ok: false,
          moduleId,
          changedIds,
          error: result.error,
        };
      }
      changedIds.push(id);
    }

    this.persist();
    return { ok: true, moduleId, changedIds };
  }

  async deactivate(moduleId: string, options?: { cascade?: boolean }): Promise<ModuleOperationResult> {
    const def = this.definitions.get(moduleId);
    if (!def) {
      return { ok: false, moduleId, changedIds: [], error: `Module "${moduleId}" not found.` };
    }
    if (def.manifest.mandatory) {
      return {
        ok: false,
        moduleId,
        changedIds: [],
        error: `Module "${def.manifest.name}" is mandatory and cannot be deactivated.`,
      };
    }
    if (!this.isActive(moduleId)) {
      return { ok: true, moduleId, changedIds: [] };
    }

    const activeDependents = this.getAllDependentsRecursive(moduleId);
    if (activeDependents.length > 0 && !options?.cascade) {
      return {
        ok: false,
        moduleId,
        changedIds: [],
        blockedByDependents: activeDependents,
        error: `Required by active module(s): ${activeDependents.join(', ')}`,
      };
    }

    const targets = [...activeDependents.reverse(), moduleId];
    const changedIds: string[] = [];
    for (const id of targets) {
      const targetDef = this.definitions.get(id);
      if (!targetDef || targetDef.manifest.mandatory) continue;
      if (!this.isActive(id)) continue;
      await this.deactivateInternal(id);
      changedIds.push(id);
    }

    this.persist();
    return { ok: true, moduleId, changedIds };
  }

  updateConfig(
    moduleId: string,
    patch: Record<string, boolean | number | string>
  ): AiModuleStateRecord | undefined {
    const state = this.states.get(moduleId);
    const def = this.definitions.get(moduleId);
    if (!state || !def) return undefined;

    const schemaByKey = new Map(def.manifest.configSchema.map((f) => [f.key, f]));
    const nextConfig: Record<string, boolean | number | string> = { ...state.config };
    let changed = false;

    for (const [k, v] of Object.entries(patch)) {
      const field = schemaByKey.get(k);
      if (!field) continue;
      if (field.type === 'boolean') {
        if (typeof v !== 'boolean') continue;
        nextConfig[k] = v;
        changed = true;
      } else if (field.type === 'number') {
        const num = typeof v === 'number' ? v : Number(v);
        if (!Number.isFinite(num)) continue;
        nextConfig[k] = num;
        changed = true;
      } else if (field.type === 'select') {
        if (typeof v !== 'string') continue;
        if (field.options && field.options.length > 0 && !field.options.includes(v)) continue;
        nextConfig[k] = v;
        changed = true;
      } else if (field.type === 'string') {
        if (typeof v !== 'string') continue;
        nextConfig[k] = v;
        changed = true;
      }
    }

    if (!changed) {
      return { ...state, config: { ...state.config } };
    }

    state.config = nextConfig;
    state.lastUpdatedAt = new Date().toISOString();
    this.events.emit('module:config-updated', moduleId, { moduleId, config: nextConfig });
    this.persist();
    return { ...state, config: { ...state.config } };
  }

  async runHealthCheck(moduleId: string): Promise<AiModuleHealthReport> {
    const def = this.definitions.get(moduleId);
    const state = this.states.get(moduleId);
    const checkedAt = new Date().toISOString();
    if (!def || !state) {
      return {
        moduleId,
        status: 'unavailable',
        summary: `Module "${moduleId}" is not registered.`,
        checkedAt,
      };
    }
    if (state.state !== 'active') {
      const report: AiModuleHealthReport = {
        moduleId,
        status: state.state === 'error' ? 'unavailable' : 'inactive',
        summary: state.lastError ?? 'Module is currently inactive.',
        checkedAt,
      };
      state.lastHealth = report;
      this.persist();
      return report;
    }

    try {
      const report = def.healthCheck
        ? await def.healthCheck(this.createContext(moduleId))
        : {
            moduleId,
            status: 'healthy' as const,
            summary: 'Active and operational.',
            checkedAt,
          };
      state.lastHealth = report;
      this.persist();
      return report;
    } catch (err) {
      const report: AiModuleHealthReport = {
        moduleId,
        status: 'degraded',
        summary: err instanceof Error ? err.message : 'Health check failed.',
        checkedAt,
      };
      state.lastHealth = report;
      this.persist();
      return report;
    }
  }

  async runAllHealthChecks(): Promise<Record<string, AiModuleHealthReport>> {
    const reports: Record<string, AiModuleHealthReport> = {};
    for (const id of this.definitions.keys()) {
      reports[id] = await this.runHealthCheck(id);
    }
    return reports;
  }

  async shutdownAll(): Promise<void> {
    const activeIds = Array.from(this.states.values())
      .filter((s) => s.state === 'active')
      .map((s) => s.moduleId);
    const order = this.resolveActivationOrder(activeIds).reverse();
    for (const id of order) {
      await this.deactivateInternal(id, true);
    }
  }

  private async activateInternal(moduleId: string, emitPersist: boolean): Promise<{ ok: boolean; error?: string }> {
    const def = this.definitions.get(moduleId);
    const state = this.states.get(moduleId);
    if (!def || !state) return { ok: false, error: `Module "${moduleId}" not found.` };

    const now = new Date().toISOString();
    state.state = 'activating';
    state.lastError = undefined;
    state.lastUpdatedAt = now;

    try {
      // Ensure compatibility with platform major version
      const reqMajor = def.manifest.compatiblePlatformVersion.split('.')[0];
      const curMajor = AI_PLATFORM_VERSION.split('.')[0];
      if (reqMajor !== curMajor) {
        throw new Error(
          `Incompatible platform version ${AI_PLATFORM_VERSION} (requires ${def.manifest.compatiblePlatformVersion}).`
        );
      }

      if (def.onActivate) {
        await def.onActivate(this.createContext(moduleId));
      }

      state.state = 'active';
      state.enabled = true;
      state.lastActivatedAt = now;
      state.lastUpdatedAt = now;
      state.lastHealth = def.healthCheck
        ? await def.healthCheck(this.createContext(moduleId))
        : {
            moduleId,
            status: 'healthy',
            summary: 'Active and operational.',
            checkedAt: now,
          };

      this.events.emit('module:activated', moduleId, { moduleId, version: def.manifest.version });
      if (emitPersist) this.persist();
      return { ok: true };
    } catch (err) {
      // Atomic rollback of partial registrations
      this.cleanupModuleResources(moduleId);
      const message = err instanceof Error ? err.message : String(err);
      state.state = 'error';
      state.enabled = Boolean(def.manifest.mandatory);
      state.lastError = message;
      state.lastUpdatedAt = new Date().toISOString();
      state.lastHealth = {
        moduleId,
        status: 'unavailable',
        summary: message,
        checkedAt: state.lastUpdatedAt,
      };
      this.events.emit('module:error', moduleId, { moduleId, error: message });
      if (emitPersist) this.persist();
      return { ok: false, error: message };
    }
  }

  private async deactivateInternal(moduleId: string, preserveEnabledFlag = false): Promise<void> {
    const def = this.definitions.get(moduleId);
    const state = this.states.get(moduleId);
    if (!def || !state) return;

    state.state = 'deactivating';
    try {
      if (def.onDeactivate) {
        await def.onDeactivate(this.createContext(moduleId));
      }
    } catch (err) {
      state.lastError = err instanceof Error ? err.message : String(err);
    } finally {
      this.cleanupModuleResources(moduleId);
      state.state = 'inactive';
      if (!preserveEnabledFlag) {
        state.enabled = false;
      }
      state.lastUpdatedAt = new Date().toISOString();
      state.lastHealth = {
        moduleId,
        status: 'inactive',
        summary: 'Module deactivated cleanly. Data and configuration preserved.',
        checkedAt: state.lastUpdatedAt,
      };
      this.events.emit('module:deactivated', moduleId, { moduleId });
    }
  }

  private cleanupModuleResources(moduleId: string): void {
    this.services.disposeOwner(moduleId);
    const disposers = this.listenerDisposers.get(moduleId);
    if (disposers) {
      for (const dispose of disposers) {
        try {
          dispose();
        } catch {
          // ignore disposal errors
        }
      }
      this.listenerDisposers.delete(moduleId);
    }
  }

  private createContext(moduleId: string): AiModuleRuntimeContext {
    return {
      moduleId,
      getConfig: () => ({ ...(this.states.get(moduleId)?.config ?? {}) }),
      registerService: (key, impl) => this.services.register(moduleId, key, impl),
      getService: (key) => this.services.get(key),
      emit: (event, payload) => {
        this.events.emit(event, moduleId, payload);
      },
      on: (event, handler) => {
        const dispose = this.events.on(event, handler);
        const list = this.listenerDisposers.get(moduleId) ?? [];
        list.push(dispose);
        this.listenerDisposers.set(moduleId, list);
        return dispose;
      },
    };
  }

  private validateManifest(def: AiModuleDefinition): void {
    const m = def.manifest;
    if (!m.id || !/^[a-z0-9-]+$/.test(m.id)) {
      throw new Error(`Invalid module ID "${m.id}". Must be lowercase alphanumeric with hyphens.`);
    }
    if (!m.name.trim()) {
      throw new Error(`Module "${m.id}" must declare a non-empty name.`);
    }
    if (!m.version.trim()) {
      throw new Error(`Module "${m.id}" must declare a version.`);
    }
    if (this.definitions.has(m.id)) {
      throw new Error(`Duplicate module ID "${m.id}".`);
    }
  }

  private detectCycles(): void {
    const visiting = new Set<string>();
    const visited = new Set<string>();

    const dfs = (id: string) => {
      if (visited.has(id)) return;
      if (visiting.has(id)) {
        throw new Error(`Circular dependency detected involving AI module "${id}".`);
      }
      visiting.add(id);
      const def = this.definitions.get(id);
      if (def) {
        for (const dep of def.manifest.dependencies) {
          if (this.definitions.has(dep)) dfs(dep);
        }
      }
      visiting.delete(id);
      visited.add(id);
    };

    for (const id of this.definitions.keys()) {
      dfs(id);
    }
  }

  private collectTransitiveInactiveDeps(moduleId: string): string[] {
    const collected = new Set<string>();
    const visit = (id: string) => {
      const def = this.definitions.get(id);
      if (!def) return;
      for (const dep of def.manifest.dependencies) {
        if (collected.has(dep) || !this.definitions.has(dep)) continue;
        if (!this.isActive(dep)) {
          collected.add(dep);
          visit(dep);
        }
      }
    };
    visit(moduleId);
    return Array.from(collected);
  }

  private resolveActivationOrder(targetIds: string[]): string[] {
    const ordered: string[] = [];
    const seen = new Set<string>();
    const targetSet = new Set(targetIds);

    const visit = (id: string) => {
      if (seen.has(id)) return;
      seen.add(id);
      const def = this.definitions.get(id);
      if (def) {
        for (const dep of def.manifest.dependencies) {
          if (targetSet.has(dep)) visit(dep);
        }
      }
      ordered.push(id);
    };

    for (const id of targetIds) {
      visit(id);
    }
    return ordered;
  }

  private persist(): void {
    this.onPersist(this.getAllStates());
  }
}
