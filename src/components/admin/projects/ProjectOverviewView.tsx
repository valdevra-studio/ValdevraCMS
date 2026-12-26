import React, { useState } from 'react';
import {
  Activity,
  ArrowRight,
  Database,
  ExternalLink,
  Files,
  Globe,
  Image as ImageIcon,
  Layers,
  Lock,
  Navigation,
  Package,
  Palette,
  Puzzle,
  Server,
  Settings,
  Users,
} from '@/src/valdevra/iconsReact';
import {
  buildProjectPublicUrl,
  defaultBlueprintRegistry,
} from '@valdevra-cms/projects';
import { useValdevraRouter } from '@/src/core/navigation';
import { cmsRoutes, resolveProjectPreviewHref } from '@/src/core/routes';
import { useValdevraStore } from '@/src/core/store';
import { AI_WEB_BUILDER_PRO_THEME_ID } from '@/src/catalog/dashboard-themes/ai-web-builder-pro/manifest';
import { DEFAULT_DASHBOARD_THEME_ID } from '@/src/catalog/dashboardThemesCatalog';
import { Code2, Sparkles } from '@/src/valdevra/iconsReact';

interface ProjectOverviewViewProps {
  projectId: string;
}

export function ProjectOverviewView({ projectId }: ProjectOverviewViewProps) {
  const router = useValdevraRouter();
  const { kernel, snapshot } = useValdevraStore();
  const [bpFormOpen, setBpFormOpen] = useState(false);
  const [bpName, setBpName] = useState('');
  const [bpDesc, setBpDesc] = useState('');
  const [bpMsg, setBpMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [bpSaving, setBpSaving] = useState(false);
  if (!kernel || !snapshot) return null;

  const project = (snapshot.projects ?? []).find((p) => p.id === projectId);
  if (!project) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 space-y-3">
        <h1 className="text-lg font-bold">Project Not Found</h1>
        <p className="text-xs text-slate-600">
          No project with identifier <code className="font-mono">{projectId}</code> exists.
        </p>
        <button
          type="button"
          onClick={() => router.push(cmsRoutes.projects())}
          className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
        >
          Back to Projects
        </button>
      </div>
    );
  }

  const bucket = snapshot.projectData?.[project.id];
  const primaryRootDomain = snapshot.primaryRootDomain ?? 'domain.com';
  const publicUrl = buildProjectPublicUrl(project, primaryRootDomain);
  const blueprint = defaultBlueprintRegistry.get(project.blueprintId);
  const deployments = snapshot.projectDeployments?.[project.id] ?? [];
  const members = (snapshot.projectMembers ?? []).filter((m) => m.projectId === project.id);

  const plural = (n: number, singular: string, pluralWord?: string) =>
    `${n} ${n === 1 ? singular : (pluralWord ?? `${singular}s`)}`;
  const entryCount = bucket?.entries.length ?? 0;
  const mediaCount = bucket?.media.length ?? 0;
  const menuCount = bucket?.menus.length ?? 0;
  const dnsCount = (snapshot.projectDnsRecords?.[project.id] ?? []).length;
  const backupCount = (snapshot.projectBackups?.[project.id] ?? []).length;
  const apiKeyCount = (snapshot.projectApiKeys?.[project.id] ?? []).filter((k) => !k.revokedAt).length;
  const quickModules = [
    { label: 'Content Studio', desc: plural(entryCount, 'entry', 'entries'), icon: Files, href: cmsRoutes.projectContent(project.id) },
    { label: 'Media Library', desc: plural(mediaCount, 'asset'), icon: ImageIcon, href: cmsRoutes.projectMedia(project.id) },
    { label: 'Navigation Menus', desc: plural(menuCount, 'menu'), icon: Navigation, href: cmsRoutes.projectMenus(project.id) },
    { label: 'Themes', desc: bucket?.activeThemeId ?? 'valdevra-core-theme', icon: Palette, href: cmsRoutes.projectThemes(project.id) },
    { label: 'Plugins', desc: `${bucket?.enabledPlugins.length ?? 0} enabled`, icon: Puzzle, href: cmsRoutes.projectPlugins(project.id) },
    { label: 'Packages', desc: 'Repositories, installs & lockfile', icon: Package, href: cmsRoutes.projectPackages(project.id) },
    { label: 'Multi-Database', desc: 'Providers, routing & backups', icon: Database, href: cmsRoutes.projectDatabases(project.id) },
    { label: 'Domains', desc: `${project.domains.length} mapped`, icon: Globe, href: cmsRoutes.projectSection(project.id, 'domains') },
    { label: 'DNS Records', desc: plural(dnsCount, 'record'), icon: Globe, href: cmsRoutes.projectSection(project.id, 'dns') },
    { label: 'Environments', desc: `${project.environments.length} isolated`, icon: Activity, href: cmsRoutes.projectSection(project.id, 'environments') },
    { label: 'Deployments', desc: plural(deployments.length, 'release'), icon: Server, href: cmsRoutes.projectSection(project.id, 'deployments') },
    { label: 'API Keys', desc: `${apiKeyCount} active`, icon: Lock, href: cmsRoutes.projectSection(project.id, 'apis') },
    { label: 'Backups', desc: plural(backupCount, 'snapshot'), icon: Database, href: cmsRoutes.projectSection(project.id, 'backups') },
    { label: 'Monitoring', desc: `Local: ${project.health}`, icon: Activity, href: cmsRoutes.projectSection(project.id, 'monitoring') },
    { label: 'Users & Roles', desc: plural(members.length, 'member'), icon: Users, href: cmsRoutes.projectSection(project.id, 'users') },
    { label: 'Settings', desc: 'Config & root routing', icon: Settings, href: cmsRoutes.projectSection(project.id, 'settings') },
  ];

  const enabledPluginSet = new Set(bucket?.enabledPlugins ?? []);
  const pluginSections = (snapshot.adminMenuItems ?? []).filter(
    (item) =>
      item.group === 'Extensions' &&
      item.registeredBy &&
      item.registeredBy !== 'kernel' &&
      enabledPluginSet.has(item.registeredBy) &&
      (!item.permission || kernel.can(item.permission))
  );

  const isolationReport = kernel.getProjectIsolationReport(project.id);
  const isAwbpActive =
    !snapshot.safeMode &&
    (bucket?.activeDashboardThemeId ?? DEFAULT_DASHBOARD_THEME_ID) === AI_WEB_BUILDER_PRO_THEME_ID;

  return (
    <div className="space-y-6">
      {isAwbpActive ? (
        <div
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-xs"
          style={{
            backgroundColor: 'var(--dash-surface)',
            borderColor: 'var(--dash-border)',
            color: 'var(--dash-text)',
          }}
        >
          <span className="font-medium opacity-85">
            Project-scoped workspace active for <strong>{project.name}</strong>
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => router.push(cmsRoutes.workspace())}
              className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-medium cursor-pointer"
              style={{ borderColor: 'var(--dash-border-strong)', color: 'var(--dash-text)' }}
            >
              <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
              Developer Workspace
            </button>
            <button
              type="button"
              onClick={() => router.push(cmsRoutes.aiBuilder())}
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-semibold cursor-pointer"
              style={{ backgroundColor: 'var(--dash-accent)', color: 'var(--dash-accent-text)' }}
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              AI Builder
            </button>
            <button
              type="button"
              onClick={() => router.push(cmsRoutes.admin())}
              className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-medium cursor-pointer"
              style={{ borderColor: 'var(--dash-border-strong)', color: 'var(--dash-text-muted)' }}
            >
              Back to Studio
            </button>
          </div>
        </div>
      ) : null}
      <section
        className="rounded-2xl border p-5 sm:p-6"
        style={{
          borderColor: 'var(--dash-border, #e2e8f0)',
          backgroundColor: 'var(--dash-surface-bg, #ffffff)',
        }}
      >
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              {project.isRootProject ? (
                <span className="inline-flex items-center gap-1 rounded bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-800">
                  <Lock className="h-3 w-3" />
                  Protected Root Project
                </span>
              ) : (
                <span className="rounded bg-indigo-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-indigo-800">
                  {project.domainStrategy} Project
                </span>
              )}
              <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-700">
                {project.status}
              </span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight">{project.name}</h1>
            <p className="max-w-2xl text-xs opacity-75">{project.description}</p>
            <div className="flex flex-wrap gap-4 text-xs pt-1">
              <span>
                <span className="opacity-60">Public URL: </span>
                <span className="font-mono font-semibold">{publicUrl}</span>
              </span>
              <span>
                <span className="opacity-60">Blueprint: </span>
                <span className="font-medium">{blueprint?.name ?? project.blueprintId}</span>
              </span>
              <span>
                <span className="opacity-60">Isolation: </span>
                <span className="font-medium">{project.isolationStrategy}</span>
              </span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => router.push(resolveProjectPreviewHref(project))}
              className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold hover:opacity-90 cursor-pointer"
              style={{ borderColor: 'var(--dash-border, #cbd5e1)' }}
            >
              <ExternalLink className="h-3.5 w-3.5" />
              View Live Site
            </button>
            <button
              type="button"
              onClick={() => {
                setBpName(`${project.name} Blueprint`);
                setBpDesc(project.description);
                setBpMsg(null);
                setBpFormOpen((prev) => !prev);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold hover:opacity-90 cursor-pointer"
              style={{ borderColor: 'var(--dash-border, #cbd5e1)' }}
            >
              <Layers className="h-3.5 w-3.5" />
              Save as Blueprint
            </button>
            <button
              type="button"
              onClick={() => router.push(cmsRoutes.projectContent(project.id))}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
            >
              Open Content Studio
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
        {bpFormOpen && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void (async () => {
                setBpSaving(true);
                setBpMsg(null);
                const res = await kernel.saveProjectAsBlueprint(project.id, {
                  name: bpName,
                  description: bpDesc,
                });
                setBpSaving(false);
                if (!res.ok) {
                  setBpMsg({ kind: 'err', text: res.error });
                } else {
                  setBpMsg({
                    kind: 'ok',
                    text: `Saved blueprint "${res.blueprint.name}" (${res.blueprint.id}). It is now available in the Create Project wizard.`,
                  });
                  setBpFormOpen(false);
                }
              })();
            }}
            className="mt-4 flex flex-col gap-2.5 rounded-xl border border-indigo-200 bg-indigo-50/50 p-3.5 sm:flex-row sm:items-end"
          >
            <label className="flex-1 text-xs">
              <span className="font-semibold text-slate-700">Blueprint Name</span>
              <input
                required
                value={bpName}
                onChange={(e) => setBpName(e.target.value)}
                placeholder="My Agency Starter"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
            </label>
            <label className="flex-[2] text-xs">
              <span className="font-semibold text-slate-700">Description</span>
              <input
                value={bpDesc}
                onChange={(e) => setBpDesc(e.target.value)}
                placeholder="Reusable theme, plugin & isolation preset"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setBpFormOpen(false)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={bpSaving}
                className="rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
              >
                {bpSaving ? 'Saving…' : 'Save Blueprint'}
              </button>
            </div>
          </form>
        )}
        {bpMsg && (
          <div
            className={`mt-3 rounded-lg border px-3 py-2 text-xs ${
              bpMsg.kind === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-rose-200 bg-rose-50 text-rose-800'
            }`}
          >
            {bpMsg.text}
          </div>
        )}
      </section>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {quickModules.map((mod) => {
          const Icon = mod.icon;
          return (
            <button
              key={mod.href}
              type="button"
              onClick={() => router.push(mod.href)}
              className="flex flex-col items-start gap-2 rounded-xl border p-4 text-left transition hover:border-indigo-400/70 cursor-pointer"
              style={{
                borderColor: 'var(--dash-border, #e2e8f0)',
                backgroundColor: 'var(--dash-surface-bg, #ffffff)',
              }}
            >
              <div className="rounded-lg bg-slate-100 p-2 text-slate-700">
                <Icon className="h-4 w-4" />
              </div>
              <div className="min-w-0 w-full">
                <p className="truncate text-xs font-bold">{mod.label}</p>
                <p className="mt-0.5 truncate text-[11px] opacity-65">{mod.desc}</p>
              </div>
            </button>
          );
        })}
      </div>

      {isolationReport && (
        <section
          aria-label="Project isolation summary"
          className="rounded-xl border p-4 space-y-3"
          style={{
            borderColor: 'var(--dash-border, #e2e8f0)',
            backgroundColor: 'var(--dash-surface-bg, #ffffff)',
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Lock className="h-4 w-4 text-emerald-600" />
              <h2 className="text-sm font-bold">Project Isolation &amp; Owned Extensions</h2>
            </div>
            <span className="font-mono text-[10px] opacity-70">
              ID: {isolationReport.projectId} · Cache: {isolationReport.cacheNamespace}
            </span>
          </div>
          <p className="text-xs opacity-75">
            Themes, plugins, settings, plugin storage, secrets, and cache namespaces shown below belong exclusively to{' '}
            <strong>{project.name}</strong> and never affect Valdevra Studio or other projects.
          </p>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6 text-xs">
            <div className="rounded-lg border px-3 py-2" style={{ borderColor: 'var(--dash-border, #e2e8f0)', backgroundColor: 'var(--dash-card-bg, #f8fafc)' }}>
              <p className="text-[10px] uppercase tracking-wider opacity-60">Active Theme</p>
              <p className="mt-0.5 truncate font-mono font-semibold">{isolationReport.activeThemeId}</p>
              <p className="text-[10px] opacity-60">{isolationReport.installedThemes.length} installed</p>
            </div>
            <div className="rounded-lg border px-3 py-2" style={{ borderColor: 'var(--dash-border, #e2e8f0)', backgroundColor: 'var(--dash-card-bg, #f8fafc)' }}>
              <p className="text-[10px] uppercase tracking-wider opacity-60">Active Plugins</p>
              <p className="mt-0.5 font-semibold">{isolationReport.activePlugins.length}</p>
              <p className="text-[10px] opacity-60">{isolationReport.installedPlugins.length} installed</p>
            </div>
            <div className="rounded-lg border px-3 py-2" style={{ borderColor: 'var(--dash-border, #e2e8f0)', backgroundColor: 'var(--dash-card-bg, #f8fafc)' }}>
              <p className="text-[10px] uppercase tracking-wider opacity-60">Inactive Plugins</p>
              <p className="mt-0.5 font-semibold">{isolationReport.inactivePlugins.length}</p>
              <p className="text-[10px] opacity-60">Unmounted in runtime</p>
            </div>
            <div className="rounded-lg border px-3 py-2" style={{ borderColor: 'var(--dash-border, #e2e8f0)', backgroundColor: 'var(--dash-card-bg, #f8fafc)' }}>
              <p className="text-[10px] uppercase tracking-wider opacity-60">Plugin Configs</p>
              <p className="mt-0.5 font-semibold">{isolationReport.configuredPluginCount}</p>
              <p className="text-[10px] opacity-60">
                {isolationReport.storagePluginCount} storage bucket{isolationReport.storagePluginCount === 1 ? '' : 's'}
              </p>
            </div>
            <div className="rounded-lg border px-3 py-2" style={{ borderColor: 'var(--dash-border, #e2e8f0)', backgroundColor: 'var(--dash-card-bg, #f8fafc)' }}>
              <p className="text-[10px] uppercase tracking-wider opacity-60">Environments</p>
              <p className="mt-0.5 font-semibold">{isolationReport.environmentCount}</p>
              <p className="text-[10px] opacity-60">
                {isolationReport.publicVarCount} public var{isolationReport.publicVarCount === 1 ? '' : 's'}
              </p>
            </div>
            <div className="rounded-lg border px-3 py-2" style={{ borderColor: 'var(--dash-border, #e2e8f0)', backgroundColor: 'var(--dash-card-bg, #f8fafc)' }}>
              <p className="text-[10px] uppercase tracking-wider opacity-60">Secrets</p>
              <p className="mt-0.5 font-semibold">{isolationReport.secretKeyCount}</p>
              <p className="text-[10px] opacity-60">Scoped AES-256-GCM</p>
            </div>
          </div>
        </section>
      )}

      {pluginSections.length > 0 && (
        <section
          className="rounded-xl border p-4 space-y-3"
          style={{
            borderColor: 'var(--dash-border, #e2e8f0)',
            backgroundColor: 'var(--dash-surface-bg, #ffffff)',
          }}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Puzzle className="h-4 w-4 opacity-70" />
              <h2 className="text-sm font-bold">Plugin-Registered Sections</h2>
            </div>
            <button
              type="button"
              onClick={() => router.push(cmsRoutes.projectPlugins(project.id))}
              className="text-xs font-semibold text-indigo-600 hover:underline cursor-pointer"
            >
              Manage Plugins
            </button>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {pluginSections.map((item) => (
              <button
                key={`${item.registeredBy}:${item.id}`}
                type="button"
                onClick={() => router.push(item.path)}
                className="flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs transition hover:border-indigo-400/70 cursor-pointer"
                style={{
                  borderColor: 'var(--dash-border, #e2e8f0)',
                  backgroundColor: 'var(--dash-card-bg, #f8fafc)',
                }}
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{item.label}</p>
                  <p className="truncate font-mono text-[10px] opacity-60">{item.registeredBy}</p>
                </div>
                <ArrowRight className="h-3.5 w-3.5 shrink-0 opacity-60" />
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Environments & Latest Deployments */}
      <div className="grid gap-4 lg:grid-cols-2">
        <section
          className="rounded-xl border p-4 space-y-3"
          style={{
            borderColor: 'var(--dash-border, #e2e8f0)',
            backgroundColor: 'var(--dash-surface-bg, #ffffff)',
          }}
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold">Environments</h2>
            <button
              type="button"
              onClick={() => router.push(cmsRoutes.projectSection(project.id, 'environments'))}
              className="text-xs font-semibold text-indigo-600 hover:underline cursor-pointer"
            >
              Configure
            </button>
          </div>
          <div className="space-y-2">
            {project.environments.map((env) => (
              <div
                key={env.name}
                className="flex items-center justify-between rounded-lg border px-3 py-2 text-xs"
                style={{
                  borderColor: 'var(--dash-border, #e2e8f0)',
                  backgroundColor: 'var(--dash-card-bg, #f8fafc)',
                }}
              >
                <div className="min-w-0">
                  <p className="font-semibold capitalize">{env.name}</p>
                  <p className="truncate font-mono text-[10px] opacity-65">{env.domain}</p>
                </div>
                <span
                  className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                    env.status === 'healthy'
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
                      : env.status === 'degraded'
                        ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                        : env.status === 'deploying'
                          ? 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-300'
                          : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {env.status}
                </span>
              </div>
            ))}
          </div>
        </section>

        <section
          className="rounded-xl border p-4 space-y-3"
          style={{
            borderColor: 'var(--dash-border, #e2e8f0)',
            backgroundColor: 'var(--dash-surface-bg, #ffffff)',
          }}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Activity className="h-4 w-4 opacity-70" />
              <h2 className="text-sm font-bold">Recent Deployments</h2>
            </div>
            <button
              type="button"
              onClick={() => router.push(cmsRoutes.projectSection(project.id, 'deployments'))}
              className="text-xs font-semibold text-indigo-600 hover:underline cursor-pointer"
            >
              Deploy
            </button>
          </div>
          {deployments.length === 0 ? (
            <p className="text-xs opacity-65">No deployments recorded yet.</p>
          ) : (
            <div className="space-y-2">
              {deployments.slice(0, 4).map((dep) => (
                <div
                  key={dep.id}
                  className="flex items-center justify-between rounded-lg border px-3 py-2 text-xs"
                  style={{ borderColor: 'var(--dash-border, #e2e8f0)' }}
                >
                  <div>
                    <p className="font-semibold">
                      v{dep.version} · <span className="capitalize">{dep.environment}</span>
                    </p>
                    <p className="font-mono text-[10px] opacity-60">
                      {dep.provider} · {new Date(dep.createdAt).toLocaleString()}
                    </p>
                  </div>
                  <span
                    className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                      dep.status === 'succeeded'
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
                        : dep.status === 'pending-external'
                          ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                          : dep.status === 'failed'
                            ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300'
                            : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {dep.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
