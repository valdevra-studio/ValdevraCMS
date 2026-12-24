/**
 * Isomorphic configuration contracts, validation, environment profiles,
 * profile diffing, plugin/theme declarations, and safe import/export helpers
 * for ValdevraCMS Studio and isolated Projects.
 *
 * Browser-safe: contains zero Node-only imports and never handles plaintext secrets.
 */

export type ConfigOwnershipScope = 'studio' | 'project' | 'plugin' | 'theme';

export type BuiltinEnvProfileId = 'development' | 'testing' | 'staging' | 'production';

export const BUILTIN_ENV_PROFILES: readonly BuiltinEnvProfileId[] = Object.freeze([
  'development',
  'testing',
  'staging',
  'production',
]);

export type ConfigVariableType =
  | 'string'
  | 'boolean'
  | 'number'
  | 'integer'
  | 'json'
  | 'url'
  | 'email'
  | 'secret'
  | 'api-key'
  | 'token'
  | 'database-url'
  | 'custom';

export const SENSITIVE_CONFIG_TYPES: ReadonlySet<ConfigVariableType> = new Set<ConfigVariableType>([
  'secret',
  'api-key',
  'token',
  'database-url',
]);

export const PREDEFINED_CONFIG_CATEGORIES = Object.freeze([
  'General',
  'Application',
  'Database',
  'Authentication',
  'Security',
  'API',
  'AI Providers',
  'Email',
  'Storage',
  'Payments',
  'Integrations',
  'Webhooks',
  'Deployment',
  'Monitoring',
  'Custom',
] as const);

export interface ConfigValidationRule {
  minLength?: number;
  maxLength?: number;
  min?: number;
  max?: number;
  pattern?: string;
  enumValues?: string[];
  allowPrivateNetwork?: boolean;
}

export interface ConfigVariableRecord {
  id: string;
  key: string;
  type: ConfigVariableType;
  scope: ConfigOwnershipScope;
  /** Project ID when scope is 'project', 'plugin' (project-scoped), or 'theme'. */
  projectId?: string;
  /** Plugin or theme identifier when scope is 'plugin' or 'theme'. */
  ownerId?: string;
  profileId: string;
  category: string;
  description: string;
  /** Plain non-secret value, or null when sensitive or unset. */
  value: string | null;
  defaultValue?: string | null;
  sensitive: boolean;
  required: boolean;
  enabled: boolean;
  validation?: ConfigValidationRule;
  version: number;
  createdAt: string;
  updatedAt: string;
  /** Read-only server indicator (populated by server for secret metadata). */
  configured?: boolean;
  /** Read-only source label populated by server. */
  source?: 'env' | 'dashboard' | 'default' | 'unset';
  readOnly?: boolean;
}

