# `@valdevra-cms/content`

Content operations, query pagination, revision snapshots, scheduled publication processing, and review/video metadata helpers for ValdevraCMS.

## Installation

```bash
npm install @valdevra-cms/content @valdevra-cms/content-types @valdevra-cms/storage
```

## Usage

```ts
import { ContentService } from '@valdevra-cms/content';
import { ContentTypeRegistry } from '@valdevra-cms/content-types';
import { MemoryDataAdapter } from '@valdevra-cms/storage';

const content = new ContentService(new MemoryDataAdapter(), new ContentTypeRegistry());
const entry = content.create({
  type: 'post',
  title: 'Hello Valdevra',
  slug: 'hello-valdevra',
  status: 'published',
  body: '<p>Modular content engine.</p>',
});
```
