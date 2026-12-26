import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  History,
  KeyRound,
  Loader2,
  Lock,
  Package,
  PackagePlus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Tag,
  Trash2,
  Upload,
} from '@/src/valdevra/iconsReact';
import {
  DISALLOWED_FIRST_PARTY_SCOPES,
  FRAMEWORK_PACKAGE_CATALOG_TAG,
  FRAMEWORK_PACKAGES_CATALOG,
  VALDEVRA_CMS_ALIAS_PLAN,
  VALDEVRA_ORGANIZATION_NAME,
  VALDEVRA_ORGANIZATION_SCOPE,
  getFrameworkPackageCategories,
  verifyFrameworkCatalogMigration,
  type InertFrameworkPackageSpec,
} from '@/src/catalog/frameworkPackagesCatalog';
import { navigateWithValdevra } from '@/src/core/navigation';
import { cmsRoutes } from '@/src/core/routes';
import { useValdevraStore } from '@/src/core/store';
import { getStudioAuthHeaders } from '@/src/valdevra/authBridge';
import { StudioAuthPanel } from './StudioAuthPanel';

interface FrameworkPackagesCatalogTabProps {
  search: string;
  activeProjectId?: string | null;
}

type InnerSubTab = 'discovery' | 'account' | 'tokens' | 'migration';

interface AccountPkgVersion {
  version: string;
  description: string;
  license: string;
  integrity: string;
  shasum: string;
  sizeBytes: number;
  lifecycleScripts: string[];
  dependencies: Record<string, string>;
  provenance: { publisher: string; source: string; originalSource?: string; uploadedAt: string };
  deprecated?: string;
  publishedAt: string;
}

interface AccountPkg {
  name: string;
  key: string;
  organization?: string;
  scope?: string | null;
  isFirstParty?: boolean;
  description: string;
  category: string;
  visibility: 'published' | 'private' | 'internal';
  origin: 'account-owned' | 'framework' | 'imported';
  ownerId: string;
  license: string;
  distTags: Record<string, string>;
  versions: Record<string, AccountPkgVersion>;
  downloadsCount: number;
  updatedAt: string;
}

interface TokenRecord {
  id: string;
  label: string;
  projectId: string | null;
  scopes: string[];
  createdAt: string;
  revokedAt: string | null;
  lastUsedAt: string | null;
}

interface AuditEntry {
  id: string;
  scope: string;
  projectId?: string;
  actorId: string;
  action: string;
  target: string;
  outcome: string;
  detail: string;
  timestamp: string;
}

interface RegistrySettings {
  offlineMode: boolean;
  allowExternalImport: boolean;
  disableUntrustedLifecycleScripts: boolean;
  requireProjectAuthForNpm: boolean;
}

function authFetch(url: string, init?: RequestInit) {
  return fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...getStudioAuthHeaders(),
      ...(init?.headers ?? {}),
    },
  });
}

