import { createValdevraKernel } from '@valdevra-cms/core';
import { ContentService } from '@valdevra-cms/content';
import { ContentTypeRegistry } from '@valdevra-cms/content-types';
import { MediaLibraryService } from '@valdevra-cms/media';
import { buildArticleJsonLd, buildSitemapXml } from '@valdevra-cms/seo';
import { MemoryDataAdapter, createSeedState } from '@valdevra-cms/storage';

async function main() {
  const adapter = new MemoryDataAdapter(createSeedState());
  const contentTypes = new ContentTypeRegistry();
  const content = new ContentService(adapter, contentTypes);
  await content.init();

  const media = new MediaLibraryService(adapter);
  await media.init();

  const kernel = createValdevraKernel({ adapter });
  await kernel.boot();

  const heroImage = await media.add({
    filename: 'editorial-cover.png',
    url: '/assets/images/editorial-cover.png',
    mimeType: 'image/png',
    sizeBytes: 42_180,
    alt: 'Editorial studio workspace',
    uploadedBy: 'editor-1',
  });

  const article = await content.save({
    typeId: 'post',
    title: 'Modular Microkernel Publishing with ValdevraCMS',
    slug: 'modular-microkernel-publishing',
    status: 'published',
    authorId: 'editor-1',
    fields: {
      category: 'Architecture',
      excerpt: 'Composing @valdevra-cms/* domain packages headlessly.',
      featuredImage: heroImage.url,
    },
  });

  const jsonLd = buildArticleJsonLd({
    entry: article,
    siteName: 'Valdevra Editorial',
    baseUrl: 'https://editorial.example.com',
  });

  const sitemap = buildSitemapXml({
    baseUrl: 'https://editorial.example.com',
    entries: await content.query('*', { status: 'published' }),
  });

  console.log('Kernel booted:', kernel.getSnapshot().booted);
  console.log('Published entry:', article.slug);
  console.log('Article JSON-LD type:', jsonLd['@type']);
  console.log('Sitemap URLs:', (sitemap.match(/<url>/g) ?? []).length);

  await kernel.destroy();
}

await main();
