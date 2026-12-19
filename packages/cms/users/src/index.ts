import {
  VALDEVRA_ERROR_CODES,
  ValdevraError,
  type ValdevraRole,
  type ValdevraUser,
} from '@valdevra-cms/shared';
import { canUserPerform } from '@valdevra-cms/permissions';

export interface UserDirectorySnapshot {
  users: ValdevraUser[];
  roles: ValdevraRole[];
  activeUserId: string;
  userPluginLibrary?: Record<string, string[]>;
  userHiddenPlugins?: Record<string, string[]>;
  userThemeLibrary?: Record<string, string[]>;
}

export interface DeleteResult {
  readonly ok: boolean;
  readonly reason?: string;
}

export class UserDirectoryService {
  private users: ValdevraUser[];
  private roles: ValdevraRole[];
  private activeUserId: string;
  private userPluginLibrary: Record<string, string[]>;
  private userHiddenPlugins: Record<string, string[]>;
  private userThemeLibrary: Record<string, string[]>;

  constructor(initial: Partial<UserDirectorySnapshot> = {}) {
    this.users = structuredClone(initial.users ?? []);
    this.roles = structuredClone(initial.roles ?? []);
    this.activeUserId = initial.activeUserId ?? this.users[0]?.id ?? '';
    this.userPluginLibrary = structuredClone(initial.userPluginLibrary ?? {});
    this.userHiddenPlugins = structuredClone(initial.userHiddenPlugins ?? {});
    this.userThemeLibrary = structuredClone(initial.userThemeLibrary ?? {});
  }

  listUsers(): ValdevraUser[] {
    return structuredClone(this.users);
  }

  getUserById(userId: string): ValdevraUser | undefined {
    const found = this.users.find((u) => u.id === userId);
    return found ? structuredClone(found) : undefined;
  }

  getActiveUser(): ValdevraUser | null {
    const found = this.users.find((u) => u.id === this.activeUserId);
    return found ? structuredClone(found) : null;
  }

  getActiveUserId(): string {
    return this.activeUserId;
  }

  switchActiveUser(userId: string): boolean {
    if (!this.users.some((u) => u.id === userId)) return false;
    this.activeUserId = userId;
    return true;
  }

  can(permission: string): boolean {
    return canUserPerform(this.getActiveUser(), this.roles, permission);
  }

  saveUser(user: ValdevraUser): ValdevraUser {
    if (!user.id?.trim() || !user.email?.trim()) {
      throw new ValdevraError(
        'User requires valid id and email.',
        VALDEVRA_ERROR_CODES.VALIDATION_ERROR,
        '@valdevra-cms/users'
      );
    }
    const clean = structuredClone(user);
    const exists = this.users.some((u) => u.id === clean.id);
    this.users = exists
      ? this.users.map((u) => (u.id === clean.id ? clean : u))
      : [...this.users, clean];
    return structuredClone(clean);
  }

  deleteUser(userId: string): DeleteResult {
    if (userId === this.activeUserId) {
      return { ok: false, reason: 'Cannot delete active session user.' };
    }
    const target = this.users.find((u) => u.id === userId);
    if (!target) {
      return { ok: false, reason: `User "${userId}" not found.` };
    }
    const activeSuperAdmins = this.users.filter(
      (u) => u.roleId === 'role-superadmin' && u.status === 'active'
    );
    if (target.roleId === 'role-superadmin' && activeSuperAdmins.length <= 1) {
      return { ok: false, reason: 'At least one active SuperAdmin account must remain.' };
    }
    this.users = this.users.filter((u) => u.id !== userId);
    delete this.userPluginLibrary[userId];
    delete this.userHiddenPlugins[userId];
    delete this.userThemeLibrary[userId];
    return { ok: true };
  }

  listRoles(): ValdevraRole[] {
    return structuredClone(this.roles);
  }

  getRoleById(roleId: string): ValdevraRole | undefined {
    const found = this.roles.find((r) => r.id === roleId);
    return found ? structuredClone(found) : undefined;
  }

  saveRole(role: ValdevraRole): ValdevraRole {
    if (!role.id?.trim() || !role.name?.trim()) {
      throw new ValdevraError(
        'Role requires valid id and name.',
        VALDEVRA_ERROR_CODES.VALIDATION_ERROR,
        '@valdevra-cms/users'
      );
    }
    const clean = structuredClone(role);
    const exists = this.roles.some((r) => r.id === clean.id);
    this.roles = exists
      ? this.roles.map((r) => (r.id === clean.id ? clean : r))
      : [...this.roles, clean];
    return structuredClone(clean);
  }

  deleteRole(roleId: string): DeleteResult {
    const role = this.roles.find((r) => r.id === roleId);
    if (!role) {
      return { ok: false, reason: `Role "${roleId}" not found.` };
    }
    if (role.isSystem) {
      return { ok: false, reason: `"${role.name}" is a built-in system role and cannot be deleted.` };
    }
    if (this.users.some((u) => u.roleId === roleId)) {
      return { ok: false, reason: 'Reassign users from this role before deleting it.' };
    }
    this.roles = this.roles.filter((r) => r.id !== roleId);
    return { ok: true };
  }

  getUserPluginLibrary(userId = this.activeUserId): string[] {
    return [...(this.userPluginLibrary[userId] ?? [])];
  }

  setUserPluginLibrary(userId: string, pluginIds: ReadonlyArray<string>): void {
    this.userPluginLibrary[userId] = Array.from(new Set(pluginIds));
  }

  getUserHiddenPlugins(userId = this.activeUserId): string[] {
    return [...(this.userHiddenPlugins[userId] ?? [])];
  }

  setUserHiddenPlugins(userId: string, pluginIds: ReadonlyArray<string>): void {
    this.userHiddenPlugins[userId] = Array.from(new Set(pluginIds));
  }

  getUserThemeLibrary(userId = this.activeUserId): string[] {
    return [...(this.userThemeLibrary[userId] ?? [])];
  }

  setUserThemeLibrary(userId: string, themeIds: ReadonlyArray<string>): void {
    this.userThemeLibrary[userId] = Array.from(new Set(themeIds));
  }

  exportSnapshot(): UserDirectorySnapshot {
    return {
      users: this.listUsers(),
      roles: this.listRoles(),
      activeUserId: this.activeUserId,
      userPluginLibrary: structuredClone(this.userPluginLibrary),
      userHiddenPlugins: structuredClone(this.userHiddenPlugins),
      userThemeLibrary: structuredClone(this.userThemeLibrary),
    };
  }
}
