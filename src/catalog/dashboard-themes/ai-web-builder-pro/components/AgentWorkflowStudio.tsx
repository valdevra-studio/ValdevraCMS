import React from 'react';
import { ArrowRight, Bot, Boxes, Cpu, Network, Package, Puzzle, Sparkles } from '@/src/valdevra/iconsReact';
import { useValdevraRouter } from '@/src/core/navigation';
import { cmsRoutes, resolveProjectPluginRoute } from '@/src/core/routes';
import { useValdevraStore } from '@/src/core/store';

export function AgentWorkflowStudio() {
  const router = useValdevraRouter();
  const { snapshot } = useValdevraStore();
  if (!snapshot) return null;

  const enabled = new Set(snapshot.enabledPlugins);

  const integrations = [
    {
      id: 'valdevra-web-ai',
      title: 'Valdevra Web AI Engine',
      description:
        'CPU-first local model runtime, sessions, evaluation runner, training plans, and knowledge store.',
      route: '/admin/web-ai',
      icon: Sparkles,
      accent: '#06b6d4',
      kind: 'Master Plugin',
    },
    {
      id: 'valdevra-ai-agent-development-platform',
      title: 'AI Agent Development Platform',
      description: 'Agent orchestration, prompt policies, tool bindings, and runtime evaluation.',
      route: '/admin/ai-platform',
      icon: Bot,
      accent: '#8b5cf6',
      kind: 'Master Agent Engine',
    },
    {
      id: 'valdevra-ai-software-engineering',
      title: 'AI Software Engineering',
      description: 'Architecture planning, engineering workflows, and plugin composition automation.',
      route: '/admin/ai-engineering',
      icon: Network,
      accent: '#10b981',
      kind: 'Master Engineering Engine',
    },
    {
      id: 'valdevra-packages-registry',
      title: 'Three-Level Package Registry',
      description: 'Global Valdevra Registry, Master Plugin Registry, and isolated Project Registry.',
      route: '/admin/packages-registry',
      icon: Package,
      accent: '#f59e0b',
      kind: 'Registry Engine',
    },
    {
      id: 'valdevra-ai-software-engineering-builder',
      title: 'AI Software Engineering Builder',
      description: 'Factory builder designing, validating, and releasing contracts, sub-plugins, and studio themes.',
      route: '/admin/ai-engineering-builder',
      icon: Boxes,
      accent: '#38bdf8',
      kind: 'Master Factory Builder',
    },
  ];

  const activeCount = integrations.filter((item) => enabled.has(item.id)).length;

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--awbp-accent-2, #8b5cf6)' }}>
            Connected Ecosystem · {activeCount}/{integrations.length} Master Engines Active
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight" style={{ color: 'var(--dash-text)' }}>
            Agent & Workflow Studio
          </h1>
          <p className="mt-1 text-sm" style={{ color: 'var(--dash-text-muted)' }}>
            Launches existing Valdevra Master Plugins through their public routes while keeping every plugin independent.
          </p>
        </div>
        <button
          type="button"
          onClick={() => router.push('/admin/workspace')}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border px-3.5 text-xs font-semibold whitespace-nowrap cursor-pointer"
          style={{ borderColor: 'var(--dash-border-strong)', color: 'var(--dash-text)' }}
        >
          Back to Workspace
        </button>
      </header>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {integrations.map((item) => {
          const Icon = item.icon;
          const isActive = enabled.has(item.id);
          const resolvedRoute = resolveProjectPluginRoute(
            snapshot.adminRoutes,
            snapshot.activeProjectContextId,
            item.id,
            item.route
          );
          return (
            <div
              key={item.id}
              className="flex flex-col justify-between rounded-xl border p-5 space-y-4"
              style={{ backgroundColor: 'var(--dash-surface)', borderColor: 'var(--dash-border)' }}
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="inline-flex h-10 w-10 items-center justify-center rounded-lg border"
                    style={{
                      backgroundColor: `${item.accent}1f`,
                      borderColor: `${item.accent}40`,
                      color: item.accent,
                    }}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span
                    className="rounded px-2 py-0.5 font-mono text-[10px] font-semibold uppercase"
                    style={{
                      backgroundColor: isActive ? 'rgba(16, 185, 129, 0.14)' : 'var(--dash-surface-muted)',
                      color: isActive ? 'var(--awbp-emerald-text, #34d399)' : 'var(--dash-text-muted)',
                    }}
                  >
                    {isActive ? 'Active' : 'Inactive'}
                  </span>
                </div>
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-wider" style={{ color: 'var(--dash-text-muted)' }}>
                    {item.kind} · {item.id}
                  </p>
                  <h2 className="mt-1 text-base font-bold" style={{ color: 'var(--dash-text)' }}>
                    {item.title}
                  </h2>
                </div>
                <p className="text-xs leading-relaxed" style={{ color: 'var(--dash-text-muted)' }}>
                  {item.description}
                </p>
              </div>
              <div className="flex items-center justify-between gap-2 pt-3 border-t" style={{ borderColor: 'var(--dash-border)' }}>
                <span className="font-mono text-[11px]" style={{ color: 'var(--dash-text-muted)' }}>
                  {isActive ? resolvedRoute : 'Catalog install required'}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    router.push(
                      isActive
                        ? resolvedRoute
                        : `${cmsRoutes.catalog('plugins')}?q=${encodeURIComponent(item.title.split(' ')[0])}`
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap cursor-pointer"
                  style={
                    isActive
                      ? {
                          backgroundColor:
                            item.accent === '#06b6d4'
                              ? '#0e7490'
                              : item.accent === '#10b981'
                                ? '#047857'
                                : item.accent === '#f59e0b'
                                  ? '#b45309'
                                  : item.accent === '#38bdf8'
                                    ? '#0369a1'
                                    : '#6d28d9',
                          color: '#ffffff',
                        }
                      : {
                          border: '1px solid var(--dash-border-strong)',
                          color: 'var(--dash-text)',
                        }
                  }
                >
                  {isActive ? (
                    <>
                      Launch
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </>
                  ) : (
                    <>
                      <Puzzle className="h-3.5 w-3.5" aria-hidden="true" />
                      Open Catalog
                    </>
                  )}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <div
        className="rounded-xl border p-4 flex flex-wrap items-center justify-between gap-3 text-xs"
        style={{ backgroundColor: 'var(--dash-surface-muted)', borderColor: 'var(--dash-border)' }}
      >
        <span className="flex items-center gap-2" style={{ color: 'var(--dash-text-muted)' }}>
          <Cpu className="h-4 w-4 shrink-0" style={{ color: 'var(--dash-accent)' }} aria-hidden="true" />
          All agent, workflow, and package operations execute inside their owning independent plugins. AI Web Builder Pro supplies presentation only.
        </span>
        <button
          type="button"
          onClick={() => router.push('/admin/ai-builder')}
          className="font-semibold hover:underline cursor-pointer"
          style={{ color: 'var(--awbp-cyan-text, var(--dash-accent))' }}
        >
          Open AI Builder
        </button>
      </div>
    </div>
  );
}
