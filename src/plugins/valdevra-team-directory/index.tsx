import React, { useMemo, useState } from 'react';
import { Mail, Users } from '@/src/valdevra/iconsReact';
import {
  defineValdevraPlugin,
  type ValdevraBlockEditorProps,
  type ValdevraBlockRenderProps,
  type ValdevraSlotComponentProps,
} from '@cmsvaldevra/sdk';
import { valdevraTeamDirectoryManifest } from './manifest';
import { teamDirectorySettingsConfig, type TeamDirectorySettings } from './settings';

export { valdevraTeamDirectoryManifest, teamDirectorySettingsConfig };

interface TeamMember {
  name: string;
  role: string;
  department: string;
  email: string;
  summary: string;
}

function parseMembers(raw: string): TeamMember[] {
  return raw
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      const [name = '', role = '', department = 'Team', email = '', ...rest] = line.split('|');
      return {
        name: name.trim(),
        role: role.trim(),
        department: department.trim() || 'Team',
        email: email.trim(),
        summary: rest.join('|').trim(),
      };
    })
    .filter((m) => m.name.length > 0);
}

function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');
}

function TeamDirectoryView({
  cfg,
  headingOverride,
}: {
  cfg: TeamDirectorySettings;
  headingOverride?: string;
}) {
  const members = useMemo(() => parseMembers(cfg.membersText), [cfg.membersText]);
  const departments = useMemo(
    () => ['All', ...Array.from(new Set(members.map((m) => m.department)))],
    [members]
  );
  const [dept, setDept] = useState('All');

  if (members.length === 0) return null;
  const visible = dept === 'All' ? members : members.filter((m) => m.department === dept);
  const gridClass =
    cfg.columns === '4'
      ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
      : cfg.columns === '2'
        ? 'grid-cols-1 sm:grid-cols-2'
        : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3';

  return (
    <section
      aria-label={headingOverride || cfg.heading}
      className="border p-5 sm:p-6 space-y-4"
      style={{
        backgroundColor: 'var(--valdevra-surface)',
        borderColor: 'var(--valdevra-border)',
        color: 'var(--valdevra-text)',
        borderRadius: 'var(--valdevra-radius-card)',
      }}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4" style={{ color: 'var(--valdevra-accent)' }} aria-hidden="true" />
            <h3 className="text-lg font-bold tracking-tight">{headingOverride || cfg.heading}</h3>
          </div>
          {cfg.subheading ? (
            <p className="text-xs" style={{ color: 'var(--valdevra-text-muted)' }}>
              {cfg.subheading}
            </p>
          ) : null}
        </div>

        {cfg.showDepartmentFilter && departments.length > 2 ? (
          <div className="flex flex-wrap gap-1.5">
            {departments.map((d) => {
              const active = d === dept;
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDept(d)}
                  className="border px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
                  style={{
                    backgroundColor: active ? 'var(--valdevra-accent)' : 'var(--valdevra-bg)',
                    color: active ? 'var(--valdevra-accent-text)' : 'var(--valdevra-text-muted)',
                    borderColor: active ? 'var(--valdevra-accent)' : 'var(--valdevra-border)',
                    borderRadius: 'var(--valdevra-radius-button)',
                  }}
                >
                  {d}
                </button>
              );
            })}
          </div>
        ) : null}
      </div>

      <div className={`grid gap-3 ${gridClass}`}>
        {visible.map((m) => (
          <article
            key={`${m.name}-${m.email}`}
            className="border p-4 space-y-2.5"
            style={{
              backgroundColor: 'var(--valdevra-bg)',
              borderColor: 'var(--valdevra-border)',
              borderRadius: 'var(--valdevra-radius-button)',
            }}
          >
            <div className="flex items-center gap-3">
              <div
                aria-hidden="true"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full font-mono text-xs font-bold"
                style={{
                  backgroundColor: 'var(--valdevra-surface-muted)',
                  color: 'var(--valdevra-accent)',
                  border: '1px solid var(--valdevra-border)',
                }}
              >
                {initialsOf(m.name)}
              </div>
              <div className="min-w-0">
                <h4 className="text-sm font-bold truncate">{m.name}</h4>
                <p className="text-[11px] truncate" style={{ color: 'var(--valdevra-text-muted)' }}>
                  {m.role} · {m.department}
                </p>
              </div>
            </div>
            {cfg.showSummaryBio && m.summary ? (
              <p className="text-xs leading-relaxed" style={{ color: 'var(--valdevra-text-muted)' }}>
                {m.summary}
              </p>
            ) : null}
            {cfg.showEmailLinks && m.email.includes('@') ? (
              <a
                href={`mailto:${m.email}`}
                className="inline-flex items-center gap-1.5 font-mono text-[11px] hover:underline"
                style={{ color: 'var(--valdevra-accent)' }}
              >
                <Mail className="h-3 w-3" aria-hidden="true" />
                {m.email}
              </a>
            ) : null}
          </article>
        ))}
      </div>
    </section>
  );
}

function TeamEditor({ block, onChange }: ValdevraBlockEditorProps) {
  const data = block.data ?? {};
  const heading = typeof data.heading === 'string' ? data.heading : '';
  return (
    <div className="rounded-md border border-slate-200 bg-slate-50 p-3 text-xs space-y-2">
      <p className="font-semibold text-slate-800">Team Directory Block</p>
      <input
        type="text"
        value={heading}
        onChange={(e) => onChange({ ...data, heading: e.target.value })}
        placeholder="Custom heading override (optional)"
        className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
      />
    </div>
  );
}

export const valdevraTeamDirectoryPlugin = defineValdevraPlugin<TeamDirectorySettings>({
  manifest: valdevraTeamDirectoryManifest,
  settings: teamDirectorySettingsConfig,
  blocks: (_api, ctx) => [
    {
      type: 'team-directory',
      label: 'Team Directory',
      category: 'plugin',
      description: 'Filterable department and staff showcase roster.',
      defaultData: { heading: '' },
      EditorComponent: TeamEditor,
      RenderComponent: function TeamBlockRender({ block }: ValdevraBlockRenderProps) {
        const data = block.data ?? {};
        const override = typeof data.heading === 'string' && data.heading.trim() ? data.heading.trim() : undefined;
        return <TeamDirectoryView cfg={ctx.getSettings()} headingOverride={override} />;
      },
    },
  ],
  slots: (_api, ctx) => [
    {
      slotName: 'frontend.afterContent',
      priority: 56,
      Component: function TeamAfterSlot(props: ValdevraSlotComponentProps) {
        const cfg = ctx.getSettings();
        if (!cfg.autoShowOnPages || props.context.entry?.typeId !== 'page') return null;
        return <TeamDirectoryView cfg={cfg} />;
      },
    },
  ],
});

export default valdevraTeamDirectoryPlugin;
