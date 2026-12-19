import test from 'node:test';
import assert from 'node:assert/strict';
import { API_VERSION } from '@valdevra-cms/shared';
import { defineValdevraPlugin } from '@valdevra-cms/extensions';
import {
  CMS_ADAPTER_TOKEN,
  CMS_KERNEL_TOKEN,
  DisposalRegistry,
  createValdevraKernel,
} from './index.js';

test('createValdevraKernel boots headless microkernel, resolves @valdevra/core DI tokens, and exposes seed content', async () => {
  const kernel = createValdevraKernel();
  const snap = await kernel.boot();
  assert.equal(snap.booted, true);
  assert.ok(snap.entries.length > 0);
  assert.equal(snap.valdevraCore.framework, 'Valdevra Web Framework Pro (VWF)');

  const resolvedKernel = kernel.resolveCoreService(CMS_KERNEL_TOKEN);
  assert.equal(resolvedKernel, kernel);
  const adapter = kernel.resolveCoreService(CMS_ADAPTER_TOKEN);
  assert.ok(adapter.name);

  const health = await kernel.checkValdevraCoreHealth();
  assert.equal(health.healthy, true);

  await kernel.destroy();
});

test('plugin activation tracks registrations in DisposalRegistry, isolates errors, and rolls back on deactivation', async () => {
  const kernel = createValdevraKernel();
  await kernel.boot();

  let cleanedUp = false;
  const plugin = defineValdevraPlugin({
    manifest: {
      id: 'acme-headless-notes',
      name: 'Acme Headless Notes',
      version: '1.0.0',
      apiVersion: API_VERSION,
      author: 'Acme',
      description: 'Registers a service, filter, and disposable hook',
      permissions: ['hooks:read', 'services:register', 'services:consume'],
    },
    onActivate(api) {
      api.services.register('acme:greeting', () => 'Hello from plugin');
      api.hooks.addFilter<string>('editorial:headline', (val) => `${val}!`);
      api.disposables.add(() => {
        cleanedUp = true;
      }, 'cleanup-flag');
    },
  });

  kernel.registerPlugin(plugin);
  const activated = await kernel.activatePlugin('acme-headless-notes');
  assert.equal(activated, true);
  assert.ok(kernel.getSnapshot().enabledPlugins.includes('acme-headless-notes'));
  assert.equal(kernel.hooks.applyFilters('editorial:headline', 'Valdevra'), 'Valdevra!');

  const deactivated = await kernel.deactivatePlugin('acme-headless-notes');
  assert.equal(deactivated, true);
  assert.equal(cleanedUp, true);
  assert.equal(kernel.hooks.applyFilters('editorial:headline', 'Valdevra'), 'Valdevra');
  assert.equal(kernel.getSnapshot().enabledPlugins.includes('acme-headless-notes'), false);

  await kernel.destroy();
});

test('failing onActivate triggers transactional rollback cleanly', async () => {
  const kernel = createValdevraKernel();
  await kernel.boot();

  let rolledBack = false;
  const badPlugin = defineValdevraPlugin({
    manifest: {
      id: 'broken-plugin',
      name: 'Broken Plugin',
      version: '1.0.0',
      apiVersion: API_VERSION,
      author: 'Test',
      description: 'Throws halfway through activation',
      permissions: ['hooks:read'],
    },
    onActivate(api) {
      api.disposables.add(() => {
        rolledBack = true;
      }, 'rollback');
      throw new Error('Boom during boot');
    },
  });

  kernel.registerPlugin(badPlugin);
  const ok = await kernel.activatePlugin('broken-plugin');
  assert.equal(ok, false);
  assert.equal(rolledBack, true);
  assert.equal(kernel.getSnapshot().enabledPlugins.includes('broken-plugin'), false);

  await kernel.destroy();
});

test('DisposalRegistry disposes extension items in LIFO order', () => {
  const reg = new DisposalRegistry();
  const order: string[] = [];
  reg.track('ext-a', 'hook', 'h1', () => order.push('first'));
  reg.track('ext-a', 'service', 's1', () => order.push('second'));
  assert.equal(reg.getCount('ext-a'), 2);
  const disposed = reg.disposeExtension('ext-a');
  assert.equal(disposed, 2);
  assert.deepEqual(order, ['second', 'first']);
});
