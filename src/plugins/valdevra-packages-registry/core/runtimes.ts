export interface RuntimeActionDescriptor {
  id: string;
  label: string;
  description: string;
  samplePayload: Record<string, unknown>;
}

export interface RuntimeInvokeResult {
  ok: boolean;
  output?: unknown;
  error?: string;
}

export interface ExecutableRuntimeInstance {
  readonly packageId: string;
  readonly projectId: string;
  readonly mountedAt: string;
  readonly isReferenceRuntime: boolean;
  readonly actions: readonly RuntimeActionDescriptor[];
  invoke(actionId: string, payload?: Record<string, unknown>): RuntimeInvokeResult;
  healthCheck(): { ok: boolean; detail: string };
  dispose(): void;
}

export interface RuntimeFactoryContext {
  packageId: string;
  packageName: string;
  projectId: string;
  hasExecutableRuntime: boolean;
  getConfig: () => Record<string, string | boolean | number>;
  getMountedIds: () => string[];
  onDispose: () => void;
}

function deterministicPercent(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % 100;
}

/* -------------------------------------------------------------------------- */
/* 1. app-core-services — Scoped DI Service Facade                            */
/* -------------------------------------------------------------------------- */
function createCoreServicesRuntime(ctx: RuntimeFactoryContext): ExecutableRuntimeInstance {
  const services = new Map<string, { contract: string; version: string; meta: unknown }>();
  services.set('kernel:logger', { contract: 'LoggerFacade', version: '1.0.0', meta: { scope: ctx.projectId } });
  return {
    packageId: ctx.packageId,
    projectId: ctx.projectId,
    mountedAt: new Date().toISOString(),
    isReferenceRuntime: true,
    actions: [
      { id: 'register', label: 'Register Service', description: 'Registers a scoped service descriptor.', samplePayload: { id: 'billing:calc', contract: 'BillingCalculator', version: '1.0.0' } },
      { id: 'get', label: 'Resolve Service', description: 'Looks up a service by ID in this project.', samplePayload: { id: 'kernel:logger' } },
      { id: 'list', label: 'List Services', description: 'Lists all scoped services registered.', samplePayload: {} },
    ],
    invoke(actionId, payload = {}) {
      if (actionId === 'register') {
        const id = String(payload.id ?? '').trim();
        if (!id) return { ok: false, error: 'Service "id" is required.' };
        const entry = {
          contract: String(payload.contract ?? id),
          version: String(payload.version ?? '1.0.0'),
          meta: payload.meta ?? {},
        };
        services.set(id, entry);
        return { ok: true, output: { registered: id, ...entry } };
      }
      if (actionId === 'get') {
        const id = String(payload.id ?? '').trim();
        const found = services.get(id);
        return found ? { ok: true, output: { id, ...found } } : { ok: false, error: `Service "${id}" not registered in "${ctx.projectId}".` };
      }
      if (actionId === 'list') {
        return {
          ok: true,
          output: Array.from(services.entries()).map(([id, v]) => ({ id, ...v })),
        };
      }
      return { ok: false, error: `Unknown action "${actionId}".` };
    },
    healthCheck: () => ({
      ok: true,
      detail: `Scoped DI container active with ${services.size} service(s) in "${ctx.projectId}".`,
    }),
    dispose() {
      services.clear();
      ctx.onDispose();
    },
  };
}

