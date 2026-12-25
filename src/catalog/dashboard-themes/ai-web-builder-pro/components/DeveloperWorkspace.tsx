import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Bot,
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  FolderOpen,
  FolderTree,
  GitBranch,
  Layers,
  Lock,
  Monitor,
  Network,
  Plus,
  Search,
  Settings,
  Sparkles,
  Terminal,
  Webhook,
  type LucideIcon,
} from '@/src/valdevra/iconsReact';
import { buildProjectPublicUrl } from '@valdevra-cms/projects';
import { useValdevraRouter } from '@/src/core/navigation';
import { cmsRoutes, resolveProjectPreviewHref } from '@/src/core/routes';
import { useValdevraStore } from '@/src/core/store';
import {
  DEVELOPER_WORKSPACE_TOOLS,
  type DeveloperToolCategory,
  type DeveloperToolDefinition,
} from '../catalog';
import {
  STUDIO_CONSOLE_COMMANDS,
  buildProjectConfigFiles,
  runStudioConsoleCommand,
  type LiveProjectConfigFile,
  type StudioConsoleState,
} from '../studioConsole';

function downloadConfigFile(filename: string, code: string) {
  if (typeof window === 'undefined') return;
  const safeBase = filename.replace(/[^a-zA-Z0-9._-]/g, '_') || 'config.txt';
  const blob = new Blob([code], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeBase;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const TOOL_ICON_MAP: Record<DeveloperToolDefinition['iconName'], LucideIcon> = {
  Layers,
  Bot,
  Network,
  Code2,
  FileCode2,
  FolderTree,
  Monitor,
  Terminal,
  Webhook,
  GitBranch,
  Settings,
};

export interface ProjectCardProps {
  id: string;
  name: string;
  url: string;
  status: string;
  entriesCount: number;
  pluginsCount: number;
  isRoot?: boolean;
  selected?: boolean;
  onSelect: () => void;
  onOpen: () => void;
}

export function ProjectCard({
  name,
  url,
  status,
  entriesCount,
  pluginsCount,
  isRoot,
  selected,
  onSelect,
  onOpen,
}: ProjectCardProps) {
  return (
    <div
      className="rounded-xl border p-4 transition-colors"
      style={{
        backgroundColor: 'var(--dash-surface)',
        borderColor: selected ? 'var(--dash-accent)' : 'var(--dash-border)',
      }}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <button
            type="button"
            onClick={onSelect}
            className="block truncate text-left text-sm font-semibold hover:underline cursor-pointer"
            style={{ color: 'var(--dash-text)' }}
          >
            {name}
          </button>
          <p className="mt-0.5 truncate font-mono text-[11px]" style={{ color: 'var(--dash-text-muted)' }}>
            {url}
          </p>
        </div>
        <span
          className="shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase"
          style={{
            backgroundColor: isRoot ? 'rgba(16, 185, 129, 0.14)' : 'var(--dash-surface-muted)',
            color: isRoot ? 'var(--awbp-emerald-text, #34d399)' : 'var(--dash-text-muted)',
          }}
        >
          {isRoot ? 'Root' : status}
        </span>
      </div>
      <div className="mt-3 flex items-center justify-between gap-2 pt-3 border-t" style={{ borderColor: 'var(--dash-border)' }}>
        <div className="flex items-center gap-3 font-mono text-[11px] tabular-nums" style={{ color: 'var(--dash-text-muted)' }}>
          <span>{entriesCount} entries</span>
          <span>{pluginsCount} plugins</span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onSelect}
            className="rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer"
            style={{
              borderColor: selected ? 'var(--awbp-cyan-text, var(--dash-accent))' : 'var(--dash-border-strong)',
              color: selected ? 'var(--awbp-cyan-text, var(--dash-accent))' : 'var(--dash-text)',
            }}
          >
            {selected ? 'Selected' : 'Select'}
          </button>
          <button
            type="button"
            onClick={onOpen}
            className="rounded-md px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap cursor-pointer"
            style={{
              backgroundColor: 'var(--dash-accent)',
              color: 'var(--dash-accent-text)',
            }}
          >
            Open
          </button>
        </div>
      </div>
    </div>
  );
}

export interface ProjectSelectorProps {
  projects: Array<{ id: string; name: string; isRootProject?: boolean }>;
  selectedProjectId: string | null;
  onChange: (projectId: string | null) => void;
}

export function ProjectSelector({ projects, selectedProjectId, onChange }: ProjectSelectorProps) {
  return (
    <label className="flex items-center gap-2 min-w-0">
      <span className="text-xs font-medium whitespace-nowrap hidden sm:inline" style={{ color: 'var(--dash-text-muted)' }}>
        Active Project
      </span>
      <select
        aria-label="Select workspace project"
        value={selectedProjectId ?? ''}
        onChange={(e) => onChange(e.target.value || null)}
        className="h-9 min-w-[160px] max-w-[240px] rounded-lg border px-2.5 text-xs font-medium focus:outline-none"
        style={{
          backgroundColor: 'var(--dash-surface-muted)',
          borderColor: 'var(--dash-border-strong)',
          color: 'var(--dash-text)',
        }}
      >
        <option value="">No project selected</option>
        {projects.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
            {p.isRootProject ? ' (Root)' : ''}
          </option>
        ))}
      </select>
    </label>
  );
}

