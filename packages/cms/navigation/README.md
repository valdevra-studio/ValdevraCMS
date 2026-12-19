# @valdevra-cms/navigation

Headless route matcher, deterministic route collision resolver, and CMS menu manager for **ValdevraCMS**.

## Installation

```bash
npm install @valdevra-cms/navigation @valdevra-cms/shared @valdevra-cms/validation
```

## Usage

```ts
import { matchPluginRoute, MenuManager } from '@valdevra-cms/navigation';

const match = matchPluginRoute(
  [{ id: 'profile', path: '/authors/:slug', title: 'Author Profile', component: () => null }],
  '/authors/elena'
);
console.log(match?.params.slug); // 'elena'
```

## License

MIT
