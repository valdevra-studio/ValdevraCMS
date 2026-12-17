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
    alias: {
      '@cmsvaldevra/sdk': path.resolve(rootDir, './src/sdk/index.ts'),
      '@valdevra/core/adapters': path.resolve(rootDir, './packages/core/src/adapters.ts'),
      '@valdevra/core/react': path.resolve(rootDir, './packages/react/src/index.tsx'),
      '@valdevra/core': path.resolve(rootDir, './packages/core/src/index.ts'),
      '@valdevra/react/server': path.resolve(rootDir, './packages/react/src/server.tsx'),
      '@valdevra/react': path.resolve(rootDir, './packages/react/src/index.tsx'),
      '@valdevra/server/adapters': path.resolve(rootDir, './packages/server/src/adapters.ts'),
      '@valdevra/server': path.resolve(rootDir, './packages/server/src/index.ts'),
      '@valdevra/types': path.resolve(rootDir, './packages/types/src/index.ts'),
      '@valdevra/cli': path.resolve(rootDir, './packages/cli/src/index.ts'),
      '@': rootDir,
    },
  },
});
