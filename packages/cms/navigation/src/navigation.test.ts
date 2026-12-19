import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MenuManager,
  RouteRegistry,
  matchPluginRoute,
  parseQueryString,
  resolveRoutesWithCollisions,
} from './index.js';

test('matchPluginRoute handles exact, parameterized, wildcard, and priority order', () => {
  const routes = [
    { id: 'catchall', path: '/docs/*', title: 'Docs', component: null, priority: 5 },
    { id: 'detail', path: '/docs/:slug', title: 'Doc Detail', component: null, priority: 10 },
    { id: 'intro', path: '/docs/intro', title: 'Intro', component: null, priority: 20 },
  ];
  assert.equal(matchPluginRoute(routes, '/docs/intro')?.route.id, 'intro');
  const paramMatch = matchPluginRoute(routes, '/docs/architecture');
  assert.equal(paramMatch?.route.id, 'detail');
  assert.equal(paramMatch?.params.slug, 'architecture');
  const wildMatch = matchPluginRoute(routes, '/docs/v2/guide');
  assert.equal(wildMatch?.route.id, 'catchall');
  assert.equal(wildMatch?.params['*'], 'v2/guide');
});

test('resolveRoutesWithCollisions picks deterministic winner and records shadowed routes', () => {
  const res = resolveRoutesWithCollisions(
    [
      { id: 'r-late', path: '/shop', title: 'Shop B', component: null, priority: 20, registeredBy: 'b' },
      { id: 'r-early', path: '/shop', title: 'Shop A', component: null, priority: 5, registeredBy: 'a' },
    ],
    'public'
  );
  assert.equal(res.winners.length, 1);
  assert.equal(res.winners[0]?.id, 'r-early');
  assert.equal(res.collisions.length, 1);
  assert.equal(res.collisions[0]?.shadowedIds[0]?.routeId, 'r-late');
});

test('MenuManager and RouteRegistry manage items and query strings cleanly', () => {
  assert.deepEqual(parseQueryString('?q=valdevra&page=2'), { q: 'valdevra', page: '2' });

  const menus = new MenuManager();
  menus.save({
    id: 'main',
    name: 'Main Menu',
    location: 'primary',
    items: [{ id: '1', label: 'Home', href: '/', order: 1 }],
    updatedAt: '',
  });
  menus.addItem('main', { id: '2', label: 'Blog', href: '/archive/post' });
  assert.equal(menus.getByLocation('primary')?.items.length, 2);

  const reg = new RouteRegistry();
  reg.registerPublic({ id: 'p1', path: '/hello', title: 'Hello', component: null, registeredBy: 'plug-1' });
  assert.equal(reg.match('public', '/hello')?.route.id, 'p1');
  assert.equal(reg.unregisterByPlugin('plug-1'), 1);
});
