import React, { useState } from 'react';
import { Plus, Shield, Trash2 } from 'lucide-react';
import { ValdevraPermissionEnum, type ValdevraRole, type ValdevraUser } from '@cmsvaldevra/sdk';
import { useValdevraStore } from '@/src/core/store';

export function RbacUsersView() {
  const { kernel, snapshot } = useValdevraStore();
  const [newUserName, setNewUserName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserRole, setNewUserRole] = useState('role-editor');
  const [selectedRoleId, setSelectedRoleId] = useState('role-editor');
  const [showNewRoleForm, setShowNewRoleForm] = useState(false);
  const [newRoleName, setNewRoleName] = useState('');
  const [newRoleDescription, setNewRoleDescription] = useState('');

  if (!kernel || !snapshot) return null;

  const canManageAuth = kernel.can('auth:manage');
  const selectedRole = snapshot.roles.find((r) => r.id === selectedRoleId) ?? snapshot.roles[0];

  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageAuth) return;
    if (!newUserName.trim() || !newUserEmail.trim()) return;
    const user: ValdevraUser = {
      id: `user-${Date.now()}`,
      name: newUserName.trim(),
      email: newUserEmail.trim(),
      roleId: newUserRole,
      status: 'active',
      createdAt: new Date().toISOString(),
    };
    await kernel.saveUser(user);
    setNewUserName('');
    setNewUserEmail('');
    kernel.notify({ title: `Added user ${user.name}`, variant: 'success' });
  };

  const handleCreateRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageAuth || !newRoleName.trim()) return;
    const slug = newRoleName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-|-$/g, '');
    const roleId = `role-${slug || Date.now()}`;
    if (snapshot.roles.some((r) => r.id === roleId)) {
      kernel.notify({ title: 'Role ID already exists', variant: 'warning' });
      return;
    }
    const role: ValdevraRole = {
      id: roleId,
      name: newRoleName.trim(),
      description: newRoleDescription.trim() || 'Custom team capability profile.',
      permissions: ['content:read', 'media:read'],
      isSystem: false,
    };
    await kernel.saveRole(role);
    setSelectedRoleId(role.id);
    setNewRoleName('');
    setNewRoleDescription('');
    setShowNewRoleForm(false);
    kernel.notify({ title: `Created role "${role.name}"`, variant: 'success' });
  };

  const toggleRolePermission = async (role: ValdevraRole, perm: string) => {
    if (!canManageAuth || role.permissions.includes('*')) return;
    const exists = role.permissions.includes(perm);
    const nextPerms = exists
      ? role.permissions.filter((p) => p !== perm)
      : [...role.permissions, perm];
    await kernel.saveRole({ ...role, permissions: nextPerms });
  };

  const allPermissions = [
    ...ValdevraPermissionEnum,
    ...snapshot.customPermissions.map((p) => p.key),
  ];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Users &amp; RBAC</h1>
        <p className="mt-1 text-sm text-slate-600">
          Manage accounts, switch active session roles, create custom roles, and configure dynamic capability matrices.
        </p>
        {!canManageAuth ? (
          <p className="mt-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
            Read-only mode: Your active role lacks <code className="font-mono">auth:manage</code> capability. You may still switch session roles.
          </p>
        ) : null}
      </div>

      {/* Users Section */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-8 rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="border-b border-slate-200 px-4 sm:px-5 py-3.5">
            <h2 className="text-sm font-semibold text-slate-900">
              Team Accounts ({snapshot.users.length})
            </h2>
          </div>

          {/* Mobile & Compact Tablet User Cards */}
          <div className="divide-y divide-slate-100 md:hidden">
            {snapshot.users.map((user) => {
              const isCurrent = user.id === snapshot.activeUserId;
              return (
                <div key={user.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 break-words">{user.name}</p>
                      <p className="font-mono text-xs text-slate-500 break-all">{user.email}</p>
                    </div>
                    <button
                      type="button"
                      disabled={!canManageAuth || isCurrent}
                      aria-label={`Toggle status for ${user.name}`}
                      onClick={() =>
                        void kernel.saveUser({
                          ...user,
                          status: user.status === 'active' ? 'disabled' : 'active',
                        })
                      }
                      className={`shrink-0 rounded border px-2.5 py-1 text-xs font-medium capitalize disabled:opacity-50 ${
                        user.status === 'active'
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                          : 'border-slate-300 bg-slate-100 text-slate-600'
                      }`}
                    >
                      {user.status}
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label={`Role for ${user.name}`}
                      disabled={!canManageAuth}
                      value={user.roleId}
                      onChange={(e) => void kernel.saveUser({ ...user, roleId: e.target.value })}
                      className="flex-1 min-w-[140px] rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-800 disabled:opacity-50"
                    >
                      {snapshot.roles.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name}
                        </option>
                      ))}
                    </select>
                    {isCurrent ? (
                      <span className="px-2 text-xs font-semibold text-emerald-700">Current</span>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void kernel.switchActiveUser(user.id)}
                          className="min-h-9 rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                        >
                          Impersonate
                        </button>
                        {canManageAuth ? (
                          <button
                            type="button"
                            aria-label={`Delete ${user.name}`}
                            onClick={() => void kernel.deleteUser(user.id)}
                            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-red-200 text-red-700 hover:bg-red-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        ) : null}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="hidden md:block valdevra-table-scroll">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <tr>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {snapshot.users.map((user) => {
                  const isCurrent = user.id === snapshot.activeUserId;
                  return (
                    <tr key={user.id}>
                      <td className="px-4 py-3 font-medium text-slate-900">{user.name}</td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600">{user.email}</td>
                      <td className="px-4 py-3">
                        <select
                          aria-label={`Role for ${user.name}`}
                          disabled={!canManageAuth}
                          value={user.roleId}
                          onChange={(e) => void kernel.saveUser({ ...user, roleId: e.target.value })}
                          className="rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-800 disabled:opacity-50"
                        >
                          {snapshot.roles.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <button
                          type="button"
                          disabled={!canManageAuth || isCurrent}
                          aria-label={`Toggle status for ${user.name}`}
                          onClick={() =>
                            void kernel.saveUser({
                              ...user,
                              status: user.status === 'active' ? 'disabled' : 'active',
                            })
                          }
                          className={`rounded border px-2 py-0.5 text-xs font-medium capitalize disabled:opacity-50 ${
                            user.status === 'active'
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                              : 'border-slate-300 bg-slate-100 text-slate-600'
                          }`}
                        >
                          {user.status}
                        </button>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {isCurrent ? (
                            <span className="text-xs font-semibold text-emerald-700">Current</span>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => void kernel.switchActiveUser(user.id)}
                                className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                              >
                                Impersonate
                              </button>
                              {canManageAuth ? (
                                <button
                                  type="button"
                                  aria-label={`Delete ${user.name}`}
                                  onClick={() => void kernel.deleteUser(user.id)}
                                  className="rounded border border-red-200 p-1 text-red-700 hover:bg-red-50"
                                >
                                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                              ) : null}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <form
          onSubmit={(e) => void handleAddUser(e)}
          className="min-w-0 lg:col-span-4 rounded-lg border border-slate-200 bg-white p-4 sm:p-5 space-y-4 h-fit"
        >
          <h2 className="text-sm font-semibold text-slate-900">Invite Team Member</h2>
          <label className="block text-xs font-medium text-slate-700">
            Full Name
            <input
              type="text"
              required
              value={newUserName}
              onChange={(e) => setNewUserName(e.target.value)}
              placeholder="e.g. Jordan Mercer"
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </label>
          <label className="block text-xs font-medium text-slate-700">
            Email Address
            <input
              type="email"
              required
              value={newUserEmail}
              onChange={(e) => setNewUserEmail(e.target.value)}
              placeholder="jordan@valdevracms.dev"
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </label>
          <label className="block text-xs font-medium text-slate-700">
            Assigned Role
            <select
              value={newUserRole}
              onChange={(e) => setNewUserRole(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            >
              {snapshot.roles.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </label>
          <button
            type="submit"
            disabled={!canManageAuth}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add User
          </button>
        </form>
      </div>

      {/* Role Capability Matrix */}
      {selectedRole ? (
        <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-slate-700 shrink-0" aria-hidden="true" />
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Role Capability Matrix</h2>
                <p className="text-xs text-slate-500">{selectedRole.description}</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {snapshot.roles.map((role) => (
                <button
                  key={role.id}
                  type="button"
                  onClick={() => setSelectedRoleId(role.id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    selectedRole.id === role.id
                      ? 'bg-slate-900 text-white'
                      : 'border border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {role.name}
                </button>
              ))}
              {canManageAuth ? (
                <button
                  type="button"
                  onClick={() => setShowNewRoleForm((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  New Role
                </button>
              ) : null}
              {canManageAuth && !selectedRole.isSystem ? (
                <button
                  type="button"
                  aria-label={`Delete role ${selectedRole.name}`}
                  onClick={async () => {
                    const ok = await kernel.deleteRole(selectedRole.id);
                    if (ok) {
                      setSelectedRoleId('role-editor');
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 whitespace-nowrap"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Delete Role
                </button>
              ) : null}
            </div>
          </div>

          {showNewRoleForm && canManageAuth ? (
            <form
              onSubmit={(e) => void handleCreateRole(e)}
              className="rounded-md border border-slate-200 bg-slate-50 p-4 grid grid-cols-1 gap-3 md:grid-cols-3 items-end"
            >
              <label className="block text-xs font-medium text-slate-700">
                Role Name
                <input
                  type="text"
                  required
                  value={newRoleName}
                  onChange={(e) => setNewRoleName(e.target.value)}
                  placeholder="e.g. SEO Reviewer"
                  className="mt-1 w-full rounded border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                />
              </label>
              <label className="block text-xs font-medium text-slate-700">
                Description
                <input
                  type="text"
                  value={newRoleDescription}
                  onChange={(e) => setNewRoleDescription(e.target.value)}
                  placeholder="Access scope..."
                  className="mt-1 w-full rounded border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                />
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  className="rounded-md bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
                >
                  Create Role
                </button>
                <button
                  type="button"
                  onClick={() => setShowNewRoleForm(false)}
                  className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                >
                  Cancel
                </button>
              </div>
            </form>
          ) : null}

          {selectedRole.permissions.includes('*') ? (
            <p className="text-xs text-slate-600">
              <strong>{selectedRole.name}</strong> holds wildcard <code className="font-mono">*</code> access across all core and plugin capabilities.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {allPermissions.map((perm) => {
                const granted = selectedRole.permissions.includes(perm);
                return (
                  <label
                    key={perm}
                    className="flex items-center justify-between gap-2 rounded-md border border-slate-200 px-3 py-2 text-xs hover:bg-slate-50 cursor-pointer"
                  >
                    <span className="font-mono text-slate-800 truncate">{perm}</span>
                    <input
                      type="checkbox"
                      disabled={!canManageAuth}
                      checked={granted}
                      onChange={() => void toggleRolePermission(selectedRole, perm)}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-slate-900 disabled:opacity-50"
                    />
                  </label>
                );
              })}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
