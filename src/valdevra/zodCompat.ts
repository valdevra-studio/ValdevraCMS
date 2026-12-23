/**
 * Valdevra Schema Zod Compatibility Bridge — Zero-dependency native replacement for `zod`.
 * Built directly on Valdevra.Schema (`src/valdevra/validator.ts`).
 *
 * Instances satisfy `ValdevraNativeSchemaLike` (`_type`, `safeParse`, `parse`, `toJsonSchema`)
 * while also exposing Zod-compatible `error.issues` and `error.message` on failed parses.
 */
import {
  v,
  ValdevraValidationError,
  type ArraySchema,
  type BooleanSchema,
  type EnumSchema,
  type JsonSchemaNode,
  type NumberSchema,
  type ObjectSchema,
  type Schema,
  type StringSchema,
  type ValidationIssue,
} from './validator.ts';

export interface ZodCompatIssue {
  path: Array<string | number>;
  message: string;
  code: string;
}

export class ZodError extends Error {
  public readonly issues: ZodCompatIssue[];
  constructor(issues: ZodCompatIssue[]) {
    const summary = issues.map((i) => `${i.path.join('.') || 'root'}: ${i.message}`).join('; ');
    super(summary || 'Validation failed');
    this.name = 'ZodError';
    this.issues = issues;
  }
}

export type ZodCompatSafeParseResult<T> =
  | { success: true; data: T }
  | { success: false; error: ZodError; errors: ValidationIssue[] };

function toCompatIssues(errors: ValidationIssue[]): ZodCompatIssue[] {
  return errors.map((e) => ({
    path: e.path && e.path !== 'root' ? e.path.split('.').filter(Boolean) : [],
    message: e.message,
    code: e.code,
  }));
}

function wrapResult<T>(
  raw: { success: true; data: T } | { success: false; errors: ValidationIssue[] }
): ZodCompatSafeParseResult<T> {
  if (raw.success) return { success: true, data: raw.data };
  return {
    success: false,
    error: new ZodError(toCompatIssues(raw.errors)),
    errors: raw.errors,
  };
}

/** Base class for all Valdevra Zod-compatible schemas backed by `validator.ts`. */
export class ZodType<TOutput = unknown> {
  readonly _output!: TOutput;
  readonly _type: string;
  readonly description?: string;
  /** @internal */
  readonly __inner: Schema<TOutput>;

  constructor(inner: Schema<TOutput>, description?: string) {
    this.__inner = inner;
    this._type = inner._type;
    this.description = description ?? inner.description;
  }

  get ['~standard'](): Schema<TOutput>['~standard'] {
    return this.__inner['~standard'];
  }

  safeParse(input: unknown, path = ''): ZodCompatSafeParseResult<TOutput> {
    return wrapResult(this.__inner.safeParse(input, path));
  }

  async safeParseAsync(input: unknown, path = ''): Promise<ZodCompatSafeParseResult<TOutput>> {
    return wrapResult(await this.__inner.safeParseAsync(input, path));
  }

  parse(input: unknown): TOutput {
    try {
      return this.__inner.parse(input);
    } catch (err) {
      if (err instanceof ValdevraValidationError) {
        throw new ZodError(toCompatIssues(err.issues));
      }
      throw err;
    }
  }

  async parseAsync(input: unknown): Promise<TOutput> {
    try {
      return await this.__inner.parseAsync(input);
    } catch (err) {
      if (err instanceof ValdevraValidationError) {
        throw new ZodError(toCompatIssues(err.issues));
      }
      throw err;
    }
  }

  toJsonSchema(): JsonSchemaNode {
    const base = this.__inner.toJsonSchema();
    return this.description ? { ...base, description: this.description } : base;
  }

  optional(): ZodOptional<this> {
    return new ZodOptional(this);
  }

  nullable(): ZodNullable<this> {
    return new ZodNullable(this);
  }

  default(fallback: TOutput | (() => TOutput)): ZodDefault<this> {
    return new ZodDefault(this, fallback);
  }

  describe(text: string): this {
    const next = Object.create(Object.getPrototypeOf(this)) as this;
    Object.assign(next, this);
    (next as { __inner: Schema<TOutput> }).__inner = this.__inner.describe(text);
    (next as { description?: string }).description = text;
    return next;
  }

  refine(
    predicate: (val: TOutput) => boolean,
    messageOrOpts?: string | { message?: string }
  ): ZodType<TOutput> {
    const msg =
      typeof messageOrOpts === 'string'
        ? messageOrOpts
        : messageOrOpts?.message;
    return new ZodType(this.__inner.refine(predicate, msg), this.description);
  }

