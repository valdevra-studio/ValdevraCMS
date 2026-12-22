import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';

export default defineConfig(({ command }) => {
  if (command === 'build') {
    process.env.NODE_ENV = 'production';
  }

  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      dedupe: ['react', 'react-dom', 'react/jsx-runtime', 'react/jsx-dev-runtime'],
      alias: [
        { find: '@cmsvaldevra/sdk', replacement: path.resolve(import.meta.dirname, './src/sdk/index.ts') },
        { find: '@valdevra-cms/core/disposal', replacement: path.resolve(import.meta.dirname, './packages/cms/core/src/disposal.ts') },
        { find: '@valdevra-cms/core/proxy', replacement: path.resolve(import.meta.dirname, './packages/cms/core/src/proxy.ts') },
        { find: '@valdevra-cms/core/runtime', replacement: path.resolve(import.meta.dirname, './packages/cms/core/src/valdevraRuntime.ts') },
        { find: '@valdevra-cms/api/endpoints', replacement: path.resolve(import.meta.dirname, './packages/cms/api/src/endpoints.ts') },
        { find: '@valdevra-cms/api/pages', replacement: path.resolve(import.meta.dirname, './packages/cms/api/src/pages.ts') },
        { find: '@valdevra-cms/valdevra/fetch', replacement: path.resolve(import.meta.dirname, './packages/cms/valdevra/src/fetch.ts') },
        { find: '@valdevra-cms/valdevra/express', replacement: path.resolve(import.meta.dirname, './packages/cms/valdevra/src/express.ts') },
        { find: '@valdevra-cms/themes/audit', replacement: path.resolve(import.meta.dirname, './packages/cms/themes/src/audit.ts') },
        { find: /^@valdevra-cms\/([^/]+)$/, replacement: path.resolve(import.meta.dirname, './packages/cms/$1/src/index.ts') },
        { find: '@valdevra/types', replacement: path.resolve(import.meta.dirname, './packages/types/src/index.ts') },
        { find: '@valdevra/core/react', replacement: path.resolve(import.meta.dirname, './packages/react/src/index.tsx') },
        { find: /^@valdevra\/core\/(.+)$/, replacement: path.resolve(import.meta.dirname, './packages/core/src/$1.ts') },
        { find: '@valdevra/core', replacement: path.resolve(import.meta.dirname, './packages/core/src/index.ts') },
        { find: '@valdevra/react/server', replacement: path.resolve(import.meta.dirname, './packages/react/src/server.tsx') },
        { find: '@valdevra/react', replacement: path.resolve(import.meta.dirname, './packages/react/src/index.tsx') },
        { find: '@valdevra/server/adapters', replacement: path.resolve(import.meta.dirname, './packages/server/src/adapters.ts') },
        { find: '@valdevra/server', replacement: path.resolve(import.meta.dirname, './packages/server/src/index.ts') },
        { find: '@valdevra/cli', replacement: path.resolve(import.meta.dirname, './packages/cli/src/index.ts') },
        { find: '@', replacement: path.resolve(import.meta.dirname, '.') },
      ],
    },
    optimizeDeps: {
      include: [
        'react',
        'react-dom',
        'react-dom/client',
        'react/jsx-runtime',
        'react/jsx-dev-runtime',
        'lucide-react',
        'motion/react',
        'zod',
        'zustand',
      ],
    },
    build: {
      chunkSizeWarningLimit: 750,
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              {
                name: 'react-vendor',
                test: /node_modules[/\\](?:react|react-dom|scheduler)[/\\]/,
                priority: 40,
              },
              {
                name: 'icons-vendor',
                test: /node_modules[/\\]lucide-react[/\\]/,
                priority: 38,
              },
              {
                name: 'zod-vendor',
                test: /node_modules[/\\]zod[/\\]/,
                priority: 36,
              },
              {
                name: 'ui-vendor',
                test: /node_modules[/\\](?:motion|zustand|clsx|tailwind-merge|class-variance-authority)[/\\]/,
                priority: 34,
              },
              {
                name: 'valdevra-framework',
                test: /[/\\](?:packages|src[/\\]valdevra)[/\\]/,
                priority: 30,
              },
              {
                name: 'cms-docs',
                test: /[/\\]src[/\\]components[/\\]admin[/\\]docs[/\\]/,
                priority: 25,
              },
              {
                name: 'cms-sdk',
                test: /[/\\]src[/\\]sdk[/\\]/,
                priority: 20,
              },
              {
                name: 'cms-themes',
                test: /[/\\]src[/\\]themes[/\\]/,
                priority: 15,
              },
              {
                name: 'cms-plugins',
                test: /[/\\]src[/\\](?:plugins|core-plugins)[/\\]/,
                priority: 10,
              },
              {
                name: 'cms-catalog',
                test: /[/\\]src[/\\]catalog[/\\]/,
                priority: 5,
              },
            ],
          },
        },
      },
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      allowedHosts: true,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
