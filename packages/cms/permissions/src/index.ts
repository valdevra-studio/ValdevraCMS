import {
  VALDEVRA_ERROR_CODES,
  ValdevraError,
  ValdevraPermissionError,
  type ValdevraPermission,
  type ValdevraRole,
  type ValdevraUser,
} from '@valdevra-cms/shared';
import { ValdevraPermissionEnum } from '@valdevra-cms/validation';

export interface ValdevraPermissionDescriptor {
  readonly key: string;
  readonly description: string;
  readonly registeredBy?: string;
}

export const BUILTIN_PERMISSIONS: readonly ValdevraPermission[] = Object.freeze([
  ...ValdevraPermissionEnum,
]);

export function matchesPermissionPattern(granted: string, required: string): boolean {
  const g = granted.trim();
  const r = required.trim();
  if (!g || !r) return false;
  if (g === '*' || g === r) return true;
  if (g.endsWith(':*')) {
    const prefix = g.slice(0, -1);
    return r.startsWith(prefix);
  }
  return false;
}

export function roleHasPermission(
  role: Pick<ValdevraRole, 'permissions'> | null | undefined,
  required: string
): boolean {
  if (!role || !Array.isArray(role.permissions)) return false;
  return role.permissions.some((p) => matchesPermissionPattern(p, required));
}

export function canUserPerform(
  user: ValdevraUser | null | undefined,
  roles: ReadonlyArray<ValdevraRole>,
  required: string
): boolean {
  if (!user || user.status !== 'active') return false;
  const role = roles.find((r) => r.id === user.roleId);
  return roleHasPermission(role, required);
}

export function requirePermission(
  user: ValdevraUser | null | undefined,
  roles: ReadonlyArray<ValdevraRole>,
  required: string,
  action = required
): void {
  if (!canUserPerform(user, roles, required)) {
    throw new ValdevraError(
      `Access denied for action "${action}": missing permission "${required}".`,
      VALDEVRA_ERROR_CODES.FORBIDDEN,
      user?.id
    );
  }
}

export function requireAnyPermission(
  user: ValdevraUser | null | undefined,
  roles: ReadonlyArray<ValdevraRole>,
  candidates: ReadonlyArray<string>,
  action = candidates.join(' | ')
): void {
  const ok = candidates.some((perm) => canUserPerform(user, roles, perm));
  if (!ok) {
    throw new ValdevraError(
      `Access denied for action "${action}": requires one of [${candidates.join(', ')}].`,
      VALDEVRA_ERROR_CODES.FORBIDDEN,
      user?.id
    );
  }
}

export function assertPermission(
  pluginId: string,
  granted: ReadonlySet<ValdevraPermission> | ReadonlyArray<ValdevraPermission>,
  required: ValdevraPermission,
  action: string
): void {
  const hasPerm = Array.isArray(granted)
    ? granted.includes(required)
    : (granted as ReadonlySet<ValdevraPermission>).has(required);
  if (!hasPerm) {
    throw new ValdevraPermissionError(pluginId, required, action);
  }
}

export function deepFreeze<T>(value: T): T {
  if (value === null || (typeof value !== 'object' && typeof value !== 'function')) {
    return value;
  }
  if (!Object.isFrozen(value)) {
    Object.freeze(value);
  }
  for (const key of Object.getOwnPropertyNames(value)) {
    const prop = (value as Record<string, unknown>)[key];
    if (prop !== null && (typeof prop === 'object' || typeof prop === 'function') && !Object.isFrozen(prop)) {
      deepFreeze(prop);
    }
  }
  return value;
}

export class PermissionRegistry {
  private readonly custom = new Map<string, ValdevraPermissionDescriptor>();

  constructor() {
    for (const key of BUILTIN_PERMISSIONS) {
      this.custom.set(key, { key, description: `Built-in CMS capability (${key})`, registeredBy: 'core' });
    }
  }

  register(key: string, description: string, registeredBy?: string): ValdevraPermissionDescriptor {
    const clean = key.trim();
    if (!clean || !/^[a-z0-9_.:-]+$/i.test(clean)) {
      throw new ValdevraError(
        `Invalid permission key "${key}".`,
        VALDEVRA_ERROR_CODES.VALIDATION_ERROR,
        registeredBy
      );
    }
    const descriptor: ValdevraPermissionDescriptor = {
      key: clean,
      description: description.trim() || clean,
      registeredBy,
    };
    this.custom.set(clean, descriptor);
    return descriptor;
  }

  unregisterByPlugin(pluginId: string): number {
    let removed = 0;
    for (const [key, item] of this.custom.entries()) {
      if (item.registeredBy === pluginId) {
        this.custom.delete(key);
        removed += 1;
      }
    }
    return removed;
  }

  has(key: string): boolean {
    return this.custom.has(key.trim());
  }

  list(): ValdevraPermissionDescriptor[] {
    return [...this.custom.values()];
  }
}