  superRefine(fn: Parameters<Schema<TOutput>['superRefine']>[0]): ZodType<TOutput> {
    return new ZodType(this.__inner.superRefine(fn), this.description);
  }

  transform<U>(fn: (val: TOutput) => U): ZodType<U> {
    return new ZodType(this.__inner.transform(fn), this.description);
  }

  catch(fallback: TOutput | (() => TOutput)): ZodType<TOutput> {
    const inner = this.__inner;
    const caught: Schema<TOutput> = {
      ...inner,
      _type: inner._type,
      description: inner.description,
      '~standard': inner['~standard'],
      safeParse: (input: unknown, path = '') => {
        const res = inner.safeParse(input, path);
        if (res.success) return res;
        return {
          success: true,
          data: typeof fallback === 'function' ? (fallback as () => TOutput)() : fallback,
        };
      },
      safeParseAsync: async (input: unknown, path = '') => {
        const res = await inner.safeParseAsync(input, path);
        if (res.success) return res;
        return {
          success: true,
          data: typeof fallback === 'function' ? (fallback as () => TOutput)() : fallback,
        };
      },
      parse: (input: unknown) => {
        const res = inner.safeParse(input, '');
        if (res.success) return res.data;
        return typeof fallback === 'function' ? (fallback as () => TOutput)() : fallback;
      },
      parseAsync: async (input: unknown) => {
        const res = await inner.safeParseAsync(input, '');
        if (res.success) return res.data;
        return typeof fallback === 'function' ? (fallback as () => TOutput)() : fallback;
      },
      optional: () => inner.optional(),
      nullable: () => inner.nullable(),
      default: (f) => inner.default(f),
      describe: (t) => inner.describe(t),
      transform: (fn) => inner.transform(fn),
      refine: (p, m, c) => inner.refine(p, m, c),
      refineAsync: (p, m, c) => inner.refineAsync(p, m, c),
      superRefine: (fn) => inner.superRefine(fn),
      toJsonSchema: () => inner.toJsonSchema(),
    };
    return new ZodType(caught, this.description);
  }
}

export type ZodTypeAny = ZodType<any>;
export type ZodRawShape = Record<string, ZodTypeAny>;

type OptionalKeys<S extends ZodRawShape> = {
  [K in keyof S]: undefined extends S[K]['_output'] ? K : never;
}[keyof S];
type RequiredKeys<S extends ZodRawShape> = Exclude<keyof S, OptionalKeys<S>>;
type InferShape<S extends ZodRawShape> = {
  [K in RequiredKeys<S>]: S[K]['_output'];
} & {
  [K in OptionalKeys<S>]?: S[K]['_output'];
};

export class ZodOptional<T extends ZodTypeAny> extends ZodType<T['_output'] | undefined> {
  readonly innerType: T;
  constructor(inner: T) {
    super(inner.__inner.optional() as Schema<T['_output'] | undefined>, inner.description);
    this.innerType = inner;
  }
  unwrap(): T {
    return this.innerType;
  }
}

export class ZodNullable<T extends ZodTypeAny> extends ZodType<T['_output'] | null> {
  readonly innerType: T;
  constructor(inner: T) {
    super(inner.__inner.nullable() as Schema<T['_output'] | null>, inner.description);
    this.innerType = inner;
  }
  unwrap(): T {
    return this.innerType;
  }
}

export class ZodDefault<T extends ZodTypeAny> extends ZodType<Exclude<T['_output'], undefined>> {
  readonly innerType: T;
  constructor(inner: T, fallback: T['_output'] | (() => T['_output'])) {
    super(inner.__inner.default(fallback) as Schema<Exclude<T['_output'], undefined>>, inner.description);
    this.innerType = inner;
  }
  removeDefault(): T {
    return this.innerType;
  }
}

