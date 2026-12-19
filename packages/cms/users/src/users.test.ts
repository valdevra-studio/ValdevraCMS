import test from 'node:test';
import assert from 'node:assert/strict';
import { UserDirectoryService } from './index.js';

test('UserDirectoryService enforces RBAC and protects active/SuperAdmin/system entities', () => {
  const service = new UserDirectoryService({
    activeUserId: 'u-super',
    roles: [
      { id: 'role-superadmin', name: 'SuperAdmin', description: 'All', permissions: ['*'], isSystem: true },
      { id: 'role-custom', name: 'Reviewer', description: 'Review', permissions: ['content:read'], isSystem: false },
    ],
    users: [
      {
        id: 'u-super',
        name: 'Elena',
        email: 'elena@valdevracms.dev',
        roleId: 'role-superadmin',
        status: 'active',
        createdAt: '2026-01-01T00:00:00.000Z',
      },
      {
        id: 'u-rev',
        name: 'Sora',
        email: 'sora@valdevracms.dev',
        roleId: 'role-custom',
        status: 'active',
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    ],
  });

  assert.equal(service.can('settings:write'), true);
  assert.equal(service.deleteUser('u-super').ok, false);
  assert.equal(service.deleteRole('role-superadmin').ok, false);
  assert.equal(service.deleteRole('role-custom').ok, false);

  assert.equal(service.deleteUser('u-rev').ok, true);
  assert.equal(service.deleteRole('role-custom').ok, true);

  service.saveUser({
    id: 'u-extra',
    name: 'Alex',
    email: 'alex@valdevracms.dev',
    roleId: 'role-superadmin',
    status: 'active',
    createdAt: '2026-01-01T00:00:00.000Z',
  });
  assert.equal(service.switchActiveUser('u-extra'), true);
  assert.equal(service.deleteUser('u-super').ok, true);
});
