# @valdevra-cms/seo

SEO page metadata, Schema.org JSON-LD builders, XML sitemap & robots.txt generators, and SDK OpenAPI / `llms.txt` contracts for **ValdevraCMS**.

## Installation

```bash
npm install @valdevra-cms/seo @valdevra-cms/shared
```

## Usage

```ts
import { buildArticleJsonLd, buildSitemapXml } from '@valdevra-cms/seo';

const jsonLd = buildArticleJsonLd({ entry, siteName: 'Valdevra Editorial', baseUrl: 'https://example.com' });
const xml = buildSitemapXml({ baseUrl: 'https://example.com', entries: [entry] });
```

## License

MIT
