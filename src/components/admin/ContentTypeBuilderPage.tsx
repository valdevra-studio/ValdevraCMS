import React, { useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowUp, Plus, Trash2 } from '@/src/valdevra/iconsReact';
import type { ValdevraContentTypeSchema, ValdevraFieldDefinition } from '@cmsvaldevra/sdk';
import { navigateWithValdevra } from '@/src/core/navigation';
import { cmsRoutes } from '@/src/core/routes';
import { useValdevraStore } from '@/src/core/store';

function toSingular(plural: string): string {
  const trimmed = plural.trim();
  if (!trimmed) return 'Entry';
  if (/ies$/i.test(trimmed)) return trimmed.replace(/ies$/i, 'y');
  if (/(ch|sh|x|z|s)es$/i.test(trimmed)) return trimmed.replace(/es$/i, '');
  if (/s$/i.test(trimmed) && !/ss$/i.test(trimmed)) return trimmed.replace(/s$/i, '');
  return trimmed;
}

export function ContentTypeBuilderPage() {
  const { kernel, snapshot, activeProjectId } = useValdevraStore();
  const projectId = activeProjectId ?? snapshot?.rootProjectId ?? null;
  const [newTypeName, setNewTypeName] = useState('');
  const [newTypeId, setNewTypeId] = useState('');
  const [newTypePrefix, setNewTypePrefix] = useState('/items/');
  const [newTypeFields, setNewTypeFields] = useState<ValdevraFieldDefinition[]>([
    { key: 'summary', label: 'Summary', type: 'textarea', localizable: true },
  ]);
  const [formError, setFormError] = useState<string | null>(null);

  if (!kernel || !snapshot) return null;

  const canSchema = kernel.can('content:schema');

  const moveField = (index: number, delta: -1 | 1) => {
    setNewTypeFields((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [item] = next.splice(index, 1);
      if (!item) return prev;
      next.splice(target, 0, item);
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSchema) return;
    setFormError(null);
    const id = (newTypeId || newTypeName)
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-|-$/g, '');
    if (!id || !newTypeName.trim()) {
      setFormError('Enter a valid plural name and type ID.');
      return;
    }
    if (snapshot.contentTypes.some((ct) => ct.id.toLowerCase() === id)) {
      setFormError(`A content type with ID "${id}" already exists.`);
      return;
    }
    const cleanFields = newTypeFields
      .map((f) => ({
        ...f,
        key: f.key.trim().replace(/[^a-zA-Z0-9_]+/g, '_'),
        label: f.label.trim(),
      }))
      .filter((f) => f.key && f.label);

    const seenKeys = new Set<string>();
    for (const f of cleanFields) {
      if (seenKeys.has(f.key)) {
        setFormError(`Duplicate field key "${f.key}". Each field key must be unique.`);
        return;
      }
      seenKeys.add(f.key);
    }

    const rawPrefix = newTypePrefix.trim() || `/${id}/`;
    const withLead = rawPrefix.startsWith('/') ? rawPrefix : `/${rawPrefix}`;
    const normalizedPrefix = withLead === '/' ? '/' : withLead.endsWith('/') ? withLead : `${withLead}/`;

    const schema: ValdevraContentTypeSchema = {
      id,
      name: newTypeName.trim(),
      singularName: toSingular(newTypeName),
      slugPrefix: normalizedPrefix,
      supportsBlocks: true,
      supportsI18n: true,
      fields: cleanFields,
      registeredBy: 'custom-schema-builder',
    };
    try {
      await kernel.saveCustomContentType(schema);
      kernel.notify({ title: `Content Type "${schema.name}" created`, variant: 'success' });
      navigateWithValdevra(
        projectId
          ? cmsRoutes.projectContent(projectId, { type: schema.id })
          : cmsRoutes.content({ type: schema.id })
      );
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save content type.');
    }
  };

  return (
    <div className="space-y-5 min-w-0 max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() =>
            navigateWithValdevra(
              projectId ? cmsRoutes.projectContent(projectId) : cmsRoutes.content()
            )
          }
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to Content Engine</span>
        </button>
      </div>

      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          New Content Type Schema
        </h1>
        <p className="text-sm text-slate-600">
          Define a reusable custom content model with dynamic fields, clean archive URLs, and full block editor support.
        </p>
      </div>

      {!canSchema ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-5 text-sm text-amber-950">
          Your active role lacks <code className="font-mono font-semibold">content:schema</code> permission to create custom content types.
        </div>
      ) : (
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="rounded-lg border border-slate-200 bg-white p-5 sm:p-6 space-y-6"
        >
          <div className="grid gap-4 sm:grid-cols-3">
            <label className="block text-xs font-medium text-slate-700">
              Plural Name
              <input
                type="text"
                required
                value={newTypeName}
                onChange={(e) => setNewTypeName(e.target.value)}
                placeholder="Case Studies"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </label>
            <label className="block text-xs font-medium text-slate-700">
              Type ID (slug)
              <input
                type="text"
                value={newTypeId}
                onChange={(e) => setNewTypeId(e.target.value)}
                placeholder="case-study"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900"
              />
            </label>
            <label className="block text-xs font-medium text-slate-700">
              URL Prefix
              <input
                type="text"
                value={newTypePrefix}
                onChange={(e) => setNewTypePrefix(e.target.value)}
                placeholder="/case-studies/"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900"
              />
            </label>
          </div>

          <div className="space-y-3 border-t border-slate-100 pt-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Schema Fields</h2>
                <p className="text-xs text-slate-500">
                  Add custom structured fields available inside the editor and templates.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setNewTypeFields((prev) => [
                    ...prev,
                    { key: `field_${prev.length + 1}`, label: 'Custom Field', type: 'text' },
                  ])
                }
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add Field</span>
              </button>
            </div>

            <div className="space-y-2.5">
              {newTypeFields.map((field, idx) => (
                <div
                  key={idx}
                  className="grid gap-2.5 rounded-md border border-slate-200 bg-slate-50/70 p-3 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-center"
                >
                  <input
                    type="text"
                    aria-label="Field key"
                    value={field.key}
                    onChange={(e) =>
                      setNewTypeFields((prev) =>
                        prev.map((f, i) => (i === idx ? { ...f, key: e.target.value } : f))
                      )
                    }
                    placeholder="field_key"
                    className="rounded border border-slate-300 bg-white px-2.5 py-2 font-mono text-xs"
                  />
                  <input
                    type="text"
                    aria-label="Field label"
                    value={field.label}
                    onChange={(e) =>
                      setNewTypeFields((prev) =>
                        prev.map((f, i) => (i === idx ? { ...f, label: e.target.value } : f))
                      )
                    }
                    placeholder="Field Label"
                    className="rounded border border-slate-300 bg-white px-2.5 py-2 text-xs"
                  />
                  <select
                    aria-label="Field type"
                    value={field.type}
                    onChange={(e) =>
                      setNewTypeFields((prev) =>
                        prev.map((f, i) => (i === idx ? { ...f, type: e.target.value } : f))
                      )
                    }
                    className="rounded border border-slate-300 bg-white px-2.5 py-2 text-xs"
                  >
                    <option value="text">Text</option>
                    <option value="textarea">Textarea</option>
                    <option value="richtext">Rich Text</option>
                    <option value="media">Media Picker</option>
                    <option value="boolean">Boolean Toggle</option>
                    <option value="date">Date</option>
                    {snapshot.fieldTypes.map((ft) => (
                      <option key={ft.type} value={ft.type}>
                        {ft.label} (Plugin)
                      </option>
                    ))}
                  </select>
                  <div className="flex items-center gap-1 justify-self-end">
                    <button
                      type="button"
                      disabled={idx === 0}
                      aria-label={`Move field ${field.label || idx + 1} up`}
                      onClick={() => moveField(idx, -1)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === newTypeFields.length - 1}
                      aria-label={`Move field ${field.label || idx + 1} down`}
                      onClick={() => moveField(idx, 1)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Remove field ${field.label || idx + 1}`}
                      onClick={() =>
                        setNewTypeFields((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="inline-flex h-8 w-8 items-center justify-center rounded border border-slate-200 bg-white text-slate-500 hover:bg-red-50 hover:border-red-200 hover:text-red-700 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {formError ? (
            <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800">
              {formError}
            </p>
          ) : null}

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={() =>
                navigateWithValdevra(
                  projectId ? cmsRoutes.projectContent(projectId) : cmsRoutes.content()
                )
              }
              className="rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
            >
              Save Content Type
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
