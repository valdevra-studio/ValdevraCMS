/**
 * Structural contract matching external Zod v3/v4 schemas without requiring a `zod` import in SDK.
 */
export interface ValdevraExternalZodLike<T = unknown> {
  readonly description?: string;
  readonly _output?: T;
  safeParse(input: unknown): unknown;
  parse(input: unknown): T;
}

/**
 * Normalized issue shape compatible with Zod and native Valdevra Schema validation errors.
 */
export interface ValdevraSchemaIssue {
  path: Array<string | number>;
  message: string;
  code?: string;
}

/**
 * Normalized safeParse outcome used across SDK, kernel, compliance checks, and SchemaForm.
 */
export type ValdevraSchemaSafeParseResult<T> =
  | { success: true; data: T }
  | { success: false; error: { message: string; issues: ValdevraSchemaIssue[] } };

/**
 * Structural contract matching native Valdevra Schema objects (`src/valdevra/validator.ts`
 * and `@valdevra/core` `v.*` schemas) without forcing a circular runtime import inside SDK.
 */
export interface ValdevraJsonSchemaLike {
  type?: string;
  format?: string;
  enum?: readonly unknown[];
  const?: unknown;
  default?: unknown;
  description?: string;
  optional?: boolean;
  nullable?: boolean;
  properties?: Record<string, ValdevraJsonSchemaLike>;
  required?: string[];
}

export interface ValdevraNativeSchemaLike<T = unknown> {
  readonly _type: string;
  readonly description?: string;
  safeParse(
    input: unknown,
    path?: string
  ):
    | { success: true; data: T }
    | { success: false; errors: Array<{ path: string; message: string; code: string }> };
  parse(input: unknown): T;
  toJsonSchema(): ValdevraJsonSchemaLike;
}

/**
 * Unified settings schema type accepting either a native Valdevra Schema or an external Zod schema.
 */
export type ValdevraSettingsSchema<T = unknown> =
  | ValdevraNativeSchemaLike<T>
  | ValdevraExternalZodLike<T>;

/**
 * Infers the validated output type of either a native Valdevra Schema or an external Zod schema.
 */
export type InferValdevraSettings<T> =
  T extends ValdevraNativeSchemaLike<infer U>
    ? U
    : T extends { readonly _output: infer O }
      ? O
      : T extends { parse(input: unknown): infer P }
        ? P
        : unknown;

/**
 * Type guard distinguishing native Valdevra Schemas from Zod schemas.
 */
export function isNativeValdevraSchema(schema: unknown): schema is ValdevraNativeSchemaLike<unknown> {
  return (
    typeof schema === 'object' &&
    schema !== null &&
    typeof (schema as { safeParse?: unknown }).safeParse === 'function' &&
    typeof (schema as { toJsonSchema?: unknown }).toJsonSchema === 'function' &&
    typeof (schema as { _type?: unknown })._type === 'string' &&
    !('_zod' in schema) &&
    !('_def' in schema)
  );
}

/**
 * Validates `input` against either a Zod schema or a native Valdevra Schema,
 * returning a single normalized result format.
 */
export function safeParseSettingsSchema<T = unknown>(
  schema: ValdevraSettingsSchema<T>,
  input: unknown
): ValdevraSchemaSafeParseResult<T> {
  const raw = (schema as { safeParse: (val: unknown) => Record<string, unknown> }).safeParse(input);
  if (raw && raw.success === true) {
    return { success: true, data: raw.data as T };
  }

  // Native Valdevra Schema failure shape: { success: false, errors: [{ path, message, code }] }
  if (raw && Array.isArray(raw.errors)) {
    const issues: ValdevraSchemaIssue[] = raw.errors.map((entry) => {
      const rec = entry as { path?: string; message?: string; code?: string };
      const pathStr = typeof rec.path === 'string' ? rec.path : '';
      const path =
        pathStr && pathStr !== 'root'
          ? pathStr.split('.').filter(Boolean)
          : [];
      return {
        path,
        message: typeof rec.message === 'string' ? rec.message : 'Validation failed',
        ...(typeof rec.code === 'string' ? { code: rec.code } : {}),
      };
    });
    const summary = issues.map((i) => `${i.path.join('.') || 'root'}: ${i.message}`).join('; ');
    return {
      success: false,
      error: {
        message: summary || 'Validation failed',
        issues,
      },
    };
  }

  // Zod failure shape: { success: false, error: { message, issues } }
  const zodErr = (raw?.error ?? {}) as {
    message?: string;
    issues?: Array<{ path?: Array<string | number>; message?: string; code?: string }>;
  };
  const issues: ValdevraSchemaIssue[] = Array.isArray(zodErr.issues)
    ? zodErr.issues.map((issue) => ({
        path: Array.isArray(issue.path) ? issue.path : [],
        message: typeof issue.message === 'string' ? issue.message : 'Validation failed',
        ...(typeof issue.code === 'string' ? { code: issue.code } : {}),
      }))
    : [{ path: [], message: typeof zodErr.message === 'string' ? zodErr.message : 'Validation failed' }];
  const summary =
    typeof zodErr.message === 'string' && zodErr.message.trim().length > 0
      ? zodErr.message
      : issues.map((i) => `${i.path.join('.') || 'root'}: ${i.message}`).join('; ');

  return {
    success: false,
    error: {
      message: summary || 'Validation failed',
      issues,
    },
  };
}