/* -------------------------------------------------------------------------- */
/* 2. app-configuration — Versioned Typed Config Store                        */
/* -------------------------------------------------------------------------- */
function createConfigurationRuntime(ctx: RuntimeFactoryContext): ExecutableRuntimeInstance {
  const entries = new Map<string, unknown>([
    ['app.name', `${ctx.projectId} Application`],
    ['app.maintenance', false],
  ]);
  const versions: { version: number; key: string; value: unknown; savedAt: string }[] = [];

  return {
    packageId: ctx.packageId,
    projectId: ctx.projectId,
    mountedAt: new Date().toISOString(),
    isReferenceRuntime: true,
    actions: [
      { id: 'set', label: 'Set Key', description: 'Sets a versioned configuration key.', samplePayload: { key: 'app.locale', value: 'en-US' } },
      { id: 'get', label: 'Get Key', description: 'Reads a configuration value.', samplePayload: { key: 'app.name' } },
      { id: 'export', label: 'Export Config Snapshot', description: 'Returns all keys and active profile.', samplePayload: {} },
    ],
    invoke(actionId, payload = {}) {
      const profile = String(ctx.getConfig().environmentProfile ?? 'development');
      if (actionId === 'set') {
        const key = String(payload.key ?? '').trim();
        if (!key) return { ok: false, error: 'Configuration "key" is required.' };
        entries.set(key, payload.value);
        const version = versions.length + 1;
        versions.unshift({ version, key, value: payload.value, savedAt: new Date().toISOString() });
        return { ok: true, output: { key, value: payload.value, version, profile } };
      }
      if (actionId === 'get') {
        const key = String(payload.key ?? '').trim();
        return { ok: true, output: { key, exists: entries.has(key), value: entries.get(key), profile } };
      }
      if (actionId === 'export') {
        return {
          ok: true,
          output: {
            projectId: ctx.projectId,
            profile,
            entries: Object.fromEntries(entries.entries()),
            historyCount: versions.length,
          },
        };
      }
      return { ok: false, error: `Unknown action "${actionId}".` };
    },
    healthCheck: () => ({
      ok: true,
      detail: `Config store ready (${entries.size} keys, ${versions.length} revision(s)).`,
    }),
    dispose() {
      entries.clear();
      versions.length = 0;
      ctx.onDispose();
    },
  };
}

/* -------------------------------------------------------------------------- */
/* 3. app-module-manager — Mounted Module Inspector                           */
/* -------------------------------------------------------------------------- */
function createModuleManagerRuntime(ctx: RuntimeFactoryContext): ExecutableRuntimeInstance {
  return {
    packageId: ctx.packageId,
    projectId: ctx.projectId,
    mountedAt: new Date().toISOString(),
    isReferenceRuntime: true,
    actions: [
      { id: 'listMounted', label: 'List Mounted Modules', description: 'Lists currently mounted runtime modules in this project.', samplePayload: {} },
      { id: 'hasModule', label: 'Check Module Active', description: 'Checks whether a package runtime is active.', samplePayload: { packageId: 'app-core-services' } },
    ],
    invoke(actionId, payload = {}) {
      const mounted = ctx.getMountedIds();
      if (actionId === 'listMounted') {
        return { ok: true, output: { projectId: ctx.projectId, count: mounted.length, modules: mounted } };
      }
      if (actionId === 'hasModule') {
        const id = String(payload.packageId ?? '').trim();
        return { ok: true, output: { packageId: id, active: mounted.includes(id) } };
      }
      return { ok: false, error: `Unknown action "${actionId}".` };
    },
    healthCheck: () => ({
      ok: true,
      detail: `Tracking ${ctx.getMountedIds().length} mounted module(s) in "${ctx.projectId}".`,
    }),
    dispose: () => ctx.onDispose(),
  };
}

/* -------------------------------------------------------------------------- */
/* 4. app-lifecycle — Ordered Startup / Shutdown Hook Runner                  */
/* -------------------------------------------------------------------------- */
function createLifecycleRuntime(ctx: RuntimeFactoryContext): ExecutableRuntimeInstance {
  const hooks: { id: string; phase: 'startup' | 'readiness' | 'shutdown'; order: number }[] = [
    { id: 'core:bootstrap', phase: 'startup', order: 10 },
    { id: 'core:ping', phase: 'readiness', order: 20 },
  ];
  const runs: { phase: string; executed: string[]; at: string }[] = [];

  return {
    packageId: ctx.packageId,
    projectId: ctx.projectId,
    mountedAt: new Date().toISOString(),
    isReferenceRuntime: true,
    actions: [
      { id: 'registerHook', label: 'Register Hook', description: 'Registers an ordered lifecycle hook.', samplePayload: { id: 'cache:warm', phase: 'startup', order: 30 } },
      { id: 'runPhase', label: 'Run Phase', description: 'Executes registered hooks for a phase in order.', samplePayload: { phase: 'startup' } },
      { id: 'listHooks', label: 'List Hooks', description: 'Lists all lifecycle hooks and recent runs.', samplePayload: {} },
    ],
    invoke(actionId, payload = {}) {
      if (actionId === 'registerHook') {
        const id = String(payload.id ?? '').trim();
        const phase = String(payload.phase ?? 'startup') as 'startup' | 'readiness' | 'shutdown';
        const order = Number(payload.order ?? 50);
        if (!id || !['startup', 'readiness', 'shutdown'].includes(phase)) {
          return { ok: false, error: 'Valid "id" and phase (startup|readiness|shutdown) are required.' };
        }
        hooks.push({ id, phase, order });
        return { ok: true, output: { id, phase, order } };
      }
      if (actionId === 'runPhase') {
        const phase = String(payload.phase ?? 'startup');
        const executed = hooks
          .filter((h) => h.phase === phase)
          .sort((a, b) => a.order - b.order)
          .map((h) => h.id);
        const record = { phase, executed, at: new Date().toISOString() };
        runs.unshift(record);
        return { ok: true, output: record };
      }
      if (actionId === 'listHooks') {
        return { ok: true, output: { hooks, recentRuns: runs.slice(0, 5) } };
      }
      return { ok: false, error: `Unknown action "${actionId}".` };
    },
    healthCheck: () => ({
      ok: true,
      detail: `${hooks.length} lifecycle hook(s) registered (${runs.length} phase run(s)).`,
    }),
    dispose() {
      hooks.length = 0;
      runs.length = 0;
      ctx.onDispose();
    },
  };
}