export interface DeveloperToolCardProps {
  tool: DeveloperToolDefinition;
  active?: boolean;
  disabled?: boolean;
  disabledReason?: string;
  onClick: () => void;
}

export function DeveloperToolCard({ tool, active, disabled, disabledReason, onClick }: DeveloperToolCardProps) {
  const Icon = TOOL_ICON_MAP[tool.iconName];
  return (
    <button
      type="button"
      disabled={disabled}
      title={disabled ? disabledReason : tool.shortDesc}
      aria-disabled={disabled}
      onClick={onClick}
      className={`awbp-card group flex h-full w-full flex-col justify-between rounded-xl border p-3.5 sm:p-4 text-left transition-colors ${
        disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer hover:brightness-105'
      }`}
      style={{
        backgroundColor: active ? 'var(--dash-surface-hover)' : 'var(--dash-surface)',
        borderColor: active ? tool.accentHex : 'var(--dash-border)',
      }}
    >
      <div>
        <div className="flex items-start justify-between gap-2">
          <span
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border"
            style={{
              backgroundColor: `${tool.accentHex}1f`,
              borderColor: `${tool.accentHex}40`,
              color: tool.accentHex,
            }}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
          </span>
          {disabled ? (
            <Lock className="h-3.5 w-3.5 shrink-0 mt-1" style={{ color: 'var(--dash-text-muted)' }} aria-hidden="true" />
          ) : (
            <ArrowRight
              className="h-3.5 w-3.5 shrink-0 mt-1 opacity-0 transition-opacity group-hover:opacity-80"
              style={{ color: 'var(--dash-text-muted)' }}
              aria-hidden="true"
            />
          )}
        </div>
        <h3 className="mt-3 text-sm font-semibold leading-snug" style={{ color: 'var(--dash-text)' }}>
          {tool.name}
        </h3>
        <p className="mt-1 text-xs leading-relaxed line-clamp-2" style={{ color: 'var(--dash-text-muted)' }}>
          {disabled && disabledReason ? disabledReason : tool.shortDesc}
        </p>
      </div>
      <div className="mt-3 pt-2.5 border-t flex items-center justify-between gap-2" style={{ borderColor: 'var(--dash-border)' }}>
        <span className="font-mono text-[10px] uppercase tracking-wider truncate" style={{ color: 'var(--dash-text-muted)' }}>
          {tool.category}
        </span>
        {tool.requiresProject ? (
          <span
            className="font-mono text-[10px] shrink-0"
            style={{ color: disabled ? 'var(--awbp-amber-text, #f59e0b)' : 'var(--awbp-emerald-text, #34d399)' }}
          >
            {disabled ? 'Project req.' : 'Scoped'}
          </span>
        ) : (
          <span className="font-mono text-[10px] shrink-0" style={{ color: 'var(--dash-text-muted)' }}>
            Studio
          </span>
        )}
      </div>
    </button>
  );
}

export interface ToolCategoryProps {
  title: string;
  count: number;
  children: React.ReactNode;
}

export function ToolCategory({ title, count, children }: ToolCategoryProps) {
  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--dash-text-muted)' }}>
          {title}
        </h2>
        <span className="font-mono text-[11px] tabular-nums" style={{ color: 'var(--dash-text-muted)' }}>
          {count}
        </span>
      </div>
      <div className={count === 2 ? 'grid grid-cols-2 gap-3' : 'grid grid-cols-2 gap-3 lg:grid-cols-3'}>
        {children}
      </div>
    </section>
  );
}

