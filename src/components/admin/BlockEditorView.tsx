import React, { useEffect, useRef, useState } from 'react';
import { useValdevraRouter, useValdevraSearch } from '@/src/core/navigation';
import { parseQueryString } from '@/src/core/routing';
import { cmsRoutes, resolveBackTarget } from '@/src/core/routes';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Copy,
  ExternalLink,
  Eye,
  Globe,
  History,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  X,
} from '@/src/valdevra/iconsReact';
import {
  ValdevraErrorBoundary,
  ValdevraSlot,
  computeReadingTime,
  type ValdevraBlockDefinition,
  type ValdevraBlockInstance,
  type ValdevraContentEntry,
  type ValdevraContentStatus,
  type ValdevraLocale,
} from '@cmsvaldevra/sdk';
import { sanitizeHtml, sanitizeUrl } from '@/src/core/security/sanitizer';
import { BlockRenderer } from '@/src/themes/shared/BlockRenderer';
import { useValdevraStore } from '@/src/core/store';
import { resolveCoreProSettings } from '@/src/modules/core-pro';
import { ReviewArticleStudio } from './ReviewArticleStudio';

function createUniqueBlockId(
  type: string,
  seq: number,
  existingBlocks: readonly ValdevraBlockInstance[] = []
): string {
  const existingIds = new Set(existingBlocks.map((b) => b.id));
  let attempt = 0;
  while (true) {
    const suffix = Math.random().toString(36).slice(2, 6);
    const candidate = `blk-${Date.now().toString(36)}-${seq + attempt}-${suffix}-${type}`;
    if (!existingIds.has(candidate)) {
      return candidate;
    }
    attempt += 1;
  }
}

function instantiateBlock(
  def: ValdevraBlockDefinition,
  seq: number,
  existingBlocks: readonly ValdevraBlockInstance[] = []
): ValdevraBlockInstance {
  return {
    id: createUniqueBlockId(def.type, seq, existingBlocks),
    type: def.type,
    data: structuredClone(def.defaultData),
  };
}