/* -------------------------------------------------------------------------- */
/* 5. app-feature-flags — Targeting, Rollout & Kill Switch Engine             */
/* -------------------------------------------------------------------------- */
interface FlagEntry {
  key: string;
  enabled: boolean;
  killSwitch: boolean;
  rolloutPercent: number;
  roles: string[];
}

function createFeatureFlagsRuntime(ctx: RuntimeFactoryContext): ExecutableRuntimeInstance {
  const flags = new Map<string, FlagEntry>([
    ['new-checkout', { key: 'new-checkout', enabled: true, killSwitch: false, rolloutPercent: 50, roles: [] }],
  ]);

  return {
    packageId: ctx.packageId,
    projectId: ctx.projectId,
    mountedAt: new Date().toISOString(),
    isReferenceRuntime: true,
    actions: [
      { id: 'defineFlag', label: 'Define Flag', description: 'Creates or updates a feature flag rule.', samplePayload: { key: 'beta-dashboard', enabled: true, rolloutPercent: 100, roles: ['admin'] } },
      { id: 'evaluate', label: 'Evaluate Flag', description: 'Evaluates flag for a userId and optional role.', samplePayload: { key: 'new-checkout', userId: 'user-42', role: 'admin' } },
      { id: 'killSwitch', label: 'Toggle Kill Switch', description: 'Immediately disables or restores a flag.', samplePayload: { key: 'new-checkout', active: true } },
      { id: 'listFlags', label: 'List Flags', description: 'Lists all defined project flags.', samplePayload: {} },
    ],
    invoke(actionId, payload = {}) {
      if (actionId === 'defineFlag') {
        const key = String(payload.key ?? '').trim();
        if (!key) return { ok: false, error: 'Flag "key" is required.' };
        const entry: FlagEntry = {
          key,
          enabled: Boolean(payload.enabled),
          killSwitch: Boolean(payload.killSwitch),
          rolloutPercent: Math.max(0, Math.min(100, Number(payload.rolloutPercent ?? 100))),
          roles: Array.isArray(payload.roles) ? payload.roles.map(String) : [],
        };
        flags.set(key, entry);
        return { ok: true, output: entry };
      }
      if (actionId === 'killSwitch') {
        const key = String(payload.key ?? '').trim();
        const found = flags.get(key);
        if (!found) return { ok: false, error: `Flag "${key}" not found.` };
        found.killSwitch = Boolean(payload.active);
        return { ok: true, output: found };
      }
      if (actionId === 'evaluate') {
        const key = String(payload.key ?? '').trim();
        const fallback = Boolean(ctx.getConfig().defaultFlagState);
        const found = flags.get(key);
        if (!found) return { ok: true, output: { key, value: fallback, reason: 'undefined-fallback' } };
        if (found.killSwitch) return { ok: true, output: { key, value: false, reason: 'kill-switch-active' } };
        if (!found.enabled) return { ok: true, output: { key, value: false, reason: 'disabled' } };
        if (found.roles.length > 0) {
          const role = String(payload.role ?? '');
          if (!found.roles.includes(role)) {
            return { ok: true, output: { key, value: false, reason: 'role-excluded' } };
          }
        }
        const userId = String(payload.userId ?? 'anonymous');
        const bucket = deterministicPercent(`${ctx.projectId}:${key}:${userId}`);
        const value = bucket < found.rolloutPercent;
        return { ok: true, output: { key, value, bucket, rolloutPercent: found.rolloutPercent, reason: value ? 'rollout-match' : 'rollout-excluded' } };
      }
      if (actionId === 'listFlags') {
        return { ok: true, output: Array.from(flags.values()) };
      }
      return { ok: false, error: `Unknown action "${actionId}".` };
    },
    healthCheck: () => ({
      ok: true,
      detail: `Feature flags active (${flags.size} defined in "${ctx.projectId}").`,
    }),
    dispose() {
      flags.clear();
      ctx.onDispose();
    },
  };
}