export class ZodString extends ZodType<string> {
  declare readonly __inner: StringSchema;
  constructor(inner: StringSchema = v.string(), description?: string) {
    super(inner, description);
  }
  trim(): ZodString {
    return new ZodString(this.__inner.trim(), this.description);
  }
  toLowerCase(): ZodString {
    return new ZodString(this.__inner.toLowerCase(), this.description);
  }
  toUpperCase(): ZodString {
    return new ZodString(this.__inner.toUpperCase(), this.description);
  }
  min(len: number, message?: string): ZodString {
    return new ZodString(this.__inner.min(len, message), this.description);
  }
  max(len: number, message?: string): ZodString {
    return new ZodString(this.__inner.max(len, message), this.description);
  }
  email(message?: string): ZodString {
    return new ZodString(this.__inner.email(message), this.description);
  }
  url(message?: string): ZodString {
    return new ZodString(this.__inner.url(message), this.description);
  }
  regex(pattern: RegExp, message?: string): ZodString {
    return new ZodString(this.__inner.regex(pattern, message), this.description);
  }
}

export class ZodNumber extends ZodType<number> {
  declare readonly __inner: NumberSchema;
  constructor(inner: NumberSchema = v.number(), description?: string) {
    super(inner, description);
  }
  min(val: number, message?: string): ZodNumber {
    return new ZodNumber(this.__inner.min(val, message), this.description);
  }
  max(val: number, message?: string): ZodNumber {
    return new ZodNumber(this.__inner.max(val, message), this.description);
  }
  int(message?: string): ZodNumber {
    return new ZodNumber(this.__inner.int(message), this.description);
  }
  positive(message?: string): ZodNumber {
    return new ZodNumber(this.__inner.positive(message), this.description);
  }
  nonnegative(message?: string): ZodNumber {
    return new ZodNumber(this.__inner.nonnegative(message), this.description);
  }
}

export class ZodBoolean extends ZodType<boolean> {
  declare readonly __inner: BooleanSchema;
  constructor(inner: BooleanSchema = v.boolean(), description?: string) {
    super(inner, description);
  }
}

export class ZodEnum<T extends readonly [string, ...string[]]> extends ZodType<T[number]> {
  readonly options: T;
  declare readonly __inner: EnumSchema<T>;
  constructor(values: T, description?: string) {
    super(v.enum(values), description);
    this.options = values;
  }
}

export class ZodArray<T extends ZodTypeAny> extends ZodType<Array<T['_output']>> {
  readonly element: T;
  declare readonly __inner: ArraySchema<T['_output']>;
  constructor(element: T, inner?: ArraySchema<T['_output']>, description?: string) {
    super(inner ?? v.array(element.__inner), description);
    this.element = element;
  }
  min(count: number, message?: string): ZodArray<T> {
    return new ZodArray(this.element, this.__inner.min(count, message), this.description);
  }
  max(count: number, message?: string): ZodArray<T> {
    return new ZodArray(this.element, this.__inner.max(count, message), this.description);
  }
}

function toInnerShape<S extends ZodRawShape>(shape: S): Record<string, Schema<unknown>> {
  const out: Record<string, Schema<unknown>> = {};
  for (const [k, field] of Object.entries(shape)) {
    out[k] = field.__inner;
  }
  return out;
}

export class ZodObject<S extends ZodRawShape = ZodRawShape> extends ZodType<InferShape<S>> {
  readonly shape: S;
  private readonly __objInner: ObjectSchema<Record<string, Schema<unknown>>>;

  constructor(
    shape: S,
    inner?: ObjectSchema<Record<string, Schema<unknown>>>,
    description?: string
  ) {
    const built = inner ?? (v.object(toInnerShape(shape)) as ObjectSchema<Record<string, Schema<unknown>>>);
    super(built as unknown as Schema<InferShape<S>>, description);
    this.shape = shape;
    this.__objInner = built;
  }

  extend<E extends ZodRawShape>(extra: E): ZodObject<Omit<S, keyof E> & E> {
    const nextShape = { ...this.shape, ...extra } as Omit<S, keyof E> & E;
    return new ZodObject(nextShape, undefined, this.description);
  }

  merge<E extends ZodRawShape>(other: ZodObject<E>): ZodObject<Omit<S, keyof E> & E> {
    return this.extend(other.shape);
  }

  partial(): ZodObject<{ [K in keyof S]: ZodOptional<S[K]> }> {
    const nextShape = {} as { [K in keyof S]: ZodOptional<S[K]> };
    for (const key of Object.keys(this.shape) as Array<keyof S>) {
      nextShape[key] = this.shape[key].optional();
    }
    return new ZodObject(nextShape, undefined, this.description);
  }

  pick<K extends keyof S>(mask: Partial<Record<K, true>>): ZodObject<Pick<S, K>> {
    const nextShape = {} as Pick<S, K>;
    for (const key of Object.keys(mask) as K[]) {
      if (mask[key] && key in this.shape) nextShape[key] = this.shape[key];
    }
    return new ZodObject(nextShape, undefined, this.description);
  }

