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
      alias: {
        '@cmsvaldevra/sdk': path.resolve(import.meta.dirname, './src/sdk/index.ts'),
        '@valdevra/types': path.resolve(import.meta.dirname, './packages/types/src/index.ts'),
        '@valdevra/core/adapters': path.resolve(import.meta.dirname, './packages/core/src/adapters.ts'),
        '@valdevra/core/react': path.resolve(import.meta.dirname, './packages/react/src/index.tsx'),
        '@valdevra/core': path.resolve(import.meta.dirname, './packages/core/src/index.ts'),
        '@valdevra/react/server': path.resolve(import.meta.dirname, './packages/react/src/server.tsx'),
        '@valdevra/react': path.resolve(import.meta.dirname, './packages/react/src/index.tsx'),
        '@valdevra/server/adapters': path.resolve(import.meta.dirname, './packages/server/src/adapters.ts'),
        '@valdevra/server': path.resolve(import.meta.dirname, './packages/server/src/index.ts'),
        '@valdevra/cli': path.resolve(import.meta.dirname, './packages/cli/src/index.ts'),
        '@': path.resolve(import.meta.dirname, '.'),
      },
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
                test: /[/\\]packages[/\\]/,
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
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
