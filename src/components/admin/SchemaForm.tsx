import React, { useState } from 'react';
import { z } from '@/src/valdevra/zodCompat';
import {
  isNativeValdevraSchema,
  safeParseSettingsSchema,
  type ValdevraSettingsSchema,
} from '@cmsvaldevra/sdk';

interface SchemaFormProps {
  schema: ValdevraSettingsSchema;
  values: Record<string, unknown>;
  onSubmit: (nextValues: Record<string, unknown>) => Promise<void> | void;
  submitLabel?: string;
  disabled?: boolean;
}

export interface FieldDescriptor {
  key: string;
  label: string;
  description?: string;
  kind: 'boolean' | 'number' | 'enum' | 'color' | 'string';
  options?: string[];
}

function formatLabel(key: string): string {
  return key
    .replace(/([A-Z])/g, ' $1')
    .replace(/[_-]/g, ' ')
    .replace(/^\w/, (c) => c.toUpperCase())
    .trim();
}

const SPECIAL_ENUM_TOKENS: Record<string, string> = {
  saas: 'SaaS',
  cta: 'CTA',
  url: 'URL',
  tv: 'TV',
  ai: 'AI',
  ui: 'UI',
  seo: 'SEO',
  rgb: 'RGB',
  oled: 'OLED',
  fps: 'FPS',
  mp4: 'MP4',
};

export function formatEnumOption(opt: string): string {
  if (/^\d+:\d+$/.test(opt) || /^\d+$/.test(opt)) return opt;
  return opt
    .split(/[-_]+/)
    .filter(Boolean)
    .map((part) => {
      const lower = part.toLowerCase();
      if (SPECIAL_ENUM_TOKENS[lower]) return SPECIAL_ENUM_TOKENS[lower];
      if (/^\d+:\d+$/.test(part) || /^\d/.test(part)) return part;
      return part.charAt(0).toUpperCase() + part.slice(1);
    })
    .join(' ');
}

export function toSixDigitHex(value: unknown, fallback = '#1d4ed8'): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toLowerCase();
  const shortMatch = /^#([0-9a-fA-F]{3})$/.exec(trimmed);
  if (shortMatch && shortMatch[1]) {
    const [r, g, b] = shortMatch[1].split('');
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return fallback;
}

export function inspectZodObject(schema: ValdevraSettingsSchema): FieldDescriptor[] {
  if (isNativeValdevraSchema(schema)) {
    const json = schema.toJsonSchema();
    const properties = json?.properties;
    if (!properties || typeof properties !== 'object') {
      return [];
    }
    const descriptors: FieldDescriptor[] = [];
    for (const [key, prop] of Object.entries(properties)) {
      if (!prop || typeof prop !== 'object') continue;
      const description =
        typeof prop.description === 'string' && prop.description.trim()
          ? prop.description.trim()
          : undefined;
      if (prop.type === 'boolean') {
        descriptors.push({ key, label: formatLabel(key), description, kind: 'boolean' });
      } else if (prop.type === 'number' || prop.type === 'integer') {
        descriptors.push({ key, label: formatLabel(key), description, kind: 'number' });
      } else if (Array.isArray(prop.enum) && prop.enum.length > 0) {
        descriptors.push({
          key,
          label: formatLabel(key),
          description,
          kind: 'enum',
          options: prop.enum.map((v) => String(v)),
        });
      } else if (key.toLowerCase().includes('color')) {
        descriptors.push({ key, label: formatLabel(key), description, kind: 'color' });
      } else {
        descriptors.push({ key, label: formatLabel(key), description, kind: 'string' });
      }
    }
    return descriptors;
  }

  if (!(schema instanceof z.ZodObject)) {
    return [];
  }
  const shape = schema.shape as Record<string, z.ZodTypeAny>;
  const descriptors: FieldDescriptor[] = [];

  for (const [key, fieldSchema] of Object.entries(shape)) {
    let description: string | undefined =
      typeof fieldSchema.description === 'string' && fieldSchema.description.trim()
        ? fieldSchema.description.trim()
        : undefined;
    let inner: z.ZodTypeAny = fieldSchema;
    while (inner instanceof z.ZodOptional || inner instanceof z.ZodDefault || inner instanceof z.ZodNullable) {
      inner = inner.innerType as z.ZodTypeAny;
      if (!description && typeof inner.description === 'string' && inner.description.trim()) {
        description = inner.description.trim();
      }
    }

    if (inner instanceof z.ZodBoolean) {
      descriptors.push({ key, label: formatLabel(key), description, kind: 'boolean' });
    } else if (inner instanceof z.ZodNumber) {
      descriptors.push({ key, label: formatLabel(key), description, kind: 'number' });
    } else if (inner instanceof z.ZodEnum) {
      const opts = Array.isArray(inner.options)
        ? inner.options.map((v) => String(v))
        : [];
      descriptors.push({ key, label: formatLabel(key), description, kind: 'enum', options: opts });
    } else if (key.toLowerCase().includes('color')) {
      descriptors.push({ key, label: formatLabel(key), description, kind: 'color' });
    } else {
      descriptors.push({ key, label: formatLabel(key), description, kind: 'string' });
    }
  }

  return descriptors;
}

