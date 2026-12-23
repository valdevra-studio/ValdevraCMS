/**
 * Valdevra Variants — Native typed component variant engine.
 * Integrates with Valdevra Classes (`cx`) and Valdevra Styles (`mergeClasses`).
 * Native replacement for `class-variance-authority`.
 */
import { cx, type ClassValue } from './classes.ts';
import { mergeClasses } from './twStyles.ts';

export type VariantValueMap = Record<string, ClassValue>;
export type VariantsSchema = Record<string, VariantValueMap>;

type NormalizeBooleanKey<K> = K extends 'true' | 'false' ? boolean : K;

export type VariantSelection<S extends VariantsSchema> = {
  [K in keyof S]?: NormalizeBooleanKey<keyof S[K]> | null | undefined;
};

export interface CompoundVariantRule<S extends VariantsSchema> {
  variants?: {
    [K in keyof S]?: NormalizeBooleanKey<keyof S[K]> | ReadonlyArray<NormalizeBooleanKey<keyof S[K]>>;
  };
  class?: ClassValue;
  className?: ClassValue;
}

export interface VariantConfig<S extends VariantsSchema = VariantsSchema> {
  variants?: S;
  defaultVariants?: VariantSelection<S>;
  compoundVariants?: ReadonlyArray<CompoundVariantRule<S>>;
  /** When true, throws on unknown variant keys/values in development. */
  strict?: boolean;
  /** Optional variant group name used by UI Studio / Design System Studio. */
  name?: string;
}

export interface VariantMeta<S extends VariantsSchema = VariantsSchema> {
  name: string;
  base: string;
  dimensions: Array<{
    key: string;
    options: string[];
    defaultValue: string | boolean | null;
  }>;
  compoundCount: number;
  config: VariantConfig<S>;
}

export type VariantProps<T> = T extends (props?: infer P) => string
  ? Omit<NonNullable<P>, 'class' | 'className'>
  : never;

export interface VariantBuilder<S extends VariantsSchema = VariantsSchema> {
  (props?: VariantSelection<S> & { class?: ClassValue; className?: ClassValue }): string;
  readonly meta: VariantMeta<S>;
  getClassMap(): Record<string, Record<string, string>>;
}

function keyFromValue(value: unknown): string {
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  return String(value);
}

function matchesCompoundValue(expected: unknown, actual: unknown): boolean {
  if (Array.isArray(expected)) {
    return expected.some((item) => keyFromValue(item) === keyFromValue(actual));
  }
  return keyFromValue(expected) === keyFromValue(actual);
}

/**
 * Create a typed component variant builder integrated with Valdevra Classes & Styles.
 */
