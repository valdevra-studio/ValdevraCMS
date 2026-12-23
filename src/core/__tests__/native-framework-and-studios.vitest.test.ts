import { describe, expect, it } from 'vitest';
import {
  isNativeValdevraSchema,
  safeParseSettingsSchema,
  validateExternalPlugin,
} from '@cmsvaldevra/sdk';
import { Valdevra } from '@/src/valdevra/native';
import { v } from '@/src/valdevra/validator';
import { cx, cxUnique } from '@/src/valdevra/classes';
import { inspectClassConflicts, mergeClasses } from '@/src/valdevra/twStyles';
import { composeVariants, createVariants, extendVariants, getVariantMeta } from '@/src/valdevra/variants';
import {
  detectDuplicateIconBodies,
  getIcon,
  getIconRegistryStats,
  parseSvgElements,
  registerIcon,
  removeIcon,
  renderIconSvg,
  searchIcons,
  toggleFavoriteIcon,
  validateIconDefinition,
} from '@/src/valdevra/icons';
import {
  createPresenceController,
  createStagger,
  createTween,
  evaluateEasing,
  sampleSpringCurve,
  solveSpring,
  toCssKeyframes,
} from '@/src/valdevra/motion';
import {
  clearRuntimeWarnings,
  createComponentInstance,
  getRuntimeDiagnostics,
  runWithComponentScope,
  unmountComponentInstance,
  useValdevraEffect,
  useValdevraMemo,
  useValdevraReducer,
  useValdevraRef,
  useValdevraState,
} from '@/src/valdevra/hooks';
import {
  clearStoreHistory,
  createComputedSelector,
  createMigratingStorageAdapter,
  diffStateSnapshots,
  getStoreHistory,
  listInspectableStores,
  recordStoreHistory,
  redactSensitiveKeys,
  registerInspectableStore,
  shallowEqual,
} from '@/src/valdevra/storeInspector';
import { computeScrollProgress, INTERACTION_PRESETS } from '@/src/valdevra/motion';
import { create as createCompatHookStore, createStore as createCompatStore } from '@/src/valdevra/storeCompat';
import { motion as valdevraMotion, useInView as useValdevraInView, useReducedMotion as useValdevraReducedMotion } from '@/src/valdevra/motionReact';
import { inspectZodObject } from '@/src/components/admin/SchemaForm';
import { PLUGIN_CATALOG_DATABASE } from '@/src/catalog/pluginsCatalog';
import { getMasterPluginById } from '@/src/catalog/masterPluginsCatalog';
import { ValdevraNpmLibraryRegistry } from '../npmRegistry';
import { checkPluginCompliance } from '../compliance';
import { ValdevraKernel } from '../kernel';
import { createSeedState, MemoryDataAdapter } from '../storage/adapter';

const SEVEN_STUDIO_IDS = [
  'valdevra-ui-studio',
  'valdevra-form-builder',
  'valdevra-icon-studio',
  'valdevra-design-system-studio',
  'valdevra-state-inspector',
  'valdevra-motion-studio',
  'valdevra-developer-tools',
] as const;

