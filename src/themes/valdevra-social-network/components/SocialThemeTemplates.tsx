import React from 'react';
import {
  ThemeBlockRenderer as BlockRenderer,
  ValdevraSlot,
  type ValdevraSlotContext,
  type ValdevraThemeShellProps,
  type ValdevraThemeTemplateProps,
} from '@cmsvaldevra/sdk';
import { resolveSocialCustomizer } from './SocialPrimitives';
import { SocialApp } from './SocialApp';

function buildSlotContext(props: ValdevraThemeShellProps): ValdevraSlotContext {
  return {
    surface: 'frontend',
    pathname: props.pathname,
    entry: props.entry,
    themeId: props.theme.manifest.id,
    locale: props.locale,
    metadata: props.renderHeadMeta ? { meta: props.renderHeadMeta } : undefined,
  };
}

export function SocialNetworkShell(props: ValdevraThemeShellProps) {
  const slotCtx = buildSlotContext(props);
  return (
    <div data-valdevra-theme="valdevra-social-network" className="min-h-screen flex flex-col">
      <ValdevraSlot name="frontend.head" context={slotCtx} />
      <main className="flex-1 min-w-0">
        {props.children}
        <ValdevraSlot name="frontend.sidebar" context={slotCtx} />
      </main>
      <ValdevraSlot name="frontend.footer" context={slotCtx} />
    </div>
  );
}

export function SocialNetworkHome(props: ValdevraThemeTemplateProps) {
  const cfg = resolveSocialCustomizer(props.customizer);
  const slotCtx: ValdevraSlotContext = {
    surface: 'frontend',
    pathname: props.pathname,
    entry: props.entry,
    themeId: props.theme.manifest.id,
    locale: props.locale,
  };
  return (
    <>
      <ValdevraSlot name="frontend.beforeContent" context={slotCtx} />
      <SocialApp config={cfg} />
      <ValdevraSlot name="frontend.afterContent" context={slotCtx} />
    </>
  );
}

export function SocialNetworkSingle(props: ValdevraThemeTemplateProps) {
  const cfg = resolveSocialCustomizer(props.customizer);
  if (!props.entry) return <SocialApp config={cfg} />;
  return (
    <div className="mx-auto max-w-3xl px-6 py-12 space-y-6">
      <button
        type="button"
        onClick={() => props.onNavigate('/')}
        className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
      >
        Back to feed
      </button>
      <h1 className="text-3xl font-bold tracking-tight text-slate-900">{props.entry.title}</h1>
      <BlockRenderer
        blocks={props.entry.blocks}
        definitions={props.blocks}
        sanitizeHtml={props.sanitizeHtml}
        sanitizeUrl={props.sanitizeUrl}
      />
    </div>
  );
}

export function SocialNetworkPage(props: ValdevraThemeTemplateProps) {
  return <SocialNetworkSingle {...props} />;
}

export function SocialNetworkArchive(props: ValdevraThemeTemplateProps) {
  return <SocialNetworkHome {...props} />;
}

export function SocialNetworkSearch(props: ValdevraThemeTemplateProps) {
  return <SocialNetworkHome {...props} />;
}

export function SocialNetworkNotFound(props: ValdevraThemeTemplateProps) {
  return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center px-6 text-center space-y-4">
      <h1 className="text-2xl font-bold text-slate-900">Page not found</h1>
      <p className="text-sm text-slate-600">Return to the social stream to continue exploring.</p>
      <button
        type="button"
        onClick={() => props.onNavigate('/')}
        className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white cursor-pointer"
      >
        Return to Feed
      </button>
    </div>
  );
}