/* -------------------------------------------------------------------------- */
/* 6. app-event-manager — Scoped Typed Event Bus with Replay                  */
/* -------------------------------------------------------------------------- */
function createEventManagerRuntime(ctx: RuntimeFactoryContext): ExecutableRuntimeInstance {
  const history: { channel: string; payload: unknown; timestamp: string }[] = [];
  const listenerCounts = new Map<string, number>([['app:ready', 1]]);

  return {
    packageId: ctx.packageId,
    projectId: ctx.projectId,
    mountedAt: new Date().toISOString(),
    isReferenceRuntime: true,
    actions: [
      { id: 'emit', label: 'Emit Event', description: 'Publishes a scoped event into channel history.', samplePayload: { channel: 'order:created', payload: { orderId: 'ORD-101' } } },
      { id: 'replay', label: 'Replay Channel', description: 'Replays recent events for an optional channel filter.', samplePayload: { channel: '' } },
      { id: 'clearHistory', label: 'Clear History', description: 'Clears buffered replay events.', samplePayload: {} },
    ],
    invoke(actionId, payload = {}) {
      if (actionId === 'emit') {
        const channel = String(payload.channel ?? '').trim();
        if (!channel) return { ok: false, error: 'Event "channel" is required.' };
        const evt = { channel, payload: payload.payload ?? {}, timestamp: new Date().toISOString() };
        history.unshift(evt);
        if (history.length > 100) history.pop();
        return { ok: true, output: { emitted: evt, listeners: listenerCounts.get(channel) ?? 0 } };
      }
      if (actionId === 'replay') {
        const channel = String(payload.channel ?? '').trim();
        const items = channel ? history.filter((h) => h.channel === channel) : history;
        return { ok: true, output: { count: items.length, events: items } };
      }
      if (actionId === 'clearHistory') {
        history.length = 0;
        return { ok: true, output: { cleared: true } };
      }
      return { ok: false, error: `Unknown action "${actionId}".` };
    },
    healthCheck: () => ({
      ok: true,
      detail: `Event bus active (${history.length} buffered event(s) in "${ctx.projectId}").`,
    }),
    dispose() {
      history.length = 0;
      listenerCounts.clear();
      ctx.onDispose();
    },
  };
}

/* -------------------------------------------------------------------------- */
/* 7. app-service-registry — Public Contract Directory                        */
/* -------------------------------------------------------------------------- */
function createServiceRegistryRuntime(ctx: RuntimeFactoryContext): ExecutableRuntimeInstance {
  const contracts = new Map<string, { name: string; version: string; deprecated: boolean }>([
    ['packages-registry:core', { name: 'PackagesRegistryController', version: '1.0.0', deprecated: false }],
  ]);

  return {
    packageId: ctx.packageId,
    projectId: ctx.projectId,
    mountedAt: new Date().toISOString(),
    isReferenceRuntime: true,
    actions: [
      { id: 'registerContract', label: 'Register Contract', description: 'Adds a public service contract descriptor.', samplePayload: { id: 'search:index', name: 'SearchIndexer', version: '1.0.0', deprecated: false } },
      { id: 'lookup', label: 'Lookup Contract', description: 'Finds a contract by ID.', samplePayload: { id: 'packages-registry:core' } },
      { id: 'list', label: 'List Contracts', description: 'Lists all directory entries.', samplePayload: {} },
    ],
    invoke(actionId, payload = {}) {
      if (actionId === 'registerContract') {
        const id = String(payload.id ?? '').trim();
        if (!id) return { ok: false, error: 'Contract "id" is required.' };
        const entry = {
          name: String(payload.name ?? id),
          version: String(payload.version ?? '1.0.0'),
          deprecated: Boolean(payload.deprecated),
        };
        contracts.set(id, entry);
        return { ok: true, output: { id, ...entry } };
      }
      if (actionId === 'lookup') {
        const id = String(payload.id ?? '').trim();
        const found = contracts.get(id);
        return found ? { ok: true, output: { id, ...found } } : { ok: false, error: `Contract "${id}" not found.` };
      }
      if (actionId === 'list') {
        return { ok: true, output: Array.from(contracts.entries()).map(([id, v]) => ({ id, ...v })) };
      }
      return { ok: false, error: `Unknown action "${actionId}".` };
    },
    healthCheck: () => ({
      ok: true,
      detail: `Service contract directory active (${contracts.size} contract(s)).`,
    }),
    dispose() {
      contracts.clear();
      ctx.onDispose();
    },
  };
}

