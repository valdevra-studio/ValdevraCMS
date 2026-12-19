# @valdevra-cms/storage

Pluggable persistence adapters (`MemoryDataAdapter`, `LocalStorageAdapter`, `IndexedDBAdapter`), schema migrations, initial editorial seed data, and validated backup import/export helpers for **ValdevraCMS**.

## Installation

```bash
npm install @valdevra-cms/storage @valdevra-cms/shared @valdevra-cms/validation
```

## Usage

```ts
import { MemoryDataAdapter, seedInitialData } from '@valdevra-cms/storage';

const adapter = new MemoryDataAdapter();
const state = await seedInitialData(adapter);
console.log(state.entries.length);
```

## License

MIT
