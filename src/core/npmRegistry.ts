import * as ReactModule from 'react';
import * as ReactDomModule from 'react-dom';
import * as ZodModule from '@/src/valdevra/zodCompat';
import * as LucideReactModule from '@/src/valdevra/iconsReact';
import * as ClsxModule from '@/src/valdevra/classes';
import * as TailwindMergeModule from '@/src/valdevra/twStyles';
import * as CvaModule from '@/src/valdevra/variants';
import * as ZustandModule from '@/src/valdevra/storeCompat';
import * as MotionReactModule from '@/src/valdevra/motionReact';
import {
  BLOCKED_NPM_PACKAGE_COUNT,
  BUILTIN_NPM_LIBRARIES_META,
  VALDEVRA_ERROR_CODES,
  ValdevraError,
  checkNpmDependenciesCompatibility,
  isBlockedNpmPackage,
  isNpmRangeSatisfied,
  isValidNpmPackageName,
  type ValdevraNpmCompatibilityReport,
  type ValdevraNpmLibraryDescriptor,
  type ValdevraNpmLibraryMeta,
  type ValdevraNpmLibraryReportRow,
  type ValdevraNpmRegistryReport,
  type ValdevraNpmSelfTestResult,
  type ValdevraPluginLibrariesAPI,
} from '@cmsvaldevra/sdk';

export interface NpmBridgePolicy {
  readonly enableNpmLibraryBridge: boolean;
  readonly requireDeclaredNpmDependencies: boolean;
  readonly strictNpmSemverMatching: boolean;
  readonly allowDynamicHostNpmRegistration: boolean;
  readonly disabledNpmLibraries: readonly string[];
}

interface InternalLibraryEntry {
  meta: ValdevraNpmLibraryMeta;
  load: () => unknown | Promise<unknown>;
  cachedModule?: unknown;
  loaded: boolean;
  resolutionCount: number;
  lastResolvedAt: string | null;
  consumers: Set<string>;
}

const CORE_MODULE_MAP: Readonly<Record<string, unknown>> = {
  react: ReactModule,
  'react-dom': ReactDomModule,
  zod: ZodModule,
  'lucide-react': LucideReactModule,
  clsx: ClsxModule,
  'tailwind-merge': TailwindMergeModule,
  'class-variance-authority': CvaModule,
  zustand: ZustandModule,
  'motion/react': MotionReactModule,
};

/**
 * Safely normalizes an imported module namespace without mutating read-only ESM bindings.
 */
function getExportKeys(mod: unknown): string[] {
  if (!mod || (typeof mod !== 'object' && typeof mod !== 'function')) return [];
  try {
    return Object.keys(mod as Record<string, unknown>).filter((k) => !k.startsWith('__'));
  } catch {
    return [];
  }
}

/**
 * ValdevraCMS Core Pro Verified NPM Library Registry.
 * Pure TypeScript runtime bridge providing zero-network, SemVer-checked access
 * to bundled and host-registered npm packages for all user plugins.
 */
export class ValdevraNpmLibraryRegistry {
  private readonly entries = new Map<string, InternalLibraryEntry>();

  constructor() {
    for (const meta of BUILTIN_NPM_LIBRARIES_META) {
      const mod = CORE_MODULE_MAP[meta.name];
      this.entries.set(meta.name, {
        meta: Object.freeze({ ...meta }),
        load: () => mod,
        cachedModule: mod,
        loaded: mod !== undefined,
        resolutionCount: 0,
        lastResolvedAt: null,
        consumers: new Set<string>(),
      });
    }
  }

