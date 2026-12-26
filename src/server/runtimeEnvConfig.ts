/**
 * Server-side Dashboard-First Configuration Platform & runtime environment store
 * for Valdevra Studio and isolated Projects.
 *
 * Security boundary:
 * - Non-secret configuration variables (built-in identifiers plus custom scoped
 *   variables across development/testing/staging/production/custom profiles) are
 *   managed from the Studio and Project dashboards and persisted atomically.
 * - Sensitive secrets (API keys, tokens, passcodes, signing secrets, credentials,
 *   database connection URLs) and process-boot variables (PORT, NODE_ENV, DISABLE_HMR)
 *   are strictly read-only from server process.env and can NEVER be written via API,
 *   exported, copied, or echoed to clients.
 * - When a built-in variable is set in process.env, the server env var always takes
 *   precedence over any dashboard-saved value.
 * - Mutations targeting production profiles require explicit `confirmProduction: true`.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type Express, type Request, type Response } from 'express';
import { normalizeHostname } from '../../packages/cms/projects/src/index.ts';
import type { ProjectPermission } from '../../packages/cms/projects/src/index.ts';
import {
  BUILTIN_ENV_PROFILES,
  buildSafeConfigExportPayload,
  diffConfigProfiles,
  isSensitiveConfigType,
  isValidConfigVarKey,
  isValidProfileId,
  normalizeProfileId,
  previewConfigImportPayload,
  validateConfigProfile,
  validateConfigVariableValue,
  validateExtensionConfigDeclaration,
  type ConfigHistoryEntry,
  type ConfigOwnershipScope,
  type ConfigProfileDiffEntry,
  type ConfigProfileRecord,
  type ConfigValidationReport,
  type ConfigValidationRule,
  type ConfigVariableRecord,
  type ConfigVariableType,
  type ExtensionConfigDeclaration,
  type SafeConfigExportPayload,
} from '../../packages/cms/config/src/index.ts';
import { isConfigVaultMasterKeyConfigured } from './configVaultCrypto.ts';
import type { StudioAuthService } from './studioAuth.ts';

export type EnvVarScope = 'studio' | 'project';
export type EnvVarSource = 'env' | 'dashboard' | 'unset';

export interface EnvVarDefinition {
  readonly name: string;
  readonly scope: EnvVarScope;
  readonly category: 'runtime' | 'domain' | 'ai' | 'database' | 'dns' | 'auth' | 'security';
  readonly configCategory: string;
  readonly label: string;
  readonly description: string;
  readonly sensitive: boolean;
  readonly readOnlyBoot?: boolean;
  readonly placeholder?: string;
}

export interface EnvVarInventoryItem extends EnvVarDefinition {
  /** Non-secret effective value, or null when unset or sensitive. */
  value: string | null;
  /** Dashboard-persisted value (non-secret only), or null. */
  dashboardValue: string | null;
  /** Whether a server process.env value is currently set (and overriding). */
  hasEnvOverride: boolean;
  /** Whether the variable is configured from any valid source. */
  configured: boolean;
  source: EnvVarSource;
}

export interface IntegrationStatusItem {
  id: string;
  name: string;
  group: 'ai' | 'dns' | 'database';
  description: string;
  configured: boolean;
  requiredVars: Array<{
    key: string;
    sensitive: boolean;
    configured: boolean;
    source: 'env' | 'dashboard' | 'unset';
  }>;
  testEndpoint?: string;
}

export interface ConfigPlatformSnapshot {
  scope: EnvVarScope;
  projectId?: string;
  activeProfileId: string;
  selectedProfileId: string;
  profiles: ConfigProfileRecord[];
  coreVariables: EnvVarInventoryItem[];
  variables: ConfigVariableRecord[];
  secretMetadata: ConfigVariableRecord[];
  integrations: IntegrationStatusItem[];
  extensions: ExtensionConfigDeclaration[];
  validationReport: ConfigValidationReport;
  history: ConfigHistoryEntry[];
  vaultMasterKeyConfigured: boolean;
  persistenceMode: 'disk-json' | 'memory';
  updatedAt: string;
}

export const RUNTIME_ENV_DEFINITIONS: readonly EnvVarDefinition[] = Object.freeze([
  // --- Studio Global: Runtime (Read-only boot variables) ---
  {
    name: 'PORT',
    scope: 'studio',
    category: 'runtime',
    configCategory: 'Deployment',
    label: 'Server Port',
    description: 'HTTP listen port bound when the server process starts.',
    sensitive: false,
    readOnlyBoot: true,
    placeholder: '3000',
  },
  {
    name: 'NODE_ENV',
    scope: 'studio',
    category: 'runtime',
    configCategory: 'Deployment',
    label: 'Runtime Mode',
    description: 'Node.js runtime mode (development, production, or test).',
    sensitive: false,
    readOnlyBoot: true,
    placeholder: 'development',
  },
  {
    name: 'DISABLE_HMR',
    scope: 'studio',
    category: 'runtime',
    configCategory: 'Deployment',
    label: 'Disable HMR',
    description: 'Disables Vite hot-module reload in managed container environments.',
    sensitive: false,
    readOnlyBoot: true,
    placeholder: 'true',
  },

  // --- Studio Global: Editable non-secret config ---
  {
    name: 'VALDEVRA_ROOT_DOMAIN',
    scope: 'studio',
    category: 'domain',
    configCategory: 'Application',
    label: 'Primary Root Domain',
    description: 'Default root hostname used when creating and routing Valdevra Studio projects.',
    sensitive: false,
    placeholder: 'studio.example.com',
  },
  {
    name: 'OLLAMA_BASE_URL',
    scope: 'studio',
    category: 'ai',
    configCategory: 'AI Providers',
    label: 'Ollama Base URL',
    description: 'Local or private network HTTP endpoint for the optional Ollama AI provider.',
    sensitive: false,
    placeholder: 'http://127.0.0.1:11434',
  },
  {
    name: 'FIRESTORE_EMULATOR_HOST',
    scope: 'studio',
    category: 'database',
    configCategory: 'Database',
    label: 'Firestore Emulator Host',
    description: 'Loopback host:port used when connecting Firestore adapters to a local emulator.',
    sensitive: false,
    placeholder: '127.0.0.1:8080',
  },

  // --- Studio Global: Sensitive secrets (read-only status only) ---
  {
    name: 'VALDEVRA_CONFIG_MASTER_KEY',
    scope: 'studio',
    category: 'security',
    configCategory: 'Security',
    label: 'Config Vault Master Key',
    description: 'External AES-256-GCM master key enabling server-side secret envelope encryption.',
    sensitive: true,
  },
  {
    name: 'VALDEVRA_ADMIN_PASSCODE',
    scope: 'studio',
    category: 'auth',
    configCategory: 'Authentication',
    label: 'Admin Bootstrap Passcode',
    description: 'Optional server-side passcode overriding the claimed first-run Studio admin password.',
    sensitive: true,
  },
  {
    name: 'VALDEVRA_SESSION_SECRET',
    scope: 'studio',
    category: 'auth',
    configCategory: 'Authentication',
    label: 'Session Signing Secret',
    description: 'HMAC signing key for Studio session tokens. Uses an ephemeral in-memory key when unset.',
    sensitive: true,
  },
  {
    name: 'OPENAI_API_KEY',
    scope: 'studio',
    category: 'ai',
    configCategory: 'AI Providers',
    label: 'OpenAI API Key',
    description: 'Server credential enabling the OpenAI provider route.',
    sensitive: true,
  },
  {
    name: 'GEMINI_API_KEY',
    scope: 'studio',
    category: 'ai',
    configCategory: 'AI Providers',
    label: 'Gemini API Key',
    description: 'Server credential enabling the Google Gemini provider route.',
    sensitive: true,
  },
  {
    name: 'ANTHROPIC_API_KEY',
    scope: 'studio',
    category: 'ai',
    configCategory: 'AI Providers',
    label: 'Anthropic API Key',
    description: 'Server credential enabling the Anthropic provider route.',
    sensitive: true,
  },

  // --- Project-Scoped: Editable non-secret config ---
  {
    name: 'VALDEVRA_CLOUDFLARE_ZONE_ID',
    scope: 'project',
    category: 'dns',
    configCategory: 'Integrations',
    label: 'Cloudflare Zone ID',
    description: 'Hexadecimal Cloudflare zone identifier targeted when syncing DNS records for this project.',
    sensitive: false,
    placeholder: '0123456789abcdef0123456789abcdef',
  },
  {
    name: 'VALDEVRA_ROUTE53_ZONE_ID',
    scope: 'project',
    category: 'dns',
    configCategory: 'Integrations',
    label: 'Route 53 Hosted Zone ID',
    description: 'AWS Route 53 hosted zone identifier associated with this project.',
    sensitive: false,
    placeholder: 'Z0123456789ABCDEF',
  },

  // --- Project-Scoped: Sensitive secrets (read-only status only) ---
  {
    name: 'VALDEVRA_CLOUDFLARE_API_TOKEN',
    scope: 'project',
    category: 'dns',
    configCategory: 'Integrations',
    label: 'Cloudflare API Token',
    description: 'Server-side bearer token required for Cloudflare DNS API sync.',
    sensitive: true,
  },
  {
    name: 'AWS_ACCESS_KEY_ID',
    scope: 'project',
    category: 'dns',
    configCategory: 'Integrations',
    label: 'AWS Access Key ID',
    description: 'Server-side AWS access key ID for Route 53 integration.',
    sensitive: true,
  },
  {
    name: 'AWS_SECRET_ACCESS_KEY',
    scope: 'project',
    category: 'dns',
    configCategory: 'Integrations',
    label: 'AWS Secret Access Key',
    description: 'Server-side AWS secret key for Route 53 integration.',
    sensitive: true,
  },
  {
    name: 'VALDEVRA_DIGITALOCEAN_TOKEN',
    scope: 'project',
    category: 'dns',
    configCategory: 'Integrations',
    label: 'DigitalOcean API Token',
    description: 'Server-side token for DigitalOcean DNS adapter integration.',
    sensitive: true,
  },
  {
    name: 'VALDEVRA_DB_POSTGRES_URL',
    scope: 'project',
    category: 'database',
    configCategory: 'Database',
    label: 'PostgreSQL Connection URL',
    description: 'Server-side PostgreSQL connection string referenced by project database bindings.',
    sensitive: true,
  },
  {
    name: 'VALDEVRA_FIRESTORE_ACCESS_TOKEN',
    scope: 'project',
    category: 'database',
    configCategory: 'Database',
    label: 'Firestore Access Token',
    description: 'Server-side bearer token referenced by live Firestore project database connections.',
    sensitive: true,
  },
]);