function toLocalDateTimeInput(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function serializeEditableEntry(entry: ValdevraContentEntry | null | undefined): string {
  if (!entry) return '';
  return JSON.stringify({
    title: entry.title,
    slug: entry.slug,
    status: entry.status,
    scheduledAt: entry.scheduledAt ?? null,
    fields: entry.fields,
    blocks: entry.blocks,
    i18n: entry.i18n,
  });
}

interface BlockEditorViewProps {
  entryId: string;
}

export function BlockEditorView({ entryId }: BlockEditorViewProps) {
  const router = useValdevraRouter();
  const { kernel, snapshot, activeProjectId } = useValdevraStore();
  const projectId = activeProjectId ?? snapshot?.rootProjectId ?? null;
  const sourceEntry = snapshot?.entries.find((e) => e.id === entryId);
  const [trackedSource, setTrackedSource] = useState<ValdevraContentEntry | undefined>(sourceEntry);
  const [trackedEntryId, setTrackedEntryId] = useState<string>(entryId);
  const [draft, setDraft] = useState<ValdevraContentEntry | null>(() =>
    sourceEntry ? structuredClone(sourceEntry) : null
  );
  const [baselineSignature, setBaselineSignature] = useState<string>(() =>
    serializeEditableEntry(sourceEntry)
  );
  const [remoteUpdatePending, setRemoteUpdatePending] = useState(false);
  const [pendingRollbackRevId, setPendingRollbackRevId] = useState<string | null>(null);
  const [locale, setLocale] = useState<ValdevraLocale>('en');
  const [revisionNote, setRevisionNote] = useState('');
  const [showRevisions, setShowRevisions] = useState(false);
  const [previewMode, setPreviewMode] = useState(false);
  const [saving, setSaving] = useState(false);
  const blockSeqRef = useRef(0);
  const saveButtonRef = useRef<HTMLButtonElement | null>(null);

  const isDirty = Boolean(draft) && serializeEditableEntry(draft) !== baselineSignature;

  const fromParam = parseQueryString(useValdevraSearch()).from;
  const resolvedBack = resolveBackTarget(fromParam, {
    label: 'Content Engine',
    href: projectId ? cmsRoutes.projectContent(projectId) : cmsRoutes.content(),
  });
  const backTarget =
    projectId && resolvedBack.href === '/admin/content'
      ? { ...resolvedBack, href: cmsRoutes.projectContent(projectId) }
      : resolvedBack;

  if (entryId !== trackedEntryId) {
    setTrackedEntryId(entryId);
    setTrackedSource(sourceEntry);
    setDraft(sourceEntry ? structuredClone(sourceEntry) : null);
    setBaselineSignature(serializeEditableEntry(sourceEntry));
    setRemoteUpdatePending(false);
    setPendingRollbackRevId(null);
  } else if (sourceEntry !== trackedSource) {
    setTrackedSource(sourceEntry);
    if (sourceEntry) {
      if (isDirty) {
        setRemoteUpdatePending(true);
      } else {
        setDraft(structuredClone(sourceEntry));
        setBaselineSignature(serializeEditableEntry(sourceEntry));
        setRemoteUpdatePending(false);
      }
    }
  }

  useEffect(() => {
    if (!isDirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isDirty]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (saveButtonRef.current && !saveButtonRef.current.disabled) {
          saveButtonRef.current.click();
        }
      } else if (e.key === 'Escape' && pendingRollbackRevId) {
        setPendingRollbackRevId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pendingRollbackRevId]);

  if (!kernel || !snapshot) return null;

  if (!draft) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-8 space-y-3">
        <p className="text-sm font-medium text-slate-900">Content entry not found.</p>
        <button
          type="button"
          onClick={() => router.push(backTarget.href)}
          className="rounded-md bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white"
        >
          Back to {backTarget.label}
        </button>
      </div>
    );
  }

  const contentType = snapshot.contentTypes.find((c) => c.id === draft.typeId);
  const canWrite = kernel.can('content:write');
  const defaultLocale = snapshot.siteSettings.defaultLocale;
  const isDefaultLocale = locale === defaultLocale;

  const activeTitle = isDefaultLocale
    ? draft.title
    : (draft.i18n[locale]?.title ?? '');

  const activeFields = isDefaultLocale
    ? draft.fields
    : { ...draft.fields, ...(draft.i18n[locale]?.fields ?? {}) };

  const activeBlocks = isDefaultLocale
    ? draft.blocks
    : (draft.i18n[locale]?.blocks ?? draft.blocks);

  const updateTitle = (val: string) => {
    if (isDefaultLocale) {
      setDraft({ ...draft, title: val });
    } else {
      setDraft({
        ...draft,
        i18n: {
          ...draft.i18n,
          [locale]: { ...(draft.i18n[locale] ?? {}), title: val },
        },
      });
    }
  };

  const updateField = (key: string, val: unknown) => {
    setDraft((prev) => {
      if (!prev) return prev;
      if (isDefaultLocale) {
        return { ...prev, fields: { ...prev.fields, [key]: val } };
      }
      const prevLoc = prev.i18n[locale] ?? {};
      return {
        ...prev,
        i18n: {
          ...prev.i18n,
          [locale]: {
            ...prevLoc,
            fields: { ...(prevLoc.fields ?? {}), [key]: val },
          },
        },
      };
    });
  };

  const updateFieldsBatch = (patch: Record<string, unknown>) => {
    setDraft((prev) => {
      if (!prev) return prev;
      if (isDefaultLocale) {
        return { ...prev, fields: { ...prev.fields, ...patch } };
      }
      const prevLoc = prev.i18n[locale] ?? {};
      return {
        ...prev,
        i18n: {
          ...prev.i18n,
          [locale]: {
            ...prevLoc,
            fields: { ...(prevLoc.fields ?? {}), ...patch },
          },
        },
      };
    });
  };

  const handleInsertVideoBlock = (
    videoUrl: string,
    title: string,
    role: string,
    duration: string
  ) => {
    blockSeqRef.current += 1;
    const newBlock: ValdevraBlockInstance = {
      id: createUniqueBlockId('video', blockSeqRef.current, activeBlocks),
      type: 'video',
      data: {
        url: videoUrl,
        title,
        role,
        duration,
        caption: '',
      },
    };
    setBlocksForLocale([...activeBlocks, newBlock]);
    kernel.notify({
      title: 'Social Video block added',
      description: 'Move it anywhere inside the Block Canvas, or set Video Placement to Manual.',
      variant: 'success',
    });
  };

  const setBlocksForLocale = (nextBlocks: ValdevraBlockInstance[]) => {
    if (isDefaultLocale) {
      setDraft({ ...draft, blocks: nextBlocks });
    } else {
      const prevLoc = draft.i18n[locale] ?? {};
      setDraft({
        ...draft,
        i18n: {
          ...draft.i18n,
          [locale]: { ...prevLoc, blocks: nextBlocks },
        },
      });
    }
  };

  const addBlock = (type: string) => {
    const def = snapshot.blocks.find((b) => b.type === type);
    if (!def) return;
    blockSeqRef.current += 1;
    setBlocksForLocale([...activeBlocks, instantiateBlock(def, blockSeqRef.current, activeBlocks)]);
  };

  const moveBlock = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= activeBlocks.length) return;
    const copy = [...activeBlocks];
    const current = copy[index];
    const swap = copy[target];
    if (!current || !swap) return;
    copy[index] = swap;
    copy[target] = current;
    setBlocksForLocale(copy);
  };

  const duplicateBlock = (index: number) => {
    const target = activeBlocks[index];
    if (!target) return;
    blockSeqRef.current += 1;
    const cloned: ValdevraBlockInstance = {
      id: createUniqueBlockId(target.type, blockSeqRef.current, activeBlocks),
      type: target.type,
      data: structuredClone(target.data),
    };
    const next = [...activeBlocks];
    next.splice(index + 1, 0, cloned);
    setBlocksForLocale(next);
  };

  const normalizedSlug = draft.slug.startsWith('/') ? draft.slug.trim() : `/${draft.slug.trim()}`;
  const duplicateSlugEntry = snapshot.entries.find(
    (e) => e.id !== draft.id && e.slug.toLowerCase() === normalizedSlug.toLowerCase()
  );

  const handleAutoSlug = () => {
    const prefix = contentType?.slugPrefix ?? '/posts/';
    const cleanPrefix = prefix === '/' ? '/' : prefix.endsWith('/') ? prefix : `${prefix}/`;
    const base = (activeTitle || 'untitled')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    setDraft({
      ...draft,
      slug: cleanPrefix === '/' ? `/${base || 'page'}` : `${cleanPrefix}${base || 'entry'}`,
    });
  };

  const coreProSettings = resolveCoreProSettings(snapshot.pluginSettings);
  const enforceRevisionNotes = Boolean(coreProSettings.enforceRevisionNotes);
  const defaultBlockType = coreProSettings.defaultBlockType;
  const defaultBlockDef =
    snapshot.blocks.find((b) => b.type === defaultBlockType) ?? snapshot.blocks[0];
  const orderedBlocks = [...snapshot.blocks].sort((a, b) => {
    if (a.type === defaultBlockType) return -1;
    if (b.type === defaultBlockType) return 1;
    return 0;
  });

  const handleSave = async () => {
    if (!canWrite) {
      kernel.notify({
        title: 'Permission Denied',
        description: 'Active role lacks content:write permission.',
        variant: 'error',
      });
      return;
    }
    if (duplicateSlugEntry) {
      kernel.notify({
        title: 'Slug conflict detected',
        description: `"${normalizedSlug}" is already used by "${duplicateSlugEntry.title}".`,
        variant: 'error',
      });
      return;
    }
    if (enforceRevisionNotes && !revisionNote.trim()) {
      kernel.notify({
        title: 'Revision note required',
        description: 'Admin Governance requires a revision note before saving changes.',
        variant: 'error',
      });
      return;
    }
    if (
      draft.status === 'scheduled' &&
      (!draft.scheduledAt || Number.isNaN(new Date(draft.scheduledAt).getTime()))
    ) {
      kernel.notify({
        title: 'Scheduled publish time required',
        description: 'Select a valid Publish At date & time before saving a scheduled entry.',
        variant: 'error',
      });
      return;
    }
    setSaving(true);
    try {
      const saved = await kernel.saveEntry(
        { ...draft, slug: normalizedSlug },
        revisionNote.trim() || undefined
      );
      setDraft(structuredClone(saved));
      setBaselineSignature(serializeEditableEntry(saved));
      setRemoteUpdatePending(false);
      setRevisionNote('');
      kernel.notify({ title: 'Entry saved & revision recorded', variant: 'success' });
    } catch (err) {
      kernel.notify({
        title: 'Unable to save entry',
        description: err instanceof Error ? err.message : String(err),
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleRollback = async (revisionId: string) => {
    try {
      const restored = await kernel.rollbackEntryRevision(draft.id, revisionId);
      if (restored) {
        setDraft(structuredClone(restored));
        setBaselineSignature(serializeEditableEntry(restored));
        setRemoteUpdatePending(false);
        setShowRevisions(false);
        setPendingRollbackRevId(null);
        kernel.notify({ title: 'Rolled back to selected revision', variant: 'success' });
      }
    } catch (err) {
      kernel.notify({
        title: 'Unable to roll back revision',
        description: err instanceof Error ? err.message : String(err),
        variant: 'error',
      });
    }
  };

  const pendingRollbackRev = pendingRollbackRevId
    ? draft.revisions.find((r) => r.id === pendingRollbackRevId) ?? null
    : null;

  return (
    <div className="space-y-6">
      {/* Editor Toolbar */}
      <div className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-3 sm:p-4 lg:flex-row lg:items-center lg:justify-between min-w-0">
        <div className="flex flex-wrap items-center gap-2 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={() => router.push(backTarget.href)}
            className="inline-flex shrink-0 items-center gap-1 rounded border border-slate-200 px-2.5 py-2 sm:py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            {backTarget.label}
          </button>
          <div className="min-w-0 truncate text-xs text-slate-500 flex items-center gap-2">
            <span className="truncate">
              <span className="font-semibold text-slate-900">{contentType?.singularName ?? draft.typeId}</span>{' '}
              · <span className="font-mono">{draft.slug}</span>
            </span>
            {isDirty ? (
              <span className="inline-flex shrink-0 items-center rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[11px] font-semibold text-amber-800">
                Unsaved
              </span>
            ) : (
              <span className="inline-flex shrink-0 items-center rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">
                Saved
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <ValdevraSlot
            name="editor.toolbar"
            context={{
              surface: 'admin',
              entry: draft,
              contentType,
              locale,
              onUpdateEntry: (patch) => setDraft((prev) => (prev ? { ...prev, ...patch } : prev)),
            }}
          />

          <label className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700">
            <Globe className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
            <select
              aria-label="Editing locale"
              value={locale}
              onChange={(e) => setLocale(e.target.value as ValdevraLocale)}
              className="bg-transparent focus:outline-none"
            >
              <option value="en">EN (Primary)</option>
              <option value="fr">FR (i18n)</option>
              <option value="es">ES (i18n)</option>
              <option value="de">DE (i18n)</option>
            </select>
          </label>

          <button
            type="button"
            onClick={() => setPreviewMode((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium ${
              previewMode
                ? 'border-blue-600 bg-blue-50 text-blue-800'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {previewMode ? (
              <>
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                Back to Edit
              </>
            ) : (
              <>
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                Live Preview
              </>
            )}
          </button>

          {draft.status === 'published' ? (
            <a
              href={sanitizeUrl(draft.slug)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              View Live
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          ) : null}

          <button
            type="button"
            onClick={() => setShowRevisions((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <History className="h-3.5 w-3.5" aria-hidden="true" />
            Revisions ({draft.revisions.length})
          </button>

          <button
            ref={saveButtonRef}
            type="button"
            disabled={!canWrite || saving}
            onClick={() => void handleSave()}
            title="Save changes (Ctrl+S / Cmd+S)"
            className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
          >
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            {saving ? 'Saving...' : isDirty ? 'Save Changes*' : 'Save Changes'}
          </button>
        </div>
      </div>

      {!canWrite ? (
        <div className="rounded-md border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-900">
          Read-only preview: Active role lacks <code className="font-mono">content:write</code> permission to publish or save changes.
        </div>
      ) : null}

      {remoteUpdatePending && sourceEntry ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs text-blue-900"
        >
          <span>
            This entry was updated in another session while you have unsaved edits. Save to keep your draft, or reload the latest version.
          </span>
          <button
            type="button"
            onClick={() => {
              setDraft(structuredClone(sourceEntry));
              setBaselineSignature(serializeEditableEntry(sourceEntry));
              setRemoteUpdatePending(false);
            }}
            className="shrink-0 rounded border border-blue-300 bg-white px-2.5 py-1 text-xs font-semibold text-blue-800 hover:bg-blue-100"
          >
            Reload Latest
          </button>
        </div>
      ) : null}

      {/* Main Split Editor */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 min-w-0">
        <div className="min-w-0 lg:col-span-8 space-y-6">
          {/* Title & Slug */}
          <div className="rounded-lg border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
            <label className="block text-xs font-medium text-slate-600">
              {isDefaultLocale ? 'Entry Title' : `Localized Title (${locale.toUpperCase()})`}
              <input
                type="text"
                value={activeTitle}
                onChange={(e) => updateTitle(e.target.value)}
                placeholder="Enter entry title..."
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-lg font-bold text-slate-900"
              />
            </label>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label htmlFor="valdevra-entry-slug" className="text-xs font-medium text-slate-600">
                    URL Slug
                  </label>
                  <button
                    type="button"
                    onClick={handleAutoSlug}
                    className="text-[11px] font-medium text-blue-700 hover:underline"
                  >
                    Sync from Title
                  </button>
                </div>
                <input
                  id="valdevra-entry-slug"
                  type="text"
                  value={draft.slug}
                  onChange={(e) => setDraft({ ...draft, slug: e.target.value })}
                  className={`w-full rounded-md border px-3 py-1.5 font-mono text-xs text-slate-900 ${
                    duplicateSlugEntry ? 'border-red-400 bg-red-50/40' : 'border-slate-300'
                  }`}
                />
                {duplicateSlugEntry ? (
                  <p className="text-[11px] text-red-700">
                    Conflicts with &ldquo;{duplicateSlugEntry.title}&rdquo;. Choose a unique URL slug.
                  </p>
                ) : null}
              </div>

              <label className="block text-xs font-medium text-slate-600">
                Revision Note {enforceRevisionNotes ? '(required)' : '(optional)'}
                <input
                  type="text"
                  required={enforceRevisionNotes}
                  value={revisionNote}
                  onChange={(e) => setRevisionNote(e.target.value)}
                  placeholder={enforceRevisionNotes ? 'Required governance note...' : 'Describe this edit...'}
                  className={`mt-1 w-full rounded-md border px-3 py-1.5 text-xs text-slate-900 ${
                    enforceRevisionNotes && !revisionNote.trim()
                      ? 'border-amber-400 bg-amber-50/30'
                      : 'border-slate-300'
                  }`}
                />
              </label>
            </div>
          </div>

          {/* Dynamic Content Type Schema Fields */}
          {contentType && contentType.fields.length > 0 ? (
            <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
              <h2 className="text-sm font-semibold text-slate-900">
                {contentType.singularName} Fields
              </h2>
              <div className="grid gap-4 sm:grid-cols-2">
                {contentType.fields.map((field) => {
                  const val = activeFields[field.key];
                  const customFieldDef = snapshot.fieldTypes.find((ft) => ft.type === field.type);

                  if (customFieldDef) {
                    const CustomFieldComp = customFieldDef.Component;
                    return (
                      <div key={field.key} className="space-y-1">
                        <ValdevraErrorBoundary
                          sourceLabel={`Field Type "${customFieldDef.type}"`}
                          pluginId={customFieldDef.registeredBy}
                          onDisablePlugin={(id) => kernel.deactivatePlugin(id)}
                        >
                          <CustomFieldComp
                            field={field}
                            value={val}
                            onChange={(nextVal) => updateField(field.key, nextVal)}
                          />
                        </ValdevraErrorBoundary>
                      </div>
                    );
                  }

                  if (field.type === 'select' && field.options) {
                    return (
                      <label key={field.key} className="block text-xs font-medium text-slate-700">
                        {field.label}
                        <select
                          value={typeof val === 'string' ? val : ''}
                          onChange={(e) => updateField(field.key, e.target.value)}
                          className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900"
                        >
                          {field.options.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </label>
                    );
                  }

                  if (field.type === 'textarea' || field.type === 'richtext') {
                    return (
                      <label
                        key={field.key}
                        className="block text-xs font-medium text-slate-700 sm:col-span-2"
                      >
                        {field.label}
                        <textarea
                          rows={field.type === 'richtext' ? 4 : 2}
                          value={typeof val === 'string' ? val : ''}
                          onChange={(e) => updateField(field.key, e.target.value)}
                          className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-900"
                        />
                      </label>
                    );
                  }

                  if (field.type === 'date') {
                    return (
                      <label key={field.key} className="block text-xs font-medium text-slate-700">
                        {field.label}
                        <input
                          type="date"
                          value={typeof val === 'string' ? val : ''}
                          onChange={(e) => updateField(field.key, e.target.value)}
                          className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-900"
                        />
                      </label>
                    );
                  }

                  if (field.type === 'media') {
                    return (
                      <label key={field.key} className="block text-xs font-medium text-slate-700">
                        {field.label}
                        <select
                          value={typeof val === 'string' ? val : ''}
                          onChange={(e) => updateField(field.key, e.target.value)}
                          className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                        >
                          <option value="">None</option>
                          {snapshot.media.map((m) => (
                            <option key={m.id} value={m.url}>
                              {m.filename}
                            </option>
                          ))}
                        </select>
                      </label>
                    );
                  }

                  if (field.type === 'boolean') {
                    return (
                      <label
                        key={field.key}
                        className="flex items-center justify-between rounded border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700"
                      >
                        <span>{field.label}</span>
                        <input
                          type="checkbox"
                          checked={Boolean(val)}
                          onChange={(e) => updateField(field.key, e.target.checked)}
                        />
                      </label>
                    );
                  }

                  return (
                    <label key={field.key} className="block text-xs font-medium text-slate-700">
                      {field.label}
                      <input
                        type="text"
                        value={typeof val === 'string' ? val : ''}
                        onChange={(e) => updateField(field.key, e.target.value)}
                        className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-900"
                      />
                    </label>
                  );
                })}
              </div>
            </div>
          ) : null}

          {/* Review, Video & Affiliate Studio (Pro configurator for review articles) */}
          <ReviewArticleStudio
            key={`${draft.id}-${locale}`}
            activeFields={activeFields}
            entryTypeId={draft.typeId}
            media={snapshot.media}
            onUpdateField={updateField}
            onBatchUpdateFields={updateFieldsBatch}
            onInsertVideoBlock={handleInsertVideoBlock}
          />

          {/* Modular Block Editor / Live Preview */}
          <div className="rounded-lg border border-slate-200 bg-white p-4 sm:p-5 space-y-4 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <h2 className="text-sm font-semibold text-slate-900">
                {previewMode ? 'Sanitized Block Preview' : `Block Canvas (${activeBlocks.length})`}
              </h2>
              {!previewMode ? (
                <div className="flex flex-wrap gap-1.5">
                  {orderedBlocks.map((def) => {
                    const isDefault = def.type === defaultBlockType;
                    return (
                      <button
                        key={def.type}
                        type="button"
                        onClick={() => addBlock(def.type)}
                        title={
                          isDefault
                            ? `Default block from Core Pro settings (${def.label})`
                            : `Add ${def.label} block`
                        }
                        className={`inline-flex items-center gap-1 rounded border px-2.5 py-1 text-xs font-medium ${
                          isDefault
                            ? 'border-slate-900 bg-slate-900 text-white hover:bg-slate-800'
                            : 'border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <Plus className="h-3 w-3" aria-hidden="true" />
                        {def.label}
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </div>

            {previewMode ? (
              <div
                data-valdevra-surface="frontend"
                style={{
                  ...kernel.getFrontendTokenStyles(),
                  backgroundColor: 'var(--valdevra-bg)',
                  color: 'var(--valdevra-text)',
                  fontFamily: 'var(--valdevra-font-body)',
                  borderColor: 'var(--valdevra-border)',
                  borderRadius: 'var(--valdevra-radius-card)',
                }}
                className="border p-6 sm:p-8 space-y-6"
              >
                <div className="space-y-3 border-b pb-5" style={{ borderColor: 'var(--valdevra-border)' }}>
                  <div className="flex flex-wrap items-center gap-2 font-mono text-xs" style={{ color: 'var(--valdevra-text-muted)' }}>
                    <span>{typeof activeFields.category === 'string' && activeFields.category ? activeFields.category : contentType?.singularName ?? draft.typeId}</span>
                    <span aria-hidden="true">·</span>
                    <span>{computeReadingTime(activeBlocks).label}</span>
                    <span aria-hidden="true">·</span>
                    <span>{locale.toUpperCase()}</span>
                  </div>
                  <h1
                    className="text-3xl font-bold tracking-tight text-balance"
                    style={{ fontFamily: 'var(--valdevra-font-display)' }}
                  >
                    {activeTitle || 'Untitled Entry'}
                  </h1>
                  {typeof activeFields.excerpt === 'string' && activeFields.excerpt.trim() ? (
                    <p className="text-sm sm:text-base leading-relaxed" style={{ color: 'var(--valdevra-text-muted)' }}>
                      {activeFields.excerpt}
                    </p>
                  ) : null}
                </div>
                {typeof activeFields.featuredImage === 'string' && activeFields.featuredImage.trim() ? (
                  <div
                    className="overflow-hidden border aspect-[16/8]"
                    style={{
                      borderColor: 'var(--valdevra-border)',
                      borderRadius: 'var(--valdevra-radius-card)',
                    }}
                  >
                    <img
                      src={sanitizeUrl(activeFields.featuredImage.trim())}
                      alt={activeTitle || 'Entry cover preview'}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  </div>
                ) : null}
                {activeBlocks.length === 0 ? (
                  <p className="text-xs" style={{ color: 'var(--valdevra-text-muted)' }}>
                    No blocks to preview yet.
                  </p>
                ) : (
                  <BlockRenderer
                    blocks={activeBlocks}
                    definitions={snapshot.blocks}
                    sanitizeHtml={sanitizeHtml}
                    sanitizeUrl={sanitizeUrl}
                  />
                )}
              </div>
            ) : activeBlocks.length === 0 ? (
              <div className="py-6 text-center space-y-3">
                <p className="text-xs text-slate-500">
                  No blocks yet. Add a block above or start with your configured default block.
                </p>
                {defaultBlockDef ? (
                  <button
                    type="button"
                    onClick={() => addBlock(defaultBlockDef.type)}
                    className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    Add Default {defaultBlockDef.label} Block
                  </button>
                ) : null}
              </div>
            ) : (
              <div className="space-y-4">
                {activeBlocks.map((block, index) => {
                  const def = snapshot.blocks.find((b) => b.type === block.type);
                  const EditorComp = def?.EditorComponent;

                  return (
                    <div
                      key={block.id}
                      className="rounded-lg border border-slate-200 bg-slate-50/40 p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-xs font-semibold text-slate-600 truncate">
                          {def?.label ?? block.type}
                        </span>
                        <div className="flex items-center gap-1.5 sm:gap-1 shrink-0">
                          <button
                            type="button"
                            aria-label="Move block up"
                            onClick={() => moveBlock(index, -1)}
                            disabled={index === 0}
                            className="inline-flex h-8 w-8 sm:h-6 sm:w-6 items-center justify-center rounded border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-30"
                          >
                            <ArrowUp className="h-3.5 w-3.5 sm:h-3 sm:w-3" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            aria-label="Move block down"
                            onClick={() => moveBlock(index, 1)}
                            disabled={index === activeBlocks.length - 1}
                            className="inline-flex h-8 w-8 sm:h-6 sm:w-6 items-center justify-center rounded border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-30"
                          >
                            <ArrowDown className="h-3.5 w-3.5 sm:h-3 sm:w-3" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            aria-label="Duplicate block"
                            onClick={() => duplicateBlock(index)}
                            className="inline-flex h-8 w-8 sm:h-6 sm:w-6 items-center justify-center rounded border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                            title="Duplicate block"
                          >
                            <Copy className="h-3.5 w-3.5 sm:h-3 sm:w-3" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            aria-label="Remove block"
                            onClick={() =>
                              setBlocksForLocale(activeBlocks.filter((b) => b.id !== block.id))
                            }
                            className="inline-flex h-8 w-8 sm:h-6 sm:w-6 items-center justify-center rounded border border-red-200 bg-white text-red-700 hover:bg-red-50"
                          >
                            <Trash2 className="h-3.5 w-3.5 sm:h-3 sm:w-3" aria-hidden="true" />
                          </button>
                        </div>
                      </div>

                      {EditorComp ? (
                        <ValdevraErrorBoundary
                          sourceLabel={`Editor Block "${block.type}"`}
                          pluginId={def?.registeredBy}
                        >
                          <EditorComp
                            block={block}
                            media={snapshot.media}
                            onChange={(nextData) =>
                              setBlocksForLocale(
                                activeBlocks.map((b) =>
                                  b.id === block.id ? { ...b, data: nextData } : b
                                )
                              )
                            }
                          />
                        </ValdevraErrorBoundary>
                      ) : (
                        <p className="text-xs text-slate-500">Unknown block type: {block.type}</p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right Sidebar: Workflow + Plugin Slots + Revisions */}
        <aside className="min-w-0 lg:col-span-4 space-y-5">
          <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900">Publishing Workflow</h2>
            <label className="block text-xs font-medium text-slate-700">
              Lifecycle Status
              <select
                value={draft.status}
                onChange={(e) =>
                  setDraft({ ...draft, status: e.target.value as ValdevraContentStatus })
                }
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                <option value="draft">Draft</option>
                <option value="published">Published</option>
                <option value="scheduled">Scheduled</option>
                <option value="archived">Archived</option>
              </select>
            </label>

            {draft.status === 'scheduled' ? (
              <label className="block text-xs font-medium text-slate-700">
                Publish At
                <input
                  type="datetime-local"
                  value={toLocalDateTimeInput(draft.scheduledAt)}
                  onChange={(e) => {
                    const parsed = e.target.value ? new Date(e.target.value) : null;
                    setDraft({
                      ...draft,
                      scheduledAt:
                        parsed && !Number.isNaN(parsed.getTime()) ? parsed.toISOString() : undefined,
                    });
                  }}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs text-slate-900"
                />
              </label>
            ) : null}
          </div>

          {/* Plugin Sidebar Slot (valdevra-seo-pro injects here) */}
          <div className="min-w-0 valdevra-slot-region">
            <ValdevraSlot
              name="editor.sidebar"
              context={{
                surface: 'admin',
                entry: draft,
                contentType,
                locale,
                onUpdateEntry: (patch) => setDraft((prev) => (prev ? { ...prev, ...patch } : prev)),
              }}
              className="space-y-4"
            />
          </div>

          {/* Revision History Drawer */}
          {showRevisions ? (
            <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
              <h2 className="text-sm font-semibold text-slate-900">Revision History</h2>
              {draft.revisions.length === 0 ? (
                <p className="text-xs text-slate-500">No revisions saved yet.</p>
              ) : (
                <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
                  {draft.revisions.map((rev) => (
                    <div key={rev.id} className="py-2.5 flex items-start justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900">
                          v{rev.version} · {rev.note ?? 'Snapshot'}
                        </p>
                        <p className="font-mono text-[11px] text-slate-500">
                          {new Date(rev.createdAt).toLocaleString()}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={!canWrite}
                        onClick={() => setPendingRollbackRevId(rev.id)}
                        className="inline-flex shrink-0 items-center gap-1 rounded border border-slate-300 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                      >
                        <RotateCcw className="h-3 w-3" aria-hidden="true" />
                        Rollback
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : null}
        </aside>
      </div>

      {pendingRollbackRev ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="valdevra-rollback-title"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="valdevra-rollback-title" className="text-base font-bold text-slate-900">
                  Roll back to v{pendingRollbackRev.version}?
                </h2>
                <p className="mt-1 text-xs text-slate-600">
                  {pendingRollbackRev.note ?? 'Snapshot'} ·{' '}
                  {new Date(pendingRollbackRev.createdAt).toLocaleString()}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close rollback confirmation"
                onClick={() => setPendingRollbackRevId(null)}
                className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <p className="text-xs text-slate-600">
              {isDirty
                ? 'Your current unsaved changes will be replaced by this revision, and a new rollback revision will be recorded.'
                : 'A new revision will be recorded with the restored title, slug, fields, and blocks.'}
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingRollbackRevId(null)}
                className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleRollback(pendingRollbackRev.id)}
                className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Confirm Rollback
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
