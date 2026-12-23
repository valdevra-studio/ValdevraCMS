import React, { useEffect, useState } from 'react';
import { ArrowRightLeft, Plus, Trash2 } from '@/src/valdevra/iconsReact';
import {
  defineValdevraPlugin,
  navigateValdevra,
  type ValdevraPluginAPI,
  type ValdevraSlotComponentProps,
} from '@cmsvaldevra/sdk';
import { valdevraRedirectManagerManifest } from './manifest';
import { redirectManagerSettingsConfig, type RedirectManagerSettings } from './settings';

export { valdevraRedirectManagerManifest, redirectManagerSettingsConfig };

export interface RedirectRule {
  id: string;
  from: string;
  to: string;
  code: '301' | '302';
  enabled: boolean;
  hits: number;
}

const RULES_KEY = 'url_redirect_rules_v1';

export function normalizePathRule(raw: string): string {
  const t = raw.trim();
  if (!t) return '';
  const withSlash = t.startsWith('/') ? t : `/${t}`;
  return withSlash.length > 1 && withSlash.endsWith('/') ? withSlash.slice(0, -1) : withSlash;
}

export function parseSeedRedirectRules(
  raw: string,
  defaultCode: '301' | '302'
): RedirectRule[] {
  return raw
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line, i) => {
      const [fromRaw = '', toRaw = ''] = line.split('->');
      return {
        id: `seed-${i}`,
        from: normalizePathRule(fromRaw),
        to: toRaw.trim(),
        code: defaultCode,
        enabled: true,
        hits: 0,
      };
    })
    .filter((r) => r.from.length > 1 && r.to.length > 0 && !r.from.startsWith('/admin'));
}

export function matchRedirectRule(
  pathname: string,
  rules: RedirectRule[],
  caseInsensitive: boolean
): RedirectRule | null {
  const clean = normalizePathRule(pathname);
  if (!clean || clean.startsWith('/admin')) return null;
  const target = caseInsensitive ? clean.toLowerCase() : clean;
  for (const r of rules) {
    if (!r.enabled || !r.from || r.from.startsWith('/admin')) continue;
    const ruleFrom = normalizePathRule(r.from);
    if ((caseInsensitive ? ruleFrom.toLowerCase() : ruleFrom) === target) {
      return r;
    }
  }
  return null;
}