export function AgentBuilderCard({ installed, onOpen }: { installed: boolean; onOpen: () => void }) {
  return (
    <div
      className="rounded-xl border p-4 flex flex-col justify-between gap-3"
      style={{ backgroundColor: 'var(--dash-surface)', borderColor: 'var(--dash-border)' }}
    >
      <div>
        <div className="flex items-center gap-2">
          <Bot className="h-4 w-4" style={{ color: 'var(--awbp-accent-2, #8b5cf6)' }} aria-hidden="true" />
          <h3 className="text-sm font-semibold" style={{ color: 'var(--dash-text)' }}>Agent Builder</h3>
        </div>
        <p className="mt-1.5 text-xs leading-relaxed" style={{ color: 'var(--dash-text-muted)' }}>
          {installed
            ? 'Connected to the installed Valdevra AI Agent Platform plugin.'
            : 'Requires activating valdevra-ai-agent-development-platform from the Plugin Catalog.'}
        </p>
      </div>
      <button
        type="button"
        onClick={onOpen}
        className="inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold whitespace-nowrap cursor-pointer"
        style={{ borderColor: 'var(--dash-border-strong)', color: 'var(--dash-text)' }}
      >
        {installed ? 'Open Agent Studio' : 'Browse Catalog'}
        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}

export function WorkflowBuilderCard({ installed, onOpen }: { installed: boolean; onOpen: () => void }) {
  return (
    <div
      className="rounded-xl border p-4 flex flex-col justify-between gap-3"
      style={{ backgroundColor: 'var(--dash-surface)', borderColor: 'var(--dash-border)' }}
    >
      <div>
        <div className="flex items-center gap-2">
          <Network className="h-4 w-4" style={{ color: '#10b981' }} aria-hidden="true" />
          <h3 className="text-sm font-semibold" style={{ color: 'var(--dash-text)' }}>Workflow Builder</h3>
        </div>
        <p className="mt-1.5 text-xs leading-relaxed" style={{ color: 'var(--dash-text-muted)' }}>
          {installed
            ? 'Reuses active Valdevra engineering automation workflows without duplicating engines.'
            : 'Activate valdevra-ai-software-engineering to run automated build workflows.'}
        </p>
      </div>
      <button
        type="button"
        onClick={onOpen}
        className="inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold whitespace-nowrap cursor-pointer"
        style={{ borderColor: 'var(--dash-border-strong)', color: 'var(--dash-text)' }}
      >
        {installed ? 'Open Workflows' : 'View Plugins'}
        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}

export function SDKCard({ apiVersion, onOpen }: { apiVersion: string; onOpen: () => void }) {
  return (
    <div
      className="rounded-xl border p-4 flex flex-col justify-between gap-3"
      style={{ backgroundColor: 'var(--dash-surface)', borderColor: 'var(--dash-border)' }}
    >
      <div>
        <div className="flex items-center gap-2">
          <Code2 className="h-4 w-4" style={{ color: 'var(--awbp-cyan-text, var(--dash-accent))' }} aria-hidden="true" />
          <h3 className="text-sm font-semibold" style={{ color: 'var(--dash-text)' }}>Valdevra SDK</h3>
        </div>
        <p className="mt-1.5 text-xs leading-relaxed" style={{ color: 'var(--dash-text-muted)' }}>
          Public API version <span className="font-mono">v{apiVersion}</span> · contracts, theme hooks, and manifest validator.
        </p>
      </div>
      <button
        type="button"
        onClick={onOpen}
        className="inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold whitespace-nowrap cursor-pointer"
        style={{ borderColor: 'var(--dash-border-strong)', color: 'var(--dash-text)' }}
      >
        Open SDK Explorer
        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}

export function CodeEditorPanel({
  projectName,
  files = [],
  onOpen,
}: {
  projectName: string | null;
  files?: LiveProjectConfigFile[];
  onOpen: () => void;
}) {
  const [tabIdx, setTabIdx] = useState(0);
  const [copied, setCopied] = useState(false);
  const safeIdx = tabIdx < files.length ? tabIdx : 0;
  const activeFile = files[safeIdx];

  const handleCopy = async () => {
    if (!activeFile) return;
    try {
      await navigator.clipboard.writeText(activeFile.code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      className="awbp-card flex flex-col justify-between rounded-xl border p-4 space-y-3"
      style={{ backgroundColor: 'var(--dash-surface)', borderColor: 'var(--dash-border)' }}
    >
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <FileCode2 className="h-4 w-4 shrink-0" style={{ color: 'var(--awbp-cyan-text, var(--dash-accent))' }} aria-hidden="true" />
            <h3 className="text-sm font-semibold truncate" style={{ color: 'var(--dash-text)' }}>
              Code Editor
            </h3>
          </div>
          <span className="font-mono text-[10px] shrink-0" style={{ color: 'var(--dash-text-muted)' }}>
            {projectName ? `${projectName} · read-only` : 'Unscoped'}
          </span>
        </div>

        <div
          className="overflow-hidden rounded-lg border"
          style={{
            backgroundColor: 'var(--awbp-code-bg, #0b1221)',
            borderColor: 'var(--awbp-code-border, #1e2d4a)',
          }}
        >
          {files.length > 0 ? (
            <div
              className="valdevra-scroll-strip flex items-center justify-between gap-2 border-b px-2 pt-1.5"
              style={{ borderColor: 'var(--awbp-code-border, #1e2d4a)', backgroundColor: 'rgba(15, 23, 42, 0.94)' }}
            >
              <div className="flex items-center gap-1 min-w-0">
                {files.map((file, idx) => {
                  const selected = idx === safeIdx;
                  return (
                    <button
                      key={file.filename}
                      type="button"
                      onClick={() => {
                        setTabIdx(idx);
                        setCopied(false);
                      }}
                      className="rounded-t-md border border-b-0 px-2.5 py-1 font-mono text-[11px] whitespace-nowrap cursor-pointer"
                      style={{
                        backgroundColor: selected ? 'var(--awbp-code-bg, #0b1221)' : 'transparent',
                        borderColor: selected ? 'var(--awbp-code-border, #1e2d4a)' : 'transparent',
                        color: selected ? '#22d3ee' : 'var(--awbp-code-muted, #94a3b8)',
                      }}
                    >
                      {file.filename}
                    </button>
                  );
                })}
              </div>
              {activeFile ? (
                <div className="flex items-center gap-1.5 pb-1 shrink-0">
                  <button
                    type="button"
                    aria-label={`Download ${activeFile.filename}`}
                    onClick={() => downloadConfigFile(activeFile.filename, activeFile.code)}
                    className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] hover:brightness-125 cursor-pointer"
                    style={{ color: 'var(--awbp-code-muted, #cbd5e1)' }}
                  >
                    <Download className="h-3 w-3" aria-hidden="true" />
                    <span className="hidden sm:inline">Save</span>
                  </button>
                  <button
                    type="button"
                    aria-label={`Copy ${activeFile.filename}`}
                    onClick={() => void handleCopy()}
                    className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] hover:brightness-125 cursor-pointer"
                    style={{ color: '#22d3ee' }}
                  >
                    {copied ? <Check className="h-3 w-3" aria-hidden="true" /> : <Copy className="h-3 w-3" aria-hidden="true" />}
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                </div>
              ) : null}
            </div>
          ) : null}
          <pre
            className="max-h-56 overflow-auto p-3 font-mono text-[11px] leading-relaxed"
            style={{ color: 'var(--awbp-code-text, #cbd5e1)' }}
          >
            {activeFile
              ? activeFile.code
              : '// Select a project above to inspect project.json, theme.config.ts, and routes.json.'}
          </pre>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px]" style={{ color: 'var(--dash-text-muted)' }}>
          Live project snapshot · secrets excluded
        </span>
        <button
          type="button"
          disabled={!projectName}
          onClick={onOpen}
          className="rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
          style={{ borderColor: 'var(--dash-border-strong)', color: 'var(--dash-text)' }}
        >
          Open Content Studio
        </button>
      </div>
    </div>
  );
}

export function FileExplorerPanel({
  items,
  projectName,
  onOpenMedia,
}: {
  items: Array<{ label: string; count: number }>;
  projectName: string | null;
  onOpenMedia: () => void;
}) {
  return (
    <div
      className="rounded-xl border p-4 space-y-3"
      style={{ backgroundColor: 'var(--dash-surface)', borderColor: 'var(--dash-border)' }}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <FolderTree className="h-4 w-4" style={{ color: '#f59e0b' }} aria-hidden="true" />
          <h3 className="text-sm font-semibold" style={{ color: 'var(--dash-text)' }}>File Explorer</h3>
        </div>
        <button
          type="button"
          disabled={!projectName}
          onClick={onOpenMedia}
          className="text-xs font-medium disabled:opacity-50 hover:underline cursor-pointer disabled:cursor-not-allowed"
          style={{ color: 'var(--awbp-cyan-text, var(--dash-accent))' }}
        >
          Browse
        </button>
      </div>
      {projectName ? (
        <ul className="divide-y text-xs" style={{ borderColor: 'var(--dash-border)' }}>
          {items.map((item) => (
            <li key={item.label} className="flex items-center justify-between py-2" style={{ borderColor: 'var(--dash-border)' }}>
              <span className="flex items-center gap-2" style={{ color: 'var(--dash-text)' }}>
                <FolderOpen className="h-3.5 w-3.5 opacity-70" aria-hidden="true" />
                {item.label}
              </span>
              <span className="font-mono text-[11px] tabular-nums" style={{ color: 'var(--dash-text-muted)' }}>
                {item.count}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs" style={{ color: 'var(--dash-text-muted)' }}>
          Select a project to browse isolated entries, media assets, and navigation menus.
        </p>
      )}
    </div>
  );
}

export function TerminalPanel({
  diagnosticsCount,
  collisionsCount,
  consoleState,
  onOpenHealth,
}: {
  diagnosticsCount: number;
  collisionsCount: number;
  consoleState: StudioConsoleState;
  onOpenHealth: () => void;
}) {
  const [command, setCommand] = useState('');
  const [history, setHistory] = useState<Array<{ id: string; command: string; lines: string[]; tone: string }>>(() => [
    {
      id: 'init',
      command: 'status',
      tone: 'default',
      lines: [
        `diagnostics.recorded: ${diagnosticsCount} · route.collisions: ${collisionsCount}`,
        'Type "help" for read-only Studio inspection commands (no remote shell execution).',
      ],
    },
  ]);
  const [cmdHistory, setCmdHistory] = useState<string[]>([]);
  const [histCursor, setHistCursor] = useState<number>(-1);

  const execute = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) return;
    const result = runStudioConsoleCommand(trimmed, consoleState);
    if (result.tone === 'clear') {
      setHistory([]);
    } else {
      setHistory((prev) => [
        ...prev.slice(-14),
        { id: `${Date.now()}-${prev.length}`, command: result.command, lines: result.lines, tone: result.tone },
      ]);
    }
    setCmdHistory((prev) => [trimmed, ...prev.slice(0, 19)]);
    setHistCursor(-1);
    setCommand('');
  };

  return (
    <div
      className="awbp-card flex flex-col justify-between rounded-xl border p-4 space-y-3"
      style={{ backgroundColor: 'var(--dash-surface)', borderColor: 'var(--dash-border)' }}
    >
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Terminal className="h-4 w-4" style={{ color: '#94a3b8' }} aria-hidden="true" />
            <h3 className="text-sm font-semibold" style={{ color: 'var(--dash-text)' }}>Studio Console</h3>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden sm:inline font-mono text-[10px]" style={{ color: 'var(--dash-text-muted)' }}>
              Read-only local inspector
            </span>
            <button
              type="button"
              onClick={onOpenHealth}
              className="text-xs font-medium hover:underline cursor-pointer"
              style={{ color: 'var(--awbp-cyan-text, var(--dash-accent))' }}
            >
              Full Log
            </button>
          </div>
        </div>

        <div
          className="rounded-lg border overflow-hidden"
          style={{
            backgroundColor: 'var(--awbp-code-bg, #0b1221)',
            borderColor: 'var(--awbp-code-border, #1e2d4a)',
          }}
        >
          <div className="max-h-48 overflow-y-auto p-3 space-y-2 font-mono text-[11px] tabular-nums">
            {history.length === 0 ? (
              <p style={{ color: 'var(--awbp-code-muted, #94a3b8)' }}>
                Console cleared. Run &ldquo;help&rdquo; or &ldquo;status&rdquo;.
              </p>
            ) : (
              history.map((entry) => (
                <div key={entry.id} className="space-y-0.5">
                  <p style={{ color: '#22d3ee' }}>$ {entry.command}</p>
                  {entry.lines.map((line, i) => (
                    <p
                      key={i}
                      className="whitespace-pre-wrap break-words"
                      style={{
                        color:
                          entry.tone === 'error'
                            ? '#fca5a5'
                            : entry.tone === 'warn'
                              ? '#fcd34d'
                              : entry.tone === 'info'
                                ? '#a5f3fc'
                                : 'var(--awbp-code-text, #cbd5e1)',
                      }}
                    >
                      {line}
                    </p>
                  ))}
                </div>
              ))
            )}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              execute(command);
            }}
            className="flex items-center gap-2 border-t px-3 py-2"
            style={{ borderColor: 'var(--awbp-code-border, #1e2d4a)' }}
          >
            <span className="font-mono text-xs shrink-0" style={{ color: '#22d3ee' }}>$</span>
            <input
              type="text"
              aria-label="Studio console command"
              value={command}
              onChange={(e) => setCommand(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowUp' && cmdHistory.length > 0) {
                  e.preventDefault();
                  const next = Math.min(histCursor + 1, cmdHistory.length - 1);
                  setHistCursor(next);
                  setCommand(cmdHistory[next] ?? '');
                } else if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  const next = histCursor - 1;
                  if (next < 0) {
                    setHistCursor(-1);
                    setCommand('');
                  } else {
                    setHistCursor(next);
                    setCommand(cmdHistory[next] ?? '');
                  }
                }
              }}
              placeholder="status, projects, plugins, themes, diagnostics, clear..."
              className="flex-1 bg-transparent font-mono text-[11px] focus:outline-none placeholder:opacity-60"
              style={{ color: 'var(--awbp-code-text, #e2e8f0)' }}
            />
            <button
              type="submit"
              className="rounded px-2 py-0.5 font-mono text-[10px] font-semibold cursor-pointer"
              style={{ backgroundColor: 'rgba(6, 182, 212, 0.18)', color: '#22d3ee' }}
            >
              Run
            </button>
          </form>
        </div>
      </div>

      <div className="valdevra-scroll-strip flex items-center gap-1.5">
        {STUDIO_CONSOLE_COMMANDS.filter((c) => c !== 'help').map((cmd) => (
          <button
            key={cmd}
            type="button"
            onClick={() => execute(cmd)}
            className="rounded border px-2 py-0.5 font-mono text-[10px] whitespace-nowrap shrink-0 cursor-pointer hover:brightness-110"
            style={{
              backgroundColor: 'var(--dash-surface-muted)',
              borderColor: 'var(--dash-border)',
              color: 'var(--dash-text-muted)',
            }}
          >
            {cmd}
          </button>
        ))}
      </div>
    </div>
  );
}

