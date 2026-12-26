import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileCode2,
  History,
  Image as ImageIcon,
  Layers,
  PanelLeftOpen,
  Radio,
  Search,
  Send,
  Upload,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from '@/src/valdevra/iconsReact';
import { useValdevraRouter } from '@/src/core/navigation';
import { cmsRoutes, resolveProjectPluginRoute } from '@/src/core/routes';
import { useValdevraStore } from '@/src/core/store';
import {
  formatConversationMarkdown,
  generateBuilderBlueprint,
  type BuilderArtifactFile,
} from '../blueprints';
import {
  AI_BUILDER_MODES,
  AI_BUILDER_STACKS,
  AI_BUILDER_SUGGESTED_PROMPTS,
  AI_BUILDER_TEMPLATES,
  type AiBuilderModeId,
  type AiBuilderTemplate,
} from '../catalog';
import {
  clearBuilderConversations,
  loadBuilderConversations,
  saveBuilderConversations,
} from '../history';

function downloadTextFile(filename: string, content: string, mimeType = 'text/plain;charset=utf-8') {
  if (typeof window === 'undefined') return;
  const safeBase = filename.split('/').pop()?.replace(/[^a-zA-Z0-9._-]/g, '_') || 'artifact.txt';
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = safeBase;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export interface BuilderMessageItem {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  mode?: AiBuilderModeId;
  stack?: string;
  codeSnippet?: { filename: string; language: string; code: string };
  files?: BuilderArtifactFile[];
  checklist?: string[];
  previewCard?: { title: string; summary: string; route?: string };
}

export interface BuilderConversation {
  id: string;
  title: string;
  updatedAt: string;
  mode: AiBuilderModeId;
  stack: string;
  messages: BuilderMessageItem[];
}

export interface AttachedLocalFile {
  id: string;
  name: string;
  kind: 'file' | 'image';
  sizeBytes: number;
}

export function BuildModeSelector({
  value,
  onChange,
  fullWidth = false,
}: {
  value: AiBuilderModeId;
  onChange: (mode: AiBuilderModeId) => void;
  fullWidth?: boolean;
}) {
  return (
    <label className={`items-center gap-1.5 ${fullWidth ? 'flex w-full' : 'inline-flex'}`}>
      <span className="sr-only">Build mode</span>
      <select
        aria-label="Build mode"
        value={value}
        onChange={(e) => onChange(e.target.value as AiBuilderModeId)}
        className={`h-8 rounded-lg border px-2 text-xs font-medium focus:outline-none ${fullWidth ? 'w-full' : ''}`}
        style={{
          backgroundColor: 'var(--dash-surface-muted)',
          borderColor: 'var(--dash-border-strong)',
          color: 'var(--dash-text)',
        }}
      >
        {AI_BUILDER_MODES.map((m) => (
          <option key={m.id} value={m.id}>
            {m.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function ModelSelector({
  webAiActive,
  onConfigure,
}: {
  webAiActive: boolean;
  onConfigure: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onConfigure}
      title={
        webAiActive
          ? 'Valdevra Web AI plugin is active — click to manage runtime models.'
          : 'Valdevra Web AI is not active — click to activate from Catalog.'
      }
      className="inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium whitespace-nowrap cursor-pointer"
      style={{
        backgroundColor: webAiActive ? 'rgba(6, 182, 212, 0.12)' : 'var(--dash-surface-muted)',
        borderColor: webAiActive ? 'rgba(6, 182, 212, 0.4)' : 'var(--dash-border-strong)',
        color: webAiActive ? 'var(--awbp-cyan-text, #22d3ee)' : 'var(--dash-text-muted)',
      }}
    >
      <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span className="hidden sm:inline">{webAiActive ? 'Valdevra Web AI' : 'No Model Active'}</span>
      <span className="sm:hidden">{webAiActive ? 'Web AI' : 'Setup'}</span>
    </button>
  );
}

export function AIBuilderHeader({
  mode,
  onModeChange,
  webAiActive,
  historyOpen,
  onToggleHistory,
  inspectorOpen,
  onToggleInspector,
  onOpenWebAi,
  onOpenSettings,
}: {
  mode: AiBuilderModeId;
  onModeChange: (mode: AiBuilderModeId) => void;
  webAiActive: boolean;
  historyOpen: boolean;
  onToggleHistory: () => void;
  inspectorOpen: boolean;
  onToggleInspector: () => void;
  onOpenWebAi: () => void;
  onOpenSettings: () => void;
}) {
  return (
    <header
      className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 rounded-xl border px-3 py-2.5 sm:px-4"
      style={{ backgroundColor: 'var(--dash-surface)', borderColor: 'var(--dash-border)' }}
    >
      <div className="flex items-center justify-between sm:justify-start gap-2 min-w-0">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            aria-pressed={historyOpen}
            aria-label="Toggle conversation history"
            onClick={onToggleHistory}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border shrink-0 cursor-pointer"
            style={{
              backgroundColor: historyOpen ? 'var(--dash-surface-hover)' : 'transparent',
              borderColor: 'var(--dash-border-strong)',
              color: 'var(--dash-text)',
            }}
          >
            <History className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="hidden sm:inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
              style={{ backgroundColor: 'rgba(139, 92, 246, 0.16)', color: 'var(--awbp-accent-2, #8b5cf6)' }}
            >
              <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
            <span className="truncate text-sm font-bold" style={{ color: 'var(--dash-text)' }}>
              AI Builder
            </span>
          </div>
        </div>
        <div className="flex items-center gap-1.5 sm:hidden shrink-0">
          <ModelSelector webAiActive={webAiActive} onConfigure={onOpenWebAi} />
          <button
            type="button"
            aria-label="AI Builder theme settings"
            onClick={onOpenSettings}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border shrink-0 cursor-pointer"
            style={{ borderColor: 'var(--dash-border-strong)', color: 'var(--dash-text)' }}
          >
            <Settings className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
        <div className="hidden sm:block">
          <BuildModeSelector value={mode} onChange={onModeChange} />
        </div>
      </div>

      <div className="flex items-center justify-between sm:justify-end gap-1.5 sm:gap-2 shrink-0">
        <div className="sm:hidden w-full">
          <BuildModeSelector value={mode} onChange={onModeChange} fullWidth />
        </div>
        <div className="hidden sm:flex items-center gap-2">
          <ModelSelector webAiActive={webAiActive} onConfigure={onOpenWebAi} />
          <button
            type="button"
            aria-pressed={inspectorOpen}
            aria-label="Toggle preview inspector"
            onClick={onToggleInspector}
            className="hidden lg:inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium whitespace-nowrap cursor-pointer"
            style={{
              backgroundColor: inspectorOpen ? 'var(--dash-surface-hover)' : 'transparent',
              borderColor: 'var(--dash-border-strong)',
              color: 'var(--dash-text)',
            }}
          >
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Preview</span>
          </button>
          <button
            type="button"
            aria-label="AI Builder theme settings"
            onClick={onOpenSettings}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border shrink-0 cursor-pointer"
            style={{ borderColor: 'var(--dash-border-strong)', color: 'var(--dash-text)' }}
          >
            <Settings className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </header>
  );
}

export function AIBuilderBanner({
  webAiActive,
  onOpenWebAi,
  onOpenWorkspace,
}: {
  webAiActive: boolean;
  onOpenWebAi: () => void;
  onOpenWorkspace: () => void;
}) {
  return (
    <section
      className="rounded-2xl border p-3.5 sm:p-4 space-y-2"
      style={{
        backgroundColor: 'var(--dash-surface)',
        borderColor: 'var(--dash-border)',
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span
          className="inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider"
          style={{
            borderColor: 'rgba(6, 182, 212, 0.35)',
            backgroundColor: 'rgba(6, 182, 212, 0.1)',
            color: 'var(--awbp-cyan-text, #22d3ee)',
          }}
        >
          AI Web Builder Pro
        </span>
        <span className="font-mono text-[11px]" style={{ color: 'var(--dash-text-muted)' }}>
          {webAiActive ? 'Connected: Valdevra Web AI' : 'Local Blueprint Composer'}
        </span>
      </div>
      <h1 className="text-xl sm:text-2xl font-bold tracking-tight" style={{ color: 'var(--dash-text)' }}>
        Design and assemble Valdevra Studio projects
      </h1>
      <p className="max-w-2xl text-sm leading-relaxed" style={{ color: 'var(--dash-text-muted)' }}>
        Draft project architectures, reusable independent plugins, and interface blueprints inside your Studio workspace.
        {webAiActive
          ? ' Launch Valdevra Web AI anytime to configure local CPU runtimes and knowledge.'
          : ' Activate Valdevra Web AI from the Catalog for live runtime sessions; this composer builds structured Studio plans locally.'}
      </p>
      <div className="flex flex-wrap items-center gap-2 pt-1">
        <button
          type="button"
          onClick={onOpenWebAi}
          className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold whitespace-nowrap cursor-pointer"
          style={{ backgroundColor: 'var(--dash-accent)', color: 'var(--dash-accent-text)' }}
        >
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          {webAiActive ? 'Open Web AI Engine' : 'Activate Web AI'}
        </button>
        <button
          type="button"
          onClick={onOpenWorkspace}
          className="inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold whitespace-nowrap cursor-pointer"
          style={{ borderColor: 'var(--dash-border-strong)', color: 'var(--dash-text)' }}
        >
          <Layers className="h-3.5 w-3.5" aria-hidden="true" />
          Developer Workspace
        </button>
      </div>
    </section>
  );
}

export function SuggestedPrompt({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-lg border px-3 py-2 text-left text-xs font-medium transition-colors hover:brightness-110 cursor-pointer"
      style={{
        backgroundColor: 'var(--dash-surface-muted)',
        borderColor: 'var(--dash-border)',
        color: 'var(--dash-text)',
      }}
    >
      {label}
    </button>
  );
}

export function TemplateCard({
  template,
  onSelect,
}: {
  template: AiBuilderTemplate;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className="flex h-full flex-col justify-between rounded-xl border p-3 text-left transition-colors hover:brightness-105 cursor-pointer"
      style={{
        backgroundColor: 'var(--dash-surface)',
        borderColor: 'var(--dash-border)',
      }}
    >
      <div>
        <div className="flex items-center justify-between gap-2">
          <span
            className="inline-block h-2.5 w-2.5 rounded-sm"
            style={{ backgroundColor: template.accentHex }}
            aria-hidden="true"
          />
          <span className="font-mono text-[10px]" style={{ color: 'var(--dash-text-muted)' }}>
            {template.stack}
          </span>
        </div>
        <h3 className="mt-1.5 text-sm font-semibold" style={{ color: 'var(--dash-text)' }}>
          {template.title}
        </h3>
        <p className="mt-0.5 text-xs leading-snug" style={{ color: 'var(--dash-text-muted)' }}>
          {template.description}
        </p>
      </div>
      <span
        className="mt-2 inline-flex items-center gap-1 text-xs font-semibold"
        style={{ color: 'var(--awbp-cyan-text, var(--dash-accent))' }}
      >
        Use template
        <ArrowRight className="h-3 w-3" aria-hidden="true" />
      </span>
    </button>
  );
}

export function CodePreviewCard({
  filename,
  language,
  code,
  files,
}: {
  filename: string;
  language: string;
  code: string;
  files?: BuilderArtifactFile[];
}) {
  const fileList: BuilderArtifactFile[] =
    files && files.length > 0 ? files : [{ filename, language, code }];
  const [activeIndex, setActiveIndex] = useState(0);
  const [copied, setCopied] = useState(false);

  const safeIndex = activeIndex < fileList.length ? activeIndex : 0;
  const activeFile = fileList[safeIndex]!;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeFile.code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      className="overflow-hidden rounded-xl border"
      style={{
        backgroundColor: 'var(--awbp-code-bg, #0b1221)',
        borderColor: 'var(--awbp-code-border, #1e2d4a)',
      }}
    >
      {fileList.length > 1 ? (
        <div
          className="valdevra-scroll-strip flex items-center gap-1 border-b px-2 pt-2"
          style={{ backgroundColor: 'rgba(15, 23, 42, 0.96)', borderColor: 'var(--awbp-code-border, #1e2d4a)' }}
        >
          {fileList.map((file, idx) => {
            const isSelected = idx === safeIndex;
            const shortName = file.filename.split('/').pop() ?? file.filename;
            return (
              <button
                key={file.filename}
                type="button"
                onClick={() => {
                  setActiveIndex(idx);
                  setCopied(false);
                }}
                className="rounded-t-md border border-b-0 px-2.5 py-1.5 font-mono text-[11px] whitespace-nowrap shrink-0 cursor-pointer"
                style={{
                  backgroundColor: isSelected ? 'var(--awbp-code-bg, #0b1221)' : 'transparent',
                  borderColor: isSelected ? 'var(--awbp-code-border, #1e2d4a)' : 'transparent',
                  color: isSelected ? '#22d3ee' : 'var(--awbp-code-muted, #94a3b8)',
                }}
              >
                {shortName}
              </button>
            );
          })}
        </div>
      ) : null}
      <div
        className="flex items-center justify-between gap-2 border-b px-3 py-2 text-[11px]"
        style={{ backgroundColor: 'rgba(15, 23, 42, 0.9)', borderColor: 'var(--awbp-code-border, #1e2d4a)' }}
      >
        <span className="flex items-center gap-1.5 font-mono truncate min-w-0" style={{ color: 'var(--awbp-code-text, #e2e8f0)' }}>
          <FileCode2 className="h-3.5 w-3.5 shrink-0" style={{ color: '#22d3ee' }} aria-hidden="true" />
          <span className="truncate">{activeFile.filename}</span>
        </span>
        <div className="flex items-center gap-2 shrink-0">
          <span className="hidden sm:inline font-mono text-[10px] uppercase" style={{ color: 'var(--awbp-code-muted, #94a3b8)' }}>
            {activeFile.language}
          </span>
          <button
            type="button"
            aria-label={`Download ${activeFile.filename}`}
            onClick={() => downloadTextFile(activeFile.filename, activeFile.code)}
            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium hover:brightness-125 cursor-pointer"
            style={{ color: 'var(--awbp-code-muted, #cbd5e1)' }}
          >
            <Download className="h-3 w-3" aria-hidden="true" />
            <span className="hidden sm:inline">Save</span>
          </button>
          <button
            type="button"
            aria-label={`Copy ${activeFile.filename}`}
            onClick={() => void handleCopy()}
            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium hover:brightness-125 cursor-pointer"
            style={{ color: '#22d3ee' }}
          >
            {copied ? <Check className="h-3 w-3" aria-hidden="true" /> : <Copy className="h-3 w-3" aria-hidden="true" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
      </div>
      {activeFile.description ? (
        <p
          className="border-b px-3 py-1.5 text-[11px]"
          style={{
            borderColor: 'var(--awbp-code-border, #1e2d4a)',
            color: 'var(--awbp-code-muted, #94a3b8)',
          }}
        >
          {activeFile.description}
        </p>
      ) : null}
      <pre
        className="overflow-x-auto whitespace-pre p-3 font-mono text-[11px] leading-relaxed"
        style={{ color: 'var(--awbp-code-text, #e2e8f0)' }}
      >
        {activeFile.code}
      </pre>
    </div>
  );
}

export function GeneratedContentCard({
  title,
  summary,
  route,
  onOpen,
}: {
  title: string;
  summary: string;
  route?: string;
  onOpen?: () => void;
}) {
  return (
    <div
      className="rounded-xl border p-3.5 flex items-start justify-between gap-3"
      style={{ backgroundColor: 'var(--dash-surface-muted)', borderColor: 'var(--dash-border)' }}
    >
      <div className="min-w-0">
        <p className="text-xs font-semibold truncate" style={{ color: 'var(--dash-text)' }}>
          {title}
        </p>
        <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--dash-text-muted)' }}>
          {summary}
        </p>
      </div>
      {route && onOpen ? (
        <button
          type="button"
          onClick={onOpen}
          className="inline-flex shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold whitespace-nowrap cursor-pointer"
          style={{ borderColor: 'var(--awbp-cyan-text, var(--dash-accent))', color: 'var(--awbp-cyan-text, var(--dash-accent))' }}
        >
          Open
          <ExternalLink className="h-3 w-3" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}

export function UserMessage({ item }: { item: BuilderMessageItem }) {
  return (
    <div className="flex justify-end">
      <div
        className="max-w-[85%] rounded-2xl border px-4 py-3 text-sm"
        style={{
          backgroundColor: 'rgba(6, 182, 212, 0.14)',
          borderColor: 'rgba(6, 182, 212, 0.35)',
          color: 'var(--dash-text)',
        }}
      >
        <p className="whitespace-pre-wrap leading-relaxed">{item.content}</p>
        <p className="mt-1.5 font-mono text-[10px] text-right tabular-nums" style={{ color: 'var(--dash-text-muted)' }}>
          {item.timestamp}
        </p>
      </div>
    </div>
  );
}

export function AssistantMessage({
  item,
  onNavigate,
}: {
  item: BuilderMessageItem;
  onNavigate: (route: string) => void;
}) {
  return (
    <div className="flex justify-start">
      <div
        className="w-full max-w-[92%] rounded-2xl border p-4 space-y-3"
        style={{ backgroundColor: 'var(--dash-surface)', borderColor: 'var(--dash-border)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[11px]">
          <span className="inline-flex items-center gap-1.5 font-semibold whitespace-nowrap" style={{ color: 'var(--awbp-cyan-text, var(--dash-accent))' }}>
            <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            AI Builder Plan
          </span>
          <span className="font-mono tabular-nums whitespace-nowrap" style={{ color: 'var(--dash-text-muted)' }}>
            {item.stack ?? 'Valdevra.js'} · {item.timestamp}
          </span>
        </div>
        <p className="text-sm whitespace-pre-wrap leading-relaxed" style={{ color: 'var(--dash-text)' }}>
          {item.content}
        </p>
        {item.codeSnippet || (item.files && item.files.length > 0) ? (
          <CodePreviewCard
            filename={item.codeSnippet?.filename ?? item.files?.[0]?.filename ?? 'artifact.ts'}
            language={item.codeSnippet?.language ?? item.files?.[0]?.language ?? 'ts'}
            code={item.codeSnippet?.code ?? item.files?.[0]?.code ?? ''}
            files={item.files}
          />
        ) : null}
        {item.checklist && item.checklist.length > 0 ? (
          <div
            className="rounded-xl border p-3 space-y-1.5"
            style={{ backgroundColor: 'var(--dash-surface-muted)', borderColor: 'var(--dash-border)' }}
          >
            <p className="font-mono text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--dash-text-muted)' }}>
              Implementation Checklist
            </p>
            <ul className="space-y-1 text-xs" style={{ color: 'var(--dash-text)' }}>
              {item.checklist.map((step) => (
                <li key={step} className="flex items-start gap-2">
                  <Check
                    className="h-3.5 w-3.5 mt-0.5 shrink-0"
                    style={{ color: 'var(--awbp-emerald-text, #34d399)' }}
                    aria-hidden="true"
                  />
                  <span className="leading-relaxed">{step}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {item.previewCard ? (
          <GeneratedContentCard
            title={item.previewCard.title}
            summary={item.previewCard.summary}
            route={item.previewCard.route}
            onOpen={() => item.previewCard?.route && onNavigate(item.previewCard.route)}
          />
        ) : null}
      </div>
    </div>
  );
}

export function ChatMessage({
  item,
  onNavigate,
}: {
  item: BuilderMessageItem;
  onNavigate: (route: string) => void;
}) {
  return item.role === 'user' ? (
    <UserMessage item={item} />
  ) : (
    <AssistantMessage item={item} onNavigate={onNavigate} />
  );
}

export function ConversationHistory({
  conversations,
  activeId,
  scopeLabel,
  onSelect,
  onNew,
  onDelete,
  onClearAll,
  onClose,
}: {
  conversations: BuilderConversation[];
  activeId: string | null;
  scopeLabel?: string;
  onSelect: (id: string) => void;
  onNew: () => void;
  onDelete: (id: string) => void;
  onClearAll?: () => void;
  onClose?: () => void;
}) {
  const [query, setQuery] = useState('');
  const trimmed = query.trim().toLowerCase();
  const visible = trimmed
    ? conversations.filter(
        (c) =>
          c.title.toLowerCase().includes(trimmed) ||
          c.stack.toLowerCase().includes(trimmed) ||
          c.mode.toLowerCase().includes(trimmed)
      )
    : conversations;

  return (
    <aside
      aria-label="Conversation history"
      className="flex h-full flex-col rounded-xl border p-3 space-y-3"
      style={{ backgroundColor: 'var(--dash-surface)', borderColor: 'var(--dash-border)' }}
    >
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--dash-text-muted)' }}>
            History
          </span>
          <div className="flex items-center gap-1">
            {conversations.length > 0 && onClearAll ? (
              <button
                type="button"
                onClick={onClearAll}
                className="rounded-md border px-2 py-1 text-[11px] font-medium cursor-pointer"
                style={{ borderColor: 'var(--dash-border)', color: 'var(--dash-text-muted)' }}
              >
                Clear
              </button>
            ) : null}
            <button
              type="button"
              onClick={onNew}
              className="rounded-md border px-2 py-1 text-[11px] font-semibold cursor-pointer"
              style={{ borderColor: 'var(--dash-border-strong)', color: 'var(--dash-text)' }}
            >
              New
            </button>
            {onClose ? (
              <button
                type="button"
                aria-label="Close history panel"
                onClick={onClose}
                className="rounded p-1 lg:hidden cursor-pointer"
                style={{ color: 'var(--dash-text-muted)' }}
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </div>
        </div>
        {scopeLabel ? (
          <p className="truncate font-mono text-[10px]" style={{ color: 'var(--dash-text-muted)' }}>
            Saved locally · {scopeLabel}
          </p>
        ) : null}
        {conversations.length > 1 ? (
          <label className="relative block">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3 w-3 -translate-y-1/2"
              style={{ color: 'var(--dash-text-muted)' }}
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Search conversations"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter history..."
              className="h-7 w-full rounded-md border pl-7 pr-2 text-[11px] focus:outline-none"
              style={{
                backgroundColor: 'var(--dash-surface-muted)',
                borderColor: 'var(--dash-border)',
                color: 'var(--dash-text)',
              }}
            />
          </label>
        ) : null}
      </div>

      <div className="space-y-1.5 overflow-y-auto flex-1">
        {visible.length === 0 ? (
          <p className="py-6 text-center text-xs" style={{ color: 'var(--dash-text-muted)' }}>
            {trimmed ? `No matches for "${query}".` : 'No conversations yet. Start with a prompt or template.'}
          </p>
        ) : (
          visible.map((conv) => {
            const active = conv.id === activeId;
            return (
              <div
                key={conv.id}
                className="flex items-center justify-between gap-1 rounded-lg border px-2.5 py-2"
                style={{
                  backgroundColor: active ? 'var(--dash-surface-hover)' : 'var(--dash-surface-muted)',
                  borderColor: active ? 'var(--awbp-cyan-text, var(--dash-accent))' : 'var(--dash-border)',
                }}
              >
                <button
                  type="button"
                  onClick={() => onSelect(conv.id)}
                  className="min-w-0 flex-1 text-left cursor-pointer"
                >
                  <p className="truncate text-xs font-medium" style={{ color: 'var(--dash-text)' }}>
                    {conv.title}
                  </p>
                  <p className="truncate font-mono text-[10px]" style={{ color: 'var(--dash-text-muted)' }}>
                    {conv.messages.length} msgs · {conv.updatedAt}
                  </p>
                </button>
                <button
                  type="button"
                  aria-label={`Delete ${conv.title}`}
                  onClick={() => onDelete(conv.id)}
                  className="shrink-0 rounded p-1 opacity-70 hover:opacity-100 cursor-pointer"
                  style={{ color: '#f87171' }}
                >
                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}

export function AttachmentToolbar({
  stack,
  onStackChange,
  continuousMode,
  onToggleContinuous,
  onAttachFile,
  onAttachImage,
  onVoiceInfo,
}: {
  stack: string;
  onStackChange: (stack: string) => void;
  continuousMode: boolean;
  onToggleContinuous: () => void;
  onAttachFile: (file: File) => void;
  onAttachImage: (file: File) => void;
  onVoiceInfo: () => void;
}) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const imgRef = useRef<HTMLInputElement | null>(null);

  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-1.5">
        <input
          ref={fileRef}
          type="file"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onAttachFile(f);
            e.target.value = '';
          }}
        />
        <input
          ref={imgRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onAttachImage(f);
            e.target.value = '';
          }}
        />
        <button
          type="button"
          aria-label="Attach file"
          onClick={() => fileRef.current?.click()}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border cursor-pointer"
          style={{ borderColor: 'var(--dash-border)', color: 'var(--dash-text-muted)' }}
          title="Attach local file metadata"
        >
          <Upload className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label="Attach image"
          onClick={() => imgRef.current?.click()}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border cursor-pointer"
          style={{ borderColor: 'var(--dash-border)', color: 'var(--dash-text-muted)' }}
          title="Attach local image reference"
        >
          <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label="Voice input unavailable in offline mode"
          onClick={onVoiceInfo}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border cursor-pointer opacity-75"
          style={{ borderColor: 'var(--dash-border)', color: 'var(--dash-text-muted)' }}
          title="Voice input (not configured in browser)"
        >
          <Radio className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-pressed={continuousMode}
          onClick={onToggleContinuous}
          className="inline-flex h-7 sm:h-8 items-center gap-1 rounded-lg border px-2 sm:px-2.5 text-[11px] font-medium whitespace-nowrap cursor-pointer"
          style={
            continuousMode
              ? {
                  backgroundColor: 'rgba(139, 92, 246, 0.16)',
                  borderColor: 'rgba(139, 92, 246, 0.45)',
                  color: 'var(--awbp-violet-text, #c4b5fd)',
                }
              : {
                  borderColor: 'var(--dash-border)',
                  color: 'var(--dash-text-muted)',
                }
          }
        >
          <SlidersHorizontal className="h-3 w-3" aria-hidden="true" />
          <span className="hidden min-[420px]:inline">Continuous</span>
        </button>
      </div>

      <label className="inline-flex items-center gap-1.5 min-w-0">
        <span className="sr-only">Target stack</span>
        <select
          aria-label="Target stack"
          value={stack}
          onChange={(e) => onStackChange(e.target.value)}
          className="h-7 sm:h-8 max-w-[140px] sm:max-w-[180px] rounded-lg border px-1.5 sm:px-2 text-[11px] font-medium focus:outline-none truncate"
          style={{
            backgroundColor: 'var(--dash-surface-muted)',
            borderColor: 'var(--dash-border-strong)',
            color: 'var(--dash-text)',
          }}
        >
          {AI_BUILDER_STACKS.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

export function PromptComposer({
  value,
  onChange,
  onSend,
  onBuildApp,
  stack,
  onStackChange,
  continuousMode,
  onToggleContinuous,
  attachments,
  onAttachFile,
  onAttachImage,
  onRemoveAttachment,
  voiceNotice,
  onVoiceInfo,
}: {
  value: string;
  onChange: (v: string) => void;
  onSend: () => void;
  onBuildApp: () => void;
  stack: string;
  onStackChange: (s: string) => void;
  continuousMode: boolean;
  onToggleContinuous: () => void;
  attachments: AttachedLocalFile[];
  onAttachFile: (file: File) => void;
  onAttachImage: (file: File) => void;
  onRemoveAttachment: (id: string) => void;
  voiceNotice: string | null;
  onVoiceInfo: () => void;
}) {
  return (
    <div
      data-testid="ai-builder-composer"
      className="fixed lg:sticky bottom-[calc(3.6rem+env(safe-area-inset-bottom))] lg:bottom-3 inset-x-3 lg:inset-x-auto z-20 rounded-2xl border p-2.5 shadow-2xl backdrop-blur-md space-y-2"
      style={{
        backgroundColor: 'var(--dash-surface)',
        borderColor: 'var(--dash-border-strong)',
      }}
    >
      {attachments.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {attachments.map((att) => (
            <span
              key={att.id}
              className="inline-flex items-center gap-1.5 rounded-md border px-2 py-1 font-mono text-[10px]"
              style={{
                backgroundColor: 'var(--dash-surface-muted)',
                borderColor: 'var(--dash-border)',
                color: 'var(--dash-text)',
              }}
            >
              {att.name}
              <button
                type="button"
                aria-label={`Remove ${att.name}`}
                onClick={() => onRemoveAttachment(att.id)}
                className="opacity-70 hover:opacity-100 cursor-pointer"
              >
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            </span>
          ))}
        </div>
      ) : null}

      {voiceNotice ? (
        <p className="text-[11px]" style={{ color: 'var(--awbp-amber-text, #fcd34d)' }}>
          {voiceNotice}
        </p>
      ) : null}

      <div className="flex items-end gap-2">
        <textarea
          aria-label="Prompt input"
          rows={1}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              onSend();
            }
          }}
          placeholder="Describe your app..."
          className="flex-1 min-h-[40px] sm:min-h-[56px] resize-none rounded-xl border px-3 py-2.5 sm:py-2 text-sm leading-snug focus:outline-none"
          style={{
            backgroundColor: 'var(--dash-bg)',
            borderColor: 'var(--dash-border)',
            color: 'var(--dash-text)',
          }}
        />
        <div className="flex items-end gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onBuildApp}
            className="inline-flex h-9 items-center gap-1 rounded-lg border px-2.5 sm:px-3 text-xs font-semibold whitespace-nowrap cursor-pointer"
            style={{
              backgroundColor: 'rgba(139, 92, 246, 0.16)',
              borderColor: 'rgba(139, 92, 246, 0.45)',
              color: 'var(--awbp-violet-text, #ddd6fe)',
            }}
          >
            <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="sm:hidden">Build</span>
            <span className="hidden sm:inline">Build App</span>
          </button>
          <button
            type="button"
            aria-label="Send prompt"
            disabled={!value.trim()}
            onClick={onSend}
            className="inline-flex h-9 w-9 sm:w-auto items-center justify-center gap-1.5 rounded-lg px-0 sm:px-3.5 text-xs font-semibold disabled:opacity-55 whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
            style={{ backgroundColor: 'var(--dash-accent)', color: 'var(--dash-accent-text)' }}
          >
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Send</span>
          </button>
        </div>
      </div>

      <AttachmentToolbar
        stack={stack}
        onStackChange={onStackChange}
        continuousMode={continuousMode}
        onToggleContinuous={onToggleContinuous}
        onAttachFile={onAttachFile}
        onAttachImage={onAttachImage}
        onVoiceInfo={onVoiceInfo}
      />
    </div>
  );
}

export function PreviewWorkspace({
  activeProjectName,
  activeThemeId,
  entriesCount,
  enabledPluginsCount,
  diagnosticsCount,
  mode,
  stack,
  onOpenProject,
}: {
  activeProjectName: string | null;
  activeThemeId?: string | null;
  entriesCount?: number;
  enabledPluginsCount?: number;
  diagnosticsCount?: number;
  mode: AiBuilderModeId;
  stack: string;
  onOpenProject: () => void;
}) {
  return (
    <div
      className="rounded-xl border p-4 space-y-3"
      style={{ backgroundColor: 'var(--dash-surface-muted)', borderColor: 'var(--dash-border)' }}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-xs font-semibold" style={{ color: 'var(--dash-text)' }}>
          <Code2 className="h-3.5 w-3.5" style={{ color: 'var(--awbp-cyan-text, var(--dash-accent))' }} aria-hidden="true" />
          Target Spec
        </span>
        <span className="font-mono text-[10px] uppercase" style={{ color: 'var(--dash-text-muted)' }}>
          {mode}
        </span>
      </div>
      <dl className="space-y-1.5 text-xs">
        <div className="flex justify-between gap-2">
          <dt style={{ color: 'var(--dash-text-muted)' }}>Stack</dt>
          <dd className="font-mono text-right truncate" style={{ color: 'var(--dash-text)' }}>{stack}</dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt style={{ color: 'var(--dash-text-muted)' }}>Project</dt>
          <dd className="text-right truncate" style={{ color: 'var(--dash-text)' }}>
            {activeProjectName ?? 'Global Studio'}
          </dd>
        </div>
        {activeThemeId ? (
          <div className="flex justify-between gap-2">
            <dt style={{ color: 'var(--dash-text-muted)' }}>Theme</dt>
            <dd className="font-mono text-right truncate" style={{ color: 'var(--dash-text)' }}>
              {activeThemeId}
            </dd>
          </div>
        ) : null}
        {entriesCount !== undefined ? (
          <div className="flex justify-between gap-2">
            <dt style={{ color: 'var(--dash-text-muted)' }}>Entries</dt>
            <dd className="font-mono text-right tabular-nums" style={{ color: 'var(--dash-text)' }}>
              {entriesCount}
            </dd>
          </div>
        ) : null}
        {enabledPluginsCount !== undefined ? (
          <div className="flex justify-between gap-2">
            <dt style={{ color: 'var(--dash-text-muted)' }}>Plugins</dt>
            <dd className="font-mono text-right tabular-nums" style={{ color: 'var(--dash-text)' }}>
              {enabledPluginsCount}
            </dd>
          </div>
        ) : null}
        {diagnosticsCount !== undefined ? (
          <div className="flex justify-between gap-2">
            <dt style={{ color: 'var(--dash-text-muted)' }}>Diagnostics</dt>
            <dd className="font-mono text-right tabular-nums" style={{ color: 'var(--dash-text)' }}>
              {diagnosticsCount}
            </dd>
          </div>
        ) : null}
      </dl>
      {activeProjectName ? (
        <button
          type="button"
          onClick={onOpenProject}
          className="w-full rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer"
          style={{ borderColor: 'var(--dash-border-strong)', color: 'var(--dash-text)' }}
        >
          Open Active Project
        </button>
      ) : null}
    </div>
  );
}

export function InspectorPanel({
  activeProjectName,
  activeThemeId,
  entriesCount,
  enabledPluginsCount,
  diagnosticsCount,
  latestFiles,
  mode,
  stack,
  webAiActive,
  continuousMode,
  onOpenProject,
  onOpenWebAi,
  onClose,
}: {
  activeProjectName: string | null;
  activeThemeId?: string | null;
  entriesCount?: number;
  enabledPluginsCount?: number;
  diagnosticsCount?: number;
  latestFiles?: BuilderArtifactFile[];
  mode: AiBuilderModeId;
  stack: string;
  webAiActive: boolean;
  continuousMode: boolean;
  onOpenProject: () => void;
  onOpenWebAi: () => void;
  onClose?: () => void;
}) {
  return (
    <aside
      aria-label="Builder inspector"
      className="flex h-full flex-col rounded-xl border p-3.5 space-y-4"
      style={{ backgroundColor: 'var(--dash-surface)', borderColor: 'var(--dash-border)' }}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--dash-text-muted)' }}>
          Inspector
        </span>
        {onClose ? (
          <button
            type="button"
            aria-label="Close inspector"
            onClick={onClose}
            className="rounded p-1 xl:hidden cursor-pointer"
            style={{ color: 'var(--dash-text-muted)' }}
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      <PreviewWorkspace
        activeProjectName={activeProjectName}
        activeThemeId={activeThemeId}
        entriesCount={entriesCount}
        enabledPluginsCount={enabledPluginsCount}
        diagnosticsCount={diagnosticsCount}
        mode={mode}
        stack={stack}
        onOpenProject={onOpenProject}
      />

      {latestFiles && latestFiles.length > 0 ? (
        <div
          className="rounded-xl border p-3.5 space-y-2 text-xs"
          style={{ backgroundColor: 'var(--dash-surface-muted)', borderColor: 'var(--dash-border)' }}
        >
          <p className="font-semibold" style={{ color: 'var(--dash-text)' }}>
            Generated Files ({latestFiles.length})
          </p>
          <ul className="space-y-1.5">
            {latestFiles.map((file) => (
              <li key={file.filename} className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 min-w-0 font-mono text-[11px]" style={{ color: 'var(--dash-text)' }}>
                  <FileCode2 className="h-3 w-3 shrink-0" style={{ color: 'var(--awbp-cyan-text, var(--dash-accent))' }} aria-hidden="true" />
                  <span className="truncate">{file.filename.split('/').pop() ?? file.filename}</span>
                </span>
                <button
                  type="button"
                  aria-label={`Download ${file.filename}`}
                  onClick={() => downloadTextFile(file.filename, file.code)}
                  className="shrink-0 rounded p-1 hover:opacity-80 cursor-pointer"
                  style={{ color: 'var(--awbp-cyan-text, var(--dash-accent))' }}
                >
                  <Download className="h-3 w-3" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div
        className="rounded-xl border p-3.5 space-y-2 text-xs"
        style={{ backgroundColor: 'var(--dash-surface-muted)', borderColor: 'var(--dash-border)' }}
      >
        <p className="font-semibold" style={{ color: 'var(--dash-text)' }}>Runtime Connection</p>
        <p style={{ color: 'var(--dash-text-muted)' }}>
          {webAiActive
            ? 'Valdevra Web AI is active. Live model inference runs inside the Web AI workspace.'
            : 'Offline blueprint mode. Prompts produce local Valdevra SDK architectural plans without calling external LLMs.'}
        </p>
        <p className="font-mono text-[10px]" style={{ color: 'var(--dash-text-muted)' }}>
          Continuous mode: {continuousMode ? 'enabled' : 'off'}
        </p>
        <button
          type="button"
          onClick={onOpenWebAi}
          className="mt-1 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer"
          style={{ borderColor: 'var(--awbp-cyan-text, var(--dash-accent))', color: 'var(--awbp-cyan-text, var(--dash-accent))' }}
        >
          <PanelLeftOpen className="h-3.5 w-3.5" aria-hidden="true" />
          {webAiActive ? 'Manage Web AI' : 'Activate Web AI'}
        </button>
      </div>
    </aside>
  );
}

export function ChatWorkspace() {
  const router = useValdevraRouter();
  const { snapshot } = useValdevraStore();
  const [mode, setMode] = useState<AiBuilderModeId>('build');
  const [stack, setStack] = useState<string>(AI_BUILDER_STACKS[0]);
  const [continuousMode, setContinuousMode] = useState(false);
  const [draft, setDraft] = useState('');
  const [attachments, setAttachments] = useState<AttachedLocalFile[]>([]);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const scopeProjectId = snapshot?.activeProjectContextId ?? snapshot?.rootProjectId ?? null;
  const [conversations, setConversations] = useState<BuilderConversation[]>(() =>
    loadBuilderConversations(scopeProjectId)
  );
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const loadedScopeRef = useRef<string | null>(scopeProjectId);
  const idSeqRef = useRef(0);

  useEffect(() => {
    if (loadedScopeRef.current !== scopeProjectId) {
      loadedScopeRef.current = scopeProjectId;
      const loaded = loadBuilderConversations(scopeProjectId);
      setConversations(loaded);
      setActiveConvId(null);
    }
  }, [scopeProjectId]);

  useEffect(() => {
    if (loadedScopeRef.current === scopeProjectId) {
      saveBuilderConversations(scopeProjectId, conversations);
    }
  }, [scopeProjectId, conversations]);

  if (!snapshot) return null;

  const webAiActive = snapshot.enabledPlugins.includes('valdevra-web-ai');
  const activeProject =
    (snapshot.projects ?? []).find((p) => p.id === scopeProjectId) ?? null;
  const activeBucket = activeProject ? snapshot.projectData?.[activeProject.id] : undefined;
  const openWebAiRoute = webAiActive
    ? resolveProjectPluginRoute(
        snapshot.adminRoutes,
        snapshot.activeProjectContextId ?? null,
        'valdevra-web-ai',
        '/admin/web-ai'
      )
    : snapshot.activeProjectContextId
      ? `${cmsRoutes.projectCatalog(snapshot.activeProjectContextId, 'plugins')}?q=Valdevra+Web+AI`
      : `${cmsRoutes.catalog('plugins')}?q=Valdevra+Web+AI`;

  const activeConversation = conversations.find((c) => c.id === activeConvId) ?? null;
  const latestAssistantFiles = activeConversation
    ? [...activeConversation.messages]
        .reverse()
        .find((m) => m.role === 'assistant' && m.files && m.files.length > 0)?.files ?? []
    : [];

  const formatTime = () =>
    new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  const nextId = (prefix: string) => {
    idSeqRef.current += 1;
    return `${prefix}-${idSeqRef.current}`;
  };

  const submitPrompt = (overrideText?: string, overrideMode?: AiBuilderModeId, overrideStack?: string) => {
    const text = (overrideText ?? draft).trim();
    if (!text) return;
    const useMode = overrideMode ?? mode;
    const useStack = overrideStack ?? stack;
    const now = formatTime();
    const attachNames = attachments.map((a) => a.name);
    const attachSuffix =
      attachNames.length > 0 ? `\n\nAttached references: ${attachNames.join(', ')}` : '';
    const userMsg: BuilderMessageItem = {
      id: nextId('u'),
      role: 'user',
      content: `${text}${attachSuffix}`,
      timestamp: now,
      mode: useMode,
      stack: useStack,
    };
    const priorIterations = activeConversation
      ? activeConversation.messages.filter((m) => m.role === 'assistant').length
      : 0;
    const priorFiles = activeConversation
      ? Array.from(
          new Set(
            activeConversation.messages
              .flatMap((m) => m.files ?? [])
              .map((f) => f.filename.split('/').pop() ?? f.filename)
          )
        ).slice(0, 6)
      : [];
    const reply = generateBuilderBlueprint({
      prompt: text,
      mode: useMode,
      stack: useStack,
      projectId: activeProject?.id ?? null,
      projectName: activeProject?.name ?? null,
      projectSlug: activeProject?.slug ?? null,
      activeThemeId: activeBucket?.activeThemeId ?? null,
      entriesCount: activeBucket?.entries.length ?? 0,
      enabledPluginsCount: activeBucket?.enabledPlugins.length ?? 0,
      diagnosticsCount: snapshot.diagnostics.length,
      collisionsCount: snapshot.routeCollisions.length,
      attachments: attachNames,
    });
    const continuousSuffix =
      continuousMode && priorIterations > 0
        ? ` (Iteration ${priorIterations + 1} · continuous context${priorFiles.length > 0 ? ` from ${priorFiles.join(', ')}` : ''}.)`
        : '';
    const assistantMsg: BuilderMessageItem = {
      id: nextId('a'),
      role: 'assistant',
      timestamp: now,
      ...reply,
      content: `${reply.content}${continuousSuffix}`,
      checklist:
        continuousMode && priorIterations > 0 && priorFiles.length > 0
          ? [
              `Reconcile changes with prior thread files: ${priorFiles.join(', ')}.`,
              ...reply.checklist,
            ]
          : reply.checklist,
    };

    if (activeConversation) {
      setConversations((prev) =>
        prev.map((c) =>
          c.id === activeConversation.id
            ? { ...c, updatedAt: now, mode: useMode, stack, messages: [...c.messages, userMsg, assistantMsg] }
            : c
        )
      );
    } else {
      const id = nextId('conv');
      setConversations((prev) => [
        {
          id,
          title: text.slice(0, 42),
          updatedAt: now,
          mode: useMode,
          stack,
          messages: [userMsg, assistantMsg],
        },
        ...prev,
      ]);
      setActiveConvId(id);
    }
    setDraft('');
    setAttachments([]);
    setVoiceNotice(null);
  };

  return (
    <div className="space-y-4 pb-44 lg:pb-6">
      <AIBuilderHeader
        mode={mode}
        onModeChange={setMode}
        webAiActive={webAiActive}
        historyOpen={historyOpen}
        onToggleHistory={() => setHistoryOpen((v) => !v)}
        inspectorOpen={inspectorOpen}
        onToggleInspector={() => setInspectorOpen((v) => !v)}
        onOpenWebAi={() => router.push(openWebAiRoute)}
        onOpenSettings={() => router.push(cmsRoutes.dashboardTheme('appearance'))}
      />

      {/* Responsive 3-panel layout on large desktop */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 items-start">
        {historyOpen ? (
          <div className="lg:col-span-3 xl:col-span-2 lg:sticky lg:top-16 max-h-[70vh]">
            <ConversationHistory
              conversations={conversations}
              activeId={activeConvId}
              scopeLabel={activeProject?.name ?? 'Studio'}
              onSelect={(id) => {
                setActiveConvId(id);
                const found = conversations.find((c) => c.id === id);
                if (found) {
                  setMode(found.mode);
                  setStack(found.stack);
                }
                setHistoryOpen(false);
              }}
              onNew={() => {
                setActiveConvId(null);
                setDraft('');
              }}
              onDelete={(id) => {
                setConversations((prev) => prev.filter((c) => c.id !== id));
                if (activeConvId === id) setActiveConvId(null);
              }}
              onClearAll={() => {
                clearBuilderConversations(scopeProjectId);
                setConversations([]);
                setActiveConvId(null);
              }}
              onClose={() => setHistoryOpen(false)}
            />
          </div>
        ) : null}

        <div
          className={`min-w-0 space-y-2.5 ${
            historyOpen && inspectorOpen
              ? 'lg:col-span-6 xl:col-span-7'
              : historyOpen || inspectorOpen
                ? 'lg:col-span-9 xl:col-span-9'
                : 'lg:col-span-12'
          }`}
        >
          {!activeConversation ? (
            <>
              <AIBuilderBanner
                webAiActive={webAiActive}
                onOpenWebAi={() => router.push(openWebAiRoute)}
                onOpenWorkspace={() => router.push('/admin/workspace')}
              />

              <section className="space-y-2">
                <h2 className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--dash-text-muted)' }}>
                  Suggested Templates
                </h2>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {AI_BUILDER_TEMPLATES.map((tpl) => (
                    <TemplateCard
                      key={tpl.id}
                      template={tpl}
                      onSelect={() => {
                        setStack(tpl.stack);
                        submitPrompt(tpl.prompt, 'build', tpl.stack);
                      }}
                    />
                  ))}
                </div>
              </section>

              <section className="space-y-2 pb-1">
                <h2 className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--dash-text-muted)' }}>
                  Quick Prompts
                </h2>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {AI_BUILDER_SUGGESTED_PROMPTS.map((p) => (
                    <SuggestedPrompt key={p} label={p} onClick={() => setDraft(p)} />
                  ))}
                </div>
              </section>
            </>
          ) : (
            <div className="space-y-4">
              <div
                className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 rounded-xl border px-3 py-2"
                style={{ backgroundColor: 'var(--dash-surface)', borderColor: 'var(--dash-border)' }}
              >
                <div className="flex items-center justify-between sm:justify-start gap-2 min-w-0">
                  <button
                    type="button"
                    onClick={() => setActiveConvId(null)}
                    className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md border px-2 text-[11px] font-medium whitespace-nowrap cursor-pointer"
                    style={{ borderColor: 'var(--dash-border-strong)', color: 'var(--dash-text)' }}
                  >
                    <ArrowLeft className="h-3 w-3" aria-hidden="true" />
                    Templates
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const md = formatConversationMarkdown(
                        activeConversation,
                        activeProject?.name ?? 'Valdevra Studio'
                      );
                      downloadTextFile(
                        `${activeConversation.title.slice(0, 32).replace(/[^a-zA-Z0-9_-]+/g, '-') || 'blueprint'}.md`,
                        md,
                        'text/markdown;charset=utf-8'
                      );
                    }}
                    className="sm:hidden inline-flex h-7 shrink-0 items-center gap-1 rounded-md border px-2.5 text-[11px] font-medium whitespace-nowrap cursor-pointer"
                    style={{ borderColor: 'var(--dash-border-strong)', color: 'var(--dash-text)' }}
                  >
                    <Download className="h-3 w-3" aria-hidden="true" />
                    Export .md
                  </button>
                  <span className="hidden sm:inline truncate text-xs font-semibold" style={{ color: 'var(--dash-text)' }}>
                    {activeConversation.title}
                  </span>
                </div>
                <span className="sm:hidden truncate text-xs font-semibold" style={{ color: 'var(--dash-text)' }}>
                  {activeConversation.title}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const md = formatConversationMarkdown(
                      activeConversation,
                      activeProject?.name ?? 'Valdevra Studio'
                    );
                    downloadTextFile(
                      `${activeConversation.title.slice(0, 32).replace(/[^a-zA-Z0-9_-]+/g, '-') || 'blueprint'}.md`,
                      md,
                      'text/markdown;charset=utf-8'
                    );
                  }}
                  className="hidden sm:inline-flex h-7 shrink-0 items-center gap-1 rounded-md border px-2.5 text-[11px] font-medium whitespace-nowrap cursor-pointer"
                  style={{ borderColor: 'var(--dash-border-strong)', color: 'var(--dash-text)' }}
                >
                  <Download className="h-3 w-3" aria-hidden="true" />
                  Export .md
                </button>
              </div>
              {activeConversation.messages.map((msg) => (
                <ChatMessage key={msg.id} item={msg} onNavigate={(route) => router.push(route)} />
              ))}
            </div>
          )}

          <PromptComposer
            value={draft}
            onChange={setDraft}
            onSend={() => submitPrompt()}
            onBuildApp={() =>
              submitPrompt(
                draft.trim() || 'Generate a responsive Valdevra.js application structure for the active project.',
                'build'
              )
            }
            stack={stack}
            onStackChange={setStack}
            continuousMode={continuousMode}
            onToggleContinuous={() => setContinuousMode((v) => !v)}
            attachments={attachments}
            onAttachFile={(file) =>
              setAttachments((prev) => [
                ...prev,
                { id: `f-${Date.now()}-${Math.random()}`, name: file.name, kind: 'file', sizeBytes: file.size },
              ])
            }
            onAttachImage={(file) =>
              setAttachments((prev) => [
                ...prev,
                { id: `i-${Date.now()}-${Math.random()}`, name: file.name, kind: 'image', sizeBytes: file.size },
              ])
            }
            onRemoveAttachment={(id) => setAttachments((prev) => prev.filter((a) => a.id !== id))}
            voiceNotice={voiceNotice}
            onVoiceInfo={() =>
              setVoiceNotice('Voice transcription is unavailable until a speech provider is configured in Valdevra Web AI.')
            }
          />
        </div>

        {inspectorOpen ? (
          <div className="hidden lg:block lg:col-span-3 xl:col-span-3 lg:sticky lg:top-16">
            <InspectorPanel
              activeProjectName={activeProject?.name ?? null}
              activeThemeId={activeBucket?.activeThemeId ?? null}
              entriesCount={activeBucket?.entries.length ?? 0}
              enabledPluginsCount={activeBucket?.enabledPlugins.length ?? 0}
              diagnosticsCount={snapshot.diagnostics.length}
              latestFiles={latestAssistantFiles}
              mode={mode}
              stack={stack}
              webAiActive={webAiActive}
              continuousMode={continuousMode}
              onOpenProject={() => activeProject && router.push(cmsRoutes.project(activeProject.id))}
              onOpenWebAi={() => router.push(openWebAiRoute)}
              onClose={() => setInspectorOpen(false)}
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function AIBuilderWorkspace() {
  return <ChatWorkspace />;
}