function RedirectWatcherSlot({
  api,
  getSettings,
  pathname,
}: {
  api: ValdevraPluginAPI;
  getSettings: () => RedirectManagerSettings;
  pathname?: string;
}) {
  const cfg = getSettings();
  const currentPath =
    pathname || (typeof window !== 'undefined' ? window.location.pathname : '');

  useEffect(() => {
    if (!cfg.enableRedirects || typeof window === 'undefined' || !currentPath) return;
    let cancelled = false;
    if (currentPath.startsWith('/admin')) return;

    void api.storage.get<RedirectRule[]>(RULES_KEY).then(async (stored) => {
      if (cancelled) return;
      const customRules = Array.isArray(stored) ? stored : [];
      const seedRules = parseSeedRedirectRules(cfg.seedRulesText, cfg.defaultStatusCode);
      const matched = matchRedirectRule(
        currentPath,
        [...customRules, ...seedRules],
        cfg.caseInsensitiveMatch
      );
      if (!matched) return;
      if (customRules.some((r) => r.id === matched.id)) {
        const bumped = customRules.map((r) =>
          r.id === matched.id ? { ...r, hits: r.hits + 1 } : r
        );
        await api.storage.set(RULES_KEY, bumped);
      }
      const search = cfg.preserveQueryParams ? window.location.search : '';
      const dest = matched.to.startsWith('/') ? `${matched.to}${search}` : '';
      if (dest && dest !== `${currentPath}${window.location.search}`) {
        if (cfg.showRedirectToast) {
          api.ui.notify({
            title: `Redirected (${matched.code})`,
            description: `${matched.from} → ${dest}`,
            variant: 'default',
          });
        }
        navigateValdevra(dest);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [
    api,
    currentPath,
    cfg.enableRedirects,
    cfg.caseInsensitiveMatch,
    cfg.defaultStatusCode,
    cfg.preserveQueryParams,
    cfg.seedRulesText,
    cfg.showRedirectToast,
  ]);

  return null;
}

function RedirectManagerWidget({
  api,
  getSettings,
}: {
  api: ValdevraPluginAPI;
  getSettings: () => RedirectManagerSettings;
}) {
  const cfg = getSettings();
  const [rules, setRules] = useState<RedirectRule[]>([]);
  const [fromPath, setFromPath] = useState('');
  const [toPath, setToPath] = useState('');

  useEffect(() => {
    let active = true;
    void api.storage.get<RedirectRule[]>(RULES_KEY).then((rows) => {
      if (active && Array.isArray(rows)) setRules(rows);
    });
    return () => {
      active = false;
    };
  }, [api]);

  const addRule = async (e: React.FormEvent) => {
    e.preventDefault();
    const from = normalizePathRule(fromPath);
    const to = normalizePathRule(toPath);
    if (!from || !to || from === to || from.startsWith('/admin')) {
      api.ui.notify({
        title: 'Invalid redirect rule',
        description: 'Source must be a non-admin path different from destination.',
        variant: 'error',
      });
      return;
    }
    const ruleId = `rd-${new Date().getTime().toString(36)}`;
    const next: RedirectRule[] = [
      {
        id: ruleId,
        from,
        to,
        code: cfg.defaultStatusCode,
        enabled: true,
        hits: 0,
      },
      ...rules.filter((r) => r.from !== from),
    ].slice(0, 100);
    setRules(next);
    setFromPath('');
    setToPath('');
    await api.storage.set(RULES_KEY, next);
  };

  const removeRule = async (id: string) => {
    const next = rules.filter((r) => r.id !== id);
    setRules(next);
    await api.storage.set(RULES_KEY, next);
  };

  const seedCount = parseSeedRedirectRules(cfg.seedRulesText, cfg.defaultStatusCode).length;

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ArrowRightLeft className="h-4 w-4 text-slate-700" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-slate-900">URL Redirect Rules</h3>
        </div>
        <span className="font-mono text-[11px] text-slate-500 tabular-nums">
          {rules.length} custom · {seedCount} default
        </span>
      </div>

      <form onSubmit={(e) => void addRule(e)} className="grid gap-2 sm:grid-cols-12">
        <input
          type="text"
          value={fromPath}
          onChange={(e) => setFromPath(e.target.value)}
          placeholder="/old-slug"
          aria-label="Redirect source path"
          className="sm:col-span-5 rounded border border-slate-300 px-2.5 py-1.5 font-mono text-xs text-slate-900"
        />
        <input
          type="text"
          value={toPath}
          onChange={(e) => setToPath(e.target.value)}
          placeholder="/posts/new-slug"
          aria-label="Redirect target path"
          className="sm:col-span-5 rounded border border-slate-300 px-2.5 py-1.5 font-mono text-xs text-slate-900"
        />
        <button
          type="submit"
          className="sm:col-span-2 inline-flex items-center justify-center gap-1 rounded bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Add
        </button>
      </form>

      {rules.length === 0 ? (
        <p className="text-xs text-slate-500">
          No custom rules stored yet. Static rules from settings ({seedCount}) remain active.
        </p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {rules.slice(0, 6).map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-2 py-1.5 text-xs">
              <span className="font-mono text-[11px] text-slate-800 truncate">
                <strong className="text-slate-500">{r.code}</strong> {r.from} → {r.to}
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <span className="font-mono text-[10px] text-slate-500 tabular-nums">{r.hits} hits</span>
                <button
                  type="button"
                  aria-label={`Delete redirect ${r.from}`}
                  onClick={() => void removeRule(r.id)}
                  className="text-slate-400 hover:text-rose-600 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export const valdevraRedirectManagerPlugin = defineValdevraPlugin<RedirectManagerSettings>({
  manifest: valdevraRedirectManagerManifest,
  settings: redirectManagerSettingsConfig,
  slots: (api, ctx) => [
    {
      slotName: 'frontend.header',
      priority: 2,
      Component: function RedirectHeaderWatcher(slotProps: ValdevraSlotComponentProps) {
        return (
          <RedirectWatcherSlot
            api={api}
            getSettings={ctx.getSettings}
            pathname={slotProps.context.pathname}
          />
        );
      },
    },
    {
      slotName: 'admin.dashboard.widgets',
      priority: 30,
      Component: function RedirectAdminWidget() {
        return <RedirectManagerWidget api={api} getSettings={ctx.getSettings} />;
      },
    },
  ],
});

export default valdevraRedirectManagerPlugin;