export function GitControlPanel({
  deploymentsCount,
  projectName,
  onOpenDeployments,
}: {
  deploymentsCount: number;
  projectName: string | null;
  onOpenDeployments: () => void;
}) {
  return (
    <div
      className="rounded-xl border p-4 space-y-2.5"
      style={{ backgroundColor: 'var(--dash-surface)', borderColor: 'var(--dash-border)' }}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <GitBranch className="h-4 w-4" style={{ color: '#f59e0b' }} aria-hidden="true" />
          <h3 className="text-sm font-semibold" style={{ color: 'var(--dash-text)' }}>Git & Releases</h3>
        </div>
        <span className="font-mono text-[11px] tabular-nums" style={{ color: 'var(--dash-text-muted)' }}>
          {projectName ? `${deploymentsCount} releases` : 'Unscoped'}
        </span>
      </div>
      <p className="text-xs" style={{ color: 'var(--dash-text-muted)' }}>
        {projectName
          ? 'Review recorded project releases and rollbacks. Direct Git push requires connecting a repository provider.'
          : 'Select a project to view its release history.'}
      </p>
      <button
        type="button"
        disabled={!projectName}
        onClick={onOpenDeployments}
        className="rounded-lg border px-3 py-1.5 text-xs font-medium disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
        style={{ borderColor: 'var(--dash-border-strong)', color: 'var(--dash-text)' }}
      >
        Open Deployments
      </button>
    </div>
  );
}

