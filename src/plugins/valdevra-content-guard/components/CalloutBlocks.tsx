import React from 'react';
import type { ValdevraBlockEditorProps, ValdevraBlockRenderProps } from '@cmsvaldevra/sdk';

export function CalloutEditor({ block, onChange }: ValdevraBlockEditorProps) {
  const body = typeof block.data.body === 'string' ? block.data.body : '';
  return (
    <textarea
      rows={2}
      aria-label="Compliance notice text"
      value={body}
      onChange={(e) => onChange({ ...block.data, body: e.target.value })}
      placeholder="Editorial notice or disclaimer..."
      className="w-full rounded border border-slate-300 px-3 py-2 text-xs text-slate-900"
    />
  );
}

export function createCalloutRender(getLabel: () => string) {
  return function CalloutRender({ block, sanitizeHtml }: ValdevraBlockRenderProps) {
    const body = typeof block.data.body === 'string' ? block.data.body : '';
    const label = getLabel();
    return (
      <aside
        className="my-5 border p-4 text-sm space-y-1.5"
        style={{
          borderColor: 'var(--valdevra-border)',
          backgroundColor: 'var(--valdevra-surface-muted)',
          borderRadius: 'var(--valdevra-radius-card)',
        }}
      >
        {label ? (
          <p className="text-[11px] font-semibold uppercase tracking-wider opacity-70">{label}</p>
        ) : null}
        <div dangerouslySetInnerHTML={{ __html: sanitizeHtml(body) }} />
      </aside>
    );
  };
}
