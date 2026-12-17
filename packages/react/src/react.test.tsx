import test from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { createToken } from '../../valdevra/di.ts';
import { createValdevraApp } from '../../valdevra/runtime.ts';
import { computed, signal } from '../../valdevra/signals.ts';
import { createStore } from '../../valdevra/store.ts';
import {
  AiExecutionInspector,
  consumeRscFlightStream,
  decodeRscFlightText,
  readValdevraSsrData,
  useAiAgentRun,
  useComputed,
  useOptionalService,
  useService,
  useSignal,
  useStore,
  useValdevraApp,
  useValdevraPhase,
  ValdevraIsland,
  ValdevraProvider,
  ValdevraRscOutlet,
  VwfErrorBoundary,
  VwfSuspenseBoundary,
} from './index.tsx';
import {
  defineClientReference,
  renderReactElementToSsrDocument,
  renderRscFlightStream,
  rscElement,
  rscSuspense,
} from './server.tsx';

test('@valdevra/react: Provider, DI service hooks, concurrent signal/store hooks, ErrorBoundary, Island & React SSR', async () => {
  const EnvToken = createToken<{ region: string }>('Region');
  const MissingToken = createToken<string>('Missing');
  const app = createValdevraApp({ config: { appName: 'react-smoke' } });
  app.container.registerValue(EnvToken, { region: 'eu-west-2' });
  await app.start();

  const counter = signal(42);
  const doubled = computed(() => counter.get() * 2);
  const uiStore = createStore({
    initialState: { mode: 'pro' },
    actions: { setMode: (_s, mode: string) => ({ mode }) },
  });

  function DemoPanel() {
    const runtime = useValdevraApp();
    const phase = useValdevraPhase();
    const env = useService(EnvToken);
    const missing = useOptionalService(MissingToken);
    const [count] = useSignal(counter);
    const doubleVal = useComputed(doubled);
    const storeState = useStore(uiStore);
    const aiHook = useAiAgentRun(null);
    assert.equal(aiHook.status, 'idle');
    return (
      <ValdevraIsland name="StatusCard" props={{ count, doubleVal, region: env.region }}>
        <span>{runtime.config.appName}</span>
        <span>{phase}</span>
        <strong>{env.region}</strong>
        <span>{missing ?? 'none'}</span>
        <em>{count}</em>
        <b>{doubleVal}</b>
        <u>{storeState.mode}</u>
      </ValdevraIsland>
    );
  }

  const markup = renderToStaticMarkup(
    <ValdevraProvider app={app}>
      <VwfErrorBoundary fallback={<p>Recovered</p>}>
        <VwfSuspenseBoundary fallback={<p>Loading...</p>}>
          <DemoPanel />
        </VwfSuspenseBoundary>
      </VwfErrorBoundary>
    </ValdevraProvider>
  );

  assert.ok(markup.includes('data-valdevra-island="StatusCard"'));
  assert.ok(markup.includes('react-smoke'));
  assert.ok(markup.includes('ready'));
  assert.ok(markup.includes('eu-west-2'));
  assert.ok(markup.includes('none'));
  assert.ok(markup.includes('42'));
  assert.ok(markup.includes('84'));
  assert.ok(markup.includes('pro'));
  assert.equal(readValdevraSsrData(), null);

  const ssrHtml = renderReactElementToSsrDocument({
    element: (
      <ValdevraProvider app={app}>
        <DemoPanel />
      </ValdevraProvider>
    ),
    title: 'React SSR <Pro>',
    state: { count: 42 },
  });
  assert.ok(ssrHtml.includes('React SSR &lt;Pro&gt;'));
  assert.ok(ssrHtml.includes('__VALDEVRA_DATA__'));

  await app.stop();
});

test('@valdevra/react AiExecutionInspector renders tool approvals and usage cleanly', () => {
  const inspectorHtml = renderToStaticMarkup(
    <AiExecutionInspector
      status="approval_required"
      events={[
        {
          id: 'ev_1',
          timestamp: '2026-01-01T00:00:00Z',
          author: 'billing-triage',
          kind: 'approval_required',
        },
      ]}
      pendingApproval={{
        ticketId: 't_1',
        toolName: 'issue_refund',
        args: { invoiceId: 'INV-409', amount: 49 },
      }}
      usage={{ inputTokens: 120, outputTokens: 28, totalTokens: 148, estimatedCostUsd: 0.00018 }}
      onApprove={() => {}}
    />
  );
  assert.ok(inspectorHtml.includes('data-valdevra-ai-inspector="true"'));
  assert.ok(inspectorHtml.includes('Approve Tool'));
  assert.ok(inspectorHtml.includes('issue_refund'));
  assert.ok(inspectorHtml.includes('148 tokens'));
});

test('@valdevra/react Phase 12: RSC Flight Wire decoder, ReadableStream consumer & <ValdevraRscOutlet />', async () => {
  const MetricBadgeRef = defineClientReference<{ label: string; region: string }>({
    id: 'valdevra.client.MetricBadge',
    name: 'MetricBadge',
  });

  function MetricBadge({ label, region }: { label: string; region: string }) {
    return (
      <div data-client-badge="true">
        <strong>{label}</strong>
        <span>{region}</span>
      </div>
    );
  }

  const flight = renderRscFlightStream({
    root: rscElement(
      'main',
      { className: 'rsc-main' },
      rscElement('h2', null, 'Edge Overview'),
      rscSuspense({
        fallback: rscElement('p', null, 'Pending...'),
        children: rscElement(
          async () => {
            await new Promise((r) => setTimeout(r, 8));
            return rscElement(MetricBadgeRef, { label: 'Active Cluster', region: 'eu-west-2' });
          },
          null
        ),
      }),
      rscElement(
        () => {
          throw new Error('hidden error');
        },
        null
      )
    ),
  });

  const decodedStream = await consumeRscFlightStream(flight.stream);
  assert.ok(decodedStream.frames.length >= 4);

  const reconstructedHtml = renderToStaticMarkup(
    <ValdevraRscOutlet
      payload={decodedStream}
      clientRegistry={{ 'valdevra.client.MetricBadge': MetricBadge }}
    />
  );
  assert.ok(reconstructedHtml.includes('Edge Overview'));
  assert.ok(reconstructedHtml.includes('data-client-badge="true"'));
  assert.ok(reconstructedHtml.includes('Active Cluster'));
  assert.ok(reconstructedHtml.includes('eu-west-2'));
  assert.ok(reconstructedHtml.includes('data-rsc-error="true"'));
  assert.ok(reconstructedHtml.includes('Server component render error'));

  const textPayload = decodeRscFlightText(
    decodedStream.frames.map((f) => f.raw).join('\n')
  );
  assert.equal(textPayload.frames.length, decodedStream.frames.length);
});