const DEFINITION_BY_NAME = new Map<string, EnvVarDefinition>(
  RUNTIME_ENV_DEFINITIONS.map((def) => [def.name, def])
);

const DEFAULT_CONFIG_PATH = path.resolve(process.cwd(), '.valdevra-data', 'studio-env-config.json');
const SAFE_PROJECT_ID = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,95}$/;
const SAFE_LOOPBACK_HOST_PORT = /^(127\.0\.0\.1|localhost|\[::1\]):(\d{2,5})$/;
const SAFE_CF_ZONE_ID = /^[a-fA-F0-9]{16,64}$/;
const SAFE_ROUTE53_ZONE_ID = /^Z[A-Z0-9]{8,32}$/i;
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const MAX_HISTORY_ENTRIES = 200;
const SENSITIVE_KEY_NAME_RE =
  /(API_KEY|SECRET|TOKEN|PASSWORD|PASSCODE|PRIVATE_KEY|CLIENT_SECRET|AUTH_KEY|ACCESS_KEY|CREDENTIAL|POSTGRES_URL|DATABASE_URL|CONNECTION_STRING|MASTER_KEY)$/i;

interface ScopedPlatformState {
  activeProfileId: string;
  profiles: ConfigProfileRecord[];
  /** Custom variables stored per profileId (never contains plaintext secrets). */
  variablesByProfile: Record<string, ConfigVariableRecord[]>;
  history: ConfigHistoryEntry[];
  extensions: ExtensionConfigDeclaration[];
}

interface PersistedEnvConfigV2 {
  version: 2;
  /** Backwards-compatible built-in Studio non-secret overrides. */
  studio: Record<string, string>;
  /** Backwards-compatible built-in per-Project non-secret overrides. */
  projects: Record<string, Record<string, string>>;
  scopes: {
    studio: ScopedPlatformState;
    projects: Record<string, ScopedPlatformState>;
  };
  updatedAt: string;
}

