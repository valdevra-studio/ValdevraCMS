import React from 'react';
import { ValdevraErrorBoundary } from './ValdevraErrorBoundary';
import type {
  ValdevraBlockDefinition,
  ValdevraBlockInstance,
  ValdevraContentEntry,
  ValdevraLocale,
  ValdevraSlotContext,
  ValdevraThemeTemplateProps,
} from './types';

export interface ThemeBlockRendererProps {
  blocks: ValdevraBlockInstance[];
  definitions: ValdevraBlockDefinition[];
  sanitizeHtml: (html: string) => string;
  sanitizeUrl: (url: string) => string;
}

/**
 * Standard block renderer for ValdevraCMS Pro themes.
 * Wraps every block in a fault-isolated ValdevraErrorBoundary with plugin attribution.
 */
export function ThemeBlockRenderer({
  blocks,
  definitions,
  sanitizeHtml,
  sanitizeUrl,
}: ThemeBlockRendererProps) {
  const defMap = new Map(definitions.map((d) => [d.type, d]));

  if (!blocks || blocks.length === 0) {
    return null;
  }

  return (
    <div className="space-y-2">
      {blocks.map((block) => {
        const def = defMap.get(block.type);
        if (!def) {
          return (
            <div
              key={block.id}
              className="rounded border border-current/15 px-4 py-3 text-xs opacity-70"
            >
              Unsupported block type: <code className="font-mono">{block.type}</code>
            </div>
          );
        }
        const RenderComponent = def.RenderComponent;
        return (
          <ValdevraErrorBoundary
            key={block.id}
            sourceLabel={`Block "${block.type}"`}
            pluginId={def.registeredBy}
          >
            <RenderComponent
              block={block}
              sanitizeHtml={sanitizeHtml}
              sanitizeUrl={sanitizeUrl}
            />
          </ValdevraErrorBoundary>
        );
      })}
    </div>
  );
}

/**
 * Standard helper for building the ValdevraSlotContext passed to <ValdevraSlot /> in theme templates.
 */
export function buildThemeSlotContext(props: ValdevraThemeTemplateProps): ValdevraSlotContext {
  return {
    surface: 'frontend',
    pathname: props.pathname,
    entry: props.entry,
    themeId: props.theme.manifest.id,
    locale: props.locale,
    metadata: props.renderHeadMeta ? { meta: props.renderHeadMeta } : undefined,
  };
}

/**
 * Standard i18n field/block resolver for ValdevraCMS Pro themes and plugins.
 */
export function getLocalizedContent(entry: ValdevraContentEntry, locale: ValdevraLocale | string) {
  const loc = entry.i18n?.[locale];
  return {
    title: loc?.title?.trim() || entry.title,
    fields: { ...entry.fields, ...(loc?.fields ?? {}) },
    blocks: loc?.blocks && loc.blocks.length > 0 ? loc.blocks : entry.blocks,
  };
}

/**
 * Standard navigation helper for plugins and theme components inside ValdevraCMS Pro.
 */
export function navigateValdevra(
  path: string,
  options?: { replace?: boolean }
): void {
  if (typeof window !== 'undefined') {
    const detail = options?.replace ? { path, replace: true } : path;
    window.dispatchEvent(new CustomEvent('valdevra:navigate', { detail }));
  }
}

export interface ValdevraLinkProps extends React.AnchorHTMLAttributes<HTMLAnchorElement> {
  href: string;
  replace?: boolean;
}

/**
 * Standard declarative link component for ValdevraCMS Pro themes and plugins.
 * Routes internal paths through Valdevra.js client navigation while preserving
 * native browser tab/modifier/external link behavior.
 */
export function ValdevraLink({
  href,
  replace,
  onClick,
  target,
  children,
  ...rest
}: ValdevraLinkProps) {
  const handleClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e);
    if (e.defaultPrevented) return;
    if (
      target === '_blank' ||
      e.metaKey ||
      e.ctrlKey ||
      e.shiftKey ||
      e.altKey ||
      e.button !== 0 ||
      /^(https?:|mailto:|tel:|#)/i.test(href)
    ) {
      return;
    }
    e.preventDefault();
    navigateValdevra(href, replace ? { replace: true } : undefined);
  };

  return (
    <a href={href} target={target} onClick={handleClick} {...rest}>
      {children}
    </a>
  );
}
