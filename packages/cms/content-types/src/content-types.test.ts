import test from 'node:test';
import assert from 'node:assert/strict';
import { ContentTypeRegistry } from './index.js';

test('ContentTypeRegistry preloads post/page and validates custom types', () => {
  const registry = new ContentTypeRegistry();
  assert.equal(registry.has('post'), true);
  assert.equal(registry.has('page'), true);
  assert.equal(registry.isBuiltIn('post'), true);

  registry.register({
    id: 'product-review',
    name: 'Product Reviews',
    singularName: 'Product Review',
    slugPrefix: '/reviews/',
    fields: [{ key: 'rating', label: 'Rating', type: 'text', required: true }],
    registeredBy: 'acme-reviews',
  });

  assert.equal(registry.get('product-review')?.singularName, 'Product Review');
  assert.throws(() => registry.unregister('post'));
  assert.equal(registry.unregisterByPlugin('acme-reviews'), 1);
  assert.equal(registry.has('product-review'), false);
});