function makeId(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(6).toString('hex')}`;
}

function isSensitiveKeyName(key: string): boolean {
  return SENSITIVE_KEY_NAME_RE.test(key.trim());
}

function isEditableConfigDef(def: EnvVarDefinition | undefined): def is EnvVarDefinition {
  return Boolean(def && !def.sensitive && !def.readOnlyBoot);
}

function createDefaultProfiles(now = new Date().toISOString()): ConfigProfileRecord[] {
  const labels: Record<(typeof BUILTIN_ENV_PROFILES)[number], { name: string; desc: string }> = {
    development: { name: 'Development', desc: 'Local and active feature development settings.' },
    testing: { name: 'Testing', desc: 'Automated test and QA verification overrides.' },
    staging: { name: 'Staging', desc: 'Pre-production rehearsal environment.' },
    production: { name: 'Production', desc: 'Live production profile (confirmation required).' },
  };
  return BUILTIN_ENV_PROFILES.map((id) => ({
    id,
    name: labels[id].name,
    description: labels[id].desc,
    isBuiltin: true,
    isProduction: id === 'production',
    isActive: id === 'development',
    createdAt: now,
    updatedAt: now,
  }));
}

function createDefaultScopedState(now = new Date().toISOString()): ScopedPlatformState {
  const variablesByProfile: Record<string, ConfigVariableRecord[]> = {};
  for (const id of BUILTIN_ENV_PROFILES) {
    variablesByProfile[id] = [];
  }
  return {
    activeProfileId: 'development',
    profiles: createDefaultProfiles(now),
    variablesByProfile,
    history: [],
    extensions: [],
  };
}

function createEmptyV2State(): PersistedEnvConfigV2 {
  const now = new Date().toISOString();
  return {
    version: 2,
    studio: {},
    projects: {},
    scopes: {
      studio: createDefaultScopedState(now),
      projects: {},
    },
    updatedAt: new Date(0).toISOString(),
  };
}

function validateNonSecretValue(
  name: string,
  rawValue: string
): { ok: true; value: string } | { ok: false; error: string } {
  const trimmed = rawValue.trim();
  if (!trimmed) {
    return { ok: true, value: '' };
  }
  if (trimmed.length > 512) {
    return { ok: false, error: `${name} exceeds maximum length of 512 characters.` };
  }

  switch (name) {
    case 'VALDEVRA_ROOT_DOMAIN': {
      const normalized = normalizeHostname(trimmed);
      if (!normalized || normalized.includes('/') || normalized.includes(':') || !normalized.includes('.')) {
        return {
          ok: false,
          error: 'VALDEVRA_ROOT_DOMAIN must be a valid domain hostname (e.g., studio.example.com).',
        };
      }
      return { ok: true, value: normalized };
    }
    case 'OLLAMA_BASE_URL': {
      let parsed: URL;
      try {
        parsed = new URL(trimmed);
      } catch {
        return {
          ok: false,
          error: 'OLLAMA_BASE_URL must be a valid http:// or https:// URL (e.g., http://127.0.0.1:11434).',
        };
      }
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return { ok: false, error: 'OLLAMA_BASE_URL must use http: or https: protocol.' };
      }
      if (parsed.username || parsed.password) {
        return { ok: false, error: 'OLLAMA_BASE_URL must not contain embedded credentials.' };
      }
      return { ok: true, value: parsed.toString().replace(/\/+$/, '') };
    }
    case 'FIRESTORE_EMULATOR_HOST': {
      const match = SAFE_LOOPBACK_HOST_PORT.exec(trimmed);
      if (!match) {
        return {
          ok: false,
          error: 'FIRESTORE_EMULATOR_HOST must be a loopback host:port (e.g., 127.0.0.1:8080).',
        };
      }
      const port = Number(match[2]);
      if (port < 1 || port > 65535) {
        return { ok: false, error: 'FIRESTORE_EMULATOR_HOST port must be between 1 and 65535.' };
      }
      return { ok: true, value: trimmed };
    }
    case 'VALDEVRA_CLOUDFLARE_ZONE_ID': {
      if (!SAFE_CF_ZONE_ID.test(trimmed)) {
        return {
          ok: false,
          error: 'VALDEVRA_CLOUDFLARE_ZONE_ID must be a 16-64 character hexadecimal Cloudflare Zone ID.',
        };
      }
      return { ok: true, value: trimmed.toLowerCase() };
    }
    case 'VALDEVRA_ROUTE53_ZONE_ID': {
      if (!SAFE_ROUTE53_ZONE_ID.test(trimmed)) {
        return {
          ok: false,
          error: 'VALDEVRA_ROUTE53_ZONE_ID must start with "Z" followed by 8-32 alphanumeric characters.',
        };
      }
      return { ok: true, value: trimmed.toUpperCase() };
    }
    default:
      return { ok: false, error: `Variable "${name}" cannot be configured via dashboard.` };
  }
}

function sanitizeLoadedMap(raw: unknown, expectedScope: EnvVarScope): Record<string, string> {
  const out: Record<string, string> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (FORBIDDEN_KEYS.has(k) || typeof v !== 'string') continue;
    const def = DEFINITION_BY_NAME.get(k);
    if (!def || def.scope !== expectedScope || !isEditableConfigDef(def)) continue;
    const validated = validateNonSecretValue(k, v);
    if (validated.ok && validated.value) {
      out[k] = validated.value;
    }
  }
  return out;
}

function sanitizeLoadedScopedState(raw: unknown): ScopedPlatformState {
  const fallback = createDefaultScopedState();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return fallback;
  const obj = raw as Partial<ScopedPlatformState>;

  const profiles = Array.isArray(obj.profiles)
    ? obj.profiles.filter(
        (p): p is ConfigProfileRecord =>
          Boolean(p && typeof p === 'object' && isValidProfileId(String(p.id)))
      )
    : [];
  const existingIds = new Set(profiles.map((p) => p.id));
  for (const defProfile of createDefaultProfiles()) {
    if (!existingIds.has(defProfile.id)) {
      profiles.push(defProfile);
    }
  }

  const activeProfileId =
    typeof obj.activeProfileId === 'string' && profiles.some((p) => p.id === obj.activeProfileId)
      ? obj.activeProfileId
      : 'development';

  const normalizedProfiles = profiles.map((p) => ({
    ...p,
    isActive: p.id === activeProfileId,
  }));

  const variablesByProfile: Record<string, ConfigVariableRecord[]> = {};
  const rawVars = obj.variablesByProfile;
  for (const profile of normalizedProfiles) {
    const arr =
      rawVars && typeof rawVars === 'object' && Array.isArray(rawVars[profile.id])
        ? rawVars[profile.id]
        : [];
    // Never load any plaintext sensitive value from disk
    variablesByProfile[profile.id] = arr
      .filter((v): v is ConfigVariableRecord => Boolean(v && isValidConfigVarKey(String(v.key))))
      .map((v) => {
        const sensitive = Boolean(v.sensitive || isSensitiveConfigType(v.type) || isSensitiveKeyName(v.key));
        return {
          ...v,
          sensitive,
          value: sensitive ? null : v.value,
        };
      });
  }

  const history = Array.isArray(obj.history) ? obj.history.slice(0, MAX_HISTORY_ENTRIES) : [];
  const extensions = Array.isArray(obj.extensions)
    ? obj.extensions.filter((e) => validateExtensionConfigDeclaration(e).valid)
    : [];

  return {
    activeProfileId,
    profiles: normalizedProfiles,
    variablesByProfile,
    history,
    extensions,
  };
}

function loadPersistedConfig(filePath: string): PersistedEnvConfigV2 {
  try {
    if (!fs.existsSync(filePath)) {
      return createEmptyV2State();
    }
    const raw = fs.readFileSync(filePath, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<PersistedEnvConfigV2> & { version?: number };
    if (!parsed || typeof parsed !== 'object') {
      return createEmptyV2State();
    }
    const projects: Record<string, Record<string, string>> = {};
    if (parsed.projects && typeof parsed.projects === 'object' && !Array.isArray(parsed.projects)) {
      for (const [projectId, map] of Object.entries(parsed.projects)) {
        if (!SAFE_PROJECT_ID.test(projectId) || FORBIDDEN_KEYS.has(projectId)) continue;
        const cleanMap = sanitizeLoadedMap(map, 'project');
        if (Object.keys(cleanMap).length > 0) {
          projects[projectId] = cleanMap;
        }
      }
    }

    const scopedProjects: Record<string, ScopedPlatformState> = {};
    if (parsed.version === 2 && parsed.scopes?.projects && typeof parsed.scopes.projects === 'object') {
      for (const [projectId, scopedRaw] of Object.entries(parsed.scopes.projects)) {
        if (!SAFE_PROJECT_ID.test(projectId) || FORBIDDEN_KEYS.has(projectId)) continue;
        scopedProjects[projectId] = sanitizeLoadedScopedState(scopedRaw);
      }
    }

    return {
      version: 2,
      studio: sanitizeLoadedMap(parsed.studio, 'studio'),
      projects,
      scopes: {
        studio:
          parsed.version === 2 && parsed.scopes?.studio
            ? sanitizeLoadedScopedState(parsed.scopes.studio)
            : createDefaultScopedState(),
        projects: scopedProjects,
      },
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date(0).toISOString(),
    };
  } catch {
    return createEmptyV2State();
  }
}

function savePersistedConfig(filePath: string, state: PersistedEnvConfigV2): void {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  try {
    fs.writeFileSync(tmpPath, JSON.stringify(state, null, 2), { encoding: 'utf-8', mode: 0o600 });
    fs.renameSync(tmpPath, filePath);
  } catch (err) {
    try {
      fs.unlinkSync(tmpPath);
    } catch {
      // ignore cleanup failure
    }
    throw err;
  }
}

type OpResult<T> = { ok: true; data: T } | { ok: false; status: number; code: string; error: string };

export interface VariableInputPayload {
  key: string;
  type: ConfigVariableType;
  category?: string;
  description?: string;
  value?: string | null;
  defaultValue?: string | null;
  required?: boolean;
  enabled?: boolean;
  ownerId?: string;
  scope?: ConfigOwnershipScope;
  validation?: ConfigValidationRule;
  profileId?: string;
  confirmProduction?: boolean;
}

export interface RuntimeEnvConfigServiceOptions {
  persistencePath?: string | null;
  env?: NodeJS.ProcessEnv;
}

export interface RuntimeEnvConfigService {
  getEffectiveStudioVar: (name: string) => string | undefined;
  getEffectiveProjectVar: (projectId: string | undefined, name: string) => string | undefined;
  getStudioInventory: () => EnvVarInventoryItem[];
  getProjectInventory: (projectId: string) => EnvVarInventoryItem[];
  updateStudioVars: (
    updates: Record<string, unknown>,
    actorId?: string
  ) =>
    | { ok: true; variables: EnvVarInventoryItem[]; updatedKeys: string[] }
    | { ok: false; code: string; error: string };
  updateProjectVars: (
    projectId: string,
    updates: Record<string, unknown>,
    actorId?: string
  ) =>
    | { ok: true; variables: EnvVarInventoryItem[]; updatedKeys: string[] }
    | { ok: false; code: string; error: string };
  getConfigSnapshot: (
    scope: EnvVarScope,
    projectId?: string,
    profileId?: string
  ) => ConfigPlatformSnapshot;
  purgeProjectData: (projectId: string) => boolean;
  getPersistenceMode: () => 'disk-json' | 'memory';
  mountRoutes: (
    app: Express,
    deps: {
      authService?: StudioAuthService;
      allowLegacyHeaderActor?: boolean;
      projectExists: (projectId: string) => boolean;
      authorizeProjectPermission: (
        req: Request,
        res: Response,
        projectId: string,
        permission: ProjectPermission
      ) => { ok: true; actorId: string } | { ok: false };
    }
  ) => string[];
}

export function createRuntimeEnvConfigService(
  options: RuntimeEnvConfigServiceOptions = {}
): RuntimeEnvConfigService {
  const env = options.env ?? process.env;
  const persistencePath =
    options.persistencePath === null ? null : options.persistencePath || DEFAULT_CONFIG_PATH;

  const state: PersistedEnvConfigV2 = persistencePath
    ? loadPersistedConfig(persistencePath)
    : createEmptyV2State();

  const persist = () => {
    state.updatedAt = new Date().toISOString();
    if (persistencePath) {
      savePersistedConfig(persistencePath, state);
    }
  };

  const getScopedState = (scope: EnvVarScope, projectId?: string): ScopedPlatformState => {
    if (scope === 'studio') return state.scopes.studio;
    const id = projectId || '';
    if (!state.scopes.projects[id]) {
      state.scopes.projects[id] = createDefaultScopedState();
    }
    return state.scopes.projects[id];
  };

  const recordHistory = (
    scoped: ScopedPlatformState,
    entry: Omit<ConfigHistoryEntry, 'id' | 'timestamp'>
  ) => {
    const full: ConfigHistoryEntry = {
      ...entry,
      id: makeId('cfg-hist'),
      timestamp: new Date().toISOString(),
    };
    scoped.history.unshift(full);
    if (scoped.history.length > MAX_HISTORY_ENTRIES) {
      scoped.history.length = MAX_HISTORY_ENTRIES;
    }
  };

  const checkProductionGuard = (
    profile: ConfigProfileRecord,
    confirmProduction: boolean | undefined
  ): OpResult<true> => {
    if (profile.isProduction && confirmProduction !== true) {
      return {
        ok: false,
        status: 409,
        code: 'PRODUCTION_CONFIRM_REQUIRED',
        error: `Profile "${profile.name}" is marked as Production. Confirm this change before applying.`,
      };
    }
    return { ok: true, data: true };
  };

  const getEffectiveStudioVar = (name: string): string | undefined => {
    const def = DEFINITION_BY_NAME.get(name);
    if (!def) return undefined;
    const fromEnv = env[name]?.trim();
    if (fromEnv) return fromEnv;
    if (def.scope === 'studio' && isEditableConfigDef(def)) {
      const fromDash = state.studio[name]?.trim();
      if (fromDash) return fromDash;
    }
    return undefined;
  };

  const getEffectiveProjectVar = (projectId: string | undefined, name: string): string | undefined => {
    const def = DEFINITION_BY_NAME.get(name);
    if (!def) return undefined;
    const fromEnv = env[name]?.trim();
    if (fromEnv) return fromEnv;
    if (projectId && def.scope === 'project' && isEditableConfigDef(def)) {
      const fromDash = state.projects[projectId]?.[name]?.trim();
      if (fromDash) return fromDash;
    }
    return undefined;
  };

  const buildInventoryItem = (
    def: EnvVarDefinition,
    dashboardMap: Record<string, string>
  ): EnvVarInventoryItem => {
    const fromEnv = env[def.name]?.trim() || '';
    const hasEnvOverride = fromEnv.length > 0;
    const dashboardValue =
      !def.sensitive && !def.readOnlyBoot ? dashboardMap[def.name]?.trim() || null : null;

    if (def.sensitive) {
      return {
        ...def,
        value: null,
        dashboardValue: null,
        hasEnvOverride,
        configured: hasEnvOverride,
        source: hasEnvOverride ? 'env' : 'unset',
      };
    }

    const effective = hasEnvOverride ? fromEnv : dashboardValue;
    return {
      ...def,
      value: effective || null,
      dashboardValue,
      hasEnvOverride,
      configured: Boolean(effective),
      source: hasEnvOverride ? 'env' : dashboardValue ? 'dashboard' : 'unset',
    };
  };

  const getStudioInventory = (): EnvVarInventoryItem[] =>
    RUNTIME_ENV_DEFINITIONS.filter((d) => d.scope === 'studio').map((d) =>
      buildInventoryItem(d, state.studio)
    );

  const getProjectInventory = (projectId: string): EnvVarInventoryItem[] => {
    const map = state.projects[projectId] ?? {};
    return RUNTIME_ENV_DEFINITIONS.filter((d) => d.scope === 'project').map((d) =>
      buildInventoryItem(d, map)
    );
  };

  const buildIntegrationStatuses = (
    scope: EnvVarScope,
    projectId?: string
  ): IntegrationStatusItem[] => {
    const studioInv = new Map(getStudioInventory().map((i) => [i.name, i]));
    const projInv = new Map(
      (projectId ? getProjectInventory(projectId) : []).map((i) => [i.name, i])
    );
    const refVar = (key: string, fromScope: EnvVarScope) => {
      const item = (fromScope === 'studio' ? studioInv : projInv).get(key);
      return {
        key,
        sensitive: Boolean(item?.sensitive),
        configured: Boolean(item?.configured),
        source: (item?.source ?? 'unset') as 'env' | 'dashboard' | 'unset',
      };
    };

    if (scope === 'studio') {
      const aiProviders: IntegrationStatusItem[] = [
        {
          id: 'openai',
          name: 'OpenAI',
          group: 'ai',
          description: 'Server-side OpenAI completions & model testing route.',
          configured: Boolean(studioInv.get('OPENAI_API_KEY')?.configured),
          requiredVars: [refVar('OPENAI_API_KEY', 'studio')],
          testEndpoint: '/api/ai/providers/test',
        },
        {
          id: 'gemini',
          name: 'Google Gemini',
          group: 'ai',
          description: 'Server-side Google Gemini provider route.',
          configured: Boolean(studioInv.get('GEMINI_API_KEY')?.configured),
          requiredVars: [refVar('GEMINI_API_KEY', 'studio')],
          testEndpoint: '/api/ai/providers/test',
        },
        {
          id: 'anthropic',
          name: 'Anthropic Claude',
          group: 'ai',
          description: 'Server-side Anthropic Claude provider route.',
          configured: Boolean(studioInv.get('ANTHROPIC_API_KEY')?.configured),
          requiredVars: [refVar('ANTHROPIC_API_KEY', 'studio')],
          testEndpoint: '/api/ai/providers/test',
        },
        {
          id: 'ollama',
          name: 'Ollama (Local / Network)',
          group: 'ai',
          description: 'Configurable HTTP base URL for local or self-hosted Ollama models.',
          configured: Boolean(studioInv.get('OLLAMA_BASE_URL')?.configured),
          requiredVars: [refVar('OLLAMA_BASE_URL', 'studio')],
          testEndpoint: '/api/ai/providers/test',
        },
      ];
      return aiProviders;
    }

    const cfToken = refVar('VALDEVRA_CLOUDFLARE_API_TOKEN', 'project');
    const cfZone = refVar('VALDEVRA_CLOUDFLARE_ZONE_ID', 'project');
    const awsKey = refVar('AWS_ACCESS_KEY_ID', 'project');
    const awsSecret = refVar('AWS_SECRET_ACCESS_KEY', 'project');
    const r53Zone = refVar('VALDEVRA_ROUTE53_ZONE_ID', 'project');
    const doToken = refVar('VALDEVRA_DIGITALOCEAN_TOKEN', 'project');
    const pgUrl = refVar('VALDEVRA_DB_POSTGRES_URL', 'project');
    const fsToken = refVar('VALDEVRA_FIRESTORE_ACCESS_TOKEN', 'project');
    const fsEmulator = refVar('FIRESTORE_EMULATOR_HOST', 'studio');

    return [
      {
        id: 'cloudflare',
        name: 'Cloudflare DNS',
        group: 'dns',
        description: 'Automated DNS record sync using Cloudflare API token and project Zone ID.',
        configured: cfToken.configured && cfZone.configured,
        requiredVars: [cfToken, cfZone],
      },
      {
        id: 'route53',
        name: 'AWS Route 53',
        group: 'dns',
        description: 'Hosted zone DNS management backed by server AWS credentials.',
        configured: awsKey.configured && awsSecret.configured && r53Zone.configured,
        requiredVars: [awsKey, awsSecret, r53Zone],
      },
      {
        id: 'digitalocean',
        name: 'DigitalOcean DNS',
        group: 'dns',
        description: 'DigitalOcean domain record adapter backed by server API token.',
        configured: doToken.configured,
        requiredVars: [doToken],
      },
      {
        id: 'postgres',
        name: 'PostgreSQL Database',
        group: 'database',
        description: 'Project relational database binding using server PostgreSQL connection URL.',
        configured: pgUrl.configured,
        requiredVars: [pgUrl],
      },
      {
        id: 'firestore',
        name: 'Cloud Firestore',
        group: 'database',
        description: 'Project document database using live access token or local emulator host.',
        configured: fsToken.configured || fsEmulator.configured,
        requiredVars: [fsToken, fsEmulator],
      },
    ];
  };

  const buildCombinedVariables = (
    scope: EnvVarScope,
    projectId: string | undefined,
    profileId: string
  ): ConfigVariableRecord[] => {
    const coreInv = scope === 'studio' ? getStudioInventory() : getProjectInventory(projectId || '');
    const scoped = getScopedState(scope, projectId);
    const customVars = scoped.variablesByProfile[profileId] ?? [];
    const now = state.updatedAt;

    const builtinRecords: ConfigVariableRecord[] = coreInv.map((item) => ({
      id: `builtin-${scope}-${item.name}`,
      key: item.name,
      type: item.sensitive ? 'secret' : item.name === 'OLLAMA_BASE_URL' ? 'url' : 'string',
      scope,
      ...(projectId ? { projectId } : {}),
      profileId,
      category: item.configCategory,
      description: item.description,
      value: item.sensitive ? null : item.value,
      defaultValue: item.placeholder ?? null,
      sensitive: item.sensitive,
      required: false,
      enabled: true,
      version: 1,
      createdAt: now,
      updatedAt: now,
      configured: item.configured,
      source: item.source,
      readOnly: item.sensitive || Boolean(item.readOnlyBoot),
    }));

    return [...builtinRecords, ...customVars];
  };

  const getConfigSnapshot = (
    scope: EnvVarScope,
    projectId?: string,
    requestedProfileId?: string
  ): ConfigPlatformSnapshot => {
    const scoped = getScopedState(scope, projectId);
    const selectedProfileId =
      requestedProfileId && scoped.profiles.some((p) => p.id === requestedProfileId)
        ? requestedProfileId
        : scoped.activeProfileId;
    const coreVariables =
      scope === 'studio' ? getStudioInventory() : getProjectInventory(projectId || '');
    const variables = buildCombinedVariables(scope, projectId, selectedProfileId);
    const secretMetadata = variables.filter((v) => v.sensitive);
    const validationReport = validateConfigProfile(selectedProfileId, variables);

    return {
      scope,
      ...(projectId ? { projectId } : {}),
      activeProfileId: scoped.activeProfileId,
      selectedProfileId,
      profiles: scoped.profiles.map((p) => ({ ...p, isActive: p.id === scoped.activeProfileId })),
      coreVariables,
      variables,
      secretMetadata,
      integrations: buildIntegrationStatuses(scope, projectId),
      extensions: scoped.extensions,
      validationReport,
      history: scoped.history.slice(0, 80),
      vaultMasterKeyConfigured: isConfigVaultMasterKeyConfigured(env.VALDEVRA_CONFIG_MASTER_KEY),
      persistenceMode: persistencePath ? 'disk-json' : 'memory',
      updatedAt: state.updatedAt,
    };
  };

  const applyScopedUpdates = (
    scope: EnvVarScope,
    targetMap: Record<string, string>,
    updates: Record<string, unknown>
  ): { ok: true; updatedKeys: string[] } | { ok: false; code: string; error: string } => {
    if (!updates || typeof updates !== 'object' || Array.isArray(updates)) {
      return { ok: false, code: 'INVALID_BODY', error: 'Expected a "values" object map.' };
    }
    const entries = Object.entries(updates);
    if (entries.length === 0) {
      return { ok: false, code: 'EMPTY_UPDATE', error: 'Provide at least one variable to update.' };
    }
    if (entries.length > 20) {
      return { ok: false, code: 'TOO_MANY_KEYS', error: 'Maximum 20 variables per update request.' };
    }

    const staged: Array<{ key: string; value: string }> = [];
    for (const [key, rawVal] of entries) {
      if (FORBIDDEN_KEYS.has(key)) {
        return { ok: false, code: 'FORBIDDEN_KEY', error: `Key "${key}" is not permitted.` };
      }
      const def = DEFINITION_BY_NAME.get(key);
      if (!def) {
        return { ok: false, code: 'UNKNOWN_KEY', error: `Unknown environment variable "${key}".` };
      }
      if (def.scope !== scope) {
        return {
          ok: false,
          code: 'WRONG_SCOPE',
          error: `Variable "${key}" belongs to ${def.scope} settings, not ${scope} settings.`,
        };
      }
      if (def.sensitive) {
        return {
          ok: false,
          code: 'SECRET_KEY_FORBIDDEN',
          error: `Sensitive secret "${key}" cannot be saved from the dashboard. Configure it in server environment variables.`,
        };
      }
      if (def.readOnlyBoot) {
        return {
          ok: false,
          code: 'BOOT_VAR_READ_ONLY',
          error: `Boot variable "${key}" is read-only and controlled by the server process.`,
        };
      }
      if (rawVal !== null && typeof rawVal !== 'string') {
        return { ok: false, code: 'INVALID_VALUE', error: `Value for "${key}" must be a string or null.` };
      }
      const strVal = rawVal === null ? '' : rawVal;
      const validated = validateNonSecretValue(key, strVal);
      if (!validated.ok) {
        return { ok: false, code: 'VALIDATION_ERROR', error: validated.error };
      }
      staged.push({ key, value: validated.value });
    }

    const updatedKeys: string[] = [];
    for (const { key, value } of staged) {
      if (!value) {
        delete targetMap[key];
      } else {
        targetMap[key] = value;
      }
      updatedKeys.push(key);
    }
    return { ok: true, updatedKeys };
  };

  const updateStudioVars: RuntimeEnvConfigService['updateStudioVars'] = (
    updates,
    actorId = 'system'
  ) => {
    const res = applyScopedUpdates('studio', state.studio, updates);
    if (!res.ok) return res;
    const scoped = getScopedState('studio');
    recordHistory(scoped, {
      scope: 'studio',
      profileId: scoped.activeProfileId,
      action: 'variable:updated',
      variableKey: res.updatedKeys.join(', '),
      actorId,
      summary: `Updated Studio built-in settings: ${res.updatedKeys.join(', ')}`,
    });
    persist();
    return { ok: true, variables: getStudioInventory(), updatedKeys: res.updatedKeys };
  };

  const updateProjectVars: RuntimeEnvConfigService['updateProjectVars'] = (
    projectId,
    updates,
    actorId = 'system'
  ) => {
    if (!SAFE_PROJECT_ID.test(projectId)) {
      return { ok: false, code: 'INVALID_PROJECT_ID', error: 'Invalid project identifier.' };
    }
    const existing = state.projects[projectId] ? { ...state.projects[projectId] } : {};
    const res = applyScopedUpdates('project', existing, updates);
    if (!res.ok) return res;
    if (Object.keys(existing).length === 0) {
      delete state.projects[projectId];
    } else {
      state.projects[projectId] = existing;
    }
    const scoped = getScopedState('project', projectId);
    recordHistory(scoped, {
      scope: 'project',
      projectId,
      profileId: scoped.activeProfileId,
      action: 'variable:updated',
      variableKey: res.updatedKeys.join(', '),
      actorId,
      summary: `Updated project built-in settings: ${res.updatedKeys.join(', ')}`,
    });
    persist();
    return { ok: true, variables: getProjectInventory(projectId), updatedKeys: res.updatedKeys };
  };

  const purgeProjectData = (projectId: string): boolean => {
    if (!SAFE_PROJECT_ID.test(projectId) || FORBIDDEN_KEYS.has(projectId)) return false;
    let changed = false;
    if (Object.prototype.hasOwnProperty.call(state.projects, projectId)) {
      delete state.projects[projectId];
      changed = true;
    }
    if (Object.prototype.hasOwnProperty.call(state.scopes.projects, projectId)) {
      delete state.scopes.projects[projectId];
      changed = true;
    }
    if (changed) {
      persist();
    }
    return changed;
  };

  // --- v2 CRUD / Profile / History / Import / Export operations ---

  const createVariable = (
    scope: EnvVarScope,
    projectId: string | undefined,
    actorId: string,
    input: VariableInputPayload
  ): OpResult<ConfigVariableRecord> => {
    const scoped = getScopedState(scope, projectId);
    const profileId = input.profileId?.trim() || scoped.activeProfileId;
    const profile = scoped.profiles.find((p) => p.id === profileId);
    if (!profile) {
      return { ok: false, status: 404, code: 'PROFILE_NOT_FOUND', error: 'Environment profile not found.' };
    }
    const prodCheck = checkProductionGuard(profile, input.confirmProduction);
    if (!prodCheck.ok) return prodCheck;

    const key = typeof input.key === 'string' ? input.key.trim() : '';
    if (!isValidConfigVarKey(key)) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_KEY',
        error: 'Variable key must be UPPER_SNAKE_CASE (2-96 characters).',
      };
    }
    if (DEFINITION_BY_NAME.has(key)) {
      return {
        ok: false,
        status: 409,
        code: 'RESERVED_KEY',
        error: `"${key}" is a built-in variable managed from the Core Settings section.`,
      };
    }
    const list = scoped.variablesByProfile[profileId] ?? [];
    if (list.some((v) => v.key === key)) {
      return {
        ok: false,
        status: 409,
        code: 'DUPLICATE_KEY',
        error: `Variable "${key}" already exists in profile "${profile.name}".`,
      };
    }

    const type: ConfigVariableType = input.type || 'string';
    const isSensitive = isSensitiveConfigType(type) || isSensitiveKeyName(key);
    if (isSensitive && typeof input.value === 'string' && input.value.trim().length > 0) {
      return {
        ok: false,
        status: 400,
        code: 'SECRET_KEY_FORBIDDEN',
        error: `Sensitive variable "${key}" cannot store plaintext values via dashboard. Set it in server environment variables.`,
      };
    }

    const validated = validateConfigVariableValue({
      key,
      type: isSensitive ? (isSensitiveConfigType(type) ? type : 'secret') : type,
      value: isSensitive ? null : (input.value ?? null),
      required: Boolean(input.required),
      validation: input.validation,
    });
    if (!validated.ok) {
      return { ok: false, status: 400, code: validated.code, error: validated.error };
    }

    const now = new Date().toISOString();
    const record: ConfigVariableRecord = {
      id: makeId('var'),
      key,
      type: isSensitive ? (isSensitiveConfigType(type) ? type : 'secret') : type,
      scope: input.scope === 'plugin' || input.scope === 'theme' ? input.scope : scope,
      ...(projectId ? { projectId } : {}),
      ...(input.ownerId?.trim() ? { ownerId: input.ownerId.trim().slice(0, 80) } : {}),
      profileId,
      category: input.category?.trim().slice(0, 48) || 'General',
      description: input.description?.trim().slice(0, 280) || '',
      value: isSensitive ? null : validated.normalizedValue,
      defaultValue: isSensitive ? null : (input.defaultValue?.trim() || null),
      sensitive: isSensitive,
      required: Boolean(input.required),
      enabled: input.enabled !== false,
      ...(input.validation ? { validation: input.validation } : {}),
      version: 1,
      createdAt: now,
      updatedAt: now,
      configured: isSensitive ? Boolean(env[key]?.trim()) : Boolean(validated.normalizedValue),
      source: isSensitive ? (env[key]?.trim() ? 'env' : 'unset') : 'dashboard',
      readOnly: isSensitive,
    };

    scoped.variablesByProfile[profileId] = [...list, record];
    recordHistory(scoped, {
      scope,
      ...(projectId ? { projectId } : {}),
      profileId,
      action: 'variable:created',
      variableKey: record.key,
      actorId,
      summary: `Created variable ${record.key} in ${profile.name}`,
      newVersion: 1,
      rollbackSnapshot: null,
    });
    persist();
    return { ok: true, data: record };
  };

  const updateVariable = (
    scope: EnvVarScope,
    projectId: string | undefined,
    actorId: string,
    varId: string,
    input: Partial<VariableInputPayload>
  ): OpResult<ConfigVariableRecord> => {
    const scoped = getScopedState(scope, projectId);
    const profileId = input.profileId?.trim() || scoped.activeProfileId;
    const profile = scoped.profiles.find((p) => p.id === profileId);
    if (!profile) {
      return { ok: false, status: 404, code: 'PROFILE_NOT_FOUND', error: 'Environment profile not found.' };
    }
    const list = scoped.variablesByProfile[profileId] ?? [];
    const idx = list.findIndex((v) => v.id === varId);
    if (idx === -1) {
      return { ok: false, status: 404, code: 'VARIABLE_NOT_FOUND', error: 'Variable not found.' };
    }
    const prodCheck = checkProductionGuard(profile, input.confirmProduction);
    if (!prodCheck.ok) return prodCheck;

    const existing = list[idx];
    const nextType = input.type ?? existing.type;
    const isSensitive =
      existing.sensitive || isSensitiveConfigType(nextType) || isSensitiveKeyName(existing.key);

    if (isSensitive && typeof input.value === 'string' && input.value.trim().length > 0) {
      return {
        ok: false,
        status: 400,
        code: 'SECRET_KEY_FORBIDDEN',
        error: `Sensitive variable "${existing.key}" cannot store plaintext values via dashboard.`,
      };
    }

    const nextValue = isSensitive
      ? null
      : input.value !== undefined
        ? input.value
        : existing.value;
    const nextRequired = input.required !== undefined ? Boolean(input.required) : existing.required;
    const nextValidation = input.validation !== undefined ? input.validation : existing.validation;

    const validated = validateConfigVariableValue({
      key: existing.key,
      type: nextType,
      value: nextValue,
      required: nextRequired,
      validation: nextValidation,
    });
    if (!validated.ok) {
      return { ok: false, status: 400, code: validated.code, error: validated.error };
    }

    const previousSnapshot = existing.sensitive
      ? null
      : {
          key: existing.key,
          type: existing.type,
          category: existing.category,
          description: existing.description,
          value: existing.value,
          defaultValue: existing.defaultValue ?? null,
          required: existing.required,
          enabled: existing.enabled,
          version: existing.version,
        };

    const updated: ConfigVariableRecord = {
      ...existing,
      type: nextType,
      category: input.category !== undefined ? input.category.trim().slice(0, 48) || 'General' : existing.category,
      description: input.description !== undefined ? input.description.trim().slice(0, 280) : existing.description,
      value: isSensitive ? null : validated.normalizedValue,
      defaultValue: isSensitive
        ? null
        : input.defaultValue !== undefined
          ? input.defaultValue?.trim() || null
          : existing.defaultValue,
      sensitive: isSensitive,
      required: nextRequired,
      enabled: input.enabled !== undefined ? Boolean(input.enabled) : existing.enabled,
      validation: nextValidation,
      version: existing.version + 1,
      updatedAt: new Date().toISOString(),
      configured: isSensitive ? Boolean(env[existing.key]?.trim()) : Boolean(validated.normalizedValue),
    };

    const nextList = [...list];
    nextList[idx] = updated;
    scoped.variablesByProfile[profileId] = nextList;

    const toggledOnly =
      input.enabled !== undefined &&
      Object.keys(input).filter((k) => k !== 'enabled' && k !== 'profileId' && k !== 'confirmProduction').length === 0;

    recordHistory(scoped, {
      scope,
      ...(projectId ? { projectId } : {}),
      profileId,
      action: toggledOnly ? 'variable:toggled' : 'variable:updated',
      variableKey: updated.key,
      actorId,
      summary: toggledOnly
        ? `${updated.enabled ? 'Enabled' : 'Disabled'} ${updated.key} in ${profile.name}`
        : `Updated ${updated.key} (v${existing.version} → v${updated.version}) in ${profile.name}`,
      previousVersion: existing.version,
      newVersion: updated.version,
      rollbackSnapshot: previousSnapshot,
    });
    persist();
    return { ok: true, data: updated };
  };

  const deleteVariable = (
    scope: EnvVarScope,
    projectId: string | undefined,
    actorId: string,
    varId: string,
    profileIdParam?: string,
    confirmProduction?: boolean
  ): OpResult<{ deletedKey: string }> => {
    const scoped = getScopedState(scope, projectId);
    const profileId = profileIdParam?.trim() || scoped.activeProfileId;
    const profile = scoped.profiles.find((p) => p.id === profileId);
    if (!profile) {
      return { ok: false, status: 404, code: 'PROFILE_NOT_FOUND', error: 'Environment profile not found.' };
    }
    const list = scoped.variablesByProfile[profileId] ?? [];
    const target = list.find((v) => v.id === varId);
    if (!target) {
      return { ok: false, status: 404, code: 'VARIABLE_NOT_FOUND', error: 'Variable not found.' };
    }
    const prodCheck = checkProductionGuard(profile, confirmProduction);
    if (!prodCheck.ok) return prodCheck;

    scoped.variablesByProfile[profileId] = list.filter((v) => v.id !== varId);
    recordHistory(scoped, {
      scope,
      ...(projectId ? { projectId } : {}),
      profileId,
      action: 'variable:deleted',
      variableKey: target.key,
      actorId,
      summary: `Deleted ${target.key} from ${profile.name}`,
      previousVersion: target.version,
      rollbackSnapshot: target.sensitive
        ? null
        : {
            key: target.key,
            type: target.type,
            category: target.category,
            description: target.description,
            value: target.value,
            defaultValue: target.defaultValue ?? null,
            required: target.required,
            enabled: target.enabled,
            version: target.version,
          },
    });
    persist();
    return { ok: true, data: { deletedKey: target.key } };
  };

  const duplicateVariable = (
    scope: EnvVarScope,
    projectId: string | undefined,
    actorId: string,
    varId: string,
    body: { profileId?: string; newKey?: string; confirmProduction?: boolean }
  ): OpResult<ConfigVariableRecord> => {
    const scoped = getScopedState(scope, projectId);
    const profileId = body.profileId?.trim() || scoped.activeProfileId;
    const profile = scoped.profiles.find((p) => p.id === profileId);
    if (!profile) {
      return { ok: false, status: 404, code: 'PROFILE_NOT_FOUND', error: 'Environment profile not found.' };
    }
    const list = scoped.variablesByProfile[profileId] ?? [];
    const src = list.find((v) => v.id === varId);
    if (!src) {
      return { ok: false, status: 404, code: 'VARIABLE_NOT_FOUND', error: 'Variable not found.' };
    }
    const candidateKey = body.newKey?.trim() || `${src.key}_COPY`;
    return createVariable(scope, projectId, actorId, {
      key: candidateKey,
      type: src.type,
      category: src.category,
      description: src.description,
      value: src.sensitive ? null : src.value,
      defaultValue: src.sensitive ? null : src.defaultValue,
      required: src.required,
      enabled: src.enabled,
      ownerId: src.ownerId,
      scope: src.scope,
      validation: src.validation,
      profileId,
      confirmProduction: body.confirmProduction,
    });
  };

  // --- Profile operations ---
  const createProfile = (
    scope: EnvVarScope,
    projectId: string | undefined,
    actorId: string,
    body: { name?: string; id?: string; description?: string; duplicateFromId?: string; isProduction?: boolean }
  ): OpResult<ConfigProfileRecord> => {
    const scoped = getScopedState(scope, projectId);
    const name = body.name?.trim() || '';
    if (!name || name.length > 48) {
      return { ok: false, status: 400, code: 'INVALID_PROFILE_NAME', error: 'Profile name is required (1-48 chars).' };
    }
    const id = body.id ? normalizeProfileId(body.id) : normalizeProfileId(name);
    if (!isValidProfileId(id)) {
      return { ok: false, status: 400, code: 'INVALID_PROFILE_ID', error: 'Invalid profile identifier.' };
    }
    if (scoped.profiles.some((p) => p.id === id)) {
      return { ok: false, status: 409, code: 'DUPLICATE_PROFILE', error: `Profile "${id}" already exists.` };
    }

    const now = new Date().toISOString();
    const record: ConfigProfileRecord = {
      id,
      name,
      description: body.description?.trim().slice(0, 200) || undefined,
      isBuiltin: false,
      isProduction: Boolean(body.isProduction),
      isActive: false,
      createdAt: now,
      updatedAt: now,
    };

    scoped.profiles.push(record);
    const sourceVars = body.duplicateFromId
      ? (scoped.variablesByProfile[body.duplicateFromId] ?? [])
      : [];
    // Never copy secrets; only clone non-secret variables
    scoped.variablesByProfile[id] = sourceVars
      .filter((v) => !v.sensitive)
      .map((v) => ({
        ...v,
        id: makeId('var'),
        profileId: id,
        version: 1,
        createdAt: now,
        updatedAt: now,
      }));

    recordHistory(scoped, {
      scope,
      ...(projectId ? { projectId } : {}),
      profileId: id,
      action: body.duplicateFromId ? 'profile:duplicated' : 'profile:created',
      actorId,
      summary: body.duplicateFromId
        ? `Created profile ${name} from ${body.duplicateFromId} (non-secret variables copied)`
        : `Created profile ${name}`,
    });
    persist();
    return { ok: true, data: record };
  };

  const renameProfile = (
    scope: EnvVarScope,
    projectId: string | undefined,
    actorId: string,
    profileId: string,
    body: { name?: string; description?: string }
  ): OpResult<ConfigProfileRecord> => {
    const scoped = getScopedState(scope, projectId);
    const profile = scoped.profiles.find((p) => p.id === profileId);
    if (!profile) {
      return { ok: false, status: 404, code: 'PROFILE_NOT_FOUND', error: 'Profile not found.' };
    }
    const name = body.name?.trim();
    if (name && (name.length < 1 || name.length > 48)) {
      return { ok: false, status: 400, code: 'INVALID_PROFILE_NAME', error: 'Profile name must be 1-48 chars.' };
    }
    if (name) profile.name = name;
    if (body.description !== undefined) profile.description = body.description.trim().slice(0, 200) || undefined;
    profile.updatedAt = new Date().toISOString();

    recordHistory(scoped, {
      scope,
      ...(projectId ? { projectId } : {}),
      profileId,
      action: 'profile:renamed',
      actorId,
      summary: `Updated profile metadata for ${profile.name}`,
    });
    persist();
    return { ok: true, data: { ...profile } };
  };

  const deleteProfile = (
    scope: EnvVarScope,
    projectId: string | undefined,
    actorId: string,
    profileId: string
  ): OpResult<{ deletedId: string }> => {
    const scoped = getScopedState(scope, projectId);
    const profile = scoped.profiles.find((p) => p.id === profileId);
    if (!profile) {
      return { ok: false, status: 404, code: 'PROFILE_NOT_FOUND', error: 'Profile not found.' };
    }
    if (profile.isBuiltin) {
      return { ok: false, status: 400, code: 'BUILTIN_PROFILE', error: 'Built-in profiles cannot be deleted.' };
    }
    if (profile.isActive) {
      return {
        ok: false,
        status: 400,
        code: 'ACTIVE_PROFILE',
        error: 'Switch to another active profile before deleting this one.',
      };
    }
    scoped.profiles = scoped.profiles.filter((p) => p.id !== profileId);
    delete scoped.variablesByProfile[profileId];

    recordHistory(scoped, {
      scope,
      ...(projectId ? { projectId } : {}),
      profileId,
      action: 'profile:deleted',
      actorId,
      summary: `Deleted custom profile ${profile.name}`,
    });
    persist();
    return { ok: true, data: { deletedId: profileId } };
  };

  const activateProfile = (
    scope: EnvVarScope,
    projectId: string | undefined,
    actorId: string,
    profileId: string,
    confirmProduction?: boolean
  ): OpResult<ConfigProfileRecord> => {
    const scoped = getScopedState(scope, projectId);
    const profile = scoped.profiles.find((p) => p.id === profileId);
    if (!profile) {
      return { ok: false, status: 404, code: 'PROFILE_NOT_FOUND', error: 'Profile not found.' };
    }
    const prodCheck = checkProductionGuard(profile, confirmProduction);
    if (!prodCheck.ok) return prodCheck;

    scoped.activeProfileId = profileId;
    scoped.profiles = scoped.profiles.map((p) => ({ ...p, isActive: p.id === profileId }));

    recordHistory(scoped, {
      scope,
      ...(projectId ? { projectId } : {}),
      profileId,
      action: 'profile:activated',
      actorId,
      summary: `Activated environment profile ${profile.name}`,
    });
    persist();
    return { ok: true, data: { ...profile, isActive: true } };
  };

  const copyNonSecretBetweenProfiles = (
    scope: EnvVarScope,
    projectId: string | undefined,
    actorId: string,
    body: { sourceProfileId?: string; targetProfileId?: string; overwrite?: boolean; confirmProduction?: boolean }
  ): OpResult<{ copiedCount: number; skippedKeys: string[] }> => {
    const scoped = getScopedState(scope, projectId);
    const srcId = body.sourceProfileId?.trim() || '';
    const dstId = body.targetProfileId?.trim() || '';
    if (!srcId || !dstId || srcId === dstId) {
      return { ok: false, status: 400, code: 'INVALID_PROFILES', error: 'Select distinct source and target profiles.' };
    }
    const srcProfile = scoped.profiles.find((p) => p.id === srcId);
    const dstProfile = scoped.profiles.find((p) => p.id === dstId);
    if (!srcProfile || !dstProfile) {
      return { ok: false, status: 404, code: 'PROFILE_NOT_FOUND', error: 'Source or target profile not found.' };
    }
    const prodCheck = checkProductionGuard(dstProfile, body.confirmProduction);
    if (!prodCheck.ok) return prodCheck;

    const srcVars = scoped.variablesByProfile[srcId] ?? [];
    const dstVars = [...(scoped.variablesByProfile[dstId] ?? [])];
    const skippedKeys: string[] = [];
    let copiedCount = 0;
    const now = new Date().toISOString();

    for (const item of srcVars) {
      if (item.sensitive) {
        skippedKeys.push(item.key);
        continue;
      }
      const existingIdx = dstVars.findIndex((v) => v.key === item.key);
      if (existingIdx !== -1 && !body.overwrite) {
        skippedKeys.push(item.key);
        continue;
      }
      if (existingIdx !== -1) {
        dstVars[existingIdx] = {
          ...dstVars[existingIdx],
          value: item.value,
          defaultValue: item.defaultValue,
          category: item.category,
          description: item.description,
          required: item.required,
          enabled: item.enabled,
          version: dstVars[existingIdx].version + 1,
          updatedAt: now,
        };
      } else {
        dstVars.push({
          ...item,
          id: makeId('var'),
          profileId: dstId,
          version: 1,
          createdAt: now,
          updatedAt: now,
        });
      }
      copiedCount += 1;
    }

    scoped.variablesByProfile[dstId] = dstVars;
    recordHistory(scoped, {
      scope,
      ...(projectId ? { projectId } : {}),
      profileId: dstId,
      action: 'profile:copied',
      actorId,
      summary: `Copied ${copiedCount} non-secret variable(s) from ${srcProfile.name} to ${dstProfile.name}`,
    });
    persist();
    return { ok: true, data: { copiedCount, skippedKeys } };
  };

  const rollbackHistoryEntry = (
    scope: EnvVarScope,
    projectId: string | undefined,
    actorId: string,
    entryId: string,
    confirmProduction?: boolean
  ): OpResult<{ restoredKey: string }> => {
    const scoped = getScopedState(scope, projectId);
    const entry = scoped.history.find((h) => h.id === entryId);
    if (!entry) {
      return { ok: false, status: 404, code: 'HISTORY_NOT_FOUND', error: 'History entry not found.' };
    }
    if (!entry.rollbackSnapshot) {
      return {
        ok: false,
        status: 400,
        code: 'NO_ROLLBACK_SNAPSHOT',
        error: 'This history entry cannot be rolled back (secrets and profile actions have no rollback snapshot).',
      };
    }
    const profile = scoped.profiles.find((p) => p.id === entry.profileId);
    if (!profile) {
      return { ok: false, status: 404, code: 'PROFILE_NOT_FOUND', error: 'Target profile no longer exists.' };
    }
    const prodCheck = checkProductionGuard(profile, confirmProduction);
    if (!prodCheck.ok) return prodCheck;

    const snap = entry.rollbackSnapshot;
    const list = [...(scoped.variablesByProfile[entry.profileId] ?? [])];
    const idx = list.findIndex((v) => v.key === snap.key);
    const now = new Date().toISOString();

    if (idx !== -1) {
      list[idx] = {
        ...list[idx],
        type: snap.type,
        category: snap.category,
        description: snap.description,
        value: snap.value,
        defaultValue: snap.defaultValue ?? null,
        required: snap.required,
        enabled: snap.enabled,
        version: list[idx].version + 1,
        updatedAt: now,
      };
    } else {
      list.push({
        id: makeId('var'),
        key: snap.key,
        type: snap.type,
        scope,
        ...(projectId ? { projectId } : {}),
        profileId: entry.profileId,
        category: snap.category,
        description: snap.description,
        value: snap.value,
        defaultValue: snap.defaultValue ?? null,
        sensitive: false,
        required: snap.required,
        enabled: snap.enabled,
        version: snap.version + 1,
        createdAt: now,
        updatedAt: now,
        configured: Boolean(snap.value),
        source: 'dashboard',
        readOnly: false,
      });
    }
    scoped.variablesByProfile[entry.profileId] = list;

    recordHistory(scoped, {
      scope,
      ...(projectId ? { projectId } : {}),
      profileId: entry.profileId,
      action: 'config:rollback',
      variableKey: snap.key,
      actorId,
      summary: `Rolled back ${snap.key} in ${profile.name} to version ${snap.version}`,
      rollbackSnapshot: null,
    });
    persist();
    return { ok: true, data: { restoredKey: snap.key } };
  };

  const commitImport = (
    scope: EnvVarScope,
    projectId: string | undefined,
    actorId: string,
    payload: unknown,
    profileIdParam: string | undefined,
    confirmProduction?: boolean
  ): OpResult<{ created: number; updated: number; skippedSecrets: string[] }> => {
    const scoped = getScopedState(scope, projectId);
    const profileId = profileIdParam?.trim() || scoped.activeProfileId;
    const profile = scoped.profiles.find((p) => p.id === profileId);
    if (!profile) {
      return { ok: false, status: 404, code: 'PROFILE_NOT_FOUND', error: 'Profile not found.' };
    }
    const prodCheck = checkProductionGuard(profile, confirmProduction);
    if (!prodCheck.ok) return prodCheck;

    const existing = scoped.variablesByProfile[profileId] ?? [];
    const preview = previewConfigImportPayload(payload, existing, scope);
    if (!preview.valid) {
      return {
        ok: false,
        status: 400,
        code: 'IMPORT_VALIDATION_FAILED',
        error: preview.errors.join(' '),
      };
    }

    const obj = payload as SafeConfigExportPayload;
    const nextList = [...existing];
    let created = 0;
    let updated = 0;
    const now = new Date().toISOString();

    for (const item of obj.variables) {
      if (item.sensitive || isSensitiveConfigType(item.type) || isSensitiveKeyName(item.key)) {
        continue;
      }
      if (DEFINITION_BY_NAME.has(item.key)) {
        continue;
      }
      const checked = validateConfigVariableValue({
        key: item.key,
        type: item.type,
        value: item.value,
        required: item.required,
        validation: item.validation,
      });
      if (!checked.ok) continue;

      const idx = nextList.findIndex((v) => v.key === item.key);
      if (idx === -1) {
        nextList.push({
          id: makeId('var'),
          key: item.key,
          type: item.type,
          scope,
          ...(projectId ? { projectId } : {}),
          profileId,
          category: item.category || 'General',
          description: item.description || '',
          value: checked.normalizedValue,
          defaultValue: item.defaultValue ?? null,
          sensitive: false,
          required: Boolean(item.required),
          enabled: item.enabled !== false,
          ...(item.validation ? { validation: item.validation } : {}),
          version: 1,
          createdAt: now,
          updatedAt: now,
          configured: Boolean(checked.normalizedValue),
          source: 'dashboard',
          readOnly: false,
        });
        created += 1;
      } else if (!nextList[idx].sensitive) {
        nextList[idx] = {
          ...nextList[idx],
          type: item.type,
          category: item.category || nextList[idx].category,
          description: item.description ?? nextList[idx].description,
          value: checked.normalizedValue,
          defaultValue: item.defaultValue ?? nextList[idx].defaultValue,
          required: Boolean(item.required),
          enabled: item.enabled !== false,
          version: nextList[idx].version + 1,
          updatedAt: now,
          configured: Boolean(checked.normalizedValue),
        };
        updated += 1;
      }
    }

    scoped.variablesByProfile[profileId] = nextList;
    recordHistory(scoped, {
      scope,
      ...(projectId ? { projectId } : {}),
      profileId,
      action: 'config:imported',
      actorId,
      summary: `Imported configuration into ${profile.name} (${created} created, ${updated} updated, ${preview.skippedSecrets.length} secret(s) skipped)`,
    });
    persist();
    return { ok: true, data: { created, updated, skippedSecrets: preview.skippedSecrets } };
  };

  const registerExtension = (
    scope: EnvVarScope,
    projectId: string | undefined,
    decl: ExtensionConfigDeclaration
  ): OpResult<ExtensionConfigDeclaration> => {
    const check = validateExtensionConfigDeclaration(decl);
    if (!check.valid) {
      return { ok: false, status: 400, code: 'INVALID_EXTENSION_CONFIG', error: check.errors.join(' ') };
    }
    const scoped = getScopedState(scope, projectId);
    const idx = scoped.extensions.findIndex((e) => e.id === decl.id);
    if (idx === -1) {
      scoped.extensions.push(decl);
    } else {
      scoped.extensions[idx] = decl;
    }
    persist();
    return { ok: true, data: decl };
  };

  const mountRoutes: RuntimeEnvConfigService['mountRoutes'] = (app, deps) => {
    const jsonBody = express.json({ limit: '128kb' });

    const requireActor = (
      req: Request,
      res: Response
    ): { actorId: string; isSuperAdmin: boolean } | null => {
      if (deps.authService) {
        const actor = deps.authService.resolveRequestActor(req);
        if (!actor) {
          res.status(401).json({
            code: 'AUTH_REQUIRED',
            error: 'Studio authentication required. Sign in to continue.',
          });
          return null;
        }
        return { actorId: actor.id, isSuperAdmin: actor.isSuperAdmin };
      }
      if (deps.allowLegacyHeaderActor === false) {
        res.status(401).json({
          code: 'AUTH_REQUIRED',
          error: 'Studio authentication service is required.',
        });
        return null;
      }
      return { actorId: 'user-superadmin', isSuperAdmin: true };
    };

    const requireSuperAdmin = (req: Request, res: Response): { actorId: string } | null => {
      const actor = requireActor(req, res);
      if (!actor) return null;
      if (!actor.isSuperAdmin) {
        res.status(403).json({
          code: 'FORBIDDEN',
          error: 'Only Studio superadmins can view or update global environment settings.',
        });
        return null;
      }
      return { actorId: actor.actorId };
    };

    const authorizeScope = (
      req: Request,
      res: Response,
      scope: EnvVarScope,
      mode: 'read' | 'write'
    ): { ok: true; actorId: string; projectId?: string } | { ok: false } => {
      if (scope === 'studio') {
        const admin = requireSuperAdmin(req, res);
        if (!admin) return { ok: false };
        return { ok: true, actorId: admin.actorId };
      }
      const rawId = typeof req.params.id === 'string' ? req.params.id.trim() : '';
      if (!SAFE_PROJECT_ID.test(rawId)) {
        res.status(400).json({ error: 'Invalid project identifier.' });
        return { ok: false };
      }
      if (!requireActor(req, res)) return { ok: false };
      if (!deps.projectExists(rawId)) {
        res.status(404).json({ error: 'Project not found.' });
        return { ok: false };
      }
      const perm: ProjectPermission =
        mode === 'read' ? 'projects:settings:read' : 'projects:settings:write';
      const permRes = deps.authorizeProjectPermission(req, res, rawId, perm);
      if (!permRes.ok) return { ok: false };
      return { ok: true, actorId: permRes.actorId, projectId: rawId };
    };

    const sendNoStore = (res: Response, payload: unknown, status = 200) => {
      res.setHeader('Cache-Control', 'no-store');
      res.status(status).json(payload);
    };

    const handleOpResult = <T,>(res: Response, result: OpResult<T>, okStatus = 200) => {
      if (!result.ok) {
        sendNoStore(res, { ok: false, code: result.code, error: result.error }, result.status);
        return false;
      }
      sendNoStore(res, { ok: true, data: result.data }, okStatus);
      return true;
    };

    const registeredRoutes: string[] = [];

    // --- Backwards-compatible v1 routes ---
    app.get('/api/studio/settings/env', (req: Request, res: Response) => {
      const auth = authorizeScope(req, res, 'studio', 'read');
      if (!auth.ok) return;
      sendNoStore(res, {
        scope: 'studio',
        persistenceMode: persistencePath ? 'disk-json' : 'memory',
        updatedAt: state.updatedAt,
        variables: getStudioInventory(),
      });
    });

    app.put('/api/studio/settings/env', jsonBody, (req: Request, res: Response) => {
      const auth = authorizeScope(req, res, 'studio', 'write');
      if (!auth.ok) return;
      const body = req.body as { values?: Record<string, unknown> } | undefined;
      const result = updateStudioVars(body?.values ?? {}, auth.actorId);
      if (!result.ok) {
        sendNoStore(res, result, 400);
        return;
      }
      sendNoStore(res, {
        ok: true,
        scope: 'studio',
        updatedKeys: result.updatedKeys,
        persistenceMode: persistencePath ? 'disk-json' : 'memory',
        updatedAt: state.updatedAt,
        variables: result.variables,
      });
    });

    app.get('/api/studio/projects/:id/settings/env', (req: Request, res: Response) => {
      const auth = authorizeScope(req, res, 'project', 'read');
      if (!auth.ok) return;
      sendNoStore(res, {
        scope: 'project',
        projectId: auth.projectId,
        persistenceMode: persistencePath ? 'disk-json' : 'memory',
        updatedAt: state.updatedAt,
        variables: getProjectInventory(auth.projectId!),
      });
    });

    app.put('/api/studio/projects/:id/settings/env', jsonBody, (req: Request, res: Response) => {
      const auth = authorizeScope(req, res, 'project', 'write');
      if (!auth.ok) return;
      const body = req.body as { values?: Record<string, unknown> } | undefined;
      const result = updateProjectVars(auth.projectId!, body?.values ?? {}, auth.actorId);
      if (!result.ok) {
        sendNoStore(res, result, 400);
        return;
      }
      sendNoStore(res, {
        ok: true,
        scope: 'project',
        projectId: auth.projectId,
        updatedKeys: result.updatedKeys,
        persistenceMode: persistencePath ? 'disk-json' : 'memory',
        updatedAt: state.updatedAt,
        variables: result.variables,
      });
    });

    registeredRoutes.push(
      'GET /api/studio/settings/env',
      'PUT /api/studio/settings/env',
      'GET /api/studio/projects/:id/settings/env',
      'PUT /api/studio/projects/:id/settings/env'
    );

    // --- Unified v2 Configuration Platform routes for both Studio & Project ---
    const mountScopePlatformRoutes = (basePath: string, scope: EnvVarScope) => {
      app.get(`${basePath}/config`, (req: Request, res: Response) => {
        const auth = authorizeScope(req, res, scope, 'read');
        if (!auth.ok) return;
        const profileId = typeof req.query.profileId === 'string' ? req.query.profileId : undefined;
        sendNoStore(res, getConfigSnapshot(scope, auth.projectId, profileId));
      });

      app.post(`${basePath}/config/variables`, jsonBody, (req: Request, res: Response) => {
        const auth = authorizeScope(req, res, scope, 'write');
        if (!auth.ok) return;
        const result = createVariable(
          scope,
          auth.projectId,
          auth.actorId,
          (req.body ?? {}) as VariableInputPayload
        );
        handleOpResult(res, result, 201);
      });

      app.patch(`${basePath}/config/variables/:varId`, jsonBody, (req: Request, res: Response) => {
        const auth = authorizeScope(req, res, scope, 'write');
        if (!auth.ok) return;
        const varId = typeof req.params.varId === 'string' ? req.params.varId : '';
        const result = updateVariable(
          scope,
          auth.projectId,
          auth.actorId,
          varId,
          (req.body ?? {}) as Partial<VariableInputPayload>
        );
        handleOpResult(res, result);
      });

      app.delete(`${basePath}/config/variables/:varId`, (req: Request, res: Response) => {
        const auth = authorizeScope(req, res, scope, 'write');
        if (!auth.ok) return;
        const varId = typeof req.params.varId === 'string' ? req.params.varId : '';
        const profileId = typeof req.query.profileId === 'string' ? req.query.profileId : undefined;
        const confirmProduction = req.query.confirmProduction === 'true';
        const result = deleteVariable(
          scope,
          auth.projectId,
          auth.actorId,
          varId,
          profileId,
          confirmProduction
        );
        handleOpResult(res, result);
      });

      app.post(
        `${basePath}/config/variables/:varId/duplicate`,
        jsonBody,
        (req: Request, res: Response) => {
          const auth = authorizeScope(req, res, scope, 'write');
          if (!auth.ok) return;
          const varId = typeof req.params.varId === 'string' ? req.params.varId : '';
          const result = duplicateVariable(
            scope,
            auth.projectId,
            auth.actorId,
            varId,
            (req.body ?? {}) as { profileId?: string; newKey?: string; confirmProduction?: boolean }
          );
          handleOpResult(res, result, 201);
        }
      );

      app.post(`${basePath}/config/profiles`, jsonBody, (req: Request, res: Response) => {
        const auth = authorizeScope(req, res, scope, 'write');
        if (!auth.ok) return;
        const result = createProfile(scope, auth.projectId, auth.actorId, req.body ?? {});
        handleOpResult(res, result, 201);
      });

      app.get(`${basePath}/config/profiles/compare`, (req: Request, res: Response) => {
        const auth = authorizeScope(req, res, scope, 'read');
        if (!auth.ok) return;
        const scoped = getScopedState(scope, auth.projectId);
        const leftId =
          typeof req.query.left === 'string' ? req.query.left : scoped.activeProfileId;
        const rightId = typeof req.query.right === 'string' ? req.query.right : 'production';
        const leftVars = buildCombinedVariables(scope, auth.projectId, leftId);
        const rightVars = buildCombinedVariables(scope, auth.projectId, rightId);
        const diff: ConfigProfileDiffEntry[] = diffConfigProfiles(leftVars, rightVars);
        sendNoStore(res, { leftProfileId: leftId, rightProfileId: rightId, entries: diff });
      });

      app.post(`${basePath}/config/profiles/copy`, jsonBody, (req: Request, res: Response) => {
        const auth = authorizeScope(req, res, scope, 'write');
        if (!auth.ok) return;
        const result = copyNonSecretBetweenProfiles(
          scope,
          auth.projectId,
          auth.actorId,
          req.body ?? {}
        );
        handleOpResult(res, result);
      });

      app.patch(
        `${basePath}/config/profiles/:profileId`,
        jsonBody,
        (req: Request, res: Response) => {
          const auth = authorizeScope(req, res, scope, 'write');
          if (!auth.ok) return;
          const profileId = typeof req.params.profileId === 'string' ? req.params.profileId : '';
          const result = renameProfile(
            scope,
            auth.projectId,
            auth.actorId,
            profileId,
            req.body ?? {}
          );
          handleOpResult(res, result);
        }
      );

      app.delete(`${basePath}/config/profiles/:profileId`, (req: Request, res: Response) => {
        const auth = authorizeScope(req, res, scope, 'write');
        if (!auth.ok) return;
        const profileId = typeof req.params.profileId === 'string' ? req.params.profileId : '';
        const result = deleteProfile(scope, auth.projectId, auth.actorId, profileId);
        handleOpResult(res, result);
      });

      app.post(
        `${basePath}/config/profiles/:profileId/activate`,
        jsonBody,
        (req: Request, res: Response) => {
          const auth = authorizeScope(req, res, scope, 'write');
          if (!auth.ok) return;
          const profileId = typeof req.params.profileId === 'string' ? req.params.profileId : '';
          const confirmProduction = Boolean(
            (req.body as { confirmProduction?: boolean } | undefined)?.confirmProduction
          );
          const result = activateProfile(
            scope,
            auth.projectId,
            auth.actorId,
            profileId,
            confirmProduction
          );
          handleOpResult(res, result);
        }
      );

      app.post(
        `${basePath}/config/history/:entryId/rollback`,
        jsonBody,
        (req: Request, res: Response) => {
          const auth = authorizeScope(req, res, scope, 'write');
          if (!auth.ok) return;
          const entryId = typeof req.params.entryId === 'string' ? req.params.entryId : '';
          const confirmProduction = Boolean(
            (req.body as { confirmProduction?: boolean } | undefined)?.confirmProduction
          );
          const result = rollbackHistoryEntry(
            scope,
            auth.projectId,
            auth.actorId,
            entryId,
            confirmProduction
          );
          handleOpResult(res, result);
        }
      );

      app.get(`${basePath}/config/export`, (req: Request, res: Response) => {
        const auth = authorizeScope(req, res, scope, 'read');
        if (!auth.ok) return;
        const scoped = getScopedState(scope, auth.projectId);
        const profileId =
          typeof req.query.profileId === 'string' && req.query.profileId.trim()
            ? req.query.profileId.trim()
            : scoped.activeProfileId;
        const vars = buildCombinedVariables(scope, auth.projectId, profileId);
        const payload = buildSafeConfigExportPayload({
          scope,
          projectId: auth.projectId,
          profileId,
          variables: vars,
        });
        sendNoStore(res, payload);
      });

      app.post(`${basePath}/config/import/preview`, jsonBody, (req: Request, res: Response) => {
        const auth = authorizeScope(req, res, scope, 'write');
        if (!auth.ok) return;
        const body = (req.body ?? {}) as { payload?: unknown; profileId?: string };
        const scoped = getScopedState(scope, auth.projectId);
        const profileId = body.profileId?.trim() || scoped.activeProfileId;
        const existing = scoped.variablesByProfile[profileId] ?? [];
        const preview = previewConfigImportPayload(body.payload, existing, scope);
        sendNoStore(res, preview);
      });

      app.post(`${basePath}/config/import`, jsonBody, (req: Request, res: Response) => {
        const auth = authorizeScope(req, res, scope, 'write');
        if (!auth.ok) return;
        const body = (req.body ?? {}) as {
          payload?: unknown;
          profileId?: string;
          confirmProduction?: boolean;
        };
        const result = commitImport(
          scope,
          auth.projectId,
          auth.actorId,
          body.payload,
          body.profileId,
          body.confirmProduction
        );
        handleOpResult(res, result);
      });

      app.post(`${basePath}/config/extensions`, jsonBody, (req: Request, res: Response) => {
        const auth = authorizeScope(req, res, scope, 'write');
        if (!auth.ok) return;
        const result = registerExtension(
          scope,
          auth.projectId,
          (req.body ?? {}) as ExtensionConfigDeclaration
        );
        handleOpResult(res, result, 201);
      });

      registeredRoutes.push(
        `GET ${basePath}/config`,
        `POST ${basePath}/config/variables`,
        `PATCH ${basePath}/config/variables/:varId`,
        `DELETE ${basePath}/config/variables/:varId`,
        `POST ${basePath}/config/variables/:varId/duplicate`,
        `POST ${basePath}/config/profiles`,
        `GET ${basePath}/config/profiles/compare`,
        `POST ${basePath}/config/profiles/copy`,
        `PATCH ${basePath}/config/profiles/:profileId`,
        `DELETE ${basePath}/config/profiles/:profileId`,
        `POST ${basePath}/config/profiles/:profileId/activate`,
        `POST ${basePath}/config/history/:entryId/rollback`,
        `GET ${basePath}/config/export`,
        `POST ${basePath}/config/import/preview`,
        `POST ${basePath}/config/import`,
        `POST ${basePath}/config/extensions`
      );
    };

    mountScopePlatformRoutes('/api/studio/settings', 'studio');
    mountScopePlatformRoutes('/api/studio/projects/:id/settings', 'project');

    return registeredRoutes;
  };

  return {
    getEffectiveStudioVar,
    getEffectiveProjectVar,
    getStudioInventory,
    getProjectInventory,
    updateStudioVars,
    updateProjectVars,
    getConfigSnapshot,
    purgeProjectData,
    getPersistenceMode: () => (persistencePath ? 'disk-json' : 'memory'),
    mountRoutes,
  };
}

let activeRuntimeEnvService: RuntimeEnvConfigService | null = null;

/** Registers the active server-wide config service so lower-level adapters can read effective non-secret values. */
export function setActiveRuntimeEnvService(service: RuntimeEnvConfigService | null): void {
  activeRuntimeEnvService = service;
}

export function getActiveRuntimeEnvService(): RuntimeEnvConfigService | null {
  return activeRuntimeEnvService;
}

export function resolveEffectiveStudioVar(
  name: string,
  env: NodeJS.ProcessEnv = process.env
): string | undefined {
  const fromEnv = env[name]?.trim();
  if (fromEnv) return fromEnv;
  if (env === process.env && activeRuntimeEnvService) {
    return activeRuntimeEnvService.getEffectiveStudioVar(name);
  }
  return undefined;
}

export function resolveEffectiveProjectVar(
  projectId: string | undefined,
  name: string,
  env: NodeJS.ProcessEnv = process.env
): string | undefined {
  const fromEnv = env[name]?.trim();
  if (fromEnv) return fromEnv;
  if (env === process.env && activeRuntimeEnvService) {
    return activeRuntimeEnvService.getEffectiveProjectVar(projectId, name);
  }
  return undefined;
}