export interface ConfigProfileRecord {
  id: string;
  name: string;
  description?: string;
  isBuiltin: boolean;
  isProduction: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ConfigHistoryEntry {
  id: string;
  scope: ConfigOwnershipScope;
  projectId?: string;
  ownerId?: string;
  profileId: string;
  action:
    | 'variable:created'
    | 'variable:updated'
    | 'variable:deleted'
    | 'variable:duplicated'
    | 'variable:toggled'
    | 'profile:created'
    | 'profile:renamed'
    | 'profile:duplicated'
    | 'profile:deleted'
    | 'profile:activated'
    | 'profile:copied'
    | 'config:imported'
    | 'config:rollback';
  variableKey?: string;
  actorId: string;
  summary: string;
  previousVersion?: number;
  newVersion?: number;
  /** Non-secret snapshot metadata for safe rollback (never contains plaintext secrets). */
  rollbackSnapshot?: {
    key: string;
    type: ConfigVariableType;
    category: string;
    description: string;
    value: string | null;
    defaultValue?: string | null;
    required: boolean;
    enabled: boolean;
    version: number;
  } | null;
  timestamp: string;
}

export interface ConfigValidationIssue {
  variableKey: string;
  profileId: string;
  severity: 'error' | 'warning';
  code: string;
  message: string;
}

export interface ConfigValidationReport {
  valid: boolean;
  profileId: string;
  checkedCount: number;
  configuredSecrets: number;
  missingRequired: number;
  errorCount: number;
  warningCount: number;
  issues: ConfigValidationIssue[];
  checkedAt: string;
}

export interface ConfigProfileDiffEntry {
  key: string;
  status: 'added' | 'removed' | 'changed' | 'unchanged';
  type: ConfigVariableType;
  sensitive: boolean;
  leftValue: string | null;
  rightValue: string | null;
  leftEnabled?: boolean;
  rightEnabled?: boolean;
}

export interface ExtensionConfigVariableDecl {
  key: string;
  type: ConfigVariableType;
  required?: boolean;
  category?: string;
  description?: string;
  defaultValue?: string;
  validation?: ConfigValidationRule;
}

export interface ExtensionConfigDeclaration {
  id: string;
  name: string;
  scope: 'studio' | 'project' | 'plugin' | 'theme';
  variables: ExtensionConfigVariableDecl[];
}

export interface SafeConfigExportPayload {
  schemaVersion: 1;
  exportedAt: string;
  scope: ConfigOwnershipScope;
  projectId?: string;
  profileId: string;
  variables: Array<{
    key: string;
    type: ConfigVariableType;
    category: string;
    description: string;
    value: string | null;
    defaultValue?: string | null;
    required: boolean;
    enabled: boolean;
    validation?: ConfigValidationRule;
    sensitive: boolean;
  }>;
  secretReferences: Array<{
    key: string;
    type: ConfigVariableType;
    category: string;
    required: boolean;
    configured: boolean;
  }>;
}

export interface ConfigImportPreviewResult {
  valid: boolean;
  toCreate: string[];
  toUpdate: string[];
  unchanged: string[];
  skippedSecrets: string[];
  duplicates: string[];
  errors: string[];
}

const VALID_KEY_PATTERN = /^[A-Z][A-Z0-9_]{1,95}$/;
const VALID_PROFILE_ID_PATTERN = /^[a-z0-9][a-z0-9_-]{1,47}$/;
const SIMPLE_EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function isSensitiveConfigType(type: ConfigVariableType): boolean {
  return SENSITIVE_CONFIG_TYPES.has(type);
}

export function isValidConfigVarKey(key: string): boolean {
  if (typeof key !== 'string') return false;
  const trimmed = key.trim();
  if (!trimmed || FORBIDDEN_KEYS.has(trimmed.toLowerCase())) return false;
  return VALID_KEY_PATTERN.test(trimmed);
}

export function isValidProfileId(profileId: string): boolean {
  if (typeof profileId !== 'string') return false;
  const trimmed = profileId.trim();
  return Boolean(trimmed && !FORBIDDEN_KEYS.has(trimmed) && VALID_PROFILE_ID_PATTERN.test(trimmed));
}

export function normalizeProfileId(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

export function validateConfigVariableValue(input: {
  key: string;
  type: ConfigVariableType;
  value: string | null | undefined;
  required?: boolean;
  validation?: ConfigValidationRule;
}): { ok: true; normalizedValue: string | null } | { ok: false; code: string; error: string } {
  if (!isValidConfigVarKey(input.key)) {
    return {
      ok: false,
      code: 'INVALID_KEY',
      error: `Variable key "${input.key}" must be UPPER_SNAKE_CASE (2-96 characters).`,
    };
  }
  if (isSensitiveConfigType(input.type)) {
    if (typeof input.value === 'string' && input.value.trim().length > 0) {
      return {
        ok: false,
        code: 'SECRET_KEY_FORBIDDEN',
        error: `Sensitive variable "${input.key}" cannot store plaintext values via dashboard configuration.`,
      };
    }
    return { ok: true, normalizedValue: null };
  }

  const raw = typeof input.value === 'string' ? input.value.trim() : '';
  if (!raw) {
    if (input.required) {
      return {
        ok: false,
        code: 'REQUIRED_VALUE_MISSING',
        error: `Required variable "${input.key}" cannot be empty.`,
      };
    }
    return { ok: true, normalizedValue: null };
  }

  const maxLen = input.validation?.maxLength ?? 4096;
  if (raw.length > maxLen) {
    return {
      ok: false,
      code: 'VALUE_TOO_LONG',
      error: `Variable "${input.key}" exceeds maximum length (${maxLen}).`,
    };
  }
  if (input.validation?.minLength !== undefined && raw.length < input.validation.minLength) {
    return {
      ok: false,
      code: 'VALUE_TOO_SHORT',
      error: `Variable "${input.key}" must be at least ${input.validation.minLength} characters.`,
    };
  }

  if (input.validation?.enumValues && input.validation.enumValues.length > 0) {
    if (!input.validation.enumValues.includes(raw)) {
      return {
        ok: false,
        code: 'INVALID_ENUM_VALUE',
        error: `Variable "${input.key}" must match one of the allowed options.`,
      };
    }
  }

  switch (input.type) {
    case 'boolean': {
      const lower = raw.toLowerCase();
      if (lower !== 'true' && lower !== 'false') {
        return {
          ok: false,
          code: 'INVALID_BOOLEAN',
          error: `Variable "${input.key}" must be "true" or "false".`,
        };
      }
      return { ok: true, normalizedValue: lower };
    }
    case 'number':
    case 'integer': {
      const num = Number(raw);
      if (!Number.isFinite(num)) {
        return {
          ok: false,
          code: 'INVALID_NUMBER',
          error: `Variable "${input.key}" must be a valid number.`,
        };
      }
      if (input.type === 'integer' && !Number.isInteger(num)) {
        return {
          ok: false,
          code: 'INVALID_INTEGER',
          error: `Variable "${input.key}" must be a whole integer.`,
        };
      }
      if (input.validation?.min !== undefined && num < input.validation.min) {
        return {
          ok: false,
          code: 'NUMBER_TOO_SMALL',
          error: `Variable "${input.key}" must be >= ${input.validation.min}.`,
        };
      }
      if (input.validation?.max !== undefined && num > input.validation.max) {
        return {
          ok: false,
          code: 'NUMBER_TOO_LARGE',
          error: `Variable "${input.key}" must be <= ${input.validation.max}.`,
        };
      }
      return { ok: true, normalizedValue: String(num) };
    }
    case 'json': {
      try {
        const parsed = JSON.parse(raw) as unknown;
        return { ok: true, normalizedValue: JSON.stringify(parsed) };
      } catch {
        return {
          ok: false,
          code: 'INVALID_JSON',
          error: `Variable "${input.key}" must contain valid JSON.`,
        };
      }
    }
    case 'url': {
      let parsed: URL;
      try {
        parsed = new URL(raw);
      } catch {
        return {
          ok: false,
          code: 'INVALID_URL',
          error: `Variable "${input.key}" must be a valid http:// or https:// URL.`,
        };
      }
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return {
          ok: false,
          code: 'INVALID_URL_PROTOCOL',
          error: `Variable "${input.key}" must use http:// or https:// protocol.`,
        };
      }
      if (parsed.username || parsed.password) {
        return {
          ok: false,
          code: 'URL_CREDENTIALS_FORBIDDEN',
          error: `Variable "${input.key}" must not embed credentials inside the URL.`,
        };
      }
      return { ok: true, normalizedValue: parsed.toString().replace(/\/+$/, '') };
    }
    case 'email': {
      if (!SIMPLE_EMAIL_PATTERN.test(raw)) {
        return {
          ok: false,
          code: 'INVALID_EMAIL',
          error: `Variable "${input.key}" must be a valid email address.`,
        };
      }
      return { ok: true, normalizedValue: raw.toLowerCase() };
    }
    case 'string':
    case 'custom':
    default: {
      if (input.validation?.pattern) {
        try {
          const re = new RegExp(input.validation.pattern);
          if (!re.test(raw)) {
            return {
              ok: false,
              code: 'PATTERN_MISMATCH',
              error: `Variable "${input.key}" does not match the required format pattern.`,
            };
          }
        } catch {
          return {
            ok: false,
            code: 'INVALID_PATTERN',
            error: `Validation pattern for "${input.key}" is invalid.`,
          };
        }
      }
      return { ok: true, normalizedValue: raw };
    }
  }
}

export function validateExtensionConfigDeclaration(
  decl: ExtensionConfigDeclaration
): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!decl.id?.trim()) errors.push('Extension configuration id is required.');
  if (!decl.name?.trim()) errors.push('Extension configuration name is required.');
  if (!['studio', 'project', 'plugin', 'theme'].includes(decl.scope)) {
    errors.push(`Invalid configuration scope "${decl.scope}".`);
  }
  const seen = new Set<string>();
  for (const variable of decl.variables ?? []) {
    if (!isValidConfigVarKey(variable.key)) {
      errors.push(`Invalid variable key "${variable.key}".`);
      continue;
    }
    if (seen.has(variable.key)) {
      errors.push(`Duplicate declared variable key "${variable.key}".`);
    }
    seen.add(variable.key);
    if (decl.scope === 'theme' && isSensitiveConfigType(variable.type)) {
      errors.push(
        `Theme variable "${variable.key}" cannot declare sensitive credential type "${variable.type}".`
      );
    }
  }
  return { valid: errors.length === 0, errors };
}

