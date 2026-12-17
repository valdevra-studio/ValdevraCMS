import { defineConfig } from './packages/core/src/index.ts';

export default defineConfig({
  appName: 'valdevracms',
  entry: 'src/main.tsx',
  target: 'node',
  port: 3000,
  routing: 'declarative',
  plugins: {
    auth: true,
    cache: true,
    validation: true,
    telemetry: true,
    compression: false,
    realtime: true,
    openapi: true,
    di: true,
  },
  build: {
    minify: true,
    splitting: true,
    sourcemap: true,
    treeShake: true,
  },
});