/* -------------------------------------------------------------------------- */
/* 8. app-health-manager — Readiness & Liveness Probe Runner                  */
/* -------------------------------------------------------------------------- */
function createHealthManagerRuntime(ctx: RuntimeFactoryContext): ExecutableRuntimeInstance {
  const probes = new Map<string, number>([
    ['storage', 4],
    ['runtime-bus', 2],
  ]);

  return {
    packageId: ctx.packageId,
    projectId: ctx.projectId,
    mountedAt: new Date().toISOString(),
    isReferenceRuntime: true,
    actions: [
      { id: 'liveness', label: 'Liveness Check', description: 'Checks process responsiveness.', samplePayload: {} },
      { id: 'readiness', label: 'Run Readiness Probes', description: 'Runs probes against latencyWarnMs threshold.', samplePayload: {} },
      { id: 'setProbe', label: 'Record Probe Latency', description: 'Updates a probe measurement in ms.', samplePayload: { name: 'database', latencyMs: 320 } },
    ],
    invoke(actionId, payload = {}) {
      const warnMs = Number(ctx.getConfig().latencyWarnMs ?? 250);
      if (actionId === 'liveness') {
        return { ok: true, output: { alive: true, projectId: ctx.projectId, checkedAt: new Date().toISOString() } };
      }
      if (actionId === 'setProbe') {
        const name = String(payload.name ?? '').trim();
        const latencyMs = Number(payload.latencyMs ?? 0);
        if (!name || Number.isNaN(latencyMs) || latencyMs < 0) {
          return { ok: false, error: 'Valid probe "name" and non-negative "latencyMs" required.' };
        }
        probes.set(name, latencyMs);
        return { ok: true, output: { name, latencyMs, degraded: latencyMs > warnMs } };
      }
      if (actionId === 'readiness') {
        const results = Array.from(probes.entries()).map(([name, latencyMs]) => ({
          name,
          latencyMs,
          status: latencyMs > warnMs ? 'degraded' : 'healthy',
        }));
        return {
          ok: true,
          output: {
            status: results.some((r) => r.status === 'degraded') ? 'degraded' : 'healthy',
            thresholdMs: warnMs,
            probes: results,
          },
        };
      }
      return { ok: false, error: `Unknown action "${actionId}".` };
    },
    healthCheck: () => {
      const warnMs = Number(ctx.getConfig().latencyWarnMs ?? 250);
      const degraded = Array.from(probes.values()).some((ms) => ms > warnMs);
      return {
        ok: !degraded,
        detail: degraded
          ? `One or more probes exceed ${warnMs}ms latency threshold.`
          : `All ${probes.size} readiness probe(s) healthy.`,
      };
    },
    dispose() {
      probes.clear();
      ctx.onDispose();
    },
  };
}

