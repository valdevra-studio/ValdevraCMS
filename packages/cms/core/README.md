# `@valdevra-cms/core`

Headless ValdevraCMS microkernel, `DisposalRegistry`, capability-proxied plugin API, and `@valdevra/core` (`^1.1.0`) DI & lifecycle integration.

## Installation

```bash
npm install @valdevra-cms/core @valdevra/core
```

## Quick Start

```ts
import { createValdevraKernel } from '@valdevra-cms/core';

const kernel = createValdevraKernel();
await kernel.boot();

const posts = await kernel.queryContent('post', { status: 'published' });
console.log(posts.length);
await kernel.destroy();
```
