import React, { useMemo, useState } from 'react';
import { ValdevraIcon } from '@/src/valdevra/iconElement';
import { v, type Schema } from '@/src/valdevra/validator';
import { cx } from '@/src/valdevra/classes';
import type { FormBuilderSettings } from '../settings';

type FieldKind = 'text' | 'textarea' | 'email' | 'number' | 'select' | 'checkbox' | 'date';

interface FormFieldDef {
  id: string;
  name: string;
  label: string;
  kind: FieldKind;
  required: boolean;
  placeholder?: string;
  minLength?: number;
  options?: string[];
}

interface SubmissionRecord {
  id: string;
  submittedAt: string;
  values: Record<string, unknown>;
}

const INITIAL_FIELDS: FormFieldDef[] = [
  { id: 'f1', name: 'fullName', label: 'Full Name', kind: 'text', required: true, placeholder: 'Jane Doe', minLength: 2 },
  { id: 'f2', name: 'email', label: 'Email Address', kind: 'email', required: true, placeholder: 'jane@example.com' },
  { id: 'f3', name: 'topic', label: 'Inquiry Topic', kind: 'select', required: true, options: ['General', 'Enterprise', 'Support', 'Partnership'] },
  { id: 'f4', name: 'message', label: 'Message', kind: 'textarea', required: false, placeholder: 'Tell us about your project...' },
  { id: 'f5', name: 'acceptTerms', label: 'I accept the privacy policy', kind: 'checkbox', required: true },
];

function buildValdevraSchema(fields: FormFieldDef[]) {
  const shape: Record<string, Schema<unknown>> = {};
  for (const field of fields) {
    let fieldSchema: Schema<unknown>;
    switch (field.kind) {
      case 'email': {
        let s = v.string().email();
        if (field.required) s = s.min(1, `${field.label} is required`);
        fieldSchema = field.required ? s : s.optional();
        break;
      }
      case 'number': {
        const s = v.coerce.number();
        fieldSchema = field.required ? s : s.optional();
        break;
      }
      case 'checkbox': {
        const base = v.boolean();
        fieldSchema = field.required
          ? base.refine((val) => val === true, `${field.label} must be accepted`)
          : base;
        break;
      }
      default: {
        let s = v.string();
        if (field.required) s = s.min(field.minLength ?? 1, `${field.label} is required`);
        else if (field.minLength) s = s.min(field.minLength);
        fieldSchema = field.required ? s : s.optional();
        break;
      }
    }
    shape[field.name] = fieldSchema;
  }
  return v.object(shape);
}

