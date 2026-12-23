# @valdevra-cms/content-types

Content type schema definitions (`post`, `page`, and custom schemas) and runtime Valdevra schema validation (Zod-compatible) for **ValdevraCMS**.

## Installation

```bash
npm install @valdevra-cms/content-types @valdevra-cms/shared @valdevra-cms/validation
```

## Usage

```ts
import { ContentTypeRegistry } from '@valdevra-cms/content-types';

const registry = new ContentTypeRegistry();
console.log(registry.list().map((t) => t.id)); // ['page', 'post']
```

## License

MIT