/* -------------------------------------------------------------------------- */
/* 9. app-permissions — Scoped Resource/Action RBAC Evaluator                 */
/* -------------------------------------------------------------------------- */
function createPermissionsRuntime(ctx: RuntimeFactoryContext): ExecutableRuntimeInstance {
  const rules: { role: string; resource: string; action: string; allow: boolean }[] = [
    { role: 'admin', resource: '*', action: '*', allow: true },
    { role: 'editor', resource: 'articles', action: 'write', allow: true },
    { role: 'viewer', resource: 'articles', action: 'read', allow: true },
  ];
  const accessLog: { role: string; resource: string; action: string; allowed: boolean; at: string }[] = [];

  return {
    packageId: ctx.packageId,
    projectId: ctx.projectId,
    mountedAt: new Date().toISOString(),
    isReferenceRuntime: true,
    actions: [
      { id: 'defineRule', label: 'Add Policy Rule', description: 'Adds an allow/deny rule for a role, resource, and action.', samplePayload: { role: 'editor', resource: 'invoices', action: 'delete', allow: false } },
      { id: 'evaluate', label: 'Evaluate Access', description: 'Checks whether a role can perform an action.', samplePayload: { role: 'viewer', resource: 'articles', action: 'write' } },
      { id: 'listRules', label: 'List Rules & Log', description: 'Returns active policy rules and recent decisions.', samplePayload: {} },
    ],
    invoke(actionId, payload = {}) {
      if (actionId === 'defineRule') {
        const role = String(payload.role ?? '').trim();
        const resource = String(payload.resource ?? '').trim();
        const action = String(payload.action ?? '').trim();
        if (!role || !resource || !action) {
          return { ok: false, error: 'Fields "role", "resource", and "action" are required.' };
        }
        const rule = { role, resource, action, allow: Boolean(payload.allow) };
        rules.unshift(rule);
        return { ok: true, output: rule };
      }
      if (actionId === 'evaluate') {
        const role = String(payload.role ?? '').trim();
        const resource = String(payload.resource ?? '').trim();
        const action = String(payload.action ?? '').trim();
        const match = rules.find(
          (r) =>
            (r.role === role || r.role === '*') &&
            (r.resource === resource || r.resource === '*') &&
            (r.action === action || r.action === '*')
        );
        const allowed = match ? match.allow : false;
        accessLog.unshift({ role, resource, action, allowed, at: new Date().toISOString() });
        if (accessLog.length > 50) accessLog.pop();
        return { ok: true, output: { role, resource, action, allowed, matchedRule: match ?? null } };
      }
      if (actionId === 'listRules') {
        return { ok: true, output: { rules, recentAccess: accessLog.slice(0, 10) } };
      }
      return { ok: false, error: `Unknown action "${actionId}".` };
    },
    healthCheck: () => ({
      ok: true,
      detail: `RBAC evaluator active (${rules.length} rule(s), ${accessLog.length} check(s)).`,
    }),
    dispose() {
      rules.length = 0;
      accessLog.length = 0;
      ctx.onDispose();
    },
  };
}

/* -------------------------------------------------------------------------- */
/* 10. app-environment-profiles — Compare & Safe Promote                      */
/* -------------------------------------------------------------------------- */
function createEnvironmentProfilesRuntime(ctx: RuntimeFactoryContext): ExecutableRuntimeInstance {
  const profiles: Record<string, Record<string, unknown>> = {
    development: { apiTimeoutMs: 15000, debugErrors: true },
    testing: { apiTimeoutMs: 5000, debugErrors: true },
    staging: { apiTimeoutMs: 5000, debugErrors: false },
    production: { apiTimeoutMs: 3000, debugErrors: false },
  };

  return {
    packageId: ctx.packageId,
    projectId: ctx.projectId,
    mountedAt: new Date().toISOString(),
    isReferenceRuntime: true,
    actions: [
      { id: 'compare', label: 'Compare Profiles', description: 'Shows differing keys between two environments.', samplePayload: { source: 'staging', target: 'production' } },
      { id: 'promote', label: 'Promote Profile', description: 'Copies validated settings from source to target.', samplePayload: { source: 'staging', target: 'production' } },
      { id: 'listProfiles', label: 'List Profiles', description: 'Lists all four environment profiles.', samplePayload: {} },
    ],
    invoke(actionId, payload = {}) {
      if (actionId === 'compare') {
        const source = String(payload.source ?? 'staging');
        const target = String(payload.target ?? 'production');
        const srcMap = profiles[source];
        const tgtMap = profiles[target];
        if (!srcMap || !tgtMap) return { ok: false, error: 'Unknown profile name.' };
        const keys = Array.from(new Set([...Object.keys(srcMap), ...Object.keys(tgtMap)]));
        const diffs = keys
          .filter((k) => srcMap[k] !== tgtMap[k])
          .map((key) => ({ key, source: srcMap[key], target: tgtMap[key] }));
        return { ok: true, output: { source, target, diffs } };
      }
      if (actionId === 'promote') {
        const source = String(payload.source ?? 'staging');
        const target = String(payload.target ?? 'production');
        if (!profiles[source] || !profiles[target]) return { ok: false, error: 'Unknown profile name.' };
        profiles[target] = { ...profiles[source] };
        return { ok: true, output: { promoted: `${source} -> ${target}`, values: profiles[target] } };
      }
      if (actionId === 'listProfiles') {
        return { ok: true, output: profiles };
      }
      return { ok: false, error: `Unknown action "${actionId}".` };
    },
    healthCheck: () => ({
      ok: true,
      detail: `Managing ${Object.keys(profiles).length} environment profiles in "${ctx.projectId}".`,
    }),
    dispose: () => ctx.onDispose(),
  };
}