export function APIManagerPanel({
  activeKeysCount,
  projectName,
  onOpenApis,
}: {
  activeKeysCount: number;
  projectName: string | null;
  onOpenApis: () => void;
}) {
  return (
    <div
      className="rounded-xl border p-4 space-y-2.5"
      style={{ backgroundColor: 'var(--dash-surface)', borderColor: 'var(--dash-border)' }}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Webhook className="h-4 w-4" style={{ color: 'var(--awbp-accent-2, #8b5cf6)' }} aria-hidden="true" />
          <h3 className="text-sm font-semibold" style={{ color: 'var(--dash-text)' }}>API Manager</h3>
        </div>
        <span className="font-mono text-[11px] tabular-nums" style={{ color: 'var(--dash-text-muted)' }}>
          {projectName ? `${activeKeysCount} active keys` : 'Unscoped'}
        </span>
      </div>
      <p className="text-xs" style={{ color: 'var(--dash-text-muted)' }}>
        Manage scoped project keys and SDK endpoints without exposing secrets in theme settings.
      </p>
      <button
        type="button"
        disabled={!projectName}
        onClick={onOpenApis}
        className="rounded-lg border px-3 py-1.5 text-xs font-medium disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
        style={{ borderColor: 'var(--dash-border-strong)', color: 'var(--dash-text)' }}
      >
        Manage Project APIs
      </button>
    </div>
  );
}