export function FormBuilderView({ getSettings }: { getSettings: () => FormBuilderSettings }) {
  const settings = getSettings();
  const [fields, setFields] = useState<FormFieldDef[]>(INITIAL_FIELDS);
  const [selectedId, setSelectedId] = useState<string>('f1');
  const [values, setValues] = useState<Record<string, unknown>>({
    fullName: '',
    email: '',
    topic: 'General',
    message: '',
    acceptTerms: false,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submissions, setSubmissions] = useState<SubmissionRecord[]>([]);
  const [activeTab, setActiveTab] = useState<'preview' | 'schema' | 'submissions'>('preview');
  const [statusMsg, setStatusMsg] = useState('');

  const schema = useMemo(() => buildValdevraSchema(fields), [fields]);
  const jsonSchema = useMemo(() => {
    try {
      return JSON.stringify(schema.toJsonSchema(), null, 2);
    } catch {
      return '{}';
    }
  }, [schema]);

  const selectedField = fields.find((f) => f.id === selectedId) ?? null;

  const fieldIdSeq = React.useRef(100);
  const addField = (kind: FieldKind) => {
    fieldIdSeq.current += 1;
    const id = `f${fieldIdSeq.current}`;
    const name = `${kind}_${fields.length + 1}`;
    const created: FormFieldDef = {
      id,
      name,
      label: `New ${kind} field`,
      kind,
      required: false,
      placeholder: kind === 'email' ? 'user@domain.com' : '',
      options: kind === 'select' ? ['Option A', 'Option B'] : undefined,
    };
    setFields((prev) => [...prev, created]);
    setSelectedId(id);
    setStatusMsg(`Added ${kind} field`);
  };

  const moveField = (id: string, delta: -1 | 1) => {
    setFields((prev) => {
      const idx = prev.findIndex((f) => f.id === id);
      const target = idx + delta;
      if (idx === -1 || target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item!);
      return copy;
    });
  };

  const updateField = (id: string, patch: Partial<FormFieldDef>) => {
    setFields((prev) => prev.map((f) => (f.id === id ? { ...f, ...patch } : f)));
  };

  const removeField = (id: string) => {
    setFields((prev) => prev.filter((f) => f.id !== id));
    if (selectedId === id) setSelectedId('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = schema.safeParse(values);
    if (!res.success) {
      const mapped: Record<string, string> = {};
      for (const issue of res.errors) {
        const key = issue.path[0] ? String(issue.path[0]) : '_form';
        if (!mapped[key]) mapped[key] = issue.message;
      }
      setErrors(mapped);
      setStatusMsg(`Validation failed (${res.errors.length} issue${res.errors.length === 1 ? '' : 's'}).`);
      return;
    }
    setErrors({});
    if (settings.allowSubmissionHistory) {
      setSubmissions((prev) =>
        [
          {
            id: `sub-${Date.now()}`,
            submittedAt: new Date().toLocaleTimeString(),
            values: res.data as Record<string, unknown>,
          },
          ...prev,
        ].slice(0, settings.maxStoredSubmissions)
      );
    }
    setStatusMsg('Submission validated and recorded via Valdevra Schema.');
  };

  return (
    <div className="space-y-5 min-w-0">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 pb-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <ValdevraIcon name="clipboard-check" size={20} className="text-slate-700 shrink-0" />
            <h1 className="text-xl font-bold text-slate-900 truncate">Valdevra Form Builder</h1>
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Visual form designer with real-time Valdevra Schema validation and JSON Schema export.
          </p>
        </div>
        <div className="flex items-center gap-1 rounded-md border border-slate-200 bg-white p-1 self-start sm:self-auto">
          {(['preview', 'schema', 'submissions'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={cx(
                'rounded px-3 py-1.5 text-xs font-medium capitalize transition',
                activeTab === tab ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
              )}
            >
              {tab === 'submissions' ? `Submissions (${submissions.length})` : tab}
            </button>
          ))}
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 min-w-0">
        {/* Field Palette & Order */}
        <aside className="lg:col-span-4 rounded-lg border border-slate-200 bg-white p-4 space-y-4 min-w-0">
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
              Add Field
            </h2>
            <div className="flex flex-wrap gap-1.5">
              {(['text', 'textarea', 'email', 'number', 'select', 'checkbox', 'date'] as FieldKind[]).map((kind) => (
                <button
                  key={kind}
                  type="button"
                  onClick={() => addField(kind)}
                  className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 capitalize"
                >
                  <ValdevraIcon name="plus" size={12} />
                  {kind}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Fields ({fields.length})
            </h2>
            {fields.map((field, idx) => (
              <div
                key={field.id}
                className={cx(
                  'flex items-center justify-between gap-2 rounded-md border px-2.5 py-2 text-xs',
                  selectedId === field.id
                    ? 'border-slate-900 bg-slate-50'
                    : 'border-slate-200 bg-white'
                )}
              >
                <button
                  type="button"
                  onClick={() => setSelectedId(field.id)}
                  className="flex-1 text-left min-w-0"
                >
                  <span className="font-semibold text-slate-900 block truncate">{field.label}</span>
                  <span className="font-mono text-[11px] text-slate-500">
                    {field.name} · {field.kind}{field.required ? ' *' : ''}
                  </span>
                </button>
                <div className="flex items-center gap-1 shrink-0">
                  <button type="button" aria-label={`Move ${field.label} up`} disabled={idx === 0} onClick={() => moveField(field.id, -1)} className="rounded p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30">
                    <ValdevraIcon name="arrow-up" size={12} />
                  </button>
                  <button type="button" aria-label={`Move ${field.label} down`} disabled={idx === fields.length - 1} onClick={() => moveField(field.id, 1)} className="rounded p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30">
                    <ValdevraIcon name="arrow-down" size={12} />
                  </button>
                  <button type="button" aria-label={`Delete ${field.label}`} onClick={() => removeField(field.id)} className="rounded p-1 text-red-600 hover:bg-red-50">
                    <ValdevraIcon name="trash" size={12} />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {selectedField && (
            <div className="border-t border-slate-200 pt-3 space-y-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Field Inspector
              </h3>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">Label</span>
                <input
                  type="text"
                  value={selectedField.label}
                  onChange={(e) => updateField(selectedField.id, { label: e.target.value })}
                  className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">Field Key</span>
                <input
                  type="text"
                  value={selectedField.name}
                  onChange={(e) => updateField(selectedField.id, { name: e.target.value.replace(/[^a-zA-Z0-9_]/g, '') })}
                  className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-mono"
                />
              </label>
              <label className="flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={selectedField.required}
                  onChange={(e) => updateField(selectedField.id, { required: e.target.checked })}
                />
                Required field
              </label>
            </div>
          )}
        </aside>

        {/* Preview / JSON Schema / Submissions */}
        <section className="lg:col-span-8 rounded-lg border border-slate-200 bg-white p-5 min-w-0">
          {statusMsg && (
            <div className="mb-4 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
              {statusMsg}
            </div>
          )}

          {activeTab === 'preview' && (
            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              {fields.map((field) => {
                const val = values[field.name];
                const err = errors[field.name];
                return (
                  <div key={field.id} className="space-y-1">
                    {field.kind !== 'checkbox' && (
                      <label htmlFor={`fb-${field.id}`} className="block text-sm font-medium text-slate-800">
                        {field.label}
                        {field.required && <span className="text-red-600 ml-0.5">*</span>}
                      </label>
                    )}
                    {field.kind === 'textarea' ? (
                      <textarea
                        id={`fb-${field.id}`}
                        rows={3}
                        placeholder={field.placeholder}
                        value={String(val ?? '')}
                        onChange={(e) => setValues((p) => ({ ...p, [field.name]: e.target.value }))}
                        className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900"
                      />
                    ) : field.kind === 'select' ? (
                      <select
                        id={`fb-${field.id}`}
                        value={String(val ?? '')}
                        onChange={(e) => setValues((p) => ({ ...p, [field.name]: e.target.value }))}
                        className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900"
                      >
                        {(field.options ?? ['Option A']).map((opt) => (
                          <option key={opt} value={opt}>{opt}</option>
                        ))}
                      </select>
                    ) : field.kind === 'checkbox' ? (
                      <label htmlFor={`fb-${field.id}`} className="flex items-center gap-2 text-sm text-slate-800">
                        <input
                          id={`fb-${field.id}`}
                          type="checkbox"
                          checked={Boolean(val)}
                          onChange={(e) => setValues((p) => ({ ...p, [field.name]: e.target.checked }))}
                        />
                        {field.label}
                        {field.required && <span className="text-red-600">*</span>}
                      </label>
                    ) : (
                      <input
                        id={`fb-${field.id}`}
                        type={field.kind}
                        placeholder={field.placeholder}
                        value={String(val ?? '')}
                        onChange={(e) => setValues((p) => ({ ...p, [field.name]: e.target.value }))}
                        className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900"
                      />
                    )}
                    {err && <p className="text-xs text-red-600" role="alert">{err}</p>}
                  </div>
                );
              })}
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
              >
                <ValdevraIcon name="check-circle" size={16} />
                Validate & Submit
              </button>
            </form>
          )}

          {activeTab === 'schema' && (
            <div className="space-y-2">
              <h2 className="text-sm font-semibold text-slate-900">Exported JSON Schema (via Valdevra Schema)</h2>
              <pre className="overflow-x-auto rounded-md bg-slate-950 p-4 text-xs font-mono text-slate-100 leading-relaxed max-h-[460px]">
                <code>{jsonSchema}</code>
              </pre>
            </div>
          )}

          {activeTab === 'submissions' && (
            <div className="space-y-3">
              {submissions.length === 0 ? (
                <p className="text-sm text-slate-500">No validated submissions yet. Submit the preview form to record entries.</p>
              ) : (
                submissions.map((sub) => (
                  <div key={sub.id} className="rounded-md border border-slate-200 bg-slate-50 p-3 space-y-1">
                    <div className="flex items-center justify-between text-xs text-slate-500 font-mono">
                      <span>{sub.id}</span>
                      <span>{sub.submittedAt}</span>
                    </div>
                    <pre className="text-xs font-mono text-slate-800 overflow-x-auto">
                      {JSON.stringify(sub.values, null, 2)}
                    </pre>
                  </div>
                ))
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
