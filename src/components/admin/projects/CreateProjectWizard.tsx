import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Globe,
  Layers,
  Palette,
  Puzzle,
  Server,
} from '@/src/valdevra/iconsReact';
import {
  DNS_ADAPTER_REGISTRY,
  HOSTING_ADAPTER_REGISTRY,
  defaultBlueprintRegistry,
  normalizeProjectSlug,
  validateProjectSlug,
  type DnsProviderId,
  type HostingProviderId,
  type ProjectDomainStrategy,
  type ProjectIsolationStrategy,
} from '@valdevra-cms/projects';
import { useValdevraRouter } from '@/src/core/navigation';
import { cmsRoutes } from '@/src/core/routes';
import { useValdevraStore } from '@/src/core/store';

const STEPS = [
  'General Info',
  'Blueprint',
  'Theme',
  'Plugins',
  'Domain & Routing',
  'Infrastructure',
  'Review & Launch',
] as const;

export function CreateProjectWizard() {
  const router = useValdevraRouter();
  const { kernel, snapshot } = useValdevraStore();
  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugEdited, setSlugEdited] = useState(false);
  const [description, setDescription] = useState('');
  const [blueprintId, setBlueprintId] = useState('corporate-website');
  const [themeId, setThemeId] = useState('valdevra-editorial-pro');
  const [selectedPlugins, setSelectedPlugins] = useState<string[]>([]);
  const [pluginSearch, setPluginSearch] = useState('');
  const [domainStrategy, setDomainStrategy] = useState<ProjectDomainStrategy>('path');
  const [customHostname, setCustomHostname] = useState('');
  const [isolationStrategy, setIsolationStrategy] =
    useState<ProjectIsolationStrategy>('shared-db-tenant');
  const [hostingProvider, setHostingProvider] = useState<HostingProviderId>('valdevra-cloud');
  const [dnsProvider, setDnsProvider] = useState<DnsProviderId>('manual');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const customBlueprints = snapshot?.customBlueprints;
  const blueprints = useMemo(() => {
    void customBlueprints;
    return defaultBlueprintRegistry.list();
  }, [customBlueprints]);
  const activeBlueprint = defaultBlueprintRegistry.get(blueprintId) ?? blueprints[0];
  const requiredPluginIds = useMemo(
    () => new Set(activeBlueprint?.requiredPluginIds ?? []),
    [activeBlueprint]
  );
  const themes = useMemo(() => (kernel ? kernel.getAllThemes() : []), [kernel]);
  const plugins = useMemo(
    () => (kernel ? kernel.getAllPlugins().filter((p) => !p.manifest.isCoreModule) : []),
    [kernel]
  );
  const filteredPlugins = useMemo(() => {
    const q = pluginSearch.trim().toLowerCase();
    return q
      ? plugins.filter(
          (p) =>
            p.manifest.name.toLowerCase().includes(q) ||
            p.manifest.id.toLowerCase().includes(q) ||
            p.manifest.description.toLowerCase().includes(q)
        )
      : plugins;
  }, [pluginSearch, plugins]);

  if (!kernel || !snapshot) return null;

  const projects = snapshot.projects ?? [];
  const primaryRootDomain = snapshot.primaryRootDomain ?? 'domain.com';
  const effectiveSlug = slugEdited ? slug : normalizeProjectSlug(name);
  const slugCheck = validateProjectSlug(effectiveSlug, projects);

  const togglePlugin = (id: string) => {
    setSelectedPlugins((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const canAdvance = (): boolean => {
    if (step === 0) {
      return name.trim().length >= 2 && slugCheck.valid;
    }
    if (step === 4 && domainStrategy === 'custom') {
      return customHostname.trim().includes('.');
    }
    return true;
  };

  const handleCreate = async () => {
    setSubmitting(true);
    setError(null);
    try {
      const res = await kernel.createProject({
        name: name.trim(),
        slug: effectiveSlug,
        description: description.trim() || undefined,
        category: activeBlueprint?.category,
        blueprintId,
        themeId,
        pluginIds: Array.from(new Set([...Array.from(requiredPluginIds), ...selectedPlugins])),
        domainStrategy,
        hostname:
          domainStrategy === 'subdomain'
            ? customHostname.trim() || `${effectiveSlug}.${primaryRootDomain}`
            : domainStrategy === 'custom'
              ? customHostname.trim()
              : undefined,
        isolationStrategy,
        hostingProvider,
        dnsProvider,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      router.push(cmsRoutes.project(res.project.id));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <button
            type="button"
            onClick={() => router.push(cmsRoutes.projects())}
            className="inline-flex items-center gap-1 text-xs font-medium opacity-70 hover:opacity-100 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Projects
          </button>
          <h1 className="mt-1 text-2xl font-bold tracking-tight">Create Project</h1>
          <p className="text-xs opacity-70">
            Provision an isolated ValdevraCMS project with its own content, theme, plugins, and routing.
          </p>
        </div>
      </div>

      {/* Stepper */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {STEPS.map((label, idx) => (
          <button
            key={label}
            type="button"
            onClick={() => idx <= step && setStep(idx)}
            className={`flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition cursor-pointer ${
              idx === step
                ? 'border-slate-900 bg-slate-900 text-white'
                : idx < step
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'opacity-55'
            }`}
            style={
              idx > step
                ? { borderColor: 'var(--dash-border, #e2e8f0)', backgroundColor: 'var(--dash-surface-bg, #ffffff)' }
                : undefined
            }
          >
            {idx < step ? <Check className="h-3 w-3" /> : <span>{idx + 1}</span>}
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* Body */}
      <section
        className="rounded-2xl border p-5 sm:p-6 space-y-5"
        style={{
          borderColor: 'var(--dash-border, #e2e8f0)',
          backgroundColor: 'var(--dash-surface-bg, #ffffff)',
        }}
      >
        {step === 0 ? (
          <div className="space-y-4">
            <h2 className="text-base font-bold">1. General Information</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="space-y-1.5 text-xs">
                <span className="font-semibold">Project Name</span>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Acme Marketing Site"
                  className="w-full rounded-lg border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-indigo-500/30"
                  style={{ borderColor: 'var(--dash-border, #cbd5e1)' }}
                />
              </label>
              <label className="space-y-1.5 text-xs">
                <span className="font-semibold">Project Slug</span>
                <input
                  type="text"
                  value={effectiveSlug}
                  onChange={(e) => {
                    setSlugEdited(true);
                    setSlug(normalizeProjectSlug(e.target.value));
                  }}
                  placeholder="acme-marketing"
                  className="w-full rounded-lg border px-3 py-2 font-mono text-sm outline-none focus:ring-2 focus:ring-indigo-500/30"
                  style={{ borderColor: 'var(--dash-border, #cbd5e1)' }}
                />
                {effectiveSlug && !slugCheck.valid ? (
                  <p className="text-[11px] text-rose-600">{slugCheck.error}</p>
                ) : effectiveSlug ? (
                  <p className="text-[11px] text-emerald-700">Slug is valid and available.</p>
                ) : null}
              </label>
            </div>
            <label className="block space-y-1.5 text-xs">
              <span className="font-semibold">Description</span>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe the application's purpose and target audience."
                className="w-full rounded-lg border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-indigo-500/30"
                style={{ borderColor: 'var(--dash-border, #cbd5e1)' }}
              />
            </label>
          </div>
        ) : null}

        {step === 1 ? (
          <div className="space-y-4">
            <h2 className="text-base font-bold">2. Choose Application Blueprint</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {blueprints.map((bp) => (
                <button
                  key={bp.id}
                  type="button"
                  onClick={() => {
                    setBlueprintId(bp.id);
                    setIsolationStrategy(bp.defaultIsolation);
                    if (themes.some((t) => t.manifest.id === bp.recommendedThemeId)) {
                      setThemeId(bp.recommendedThemeId);
                    }
                  }}
                  className={`rounded-xl border p-4 text-left transition cursor-pointer ${
                    blueprintId === bp.id
                      ? 'border-indigo-600 bg-indigo-50/60'
                      : 'hover:border-slate-400'
                  }`}
                  style={
                    blueprintId !== bp.id
                      ? { borderColor: 'var(--dash-border, #e2e8f0)' }
                      : undefined
                  }
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold">{bp.name}</span>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                      {bp.category}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs opacity-75">{bp.description}</p>
                  <p className="mt-2 font-mono text-[10px] opacity-60">
                    {bp.defaultPages.length} starter page(s) · {bp.defaultIsolation} · v{bp.version}
                  </p>
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {step === 2 ? (
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <Palette className="h-4 w-4 opacity-70" />
              <h2 className="text-base font-bold">3. Select Initial Frontend Theme</h2>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {themes.map((t) => (
                <button
                  key={t.manifest.id}
                  type="button"
                  onClick={() => setThemeId(t.manifest.id)}
                  className={`rounded-xl border p-4 text-left transition cursor-pointer ${
                    themeId === t.manifest.id
                      ? 'border-indigo-600 bg-indigo-50/60'
                      : 'hover:border-slate-400'
                  }`}
                  style={
                    themeId !== t.manifest.id
                      ? { borderColor: 'var(--dash-border, #e2e8f0)' }
                      : undefined
                  }
                >
                  <p className="text-sm font-bold">{t.manifest.name}</p>
                  <p className="mt-0.5 font-mono text-[10px] opacity-60">{t.manifest.id}</p>
                  <p className="mt-1.5 text-xs opacity-75">{t.manifest.description}</p>
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {step === 3 ? (
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <Puzzle className="h-4 w-4 opacity-70" />
              <h2 className="text-base font-bold">4. Initial Plugins from Catalog</h2>
            </div>
            <p className="text-xs opacity-70">
              Plugins enabled here apply strictly to this project. Required blueprint plugins are included automatically.
            </p>
            <input
              type="text"
              value={pluginSearch}
              onChange={(e) => setPluginSearch(e.target.value)}
              placeholder={`Search all ${plugins.length} catalog plugins...`}
              className="w-full rounded-lg border px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-indigo-500/30"
              style={{ borderColor: 'var(--dash-border, #cbd5e1)' }}
            />
            <div className="grid max-h-80 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
              {filteredPlugins.map((pl) => {
                const isRequired = requiredPluginIds.has(pl.manifest.id);
                const checked = isRequired || selectedPlugins.includes(pl.manifest.id);
                const permCount = pl.manifest.permissions?.length ?? 0;
                return (
                  <label
                    key={pl.manifest.id}
                    className={`flex items-start gap-2.5 rounded-xl border p-3 text-xs ${
                      isRequired ? 'cursor-default border-emerald-300 bg-emerald-50/50' : checked ? 'cursor-pointer border-indigo-600 bg-indigo-50/60' : 'cursor-pointer'
                    }`}
                    style={!checked && !isRequired ? { borderColor: 'var(--dash-border, #e2e8f0)' } : undefined}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={isRequired}
                      onChange={() => !isRequired && togglePlugin(pl.manifest.id)}
                      className="mt-0.5"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="font-semibold">{pl.manifest.name}</p>
                        {isRequired ? (
                          <span className="rounded bg-emerald-100 px-1 py-0.5 text-[9px] font-bold uppercase text-emerald-800">
                            Required
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-0.5 line-clamp-2 opacity-70">{pl.manifest.description}</p>
                      <p className="mt-1 font-mono text-[10px] opacity-55">
                        v{pl.manifest.version}{permCount > 0 ? ` · ${permCount} ${permCount === 1 ? 'permission' : 'permissions'}` : ''}
                      </p>
                    </div>
                  </label>
                );
              })}
              {filteredPlugins.length === 0 ? (
                <p className="col-span-2 py-4 text-center text-xs opacity-60">No plugins match &ldquo;{pluginSearch}&rdquo;.</p>
              ) : null}
            </div>
          </div>
        ) : null}

        {step === 4 ? (
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <Globe className="h-4 w-4 opacity-70" />
              <h2 className="text-base font-bold">5. Domain & Routing Strategy</h2>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              {([
                { id: 'path', title: 'Path-Based', desc: `${primaryRootDomain}/${effectiveSlug || 'slug'}` },
                { id: 'subdomain', title: 'Subdomain', desc: `${effectiveSlug || 'slug'}.${primaryRootDomain}` },
                { id: 'custom', title: 'Custom Domain', desc: 'app.yourbrand.com' },
              ] as const).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDomainStrategy(opt.id)}
                  className={`rounded-xl border p-4 text-left cursor-pointer ${
                    domainStrategy === opt.id ? 'border-indigo-600 bg-indigo-50/60' : ''
                  }`}
                  style={
                    domainStrategy !== opt.id
                      ? { borderColor: 'var(--dash-border, #e2e8f0)' }
                      : undefined
                  }
                >
                  <p className="text-sm font-bold">{opt.title}</p>
                  <p className="mt-1 font-mono text-[11px] opacity-70">{opt.desc}</p>
                </button>
              ))}
            </div>
            {domainStrategy === 'subdomain' || domainStrategy === 'custom' ? (
              <label className="block space-y-1.5 text-xs">
                <span className="font-semibold">Hostname</span>
                <input
                  type="text"
                  value={customHostname}
                  onChange={(e) => setCustomHostname(e.target.value)}
                  placeholder={
                    domainStrategy === 'subdomain'
                      ? `${effectiveSlug || 'app'}.${primaryRootDomain}`
                      : 'app.example.com'
                  }
                  className="w-full rounded-lg border px-3 py-2 font-mono text-sm"
                  style={{ borderColor: 'var(--dash-border, #cbd5e1)' }}
                />
              </label>
            ) : null}
            <p className="text-[11px] opacity-65">
              Note: Root domain assignment (<code className="font-mono">{primaryRootDomain}/</code>) stays with the
              active Root Project until you explicitly run <strong>Set as Root Project</strong>.
            </p>
          </div>
        ) : null}

        {step === 5 ? (
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <Server className="h-4 w-4 opacity-70" />
              <h2 className="text-base font-bold">6. Infrastructure & Isolation</h2>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <label className="space-y-1.5 text-xs">
                <span className="font-semibold">Isolation Strategy</span>
                <select
                  value={isolationStrategy}
                  onChange={(e) => setIsolationStrategy(e.target.value as ProjectIsolationStrategy)}
                  className="w-full rounded-lg border px-3 py-2 text-xs"
                  style={{ borderColor: 'var(--dash-border, #cbd5e1)' }}
                >
                  <option value="shared-db-tenant">Shared DB (Tenant Isolated)</option>
                  <option value="separate-schema">Separate Schema</option>
                  <option value="dedicated-db">Dedicated Database</option>
                  <option value="dedicated-infra">Dedicated Infrastructure</option>
                </select>
              </label>
              <label className="space-y-1.5 text-xs">
                <span className="font-semibold">Hosting Provider</span>
                <select
                  value={hostingProvider}
                  onChange={(e) => setHostingProvider(e.target.value as HostingProviderId)}
                  className="w-full rounded-lg border px-3 py-2 text-xs"
                  style={{ borderColor: 'var(--dash-border, #cbd5e1)' }}
                >
                  {HOSTING_ADAPTER_REGISTRY.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name}{h.id === 'valdevra-cloud' ? ' (Local Runtime)' : ' (External — Unconfigured)'}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1.5 text-xs">
                <span className="font-semibold">DNS Adapter</span>
                <select
                  value={dnsProvider}
                  onChange={(e) => setDnsProvider(e.target.value as DnsProviderId)}
                  className="w-full rounded-lg border px-3 py-2 text-xs"
                  style={{ borderColor: 'var(--dash-border, #cbd5e1)' }}
                >
                  {DNS_ADAPTER_REGISTRY.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}{d.id === 'manual' ? '' : ' (External — Unconfigured)'}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {(hostingProvider !== 'valdevra-cloud' || dnsProvider !== 'manual') ? (
              <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-100">
                External hosting and automated DNS API providers require credentials configured outside this Studio. Releases targeting unconfigured external providers will be recorded as pending external deployment.
              </p>
            ) : null}
          </div>
        ) : null}

        {step === 6 ? (
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 opacity-70" />
              <h2 className="text-base font-bold">7. Review & Initialize</h2>
            </div>
            <dl className="grid gap-3 rounded-xl border p-4 text-xs sm:grid-cols-2" style={{ borderColor: 'var(--dash-border, #e2e8f0)', backgroundColor: 'var(--dash-card-bg, #f8fafc)' }}>
              <div>
                <dt className="opacity-60">Project</dt>
                <dd className="font-bold">{name || 'Untitled'}</dd>
              </div>
              <div>
                <dt className="opacity-60">Slug</dt>
                <dd className="font-mono font-semibold">{effectiveSlug}</dd>
              </div>
              <div>
                <dt className="opacity-60">Blueprint</dt>
                <dd className="font-semibold">{activeBlueprint?.name}</dd>
              </div>
              <div>
                <dt className="opacity-60">Theme</dt>
                <dd className="font-semibold">{themeId}</dd>
              </div>
              <div>
                <dt className="opacity-60">Plugins Selected</dt>
                <dd className="font-semibold">
                  {new Set([...Array.from(requiredPluginIds), ...selectedPlugins]).size} (includes {requiredPluginIds.size} required)
                </dd>
              </div>
              <div>
                <dt className="opacity-60">Routing</dt>
                <dd className="font-mono font-semibold">
                  {domainStrategy === 'path'
                    ? `${primaryRootDomain}/${effectiveSlug}`
                    : customHostname || `${effectiveSlug}.${primaryRootDomain}`}
                </dd>
              </div>
              <div>
                <dt className="opacity-60">Isolation</dt>
                <dd className="font-semibold">{isolationStrategy}</dd>
              </div>
              <div>
                <dt className="opacity-60">Hosting / DNS</dt>
                <dd className="font-semibold">
                  {hostingProvider} / {dnsProvider}
                </dd>
              </div>
            </dl>
            <div className="flex items-center gap-2 text-xs text-emerald-700">
              <CheckCircle2 className="h-4 w-4" />
              <span>Will create an isolated project bucket with starter pages, menus, environments, and initial deployment record.</span>
            </div>
            {error ? (
              <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                {error}
              </p>
            ) : null}
          </div>
        ) : null}

        {/* Footer Controls */}
        <div className="flex items-center justify-between border-t pt-4" style={{ borderColor: 'var(--dash-border, #e2e8f0)' }}>
          <button
            type="button"
            disabled={step === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            className="inline-flex items-center gap-1 rounded-lg border px-3.5 py-2 text-xs font-semibold disabled:opacity-40 cursor-pointer"
            style={{ borderColor: 'var(--dash-border, #cbd5e1)' }}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Previous
          </button>
          {step < STEPS.length - 1 ? (
            <button
              type="button"
              disabled={!canAdvance()}
              onClick={() => setStep((s) => Math.min(STEPS.length - 1, s + 1))}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-45 cursor-pointer"
            >
              Next
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          ) : (
            <button
              type="button"
              disabled={submitting || !slugCheck.valid}
              onClick={() => void handleCreate()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              {submitting ? 'Initializing...' : 'Initialize Project'}
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
