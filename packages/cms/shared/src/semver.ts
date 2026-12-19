import type { ValdevraPluginManifest } from './types.js';

export interface ParsedSemVer {
  major: number;
  minor: number;
  patch: number;
  prerelease: string;
}

export function parseSemVer(version: string): ParsedSemVer | null {
  const match = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(
    version.trim()
  );
  if (!match) {
    return null;
  }
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease: match[4] ?? '',
  };
}

export function compareSemVer(a: string, b: string): number {
  const pa = parseSemVer(a);
  const pb = parseSemVer(b);
  if (!pa || !pb) {
    return 0;
  }
  if (pa.major !== pb.major) return pa.major - pb.major;
  if (pa.minor !== pb.minor) return pa.minor - pb.minor;
  if (pa.patch !== pb.patch) return pa.patch - pb.patch;
  return 0;
}

export function satisfiesSemVer(version: string, range: string): boolean {
  const v = parseSemVer(version);
  if (!v) return false;
  const trimmed = range.trim();
  if (!trimmed || trimmed === '*') return true;

  if (trimmed.startsWith('^')) {
    const target = parseSemVer(trimmed.slice(1));
    if (!target) return false;
    if (target.major === 0) {
      return v.major === 0 && v.minor === target.minor && v.patch >= target.patch;
    }
    return v.major === target.major && compareSemVer(version, trimmed.slice(1)) >= 0;
  }

  if (trimmed.startsWith('~')) {
    const target = parseSemVer(trimmed.slice(1));
    if (!target) return false;
    return v.major === target.major && v.minor === target.minor && v.patch >= target.patch;
  }

  if (trimmed.startsWith('>=')) {
    return compareSemVer(version, trimmed.slice(2)) >= 0;
  }

  if (trimmed.endsWith('.x')) {
    const parts = trimmed.split('.');
    const major = Number(parts[0]);
    return v.major === major;
  }

  return compareSemVer(version, trimmed) === 0;
}

export function isApiVersionCompatible(pluginApiVersion: string, coreApiVersion: string): boolean {
  const p = parseSemVer(pluginApiVersion);
  const c = parseSemVer(coreApiVersion);
  if (!p || !c) return false;
  if (p.major !== c.major) return false;
  if (p.minor > c.minor) return false;
  return true;
}

export interface DependencyResolutionResult {
  orderedIds: string[];
  errors: string[];
}

export interface PluginLikeWithManifest {
  readonly manifest: Pick<ValdevraPluginManifest, 'id' | 'version' | 'dependencies'>;
}

export function resolvePluginOrder(
  plugins: Map<string, PluginLikeWithManifest>,
  targetIds: string[]
): DependencyResolutionResult {
  const visited = new Set<string>();
  const visiting = new Set<string>();
  const orderedIds: string[] = [];
  const errors: string[] = [];
  const targetSet = new Set(targetIds);

  function visit(id: string, chain: string[]): void {
    if (visited.has(id)) return;
    if (visiting.has(id)) {
      errors.push(`Circular plugin dependency detected: ${[...chain, id].join(' -> ')}`);
      return;
    }

    const plugin = plugins.get(id);
    if (!plugin) {
      errors.push(`Missing plugin "${id}" required by dependency graph.`);
      return;
    }

    visiting.add(id);
    const deps = plugin.manifest.dependencies ?? {};
    for (const [depId, range] of Object.entries(deps)) {
      const depPlugin = plugins.get(depId);
      if (!depPlugin) {
        errors.push(`Plugin "${id}" requires missing dependency "${depId}" (${range}).`);
        continue;
      }
      if (!targetSet.has(depId)) {
        errors.push(`Plugin "${id}" requires dependency "${depId}" to be enabled.`);
        continue;
      }
      if (!satisfiesSemVer(depPlugin.manifest.version, range)) {
        errors.push(
          `Plugin "${id}" requires "${depId}" ${range}, found ${depPlugin.manifest.version}.`
        );
        continue;
      }
      visit(depId, [...chain, id]);
    }

    visiting.delete(id);
    visited.add(id);
    orderedIds.push(id);
  }

  for (const id of targetIds) {
    visit(id, []);
  }

  return { orderedIds, errors };
}
