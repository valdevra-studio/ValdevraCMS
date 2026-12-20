import test from 'node:test';
import assert from 'node:assert/strict';
import type { ValdevraRouteConfig } from '@cmsvaldevra/sdk';
import { matchPluginRoute, parseQueryString } from '../routing';

const DummyComp = () => null;

test('matchPluginRoute resolves exact, parameterized (:id, :slug), and wildcard (*) routes with specificity and priority', () => {
  const routes: ValdevraRouteConfig[] = [
    { id: 'wildcard', path: '/catalog/*', title: 'Catalog Wildcard', priority: 1, Component: DummyComp },
    { id: 'item-detail', path: '/catalog/:category/:slug', title: 'Catalog Item', priority: 10, Component: DummyComp },
    { id: 'item-new', path: '/catalog/books/featured', title: 'Featured Book', priority: 50, Component: DummyComp },
    { id: 'order-low', path: '/admin/orders/:id', title: 'Order Low', priority: 20, Component: DummyComp },
    { id: 'order-high', path: '/admin/orders/:id', title: 'Order High', priority: 5, Component: DummyComp },
  ];

  // Exact match beats parameterized even with higher priority number
  const exact = matchPluginRoute(routes, '/catalog/books/featured/');
  assert.ok(exact);
  assert.equal(exact.route.id, 'item-new');
  assert.deepEqual(exact.params, {});

  // Parameterized match extracts URL-decoded segments and beats wildcard
  const paramMatch = matchPluginRoute(routes, '/catalog/sci-fi/dune%20messiah');
  assert.ok(paramMatch);
  assert.equal(paramMatch.route.id, 'item-detail');
  assert.deepEqual(paramMatch.params, { category: 'sci-fi', slug: 'dune messiah' });

  // Priority breaks ties among parameterized routes
  const orderMatch = matchPluginRoute(routes, '/admin/orders/ord-90210');
  assert.ok(orderMatch);
  assert.equal(orderMatch.route.id, 'order-high');
  assert.deepEqual(orderMatch.params, { id: 'ord-90210' });

  // Wildcard catches multi-segment remainder
  const wildcardMatch = matchPluginRoute(routes, '/catalog/electronics/audio/headphones/pro');
  assert.ok(wildcardMatch);
  assert.equal(wildcardMatch.route.id, 'wildcard');
  assert.deepEqual(wildcardMatch.params, { '*': 'electronics/audio/headphones/pro' });

  // Unmatched path returns null
  assert.equal(matchPluginRoute(routes, '/unknown/route'), null);

  // Malformed percent-encoding does not crash route matching
  const malformedParam = matchPluginRoute(routes, '/admin/orders/%E0%A4%A');
  assert.ok(malformedParam);
  assert.equal(malformedParam.params.id, '%E0%A4%A');
  const malformedWildcard = matchPluginRoute(routes, '/catalog/broken/sub/%E0%A4%A');
  assert.ok(malformedWildcard);
  assert.equal(malformedWildcard.params['*'], 'broken/sub/%E0%A4%A');
});

test('parseQueryString parses query parameters safely', () => {
  assert.deepEqual(parseQueryString('?q=Swiss%20Design&page=2'), {
    q: 'Swiss Design',
    page: '2',
  });
  assert.deepEqual(parseQueryString(''), {});
});
