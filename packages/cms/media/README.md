# `@valdevra-cms/media`

Media library service, descriptor validation, and pluggable binary storage backend interfaces for ValdevraCMS.

## Installation

```bash
npm install @valdevra-cms/media @valdevra-cms/storage
```

## Usage

```ts
import { MediaLibraryService } from '@valdevra-cms/media';
import { MemoryDataAdapter } from '@valdevra-cms/storage';

const media = new MediaLibraryService(new MemoryDataAdapter());
await media.add({
  filename: 'cover.jpg',
  url: 'https://example.com/cover.jpg',
  mimeType: 'image/jpeg',
  sizeBytes: 24500,
  alt: 'Cover artwork',
  uploadedBy: 'admin',
});
```
