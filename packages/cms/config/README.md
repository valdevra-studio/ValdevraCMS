# @valdevra-cms/config

Site settings validation, defaults normalization, and SSRF-safe external API allowlist registry for **ValdevraCMS** (`Valdevra.js`).

## Installation

```bash
npm install @valdevra-cms/config @valdevra-cms/shared @valdevra-cms/validation
```

## Usage

```ts
import {
  DEFAULT_SITE_SETTINGS,
  ExternalApiRegistry,
  normalizeSiteSettings,
} from '@valdevra-cms/config';

const settings = normalizeSiteSettings({
  siteTitle: 'Valdevra Journal',
  postsPerPage: 12,
});

const apis = new ExternalApiRegistry();
apis.register({
  id: 'weather-api',
  name: 'Public Weather',
  baseUrl: 'https://api.example.com/v1',
  allowedMethods: ['GET'],
  enabled: true,
});

console.log(apis.isRequestAllowed('https://api.example.com/v1/forecast', 'GET')); // true
```

## License

MIT
