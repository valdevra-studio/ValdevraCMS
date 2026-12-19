import test from 'node:test';
import assert from 'node:assert/strict';
import { ValdevraPermissionError, type ValdevraRole, type ValdevraUser } from '@valdevra-cms/shared';
import {
  PermissionRegistry,
  assertPermission,
  canUserPerform,
  deepFreeze,
  matchesPermissionPattern,
  requireAnyPermission,
} from './index.js';

const ROLES: ValdevraRole[] = [
  { id: 'role-super', name: 'Super', description: 'All', permissions: ['*'] },
  { id: 'role-editor', name: 'Editor', description: 'Content', permissions: ['content:*', 'media:read'] },
];

const EDITOR: ValdevraUser = {
  id: 'u-1',
  name: 'Marcus',
  email: 'm@example.com',
  roleId: 'role-editor',
  status: 'active',
  createdAt: '2026-01-01T00:00:00.000Z',
};

test('wildcard and RBAC checks evaluate active status and patterns', () => {
  assert.equal(matchesPermissionPattern('content:*', 'content:write'), true);
  assert.equal(canUserPerform(EDITOR, ROLES, 'content:write'), true);
  assert.equal(canUserPerform(EDITOR, ROLES, 'settings:write'), false);
  assert.equal(canUserPerform({ ...EDITOR, status: 'disabled' }, ROLES, 'content:read'), false);
  assert.doesNotThrow(() => requireAnyPermission(EDITOR, ROLES, ['settings:write', 'media:read']));
});

test('assertPermission throws ValdevraPermissionError when undeclared', () => {
  assert.throws(
    () => assertPermission('demo-plugin', ['content:read'], 'content:write', 'save entry'),
    ValdevraPermissionError
  );
});

test('PermissionRegistry tracks custom permissions and deepFreeze freezes recursively', () => {
  const registry = new PermissionRegistry();
  registry.register('acme:export', 'Export custom reports', 'acme-plugin');
  assert.equal(registry.has('acme:export'), true);
  assert.equal(registry.unregisterByPlugin('acme-plugin'), 1);

  const frozen = deepFreeze({ nested: { flag: true } });
  assert.equal(Object.isFrozen(frozen.nested), true);
});