export function SchemaFieldControl({
  field,
  value,
  onChange,
  isDirty = false,
}: {
  field: FieldDescriptor;
  value: unknown;
  onChange: (nextVal: unknown) => void;
  isDirty?: boolean;
}) {
  const dirtyRing = isDirty ? 'ring-1 ring-slate-900/15 border-slate-400' : 'border-slate-200';

  if (field.kind === 'boolean') {
    return (
      <label
        className={`flex items-start justify-between gap-4 rounded-md border bg-slate-50/50 px-3.5 py-2.5 text-sm cursor-pointer ${dirtyRing}`}
      >
        <span className="min-w-0">
          <span className="flex items-center gap-1.5 font-medium text-slate-800">
            <span>{field.label}</span>
            {isDirty ? (
              <span
                className="h-1.5 w-1.5 rounded-full bg-amber-500 shrink-0"
                title="Unsaved change"
                aria-hidden="true"
              />
            ) : null}
          </span>
          {field.description ? (
            <span className="mt-0.5 block text-[11px] font-normal leading-snug text-slate-500">
              {field.description}
            </span>
          ) : null}
        </span>
        <input
          type="checkbox"
          checked={Boolean(value)}
          onChange={(e) => onChange(e.target.checked)}
          className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
        />
      </label>
    );
  }

  if (field.kind === 'enum' && field.options) {
    return (
      <label className="block space-y-1 text-xs font-medium text-slate-700">
        <span className="inline-flex items-center gap-1.5">
          <span>{field.label}</span>
          {isDirty ? (
            <span
              className="h-1.5 w-1.5 rounded-full bg-amber-500 shrink-0"
              title="Unsaved change"
              aria-hidden="true"
            />
          ) : null}
        </span>
        <select
          value={typeof value === 'string' ? value : field.options[0] ?? ''}
          onChange={(e) => onChange(e.target.value)}
          className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
        >
          {field.options.map((opt) => (
            <option key={opt} value={opt}>
              {formatEnumOption(opt)}
            </option>
          ))}
        </select>
        {field.description ? (
          <span className="block text-[11px] font-normal leading-snug text-slate-500">
            {field.description}
          </span>
        ) : null}
      </label>
    );
  }

  if (field.kind === 'color') {
    const colorVal = toSixDigitHex(value, '#1d4ed8');
    return (
      <label className="block space-y-1 text-xs font-medium text-slate-700">
        <span className="inline-flex items-center gap-1.5">
          <span>{field.label}</span>
          {isDirty ? (
            <span
              className="h-1.5 w-1.5 rounded-full bg-amber-500 shrink-0"
              title="Unsaved change"
              aria-hidden="true"
            />
          ) : null}
        </span>
        <div className="flex items-center gap-2">
          <input
            type="color"
            value={colorVal}
            onChange={(e) => onChange(e.target.value)}
            className="h-9 w-12 cursor-pointer rounded border border-slate-300 bg-white p-0.5"
          />
          <input
            type="text"
            value={typeof value === 'string' ? value : colorVal}
            onChange={(e) => onChange(e.target.value)}
            className="flex-1 rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900"
          />
        </div>
        {field.description ? (
          <span className="block text-[11px] font-normal leading-snug text-slate-500">
            {field.description}
          </span>
        ) : null}
      </label>
    );
  }

  if (field.kind === 'number') {
    return (
      <label className="block space-y-1 text-xs font-medium text-slate-700">
        <span className="inline-flex items-center gap-1.5">
          <span>{field.label}</span>
          {isDirty ? (
            <span
              className="h-1.5 w-1.5 rounded-full bg-amber-500 shrink-0"
              title="Unsaved change"
              aria-hidden="true"
            />
          ) : null}
        </span>
        <input
          type="number"
          value={typeof value === 'number' ? value : Number(value ?? 0)}
          onChange={(e) => onChange(Number(e.target.value))}
          className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900"
        />
        {field.description ? (
          <span className="block text-[11px] font-normal leading-snug text-slate-500">
            {field.description}
          </span>
        ) : null}
      </label>
    );
  }

  return (
    <label className="block space-y-1 text-xs font-medium text-slate-700">
      <span className="inline-flex items-center gap-1.5">
        <span>{field.label}</span>
        {isDirty ? (
          <span
            className="h-1.5 w-1.5 rounded-full bg-amber-500 shrink-0"
            title="Unsaved change"
            aria-hidden="true"
          />
        ) : null}
      </span>
      <input
        type="text"
        value={typeof value === 'string' ? value : ''}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
      />
      {field.description ? (
        <span className="block text-[11px] font-normal leading-snug text-slate-500">
          {field.description}
        </span>
      ) : null}
    </label>
  );
}