/* -------------------------------------------------------------------------- */
/* 11. data-validation-manager — Schema & Rule Validator                      */
/* -------------------------------------------------------------------------- */
function createDataValidationRuntime(ctx: RuntimeFactoryContext): ExecutableRuntimeInstance {
  return {
    packageId: ctx.packageId,
    projectId: ctx.projectId,
    mountedAt: new Date().toISOString(),
    isReferenceRuntime: true,
    actions: [
      {
        id: 'validate',
        label: 'Validate Payload',
        description: 'Checks required fields, types, and email format.',
        samplePayload: {
          schema: { email: 'email', age: 'number', name: 'string' },
          data: { email: 'invalid-email', age: 25, name: 'Val' },
        },
      },
    ],
    invoke(actionId, payload = {}) {
      if (actionId !== 'validate') return { ok: false, error: `Unknown action "${actionId}".` };
      const schema = (payload.schema ?? {}) as Record<string, string>;
      const data = (payload.data ?? {}) as Record<string, unknown>;
      const errors: { field: string; message: string }[] = [];

      for (const [field, rule] of Object.entries(schema)) {
        const val = data[field];
        if (val === undefined || val === null || val === '') {
          errors.push({ field, message: 'Required field is missing.' });
          continue;
        }
        if (rule === 'string' && typeof val !== 'string') {
          errors.push({ field, message: 'Must be a string.' });
        } else if (rule === 'number' && (typeof val !== 'number' || Number.isNaN(val))) {
          errors.push({ field, message: 'Must be a valid number.' });
        } else if (rule === 'boolean' && typeof val !== 'boolean') {
          errors.push({ field, message: 'Must be a boolean.' });
        } else if (rule === 'email' && (typeof val !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val))) {
          errors.push({ field, message: 'Must be a valid email address.' });
        }
      }

      return { ok: true, output: { valid: errors.length === 0, errors } };
    },
    healthCheck: () => ({
      ok: true,
      detail: `Schema validator ready in "${ctx.projectId}".`,
    }),
    dispose: () => ctx.onDispose(),
  };
}

/* -------------------------------------------------------------------------- */
/* Factory Dispatch                                                           */
/* -------------------------------------------------------------------------- */

const RUNTIME_BUILDERS = new Map<string, (ctx: RuntimeFactoryContext) => ExecutableRuntimeInstance>([
  ['app-core-services', createCoreServicesRuntime],
  ['app-configuration', createConfigurationRuntime],
  ['app-module-manager', createModuleManagerRuntime],
  ['app-lifecycle', createLifecycleRuntime],
  ['app-feature-flags', createFeatureFlagsRuntime],
  ['app-event-manager', createEventManagerRuntime],
  ['app-service-registry', createServiceRegistryRuntime],
  ['app-health-manager', createHealthManagerRuntime],
  ['app-permissions', createPermissionsRuntime],
  ['app-environment-profiles', createEnvironmentProfilesRuntime],
  ['data-validation-manager', createDataValidationRuntime],
]);

export function createExecutableRuntime(ctx: RuntimeFactoryContext): ExecutableRuntimeInstance {
  const builder = RUNTIME_BUILDERS.get(ctx.packageId);
  if (builder) {
    return builder(ctx);
  }
  return {
    packageId: ctx.packageId,
    projectId: ctx.projectId,
    mountedAt: new Date().toISOString(),
    isReferenceRuntime: false,
    actions: [],
    invoke: () => ({
      ok: false,
      error: `"${ctx.packageId}" is currently a tracked specification with no executable runtime yet.`,
    }),
    healthCheck: () => ({
      ok: true,
      detail: `${ctx.packageName} specification mounted in sandbox mode (no executable runtime yet).`,
    }),
    dispose: () => ctx.onDispose(),
  };
}