export function validateConfigProfile(
  profileId: string,
  variables: ReadonlyArray<ConfigVariableRecord>
): ConfigValidationReport {
  const issues: ConfigValidationIssue[] = [];
  let configuredSecrets = 0;
  let missingRequired = 0;

  for (const item of variables) {
    if (!item.enabled) continue;
    if (item.sensitive) {
      if (item.configured) {
        configuredSecrets += 1;
      } else if (item.required) {
        missingRequired += 1;
        issues.push({
          variableKey: item.key,
          profileId,
          severity: 'error',
          code: 'MISSING_SECRET',
          message: `Required server secret "${item.key}" is not configured in the server environment.`,
        });
      } else {
        issues.push({
          variableKey: item.key,
          profileId,
          severity: 'warning',
          code: 'OPTIONAL_SECRET_UNSET',
          message: `Optional server secret "${item.key}" is not configured.`,
        });
      }
      continue;
    }

    const effective = item.value ?? item.defaultValue ?? null;
    if (!effective && item.required) {
      missingRequired += 1;
      issues.push({
        variableKey: item.key,
        profileId,
        severity: 'error',
        code: 'MISSING_REQUIRED_VALUE',
        message: `Required variable "${item.key}" is missing a value.`,
      });
      continue;
    }

    const checked = validateConfigVariableValue({
      key: item.key,
      type: item.type,
      value: effective,
      required: item.required,
      validation: item.validation,
    });
    if (!checked.ok) {
      issues.push({
        variableKey: item.key,
        profileId,
        severity: 'error',
        code: checked.code,
        message: checked.error,
      });
    }
  }

  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const warningCount = issues.filter((i) => i.severity === 'warning').length;
  return {
    valid: errorCount === 0,
    profileId,
    checkedCount: variables.length,
    configuredSecrets,
    missingRequired,
    errorCount,
    warningCount,
    issues,
    checkedAt: new Date().toISOString(),
  };
}

