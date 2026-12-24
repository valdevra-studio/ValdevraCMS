import React, { useState } from 'react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  FileCode2,
  PackagePlus,
  ShieldCheck,
  Sparkles,
  Wand2,
} from '@/src/valdevra/iconsReact';
import { PACKAGE_CATEGORIES } from '../catalog/packages150';
import type { PackagesRegistryController } from '../core/registryController';
import type {
  BuilderPackageRecommendation,
  PackageCategoryId,
  PackageFactoryDraft,
} from '../core/types';

export function PackageFactoryPanel({
  drafts,
  projectId,
  controller,
  onNotice,
}: {
  drafts: readonly PackageFactoryDraft[];
  projectId: string;
  controller: PackagesRegistryController;
  onNotice: (message: string, tone?: 'ok' | 'err') => void;
}) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState<PackageCategoryId>('business');
  const [description, setDescription] = useState('');
  const [version, setVersion] = useState('1.0.0');
  const [requiredDepsInput, setRequiredDepsInput] = useState('app-core-services');
  const [selectedFileIndex, setSelectedFileIndex] = useState(0);
  const [activeDraftId, setActiveDraftId] = useState<string | null>(null);

  const [builderPrompt, setBuilderPrompt] = useState(
    'Build an e-commerce store with user authentication, product catalog, cart, orders, and analytics dashboard.'
  );
  const [recommendations, setRecommendations] = useState<BuilderPackageRecommendation[]>([]);

  const selectedDraft =
    drafts.find((d) => d.id === activeDraftId) ?? drafts[0] ?? null;

  const handleGenerate = (e: React.FormEvent) => {
    e.preventDefault();
    const res = controller.createFactoryDraft({
      name,
      category,
      description,
      version,
      requiredDeps: requiredDepsInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    });
    if (res.ok && res.draft) {
      setActiveDraftId(res.draft.id);
      setSelectedFileIndex(0);
      setName('');
      setDescription('');
      onNotice(res.detail ?? 'Generated package draft.', 'ok');
    } else {
      onNotice(res.error ?? 'Failed to generate package.', 'err');
    }
  };

  return (
    <div className="space-y-6">
      {/* Package Factory */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <PackagePlus className="h-5 w-5 text-indigo-500" aria-hidden="true" />
            <h2 className="text-base font-semibold">Valdevra Package Factory</h2>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Generate native Valdevra.js application package bundles with manifests, typed contracts, settings, unit test scaffolds, docs, duplicate detection, and static security scanning. Approval is required before publishing into the Registry catalog.
          </p>
        </div>

        <form onSubmit={handleGenerate} className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="space-y-1">
            <label htmlFor="factory-name" className="font-medium">
              Package Name
            </label>
            <input
              id="factory-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Loyalty Rewards Engine"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="factory-category" className="font-medium">
              Category
            </label>
            <select
              id="factory-category"
              value={category}
              onChange={(e) => setCategory(e.target.value as PackageCategoryId)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
            >
              {PACKAGE_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} — {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1 sm:col-span-2">
            <label htmlFor="factory-description" className="font-medium">
              Functional Description
            </label>
            <textarea
              id="factory-description"
              required
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe services, permissions, and capabilities to generate..."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="factory-version" className="font-medium">
              Initial Version (SemVer)
            </label>
            <input
              id="factory-version"
              type="text"
              value={version}
              onChange={(e) => setVersion(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="factory-deps" className="font-medium">
              Required Dependencies (comma-separated IDs)
            </label>
            <input
              id="factory-deps"
              type="text"
              value={requiredDepsInput}
              onChange={(e) => setRequiredDepsInput(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono"
            />
          </div>
          <div className="sm:col-span-2">
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-indigo-600 px-4 py-2 font-medium text-white cursor-pointer"
            >
              <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Generate Draft Bundle</span>
            </button>
          </div>
        </form>

        {selectedDraft && (
          <div className="border-t border-slate-200 dark:border-slate-800 pt-4 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <h3 className="text-sm font-semibold">
                  Draft: {selectedDraft.name} ({selectedDraft.id}@{selectedDraft.version})
                </h3>
                <p className="text-slate-500 font-mono">Digest: {selectedDraft.checksum}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {!selectedDraft.approved && !selectedDraft.published && (
                  <button
                    type="button"
                    onClick={() => {
                      const res = controller.approveFactoryDraft(selectedDraft.id);
                      onNotice(res.ok ? res.detail ?? 'Approved.' : res.error ?? 'Blocked.', res.ok ? 'ok' : 'err');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 font-medium text-white cursor-pointer"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Approve Draft</span>
                  </button>
                )}
                {selectedDraft.approved && !selectedDraft.published && (
                  <button
                    type="button"
                    onClick={() => {
                      const res = controller.publishFactoryDraft(selectedDraft.id);
                      onNotice(res.ok ? res.detail ?? 'Published.' : res.error ?? 'Publish failed.', res.ok ? 'ok' : 'err');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 font-medium text-white cursor-pointer"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Publish to Catalog</span>
                  </button>
                )}
                {selectedDraft.published && (
                  <span className="font-medium text-emerald-600 dark:text-emerald-400">
                    Published (inactive by default)
                  </span>
                )}
              </div>
            </div>

            {selectedDraft.duplicateMatches.length > 0 && (
              <div className="rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/30 p-3 space-y-1">
                <p className="font-semibold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                  <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                  Potential Catalog Overlaps Detected
                </p>
                {selectedDraft.duplicateMatches.map((m) => (
                  <p key={m.id} className="text-amber-800/90 dark:text-amber-200/90">
                    <code>{m.id}</code> ({m.name}) — {Math.round(m.score * 100)}% similarity · {m.reason}
                  </p>
                ))}
              </div>
            )}

            <div className="flex flex-wrap gap-1.5">
              {selectedDraft.files.map((f, idx) => (
                <button
                  key={f.path}
                  type="button"
                  onClick={() => setSelectedFileIndex(idx)}
                  className={`inline-flex items-center gap-1 rounded border px-2.5 py-1 font-mono cursor-pointer ${
                    selectedFileIndex === idx
                      ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <FileCode2 className="h-3 w-3" aria-hidden="true" />
                  <span>{f.path}</span>
                </button>
              ))}
            </div>
            {selectedDraft.files[selectedFileIndex] && (
              <pre className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-950 text-slate-100 p-3 font-mono text-[11px] leading-relaxed">
                {selectedDraft.files[selectedFileIndex].content}
              </pre>
            )}
          </div>
        )}
      </section>

      {/* AI Builder Discovery Bridge */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Bot className="h-5 w-5 text-indigo-500" aria-hidden="true" />
            <h2 className="text-base font-semibold">AI Engineering Builder — Minimal Package Plan</h2>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Recommends only the minimal required Registry packages matching an application specification. Never installs all 150 packages automatically.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          <label htmlFor="builder-prompt-input" className="sr-only">
            Application requirements prompt
          </label>
          <input
            id="builder-prompt-input"
            type="text"
            value={builderPrompt}
            onChange={(e) => setBuilderPrompt(e.target.value)}
            className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
          />
          <button
            type="button"
            onClick={() => setRecommendations(controller.recommendForBuilder(builderPrompt, projectId))}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white shrink-0 cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Analyze Requirements</span>
          </button>
        </div>

        {recommendations.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs text-slate-500">
              Recommended {recommendations.length} minimal package(s) in dependency order for project &quot;{projectId}&quot;:
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {recommendations.map((rec) => (
                <div
                  key={rec.packageId}
                  className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 flex items-start justify-between gap-3 text-xs"
                >
                  <div className="space-y-0.5 min-w-0">
                    <p className="font-semibold truncate">{rec.name}</p>
                    <p className="font-mono text-slate-500 truncate">{rec.packageId}</p>
                    <p className="text-slate-600 dark:text-slate-300">{rec.reason}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const res = controller.installPackage(rec.packageId, { projectId });
                      onNotice(res.ok ? res.detail ?? 'Installed inactive.' : res.error ?? 'Blocked.', res.ok ? 'ok' : 'err');
                    }}
                    className="rounded border border-slate-300 dark:border-slate-700 px-2.5 py-1 font-medium shrink-0 cursor-pointer"
                  >
                    {rec.alreadyActiveInProject ? 'Active' : 'Install'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
