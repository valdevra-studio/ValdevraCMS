import React from 'react';
import {
  getLocalizedContent,
  type ValdevraPluginAPI,
  type ValdevraSlotComponentProps,
} from '@cmsvaldevra/sdk';
import type { SchemaJsonLdSettings } from '../settings';

export function serializeSafeJsonLd(payload: unknown): string {
  return JSON.stringify(payload).replace(/</g, '\\u003c');
}

export function createSchemaOrgHeadSlot(getSettings: () => SchemaJsonLdSettings) {
  return function SchemaOrgHeadSlot({ context }: ValdevraSlotComponentProps) {
    const cfg = getSettings();
    const isArticle = cfg.enableArticleSchema && context.entry && context.entry.typeId === 'post';
    const localized =
      isArticle && context.entry
        ? getLocalizedContent(context.entry, context.locale ?? 'en')
        : null;
    const payload = isArticle
      ? {
          '@context': 'https://schema.org',
          '@type': 'Article',
          headline: localized?.title ?? context.entry?.title ?? cfg.organizationName,
          datePublished: context.entry?.publishedAt ?? context.entry?.createdAt,
          dateModified: context.entry?.updatedAt,
          publisher: {
            '@type': 'Organization',
            name: cfg.organizationName,
            url: cfg.publisherUrl,
          },
        }
      : {
          '@context': 'https://schema.org',
          '@type': 'WebSite',
          name: cfg.organizationName,
          url: cfg.publisherUrl,
        };
    return (
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeSafeJsonLd(payload) }}
      />
    );
  };
}

export function createSchemaOrgAdminPage(
  api: ValdevraPluginAPI,
  getSettings: () => SchemaJsonLdSettings
) {
  return function SchemaOrgPage() {
    const cfg = getSettings();
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">JSON-LD Structured Data</h1>
        <p className="text-sm text-slate-600">
          Plugin-registered admin route inspecting live Schema.org Article &amp; WebSite output via{' '}
          <code className="font-mono text-xs">{api.pluginId}</code>.
        </p>
        <pre className="rounded-lg border border-slate-200 bg-slate-950 p-4 font-mono text-xs text-slate-100 overflow-x-auto">
          {JSON.stringify(
            {
              '@context': 'https://schema.org',
              '@type': cfg.enableArticleSchema ? ['WebSite', 'Article'] : 'WebSite',
              name: cfg.organizationName,
              url: cfg.publisherUrl,
              publisher: {
                '@type': 'Organization',
                name: cfg.organizationName,
                url: cfg.publisherUrl,
              },
            },
            null,
            2
          )}
        </pre>
      </div>
    );
  };
}