export function diffConfigProfiles(
  leftVars: ReadonlyArray<ConfigVariableRecord>,
  rightVars: ReadonlyArray<ConfigVariableRecord>
): ConfigProfileDiffEntry[] {
  const leftMap = new Map(leftVars.map((v) => [v.key, v]));
  const rightMap = new Map(rightVars.map((v) => [v.key, v]));
  const allKeys = Array.from(new Set([...leftMap.keys(), ...rightMap.keys()])).sort();

  const entries: ConfigProfileDiffEntry[] = [];
  for (const key of allKeys) {
    const left = leftMap.get(key);
    const right = rightMap.get(key);
    const sensitive = Boolean(left?.sensitive || right?.sensitive);
    const type = right?.type ?? left?.type ?? 'string';

    const leftDisplay = left
      ? left.sensitive
        ? left.configured
          ? '[CONFIGURED]'
          : '[MISSING]'
        : left.value
      : null;
    const rightDisplay = right
      ? right.sensitive
        ? right.configured
          ? '[CONFIGURED]'
          : '[MISSING]'
        : right.value
      : null;

    if (!left && right) {
      entries.push({
        key,
        status: 'added',
        type,
        sensitive,
        leftValue: null,
        rightValue: rightDisplay,
        rightEnabled: right.enabled,
      });
    } else if (left && !right) {
      entries.push({
        key,
        status: 'removed',
        type,
        sensitive,
        leftValue: leftDisplay,
        rightValue: null,
        leftEnabled: left.enabled,
      });
    } else if (left && right) {
      const changed =
        leftDisplay !== rightDisplay || left.enabled !== right.enabled || left.type !== right.type;
      entries.push({
        key,
        status: changed ? 'changed' : 'unchanged',
        type,
        sensitive,
        leftValue: leftDisplay,
        rightValue: rightDisplay,
        leftEnabled: left.enabled,
        rightEnabled: right.enabled,
      });
    }
  }
  return entries;
}

