import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Request, type Response } from 'express';
import { defineEnv, v } from './packages/core/src/index.ts';
import { attachGracefulShutdown } from './packages/server/src/index.ts';
import { createCmsValdevraServerRuntime } from './src/server/valdevraServer.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const env = defineEnv({
  PORT: v.number().int().min(1).max(65535).default(3000),
  NODE_ENV: v.enum(['development', 'production', 'test']).default('development'),
});

const PORT = env.PORT;
const IS_PROD = env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use((_req, res, next) => {
    if (!res.getHeader('X-Content-Type-Options')) {
      res.setHeader('X-Content-Type-Options', 'nosniff');
    }
    if (!res.getHeader('Referrer-Policy')) {
      res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    }
    if (!res.getHeader('Permissions-Policy')) {
      res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    }
    next();
  });

  const runtime = await createCmsValdevraServerRuntime();
  const { mountedCount } = runtime.mountRoutesOnExpress(app);

  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API route not found' });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const distAssetsDir = path.join(distDir, 'assets');
    const publicDir = path.resolve(__dirname, 'public');
    if (fs.existsSync(distAssetsDir)) {
      app.use(
        '/assets',
        express.static(distAssetsDir, {
          maxAge: '365d',
          immutable: true,
        })
      );
    }
    if (fs.existsSync(distDir)) {
      app.use(
        express.static(distDir, {
          index: false,
          setHeaders: (res, filePath) => {
            if (filePath.endsWith('.html')) {
              res.setHeader('Cache-Control', 'no-cache');
            }
          },
        })
      );
    }
    if (fs.existsSync(publicDir)) {
      app.use(express.static(publicDir));
    }
    app.use((_req: Request, res: Response) => {
      const indexHtmlPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtmlPath)) {
        res.setHeader('Cache-Control', 'no-cache');
        res.sendFile(indexHtmlPath);
      } else {
        res.status(404).send('Production build missing. Run `npm run build` first.');
      }
    });
  }

  app.use((err: unknown, req: Request, res: Response, _next: express.NextFunction) => {
    const errObj = err && typeof err === 'object' ? (err as { status?: unknown; statusCode?: unknown }) : null;
    const rawStatus =
      typeof errObj?.statusCode === 'number'
        ? errObj.statusCode
        : typeof errObj?.status === 'number'
          ? errObj.status
          : 500;
    const status = rawStatus >= 400 && rawStatus < 600 ? rawStatus : 500;
    const message = err instanceof Error ? err.message : 'Unexpected server error';
    if (status >= 500) {
      runtime.logger.error('Unhandled server error', {
        path: req.path,
        method: req.method,
        status,
        error: message,
      });
    } else {
      runtime.logger.warn('Rejected malformed request', {
        path: req.path,
        method: req.method,
        status,
        error: message,
      });
    }
    if (!res.headersSent) {
      res.status(status).json({
        error: status >= 500 && IS_PROD ? 'Internal Server Error' : status === 400 ? 'Invalid request payload' : message,
      });
    }
  });

  const server = http.createServer(app);

  attachGracefulShutdown(server, {
    hooks: [
      async () => {
        await runtime.vwfApp.stop();
      },
    ],
    onLog: (msg) => runtime.logger.info(msg),
    exitProcess: true,
  });

  server.listen(PORT, '0.0.0.0', () => {
    runtime.logger.info(
      `ValdevraCMS Pro (Valdevra.js) listening on http://0.0.0.0:${PORT}`,
      {
        port: PORT,
        mode: IS_PROD ? 'production' : 'development',
        mountedEndpoints: mountedCount,
      }
    );
  });
}

void startServer();