export function FrameworkPackagesCatalogTab({
  search,
  activeProjectId,
}: FrameworkPackagesCatalogTabProps) {
  const { snapshot } = useValdevraStore();
  const projects = snapshot?.projects ?? [];
  const [subTab, setSubTab] = useState<InnerSubTab>('discovery');
  const [pkgCategory, setPkgCategory] = useState<string>('all');
  const [originFilter, setOriginFilter] = useState<'all' | 'migrated-spec' | 'workspace' | 'aliases'>('all');
  const [pkgSort, setPkgSort] = useState<'name' | 'version' | 'updated' | 'organization'>('name');
  const [selectedPkg, setSelectedPkg] = useState<InertFrameworkPackageSpec | null>(null);
  const [targetProjectId, setTargetProjectId] = useState<string>(
    activeProjectId || projects[0]?.id || 'project-default'
  );
  const [visibleLimit, setVisibleLimit] = useState(24);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [authRequired, setAuthRequired] = useState(false);

  // Server-backed account repository state
  const [accountFilter, setAccountFilter] = useState<'all' | 'my' | 'published' | 'private' | 'framework' | 'imported'>('all');
  const [accountPackages, setAccountPackages] = useState<AccountPkg[]>([]);
  const [accountStats, setAccountStats] = useState<{
    totalPackages: number;
    totalVersions: number;
    totalBytes: number;
    officialCount: number;
    importedCount: number;
    deprecatedVersions: number;
    totalDownloads: number;
  } | null>(null);
  const [tagDrafts, setTagDrafts] = useState<Record<string, { tag: string; version: string }>>({});
  const [settings, setSettings] = useState<RegistrySettings | null>(null);
  const [registryUrl, setRegistryUrl] = useState<string>('/api/studio/npm');
  const [tokens, setTokens] = useState<TokenRecord[]>([]);
  const [freshToken, setFreshToken] = useState<string | null>(null);
  const [migrationStatus, setMigrationStatus] = useState<{
    status: string;
    migratedCount: number;
    workspaceCount: number;
    rolledBackAt: string | null;
  } | null>(null);
  const [auditEntries, setAuditEntries] = useState<AuditEntry[]>([]);

  // Publish / upload form
  const [pubName, setPubName] = useState('@valdevra/sample-utility');
  const [pubVersion, setPubVersion] = useState('1.0.0');
  const [pubDesc, setPubDesc] = useState('Account-owned internal utility package.');
  const [pubVis, setPubVis] = useState<'private' | 'published'>('private');
  const [pubDeps, setPubDeps] = useState('');
  const [pubCode, setPubCode] = useState('export const version = "1.0.0";\n');
  const [tgzFile, setTgzFile] = useState<File | null>(null);
  const [closureResult, setClosureResult] = useState<{ name: string; ok: boolean; detail: string } | null>(null);
  const [backupJson, setBackupJson] = useState<string | null>(null);
  const [tokenLabel, setTokenLabel] = useState('CI / Project Token');
  const [tokenProject, setTokenProject] = useState<string>(activeProjectId || '');
  const [tokenScope, setTokenScope] = useState<'read' | 'publish'>('read');

  const categories = useMemo(() => getFrameworkPackageCategories(), []);
  const migrationCheck = useMemo(() => verifyFrameworkCatalogMigration(), []);

  const filteredCatalog = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = FRAMEWORK_PACKAGES_CATALOG.filter((pkg) => {
      if (pkgCategory !== 'all' && pkg.category !== pkgCategory) return false;
      if (originFilter === 'migrated-spec' && pkg.origin !== 'migrated-spec') return false;
      if (originFilter === 'aliases' && pkg.aliasStatus !== 'compatibility-alias') return false;
      if (
        originFilter === 'workspace' &&
        pkg.origin !== 'workspace-core' &&
        pkg.origin !== 'workspace-cms'
      ) {
        return false;
      }
      if (!q) return true;
      return (
        pkg.name.toLowerCase().includes(q) ||
        pkg.npmName.toLowerCase().includes(q) ||
        pkg.canonicalNpmName.toLowerCase().includes(q) ||
        pkg.organization.toLowerCase().includes(q) ||
        pkg.scope.toLowerCase().includes(q) ||
        pkg.description.toLowerCase().includes(q) ||
        pkg.categoryLabel.toLowerCase().includes(q) ||
        pkg.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
    return [...list].sort((a, b) => {
      if (pkgSort === 'version') return b.version.localeCompare(a.version, undefined, { numeric: true });
      if (pkgSort === 'updated') return b.updatedAt.localeCompare(a.updatedAt);
      if (pkgSort === 'organization') {
        return a.organization.localeCompare(b.organization) || a.canonicalNpmName.localeCompare(b.canonicalNpmName);
      }
      return a.canonicalNpmName.localeCompare(b.canonicalNpmName);
    });
  }, [search, pkgCategory, originFilter, pkgSort]);

  const loadAccountData = useCallback(async () => {
    const authHeaders = getStudioAuthHeaders();
    if (!authHeaders.Authorization) {
      setAccountPackages([]);
      setAccountStats(null);
      setTokens([]);
      setAuditEntries([]);
      setAuthRequired(true);
      setFeedback(null);
      return;
    }
    setBusy(true);
    try {
      const [accRes, setRes, tokRes, migRes, audRes] = await Promise.all([
        authFetch(`/api/studio/packages/account?filter=${encodeURIComponent(accountFilter)}`),
        authFetch('/api/studio/packages/settings'),
        authFetch('/api/studio/packages/tokens'),
        authFetch('/api/studio/packages/migration/status'),
        authFetch('/api/studio/packages/audit'),
      ]);
      if (accRes.status === 401) {
        setAuthRequired(true);
        setFeedback(null);
        return;
      }
      setAuthRequired(false);
      if (accRes.ok) {
        const d = await accRes.json();
        setAccountPackages(d.packages ?? []);
        if (d.stats) setAccountStats(d.stats);
        if (d.settings) setSettings(d.settings);
        if (d.internalRegistryUrl) setRegistryUrl(d.internalRegistryUrl);
      }
      if (setRes.ok) {
        const d = await setRes.json();
        if (d.settings) setSettings(d.settings);
        if (d.internalRegistryUrl) setRegistryUrl(d.internalRegistryUrl);
      }
      if (tokRes.ok) {
        const d = await tokRes.json();
        setTokens(d.tokens ?? []);
      }
      if (migRes.ok) {
        const d = await migRes.json();
        setMigrationStatus(d.migration ?? null);
      }
      if (audRes.ok) {
        const d = await audRes.json();
        setAuditEntries(d.audit ?? []);
      }
    } catch {
      setFeedback({ type: 'err', text: 'Failed to load account package repository.' });
    } finally {
      setBusy(false);
    }
  }, [accountFilter]);

  useEffect(() => {
    if (subTab === 'discovery') return;
    let active = true;
    const timer = window.setTimeout(() => {
      if (active) void loadAccountData();
    }, 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [subTab, loadAccountData]);

  const handleAddRepositoryToProject = async (pkg: InertFrameworkPackageSpec) => {
    const pid = activeProjectId || targetProjectId;
    if (!pid) {
      setFeedback({ type: 'err', text: 'Select a target project before adding a repository.' });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const scope = pkg.isFirstParty ? VALDEVRA_ORGANIZATION_SCOPE : (pkg.npmName.startsWith('@') ? pkg.npmName.split('/')[0]! : VALDEVRA_ORGANIZATION_SCOPE);
      const res = await authFetch(`/api/studio/projects/${encodeURIComponent(pid)}/packages/repositories`, {
        method: 'POST',
        body: JSON.stringify({
          name: `${VALDEVRA_ORGANIZATION_NAME} Internal (${scope})`,
          scopes: [scope],
          authMode: 'none',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'err', text: data.error || 'Could not add repository (ensure you are signed in).' });
        return;
      }
      setFeedback({
        type: 'ok',
        text: `Added "${scope}" repository to project "${pid}". No packages were downloaded, installed, or activated.`,
      });
    } catch {
      setFeedback({ type: 'err', text: 'Network error while registering repository for project.' });
    } finally {
      setBusy(false);
    }
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      let bodyPayload: Record<string, unknown>;
      if (tgzFile) {
        const bytes = new Uint8Array(await tgzFile.arrayBuffer());
        let binary = '';
        for (let i = 0; i < bytes.length; i += 1) {
          binary += String.fromCharCode(bytes[i]!);
        }
        bodyPayload = {
          tarballBase64: btoa(binary),
          visibility: pubVis,
          origin: 'account-owned',
        };
      } else {
        const dependencies: Record<string, string> = {};
        for (const pair of pubDeps.split(',')) {
          const trimmed = pair.trim();
          if (!trimmed) continue;
          const idx = trimmed.lastIndexOf('@');
          if (idx > 0) {
            dependencies[trimmed.slice(0, idx)] = trimmed.slice(idx + 1);
          } else {
            dependencies[trimmed] = 'latest';
          }
        }
        bodyPayload = {
          manifest: {
            name: pubName.trim(),
            version: pubVersion.trim(),
            description: pubDesc.trim(),
            license: 'MIT',
            main: 'index.js',
            dependencies,
          },
          entryCode: pubCode,
          visibility: pubVis,
          origin: pubName.trim().startsWith('@valdevra/') ? 'framework' : 'account-owned',
        };
      }
      const res = await authFetch('/api/studio/packages/account/upload', {
        method: 'POST',
        body: JSON.stringify(bodyPayload),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'err', text: data.error || 'Publish failed.' });
        return;
      }
      setTgzFile(null);
      setFeedback({
        type: 'ok',
        text: `Stored ${data.package.name}@${data.version.version} (${data.version.integrity.slice(0, 22)}...) in your Account Repository.`,
      });
      await loadAccountData();
    } catch {
      setFeedback({ type: 'err', text: 'Upload request failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleToggleVisibility = async (pkg: AccountPkg) => {
    const nextVis = pkg.visibility === 'published' ? 'private' : 'published';
    const res = await authFetch(`/api/studio/packages/account/${encodeURIComponent(pkg.key)}`, {
      method: 'PATCH',
      body: JSON.stringify({ visibility: nextVis }),
    });
    if (res.ok) {
      setFeedback({ type: 'ok', text: `Set ${pkg.name} visibility to "${nextVis}".` });
      await loadAccountData();
    } else {
      const d = await res.json();
      setFeedback({ type: 'err', text: d.error || 'Failed to update visibility.' });
    }
  };

  const handleCheckClosure = async (pkg: AccountPkg) => {
    const latest = pkg.distTags.latest || Object.keys(pkg.versions)[0] || 'latest';
    const res = await authFetch(
      `/api/studio/packages/closure/${encodeURIComponent(pkg.key)}/${encodeURIComponent(latest)}`
    );
    const data = await res.json();
    if (!res.ok) {
      setFeedback({ type: 'err', text: data.error || 'Closure verification failed.' });
      return;
    }
    setClosureResult({
      name: `${pkg.name}@${latest}`,
      ok: Boolean(data.ok),
      detail: data.ok
        ? `Offline ready: ${data.resolved.length} package(s) verified with local artifacts.`
        : `Missing required: ${(data.missing ?? []).map((m: { dependency: string; range: string }) => `${m.dependency}@${m.range}`).join(', ')}`,
    });
  };

  const handleDownloadTarball = async (pkg: AccountPkg, version: string) => {
    const res = await fetch(
      `/api/studio/packages/account/${encodeURIComponent(pkg.key)}/${encodeURIComponent(version)}/download`,
      { headers: getStudioAuthHeaders() }
    );
    if (!res.ok) {
      setFeedback({ type: 'err', text: 'Failed to download package archive.' });
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${pkg.key}-${version}.tgz`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportBackup = async () => {
    const res = await authFetch('/api/studio/packages/backup', { method: 'POST' });
    const data = await res.json();
    if (!res.ok) {
      setFeedback({ type: 'err', text: data.error || 'Backup export failed.' });
      return;
    }
    setBackupJson(JSON.stringify(data, null, 2));
    setFeedback({ type: 'ok', text: `Exported backup (SHA-256: ${String(data.sha256).slice(0, 16)}...).` });
  };

  const handleToggleOfflineMode = async () => {
    if (!settings) return;
    const res = await authFetch('/api/studio/packages/settings', {
      method: 'PUT',
      body: JSON.stringify({
        offlineMode: !settings.offlineMode,
        allowExternalImport: settings.offlineMode ? true : false,
      }),
    });
    if (res.ok) {
      const d = await res.json();
      setSettings(d.settings);
      setFeedback({
        type: 'ok',
        text: d.settings.offlineMode
          ? 'Closed/internal offline mode enabled (no external fallback).'
          : 'Optional external import channel enabled (internal registry remains primary).',
      });
    }
  };

  const handleCreateToken = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/studio/packages/tokens', {
      method: 'POST',
      body: JSON.stringify({
        label: tokenLabel.trim() || 'Package Token',
        projectId: tokenProject || null,
        scopes: tokenScope === 'publish' ? ['read', 'publish'] : ['read'],
        expiresInDays: 90,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setFeedback({ type: 'err', text: data.error || 'Could not create token.' });
      return;
    }
    setFreshToken(data.token);
    setFeedback({ type: 'ok', text: 'Scoped registry token created. Copy it now — it will not be shown again.' });
    await loadAccountData();
  };

  const handleRevokeToken = async (tokenId: string) => {
    const res = await authFetch(`/api/studio/packages/tokens/${encodeURIComponent(tokenId)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      setFeedback({ type: 'ok', text: 'Token revoked immediately.' });
      await loadAccountData();
    }
  };

  const handleMigrationAction = async (action: 'rollback' | 'apply') => {
    const res = await authFetch(`/api/studio/packages/migration/${action}`, { method: 'POST' });
    const data = await res.json();
    if (res.ok) {
      setMigrationStatus(data.migration);
      setFeedback({
        type: 'ok',
        text:
          action === 'rollback'
            ? 'Catalog migration projection rolled back. Master Plugin Registry and existing projects untouched.'
            : 'Catalog migration projection re-applied cleanly.',
      });
      await loadAccountData();
    } else {
      setFeedback({ type: 'err', text: data.error || 'Migration action failed.' });
    }
  };

  return (
    <div className="space-y-4">
      {/* Zero-Impact Guarantee Banner */}
      <div className="rounded-lg border border-sky-200 bg-sky-50/80 dark:border-sky-500/30 dark:bg-sky-950/40 px-4 py-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-2.5 min-w-0">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-sky-700 dark:text-sky-300" aria-hidden="true" />
          <div className="min-w-0">
            <p className="text-xs font-semibold text-sky-950 dark:text-sky-100">
              {VALDEVRA_ORGANIZATION_NAME} Organization ({VALDEVRA_ORGANIZATION_SCOPE}) · Packages Catalog
            </p>
            <p className="text-[11px] text-sky-900/80 dark:text-sky-200/85">
              Official first-party scope:{' '}
              <code className="rounded bg-white/80 dark:bg-sky-900/50 dark:text-sky-100 px-1 py-0.5 font-mono text-[10px] font-semibold">
                {VALDEVRA_ORGANIZATION_SCOPE}
              </code>
              . Inert metadata discovery tagged{' '}
              <code className="rounded bg-white/80 dark:bg-sky-900/50 dark:text-sky-100 px-1 py-0.5 font-mono text-[10px]">
                {FRAMEWORK_PACKAGE_CATALOG_TAG}
              </code>
              . Zero automatic Studio runtime impact; Master Plugin Registry remains independent.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() =>
            navigateWithValdevra(
              cmsRoutes.projectPackages(activeProjectId || targetProjectId || 'project-default')
            )
          }
          className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-sky-300 bg-white px-3 py-1.5 text-xs font-semibold text-sky-900 hover:bg-sky-100 dark:border-sky-400/40 dark:bg-sky-900/60 dark:text-sky-100 dark:hover:bg-sky-800/70 cursor-pointer whitespace-nowrap"
        >
          <Package className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Project Packages</span>
          <ExternalLink className="h-3 w-3" aria-hidden="true" />
        </button>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
          {(
            [
              { id: 'discovery', label: `Catalog (${FRAMEWORK_PACKAGES_CATALOG.length})`, Icon: Package },
              { id: 'account', label: 'My Account Repository', Icon: Archive },
              { id: 'tokens', label: 'Access Tokens', Icon: KeyRound },
              { id: 'migration', label: 'Migration & Audit', Icon: History },
            ] as const
          ).map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setSubTab(id);
                setFeedback(null);
              }}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                subTab === id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {!activeProjectId && projects.length > 0 && subTab === 'discovery' ? (
          <label className="flex items-center gap-2 text-xs text-slate-600">
            <span>Target project:</span>
            <select
              aria-label="Target project for repository registration"
              value={activeProjectId || targetProjectId}
              onChange={(e) => setTargetProjectId(e.target.value)}
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>

      {subTab !== 'discovery' && authRequired ? (
        <StudioAuthPanel
          title="Sign in to manage your Account Repository"
          onAuthenticated={() => {
            setAuthRequired(false);
            void loadAccountData();
          }}
        />
      ) : null}

      {feedback ? (
        <div
          role="status"
          className={`flex items-start justify-between gap-2 rounded-lg border px-3.5 py-2.5 text-xs ${
            feedback.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-500/35 dark:bg-emerald-950/40 dark:text-emerald-200'
              : 'border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-500/35 dark:bg-rose-950/40 dark:text-rose-200'
          }`}
        >
          <div className="flex items-start gap-2">
            {feedback.type === 'ok' ? (
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
            ) : (
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600" aria-hidden="true" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-[11px] font-semibold opacity-70 hover:opacity-100 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {/* SUBTAB 1: INERT CATALOG DISCOVERY */}
      {subTab === 'discovery' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'all', label: `All (${FRAMEWORK_PACKAGES_CATALOG.length})` },
                { id: 'workspace', label: 'Valdevra.js & CMS (25)' },
                { id: 'migrated-spec', label: 'Migrated Specs (150)' },
                { id: 'aliases', label: `Legacy Aliases (${VALDEVRA_CMS_ALIAS_PLAN.length})` },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setOriginFilter(opt.id);
                  setVisibleLimit(24);
                }}
                className={`rounded-md border px-2.5 py-1 text-xs font-medium cursor-pointer ${
                  originFilter === opt.id
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {opt.label}
              </button>
            ))}

            <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:items-center">
              <select
                aria-label="Filter package category"
                value={pkgCategory}
                onChange={(e) => {
                  setPkgCategory(e.target.value);
                  setVisibleLimit(24);
                }}
                className="min-w-0 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-800"
              >
                <option value="all">All Categories</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.label} ({cat.count})
                  </option>
                ))}
              </select>

              <select
                aria-label="Sort packages"
                value={pkgSort}
                onChange={(e) => setPkgSort(e.target.value as 'name' | 'version' | 'updated' | 'organization')}
                className="min-w-0 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-800"
              >
                <option value="name">Sort: Name</option>
                <option value="organization">Sort: Organization</option>
                <option value="version">Sort: Version</option>
                <option value="updated">Sort: Recently Updated</option>
              </select>
            </div>
          </div>

          {selectedPkg ? (
            <div className="rounded-xl border border-slate-300 bg-white p-5 space-y-3 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Package className="h-4 w-4 shrink-0 text-slate-700" aria-hidden="true" />
                    <h3 className="text-base font-bold text-slate-900">{selectedPkg.name}</h3>
                    <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-700">
                      {selectedPkg.npmName}@{selectedPkg.version}
                    </span>
                    <span className="rounded border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-sky-800 dark:border-sky-500/35 dark:bg-sky-950/50 dark:text-sky-200">
                      {FRAMEWORK_PACKAGE_CATALOG_TAG}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600">{selectedPkg.documentationSummary}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedPkg(null)}
                  className="shrink-0 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Close
                </button>
              </div>
              <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4 border-t border-slate-100 pt-3">
                <div>
                  <span className="text-slate-500 block">Organization & Scope</span>
                  <span className="font-semibold text-slate-900">
                    {selectedPkg.organization} ({selectedPkg.scope})
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Canonical Identity</span>
                  <span className="font-mono text-[11px] text-slate-800">{selectedPkg.canonicalNpmName}</span>
                  {selectedPkg.legacyWorkspaceName ? (
                    <span className="block text-[10px] text-amber-700">
                      Workspace alias: {selectedPkg.legacyWorkspaceName}
                    </span>
                  ) : null}
                </div>
                <div>
                  <span className="text-slate-500 block">Compatibility</span>
                  <span className="font-mono text-[11px] text-slate-800">
                    Valdevra.js {selectedPkg.frameworkRange} · SDK {selectedPkg.sdkApiVersion}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">License & Publisher</span>
                  <span className="font-medium text-slate-900">
                    {selectedPkg.license} · {selectedPkg.publisher}
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                <p className="text-[11px] text-slate-500">
                  Dependencies: {selectedPkg.requiredDeps.length > 0 ? selectedPkg.requiredDeps.join(', ') : 'None'}
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleAddRepositoryToProject(selectedPkg)}
                  className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                >
                  <PackagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Add Registry to Project</span>
                </button>
              </div>
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 2xl:grid-cols-3">
            {filteredCatalog.slice(0, visibleLimit).map((pkg) => (
              <div
                key={pkg.id}
                data-catalog-item="framework-package"
                data-framework-package-id={pkg.id}
                className="flex flex-col justify-between gap-3 rounded-lg border border-slate-200 bg-white p-4 transition-colors hover:border-slate-300"
              >
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-slate-900 truncate">{pkg.name}</h3>
                      <p className="font-mono text-[11px] text-slate-500 truncate">
                        {pkg.npmName} · v{pkg.version}
                      </p>
                    </div>
                    <span className="shrink-0 rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                      {pkg.origin === 'migrated-spec' ? 'SPEC' : 'CORE'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 line-clamp-2">{pkg.description}</p>
                  <div className="flex flex-wrap items-center gap-1 pt-0.5">
                    <span className="rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-800 dark:border-emerald-500/35 dark:bg-emerald-950/50 dark:text-emerald-300">
                      {pkg.scope}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded bg-sky-50 px-1.5 py-0.5 text-[10px] font-medium text-sky-800 dark:border dark:border-sky-500/30 dark:bg-sky-950/50 dark:text-sky-200">
                      <Tag className="h-2.5 w-2.5" aria-hidden="true" />
                      {FRAMEWORK_PACKAGE_CATALOG_TAG}
                    </span>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {pkg.categoryLabel}
                    </span>
                    {pkg.legacyWorkspaceName ? (
                      <span className="rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 dark:border-amber-500/35 dark:bg-amber-950/50 dark:text-amber-200">
                        Alias → {pkg.canonicalNpmName}
                      </span>
                    ) : null}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                  <button
                    type="button"
                    onClick={() => setSelectedPkg(pkg)}
                    className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Inspect
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleAddRepositoryToProject(pkg)}
                    className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-2.5 py-1 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                  >
                    <PackagePlus className="h-3 w-3" aria-hidden="true" />
                    <span>Add Registry to Project</span>
                  </button>
                </div>
              </div>
            ))}
          </div>

          {filteredCatalog.length > visibleLimit ? (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                onClick={() => setVisibleLimit((n) => n + 24)}
                className="rounded-md border border-slate-300 bg-white px-4 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
              >
                Show more ({filteredCatalog.length - visibleLimit} remaining)
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* SUBTAB 2: ACCOUNT-OWNED REPOSITORY */}
      {subTab === 'account' && !authRequired ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">Internal npm Registry</p>
              <p className="mt-1 font-mono text-xs font-semibold text-slate-900 break-all">{registryUrl}</p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white p-4 flex items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">Distribution Mode</p>
                <p className="mt-1 text-sm font-bold text-slate-900">
                  {settings?.offlineMode !== false ? 'Closed / Offline Only' : 'Internal + Optional Import'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleToggleOfflineMode()}
                className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
              >
                Toggle
              </button>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white p-4 flex items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">Repository Backups</p>
                <p className="mt-1 text-sm font-bold text-slate-900">{accountPackages.length} stored package(s)</p>
              </div>
              <button
                type="button"
                onClick={() => void handleExportBackup()}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
              >
                <Download className="h-3 w-3" aria-hidden="true" />
                Backup
              </button>
            </div>
          </div>

          {accountStats ? (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Artifact Storage</p>
                <p className="mt-0.5 text-sm font-bold text-slate-900">
                  {accountStats.totalBytes >= 1024 * 1024
                    ? `${(accountStats.totalBytes / (1024 * 1024)).toFixed(2)} MB`
                    : accountStats.totalBytes >= 1024
                      ? `${(accountStats.totalBytes / 1024).toFixed(1)} KB`
                      : `${accountStats.totalBytes} B`}
                </p>
                <p className="text-[10px] text-slate-500">{accountStats.totalVersions} immutable version(s)</p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Official {VALDEVRA_ORGANIZATION_SCOPE}</p>
                <p className="mt-0.5 text-sm font-bold text-emerald-800 dark:text-emerald-300">{accountStats.officialCount}</p>
                <p className="text-[10px] text-slate-500">First-party packages</p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Imported 3P</p>
                <p className="mt-0.5 text-sm font-bold text-slate-900">{accountStats.importedCount}</p>
                <p className="text-[10px] text-slate-500">Original scopes retained</p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Downloads / Deprecated</p>
                <p className="mt-0.5 text-sm font-bold text-slate-900">
                  {accountStats.totalDownloads} <span className="text-xs font-medium text-amber-700 dark:text-amber-300">/ {accountStats.deprecatedVersions} dep</span>
                </p>
                <p className="text-[10px] text-slate-500">{accountStats.totalPackages} total package(s)</p>
              </div>
            </div>
          ) : null}

          {closureResult ? (
            <div
              className={`rounded-lg border px-3.5 py-2.5 text-xs ${
                closureResult.ok
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-500/35 dark:bg-emerald-950/40 dark:text-emerald-200'
                  : 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-500/35 dark:bg-amber-950/40 dark:text-amber-200'
              }`}
            >
              <strong>Dependency Closure ({closureResult.name}):</strong> {closureResult.detail}
            </div>
          ) : null}

          {backupJson ? (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-800">Backup JSON Export Ready</span>
                <button
                  type="button"
                  onClick={() => setBackupJson(null)}
                  className="text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  Close
                </button>
              </div>
              <textarea
                readOnly
                value={backupJson}
                rows={4}
                className="w-full rounded border border-slate-300 bg-white p-2 font-mono text-[11px] text-slate-800"
              />
            </div>
          ) : null}

          {/* Upload / Publish Form */}
          <form onSubmit={handlePublish} className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Upload className="h-4 w-4 text-slate-700" aria-hidden="true" />
              <h3 className="text-sm font-bold text-slate-900">Upload or Publish Package to Account</h3>
            </div>
            <p className="text-xs text-slate-500">
              Official first-party packages must use <code className="font-mono font-semibold text-slate-700">{VALDEVRA_ORGANIZATION_SCOPE}/*</code>. Competing scopes ({DISALLOWED_FIRST_PARTY_SCOPES.join(', ')}) are blocked. Published versions are immutable with SHA-512 SRI integrity.
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <input
                type="text"
                value={pubName}
                onChange={(e) => setPubName(e.target.value)}
                placeholder="@valdevra/my-pkg"
                aria-label="Package name"
                className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-mono text-slate-900"
              />
              <input
                type="text"
                value={pubVersion}
                onChange={(e) => setPubVersion(e.target.value)}
                placeholder="1.0.0"
                aria-label="Package version"
                className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-mono text-slate-900"
              />
              <select
                aria-label="Package visibility"
                value={pubVis}
                onChange={(e) => setPubVis(e.target.value as 'private' | 'published')}
                className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
              >
                <option value="private">Private (Account & Authorized Projects)</option>
                <option value="published">Published (Internal Registry)</option>
              </select>
              <input
                type="file"
                accept=".tgz,application/gzip"
                aria-label="Upload .tgz tarball"
                onChange={(e) => setTgzFile(e.target.files?.[0] ?? null)}
                className="text-xs text-slate-600 file:mr-2 file:rounded file:border file:border-slate-300 file:bg-slate-50 file:px-2 file:py-1 file:text-xs file:text-slate-700 hover:file:bg-slate-100 dark:text-slate-300 dark:file:border-slate-600 dark:file:bg-slate-800 dark:file:text-slate-100 dark:hover:file:bg-slate-700"
              />
            </div>
            {!tgzFile ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  value={pubDesc}
                  onChange={(e) => setPubDesc(e.target.value)}
                  placeholder="Package description"
                  aria-label="Package description"
                  className="rounded-md border border-slate-300 px-3 py-1.5 text-xs text-slate-900"
                />
                <input
                  type="text"
                  value={pubDeps}
                  onChange={(e) => setPubDeps(e.target.value)}
                  placeholder="Dependencies (comma-separated, e.g. @valdevra/core@1.0.0)"
                  aria-label="Dependencies"
                  className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-mono text-slate-900"
                />
                <textarea
                  value={pubCode}
                  onChange={(e) => setPubCode(e.target.value)}
                  rows={2}
                  aria-label="Entry index.js source"
                  className="sm:col-span-2 rounded-md border border-slate-300 p-2 font-mono text-[11px] text-slate-800"
                />
              </div>
            ) : null}
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => void loadAccountData()}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                Refresh
              </button>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
              >
                {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Upload className="h-3.5 w-3.5" aria-hidden="true" />}
                <span>{tgzFile ? `Upload ${tgzFile.name}` : 'Publish to Account Repository'}</span>
              </button>
            </div>
          </form>

          {/* Filter pills */}
          <div className="flex flex-wrap gap-1.5">
            {(['all', 'my', 'published', 'private', 'framework', 'imported'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setAccountFilter(f)}
                className={`rounded-md border px-2.5 py-1 text-xs font-medium capitalize cursor-pointer ${
                  accountFilter === f
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {f === 'my' ? 'My Packages' : f}
              </button>
            ))}
          </div>

          {accountPackages.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-slate-500">
              No packages uploaded to your Account Repository for this filter yet. Upload a <code>.tgz</code> archive or publish one above.
            </div>
          ) : (
            <div className="space-y-2.5">
              {accountPackages.map((pkg) => {
                const latest = pkg.distTags.latest || Object.keys(pkg.versions)[0] || '';
                const verRec = pkg.versions[latest];
                return (
                  <div
                    key={pkg.name}
                    className="rounded-lg border border-slate-200 bg-white p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-semibold text-slate-900">{pkg.name}</span>
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-700">
                          v{latest}
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                            pkg.isFirstParty || pkg.name.startsWith(`${VALDEVRA_ORGANIZATION_SCOPE}/`)
                              ? 'border border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/35 dark:bg-emerald-950/50 dark:text-emerald-300'
                              : 'border border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                          }`}
                        >
                          {pkg.isFirstParty || pkg.name.startsWith(`${VALDEVRA_ORGANIZATION_SCOPE}/`)
                            ? `Official ${VALDEVRA_ORGANIZATION_SCOPE}`
                            : pkg.origin === 'imported'
                              ? 'Imported 3P'
                              : 'Account'}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                            pkg.visibility === 'published'
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 dark:border-emerald-500/35 dark:bg-emerald-950/50 dark:text-emerald-300'
                              : 'bg-amber-50 text-amber-800 border border-amber-200 dark:border-amber-500/35 dark:bg-amber-950/50 dark:text-amber-200'
                          }`}
                        >
                          {pkg.visibility === 'private' ? <Lock className="h-2.5 w-2.5" aria-hidden="true" /> : null}
                          {pkg.visibility}
                        </span>
                        {verRec?.deprecated ? (
                          <span className="rounded border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-800">
                            DEPRECATED
                          </span>
                        ) : null}
                      </div>
                      <p className="text-xs text-slate-600">{pkg.description}</p>
                      {verRec ? (
                        <p className="font-mono text-[10px] text-slate-500 truncate">
                          {verRec.integrity.slice(0, 32)}… · {verRec.sizeBytes} B · {Object.keys(pkg.versions).length} version(s) · {pkg.downloadsCount} download(s)
                        </p>
                      ) : null}
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        {Object.entries(pkg.distTags).map(([tagName, tagVer]) => (
                          <span
                            key={tagName}
                            className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] text-slate-700"
                          >
                            <span>{tagName}: {tagVer}</span>
                            {tagName !== 'latest' ? (
                              <button
                                type="button"
                                aria-label={`Remove dist-tag ${tagName} from ${pkg.name}`}
                                onClick={async () => {
                                  const res = await authFetch(
                                    `/api/studio/npm/-/package/${encodeURIComponent(pkg.name)}/dist-tags/${encodeURIComponent(tagName)}`,
                                    { method: 'DELETE' }
                                  );
                                  if (res.ok) {
                                    setFeedback({ type: 'ok', text: `Removed dist-tag "${tagName}" from ${pkg.name}.` });
                                    await loadAccountData();
                                  } else {
                                    const d = await res.json().catch(() => ({}));
                                    setFeedback({ type: 'err', text: d.error || 'Could not remove dist-tag.' });
                                  }
                                }}
                                className="text-slate-400 hover:text-rose-700 cursor-pointer"
                              >
                                ×
                              </button>
                            ) : null}
                          </span>
                        ))}
                        {(() => {
                          const versionKeys = Object.keys(pkg.versions);
                          const draft = tagDrafts[pkg.key] ?? { tag: 'beta', version: latest || versionKeys[0] || '' };
                          return (
                            <span className="inline-flex items-center gap-1">
                              <select
                                aria-label={`Dist-tag name for ${pkg.name}`}
                                value={draft.tag}
                                onChange={(e) =>
                                  setTagDrafts((prev) => ({
                                    ...prev,
                                    [pkg.key]: { tag: e.target.value, version: draft.version },
                                  }))
                                }
                                className="rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] text-slate-700"
                              >
                                <option value="latest">latest</option>
                                <option value="stable">stable</option>
                                <option value="beta">beta</option>
                                <option value="next">next</option>
                                <option value="canary">canary</option>
                              </select>
                              <select
                                aria-label={`Dist-tag version for ${pkg.name}`}
                                value={draft.version}
                                onChange={(e) =>
                                  setTagDrafts((prev) => ({
                                    ...prev,
                                    [pkg.key]: { tag: draft.tag, version: e.target.value },
                                  }))
                                }
                                className="rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] text-slate-700"
                              >
                                {versionKeys.map((v) => (
                                  <option key={v} value={v}>
                                    {v}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                onClick={async () => {
                                  if (!draft.version) return;
                                  const res = await authFetch(
                                    `/api/studio/npm/-/package/${encodeURIComponent(pkg.name)}/dist-tags/${encodeURIComponent(draft.tag)}`,
                                    {
                                      method: 'PUT',
                                      body: JSON.stringify({ version: draft.version }),
                                    }
                                  );
                                  if (res.ok) {
                                    setFeedback({ type: 'ok', text: `Set dist-tag ${draft.tag} → ${draft.version} on ${pkg.name}.` });
                                    await loadAccountData();
                                  } else {
                                    const d = await res.json().catch(() => ({}));
                                    setFeedback({ type: 'err', text: d.error || 'Could not update dist-tag.' });
                                  }
                                }}
                                className="rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                              >
                                Set Tag
                              </button>
                            </span>
                          );
                        })()}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleCheckClosure(pkg)}
                        className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        Verify Closure
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleVisibility(pkg)}
                        className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        {pkg.visibility === 'published' ? 'Make Private' : 'Publish'}
                      </button>
                      {latest && !verRec?.deprecated ? (
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await authFetch(
                              `/api/studio/packages/account/${encodeURIComponent(pkg.key)}/${encodeURIComponent(latest)}/deprecate`,
                              {
                                method: 'POST',
                                body: JSON.stringify({ message: `Deprecated ${pkg.name}@${latest} via Catalog` }),
                              }
                            );
                            if (res.ok) {
                              setFeedback({ type: 'ok', text: `Deprecated ${pkg.name}@${latest}. Immutable history preserved.` });
                              await loadAccountData();
                            } else {
                              const d = await res.json().catch(() => ({}));
                              setFeedback({ type: 'err', text: d.error || 'Could not deprecate version.' });
                            }
                          }}
                          className="rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 hover:bg-amber-100 dark:border-amber-500/35 dark:bg-amber-950/50 dark:text-amber-200 dark:hover:bg-amber-900/60 cursor-pointer"
                        >
                          Deprecate
                        </button>
                      ) : null}
                      {latest ? (
                        <button
                          type="button"
                          onClick={() => void handleDownloadTarball(pkg, latest)}
                          className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-2.5 py-1 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                        >
                          <Download className="h-3 w-3" aria-hidden="true" />
                          .tgz
                        </button>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : null}

      {/* SUBTAB 3: PROJECT-SCOPED ACCESS TOKENS */}
      {subTab === 'tokens' && !authRequired ? (
        <div className="space-y-4">
          <form onSubmit={handleCreateToken} className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
            <h3 className="text-sm font-bold text-slate-900">Mint Scoped Registry Token</h3>
            <p className="text-xs text-slate-500">
              Tokens are stored solely as SHA-256 hashes, scoped to a single project (or account), and can be revoked instantly.
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <input
                type="text"
                value={tokenLabel}
                onChange={(e) => setTokenLabel(e.target.value)}
                aria-label="Token label"
                placeholder="Token label"
                className="rounded-md border border-slate-300 px-3 py-1.5 text-xs text-slate-900"
              />
              <select
                aria-label="Token project scope"
                value={tokenProject}
                onChange={(e) => setTokenProject(e.target.value)}
                className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
              >
                <option value="">Account-wide (owner only)</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    Project: {p.name}
                  </option>
                ))}
              </select>
              <select
                aria-label="Token permission scope"
                value={tokenScope}
                onChange={(e) => setTokenScope(e.target.value as 'read' | 'publish')}
                className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
              >
                <option value="read">Read / Install only</option>
                <option value="publish">Read + Publish</option>
              </select>
            </div>
            <button
              type="submit"
              className="rounded-md bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
            >
              Generate Token
            </button>
          </form>

          {freshToken ? (
            <div className="rounded-lg border border-amber-300 bg-amber-50 dark:border-amber-500/40 dark:bg-amber-950/40 p-3 space-y-1.5">
              <p className="text-xs font-semibold text-amber-950 dark:text-amber-100">Copy your new token now (shown once):</p>
              <div className="flex items-center gap-2">
                <code className="flex-1 rounded bg-white dark:bg-slate-900 px-2 py-1 font-mono text-[11px] text-slate-900 dark:text-slate-100 break-all border border-amber-200 dark:border-amber-500/35">
                  {freshToken}
                </code>
                <button
                  type="button"
                  onClick={() => void navigator.clipboard?.writeText(freshToken)}
                  className="inline-flex items-center gap-1 rounded border border-amber-300 bg-white px-2.5 py-1 text-xs font-semibold text-amber-900 dark:border-amber-400/40 dark:bg-amber-900/60 dark:text-amber-100 cursor-pointer"
                >
                  <Copy className="h-3 w-3" aria-hidden="true" />
                  Copy
                </button>
              </div>
            </div>
          ) : null}

          <div className="space-y-2">
            {tokens.map((tok) => (
              <div
                key={tok.id}
                className="rounded-lg border border-slate-200 bg-white px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div className="space-y-0.5">
                  <p className="font-semibold text-slate-900">{tok.label}</p>
                  <p className="font-mono text-[11px] text-slate-500">
                    scope: {tok.scopes.join(', ')} · project: {tok.projectId ?? 'account'} · {tok.revokedAt ? 'REVOKED' : 'active'}
                  </p>
                </div>
                {!tok.revokedAt ? (
                  <button
                    type="button"
                    onClick={() => void handleRevokeToken(tok.id)}
                    className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-800 hover:bg-rose-100 dark:border-rose-500/35 dark:bg-rose-950/50 dark:text-rose-200 dark:hover:bg-rose-900/60 cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" aria-hidden="true" />
                    Revoke
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* SUBTAB 4: MIGRATION & AUDIT */}
      {subTab === 'migration' && !authRequired ? (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Controlled Catalog Migration Verification</h3>
                <p className="text-xs text-slate-500">
                  Migrated from retired plugin <code>valdevra-packages-registry</code> → <code>Catalog → Packages (@valdevra)</code>. Registry packages now live exclusively in Catalog; Master Plugin Registry remains independent.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {migrationStatus?.status === 'rolled-back' ? (
                  <button
                    type="button"
                    onClick={() => void handleMigrationAction('apply')}
                    className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                  >
                    <RefreshCw className="h-3 w-3" aria-hidden="true" />
                    Re-Apply Projection
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleMigrationAction('rollback')}
                    className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 dark:border-amber-500/35 dark:bg-amber-950/50 dark:text-amber-200 dark:hover:bg-amber-900/60 cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" aria-hidden="true" />
                    Rollback Metadata
                  </button>
                )}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 text-xs">
              <div className="rounded border border-slate-100 bg-slate-50 p-3">
                <span className="text-slate-500 block">Status</span>
                <span className="font-bold uppercase text-slate-900">{migrationStatus?.status ?? 'applied'}</span>
              </div>
              <div className="rounded border border-slate-100 bg-slate-50 p-3">
                <span className="text-slate-500 block">Migrated Specs</span>
                <span className="font-bold tabular-nums text-slate-900">
                  {migrationCheck.migratedCount}/{migrationCheck.sourceCount}
                </span>
              </div>
              <div className="rounded border border-slate-100 bg-slate-50 p-3">
                <span className="text-slate-500 block">Workspace Packages</span>
                <span className="font-bold tabular-nums text-slate-900">{migrationCheck.workspaceCount}</span>
              </div>
              <div className="rounded border border-slate-100 bg-slate-50 p-3">
                <span className="text-slate-500 block">Integrity Check</span>
                <span className="font-bold text-emerald-700 dark:text-emerald-300">
                  {migrationCheck.uniqueIds && migrationCheck.missingIds.length === 0 ? 'PASSED' : 'CHECK'}
                </span>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="border-b border-slate-200 px-4 py-3 text-xs font-bold text-slate-900">
              Package Ecosystem Audit Trail ({auditEntries.length})
            </div>
            <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
              {auditEntries.map((ev) => (
                <div key={ev.id} className="px-4 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="font-semibold text-slate-900">{ev.action}</span>{' '}
                    <span className="font-mono text-[11px] text-slate-500">{ev.target}</span>
                    <p className="text-[11px] text-slate-600">{ev.detail}</p>
                  </div>
                  <span className="text-[10px] font-mono text-slate-400 whitespace-nowrap">
                    {ev.scope} · {ev.outcome}
                  </span>
                </div>
              ))}
              {auditEntries.length === 0 ? (
                <div className="px-4 py-6 text-center text-xs text-slate-500">
                  Sign in as Studio superadmin to view the ecosystem audit trail.
                </div>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