  /**
   * Registers a host-installed npm package so plugins can consume it via `api.libs`.
   * Rejects blocked network/server/internal packages and invalid specifiers.
   */
  registerLibrary<TModule = unknown>(
    descriptor: ValdevraNpmLibraryDescriptor<TModule>,
    options?: { allowHostRegistration?: boolean }
  ): ValdevraNpmLibraryMeta {
    if (options?.allowHostRegistration === false) {
      throw new ValdevraError(
        'Dynamic host npm library registration is currently disabled in Core Pro -> NPM Libraries.',
        VALDEVRA_ERROR_CODES.NPM_LIBRARY_BLOCKED,
        'npm-registry'
      );
    }

    const name = descriptor.name.trim();
    if (!isValidNpmPackageName(name)) {
      throw new ValdevraError(
        `Invalid npm package specifier "${descriptor.name}".`,
        VALDEVRA_ERROR_CODES.VALIDATION_ERROR,
        'npm-registry'
      );
    }

    const blockCheck = isBlockedNpmPackage(name);
    if (blockCheck.blocked) {
      throw new ValdevraError(
        `Cannot register blocked npm library "${name}": ${blockCheck.reason ?? 'restricted by security policy'}`,
        VALDEVRA_ERROR_CODES.NPM_LIBRARY_BLOCKED,
        'npm-registry'
      );
    }

    const existing = this.entries.get(name);
    if (existing?.meta.source === 'core-bundled') {
      throw new ValdevraError(
        `Core-bundled npm library "${name}" v${existing.meta.version} cannot be overwritten by a host registration.`,
        VALDEVRA_ERROR_CODES.NPM_LIBRARY_BLOCKED,
        'npm-registry'
      );
    }

    const version = descriptor.version.trim();
    if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.test(version)) {
      throw new ValdevraError(
        `Invalid SemVer version "${descriptor.version}" for npm library "${name}".`,
        VALDEVRA_ERROR_CODES.VALIDATION_ERROR,
        'npm-registry'
      );
    }

    if (typeof descriptor.load !== 'function' && descriptor.module === undefined) {
      throw new ValdevraError(
        `npm library "${name}" must provide a load() function or preloaded module reference.`,
        VALDEVRA_ERROR_CODES.VALIDATION_ERROR,
        'npm-registry'
      );
    }

    const preloaded = descriptor.module;
    const inferredExports =
      descriptor.exportsPreview.length > 0
        ? [...descriptor.exportsPreview]
        : preloaded !== undefined
          ? getExportKeys(preloaded).slice(0, 12)
          : [];

    const meta: ValdevraNpmLibraryMeta = Object.freeze({
      name,
      version,
      category: descriptor.category ?? 'custom',
      summary: descriptor.summary.trim() || `Host-registered npm package (${name}).`,
      license: descriptor.license.trim() || 'MIT',
      source: 'host-registered',
      locked: false,
      networkFree: descriptor.networkFree ?? true,
      exportsPreview: Object.freeze(inferredExports),
      exampleSnippet:
        descriptor.exampleSnippet.trim() ||
        `const lib = await api.libs.load('${name}');`,
    });

    this.entries.set(name, {
      meta,
      load: descriptor.load ?? (() => preloaded),
      cachedModule: preloaded,
      loaded: preloaded !== undefined,
      resolutionCount: existing?.resolutionCount ?? 0,
      lastResolvedAt: existing?.lastResolvedAt ?? null,
      consumers: existing?.consumers ?? new Set<string>(),
    });

