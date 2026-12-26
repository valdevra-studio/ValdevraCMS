import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, SearchCheck } from '@/src/valdevra/iconsReact';
import {
  navigateValdevra,
  type ValdevraContentEntry,
  type ValdevraPluginAPI,
  type ValdevraSlotComponentProps,
} from '@cmsvaldevra/sdk';
import { analyzeSeo, type SeoService } from '../services';
import { resolveScopedDashboardPath } from '@/src/valdevra/navigationScope';

export function createSeoEditorSidebar(api: ValdevraPluginAPI) {
  return function SeoEditorSidebar({ context }: ValdevraSlotComponentProps) {
    const entry = context.entry;
    if (!entry) return null;

    const svc = api.services.get<SeoService>('seo:analyze');
    const result = svc ? svc.analyzeEntry(entry) : analyzeSeo(entry);

    return (
      <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <SearchCheck className="h-4 w-4 text-blue-600" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-slate-900">SEO Pro Analyzer</h3>
          </div>
          <span className="font-mono text-xs font-semibold tabular-nums text-slate-700">
            {result.score}%
          </span>
        </div>

        <div className="rounded-md border border-slate-200 bg-slate-50/70 p-3 space-y-1">
          <p className="font-mono text-[10px] text-emerald-700 truncate">
            https://valdevracms.local{entry.slug}
          </p>
          <p className="text-sm font-medium text-blue-700 leading-snug line-clamp-1">
            {(typeof entry.fields.seoTitle === 'string' && entry.fields.seoTitle.trim()) || entry.title}
          </p>
          <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">
            {(typeof entry.fields.seoDescription === 'string' && entry.fields.seoDescription.trim()) ||
              (typeof entry.fields.excerpt === 'string' && entry.fields.excerpt.trim()) ||
              'Add a meta description to control how this entry appears in search results.'}
          </p>
        </div>

        <div className="space-y-2 border-t border-slate-100 pt-3">
          {result.checks.map((chk) => (
            <div key={chk.label} className="flex items-start gap-2 text-xs">
              {chk.passed ? (
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
              ) : (
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" aria-hidden="true" />
              )}
              <div>
                <p className="font-medium text-slate-800">{chk.label}</p>
                <p className="text-slate-500">{chk.hint}</p>
              </div>
            </div>
          ))}
        </div>

        {context.onUpdateEntry ? (
          <div className="border-t border-slate-100 pt-3 space-y-2">
            <label className="block text-xs font-medium text-slate-700">
              Focus Keyword
              <input
                type="text"
                value={typeof entry.fields.focusKeyword === 'string' ? entry.fields.focusKeyword : ''}
                onChange={(e) =>
                  context.onUpdateEntry?.({
                    fields: { ...entry.fields, focusKeyword: e.target.value },
                  })
                }
                placeholder="e.g. modular publishing"
                className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900"
              />
            </label>
          </div>
        ) : null}
      </div>
    );
  };
}

export function createSeoAdminRoute(api: ValdevraPluginAPI) {
  return function SeoAuditAdminPage() {
    const [entries, setEntries] = useState<ValdevraContentEntry[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
      let mounted = true;
      const refresh = () => {
        void api.content.query('*').then((list) => {
          if (mounted) {
            setEntries(list);
            setLoading(false);
          }
        });
      };
      refresh();
      const unsubscribe = api.hooks.addAction('content:afterSave', () => {
        refresh();
      });
      return () => {
        mounted = false;
        unsubscribe();
      };
    }, []);

    const svc = api.services.get<SeoService>('seo:analyze');

    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">SEO Suite Audit</h1>
          <p className="mt-1 text-sm text-slate-600">
            Live metadata readiness across all content entries via the{' '}
            <code className="font-mono text-xs">seo:analyze</code> service.
          </p>
        </div>

        {loading ? (
          <div className="rounded-lg border border-slate-200 bg-white p-6 text-sm text-slate-500">
            Running SEO diagnostics...
          </div>
        ) : (
          <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <tr>
                  <th className="px-4 py-3">Entry Title</th>
                  <th className="px-4 py-3">Slug</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Title Chars</th>
                  <th className="px-4 py-3 text-right">Desc Chars</th>
                  <th className="px-4 py-3 text-right">Readiness</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {entries.map((entry) => {
                  const res = svc ? svc.analyzeEntry(entry) : analyzeSeo(entry);
                  return (
                    <tr key={entry.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-medium text-slate-900">
                        <button
                          type="button"
                          onClick={() => navigateValdevra(resolveScopedDashboardPath(`/content/${entry.id}`))}
                          className="text-left hover:underline"
                        >
                          {entry.title}
                        </button>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600">{entry.slug}</td>
                      <td className="px-4 py-3 text-xs capitalize text-slate-600">{entry.status}</td>
                      <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-slate-700">
                        {res.titleLength}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-slate-700">
                        {res.descriptionLength}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums text-slate-900">
                        {res.score}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  };
}