export function createVariants<S extends VariantsSchema = VariantsSchema>(
  base: ClassValue = '',
  config: VariantConfig<S> = {}
): VariantBuilder<S> {
  const { variants = {} as S, defaultVariants = {} as VariantSelection<S>, compoundVariants = [], strict = false, name = 'component' } = config;

  const builder = ((props?: VariantSelection<S> & { class?: ClassValue; className?: ClassValue }) => {
    const resolved: Record<string, unknown> = {};
    const variantClasses: ClassValue[] = [base];

    for (const dimKey of Object.keys(variants)) {
      const dimMap = variants[dimKey]!;
      const propVal = props ? (props as Record<string, unknown>)[dimKey] : undefined;
      const defaultVal = (defaultVariants as Record<string, unknown>)[dimKey];
      const finalVal = propVal === undefined ? defaultVal : propVal;
      resolved[dimKey] = finalVal;

      if (finalVal === null || finalVal === undefined) continue;

      const lookupKey = keyFromValue(finalVal);
      if (Object.prototype.hasOwnProperty.call(dimMap, lookupKey)) {
        variantClasses.push(dimMap[lookupKey]);
      } else if (strict) {
        throw new Error(
          `[Valdevra Variants] Invalid value "${lookupKey}" for variant "${dimKey}" in "${name}". Allowed: ${Object.keys(dimMap).join(', ')}`
        );
      }
    }

    if (strict && props) {
      for (const propKey of Object.keys(props)) {
        if (propKey === 'class' || propKey === 'className') continue;
        if (!Object.prototype.hasOwnProperty.call(variants, propKey)) {
          throw new Error(
            `[Valdevra Variants] Unknown variant dimension "${propKey}" in "${name}". Allowed: ${Object.keys(variants).join(', ')}`
          );
        }
      }
    }

    for (let i = 0; i < compoundVariants.length; i += 1) {
      const rule = compoundVariants[i]!;
      const conditions = rule.variants ?? (rule as Record<string, unknown>);
      const match = Object.keys(conditions).every((key) => {
        if (key === 'class' || key === 'className' || key === 'variants') return true;
        return matchesCompoundValue((conditions as Record<string, unknown>)[key], resolved[key]);
      });
      if (match) {
        variantClasses.push(rule.class, rule.className);
      }
    }

    variantClasses.push(props?.class, props?.className);
    return mergeClasses(cx(...variantClasses));
  }) as VariantBuilder<S>;

  const meta: VariantMeta<S> = {
    name,
    base: cx(base),
    dimensions: Object.keys(variants).map((key) => ({
      key,
      options: Object.keys(variants[key]!),
      defaultValue: ((defaultVariants as Record<string, unknown>)[key] as string | boolean | undefined) ?? null,
    })),
    compoundCount: compoundVariants.length,
    config,
  };

  Object.defineProperty(builder, 'meta', {
    value: Object.freeze(meta),
    enumerable: true,
    writable: false,
  });

  builder.getClassMap = () => {
    const out: Record<string, Record<string, string>> = {};
    for (const key of Object.keys(variants)) {
      const dim: Record<string, string> = {};
      for (const opt of Object.keys(variants[key]!)) {
        dim[opt] = cx(variants[key]![opt]);
      }
      out[key] = dim;
    }
    return out;
  };

  return builder;
}

/** Extend an existing variant builder with additional base classes, dimensions, or overrides. */
export function extendVariants<
  SBase extends VariantsSchema,
  SExtra extends VariantsSchema = VariantsSchema
>(
  parent: VariantBuilder<SBase>,
  extraBase: ClassValue,
  extraConfig: VariantConfig<SExtra> = {}
): VariantBuilder<SBase & SExtra> {
  const mergedVariants: Record<string, VariantValueMap> = {};
  const parentVariants = parent.meta.config.variants ?? ({} as SBase);
  const childVariants = extraConfig.variants ?? ({} as SExtra);

  for (const key of new Set([...Object.keys(parentVariants), ...Object.keys(childVariants)])) {
    mergedVariants[key] = {
      ...(parentVariants[key] ?? {}),
      ...(childVariants[key] ?? {}),
    };
  }

  return createVariants<SBase & SExtra>(cx(parent.meta.base, extraBase), {
    name: extraConfig.name ?? `${parent.meta.name}:extended`,
    variants: mergedVariants as SBase & SExtra,
    defaultVariants: {
      ...(parent.meta.config.defaultVariants ?? {}),
      ...(extraConfig.defaultVariants ?? {}),
    } as VariantSelection<SBase & SExtra>,
    compoundVariants: [
      ...(parent.meta.config.compoundVariants ?? []),
      ...(extraConfig.compoundVariants ?? []),
    ] as ReadonlyArray<CompoundVariantRule<SBase & SExtra>>,
    strict: extraConfig.strict ?? parent.meta.config.strict,
  });
}

/** Compose multiple variant builders into a single merged class string. */
export function composeVariants(...builders: ReadonlyArray<() => string>): string {
  return mergeClasses(...builders.map((b) => b()));
}

export function getVariantMeta<S extends VariantsSchema>(
  builder: VariantBuilder<S>
): VariantMeta<S> {
  return builder.meta;
}

export const cva = createVariants;