    return meta;
  }

  /**
   * Unregisters a custom host-registered npm package. Core-bundled packages cannot be removed.
   */
  unregisterLibrary(name: string): boolean {
    const entry = this.entries.get(name.trim());
    if (!entry) return false;
    if (entry.meta.source === 'core-bundled') {
      throw new ValdevraError(
        `Core-bundled npm library "${name}" cannot be removed. Toggle it off in Core Pro -> NPM Libraries instead.`,
        VALDEVRA_ERROR_CODES.NPM_LIBRARY_BLOCKED,
        'npm-registry'
      );
    }
    return this.entries.delete(name.trim());
  }

  getMeta(name: string): ValdevraNpmLibraryMeta | null {
    return this.entries.get(name.trim())?.meta ?? null;
  }

  listAllMeta(): ValdevraNpmLibraryMeta[] {
    return Array.from(this.entries.values()).map((e) => e.meta);
  }

  listEnabledMeta(policy: NpmBridgePolicy): ValdevraNpmLibraryMeta[] {
    if (!policy.enableNpmLibraryBridge) return [];
    const disabled = new Set(policy.disabledNpmLibraries);
    return Array.from(this.entries.values())
      .filter((e) => e.meta.locked || !disabled.has(e.meta.name))
      .map((e) => e.meta);
  }

  /**
   * Lists the native Valdevra Framework replacement module mapped to each of the
   * nine core bundled packages. Existing package resolution remains unchanged
   * until dependency isolation verification completes.
   */
  listNativeReplacements(): ReadonlyArray<{
    packageName: string;
    nativeNamespace: string;
    nativeModulePath: string;
    status: 'native-ready-coexisting' | 'native-switched';
  }> {
    return Object.freeze([
      { packageName: 'react', nativeNamespace: 'Valdevra.Runtime', nativeModulePath: 'src/valdevra/hooks.ts', status: 'native-ready-coexisting' },
      { packageName: 'react-dom', nativeNamespace: 'Valdevra.DOM', nativeModulePath: 'src/valdevra/dom.ts', status: 'native-ready-coexisting' },
      { packageName: 'zod', nativeNamespace: 'Valdevra.Schema', nativeModulePath: 'src/valdevra/zodCompat.ts', status: 'native-switched' },
      { packageName: 'lucide-react', nativeNamespace: 'Valdevra.Icons', nativeModulePath: 'src/valdevra/iconsReact.tsx', status: 'native-switched' },
      { packageName: 'clsx', nativeNamespace: 'Valdevra.Classes', nativeModulePath: 'src/valdevra/classes.ts', status: 'native-switched' },
      { packageName: 'tailwind-merge', nativeNamespace: 'Valdevra.Styles', nativeModulePath: 'src/valdevra/twStyles.ts', status: 'native-switched' },
      { packageName: 'class-variance-authority', nativeNamespace: 'Valdevra.Variants', nativeModulePath: 'src/valdevra/variants.ts', status: 'native-switched' },
      { packageName: 'zustand', nativeNamespace: 'Valdevra.Store', nativeModulePath: 'src/valdevra/storeCompat.ts', status: 'native-switched' },
      { packageName: 'motion/react', nativeNamespace: 'Valdevra.Motion', nativeModulePath: 'src/valdevra/motionReact.tsx', status: 'native-switched' },
    ]);
  }

  clearPluginConsumption(pluginId: string): void {
    for (const entry of this.entries.values()) {
      entry.consumers.delete(pluginId);
    }
  }

  clearAllConsumption(): void {
    for (const entry of this.entries.values()) {
      entry.consumers.clear();
    }
  }

  checkCompatibility(
    requirements: Record<string, string> | undefined,
    policy: NpmBridgePolicy
  ): ValdevraNpmCompatibilityReport {
    const available = this.listAllMeta();
    const disabled = new Set<string>();
    if (!policy.enableNpmLibraryBridge) {
      for (const lib of available) {
        if (!lib.locked) disabled.add(lib.name);
      }
    } else {
      for (const name of policy.disabledNpmLibraries) {
        const entry = this.entries.get(name);
        if (entry && !entry.meta.locked) {
          disabled.add(name);
        }
      }
    }
    return checkNpmDependenciesCompatibility(
      requirements,
      available,
      disabled,
      policy.strictNpmSemverMatching
    );
  }

  /**
   * Runs a real in-browser / in-Node smoke test verifying a registered npm library
   * actually resolves and exposes real exports.
   */
  async testLibrary(name: string): Promise<ValdevraNpmSelfTestResult> {
    const start = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const entry = this.entries.get(name.trim());
    if (!entry) {
      return {
        name,
        version: '0.0.0',
        ok: false,
        durationMs: 0,
        exportCount: 0,
        sampleExports: [],
        message: `Package "${name}" is not registered in Core Pro.`,
      };
    }

    try {
      const mod = entry.loaded ? entry.cachedModule : await entry.load();
      if (mod === undefined || mod === null) {
        throw new Error('Loader returned empty module reference.');
      }
      entry.cachedModule = mod;
      entry.loaded = true;

      // Extra functional sanity probe for core bundled libs
      if (entry.meta.name === 'zod') {
        const parsed = (mod as typeof ZodModule).z.string().min(1).safeParse('valdevra');
        if (!parsed.success) throw new Error('Zod string validation probe failed.');
      } else if (entry.meta.name === 'clsx') {
        const out = (mod as typeof ClsxModule).clsx('a', false && 'b', 'c');
        if (out !== 'a c') throw new Error('clsx probe returned unexpected output.');
      } else if (entry.meta.name === 'tailwind-merge') {
        const out = (mod as typeof TailwindMergeModule).twMerge('px-2 px-4');
        if (out !== 'px-4') throw new Error('tailwind-merge deduplication probe failed.');
      } else if (entry.meta.name === 'class-variance-authority') {
        const fn = (mod as typeof CvaModule).cva('btn', { variants: { s: { sm: 'text-xs' } } });
        if (!fn({ s: 'sm' }).includes('text-xs')) throw new Error('cva probe failed.');
      } else if (entry.meta.name === 'zustand') {
        const st = (mod as typeof ZustandModule).createStore(() => ({ ok: true }));
        if (!st.getState().ok) throw new Error('zustand createStore probe failed.');
      }

      const keys = getExportKeys(mod);
      const end = typeof performance !== 'undefined' ? performance.now() : Date.now();
      return {
        name: entry.meta.name,
        version: entry.meta.version,
        ok: true,
        durationMs: Math.max(0.1, Number((end - start).toFixed(2))),
        exportCount: keys.length,
        sampleExports: keys.slice(0, 8),
        message: `Loaded v${entry.meta.version} cleanly (${keys.length} exports verified).`,
      };
    } catch (err) {
      const end = typeof performance !== 'undefined' ? performance.now() : Date.now();
      return {
        name: entry.meta.name,
        version: entry.meta.version,
        ok: false,
        durationMs: Math.max(0.1, Number((end - start).toFixed(2))),
        exportCount: 0,
        sampleExports: [],
        message: err instanceof Error ? err.message : String(err),
      };
    }
  }

  /**
   * Produces a read-only telemetry report for Core Pro -> NPM Libraries UI.
   */
  getReport(
    policy: NpmBridgePolicy,
    activeDeclaredMap: ReadonlyMap<string, readonly string[]>
  ): ValdevraNpmRegistryReport {
    const disabledSet = new Set(policy.disabledNpmLibraries);
    const rows: ValdevraNpmLibraryReportRow[] = [];
    const uniqueConsumers = new Set<string>();
    let totalResolutions = 0;
    let enabledCount = 0;
    let customHostCount = 0;

    for (const entry of this.entries.values()) {
      const enabled =
        Boolean(entry.meta.locked) ||
        (policy.enableNpmLibraryBridge && !disabledSet.has(entry.meta.name));
      if (enabled) enabledCount += 1;
      if (entry.meta.source === 'host-registered') customHostCount += 1;
      totalResolutions += entry.resolutionCount;

      const declaredBy = activeDeclaredMap.get(entry.meta.name) ?? [];
      const consumers = Array.from(new Set([...entry.consumers, ...declaredBy])).sort();
      for (const c of consumers) uniqueConsumers.add(c);

      rows.push(
        Object.freeze({
          ...entry.meta,
          enabled,
          loaded: entry.loaded,
          consumers: Object.freeze(consumers),
          declaredBy: Object.freeze([...declaredBy].sort()),
          resolutionCount: entry.resolutionCount,
          lastResolvedAt: entry.lastResolvedAt,
        })
      );
    }

    return Object.freeze({
      bridgeEnabled: policy.enableNpmLibraryBridge,
      requireDeclaredDependencies: policy.requireDeclaredNpmDependencies,
      strictSemverMatching: policy.strictNpmSemverMatching,
      allowHostRegistration: policy.allowDynamicHostNpmRegistration,
      totalLibraries: rows.length,
      enabledCount,
      disabledCount: rows.length - enabledCount,
      customHostCount,
      blockedRuleCount: BLOCKED_NPM_PACKAGE_COUNT,
      totalResolutions,
      activeConsumerCount: uniqueConsumers.size,
      libraries: Object.freeze(rows),
    });
  }

  /**
   * Creates a frozen, scoped `api.libs` interface for a specific plugin.
   * When `dryRun` is true (shadow preflight sandbox), access checks run normally
   * without mutating live telemetry counters or consumer lists.
   */
  createPluginApi(params: {
    pluginId: string;
    declaredNpmDependencies?: Record<string, string>;
    getPolicy: () => NpmBridgePolicy;
    dryRun?: boolean;
    onAccess?: (packageName: string) => void;
  }): ValdevraPluginLibrariesAPI {
    const { pluginId, declaredNpmDependencies, getPolicy, dryRun = false, onAccess } = params;
    const declared = declaredNpmDependencies ?? {};

    const validateAccess = (rawName: string): InternalLibraryEntry => {
      const name = rawName.trim();
      const policy = getPolicy();

      const blockCheck = isBlockedNpmPackage(name);
      if (blockCheck.blocked) {
        throw new ValdevraError(
          `Plugin "${pluginId}" cannot load blocked npm library "${name}": ${blockCheck.reason ?? 'restricted by security policy'}`,
          VALDEVRA_ERROR_CODES.NPM_LIBRARY_BLOCKED,
          pluginId
        );
      }

      const entry = this.entries.get(name);
      if (!entry) {
        throw new ValdevraError(
          `npm library "${name}" is not installed in Core Pro. Install it locally and register it via kernel.registerNpmLibrary() or use one of: ${this.listEnabledMeta(policy)
            .map((l) => l.name)
            .join(', ')}.`,
          VALDEVRA_ERROR_CODES.NPM_LIBRARY_UNAVAILABLE,
          pluginId
        );
      }

      const isLocked = Boolean(entry.meta.locked);
      if (!isLocked && !policy.enableNpmLibraryBridge) {
        throw new ValdevraError(
          `Core Pro NPM Library Bridge is currently disabled. Re-enable it in Core Pro -> NPM Libraries to load "${name}".`,
          VALDEVRA_ERROR_CODES.NPM_LIBRARY_UNAVAILABLE,
          pluginId
        );
      }

      if (!isLocked && policy.disabledNpmLibraries.includes(name)) {
        throw new ValdevraError(
          `npm library "${name}" v${entry.meta.version} is disabled by administrator policy in Core Pro -> NPM Libraries.`,
          VALDEVRA_ERROR_CODES.NPM_LIBRARY_UNAVAILABLE,
          pluginId
        );
      }

      const declaredRange = declared[name];
      if (!isLocked && policy.requireDeclaredNpmDependencies && !declaredRange) {
        throw new ValdevraError(
          `Plugin "${pluginId}" attempted to load "${name}" without declaring it in manifest.npmDependencies (e.g. "${name}": "^${entry.meta.version}").`,
          VALDEVRA_ERROR_CODES.NPM_LIBRARY_UNDECLARED,
          pluginId
        );
      }

      if (
        declaredRange &&
        policy.strictNpmSemverMatching &&
        !isNpmRangeSatisfied(entry.meta.version, declaredRange)
      ) {
        throw new ValdevraError(
          `Plugin "${pluginId}" requires "${name}" ${declaredRange}, but Core Pro provides v${entry.meta.version}.`,
          VALDEVRA_ERROR_CODES.NPM_LIBRARY_VERSION_MISMATCH,
          pluginId
        );
      }

      return entry;
    };

    const recordHit = (entry: InternalLibraryEntry) => {
      onAccess?.(entry.meta.name);
      if (!dryRun) {
        entry.resolutionCount += 1;
        entry.lastResolvedAt = new Date().toISOString();
        entry.consumers.add(pluginId);
      }
    };

    return Object.freeze({
      has: (rawName: string) => {
        try {
          validateAccess(rawName);
          return true;
        } catch {
          return false;
        }
      },
      isDeclared: (rawName: string) => Object.prototype.hasOwnProperty.call(declared, rawName.trim()),
      get: <T = unknown>(rawName: string): T | undefined => {
        try {
          const entry = validateAccess(rawName);
          if (!entry.loaded) {
            const maybeMod = entry.load();
            if (maybeMod && typeof (maybeMod as Promise<unknown>).then === 'function') {
              return undefined;
            }
            entry.cachedModule = maybeMod;
            entry.loaded = true;
          }
          recordHit(entry);
          return entry.cachedModule as T;
        } catch {
          return undefined;
        }
      },
      require: <T = unknown>(rawName: string): T => {
        const entry = validateAccess(rawName);
        if (!entry.loaded) {
          const maybeMod = entry.load();
          if (maybeMod && typeof (maybeMod as Promise<unknown>).then === 'function') {
            throw new ValdevraError(
              `npm library "${entry.meta.name}" is lazy-loaded. Use "await api.libs.load('${entry.meta.name}')" instead of synchronous api.libs.require().`,
              VALDEVRA_ERROR_CODES.NPM_LIBRARY_UNAVAILABLE,
              pluginId
            );
          }
          entry.cachedModule = maybeMod;
          entry.loaded = true;
        }
        recordHit(entry);
        return entry.cachedModule as T;
      },
      load: async <T = unknown>(rawName: string): Promise<T> => {
        const entry = validateAccess(rawName);
        if (!entry.loaded) {
          const resolved = await entry.load();
          if (resolved === undefined || resolved === null) {
            throw new ValdevraError(
              `npm library "${entry.meta.name}" loader returned an empty module.`,
              VALDEVRA_ERROR_CODES.NPM_LIBRARY_UNAVAILABLE,
              pluginId
            );
          }
          entry.cachedModule = resolved;
          entry.loaded = true;
        }
        recordHit(entry);
        return entry.cachedModule as T;
      },
      list: () => Object.freeze(this.listEnabledMeta(getPolicy())),
      getMeta: (rawName: string) => this.getMeta(rawName),
      checkCompatibility: (requirements: Record<string, string>) =>
        this.checkCompatibility(requirements, getPolicy()),
    });
  }
}
