import { VALDEVRA_RELEASE } from '@valdevra/core';
import { createValdevraKernel } from '@valdevra-cms/core';
import { createCmsFetchHandler, createCmsValdevraRuntime } from '@valdevra-cms/valdevra';

async function main() {
  const runtime = createCmsValdevraRuntime({
    appName: 'valdevra-cms-edge-example',
    config: {
      target: 'edge',
      routing: 'declarative',
    },
    kernelFactory: () => createValdevraKernel(),
    baseUrl: 'https://cms.example.com',
  });

  const handleFetch = createCmsFetchHandler(runtime);

  const healthRes = await handleFetch(new Request('https://cms.example.com/api/health'));
  const health = await healthRes.json();

  const manifestRes = await handleFetch(new Request('https://cms.example.com/api/valdevra/manifest'));
  const manifest = await manifestRes.json();

  const robotsRes = await handleFetch(new Request('https://cms.example.com/robots.txt'));
  const robotsTxt = await robotsRes.text();

  console.log('Valdevra.js release:', VALDEVRA_RELEASE);
  console.log('Health status:', healthRes.status, health.status);
  console.log('Mounted endpoints:', manifest.mountedEndpoints);
  console.log('Robots sitemap line:', robotsTxt.trim().split('\n').pop());

  await runtime.stop();
}

await main();