describe('Valdevra Native Framework (9 modules)', () => {
  it('exposes all 9 native namespaces on Valdevra', () => {
    expect(Object.keys(Valdevra).sort()).toEqual([
      'Classes',
      'DOM',
      'Icons',
      'Motion',
      'Runtime',
      'Schema',
      'Store',
      'Styles',
      'Variants',
    ]);
  });

  it('Valdevra.Classes composes strings, numbers, arrays, objects and ignores unsafe keys', () => {
    expect(cx('a', false, null, undefined, 0, 2, ['b', ['c']], { d: true, e: false })).toBe('a 2 b c d');
    expect(cxUnique('p-2', 'text-sm', 'p-2')).toBe('text-sm p-2');
    const malicious = JSON.parse('{"__proto__":{"polluted":true},"ok":true}');
    expect(cx(malicious)).toBe('ok');
  });

  it('Valdevra.Styles resolves directional, modifier, arbitrary, and text conflicts accurately', () => {
    expect(mergeClasses('px-4 py-2', 'p-6')).toBe('p-6');
    expect(mergeClasses('p-6', 'px-2')).toBe('p-6 px-2');
    expect(mergeClasses('text-sm text-red-500', 'text-lg')).toBe('text-red-500 text-lg');
    expect(mergeClasses('hover:bg-red-500', 'bg-blue-500', 'hover:bg-green-500')).toBe(
      'bg-blue-500 hover:bg-green-500'
    );
    expect(mergeClasses('w-10', 'w-[320px]')).toBe('w-[320px]');
    const report = inspectClassConflicts('px-4 p-6 bg-white bg-slate-900');
    expect(report.output).toBe('p-6 bg-slate-900');
    expect(report.removedCount).toBe(2);
    expect(report.conflicts.length).toBeGreaterThanOrEqual(1);
  });

  it('Valdevra.Variants supports base, boolean, compound, extend, compose, and strict checks', () => {
    const btn = createVariants('inline-flex items-center px-3 py-1.5', {
      name: 'TestBtn',
      variants: {
        tone: {
          primary: 'bg-slate-900 text-white',
          ghost: 'bg-transparent text-slate-900',
        },
        wide: {
          true: 'w-full',
          false: 'w-auto',
        },
      },
      compoundVariants: [
        { variants: { tone: 'primary', wide: true }, className: 'px-6 font-bold' },
      ],
      defaultVariants: { tone: 'primary', wide: false },
    });

    expect(btn()).toContain('bg-slate-900');
    expect(btn({ wide: true })).toContain('px-6');
    expect(btn({ wide: true })).toContain('font-bold');
    expect(btn({ wide: true })).not.toContain('px-3');
    expect(getVariantMeta(btn).dimensions).toHaveLength(2);

    const ext = extendVariants(btn, 'rounded-lg', {
      variants: { size: { sm: 'text-xs', lg: 'text-lg' } },
      defaultVariants: { size: 'sm' },
    });
    expect(ext({ size: 'lg' })).toContain('text-lg');
    expect(ext({ size: 'lg' })).toContain('rounded-lg');
    expect(composeVariants(() => 'flex p-2', () => 'p-4')).toBe('flex p-4');

    const strictBtn = createVariants('btn', {
      variants: { size: { sm: 'text-xs' } },
      strict: true,
    });
    expect(() => strictBtn({ size: 'xl' as never })).toThrow(/Invalid value/);
  });

  it('Valdevra.Icons registers, sanitizes, searches, renders safely, and manages favorites', () => {
    const statsBefore = getIconRegistryStats();
    expect(statsBefore.builtIn).toBeGreaterThanOrEqual(80);
    expect(searchIcons('arrow').length).toBeGreaterThanOrEqual(4);
    expect(getIcon('house')?.name).toBe('home');

    const bad = validateIconDefinition({
      name: 'xss-test',
      category: 'Security',
      tags: ['test'],
      body: '<script>alert(1)</script><path d="M0 0"/>',
    });
    expect(bad.valid).toBe(false);

    const reg = registerIcon({
      name: 'unit-test-glyph',
      category: 'Development',
      tags: ['unit'],
      body: '<circle cx="12" cy="12" r="5" onload="evil()"/>',
      custom: true,
    });
    expect(reg.valid).toBe(true);
    const svg = renderIconSvg('unit-test-glyph', { size: 16, label: 'Glyph' });
    expect(svg).toContain('role="img"');
    expect(svg).not.toContain('onload');
    const nodes = parseSvgElements(getIcon('unit-test-glyph')!.body);
    expect(nodes).toHaveLength(1);
    expect(nodes[0]?.tag).toBe('circle');
    expect(toggleFavoriteIcon('unit-test-glyph')).toBe(true);
    expect(detectDuplicateIconBodies()).toBeInstanceOf(Array);
    expect(removeIcon('unit-test-glyph')).toBe(true);
  });

  it('Valdevra.Motion computes easing, springs, stagger delays, keyframes, and presence', () => {
    expect(evaluateEasing('linear', 0.5)).toBe(0.5);
    expect(evaluateEasing('easeOutCubic', 1)).toBe(1);
    const spring = solveSpring(0, 1, { stiffness: 300, damping: 24, mass: 1 });
    expect(spring.settled).toBe(true);
    expect(spring.samples.length).toBeGreaterThan(5);
    expect(sampleSpringCurve({ stiffness: 250, damping: 20 }, 16)).toHaveLength(16);
    expect(createStagger(4, { stepMs: 50, from: 'start' })).toEqual([0, 50, 100, 150]);
    const css = toCssKeyframes('fade', [{ opacity: 0 }, { opacity: 1 }]);
    expect(css).toContain('@keyframes fade');

    let finalVal = 0;
    let completed = false;
    createTween({
      from: 0,
      to: 10,
      durationMs: 0,
      onUpdate: (v) => {
        finalVal = v;
      },
      onComplete: () => {
        completed = true;
      },
    });
    expect(finalVal).toBe(10);
    expect(completed).toBe(true);

    const presence = createPresenceController(false, 0);
    presence.setVisible(true);
    expect(presence.getState().visible).toBe(true);
    presence.dispose();
  });

  it('Valdevra.Runtime runs hooks, cleans up effects, and enforces hook order', () => {
    clearRuntimeWarnings();
    const inst = createComponentInstance('CounterTest');
    let cleanupCalled = false;

    const render = (step: number) =>
      runWithComponentScope(inst, () => {
        const [count, setCount] = useValdevraState(step);
        const [sum, dispatch] = useValdevraReducer((s: number, a: number) => s + a, 0);
        const ref = useValdevraRef('init');
        const doubled = useValdevraMemo(() => count * 2, [count]);
        useValdevraEffect(() => {
          return () => {
            cleanupCalled = true;
          };
        }, [count]);
        return { count, setCount, sum, dispatch, ref, doubled };
      });

    const first = render(3);
    expect(first.doubled).toBe(6);
    first.setCount(5);
    first.dispatch(4);
    const second = render(3);
    expect(second.count).toBe(5);
    expect(second.sum).toBe(4);
    expect(second.ref.current).toBe('init');

    unmountComponentInstance(inst);
    expect(cleanupCalled).toBe(true);
    expect(getRuntimeDiagnostics().activeComponents).toBeGreaterThanOrEqual(0);
  });

  it('Valdevra.Store helpers redact secrets, compare shallowly, diff snapshots, and track history', () => {
    expect(shallowEqual({ a: 1, b: 2 }, { a: 1, b: 2 })).toBe(true);
    expect(shallowEqual({ a: 1 }, { a: 2 })).toBe(false);
    expect(redactSensitiveKeys({ user: 'a', apiToken: 'secret', nested: { password: '123' } })).toEqual({
      user: 'a',
      apiToken: '[REDACTED]',
      nested: { password: '[REDACTED]' },
    });
    const diffs = diffStateSnapshots({ count: 1, apiKey: 'a' }, { count: 2, apiKey: 'b', extra: true });
    expect(diffs.find((d) => d.path === 'count')?.after).toBe(2);
    expect(diffs.find((d) => d.path === 'apiKey')?.after).toBe('[REDACTED]');
    expect(diffs.find((d) => d.path === 'extra')?.kind).toBe('added');

    const unreg = registerInspectableStore({
      id: 'unit-store',
      name: 'Unit Store',
      getState: () => ({ count: 1, secretToken: 'abc' }),
      subscribe: () => () => {},
    });
    recordStoreHistory('unit-store', 'inc', { count: 2, secretToken: 'abc' });
    expect(listInspectableStores().some((s) => s.id === 'unit-store')).toBe(true);
    expect(getStoreHistory('unit-store')[0]?.snapshot.secretToken).toBe('[REDACTED]');
    clearStoreHistory('unit-store');
    unreg();
  });
});

