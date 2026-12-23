import React, { useMemo, useState } from 'react';
import type { ValdevraPluginAPI } from '@cmsvaldevra/sdk';
import { ValdevraIcon } from '@/src/valdevra/iconElement';
import { clearRuntimeWarnings, getRuntimeDiagnostics } from '@/src/valdevra/hooks';
import { getIconRegistryStats } from '@/src/valdevra/icons';
import { listInspectableStores } from '@/src/valdevra/storeInspector';
import { getActiveMotionCount } from '@/src/valdevra/motion';
import { cx } from '@/src/valdevra/classes';
import { Valdevra } from '@/src/valdevra/native';
import type { DeveloperToolsSettings } from '../settings';

const MIGRATION_MATRIX = [
  { original: 'react', native: 'Valdevra.Runtime', consumers: '171 in src/ (174 total)', status: 'Coexists (Native Ready)', notes: 'view.ts + signals.ts + hooks.ts (react ^19.2.1 installed)' },
  { original: 'react-dom', native: 'Valdevra.DOM', consumers: '4 in src/ (7 total)', status: 'Coexists (Native Ready)', notes: 'dom.ts + view.ts mount/hydrate (react-dom ^19.2.1 installed)' },
  { original: 'zod', native: 'Valdevra.Schema', consumers: '0 runtime (1 template)', status: 'Native Switched', notes: 'validator.ts + zodCompat.ts + @valdevra/core/zod-compat (uninstalled)' },
  { original: 'lucide-react', native: 'Valdevra.Icons', consumers: '0 files (native active)', status: 'Native Switched', notes: 'icons.ts + iconsReact.tsx across 124 src/ UI files & npmRegistry (uninstalled)' },
  { original: 'clsx', native: 'Valdevra.Classes', consumers: '0 files (native active)', status: 'Native Switched', notes: 'classes.ts cx/cxUnique via npmRegistry (uninstalled)' },
  { original: 'tailwind-merge', native: 'Valdevra.Styles', consumers: '0 files (native active)', status: 'Native Switched', notes: 'twStyles.ts + styles.ts via npmRegistry (uninstalled)' },
  { original: 'class-variance-authority', native: 'Valdevra.Variants', consumers: '0 files (native active)', status: 'Native Switched', notes: 'variants.ts createVariants/cva via npmRegistry (uninstalled)' },
  { original: 'zustand', native: 'Valdevra.Store', consumers: '0 files (native active)', status: 'Native Switched', notes: 'storeCompat.ts + store.ts via npmRegistry (uninstalled)' },
  { original: 'motion/react', native: 'Valdevra.Motion', consumers: '0 files (native active)', status: 'Native Switched', notes: 'motionReact.tsx + motion.ts across all UI & npmRegistry (uninstalled)' },
];

export function DeveloperToolsView({
  api,
  getSettings,
}: {
  api: ValdevraPluginAPI;
  getSettings: () => DeveloperToolsSettings;
}) {
  const settings = getSettings();
  const [tick, setTick] = useState(0);

  const diag = useMemo(() => {
    void tick;
    return api.runtime.getDiagnostics();
  }, [api, tick]);

  const rtDiag = useMemo(() => {
    void tick;
    return getRuntimeDiagnostics();
  }, [tick]);

  const iconStats = useMemo(() => {
    void tick;
    return getIconRegistryStats();
  }, [tick]);

  const storeCount = useMemo(() => {
    void tick;
    return listInspectableStores().length;
  }, [tick]);

  const namespaceKeys = Object.keys(Valdevra);

  return (
    <div className="space-y-5 min-w-0">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 pb-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <ValdevraIcon name="bug" size={20} className="text-slate-700 shrink-0" />
            <h1 className="text-xl font-bold text-slate-900">Valdevra Developer Tools</h1>
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Live CMS kernel telemetry, native Valdevra namespace inspection, runtime diagnostics, and dependency migration matrix.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setTick((t) => t + 1)}
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 self-start sm:self-auto"
        >
          <ValdevraIcon name="refresh-cw" size={14} />
          Refresh Snapshot
        </button>
      </header>

      {/* Telemetry Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'SDK API', value: `v${diag.apiVersion}` },
          { label: 'Active Plugins', value: String(diag.activePluginCount) },
          { label: 'Native Namespaces', value: `${namespaceKeys.length} / 9` },
          { label: 'Registered Icons', value: String(iconStats.total) },
          { label: 'Tracked Stores', value: String(storeCount) },
          { label: 'Active Motions', value: String(getActiveMotionCount()) },
          { label: 'Runtime Warnings', value: String(rtDiag.warnings.length) },
          { label: 'Cache Hits / Miss', value: `${diag.cacheStats.hits} / ${diag.cacheStats.misses}` },
        ].map((card) => (
          <div key={card.label} className="rounded-lg border border-slate-200 bg-white p-3.5">
            <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">{card.label}</p>
            <p className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-900">{card.value}</p>
          </div>
        ))}
      </div>

      {/* Native Migration Matrix */}
      {settings.showMigrationMatrix && (
        <section className="rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="border-b border-slate-200 px-4 py-3">
            <h2 className="text-sm font-semibold text-slate-900">Native Framework Replacement Matrix</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              7 replaced dependencies have been removed from package.json; react and react-dom remain installed for active React rendering.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Original Package</th>
                  <th className="px-4 py-2.5 font-semibold">Native Module</th>
                  <th className="px-4 py-2.5 font-semibold">Audited Consumers</th>
                  <th className="px-4 py-2.5 font-semibold">Status</th>
                  <th className="px-4 py-2.5 font-semibold">Implementation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {MIGRATION_MATRIX.map((row) => (
                  <tr key={row.original}>
                    <td className="px-4 py-2.5 font-mono text-slate-800">{row.original}</td>
                    <td className="px-4 py-2.5 font-mono font-semibold text-slate-900">{row.native}</td>
                    <td className="px-4 py-2.5 font-mono text-slate-600 whitespace-nowrap">{row.consumers}</td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <span
                        className={cx(
                          'inline-block rounded px-2 py-0.5 text-[11px] font-medium border whitespace-nowrap',
                          row.status === 'Ready for Switch'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : row.status === 'Migrating'
                              ? 'bg-blue-50 text-blue-800 border-blue-200'
                              : 'bg-slate-50 text-slate-700 border-slate-200'
                        )}
                      >
                        {row.status}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">{row.notes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Warnings & Hook Tree */}
      <section className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900">Runtime Warnings ({rtDiag.warnings.length})</h2>
          <button
            type="button"
            onClick={() => {
              clearRuntimeWarnings();
              setTick((t) => t + 1);
            }}
            className="text-xs text-slate-500 hover:text-slate-800"
          >
            Clear
          </button>
        </div>
        {rtDiag.warnings.length === 0 ? (
          <p className="text-xs text-slate-500">No hook-order or runtime warnings recorded.</p>
        ) : (
          <ul className="space-y-1.5 text-xs font-mono">
            {rtDiag.warnings.map((w) => (
              <li key={w.id} className="rounded border border-amber-200 bg-amber-50 px-3 py-2 text-amber-900">
                [{w.source}] {w.message}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
