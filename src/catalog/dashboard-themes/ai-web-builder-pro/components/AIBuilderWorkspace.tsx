import React, { useRef, useState } from 'react';
import {
  ArrowRight,
  Code2,
  Copy,
  ExternalLink,
  Eye,
  FileCode2,
  History,
  Image as ImageIcon,
  Layers,
  PanelLeftOpen,
  Radio,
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
import { cmsRoutes } from '@/src/core/routes';
import { useValdevraStore } from '@/src/core/store';
import {
  AI_BUILDER_MODES,
  AI_BUILDER_STACKS,
  AI_BUILDER_SUGGESTED_PROMPTS,
  AI_BUILDER_TEMPLATES,
  type AiBuilderModeId,
  type AiBuilderTemplate,
} from '../catalog';

export interface BuilderMessageItem {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  mode?: AiBuilderModeId;
  stack?: string;
  codeSnippet?: { filename: string; language: string; code: string };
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
}: {
  value: AiBuilderModeId;
  onChange: (mode: AiBuilderModeId) => void;
}) {
  return (
    <label className="inline-flex items-center gap-1.5">
      <span className="sr-only">Build mode</span>
      <select
        aria-label="Build mode"
        value={value}
        onChange={(e) => onChange(e.target.value as AiBuilderModeId)}
        className="h-8 rounded-lg border px-2 text-xs font-medium focus:outline-none"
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
        color: webAiActive ? '#22d3ee' : 'var(--dash-text-muted)',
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
      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2.5 sm:px-4"
      style={{ backgroundColor: 'var(--dash-surface)', borderColor: 'var(--dash-border)' }}
    >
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
        <BuildModeSelector value={mode} onChange={onModeChange} />
      </div>

      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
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
      className="rounded-2xl border p-5 sm:p-6 space-y-3"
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
            color: '#22d3ee',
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
      className="flex h-full flex-col justify-between rounded-xl border p-4 text-left transition-colors hover:brightness-105 cursor-pointer"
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
        <h3 className="mt-2.5 text-sm font-semibold" style={{ color: 'var(--dash-text)' }}>
          {template.title}
        </h3>
        <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--dash-text-muted)' }}>
          {template.description}
        </p>
      </div>
      <span
        className="mt-3 inline-flex items-center gap-1 text-xs font-semibold"
        style={{ color: template.accentHex }}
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
}: {
  filename: string;
  language: string;
  code: string;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      className="overflow-hidden rounded-xl border"
      style={{ backgroundColor: 'var(--dash-bg)', borderColor: 'var(--dash-border)' }}
    >
      <div
        className="flex items-center justify-between gap-2 border-b px-3 py-2 text-[11px]"
        style={{ backgroundColor: 'var(--dash-surface-muted)', borderColor: 'var(--dash-border)' }}
      >
        <span className="flex items-center gap-1.5 font-mono truncate" style={{ color: 'var(--dash-text)' }}>
          <FileCode2 className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--dash-accent)' }} aria-hidden="true" />
          {filename}
        </span>
        <div className="flex items-center gap-2 shrink-0">
          <span className="font-mono text-[10px] uppercase" style={{ color: 'var(--dash-text-muted)' }}>
            {language}
          </span>
          <button
            type="button"
            aria-label={`Copy ${filename}`}
            onClick={() => void handleCopy()}
            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium hover:brightness-125 cursor-pointer"
            style={{ color: 'var(--dash-accent)' }}
          >
            <Copy className="h-3 w-3" aria-hidden="true" />
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
      </div>
      <pre className="overflow-x-auto whitespace-pre-wrap break-words p-3 font-mono text-[11px] leading-relaxed" style={{ color: '#e2e8f0' }}>
        {code}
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
          style={{ borderColor: 'var(--dash-accent)', color: 'var(--dash-accent)' }}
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
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <span className="inline-flex items-center gap-1.5 font-semibold" style={{ color: 'var(--dash-accent)' }}>
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            AI Builder Plan
          </span>
          <span className="font-mono tabular-nums" style={{ color: 'var(--dash-text-muted)' }}>
            {item.stack ?? 'Valdevra.js'} · {item.timestamp}
          </span>
        </div>
        <p className="text-sm whitespace-pre-wrap leading-relaxed" style={{ color: 'var(--dash-text)' }}>
          {item.content}
        </p>
        {item.codeSnippet ? (
          <CodePreviewCard
            filename={item.codeSnippet.filename}
            language={item.codeSnippet.language}
            code={item.codeSnippet.code}
          />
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
  onSelect,
  onNew,
  onDelete,
  onClose,
}: {
  conversations: BuilderConversation[];
  activeId: string | null;
  onSelect: (id: string) => void;
  onNew: () => void;
  onDelete: (id: string) => void;
  onClose?: () => void;
}) {
  return (
    <aside
      aria-label="Conversation history"
      className="flex h-full flex-col rounded-xl border p-3 space-y-3"
      style={{ backgroundColor: 'var(--dash-surface)', borderColor: 'var(--dash-border)' }}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--dash-text-muted)' }}>
          History
        </span>
        <div className="flex items-center gap-1">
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

      <div className="space-y-1.5 overflow-y-auto flex-1">
        {conversations.length === 0 ? (
          <p className="py-6 text-center text-xs" style={{ color: 'var(--dash-text-muted)' }}>
            No conversations yet. Start with a prompt or template.
          </p>
        ) : (
          conversations.map((conv) => {
            const active = conv.id === activeId;
            return (
              <div
                key={conv.id}
                className="flex items-center justify-between gap-1 rounded-lg border px-2.5 py-2"
                style={{
                  backgroundColor: active ? 'var(--dash-surface-hover)' : 'var(--dash-surface-muted)',
                  borderColor: active ? 'var(--dash-accent)' : 'var(--dash-border)',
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
                  color: '#c4b5fd',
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
      className="fixed lg:sticky bottom-[calc(3.6rem+env(safe-area-inset-bottom))] lg:bottom-4 inset-x-3 lg:inset-x-auto z-20 rounded-2xl border p-2.5 sm:p-3 shadow-2xl space-y-2"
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
        <p className="text-[11px]" style={{ color: '#fcd34d' }}>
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
          placeholder="Describe the app or blueprint..."
          className="flex-1 min-h-[38px] sm:min-h-[56px] resize-none rounded-xl border px-3 py-2 text-sm leading-snug focus:outline-none"
          style={{
            backgroundColor: 'var(--dash-bg)',
            borderColor: 'var(--dash-border)',
            color: 'var(--dash-text)',
          }}
        />
        <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onBuildApp}
            className="hidden sm:inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold whitespace-nowrap cursor-pointer"
            style={{
              backgroundColor: 'rgba(139, 92, 246, 0.14)',
              borderColor: 'rgba(139, 92, 246, 0.45)',
              color: '#ddd6fe',
            }}
          >
            <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
            Build App
          </button>
          <button
            type="button"
            aria-label="Send prompt"
            disabled={!value.trim()}
            onClick={onSend}
            className="inline-flex h-9 w-9 sm:w-auto items-center justify-center gap-1.5 rounded-lg px-0 sm:px-3.5 text-xs font-semibold disabled:opacity-40 whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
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
  mode,
  stack,
  onOpenProject,
}: {
  activeProjectName: string | null;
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
          <Code2 className="h-3.5 w-3.5" style={{ color: 'var(--dash-accent)' }} aria-hidden="true" />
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
  mode,
  stack,
  webAiActive,
  continuousMode,
  onOpenProject,
  onOpenWebAi,
  onClose,
}: {
  activeProjectName: string | null;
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
        mode={mode}
        stack={stack}
        onOpenProject={onOpenProject}
      />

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
          style={{ borderColor: 'var(--dash-accent)', color: 'var(--dash-accent)' }}
        >
          <PanelLeftOpen className="h-3.5 w-3.5" aria-hidden="true" />
          {webAiActive ? 'Manage Web AI' : 'Activate Web AI'}
        </button>
      </div>
    </aside>
  );
}

function buildPlanResponse(
  prompt: string,
  mode: AiBuilderModeId,
  stack: string,
  projectName: string | null,
  projectId: string | null
): Omit<BuilderMessageItem, 'id' | 'role' | 'timestamp'> {
  const scopeLabel = projectName ? `project "${projectName}"` : 'Valdevra Studio';
  return {
    content: `Blueprint queued locally (${mode} · ${stack}) for ${scopeLabel}. This plan references verified Valdevra public contracts and does not simulate external LLM output. To run live local models, open Valdevra Web AI.`,
    mode,
    stack,
    codeSnippet: {
      filename: 'plan.valdevra.ts',
      language: 'ts',
      code: `export const workspaceBlueprint = {\n  mode: '${mode}',\n  stack: '${stack}',\n  target: '${projectName ?? 'studio-global'}',\n  summary: ${JSON.stringify(prompt.slice(0, 120))},\n  theme: 'ai-web-builder-pro',\n};`,
    },
    previewCard: {
      title: projectName ? `Continue in ${projectName}` : 'Create Isolated Project',
      summary: projectName
        ? 'Apply schemas, themes, and plugins strictly inside this project context.'
        : 'Open the Project Wizard to scaffold a new isolated project.',
      route: projectId ? cmsRoutes.project(projectId) : cmsRoutes.projectNew(),
    },
  };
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
  const [conversations, setConversations] = useState<BuilderConversation[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const idSeqRef = useRef(0);

  if (!snapshot) return null;

  const webAiActive = snapshot.enabledPlugins.includes('valdevra-web-ai');
  const activeProject =
    (snapshot.projects ?? []).find((p) => p.id === (snapshot.activeProjectContextId ?? snapshot.rootProjectId)) ??
    null;

  const activeConversation = conversations.find((c) => c.id === activeConvId) ?? null;

  const formatTime = () =>
    new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  const nextId = (prefix: string) => {
    idSeqRef.current += 1;
    return `${prefix}-${idSeqRef.current}`;
  };

  const submitPrompt = (overrideText?: string, overrideMode?: AiBuilderModeId) => {
    const text = (overrideText ?? draft).trim();
    if (!text) return;
    const useMode = overrideMode ?? mode;
    const now = formatTime();
    const attachSuffix =
      attachments.length > 0 ? `\n\nAttached references: ${attachments.map((a) => a.name).join(', ')}` : '';
    const userMsg: BuilderMessageItem = {
      id: nextId('u'),
      role: 'user',
      content: `${text}${attachSuffix}`,
      timestamp: now,
      mode: useMode,
      stack,
    };
    const reply = buildPlanResponse(text, useMode, stack, activeProject?.name ?? null, activeProject?.id ?? null);
    const assistantMsg: BuilderMessageItem = {
      id: nextId('a'),
      role: 'assistant',
      timestamp: now,
      ...reply,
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
        onOpenWebAi={() =>
          router.push(webAiActive ? '/admin/web-ai' : `${cmsRoutes.catalog('plugins')}?q=Valdevra+Web+AI`)
        }
        onOpenSettings={() => router.push(cmsRoutes.dashboardTheme('appearance'))}
      />

      {/* Responsive 3-panel layout on large desktop */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 items-start">
        {historyOpen ? (
          <div className="lg:col-span-3 xl:col-span-2 lg:sticky lg:top-16 max-h-[70vh]">
            <ConversationHistory
              conversations={conversations}
              activeId={activeConvId}
              onSelect={(id) => {
                setActiveConvId(id);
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
              onClose={() => setHistoryOpen(false)}
            />
          </div>
        ) : null}

        <div
          className={`min-w-0 space-y-4 ${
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
                onOpenWebAi={() =>
                  router.push(webAiActive ? '/admin/web-ai' : `${cmsRoutes.catalog('plugins')}?q=Valdevra+Web+AI`)
                }
                onOpenWorkspace={() => router.push('/admin/workspace')}
              />

              <section className="space-y-2.5">
                <h2 className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--dash-text-muted)' }}>
                  Suggested Templates
                </h2>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {AI_BUILDER_TEMPLATES.map((tpl) => (
                    <TemplateCard
                      key={tpl.id}
                      template={tpl}
                      onSelect={() => {
                        setStack(tpl.stack);
                        submitPrompt(tpl.prompt, 'build');
                      }}
                    />
                  ))}
                </div>
              </section>

              <section className="space-y-2.5">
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
              mode={mode}
              stack={stack}
              webAiActive={webAiActive}
              continuousMode={continuousMode}
              onOpenProject={() => activeProject && router.push(cmsRoutes.project(activeProject.id))}
              onOpenWebAi={() =>
                router.push(webAiActive ? '/admin/web-ai' : `${cmsRoutes.catalog('plugins')}?q=Valdevra+Web+AI`)
              }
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