export function buildSafeConfigExportPayload(input: {
  scope: ConfigOwnershipScope;
  projectId?: string;
  profileId: string;
  variables: ReadonlyArray<ConfigVariableRecord>;
}): SafeConfigExportPayload {
  const nonSecret = input.variables
    .filter((v) => !v.sensitive)
    .map((v) => ({
      key: v.key,
      type: v.type,
      category: v.category,
      description: v.description,
      value: v.value,
      defaultValue: v.defaultValue ?? null,
      required: v.required,
      enabled: v.enabled,
      validation: v.validation,
      sensitive: false,
    }));

  const secretReferences = input.variables
    .filter((v) => v.sensitive)
    .map((v) => ({
      key: v.key,
      type: v.type,
      category: v.category,
      required: v.required,
      configured: Boolean(v.configured),
    }));

  return {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    scope: input.scope,
    ...(input.projectId ? { projectId: input.projectId } : {}),
    profileId: input.profileId,
    variables: nonSecret,
    secretReferences,
  };
}

export function previewConfigImportPayload(
  rawPayload: unknown,
  existingVars: ReadonlyArray<ConfigVariableRecord>,
  expectedScope: ConfigOwnershipScope
): ConfigImportPreviewResult {
  const errors: string[] = [];
  const toCreate: string[] = [];
  const toUpdate: string[] = [];
  const unchanged: string[] = [];
  const skippedSecrets: string[] = [];
  const duplicates: string[] = [];

  if (!rawPayload || typeof rawPayload !== 'object' || Array.isArray(rawPayload)) {
    return {
      valid: false,
      toCreate,
      toUpdate,
      unchanged,
      skippedSecrets,
      duplicates,
      errors: ['Import payload must be a JSON object.'],
    };
  }

  const obj = rawPayload as Partial<SafeConfigExportPayload>;
  if (obj.schemaVersion !== 1) {
    errors.push('Unsupported or missing schemaVersion (expected 1).');
  }
  if (obj.scope && obj.scope !== expectedScope) {
    errors.push(`Import scope "${obj.scope}" does not match target scope "${expectedScope}".`);
  }
  if (!Array.isArray(obj.variables)) {
    errors.push('Import payload must include a "variables" array.');
    return { valid: false, toCreate, toUpdate, unchanged, skippedSecrets, duplicates, errors };
  }

  const existingByKey = new Map(existingVars.map((v) => [v.key, v]));
  const seen = new Set<string>();

  for (const item of obj.variables) {
    if (!item || typeof item !== 'object') {
      errors.push('Invalid variable entry in import payload.');
      continue;
    }
    const key = typeof item.key === 'string' ? item.key.trim() : '';
    if (!isValidConfigVarKey(key)) {
      errors.push(`Invalid variable key "${key}" in import payload.`);
      continue;
    }
    if (seen.has(key)) {
      duplicates.push(key);
      errors.push(`Duplicate variable key "${key}" in import payload.`);
      continue;
    }
    seen.add(key);

    if (item.sensitive || isSensitiveConfigType(item.type)) {
      skippedSecrets.push(key);
      continue;
    }

    const validation = validateConfigVariableValue({
      key,
      type: item.type,
      value: item.value,
      required: item.required,
      validation: item.validation,
    });
    if (!validation.ok) {
      errors.push(validation.error);
      continue;
    }

    const existing = existingByKey.get(key);
    if (!existing) {
      toCreate.push(key);
    } else if (existing.sensitive) {
      skippedSecrets.push(key);
    } else if (
      existing.value !== validation.normalizedValue ||
      existing.enabled !== Boolean(item.enabled ?? true) ||
      existing.category !== (item.category || existing.category) ||
      existing.description !== (item.description ?? existing.description)
    ) {
      toUpdate.push(key);
    } else {
      unchanged.push(key);
    }
  }

  return {
    valid: errors.length === 0,
    toCreate,
    toUpdate,
    unchanged,
    skippedSecrets,
    duplicates,
    errors,
  };
}

export function resolveScopedConfigValue(
  variables: ReadonlyArray<ConfigVariableRecord>,
  key: string,
  options?: { allowSecret?: boolean }
): string | null {
  const match = variables.find((v) => v.key === key && v.enabled);
  if (!match) return null;
  if (match.sensitive && !options?.allowSecret) {
    throw new Error(`Access denied: "${key}" is a server-only secret.`);
  }
  if (match.sensitive) return null;
  return match.value ?? match.defaultValue ?? null;
}