export function SchemaForm({
  schema,
  values,
  onSubmit,
  submitLabel = 'Save Configuration',
  disabled = false,
}: SchemaFormProps) {
  const serializedValues = JSON.stringify(values);
  const [prevSerialized, setPrevSerialized] = useState<string>(serializedValues);
  const [formState, setFormState] = useState<Record<string, unknown>>(values);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [filterQuery, setFilterQuery] = useState('');

  if (serializedValues !== prevSerialized) {
    setPrevSerialized(serializedValues);
    setFormState(values);
    setErrorMsg(null);
  }

  const fields = inspectZodObject(schema);
  const normalizedFilter = filterQuery.trim().toLowerCase();
  const visibleFields = normalizedFilter
    ? fields.filter(
        (f) =>
          f.label.toLowerCase().includes(normalizedFilter) ||
          f.key.toLowerCase().includes(normalizedFilter) ||
          (f.description?.toLowerCase().includes(normalizedFilter) ?? false)
      )
    : fields;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = safeParseSettingsSchema(schema, formState);
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '));
      return;
    }
    setErrorMsg(null);
    setSaving(true);
    try {
      await onSubmit(parsed.data as Record<string, unknown>);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  if (fields.length === 0) {
    return <p className="text-xs text-slate-500">No configurable schema fields defined.</p>;
  }

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
      {fields.length > 10 ? (
        <div className="space-y-1">
          <input
            type="search"
            value={filterQuery}
            onChange={(e) => setFilterQuery(e.target.value)}
            placeholder={`Search ${fields.length} settings (e.g. gradient, video, affiliate, layout)...`}
            aria-label="Filter settings fields"
            className="w-full rounded-md border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-slate-900 focus:outline-none"
          />
          {normalizedFilter ? (
            <p className="text-[11px] text-slate-500">
              Showing {visibleFields.length} of {fields.length} settings
            </p>
          ) : null}
        </div>
      ) : null}

      <fieldset disabled={disabled} className="space-y-4 disabled:opacity-70">
      {visibleFields.length === 0 ? (
        <p className="rounded-md border border-dashed border-slate-300 py-5 text-center text-xs text-slate-500">
          No settings matched &quot;{filterQuery}&quot;.
        </p>
      ) : null}
      {visibleFields.map((field) => (
        <SchemaFieldControl
          key={field.key}
          field={field}
          value={formState[field.key]}
          onChange={(nextVal) => setFormState((prev) => ({ ...prev, [field.key]: nextVal }))}
        />
      ))}

      {errorMsg ? (
        <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
          {errorMsg}
        </p>
      ) : null}

      </fieldset>
      <button
        type="submit"
        disabled={disabled || saving}
        className="rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 transition-colors"
      >
        {saving ? 'Saving...' : submitLabel}
      </button>
    </form>
  );
}
