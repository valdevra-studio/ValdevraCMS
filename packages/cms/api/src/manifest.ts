import { VALDEVRA_RELEASE } from '@valdevra/core';
import {
  compileAppRoutes,
  generateOpenApiSpec,
  generateTypeScriptClient,
  type EndpointDefinition,
  type OpenApiSpec,
  type PageDefinition,
} from '@valdevra/server';

export interface CreateCmsManifestOptions {
  title?: string;
  version?: string;
  serverUrl?: string;
  pages: PageDefinition<any>[];
  endpoints: EndpointDefinition<any, any, any, any>[];
}

export function createCmsManifest(options: CreateCmsManifestOptions) {
  const compiler = compileAppRoutes(options.pages, options.endpoints);
  const title = options.title ?? 'ValdevraCMS Pro API (Valdevra.js)';
  const version = options.version ?? VALDEVRA_RELEASE;

  function buildOpenApi(serverUrl = options.serverUrl): OpenApiSpec {
    return generateOpenApiSpec({
      title,
      version,
      serverUrl,
      endpoints: options.endpoints,
    });
  }

  function buildTypeScriptSdk(serverUrl = options.serverUrl): string {
    const spec = buildOpenApi(serverUrl);
    return generateTypeScriptClient(spec, options.endpoints);
  }

  return {
    compiler,
    getManifest: () => compiler.getManifest(),
    renderPage: compiler.renderPage,
    buildOpenApi,
    buildTypeScriptSdk,
  };
}
