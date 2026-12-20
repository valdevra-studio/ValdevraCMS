import test from 'node:test';
import assert from 'node:assert/strict';
import type { ValdevraContentEntry } from '@valdevra-cms/shared';
import {
  buildArticleJsonLd,
  buildOrganizationJsonLd,
  buildPageMeta,
  buildReviewJsonLd,
  buildRobotsTxt,
  buildSdkLlmsTxt,
  buildSdkOpenApiSpec,
  buildSitemapXml,
} from './index.js';

const samplePost: ValdevraContentEntry = {
  id: 'post-1',
  typeId: 'post',
  title: 'Hello Valdevra',
  slug: 'hello-valdevra',
  status: 'published',
  publishedAt: '2026-06-01T10:00:00.000Z',
  authorId: 'user-1',
  fields: {
    excerpt: 'Modular CMS architecture on Valdevra.js',
    seoTitle: 'Hello Valdevra SEO',
    seoDescription: 'SEO description',
    reviewScore: 9.2,
  },
  blocks: [],
  i18n: {},
  revisions: [],
  createdAt: '2026-06-01T10:00:00.000Z',
  updatedAt: '2026-06-01T10:00:00.000Z',
};

test('buildArticleJsonLd and buildReviewJsonLd emit valid schema.org payloads', () => {
  const article = buildArticleJsonLd({ entry: samplePost, siteName: 'Valdevra', baseUrl: 'https://example.com' });
  assert.equal(article['@type'], 'Article');
  const review = buildReviewJsonLd({ entry: samplePost, siteName: 'Valdevra', baseUrl: 'https://example.com' });
  assert.equal(review['@type'], 'Review');
  const org = buildOrganizationJsonLd({ name: 'Valdevra', url: 'https://example.com' });
  assert.equal(org['@type'], 'Organization');

  const unsafePost: ValdevraContentEntry = {
    ...samplePost,
    fields: { ...samplePost.fields, featuredImage: 'javascript:alert(1)' },
  };
  const safeArticle = buildArticleJsonLd({ entry: unsafePost, siteName: 'Valdevra', baseUrl: 'https://example.com' });
  assert.equal('image' in safeArticle, false);

  const unsafeOrg = buildOrganizationJsonLd({
    name: 'Valdevra',
    url: 'https://example.com',
    logoUrl: 'data:image/svg+xml,<svg/>',
  });
  assert.equal('logo' in unsafeOrg, false);
});

test('buildSitemapXml maps bare post slug to /blog/<slug> and respects published status', () => {
  const xml = buildSitemapXml({
    baseUrl: 'https://example.com',
    entries: [
      samplePost,
      { ...samplePost, id: 'draft-1', slug: 'secret-draft', status: 'draft' },
    ],
    additionalPaths: ['/'],
  });
  assert.ok(xml.includes('https://example.com/blog/hello-valdevra'));
  assert.equal(xml.includes('secret-draft'), false);
});

test('buildPageMeta, buildRobotsTxt, and SDK docs helpers work', () => {
  const meta = buildPageMeta({ entry: samplePost, siteTitle: 'Valdevra' });
  assert.equal(meta.ogType, 'article');
  assert.ok(buildRobotsTxt({ baseUrl: 'https://example.com' }).includes('Sitemap: https://example.com/sitemap.xml'));
  assert.equal(buildSdkOpenApiSpec().openapi, '3.1.0');
  assert.ok(buildSdkLlmsTxt().includes('@cmsvaldevra/sdk'));
});
