# @valdevra-cms/shared

Zero-dependency foundation contracts, typed errors, HTML/URL sanitizers, SemVer utilities, isolated event bus, rate limiter, and disposal tracking for **ValdevraCMS** and **Valdevra.js** applications.

## Installation

```bash
npm install @valdevra-cms/shared
```

## Usage

```ts
import {
  sanitizeHtml,
  sanitizeUrl,
  slugify,
  createRateLimiter,
  ValdevraError,
} from '@valdevra-cms/shared';

const safeHtml = sanitizeHtml('<p>Hello <script>alert(1)</script><strong>World</strong></p>');
const safeHref = sanitizeUrl('https://valdevracms.dev/docs');
const slug = slugify('Modular CMS Packages & Valdevra.js');
```

## Subpath Exports

- `@valdevra-cms/shared` — Complete shared contracts, errors, utilities, sanitizers, SemVer, and resilience primitives
- `@valdevra-cms/shared/sanitizer` — `sanitizeHtml`, `sanitizeUrl`, `sanitizeMetaText`
- `@valdevra-cms/shared/semver` — `parseSemVer`, `compareSemVer`, `satisfiesSemVer`, `isApiVersionCompatible`, `isSemVerCompatible`
- `@valdevra-cms/shared/resilience` — `createRateLimiter`, `withRetry`, `extractPlainTextFromBlocks`, `computeReadingTime`

## License

MIT
