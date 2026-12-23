import type {
  SocialCapabilityId,
  SocialCapabilityRecord,
  SocialComponentRecord,
  SocialDependencyPlan,
  SocialModuleManifest,
  SocialModuleStateRecord,
  SocialPresetManifest,
} from './contracts';

/**
 * Pure, deterministic dependency resolver and capability registry helpers.
 * Zero React or DOM dependencies so every invariant is unit-testable via Vitest / node:test.
 */

export function detectCircularDependencies(
  modules: readonly SocialModuleManifest[]
): string[][] {
  const byId = new Map(modules.map((m) => [m.id, m]));
  const visiting = new Set<string>();
  const visited = new Set<string>();
  const cycles: string[][] = [];

  function dfs(id: string, stack: string[]) {
    if (visiting.has(id)) {
      const start = stack.indexOf(id);
      if (start >= 0) {
        cycles.push([...stack.slice(start), id]);
      }
      return;
    }
    if (visited.has(id)) return;
    visiting.add(id);
    stack.push(id);
    const mod = byId.get(id);
    if (mod) {
      for (const dep of mod.dependencies) {
        dfs(dep, stack);
      }
    }
    stack.pop();
    visiting.delete(id);
    visited.add(id);
  }

  for (const mod of modules) {
    if (!visited.has(mod.id)) {
      dfs(mod.id, []);
    }
  }
  return cycles;
}

export function resolveActivationOrder(
  targetIds: readonly string[],
  modules: readonly SocialModuleManifest[]
): {
  order: string[];
  missingIds: string[];
  requiredAdded: string[];
  circularPaths: string[][];
} {
  const byId = new Map(modules.map((m) => [m.id, m]));
  const requestedSet = new Set(targetIds);
  const visited = new Set<string>();
  const visiting = new Set<string>();
  const order: string[] = [];
  const missingIds = new Set<string>();
  const requiredAdded = new Set<string>();
  const circularPaths: string[][] = [];

  function visit(id: string, stack: string[]) {
    if (visited.has(id)) return;
    if (visiting.has(id)) {
      const start = stack.indexOf(id);
      if (start >= 0) circularPaths.push([...stack.slice(start), id]);
      return;
    }
    const mod = byId.get(id);
    if (!mod) {
      missingIds.add(id);
      return;
    }
    visiting.add(id);
    stack.push(id);
    for (const dep of mod.dependencies) {
      if (!requestedSet.has(dep)) {
        requiredAdded.add(dep);
      }
      visit(dep, stack);
    }
    stack.pop();
    visiting.delete(id);
    visited.add(id);
    order.push(id);
  }

  for (const id of targetIds) {
    visit(id, []);
  }

  return {
    order,
    missingIds: Array.from(missingIds),
    requiredAdded: Array.from(requiredAdded),
    circularPaths,
  };
}

export function getActiveDependents(
  moduleId: string,
  modules: readonly SocialModuleManifest[],
  moduleStates: Record<string, SocialModuleStateRecord>
): string[] {
  return modules
    .filter((mod) => {
      if (mod.id === moduleId) return false;
      const isActive = moduleStates[mod.id]?.active ?? false;
      return isActive && mod.dependencies.includes(moduleId);
    })
    .map((mod) => mod.id);
}

export function buildInstallationPlan(
  requestedIds: readonly string[],
  modules: readonly SocialModuleManifest[],
  moduleStates: Record<string, SocialModuleStateRecord>
): SocialDependencyPlan {
  const byId = new Map(modules.map((m) => [m.id, m]));
  const resolution = resolveActivationOrder(requestedIds, modules);
  const alreadyActive: string[] = [];
  const toActivate: string[] = [];
  const optionalSet = new Set<string>();
  const permissionsSet = new Set<string>();
  const tablesSet = new Set<string>();
  const conflicts: string[] = [];

  for (const id of resolution.order) {
    const mod = byId.get(id);
    if (!mod) continue;
    const active = moduleStates[id]?.active ?? false;
    if (active) {
      alreadyActive.push(id);
    } else {
      toActivate.push(id);
      for (const perm of mod.permissions) permissionsSet.add(perm);
      for (const tbl of mod.ownedTables) tablesSet.add(tbl);
    }
    for (const opt of mod.optionalIntegrations) {
      if (!resolution.order.includes(opt) && !(moduleStates[opt]?.active ?? false) && byId.has(opt)) {
        optionalSet.add(opt);
      }
    }
  }

  if (resolution.circularPaths.length > 0) {
    conflicts.push(
      `Circular dependency detected: ${resolution.circularPaths.map((c) => c.join(' -> ')).join('; ')}`
    );
  }
  if (resolution.missingIds.length > 0) {
    conflicts.push(`Unknown module identifier(s): ${resolution.missingIds.join(', ')}`);
  }

  return {
    requestedIds: [...requestedIds],
    activationOrder: resolution.order,
    alreadyActive,
    toActivate,
    requiredAdded: resolution.requiredAdded,
    optionalSuggestions: Array.from(optionalSet),
    missingIds: resolution.missingIds,
    conflicts,
    circularPaths: resolution.circularPaths,
    permissionsRequested: Array.from(permissionsSet),
    tablesOwned: Array.from(tablesSet),
    dataPreserved: true,
  };
}

export function buildPresetSwitchPreview(
  preset: SocialPresetManifest,
  modules: readonly SocialModuleManifest[],
  moduleStates: Record<string, SocialModuleStateRecord>
): {
  plan: SocialDependencyPlan;
  currentlyActiveOutsidePreset: string[];
  preservedDataNotice: string;
} {
  const plan = buildInstallationPlan(preset.requiredModules, modules, moduleStates);
  const presetAll = new Set([...preset.requiredModules, ...preset.optionalModules]);
  const currentlyActiveOutsidePreset = modules
    .filter((m) => (moduleStates[m.id]?.active ?? false) && !m.mandatory && !presetAll.has(m.id))
    .map((m) => m.id);

  return {
    plan,
    currentlyActiveOutsidePreset,
    preservedDataNotice:
      'Switching presets never deletes records or silently uninstalls specialist modules. Existing posts, communities, messages, and profiles remain intact.',
  };
}

export function buildCapabilityRegistry(
  modules: readonly SocialModuleManifest[],
  moduleStates: Record<string, SocialModuleStateRecord>
): SocialCapabilityRecord[] {
  const records: SocialCapabilityRecord[] = [];
  for (const mod of modules) {
    const active = moduleStates[mod.id]?.active ?? false;
    for (const capId of mod.providesCapabilities) {
      records.push({
        id: capId,
        version: mod.contractVersion,
        providerModuleId: mod.id,
        providerName: mod.name,
        available: active,
        requiredPermissions: mod.permissions,
        optionalIntegrations: mod.optionalIntegrations,
      });
    }
  }
  return records;
}

export function buildComponentRegistry(
  modules: readonly SocialModuleManifest[],
  moduleStates: Record<string, SocialModuleStateRecord>
): SocialComponentRecord[] {
  const capAvailable = new Set<SocialCapabilityId>();
  for (const rec of buildCapabilityRegistry(modules, moduleStates)) {
    if (rec.available) capAvailable.add(rec.id);
  }
  const components: SocialComponentRecord[] = [];
  for (const mod of modules) {
    const active = moduleStates[mod.id]?.active ?? false;
    for (const compId of mod.providesComponents) {
      components.push({
        id: compId,
        providerModuleId: mod.id,
        version: mod.version,
        requiredCapabilities: mod.providesCapabilities,
        available: active && mod.providesCapabilities.every((c) => capAvailable.has(c)),
      });
    }
  }
  return components;
}
