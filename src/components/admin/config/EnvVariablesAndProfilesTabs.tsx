import React, { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  GitCompareArrows,
  Lock,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from '@/src/valdevra/iconsReact';
import {
  PREDEFINED_CONFIG_CATEGORIES,
  type ConfigProfileDiffEntry,
  type ConfigProfileRecord,
  type ConfigVariableRecord,
  type ConfigVariableType,
} from '@valdevra-cms/config';
import {
  activateConfigProfile,
  compareConfigProfiles,
  copyProfileVariables,
  createConfigProfile,
  createConfigVariable,
  deleteConfigProfile,
  deleteConfigVariable,
  duplicateConfigVariable,
  renameConfigProfile,
  updateConfigVariable,
} from '@/src/core/studioConfigClient';
import type { EnvVarScope } from '@/src/core/studioEnvClient';

const EDITABLE_VARIABLE_TYPES: readonly ConfigVariableType[] = [
  'string',
  'boolean',
  'number',
  'integer',
  'url',
  'email',
  'json',
  'custom',
];

interface SharedTabProps {
  scope: EnvVarScope;
  projectId?: string;
  profiles: ConfigProfileRecord[];
  selectedProfile: ConfigProfileRecord;
  variables: ConfigVariableRecord[];
  requestProductionConfirm: (actionLabel: string, onConfirm: () => Promise<void>) => void;
  onRefresh: (profileId?: string) => Promise<void>;
  onFeedback: (msg: { error?: string; notice?: string }) => void;
}

export function EnvVariablesTab({
  scope,
  projectId,
  selectedProfile,
  variables,
  requestProductionConfirm,
  onRefresh,
  onFeedback,
}: SharedTabProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState<'key' | 'category' | 'updated'>('key');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<ConfigVariableRecord | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [formKey, setFormKey] = useState('');
  const [formType, setFormType] = useState<ConfigVariableType>('string');
  const [formCategory, setFormCategory] = useState<string>('Application');
  const [formCustomCategory, setFormCustomCategory] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formValue, setFormValue] = useState('');
  const [formDefaultValue, setFormDefaultValue] = useState('');
  const [formRequired, setFormRequired] = useState(false);
  const [formEnabled, setFormEnabled] = useState(true);
  const [formMin, setFormMin] = useState('');
  const [formMax, setFormMax] = useState('');

  const customCategories = useMemo(() => {
    const known = new Set<string>(PREDEFINED_CONFIG_CATEGORIES);
    const extras = new Set<string>();
    for (const v of variables) {
      if (v.category && !known.has(v.category)) extras.add(v.category);
    }
    return Array.from(extras).sort();
  }, [variables]);

  const nonSecretVars = useMemo(() => variables.filter((v) => !v.sensitive), [variables]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return nonSecretVars
      .filter((v) => {
        if (categoryFilter !== 'ALL' && v.category !== categoryFilter) return false;
        if (typeFilter !== 'ALL' && v.type !== typeFilter) return false;
        if (q) {
          return (
            v.key.toLowerCase().includes(q) ||
            v.description.toLowerCase().includes(q) ||
            v.category.toLowerCase().includes(q) ||
            (v.value ?? '').toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'category') return a.category.localeCompare(b.category) || a.key.localeCompare(b.key);
        if (sortBy === 'updated') return b.updatedAt.localeCompare(a.updatedAt);
        return a.key.localeCompare(b.key);
      });
  }, [nonSecretVars, search, categoryFilter, typeFilter, sortBy]);

  const resetForm = () => {
    setEditing(null);
    setFormKey('');
    setFormType('string');
    setFormCategory('Application');
    setFormCustomCategory('');
    setFormDescription('');
    setFormValue('');
    setFormDefaultValue('');
    setFormRequired(false);
    setFormEnabled(true);
    setFormMin('');
    setFormMax('');
    setShowForm(false);
  };

  const openEdit = (item: ConfigVariableRecord) => {
    const predefined = new Set<string>(PREDEFINED_CONFIG_CATEGORIES);
    setEditing(item);
    setFormKey(item.key);
    setFormType(EDITABLE_VARIABLE_TYPES.includes(item.type) ? item.type : 'string');
    if (predefined.has(item.category)) {
      setFormCategory(item.category);
      setFormCustomCategory('');
    } else {
      setFormCategory('Custom');
      setFormCustomCategory(item.category);
    }
    setFormDescription(item.description);
    setFormValue(item.value ?? '');
    setFormDefaultValue(item.defaultValue ?? '');
    setFormRequired(item.required);
    setFormEnabled(item.enabled);
    setFormMin(item.validation?.min !== undefined ? String(item.validation.min) : '');
    setFormMax(item.validation?.max !== undefined ? String(item.validation.max) : '');
    setShowForm(true);
  };

  const runWithProdGuard = (actionLabel: string, fn: (confirmProd: boolean) => Promise<void>) => {
    if (selectedProfile.isProduction) {
      requestProductionConfirm(actionLabel, () => fn(true));
    } else {
      void fn(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedCategory =
      formCategory === 'Custom' && formCustomCategory.trim()
        ? formCustomCategory.trim()
        : formCategory;
    const validation =
      formType === 'number' || formType === 'integer'
        ? {
            ...(formMin.trim() ? { min: Number(formMin) } : {}),
            ...(formMax.trim() ? { max: Number(formMax) } : {}),
          }
        : undefined;

    const actionLabel = editing
      ? `update "${editing.key}" in Production`
      : `create "${formKey.trim()}" in Production`;

    runWithProdGuard(actionLabel, async (confirmProduction) => {
      setSubmitting(true);
      onFeedback({});
      const res = editing
        ? await updateConfigVariable(scope, projectId, editing.id, {
            type: formType,
            category: resolvedCategory,
            description: formDescription.trim(),
            value: formValue.trim() || null,
            defaultValue: formDefaultValue.trim() || null,
            required: formRequired,
            enabled: formEnabled,
            validation,
            profileId: selectedProfile.id,
            confirmProduction,
          })
        : await createConfigVariable(scope, projectId, {
            key: formKey.trim().toUpperCase(),
            type: formType,
            category: resolvedCategory,
            description: formDescription.trim(),
            value: formValue.trim() || null,
            defaultValue: formDefaultValue.trim() || null,
            required: formRequired,
            enabled: formEnabled,
            validation,
            profileId: selectedProfile.id,
            confirmProduction,
          });
      setSubmitting(false);
      if (!res.ok) {
        onFeedback({ error: res.error });
        return;
      }
      resetForm();
      await onRefresh(selectedProfile.id);
      onFeedback({
        notice: editing ? `Updated ${res.data.key}.` : `Created ${res.data.key} in ${selectedProfile.name}.`,
      });
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            Variables &mdash; {selectedProfile.name}
          </h3>
          <p className="text-xs text-slate-500">
            Manage non-secret runtime settings for this profile. Sensitive API keys and tokens are
            shown read-only under Secrets Status.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            if (showForm && !editing) {
              resetForm();
            } else {
              resetForm();
              setShowForm(true);
            }
          }}
          className="inline-flex self-start items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          New Variable
        </button>
      </div>

      {showForm ? (
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold uppercase tracking-wide text-slate-700">
              {editing ? `Edit ${editing.key}` : `Add Non-Secret Variable (${selectedProfile.name})`}
            </h4>
            <button
              type="button"
              onClick={resetForm}
              className="rounded p-1 text-slate-500 hover:bg-slate-200 cursor-pointer"
              aria-label="Close variable form"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <label className="space-y-1 text-xs">
              <span className="font-semibold text-slate-700">Key (UPPER_SNAKE_CASE)</span>
              <input
                type="text"
                required
                disabled={Boolean(editing)}
                value={formKey}
                onChange={(e) => setFormKey(e.target.value.toUpperCase())}
                placeholder="PUBLIC_APP_NAME"
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs disabled:bg-slate-100"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-semibold text-slate-700">Type</span>
              <select
                value={formType}
                onChange={(e) => setFormType(e.target.value as ConfigVariableType)}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                {EDITABLE_VARIABLE_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-semibold text-slate-700">Category</span>
              <select
                value={formCategory}
                onChange={(e) => setFormCategory(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                {PREDEFINED_CONFIG_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            {formCategory === 'Custom' ? (
              <label className="space-y-1 text-xs">
                <span className="font-semibold text-slate-700">Custom Category Label</span>
                <input
                  type="text"
                  value={formCustomCategory}
                  onChange={(e) => setFormCustomCategory(e.target.value)}
                  placeholder="Analytics"
                  className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
              </label>
            ) : null}
            <label className="space-y-1 text-xs sm:col-span-2">
              <span className="font-semibold text-slate-700">Value</span>
              <input
                type="text"
                value={formValue}
                onChange={(e) => setFormValue(e.target.value)}
                placeholder={formType === 'boolean' ? 'true or false' : 'Enter non-secret value'}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-semibold text-slate-700">Default Value (optional)</span>
              <input
                type="text"
                value={formDefaultValue}
                onChange={(e) => setFormDefaultValue(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs"
              />
            </label>
            <label className="space-y-1 text-xs sm:col-span-2">
              <span className="font-semibold text-slate-700">Description</span>
              <input
                type="text"
                value={formDescription}
                onChange={(e) => setFormDescription(e.target.value)}
                placeholder="What this setting controls"
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
            </label>
            {formType === 'number' || formType === 'integer' ? (
              <>
                <label className="space-y-1 text-xs">
                  <span className="font-semibold text-slate-700">Min</span>
                  <input
                    type="number"
                    value={formMin}
                    onChange={(e) => setFormMin(e.target.value)}
                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="font-semibold text-slate-700">Max</span>
                  <input
                    type="number"
                    value={formMax}
                    onChange={(e) => setFormMax(e.target.value)}
                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                </label>
              </>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <label className="inline-flex items-center gap-1.5 text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={formRequired}
                onChange={(e) => setFormRequired(e.target.checked)}
              />
              Required
            </label>
            <label className="inline-flex items-center gap-1.5 text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={formEnabled}
                onChange={(e) => setFormEnabled(e.target.checked)}
              />
              Enabled
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="submit"
              disabled={submitting}
              className="rounded-md bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Saving...' : editing ? 'Save Changes' : 'Create Variable'}
            </button>
            <button
              type="button"
              onClick={resetForm}
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      ) : null}

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search variables..."
            className="w-full rounded-lg border border-slate-300 bg-white pl-8 pr-2.5 py-1.5 text-xs"
          />
        </div>
        <select
          aria-label="Filter by category"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
        >
          <option value="ALL">All Categories</option>
          {PREDEFINED_CONFIG_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
          {customCategories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter by type"
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
        >
          <option value="ALL">All Types</option>
          {EDITABLE_VARIABLE_TYPES.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
        <select
          aria-label="Sort variables"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as 'key' | 'category' | 'updated')}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
        >
          <option value="key">Sort: Key (A–Z)</option>
          <option value="category">Sort: Category</option>
          <option value="updated">Sort: Recently Updated</option>
        </select>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-[10px] font-bold uppercase tracking-wide text-slate-600">
            <tr>
              <th className="px-3 py-2.5">Key</th>
              <th className="px-3 py-2.5">Value</th>
              <th className="px-3 py-2.5 hidden sm:table-cell">Category</th>
              <th className="px-3 py-2.5 hidden md:table-cell">Type</th>
              <th className="px-3 py-2.5">Status</th>
              <th className="px-3 py-2.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-3 py-6 text-center text-slate-500">
                  No variables match your filters in {selectedProfile.name}.
                </td>
              </tr>
            ) : (
              filtered.map((item) => {
                const isBuiltin = item.id.startsWith('builtin-');
                return (
                  <tr key={item.id} className={!item.enabled ? 'opacity-60' : undefined}>
                    <td className="px-3 py-2.5 align-top">
                      <div className="font-mono text-[11px] font-semibold text-slate-900 break-all">
                        {item.key}
                      </div>
                      {item.description ? (
                        <p className="mt-0.5 text-[11px] text-slate-500">{item.description}</p>
                      ) : null}
                      {item.required ? (
                        <span className="mt-1 inline-block rounded bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold uppercase text-amber-800">
                          Required
                        </span>
                      ) : null}
                    </td>
                    <td className="px-3 py-2.5 align-top font-mono text-[11px] text-slate-700 break-all">
                      {item.value ?? item.defaultValue ?? (
                        <span className="italic text-slate-400">unset</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 align-top hidden sm:table-cell text-slate-600">
                      {item.category}
                    </td>
                    <td className="px-3 py-2.5 align-top hidden md:table-cell text-slate-600">
                      {item.type}
                    </td>
                    <td className="px-3 py-2.5 align-top">
                      <span
                        className={`inline-block rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                          isBuiltin
                            ? 'bg-slate-100 text-slate-700'
                            : item.enabled
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {isBuiltin ? (item.source === 'env' ? 'Env' : 'Core') : item.enabled ? `v${item.version}` : 'Disabled'}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 align-top text-right whitespace-nowrap">
                      {isBuiltin ? (
                        <span className="inline-flex items-center gap-1 text-[10px] text-slate-400">
                          <Lock className="h-3 w-3" aria-hidden="true" />
                          Overview tab
                        </span>
                      ) : (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(item)}
                            className="rounded p-1 text-slate-600 hover:bg-slate-100 cursor-pointer"
                            title="Edit variable"
                            aria-label={`Edit ${item.key}`}
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              runWithProdGuard(`toggle "${item.key}" in Production`, async (cp) => {
                                const res = await updateConfigVariable(scope, projectId, item.id, {
                                  enabled: !item.enabled,
                                  profileId: selectedProfile.id,
                                  confirmProduction: cp,
                                });
                                if (!res.ok) return onFeedback({ error: res.error });
                                await onRefresh(selectedProfile.id);
                                onFeedback({
                                  notice: `${item.key} ${res.data.enabled ? 'enabled' : 'disabled'}.`,
                                });
                              })
                            }
                            className="rounded p-1 text-slate-600 hover:bg-slate-100 cursor-pointer"
                            title={item.enabled ? 'Disable variable' : 'Enable variable'}
                            aria-label={`${item.enabled ? 'Disable' : 'Enable'} ${item.key}`}
                          >
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              runWithProdGuard(`duplicate "${item.key}" in Production`, async (cp) => {
                                const res = await duplicateConfigVariable(scope, projectId, item.id, {
                                  profileId: selectedProfile.id,
                                  confirmProduction: cp,
                                });
                                if (!res.ok) return onFeedback({ error: res.error });
                                await onRefresh(selectedProfile.id);
                                onFeedback({ notice: `Duplicated as ${res.data.key}.` });
                              })
                            }
                            className="rounded p-1 text-slate-600 hover:bg-slate-100 cursor-pointer"
                            title="Duplicate variable"
                            aria-label={`Duplicate ${item.key}`}
                          >
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              runWithProdGuard(`delete "${item.key}" from Production`, async (cp) => {
                                const res = await deleteConfigVariable(
                                  scope,
                                  projectId,
                                  item.id,
                                  selectedProfile.id,
                                  cp
                                );
                                if (!res.ok) return onFeedback({ error: res.error });
                                await onRefresh(selectedProfile.id);
                                onFeedback({ notice: `Deleted ${res.data.deletedKey}.` });
                              })
                            }
                            className="rounded p-1 text-rose-600 hover:bg-rose-50 cursor-pointer"
                            title="Delete variable"
                            aria-label={`Delete ${item.key}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function EnvProfilesTab({
  scope,
  projectId,
  profiles,
  selectedProfile,
  requestProductionConfirm,
  onRefresh,
  onFeedback,
}: Omit<SharedTabProps, 'variables'>) {
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [duplicateFrom, setDuplicateFrom] = useState('');
  const [leftId, setLeftId] = useState(profiles[0]?.id ?? 'development');
  const [rightId, setRightId] = useState('production');
  const [diffRows, setDiffRows] = useState<ConfigProfileDiffEntry[] | null>(null);
  const [copySrc, setCopySrc] = useState('development');
  const [copyDst, setCopyDst] = useState('staging');
  const [copyOverwrite, setCopyOverwrite] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  const handleCreateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    onFeedback({});
    const res = await createConfigProfile(scope, projectId, {
      name: newName.trim(),
      description: newDesc.trim() || undefined,
      duplicateFromId: duplicateFrom || undefined,
    });
    if (!res.ok) {
      onFeedback({ error: res.error });
      return;
    }
    setNewName('');
    setNewDesc('');
    setDuplicateFrom('');
    await onRefresh(res.data.id);
    onFeedback({ notice: `Created profile "${res.data.name}".` });
  };

  const handleCompare = async () => {
    onFeedback({});
    const res = await compareConfigProfiles(scope, projectId, leftId, rightId);
    if (!res.ok) {
      onFeedback({ error: res.error });
      return;
    }
    setDiffRows(res.data.entries);
  };

  const handleCopy = () => {
    const target = profiles.find((p) => p.id === copyDst);
    const exec = async (confirmProduction: boolean) => {
      onFeedback({});
      const res = await copyProfileVariables(scope, projectId, {
        sourceProfileId: copySrc,
        targetProfileId: copyDst,
        overwrite: copyOverwrite,
        confirmProduction,
      });
      if (!res.ok) {
        onFeedback({ error: res.error });
        return;
      }
      await onRefresh(copyDst);
      onFeedback({
        notice: `Copied ${res.data.copiedCount} non-secret variable(s) (${res.data.skippedKeys.length} skipped).`,
      });
    };
    if (target?.isProduction) {
      requestProductionConfirm(`copy non-secret variables into ${target.name}`, () => exec(true));
    } else {
      void exec(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {profiles.map((p) => (
          <div
            key={p.id}
            className={`rounded-xl border p-3.5 space-y-2.5 text-xs ${
              p.id === selectedProfile.id
                ? 'border-slate-900 bg-slate-50'
                : 'border-slate-200 bg-white'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-semibold text-slate-900 truncate">{p.name}</p>
                <code className="font-mono text-[10px] text-slate-500">{p.id}</code>
              </div>
              {p.isActive ? (
                <span className="inline-flex shrink-0 items-center gap-1 rounded bg-emerald-100 px-1.5 py-0.5 text-[9px] font-bold uppercase text-emerald-800">
                  <CheckCircle2 className="h-2.5 w-2.5" aria-hidden="true" />
                  Active
                </span>
              ) : null}
            </div>
            {p.description ? <p className="text-[11px] text-slate-500">{p.description}</p> : null}
            {p.isProduction ? (
              <p className="text-[10px] font-semibold text-amber-800">Production Guard Enabled</p>
            ) : null}
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <button
                type="button"
                onClick={() => void onRefresh(p.id)}
                className="rounded border border-slate-300 bg-white px-2 py-1 text-[10px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                Inspect
              </button>
              {!p.isActive ? (
                <button
                  type="button"
                  onClick={() => {
                    const run = async (confirmProduction: boolean) => {
                      const res = await activateConfigProfile(scope, projectId, p.id, confirmProduction);
                      if (!res.ok) return onFeedback({ error: res.error });
                      await onRefresh(p.id);
                      onFeedback({ notice: `Activated profile "${p.name}".` });
                    };
                    if (p.isProduction) {
                      requestProductionConfirm(`activate Production profile "${p.name}"`, () => run(true));
                    } else {
                      void run(false);
                    }
                  }}
                  className="rounded bg-slate-900 px-2 py-1 text-[10px] font-semibold text-white hover:bg-slate-800 cursor-pointer"
                >
                  Activate
                </button>
              ) : null}
              {!p.isBuiltin ? (
                renamingId === p.id ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const nextName = renameDraft.trim();
                      if (!nextName) return;
                      void renameConfigProfile(scope, projectId, p.id, { name: nextName }).then(
                        async (res) => {
                          if (!res.ok) return onFeedback({ error: res.error });
                          setRenamingId(null);
                          setRenameDraft('');
                          await onRefresh(p.id);
                          onFeedback({ notice: `Renamed profile to "${res.data.name}".` });
                        }
                      );
                    }}
                    className="flex w-full items-center gap-1 pt-1"
                  >
                    <input
                      type="text"
                      required
                      maxLength={48}
                      aria-label={`New name for ${p.name}`}
                      value={renameDraft}
                      onChange={(e) => setRenameDraft(e.target.value)}
                      className="min-w-0 flex-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px]"
                    />
                    <button
                      type="submit"
                      className="rounded bg-slate-900 px-2 py-1 text-[10px] font-semibold text-white hover:bg-slate-800 cursor-pointer"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRenamingId(null);
                        setRenameDraft('');
                      }}
                      className="rounded border border-slate-300 bg-white px-2 py-1 text-[10px] font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </form>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setRenamingId(p.id);
                        setRenameDraft(p.name);
                      }}
                      className="rounded border border-slate-300 bg-white px-2 py-1 text-[10px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      Rename
                    </button>
                    {!p.isActive ? (
                      <button
                        type="button"
                        onClick={() => {
                          void deleteConfigProfile(scope, projectId, p.id).then(async (res) => {
                            if (!res.ok) return onFeedback({ error: res.error });
                            await onRefresh();
                            onFeedback({ notice: `Deleted profile "${p.name}".` });
                          });
                        }}
                        className="rounded border border-rose-200 bg-rose-50 px-2 py-1 text-[10px] font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
                      >
                        Delete
                      </button>
                    ) : null}
                  </>
                )
              ) : null}
            </div>
          </div>
        ))}
      </div>

      <form
        onSubmit={(e) => void handleCreateProfile(e)}
        className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3"
      >
        <h4 className="text-xs font-bold uppercase tracking-wide text-slate-700">
          Create Custom Environment Profile
        </h4>
        <div className="grid gap-3 sm:grid-cols-3">
          <input
            type="text"
            required
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Profile name (e.g., QA Preview)"
            className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
          />
          <input
            type="text"
            value={newDesc}
            onChange={(e) => setNewDesc(e.target.value)}
            placeholder="Optional description"
            className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
          />
          <select
            value={duplicateFrom}
            onChange={(e) => setDuplicateFrom(e.target.value)}
            className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
          >
            <option value="">Start empty</option>
            {profiles.map((p) => (
              <option key={p.id} value={p.id}>
                Duplicate non-secrets from {p.name}
              </option>
            ))}
          </select>
        </div>
        <button
          type="submit"
          className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Create Profile
        </button>
      </form>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
            <Copy className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
            <span>Copy Non-Secret Variables</span>
          </div>
          <p className="text-[11px] text-slate-500">
            Secrets are never copied between profiles.
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            <select
              aria-label="Source profile"
              value={copySrc}
              onChange={(e) => setCopySrc(e.target.value)}
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            >
              {profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  From: {p.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Target profile"
              value={copyDst}
              onChange={(e) => setCopyDst(e.target.value)}
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            >
              {profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  To: {p.name}
                </option>
              ))}
            </select>
          </div>
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={copyOverwrite}
              onChange={(e) => setCopyOverwrite(e.target.checked)}
            />
            Overwrite matching keys in target profile
          </label>
          <div>
            <button
              type="button"
              onClick={handleCopy}
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
            >
              Copy Variables
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
            <GitCompareArrows className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
            <span>Compare Profiles</span>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <select
              aria-label="Left profile"
              value={leftId}
              onChange={(e) => setLeftId(e.target.value)}
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            >
              {profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  Left: {p.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Right profile"
              value={rightId}
              onChange={(e) => setRightId(e.target.value)}
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            >
              {profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  Right: {p.name}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            onClick={() => void handleCompare()}
            className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
          >
            Compare
          </button>
        </div>
      </div>

      {diffRows ? (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[10px] font-bold uppercase text-slate-600">
              <tr>
                <th className="px-3 py-2">Key</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">{leftId}</th>
                <th className="px-3 py-2">{rightId}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {diffRows.map((row) => (
                <tr key={row.key}>
                  <td className="px-3 py-2 font-mono text-[11px] font-semibold text-slate-900">
                    {row.key}
                  </td>
                  <td className="px-3 py-2">
                    <span
                      className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                        row.status === 'changed'
                          ? 'bg-amber-100 text-amber-800'
                          : row.status === 'added'
                            ? 'bg-emerald-100 text-emerald-800'
                            : row.status === 'removed'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {row.status}
                    </span>
                  </td>
                  <td className="px-3 py-2 font-mono text-[11px] text-slate-600 break-all">
                    {row.leftValue ?? '—'}
                  </td>
                  <td className="px-3 py-2 font-mono text-[11px] text-slate-600 break-all">
                    {row.rightValue ?? '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}
