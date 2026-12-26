import React from 'react';
import {
  ThemeBlockRenderer as BlockRenderer,
  ValdevraSlot,
  type ValdevraSlotContext,
  type ValdevraThemeShellProps,
  type ValdevraThemeTemplateProps,
} from '@cmsvaldevra/sdk';
import {
  EngineeringStudioApp,
  resolveEngThemeCustomizer,
} from './EngineeringStudioApp';
import { ProjectDashboardButton } from '../../shared/projectDashboard';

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

export function EngineeringStudioShell(props: ValdevraThemeShellProps) {
  const slotCtx = buildSlotContext(props);
  return (
    <div data-valdevra-theme="valdevra-ai-software-engineering-theme" className="min-h-screen flex flex-col">
      <ValdevraSlot name="frontend.head" context={slotCtx} />
      <main className="flex-1 min-w-0">
        {props.children}
        <ValdevraSlot name="frontend.sidebar" context={slotCtx} />
      </main>
      <ValdevraSlot name="frontend.footer" context={slotCtx} />
    </div>
  );
}

export function EngineeringStudioHome(props: ValdevraThemeTemplateProps) {
  const cfg = resolveEngThemeCustomizer(props.customizer);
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
      <EngineeringStudioApp config={cfg} />
      <ValdevraSlot name="frontend.afterContent" context={slotCtx} />
    </>
  );
}

export function EngineeringStudioSingle(props: ValdevraThemeTemplateProps) {
  const cfg = resolveEngThemeCustomizer(props.customizer);
  if (!props.entry) return <EngineeringStudioApp config={cfg} />;
  return (
    <div className="mx-auto max-w-3xl px-6 py-12 space-y-6">
      <button
        type="button"
        onClick={() => props.onNavigate('/')}
        className="text-xs font-medium text-indigo-600 hover:underline cursor-pointer"
      >
        Back to Engineering Studio
      </button>
      <h1 className="text-3xl font-semibold tracking-tight">{props.entry.title}</h1>
      <BlockRenderer
        blocks={props.entry.blocks}
        definitions={props.blocks}
        sanitizeHtml={props.sanitizeHtml}
        sanitizeUrl={props.sanitizeUrl}
      />
    </div>
  );
}

export function EngineeringStudioPage(props: ValdevraThemeTemplateProps) {
  return <EngineeringStudioSingle {...props} />;
}

export function EngineeringStudioArchive(props: ValdevraThemeTemplateProps) {
  return <EngineeringStudioHome {...props} />;
}

export function EngineeringStudioSearch(props: ValdevraThemeTemplateProps) {
  return <EngineeringStudioHome {...props} />;
}

export function EngineeringStudioNotFound(props: ValdevraThemeTemplateProps) {
  return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center px-6 text-center space-y-4">
      <h1 className="text-2xl font-semibold">Studio Route Not Found</h1>
      <p className="text-sm text-slate-600">Return to the project engineering workspace.</p>
      <div className="flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          onClick={() => props.onNavigate('/')}
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white cursor-pointer"
        >
          Return to Studio
        </button>
        <ProjectDashboardButton compact forceVisible />
      </div>
    </div>
  );
}
