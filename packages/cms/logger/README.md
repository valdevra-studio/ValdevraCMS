# @valdevra-cms/logger

Structured diagnostic logger and bounded in-memory log buffer for **ValdevraCMS** and **Valdevra.js**.

## Installation

```bash
npm install @valdevra-cms/logger @valdevra-cms/shared
```

## Usage

```ts
import { DiagnosticLogBuffer } from '@valdevra-cms/logger';

const buffer = new DiagnosticLogBuffer({ maxEntries: 200 });
const log = buffer.createLogger('content-service');
log.info('Entry published', 'id=entry-1');
```

## License

MIT
