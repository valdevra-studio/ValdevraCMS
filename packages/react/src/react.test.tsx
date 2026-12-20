import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { createToken, createValdevraApp, signal } from '@valdevra/core';
import {
  ValdevraIsland,
  ValdevraProvider,
  VwfErrorBoundary,
  VwfSuspenseBoundary,
  useService,
  useSignal,
} from './index.tsx';

test('ValdevraProvider, useSignal, useService, ValdevraIsland, and boundaries render cleanly via SSR', () => {
  const GreetingToken = createToken<string>('cms.greeting');
  const app = createValdevraApp({ config: { appName: 'valdevracms-react-test' } });
  app.container.registerValue(GreetingToken, 'Hello from Valdevra.js');

  const count = signal(7, { name: 'test.count' });

  function Probe() {
    const [val] = useSignal(count);
    const greeting = useService(GreetingToken);
    return (
      <div data-testid="probe">
        {greeting}:{val}
      </div>
    );
  }

  const html = renderToString(
    <ValdevraProvider app={app}>
      <VwfErrorBoundary fallback={(err) => <div>Error:{err.message}</div>}>
        <VwfSuspenseBoundary fallback={<div>Loading...</div>}>
          <ValdevraIsland name="probe-island" props={{ ok: true }}>
            <Probe />
          </ValdevraIsland>
        </VwfSuspenseBoundary>
      </VwfErrorBoundary>
    </ValdevraProvider>
  );

  assert.ok(html.includes('Hello from Valdevra.js'));
  assert.ok(html.includes('7'));
  assert.ok(html.includes('probe-island'));
});

test('VwfErrorBoundary catches errors and exposes reset handler', () => {
  const boundary = new VwfErrorBoundary({
    children: null,
    fallback: (err, reset) => {
      assert.equal(typeof reset, 'function');
      return <span>Caught:{err.message}</span>;
    },
  });
  boundary.state = VwfErrorBoundary.getDerivedStateFromError(new Error('boom'));
  const rendered = boundary.render();
  const out = renderToString(<>{rendered}</>).replace(/<!--\s*-->/g, '');
  assert.ok(out.includes('Caught:boom'));
});