describe('Seven Native Valdevra Studio Plugins', () => {
  it('all seven plugins pass SDK contract validation and are bundled in master-native-studios', () => {
    const master = getMasterPluginById('master-native-studios');
    expect(master).toBeDefined();
    expect(master?.members.map((m) => m.pluginId).sort()).toEqual([...SEVEN_STUDIO_IDS].sort());

    for (const id of SEVEN_STUDIO_IDS) {
      const entry = PLUGIN_CATALOG_DATABASE.find((p) => p.id === id);
      expect(entry, `missing catalog plugin ${id}`).toBeDefined();
      const validation = validateExternalPlugin(entry!.plugin);
      expect(validation.valid, `${id} failed validation: ${validation.errors.join(', ')}`).toBe(true);
    }
  });

  it('activates and deactivates all seven plugins cleanly inside ValdevraKernel', async () => {
    const kernel = new ValdevraKernel({
      adapter: new MemoryDataAdapter(createSeedState()),
    });
    await kernel.boot({ safeMode: false });
    for (const entry of PLUGIN_CATALOG_DATABASE) {
      kernel.registerCatalogPlugin(entry);
    }

    for (const id of SEVEN_STUDIO_IDS) {
      await kernel.activatePlugin(id);
    }

    const activeRoutes = kernel.getSnapshot().adminRoutes.map((r) => r.path);
    expect(activeRoutes).toContain('/admin/ui-studio');
    expect(activeRoutes).toContain('/admin/form-builder');
    expect(activeRoutes).toContain('/admin/icon-studio');
    expect(activeRoutes).toContain('/admin/design-system-studio');
    expect(activeRoutes).toContain('/admin/state-inspector');
    expect(activeRoutes).toContain('/admin/motion-studio');
    expect(activeRoutes).toContain('/admin/developer-tools');

    for (const id of SEVEN_STUDIO_IDS) {
      await kernel.deactivatePlugin(id);
    }

    const remainingRoutes = kernel.getSnapshot().adminRoutes.map((r) => r.path);
    expect(remainingRoutes).not.toContain('/admin/ui-studio');
    expect(remainingRoutes).not.toContain('/admin/developer-tools');
  });

  it('validates and introspects native Valdevra Schema plugin settings alongside Zod', async () => {
    const nativeSchema = v.object({
      defaultViewport: v.enum(['mobile', 'tablet', 'desktop']).describe('Preview frame width'),
      maxItems: v.number().int().min(1).max(50).describe('Result limit'),
      enabled: v.boolean(),
    });
    const externalZodLike = {
      _def: { typeName: 'ZodObject' },
      parse: (input: unknown) => {
        const obj = input as Record<string, unknown> | null;
        if (obj && typeof obj.label === 'string' && obj.label.length >= 2) {
          return { label: obj.label };
        }
        throw new Error('String must contain at least 2 character(s)');
      },
      safeParse: (input: unknown) => {
        const obj = input as Record<string, unknown> | null;
        if (obj && typeof obj.label === 'string' && obj.label.length >= 2) {
          return { success: true as const, data: { label: obj.label } };
        }
        return {
          success: false as const,
          error: { issues: [{ path: ['label'], message: 'String must contain at least 2 character(s)' }] },
        };
      },
    };

    expect(isNativeValdevraSchema(nativeSchema)).toBe(true);
    expect(isNativeValdevraSchema(externalZodLike)).toBe(false);

    expect(
      safeParseSettingsSchema(nativeSchema, {
        defaultViewport: 'desktop',
        maxItems: 10,
        enabled: true,
      }).success
    ).toBe(true);

    const nativeFail = safeParseSettingsSchema(nativeSchema, {
      defaultViewport: 'wide',
      maxItems: 99,
      enabled: 'yes',
    });
    expect(nativeFail.success).toBe(false);
    if (!nativeFail.success) {
      expect(nativeFail.error.issues.length).toBeGreaterThanOrEqual(2);
    }

    expect(safeParseSettingsSchema(externalZodLike, { label: 'ok' }).success).toBe(true);
    expect(safeParseSettingsSchema(externalZodLike, { label: 'x' }).success).toBe(false);

    const fields = inspectZodObject(nativeSchema);
    expect(fields).toEqual([
      {
        key: 'defaultViewport',
        label: 'Default Viewport',
        description: 'Preview frame width',
        kind: 'enum',
        options: ['mobile', 'tablet', 'desktop'],
      },
      {
        key: 'maxItems',
        label: 'Max Items',
        description: 'Result limit',
        kind: 'number',
      },
      {
        key: 'enabled',
        label: 'Enabled',
        description: undefined,
        kind: 'boolean',
      },
    ]);

    // Verify all 7 Studio plugins use native Valdevra Schema in their settingsConfig and pass compliance
    for (const id of SEVEN_STUDIO_IDS) {
      const entry = PLUGIN_CATALOG_DATABASE.find((p) => p.id === id);
      expect(isNativeValdevraSchema(entry?.settingsConfig?.schema), id).toBe(true);
      const compliance = checkPluginCompliance(entry!.plugin);
      const settingsCheck = compliance.items.find((i) => i.id === 'plugin-settings-contract');
      expect(settingsCheck?.status, id).toBe('pass');
    }

    // Kernel enforces native Valdevra Schema validation on updatePluginSettings
    const kernel = new ValdevraKernel({
      adapter: new MemoryDataAdapter(createSeedState()),
    });
    await kernel.boot({ safeMode: false });
    for (const entry of PLUGIN_CATALOG_DATABASE) {
      kernel.registerCatalogPlugin(entry);
    }
    await kernel.activatePlugin('valdevra-icon-studio');
    await kernel.updatePluginSettings('valdevra-icon-studio', { defaultSize: 32, defaultStrokeWidth: 2 });
    await expect(
      kernel.updatePluginSettings('valdevra-icon-studio', { defaultSize: 999 })
    ).rejects.toThrow(/Settings validation failed/);
  });

  it('supports PascalCase icon resolution, Lucide aliases, computed selectors, migrating storage, scroll progress, and registry mapping', () => {
    expect(getIcon('ArrowRight')?.name).toBe('arrow-right');
    expect(getIcon('ShieldCheck')?.name).toBe('shield-check');
    expect(getIcon('CheckCircle2')?.name).toBe('check-circle');
    expect(getIcon('BarChart3')?.name).toBe('bar-chart');
    expect(getIcon('Loader2')?.name).toBe('loader');
    expect(getIconRegistryStats().builtIn).toBeGreaterThanOrEqual(115);

    let computeCalls = 0;
    const selectSummary = createComputedSelector((s: { a: number; b: number; other: string }) => {
      computeCalls += 1;
      return { total: s.a + s.b };
    });
    const r1 = selectSummary({ a: 2, b: 3, other: 'x' });
    const r2 = selectSummary({ a: 2, b: 3, other: 'y' });
    expect(r1).toBe(r2);
    expect(computeCalls).toBe(2);

    const backing = new Map<string, string>();
    const memoryStorage = {
      getItem: (k: string) => backing.get(k) ?? null,
      setItem: (k: string, val: string) => {
        backing.set(k, val);
      },
      removeItem: (k: string) => {
        backing.delete(k);
      },
    };
    const v1Adapter = createMigratingStorageAdapter<{ count: number }>({
      key: 'test-store',
      version: 1,
      storage: memoryStorage,
    });
    v1Adapter.save({ count: 7 });

    const v2Adapter = createMigratingStorageAdapter<{ total: number }>({
      key: 'test-store',
      version: 2,
      storage: memoryStorage,
      migrate: (prev, fromVersion) => ({
        total: fromVersion === 1 ? (prev as { count: number }).count * 2 : 0,
      }),
    });
    expect(v2Adapter.load()).toEqual({ total: 14 });
    v2Adapter.clear();
    expect(v2Adapter.load()).toBeNull();

    expect(computeScrollProgress(0, 1000, 500)).toBe(0);
    expect(computeScrollProgress(250, 1000, 500)).toBe(0.5);
    expect(computeScrollProgress(900, 1000, 500)).toBe(1);
    expect(INTERACTION_PRESETS.lift.hover.transform).toBe('translateY(-2px)');

    const registry = new ValdevraNpmLibraryRegistry();
    const replacements = registry.listNativeReplacements();
    expect(replacements).toHaveLength(9);
    const switched = replacements.filter((r) => r.status === 'native-switched').map((r) => r.packageName).sort();
    expect(switched).toEqual(['class-variance-authority', 'clsx', 'lucide-react', 'motion/react', 'tailwind-merge', 'zod', 'zustand']);
  });

  it('storeCompat, motionReact, iconsReact, zodCompat, and native-switched npmRegistry probes pass all contracts', async () => {
    // storeCompat: partial merge, replace, getInitialState, subscribe, and hook-bound create()
    const vanilla = createCompatStore<{ count: number; label: string }>((set) => ({
      count: 1,
      label: 'init',
      inc: () => set((s) => ({ count: s.count + 1 })),
    }) as { count: number; label: string });
    const events: Array<[number, number]> = [];
    const unsub = vanilla.subscribe((next, prev) => events.push([prev.count, next.count]));
    vanilla.setState({ count: 5 });
    expect(vanilla.getState()).toEqual(expect.objectContaining({ count: 5, label: 'init' }));
    expect(vanilla.getInitialState().count).toBe(1);
    vanilla.setState((s) => ({ count: s.count + 2, label: 'updated' }));
    expect(vanilla.getState()).toEqual(expect.objectContaining({ count: 7, label: 'updated' }));
    vanilla.setState({ count: 0, label: 'reset' }, true);
    expect(vanilla.getState()).toEqual({ count: 0, label: 'reset' });
    expect(events).toEqual([
      [1, 5],
      [5, 7],
      [7, 0],
    ]);
    unsub();

    const hookStore = createCompatHookStore<{ ready: boolean }>(() => ({ ready: true }));
    expect(typeof hookStore).toBe('function');
    expect(hookStore.getState().ready).toBe(true);

    // motionReact exports
    expect(typeof useValdevraInView).toBe('function');
    expect(typeof useValdevraReducedMotion).toBe('function');
    for (const tag of ['div', 'article', 'section', 'header', 'li', 'span', 'circle'] as const) {
      expect(valdevraMotion[tag]).toBeDefined();
    }

    // iconsReact exports: every exported icon maps to a real built-in Valdevra icon definition
    const iconsReactMod = await import('@/src/valdevra/iconsReact');
    const iconNames = Object.keys(iconsReactMod.icons);
    expect(iconNames.length).toBeGreaterThanOrEqual(148);
    const missing = iconNames.filter((name) => !getIcon(name));
    expect(missing, `Missing built-in icons: ${missing.join(', ')}`).toEqual([]);

    // zodCompat: native Valdevra Schema compatibility + Zod error.issues contract
    const { z: zc } = await import('@/src/valdevra/zodCompat');
    const sample = zc.object({
      title: zc.string().trim().min(2).describe('Title'),
      count: zc.number().int().min(1).max(10),
      note: zc.string().optional(),
      mode: zc.enum(['fast', 'safe']),
    });
    expect(isNativeValdevraSchema(sample)).toBe(true);
    expect(sample.parse({ title: '  hi  ', count: 3, mode: 'fast' })).toEqual({
      title: 'hi',
      count: 3,
      mode: 'fast',
    });
    const bad = sample.safeParse({ title: 'a', count: 99, mode: 'other' });
    expect(bad.success).toBe(false);
    if (!bad.success) {
      expect(bad.error.issues.length).toBeGreaterThanOrEqual(2);
    }

    // record(keySchema, valueSchema) enforces key validation (required by npmDependencies/conflicts)
    const keyedRecord = zc.record(
      zc.string().regex(/^[a-z0-9-]+$/, 'Key must be kebab-case'),
      zc.string().min(1)
    );
    expect(keyedRecord.safeParse({ 'valid-pkg': '^1.0.0' }).success).toBe(true);
    const badKey = keyedRecord.safeParse({ 'INVALID PKG!': '^1.0.0' });
    expect(badKey.success).toBe(false);
    if (!badKey.success) {
      expect(badKey.error.issues[0]?.message).toContain('kebab-case');
    }
    expect(keyedRecord.toJsonSchema()).toMatchObject({
      type: 'object',
      propertyNames: { type: 'string' },
    });

    // npmRegistry self-tests for all 7 native-switched packages
    const registry = new ValdevraNpmLibraryRegistry();
    for (const pkg of ['clsx', 'tailwind-merge', 'class-variance-authority', 'zustand', 'motion/react', 'lucide-react', 'zod']) {
      const result = await registry.testLibrary(pkg);
      expect(result.ok, `${pkg} probe failed: ${result.message}`).toBe(true);
      expect(result.exportCount).toBeGreaterThan(0);
    }
  });
});
