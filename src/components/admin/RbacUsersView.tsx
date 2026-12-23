import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Search, Shield, Trash2, X } from '@/src/valdevra/iconsReact';
import { ValdevraPermissionEnum, type ValdevraRole, type ValdevraUser } from '@cmsvaldevra/sdk';
import { useValdevraStore } from '@/src/core/store';

interface RbacConfirm {
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: () => Promise<void>;
}

export function RbacUsersView() {
  const { kernel, snapshot } = useValdevraStore();
  const [newUserName, setNewUserName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserRole, setNewUserRole] = useState('role-editor');
  const [userSearch, setUserSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [selectedRoleId, setSelectedRoleId] = useState('role-editor');
  const [showNewRoleForm, setShowNewRoleForm] = useState(false);
  const [newRoleName, setNewRoleName] = useState('');
  const [newRoleDescription, setNewRoleDescription] = useState('');
  const [confirmTarget, setConfirmTarget] = useState<RbacConfirm | null>(null);

  useEffect(() => {
    if (!confirmTarget) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setConfirmTarget(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmTarget]);

  const filteredUsers = useMemo(() => {
    if (!snapshot) return [];
    const q = userSearch.trim().toLowerCase();
    return snapshot.users.filter((u) => {
      if (roleFilter !== 'all' && u.roleId !== roleFilter) return false;
      if (q) {
        return u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q);
      }
      return true;
    });
  }, [snapshot, userSearch, roleFilter]);

  if (!kernel || !snapshot) return null;

  const canManageAuth = kernel.can('auth:manage');
  const selectedRole = snapshot.roles.find((r) => r.id === selectedRoleId) ?? snapshot.roles[0];

  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setInviteError(null);
    if (!canManageAuth) return;
    const name = newUserName.trim();
    const email = newUserEmail.trim().toLowerCase();
    if (!name || !email) {
      setInviteError('Both full name and email address are required.');
      return;
    }
    if (snapshot.users.some((u) => u.email.toLowerCase() === email)) {
      setInviteError(`An account with email "${email}" already exists.`);
      return;
    }
    const user: ValdevraUser = {
      id: `user-${Date.now()}`,
      name,
      email,
      roleId: newUserRole,
      status: 'active',
      createdAt: new Date().toISOString(),
    };
    try {
      await kernel.saveUser(user);
      setNewUserName('');
      setNewUserEmail('');
      kernel.notify({ title: `Added user ${user.name}`, variant: 'success' });
    } catch (err) {
      setInviteError(err instanceof Error ? err.message : 'Unable to save user.');
    }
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
          <div className="flex flex-col gap-2.5 border-b border-slate-200 px-4 sm:px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="text-sm font-semibold text-slate-900 tabular-nums">
              Team Accounts ({filteredUsers.length} of {snapshot.users.length})
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 sm:w-48">
                <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                <input
                  type="search"
                  aria-label="Filter team accounts"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Search name or email..."
                  className="w-full rounded-md border border-slate-300 bg-white py-1 pl-8 pr-2.5 text-xs text-slate-900"
                />
              </div>
              <select
                aria-label="Filter by role"
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-800"
              >
                <option value="all">All roles</option>
                {snapshot.roles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {filteredUsers.length === 0 ? (
            <p className="p-8 text-center text-xs text-slate-500">
              No team accounts match your current search or role filter.
            </p>
          ) : (
            <>
              {/* Mobile & Compact Tablet User Cards */}
              <div className="divide-y divide-slate-100 md:hidden">
                {filteredUsers.map((user) => {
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
                                onClick={() =>
                                  setConfirmTarget({
                                    title: `Delete user "${user.name}"?`,
                                    description: `This removes ${user.email} from the team account directory.`,
                                    confirmLabel: 'Delete User',
                                    onConfirm: async () => {
                                      await kernel.deleteUser(user.id);
                                    },
                                  })
                                }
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
                    {filteredUsers.map((user) => {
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
                                      onClick={() =>
                                        setConfirmTarget({
                                          title: `Delete user "${user.name}"?`,
                                          description: `This removes ${user.email} from the team account directory.`,
                                          confirmLabel: 'Delete User',
                                          onConfirm: async () => {
                                            await kernel.deleteUser(user.id);
                                          },
                                        })
                                      }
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
            </>
          )}
        </div>

        <form
          onSubmit={(e) => void handleAddUser(e)}
          className="min-w-0 lg:col-span-4 rounded-lg border border-slate-200 bg-white p-4 sm:p-5 space-y-4 h-fit"
        >
          <h2 className="text-sm font-semibold text-slate-900">Invite Team Member</h2>
          {inviteError ? (
            <p
              role="alert"
              className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
            >
              {inviteError}
            </p>
          ) : null}
          <label className="block text-xs font-medium text-slate-700">
            Full Name
            <input
              type="text"
              required
              value={newUserName}
              onChange={(e) => {
                setNewUserName(e.target.value);
                setInviteError(null);
              }}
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
              onChange={(e) => {
                setNewUserEmail(e.target.value);
                setInviteError(null);
              }}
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
                  onClick={() =>
                    setConfirmTarget({
                      title: `Delete role "${selectedRole.name}"?`,
                      description:
                        'Custom role capabilities will be removed. Ensure no users require this role before continuing.',
                      confirmLabel: 'Delete Role',
                      onConfirm: async () => {
                        const ok = await kernel.deleteRole(selectedRole.id);
                        if (ok) {
                          setSelectedRoleId('role-editor');
                        }
                      },
                    })
                  }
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

      {confirmTarget ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="rbac-confirm-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4"
          onClick={() => setConfirmTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <h2 id="rbac-confirm-title" className="text-base font-bold text-slate-900">
                {confirmTarget.title}
              </h2>
              <button
                type="button"
                aria-label="Close dialog"
                onClick={() => setConfirmTarget(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <p className="text-xs text-slate-600">{confirmTarget.description}</p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmTarget(null)}
                className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  await confirmTarget.onConfirm();
                  setConfirmTarget(null);
                }}
                className="rounded-md bg-red-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-700"
              >
                {confirmTarget.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
