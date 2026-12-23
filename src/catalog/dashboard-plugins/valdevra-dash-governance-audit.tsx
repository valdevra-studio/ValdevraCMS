import React from 'react';
import { ArrowRight, ShieldCheck } from '@/src/valdevra/iconsReact';
import { z } from '@/src/valdevra/zodCompat';
import {
  API_VERSION,
  definePluginSettings,
  defineValdevraPlugin,
  type ValdevraPluginAPI,
} from '@cmsvaldevra/sdk';

const settingsSchema = z.object({
  showRoleBreakdown: z.boolean(),
  showSafeModeAction: z.boolean(),
});

export type GovernanceAuditSettings = z.infer<typeof settingsSchema>;

const governanceAuditSettings = definePluginSettings({
  id: 'valdevra-dash-governance-audit',
  title: 'Governance & RBAC Monitor',
  description: 'Display real user accounts, roles, permissions coverage, and Safe Mode recovery shortcut.',
  schema: settingsSchema,
  defaults: {
    showRoleBreakdown: true,
    showSafeModeAction: true,
  },
});

function createGovernanceWidget(api: ValdevraPluginAPI) {
  return function GovernanceWidget() {
    const users = api.auth.listUsers();
    const roles = api.auth.getRoles();
    const activePlugins = api.runtime.listActivePluginIds();
    const currentRole = api.auth.getCurrentRole();

    return (
      <div className="rounded-lg border border-slate-200 bg-white p-4 sm:p-5 space-y-3 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <ShieldCheck className="h-4 w-4 text-slate-600 shrink-0" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-slate-900 truncate">
              Governance & RBAC
            </h3>
          </div>
          <button
            type="button"
            onClick={() => api.routes.navigate('/admin/users')}
            className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline shrink-0"
          >
            Manage
            <ArrowRight className="h-3 w-3" aria-hidden="true" />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2 text-xs">
          <div className="rounded-md bg-slate-50 border border-slate-100 p-2.5">
            <p className="text-slate-500">Users</p>
            <p className="mt-0.5 font-mono text-sm font-bold tabular-nums text-slate-900">
              {users.length}
            </p>
          </div>
          <div className="rounded-md bg-slate-50 border border-slate-100 p-2.5">
            <p className="text-slate-500">Roles</p>
            <p className="mt-0.5 font-mono text-sm font-bold tabular-nums text-slate-900">
              {roles.length}
            </p>
          </div>
          <div className="rounded-md bg-slate-50 border border-slate-100 p-2.5">
            <p className="text-slate-500">Plugins</p>
            <p className="mt-0.5 font-mono text-sm font-bold tabular-nums text-slate-900">
              {activePlugins.length}
            </p>
          </div>
        </div>

        <div className="text-xs text-slate-600 space-y-1">
          <p>
            Active role:{' '}
            <strong className="text-slate-900">{currentRole?.name ?? 'Unknown'}</strong> (
            <span className="font-mono tabular-nums">
              {currentRole?.permissions.length ?? 0}
            </span>{' '}
            permissions)
          </p>
          <div className="flex flex-wrap gap-1 pt-1">
            {roles.slice(0, 4).map((r) => (
              <span
                key={r.id}
                className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700"
              >
                {r.name} · {users.filter((u) => u.roleId === r.id).length}
              </span>
            ))}
          </div>
        </div>
      </div>
    );
  };
}

export const valdevraDashGovernanceAuditPlugin = defineValdevraPlugin<GovernanceAuditSettings>({
  manifest: {
    id: 'valdevra-dash-governance-audit',
    name: 'Governance & RBAC Monitor',
    version: '1.0.0',
    apiVersion: API_VERSION,
    author: 'ValdevraCMS Core',
    description:
      'Monitors real user accounts, role permissions distribution, active plugin count, and links directly to RBAC governance.',
    permissions: ['auth:read', 'settings:read', 'settings:write', 'ui:slots', 'hooks:read'],
    responsive: {
      supportedViewports: ['mobile', 'tablet', 'desktop', 'ultrawide'],
      fluidLayout: true,
      mobileNavigation: 'none',
      touchFriendly: true,
      containerQueries: true,
      minViewportPx: 320,
    },
  },
  settings: governanceAuditSettings,
  slots: (api) => [
    {
      slotName: 'admin.dashboard.widgets',
      priority: 18,
      permission: 'auth:read',
      Component: createGovernanceWidget(api),
    },
  ],
});

export default valdevraDashGovernanceAuditPlugin;