  omit<K extends keyof S>(mask: Partial<Record<K, true>>): ZodObject<Omit<S, K>> {
    const nextShape = { ...this.shape } as Record<string, ZodTypeAny>;
    for (const key of Object.keys(mask)) {
      if (mask[key as K]) delete nextShape[key];
    }
    return new ZodObject(nextShape as Omit<S, K>, undefined, this.description);
  }

  passthrough(): ZodObject<S> {
    return new ZodObject(this.shape, this.__objInner.passthrough(), this.description);
  }

  strict(): ZodObject<S> {
    return new ZodObject(this.shape, this.__objInner.strict(), this.description);
  }
}

export class ZodLiteral<T extends string | number | boolean> extends ZodType<T> {
  readonly value: T;
  constructor(val: T) {
    super(v.literal(val));
    this.value = val;
  }
}

export class ZodUnknown extends ZodType<unknown> {
  constructor() {
    super(v.unknown());
  }
}

export class ZodRecord<V extends ZodTypeAny = ZodTypeAny> extends ZodType<Record<string, V['_output']>> {
  readonly keySchema?: ZodTypeAny;
  readonly valueSchema: V;
  constructor(valueSchema: V, keySchema?: ZodTypeAny) {
    super(
      v.record(
        valueSchema.__inner,
        keySchema?.__inner as Schema<string> | undefined
      ) as Schema<Record<string, V['_output']>>
    );
    this.keySchema = keySchema;
    this.valueSchema = valueSchema;
  }
}

export class ZodUnion<T extends readonly [ZodTypeAny, ...ZodTypeAny[]]> extends ZodType<T[number]['_output']> {
  readonly options: T;
  constructor(options: T) {
    super(v.union(options.map((o) => o.__inner)) as Schema<T[number]['_output']>);
    this.options = options;
  }
}

export const z = {
  string: () => new ZodString(),
  number: () => new ZodNumber(),
  boolean: () => new ZodBoolean(),
  unknown: () => new ZodUnknown(),
  literal: <T extends string | number | boolean>(val: T) => new ZodLiteral(val),
  enum: <const T extends readonly [string, ...string[]]>(values: T) => new ZodEnum(values),
  array: <T extends ZodTypeAny>(schema: T) => new ZodArray(schema),
  object: <S extends ZodRawShape>(shape: S) => new ZodObject(shape),
  record: <V extends ZodTypeAny>(keyOrValue: ZodTypeAny, maybeValue?: V) =>
    maybeValue !== undefined
      ? new ZodRecord(maybeValue, keyOrValue)
      : new ZodRecord(keyOrValue as V),
  union: <const T extends readonly [ZodTypeAny, ...ZodTypeAny[]]>(options: T) => new ZodUnion(options),
  ZodType,
  ZodObject,
  ZodOptional,
  ZodDefault,
  ZodNullable,
  ZodBoolean,
  ZodNumber,
  ZodString,
  ZodEnum,
  ZodArray,
  ZodLiteral,
  ZodUnknown,
  ZodRecord,
  ZodUnion,
  ZodError,
};

// eslint-disable-next-line @typescript-eslint/no-namespace
export namespace z {
  export type infer<T extends ZodTypeAny> = T['_output'];
  export type ZodType<TOutput = unknown> = import('./zodCompat.ts').ZodType<TOutput>;
  export type ZodTypeAny = import('./zodCompat.ts').ZodTypeAny;
  export type ZodObject<S extends ZodRawShape = ZodRawShape> = import('./zodCompat.ts').ZodObject<S>;
  export type ZodOptional<T extends ZodTypeAny> = import('./zodCompat.ts').ZodOptional<T>;
  export type ZodDefault<T extends ZodTypeAny> = import('./zodCompat.ts').ZodDefault<T>;
  export type ZodNullable<T extends ZodTypeAny> = import('./zodCompat.ts').ZodNullable<T>;
  export type ZodBoolean = import('./zodCompat.ts').ZodBoolean;
  export type ZodNumber = import('./zodCompat.ts').ZodNumber;
  export type ZodString = import('./zodCompat.ts').ZodString;
  export type ZodEnum<T extends readonly [string, ...string[]]> = import('./zodCompat.ts').ZodEnum<T>;
  export type ZodArray<T extends ZodTypeAny> = import('./zodCompat.ts').ZodArray<T>;
}

export default z;
