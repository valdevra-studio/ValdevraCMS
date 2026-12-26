import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Request, type Response } from 'express';
import { defineEnv, v } from './packages/core/src/index.ts';
import { attachGracefulShutdown } from './packages/server/src/index.ts';
import { createCmsValdevraServerRuntime } from './src/server/valdevraServer.ts';
import { mountServerAiRoutes } from './src/server/aiRoutes.ts';
import { mountStudioProjectRoutes } from './src/server/projectRoutes.ts';
import { mountMultiDatabaseRoutes } from './src/server/multiDatabaseRoutes.ts';
import { createStudioAuthService } from './src/server/studioAuth.ts';
import { createRuntimeEnvConfigService, setActiveRuntimeEnvService } from './src/server/runtimeEnvConfig.ts';
import { mountAiEngineeringRoutes } from './src/server/aiEngineeringRoutes.ts';
import { mountWebAiRoutes } from './src/server/webAiRoutes.ts';
import { mountPackageRegistryRoutes } from './src/server/packageRegistryRoutes.ts';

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
  let httpRequestsServed = 0;
  app.use((_req, _res, next) => {
    httpRequestsServed += 1;
    next();
  });
  const studioAuth = createStudioAuthService({
    logger: runtime.logger,
  });
  const runtimeEnvConfig = createRuntimeEnvConfigService();
  setActiveRuntimeEnvService(runtimeEnvConfig);
  const authRoutes = studioAuth.mountRoutes(app);
  const studioRoutes = mountStudioProjectRoutes(app, {
    getKernel: runtime.getKernel,
    authService: studioAuth,
    envConfigService: runtimeEnvConfig,
    logger: runtime.logger,
  });
  const envConfigRoutes = runtimeEnvConfig.mountRoutes(app, {
    authService: studioAuth,
    projectExists: (projectId) => studioRoutes.getProjects().some((p) => p.id === projectId),
    authorizeProjectPermission: studioRoutes.authorizeProjectPermission,
  });
  const multiDatabaseRoutes = mountMultiDatabaseRoutes(app, {
    getProjects: () => studioRoutes.getProjects(),
    authorizeProjectPermission: studioRoutes.authorizeProjectPermission,
    getProjectCmsSnapshot: studioRoutes.getProjectCmsSnapshot,
    logger: runtime.logger,
  });
  const aiEngRoutes = mountAiEngineeringRoutes(app, {
    authService: studioAuth,
    projectExists: (projectId) => studioRoutes.getProjects().some((p) => p.id === projectId),
    authorizeProjectPermission: studioRoutes.authorizeProjectPermission,
    logger: runtime.logger,
  });
  const webAiRoutes = mountWebAiRoutes(app, {
    authService: studioAuth,
    projectExists: (projectId) => studioRoutes.getProjects().some((p) => p.id === projectId),
    authorizeProjectPermission: studioRoutes.authorizeProjectPermission,
    logger: runtime.logger,
  });
  const packageRegistryRoutes = mountPackageRegistryRoutes(app, {
    authService: studioAuth,
    projectExists: (projectId) => studioRoutes.getProjects().some((p) => p.id === projectId),
    authorizeProjectPermission: studioRoutes.authorizeProjectPermission,
    logger: runtime.logger,
  });
  studioRoutes.onProjectDeleted((deletedProjectId) => {
    runtimeEnvConfig.purgeProjectData(deletedProjectId);
    multiDatabaseRoutes.purgeProjectData(deletedProjectId);
    aiEngRoutes.purgeProjectData(deletedProjectId);
    webAiRoutes.purgeProjectData(deletedProjectId);
    packageRegistryRoutes.purgeProjectData(deletedProjectId);
  });
  studioAuth.onAccountDeleted((deletedUserId) => {
    studioRoutes.removeUserMemberships(deletedUserId);
  });
  const aiRoutes = mountServerAiRoutes(app, {
    release: '1.1.0',
    authService: studioAuth,
    getProjects: () =>
      studioRoutes.getProjects().map((proj) => ({
        id: proj.id,
        name: proj.slug,
        target: IS_PROD ? 'production' : 'development',
        region: proj.hostingProvider,
        createdAt: proj.createdAt,
      })),
    getHealthSummary: () => ({
      ok: true,
      status: 'healthy',
      uptimeSec: Math.max(0, Math.floor((Date.now() - runtime.startedAtMs) / 1000)),
      requestsServed: httpRequestsServed,
      wsClients: 0,
    }),
  });

  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API route not found' });
  });

  const injectValdevraSsr = async (templateHtml: string, reqPath: string, query: Record<string, unknown>) => {
    try {
      const cleanQuery: Record<string, string> = {};
      for (const [k, val] of Object.entries(query)) {
        if (typeof val === 'string') cleanQuery[k] = val;
      }
      const rendered = await runtime.appCompiler.renderPage(reqPath, {}, cleanQuery);
      const bodyMatch = /<div id="valdevra-ssr-root">([\s\S]*?)<\/div>\s*<script id="__VALDEVRA_DATA__" type="application\/json">([\s\S]*?)<\/script>/.exec(
        rendered.html
      );
      if (!bodyMatch) return templateHtml;
      const [, ssrBody, ssrJson] = bodyMatch;
      const injected = templateHtml.replace(
        '<div id="root"></div>',
        `<div id="root" data-vwf-ssr="valdevra-view">${ssrBody}</div>\n    <script id="__VALDEVRA_DATA__" type="application/json">${ssrJson}</script>`
      );
      return injected;
    } catch {
      return templateHtml;
    }
  };

  const shouldSsrPath = (req: Request): boolean => {
    if (req.method !== 'GET') return false;
    const p = req.path;
    if (p.startsWith('/api') || p.startsWith('/@') || p.startsWith('/src/') || p.startsWith('/node_modules/')) {
      return false;
    }
    if (path.extname(p)) return false;
    const accept = req.headers.accept ?? '';
    return !accept || accept.includes('text/html') || accept.includes('*/*');
  };

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'custom',
    });
    app.use(vite.middlewares);
    app.use(async (req: Request, res: Response, next: express.NextFunction) => {
      if (!shouldSsrPath(req)) {
        next();
        return;
      }
      try {
        const indexPath = path.resolve(__dirname, 'index.html');
        const rawTemplate = fs.readFileSync(indexPath, 'utf-8');
        const transformed = await vite.transformIndexHtml(req.originalUrl, rawTemplate);
        const html = await injectValdevraSsr(transformed, req.path, req.query as Record<string, unknown>);
        res
          .status(200)
          .setHeader('Content-Type', 'text/html; charset=utf-8')
          .setHeader('X-Valdevra-Renderer', 'valdevra-view-ssr')
          .send(html);
      } catch (err) {
        next(err);
      }
    });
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
    app.use(async (req: Request, res: Response) => {
      const indexHtmlPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtmlPath)) {
        res.setHeader('Cache-Control', 'no-cache');
        if (shouldSsrPath(req)) {
          const rawTemplate = fs.readFileSync(indexHtmlPath, 'utf-8');
          const html = await injectValdevraSsr(rawTemplate, req.path, req.query as Record<string, unknown>);
          res
            .setHeader('Content-Type', 'text/html; charset=utf-8')
            .setHeader('X-Valdevra-Renderer', 'valdevra-view-ssr')
            .send(html);
          return;
        }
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
        mountedEndpoints:
          mountedCount +
          aiRoutes.routes.length +
          authRoutes.length +
          studioRoutes.routes.length +
          envConfigRoutes.length +
          aiEngRoutes.routes.length +
          webAiRoutes.routes.length +
          packageRegistryRoutes.routes.length,
        aiRoutes: aiRoutes.routes.length,
      }
    );
  });
}

void startServer();
