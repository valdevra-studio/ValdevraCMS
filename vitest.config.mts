import { defineConfig } from 'vitest/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  oxc: {
    jsx: {
      runtime: 'automatic',
      importSource: 'react',
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.vitest.test.ts', 'src/core/__tests__/standard-api.test.ts'],
  },
  resolve: {
    alias: [
      { find: '@cmsvaldevra/sdk', replacement: path.resolve(rootDir, './src/sdk/index.ts') },
      { find: '@valdevra/core/react', replacement: path.resolve(rootDir, './packages/react/src/index.tsx') },
      { find: /^@valdevra\/core\/(.+)$/, replacement: path.resolve(rootDir, './packages/core/src/$1.ts') },
      { find: '@valdevra/core', replacement: path.resolve(rootDir, './packages/core/src/index.ts') },
      { find: '@valdevra/react/server', replacement: path.resolve(rootDir, './packages/react/src/server.tsx') },
      { find: '@valdevra/react', replacement: path.resolve(rootDir, './packages/react/src/index.tsx') },
      { find: '@valdevra/server/adapters', replacement: path.resolve(rootDir, './packages/server/src/adapters.ts') },
      { find: '@valdevra/server', replacement: path.resolve(rootDir, './packages/server/src/index.ts') },
      { find: '@valdevra/types', replacement: path.resolve(rootDir, './packages/types/src/index.ts') },
      { find: '@valdevra/cli', replacement: path.resolve(rootDir, './packages/cli/src/index.ts') },
      { find: '@', replacement: rootDir },
    ],
  },
});
