import React, { useEffect, useState } from 'react';
import { Globe, Lock, Plus, ShieldAlert, ShieldCheck, Trash2, X } from '@/src/valdevra/iconsReact';
import {
  isSafeExternalApiUrl,
  type ValdevraExternalApiConfig,
  type ValdevraExternalApiMethod,
} from '@cmsvaldevra/sdk';

const ALL_HTTP_METHODS: readonly ValdevraExternalApiMethod[] = [
  'GET',
  'POST',
  'PUT',
  'PATCH',
  'DELETE',
];

interface ExternalApiSettingsCardProps {
  apis: ValdevraExternalApiConfig[];
  canWrite: boolean;
  onAdd: (input: {
    name: string;
    baseUrl: string;
    allowedMethods: ValdevraExternalApiMethod[];
    description?: string;
    enabled: boolean;
  }) => Promise<{ ok: true; entry: ValdevraExternalApiConfig } | { ok: false; error: string }>;
  onToggle: (id: string, enabled: boolean) => Promise<boolean>;
  onRemove: (id: string) => Promise<boolean>;
}

export function ExternalApiSettingsCard({
  apis,
  canWrite,
  onAdd,
  onToggle,
  onRemove,
}: ExternalApiSettingsCardProps) {
  const [name, setName] = useState('');
  const [baseUrl, setBaseUrl] = useState('');
  const [description, setDescription] = useState('');
  const [selectedMethods, setSelectedMethods] = useState<ValdevraExternalApiMethod[]>(['GET']);
  const [formError, setFormError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [pendingRemove, setPendingRemove] = useState<ValdevraExternalApiConfig | null>(null);

  useEffect(() => {
    if (!pendingRemove) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPendingRemove(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pendingRemove]);

  const enabledCount = apis.filter((item) => item.enabled).length;

  const toggleMethod = (method: ValdevraExternalApiMethod) => {
    setSelectedMethods((prev) =>
      prev.includes(method) ? prev.filter((m) => m !== method) : [...prev, method]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canWrite) return;
    setFormError(null);

    const trimmedName = name.trim();
    const trimmedUrl = baseUrl.trim();
    if (trimmedName.length < 2) {
      setFormError('Enter an API label of at least 2 characters.');
      return;
    }
    if (!isSafeExternalApiUrl(trimmedUrl)) {
      setFormError(
        'Only public HTTPS URLs without embedded credentials are accepted. Plain HTTP, localhost, and private network addresses are blocked.'
      );
      return;
    }
    if (selectedMethods.length === 0) {
      setFormError('Select at least one allowed HTTP method.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await onAdd({
        name: trimmedName,
        baseUrl: trimmedUrl,
        allowedMethods: selectedMethods,
        description: description.trim() || undefined,
        enabled: true,
      });
      if (!res.ok) {
        setFormError(res.error);
        return;
      }
      setName('');
      setBaseUrl('');
      setDescription('');
      setSelectedMethods(['GET']);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      aria-labelledby="external-apis-heading"
      className="rounded-lg border border-slate-200 bg-white overflow-hidden"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between border-b border-slate-200 px-5 py-4">
        <div className="min-w-0">
          <h2
            id="external-apis-heading"
            className="text-base font-semibold text-slate-900 flex items-center gap-2"
          >
            <Globe className="h-4 w-4 text-slate-500 shrink-0" aria-hidden="true" />
            External API Connections (Visual Allowlist)
          </h2>
          <p className="mt-1 text-xs text-slate-600 leading-relaxed max-w-2xl">
            ValdevraCMS Pro runs strictly local with zero built-in backend external APIs. User-built
            plugins and themes use the internal <code className="font-mono">@cmsvaldevra/sdk</code>{' '}
            bridge. External HTTPS endpoints are blocked by default unless explicitly added and
            enabled visually here.
          </p>
        </div>
        <div className="shrink-0 text-right font-mono text-xs tabular-nums">
          <div className="font-semibold text-slate-900">
            {enabledCount} / {apis.length} enabled
          </div>
          <div className="text-[11px] text-slate-500">
            {apis.length === 0 ? 'Strict local-only mode' : 'Allowlist active'}
          </div>
        </div>
      </div>

      <div className="p-5 space-y-5">
        <div className="flex items-start gap-2 rounded-md border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700">
          <Lock className="h-3.5 w-3.5 text-slate-500 shrink-0 mt-0.5" aria-hidden="true" />
          <p>
            Store endpoint URLs and allowed methods only — never paste API keys, bearer tokens, or
            passwords into browser settings. Every plugin or theme referencing an unapproved
            external endpoint is blocked automatically during pre-install verification.
          </p>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block space-y-1 text-xs">
              <span className="font-medium text-slate-700">API Name</span>
              <input
                type="text"
                value={name}
                disabled={!canWrite || submitting}
                onChange={(e) => {
                  setName(e.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder="e.g. Public Weather Feed"
                maxLength={80}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 disabled:bg-slate-50"
              />
            </label>

            <label className="block space-y-1 text-xs">
              <span className="font-medium text-slate-700">HTTPS Base URL</span>
              <input
                type="url"
                value={baseUrl}
                disabled={!canWrite || submitting}
                onChange={(e) => {
                  setBaseUrl(e.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder="https://api.example.com/v1"
                maxLength={500}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 placeholder:text-slate-400 disabled:bg-slate-50"
              />
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 sm:items-end">
            <div className="space-y-1.5 text-xs">
              <span className="block font-medium text-slate-700">Allowed HTTP Methods</span>
              <div className="flex flex-wrap gap-2">
                {ALL_HTTP_METHODS.map((method) => {
                  const active = selectedMethods.includes(method);
                  return (
                    <label
                      key={method}
                      className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1.5 font-mono text-[11px] font-medium cursor-pointer select-none whitespace-nowrap ${
                        active
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                      } ${!canWrite ? 'opacity-50 cursor-not-allowed' : ''}`}
                    >
                      <input
                        type="checkbox"
                        checked={active}
                        disabled={!canWrite || submitting}
                        onChange={() => toggleMethod(method)}
                        className="sr-only"
                      />
                      {method}
                    </label>
                  );
                })}
              </div>
            </div>

            <label className="block space-y-1 text-xs">
              <span className="font-medium text-slate-700">Purpose / Notes (optional)</span>
              <input
                type="text"
                value={description}
                disabled={!canWrite || submitting}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Used by editorial widget plugin"
                maxLength={240}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 disabled:bg-slate-50"
              />
            </label>
          </div>

          {formError ? (
            <p
              role="alert"
              className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800"
            >
              {formError}
            </p>
          ) : null}

          <div className="flex items-center justify-between gap-3 pt-1">
            <span className="text-[11px] text-slate-500">
              Readable inside plugins via{' '}
              <code className="font-mono text-slate-700">api.settings.getAllowedExternalApis()</code>{' '}
              and{' '}
              <code className="font-mono text-slate-700">api.security.isExternalApiAllowed(url)</code>.
            </span>
            <button
              type="submit"
              disabled={!canWrite || submitting || !name.trim() || !baseUrl.trim()}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              {submitting ? 'Adding...' : 'Add External API'}
            </button>
          </div>
        </form>

        <div className="border-t border-slate-200 pt-4">
          {actionError ? (
            <p
              role="alert"
              className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800"
            >
              {actionError}
            </p>
          ) : null}
          {apis.length === 0 ? (
            <div className="flex items-center gap-2.5 rounded-md border border-slate-200 bg-slate-50/70 px-4 py-3 text-xs text-slate-600">
              <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" aria-hidden="true" />
              <span>
                No external APIs approved. The CMS is operating in strict local-only mode.
              </span>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-md border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">API</th>
                    <th className="px-4 py-2.5 font-semibold">HTTPS Base URL</th>
                    <th className="px-4 py-2.5 font-semibold">Methods</th>
                    <th className="px-4 py-2.5 font-semibold">Status</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {apis.map((api) => (
                    <tr key={api.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 align-top">
                        <div className="font-semibold text-slate-900">{api.name}</div>
                        {api.description ? (
                          <div className="mt-0.5 text-[11px] text-slate-500">{api.description}</div>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 align-top font-mono text-[11px] text-slate-700 break-all">
                        {api.baseUrl}
                      </td>
                      <td className="px-4 py-3 align-top font-mono text-[11px] text-slate-600 whitespace-nowrap">
                        {api.allowedMethods.join(', ')}
                      </td>
                      <td className="px-4 py-3 align-top whitespace-nowrap">
                        <span
                          className={`font-medium ${
                            api.enabled ? 'text-emerald-700' : 'text-slate-500'
                          }`}
                        >
                          {api.enabled ? 'Allowed' : 'Disabled'}
                        </span>
                      </td>
                      <td className="px-4 py-3 align-top text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            disabled={!canWrite || busyId === api.id}
                            onClick={async () => {
                              setActionError(null);
                              setBusyId(api.id);
                              try {
                                const ok = await onToggle(api.id, !api.enabled);
                                if (!ok) setActionError(`Could not update status for "${api.name}".`);
                              } catch (err) {
                                setActionError(err instanceof Error ? err.message : `Failed to update "${api.name}".`);
                              } finally {
                                setBusyId(null);
                              }
                            }}
                            className="rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap cursor-pointer"
                          >
                            {busyId === api.id ? 'Updating...' : api.enabled ? 'Disable' : 'Enable'}
                          </button>
                          <button
                            type="button"
                            disabled={!canWrite || busyId === api.id}
                            aria-label={`Remove ${api.name}`}
                            onClick={() => {
                              setActionError(null);
                              setPendingRemove(api);
                            }}
                            className="inline-flex items-center rounded border border-red-200 bg-white p-1.5 text-red-600 hover:bg-red-50 disabled:opacity-40 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {pendingRemove ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="remove-external-api-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && busyId !== pendingRemove.id) {
              setPendingRemove(null);
            }
          }}
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <ShieldAlert className="h-5 w-5 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <h3 id="remove-external-api-title" className="text-sm font-semibold text-slate-900">
                    Remove External API?
                  </h3>
                  <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                    Removing <strong className="text-slate-900">{pendingRemove.name}</strong> revokes its allowlist entry for{' '}
                    <code className="font-mono text-[11px] break-all">{pendingRemove.baseUrl}</code>.
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close confirmation dialog"
                disabled={busyId === pendingRemove.id}
                onClick={() => setPendingRemove(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={busyId === pendingRemove.id}
                onClick={() => setPendingRemove(null)}
                className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyId === pendingRemove.id}
                onClick={async () => {
                  const target = pendingRemove;
                  setActionError(null);
                  setBusyId(target.id);
                  try {
                    const ok = await onRemove(target.id);
                    if (!ok) {
                      setActionError(`Could not remove "${target.name}".`);
                    }
                    setPendingRemove(null);
                  } catch (err) {
                    setActionError(err instanceof Error ? err.message : `Failed to remove "${target.name}".`);
                    setPendingRemove(null);
                  } finally {
                    setBusyId(null);
                  }
                }}
                className="rounded-md bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50 cursor-pointer"
              >
                {busyId === pendingRemove.id ? 'Removing...' : 'Remove API'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