export function SettingsCard({
  themeName,
  onOpenThemeSettings,
}: {
  themeName: string;
  onOpenThemeSettings: () => void;
}) {
  return (
    <div
      className="rounded-xl border p-4 space-y-2.5"
      style={{ backgroundColor: 'var(--dash-surface)', borderColor: 'var(--dash-border)' }}
    >
      <div className="flex items-center gap-2">
        <Settings className="h-4 w-4" style={{ color: 'var(--awbp-cyan-text, var(--dash-accent))' }} aria-hidden="true" />
        <h3 className="text-sm font-semibold" style={{ color: 'var(--dash-text)' }}>Settings & AI</h3>
      </div>
      <p className="text-xs" style={{ color: 'var(--dash-text-muted)' }}>
        Active administration theme: <span style={{ color: 'var(--dash-text)' }}>{themeName}</span>. Adjust colors, density, sidebar width, and appearance overrides.
      </p>
      <button
        type="button"
        onClick={onOpenThemeSettings}
        className="rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer"
        style={{ borderColor: 'var(--dash-border-strong)', color: 'var(--dash-text)' }}
      >
        Customize Theme
      </button>
    </div>
  );
}

export function DeveloperWorkspace() {
  const router = useValdevraRouter();
  const { kernel, snapshot } = useValdevraStore();
  const projects = useMemo(() => snapshot?.projects ?? [], [snapshot?.projects]);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(() => {
    if (!snapshot) return null;
    return snapshot.activeProjectContextId ?? snapshot.rootProjectId ?? projects[0]?.id ?? null;
  });
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<DeveloperToolCategory | 'All'>('All');

  const groupedTools = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = DEVELOPER_WORKSPACE_TOOLS.filter((tool) => {
      if (categoryFilter !== 'All' && tool.category !== categoryFilter) return false;
      if (!q) return true;
      return tool.name.toLowerCase().includes(q) || tool.shortDesc.toLowerCase().includes(q);
    });
    const map = new Map<DeveloperToolCategory, DeveloperToolDefinition[]>();
    for (const tool of filtered) {
      const list = map.get(tool.category) ?? [];
      list.push(tool);
      map.set(tool.category, list);
    }
    return Array.from(map.entries());
  }, [categoryFilter, search]);

  if (!kernel || !snapshot) return null;

  const selectedProject = selectedProjectId
    ? projects.find((p) => p.id === selectedProjectId) ?? null
    : null;
  const bucket = selectedProject ? snapshot.projectData?.[selectedProject.id] : undefined;
  const primaryRootDomain = snapshot.primaryRootDomain ?? 'domain.com';
  const enabledPlugins = new Set(snapshot.enabledPlugins);

  const categories: Array<DeveloperToolCategory | 'All'> = [
    'All',
    'Workspace',
    'AI & Automation',
    'Engineering',
    'Operations',
  ];

  const activeKeysCount = selectedProject
    ? (snapshot.projectApiKeys?.[selectedProject.id] ?? []).filter((k) => !k.revokedAt).length
    : 0;
  const deploymentsCount = selectedProject
    ? (snapshot.projectDeployments?.[selectedProject.id] ?? []).length
    : 0;

  return (
    <div className="space-y-6">
      {/* Compact Header matching Reference A */}
      <header className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight" style={{ color: 'var(--dash-text)' }}>
            Developer Workspace
          </h1>
          <p className="mt-1 text-sm" style={{ color: 'var(--dash-text-muted)' }}>
            Modular Studio tools scoped cleanly to your active Valdevra project.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full lg:w-auto">
          <div className="w-full sm:w-auto [&>label]:w-full [&_select]:w-full [&_select]:max-w-none sm:[&_select]:max-w-[240px]">
            <ProjectSelector
              projects={projects}
              selectedProjectId={selectedProject?.id ?? null}
              onChange={setSelectedProjectId}
            />
          </div>
          <div className="grid grid-cols-2 sm:flex items-center gap-2">
            <button
              type="button"
              onClick={() => router.push('/admin/ai-builder')}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold whitespace-nowrap cursor-pointer"
              style={{ backgroundColor: 'var(--dash-accent)', color: 'var(--dash-accent-text)' }}
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Open AI Builder
            </button>
            <button
              type="button"
              onClick={() => router.push(cmsRoutes.projectNew())}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border px-3 text-xs font-semibold whitespace-nowrap cursor-pointer"
              style={{
                backgroundColor: 'var(--dash-surface)',
                borderColor: 'var(--dash-border-strong)',
                color: 'var(--dash-text)',
              }}
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              New Project
            </button>
          </div>
        </div>
      </header>

      {/* Explanatory Banner when no project is selected */}
      {!selectedProject ? (
        <div
          role="status"
          className="rounded-xl border px-4 py-3 text-xs flex flex-wrap items-center justify-between gap-2"
          style={{
            backgroundColor: 'rgba(245, 158, 11, 0.12)',
            borderColor: 'rgba(245, 158, 11, 0.35)',
            color: 'var(--awbp-amber-text, #fcd34d)',
          }}
        >
          <span className="flex items-center gap-2">
            <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            No project selected — project-dependent tools (Code Editor, File Explorer, Live Preview, API Manager, Git Control) are locked until you select a project.
          </span>
          {projects[0] ? (
            <button
              type="button"
              onClick={() => setSelectedProjectId(projects[0].id)}
              className="rounded-md border border-amber-400/50 px-2.5 py-1 font-semibold hover:bg-amber-500/15 cursor-pointer"
            >
              Select {projects[0].name}
            </button>
          ) : null}
        </div>
      ) : (
        <div
          className="rounded-xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3"
          style={{ backgroundColor: 'var(--dash-surface)', borderColor: 'var(--dash-border)' }}
        >
          <div className="min-w-0">
            <p className="text-xs font-semibold truncate" style={{ color: 'var(--dash-text)' }}>
              Scoped to {selectedProject.name}
            </p>
            <p className="font-mono text-[11px] truncate" style={{ color: 'var(--dash-text-muted)' }}>
              {buildProjectPublicUrl(selectedProject, primaryRootDomain)} · {bucket?.entries.length ?? 0} entries · {bucket?.enabledPlugins.length ?? 0} plugins
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => router.push(resolveProjectPreviewHref(selectedProject))}
              className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer"
              style={{ borderColor: 'var(--dash-border-strong)', color: 'var(--dash-text)' }}
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              Live Site
            </button>
            <button
              type="button"
              onClick={() => router.push(cmsRoutes.project(selectedProject.id))}
              className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer"
              style={{ borderColor: 'var(--awbp-cyan-text, var(--dash-accent))', color: 'var(--awbp-cyan-text, var(--dash-accent))' }}
            >
              Project Studio
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* Search & Category Filter */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <label className="relative flex-1 max-w-sm">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2"
            style={{ color: 'var(--dash-text-muted)' }}
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Filter developer tools"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter 11 workspace tools..."
            className="h-9 w-full rounded-lg border pl-9 pr-3 text-xs focus:outline-none"
            style={{
              backgroundColor: 'var(--dash-surface-muted)',
              borderColor: 'var(--dash-border-strong)',
              color: 'var(--dash-text)',
            }}
          />
        </label>
        <div className="valdevra-scroll-strip flex items-center gap-1.5">
          {categories.map((cat) => {
            const active = categoryFilter === cat;
            return (
              <button
                key={cat}
                type="button"
                aria-pressed={active}
                onClick={() => setCategoryFilter(cat)}
                className="rounded-md border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                style={
                  active
                    ? {
                        backgroundColor: 'var(--dash-accent)',
                        borderColor: 'var(--dash-accent)',
                        color: 'var(--dash-accent-text)',
                      }
                    : {
                        backgroundColor: 'var(--dash-surface)',
                        borderColor: 'var(--dash-border)',
                        color: 'var(--dash-text-muted)',
                      }
                }
              >
                {cat}
              </button>
            );
          })}
        </div>
      </div>

      {/* 11-Tool Responsive Grid (2-col mobile, 3-col lg, 4-col xl) */}
      <div className="space-y-6">
        {groupedTools.length === 0 ? (
          <div
            className="rounded-xl border p-8 text-center text-xs"
            style={{ backgroundColor: 'var(--dash-surface)', borderColor: 'var(--dash-border)', color: 'var(--dash-text-muted)' }}
          >
            No workspace tools match &ldquo;{search}&rdquo;.
          </div>
        ) : (
          groupedTools.map(([category, tools]) => (
            <ToolCategory key={category} title={category} count={tools.length}>
              {tools.map((tool) => {
                const blockedByProject = tool.requiresProject && !selectedProject;
                const disabledReason = blockedByProject
                  ? 'Select a project above to use this project-scoped tool.'
                  : undefined;
                return (
                  <DeveloperToolCard
                    key={tool.id}
                    tool={tool}
                    disabled={blockedByProject}
                    disabledReason={disabledReason}
                    onClick={() => {
                      if (blockedByProject) return;
                      if (tool.id === 'live-preview' && selectedProject) {
                        router.push(resolveProjectPreviewHref(selectedProject));
                        return;
                      }
                      router.push(tool.getRoute(selectedProject?.id ?? null));
                    }}
                  />
                );
              })}
            </ToolCategory>
          ))
        )}
      </div>

      {/* Reusable Engineering Cockpit */}
      {(() => {
        const activeSummary = selectedProject
          ? {
              id: selectedProject.id,
              name: selectedProject.name,
              slug: selectedProject.slug,
              status: selectedProject.status,
              isRootProject: selectedProject.isRootProject,
              entriesCount: bucket?.entries.length ?? 0,
              enabledPluginsCount: bucket?.enabledPlugins.length ?? 0,
              activeThemeId: bucket?.activeThemeId ?? null,
              publicUrl: buildProjectPublicUrl(selectedProject, primaryRootDomain),
            }
          : null;
        const configFiles = buildProjectConfigFiles(
          activeSummary,
          bucket?.enabledPlugins ?? [],
          bucket?.media.length ?? 0,
          bucket?.menus.length ?? 0
        );
        const consoleState: StudioConsoleState = {
          activeProject: activeSummary,
          projects: projects.map((p) => {
            const pb = snapshot.projectData?.[p.id];
            return {
              id: p.id,
              name: p.name,
              slug: p.slug,
              status: p.status,
              isRootProject: p.isRootProject,
              entriesCount: pb?.entries.length ?? 0,
              enabledPluginsCount: pb?.enabledPlugins.length ?? 0,
              activeThemeId: pb?.activeThemeId ?? null,
              publicUrl: buildProjectPublicUrl(p, primaryRootDomain),
            };
          }),
          enabledPlugins: snapshot.enabledPlugins,
          catalogPluginsCount: kernel.getPluginCatalog().length,
          catalogThemesCount: kernel.getThemeCatalog().length,
          activeDashboardThemeId: kernel.getActiveDashboardTheme().manifest.id,
          diagnosticsCount: snapshot.diagnostics.length,
          routeCollisionsCount: snapshot.routeCollisions.length,
          adminRoutePaths: snapshot.adminRoutes.map((r) => r.path),
        };
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
              <div className="xl:col-span-2 min-w-0">
                <CodeEditorPanel
                  projectName={selectedProject?.name ?? null}
                  files={configFiles}
                  onOpen={() => selectedProject && router.push(cmsRoutes.projectContent(selectedProject.id))}
                />
              </div>
              <FileExplorerPanel
                projectName={selectedProject?.name ?? null}
                items={[
                  { label: 'Content Entries', count: bucket?.entries.length ?? 0 },
                  { label: 'Media Assets', count: bucket?.media.length ?? 0 },
                  { label: 'Navigation Menus', count: bucket?.menus.length ?? 0 },
                ]}
                onOpenMedia={() => selectedProject && router.push(cmsRoutes.projectMedia(selectedProject.id))}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
              <div className="xl:col-span-2 min-w-0">
                <TerminalPanel
                  diagnosticsCount={snapshot.diagnostics.length}
                  collisionsCount={snapshot.routeCollisions.length}
                  consoleState={consoleState}
                  onOpenHealth={() =>
                    router.push(
                      selectedProject
                        ? cmsRoutes.projectSection(selectedProject.id, 'monitoring')
                        : cmsRoutes.health()
                    )
                  }
                />
              </div>
              <GitControlPanel
                deploymentsCount={deploymentsCount}
                projectName={selectedProject?.name ?? null}
                onOpenDeployments={() =>
                  selectedProject && router.push(cmsRoutes.projectSection(selectedProject.id, 'deployments'))
                }
              />
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <APIManagerPanel
                activeKeysCount={activeKeysCount}
                projectName={selectedProject?.name ?? null}
                onOpenApis={() =>
                  selectedProject && router.push(cmsRoutes.projectSection(selectedProject.id, 'apis'))
                }
              />
              <SettingsCard
                themeName={kernel.getActiveDashboardTheme().manifest.name}
                onOpenThemeSettings={() => router.push(cmsRoutes.dashboardTheme('appearance'))}
              />
            </div>
          </div>
        );
      })()}

      {/* AI & SDK Quick Integration Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <AgentBuilderCard
          installed={enabledPlugins.has('valdevra-ai-agent-development-platform')}
          onOpen={() =>
            router.push(
              enabledPlugins.has('valdevra-ai-agent-development-platform')
                ? '/admin/agent-studio'
                : cmsRoutes.catalog('plugins')
            )
          }
        />
        <WorkflowBuilderCard
          installed={enabledPlugins.has('valdevra-ai-software-engineering')}
          onOpen={() =>
            router.push(
              enabledPlugins.has('valdevra-ai-software-engineering')
                ? '/admin/agent-studio?tab=workflows'
                : cmsRoutes.catalog('plugins')
            )
          }
        />
        <SDKCard
          apiVersion={kernel.getActiveDashboardTheme().manifest.apiVersion}
          onOpen={() =>
            router.push(
              selectedProject ? cmsRoutes.projectApi(selectedProject.id, 'builder') : cmsRoutes.api('builder')
            )
          }
        />
      </div>

      {/* Recent Projects Strip */}
      {projects.length > 0 ? (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--dash-text-muted)' }}>
              Recent Projects
            </h2>
            <button
              type="button"
              onClick={() => router.push(cmsRoutes.projects())}
              className="text-xs font-medium hover:underline cursor-pointer"
              style={{ color: 'var(--awbp-cyan-text, var(--dash-accent))' }}
            >
              All Projects
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {projects.slice(0, 6).map((p) => {
              const pBucket = snapshot.projectData?.[p.id];
              return (
                <ProjectCard
                  key={p.id}
                  id={p.id}
                  name={p.name}
                  url={buildProjectPublicUrl(p, primaryRootDomain)}
                  status={p.status}
                  entriesCount={pBucket?.entries.length ?? 0}
                  pluginsCount={pBucket?.enabledPlugins.length ?? 0}
                  isRoot={p.isRootProject}
                  selected={selectedProject?.id === p.id}
                  onSelect={() => setSelectedProjectId(p.id)}
                  onOpen={() => router.push(cmsRoutes.project(p.id))}
                />
              );
            })}
          </div>
        </section>
      ) : null}
    </div>
  );
}
