import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  Palette,
  Plug,
  RotateCcw,
  Search,
  Settings,
  ShieldCheck,
} from '@/src/valdevra/iconsReact';
import {
  API_VERSION,
  MANDATORY_EXTENSION_NOTICE,
  MANDATORY_THEME_SLOTS,
  STANDARD_CSS_TOKENS,
  STANDARD_ERROR_CODES_DOCS,
  STANDARD_PLUGIN_API_DOCS,
  STANDARD_PLUGIN_STRUCTURE,
  STANDARD_THEME_PROPS_DOCS,
  STANDARD_THEME_STRUCTURE,
  buildCompleteSdkHandbookMarkdown,
  buildFolderStructureSpecMarkdown,
  buildMandatoryComplianceNoticeMarkdown,
  buildPluginIntegrationGuideMarkdown,
  buildThemeIntegrationGuideMarkdown,
} from '@cmsvaldevra/sdk';
import { navigateWithValdevra } from '@/src/core/navigation';
import { cmsRoutes, type DocsChapterRouteId } from '@/src/core/routes';
import { useValdevraStore } from '@/src/core/store';
import { ExtensionComplianceNotice } from './ExtensionComplianceNotice';
import { AiBuilderPromptsBar } from './docs/AiBuilderPromptsBar';
import {
  AI_BUILDER_PROMPTS,
  buildPluginSpecialistPrompt,
  buildThemeSpecialistPrompt,
  copyTextToClipboard,
} from './docs/aiPromptBuilders';
import { CodeSnippetBlock } from './docs/CodeSnippetBlock';
import {
  ARCHITECTURE_OVERVIEW_ASCII,
  DECISION_COMPARISON,
  DEVELOPER_FAQ,
  FRONTEND_SLOTS_WIREFRAME,
  HOOKS_DOC_LIST,
  INSTALL_METHODS,
  LIFECYCLE_STAGES,
  PERMISSIONS_GLOSSARY,
  PLUGIN_FOLDER_ASCII,
  PLUGIN_STEP_BY_STEP,
  PRE_SUBMIT_CHECKLIST,
  SLOTS_DOC_LIST,
  THEME_FOLDER_ASCII,
  THEME_STEP_BY_STEP,
  buildCompleteBeginnerToProGuideMarkdown,
  getSamplePluginPackageJson,
  getSampleThemePackageJson,
} from './docs/docsGuideContent';

type DocsChapterId =
  | 'all'
  | 'start'
  | 'plugin-guide'
  | 'theme-guide'
  | 'sdk-api'
  | 'concepts'
  | 'security'
  | 'faq';

const DOCS_CHAPTERS: readonly { id: DocsChapterId; label: string }[] = [
  { id: 'all', label: 'Read All' },
  { id: 'start', label: 'Getting Started' },
  { id: 'plugin-guide', label: 'Build a Plugin' },
  { id: 'theme-guide', label: 'Build a Theme' },
  { id: 'sdk-api', label: 'SDK API Explorer' },
  { id: 'concepts', label: 'Slots, Hooks & Permissions' },
  { id: 'security', label: 'Security & Verification' },
  { id: 'faq', label: 'Rejections & FAQ' },
];

const BLOCKED_NETWORK_APIS = [
  'fetch()',
  'XMLHttpRequest',
  'WebSocket',
  'EventSource',
  'navigator.sendBeacon()',
  'axios',
] as const;

const EXTERNAL_API_SAFE_SNIPPET = `// Read-only visual allowlist check inside a plugin (requires "settings:read")
const approved = api.settings.getAllowedExternalApis();
const candidateUrl = 'https://api.example.com/v1/feed';

if (!api.security.isExternalApiAllowed(candidateUrl)) {
  api.logger.warn('Blocked: endpoint is not enabled in Admin → Settings → External APIs.');
  return;
}

api.logger.info('Endpoint verified against visual Settings allowlist', {
  enabledCount: approved.length,
});`;

const HOOK_EXAMPLE_SNIPPET = `// Example: Require a non-empty excerpt before any post can be published
api.hooks.addFilter('content:beforeSave', (entry) => {
  if (entry.status === 'published' && entry.typeId === 'post') {
    const excerpt = String(entry.fields?.excerpt ?? '').trim();
    if (!excerpt) {
      throw new Error('Please add an excerpt before publishing this article.');
    }
  }
  return entry;
});

// Example: React after a content entry is saved
api.hooks.addAction('content:afterSave', ({ entry }) => {
  api.ui.notify(\`Saved "\${entry.title}" successfully.\`, 'success');
});`;

function navigateAdmin(path: string) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('valdevra:navigate', { detail: path }));
  }
}

function downloadMarkdown(filename: string, content: string) {
  if (typeof window === 'undefined') return;
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

interface DocsHubViewProps {
  initialChapter?: DocsChapterRouteId;
}

export function DocsHubView({ initialChapter = 'all' }: DocsHubViewProps) {
  const { snapshot } = useValdevraStore();
  const [chapter, setChapter] = useState<DocsChapterId>(initialChapter);
  const [prevInitialChapter, setPrevInitialChapter] = useState<DocsChapterRouteId>(initialChapter);

  if (initialChapter !== prevInitialChapter) {
    setPrevInitialChapter(initialChapter);
    setChapter(initialChapter);
  }

  const selectChapter = (next: DocsChapterId) => {
    setChapter(next);
    navigateWithValdevra(cmsRoutes.docs(next));
  };
  const [query, setQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showPluginJson, setShowPluginJson] = useState(false);
  const [showThemeJson, setShowThemeJson] = useState(false);
  const [expandedApiId, setExpandedApiId] = useState<string | null>(
    STANDARD_PLUGIN_API_DOCS[0]?.id ?? null
  );
  const [expandedFaqId, setExpandedFaqId] = useState<string | null>(DEVELOPER_FAQ[0]?.id ?? null);
  const [permissionCategory, setPermissionCategory] = useState<string>('All');
  const [checklistMode, setChecklistMode] = useState<'plugin' | 'theme'>('plugin');
  const [checkedIds, setCheckedIds] = useState<Record<string, boolean>>({});

  const q = query.trim().toLowerCase();

  const samplePluginJson = useMemo(() => getSamplePluginPackageJson(), []);
  const sampleThemeJson = useMemo(() => getSampleThemePackageJson(), []);

  const handleCopy = async (id: string, text: string) => {
    const ok = await copyTextToClipboard(text);
    if (ok) {
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    }
  };

  const toggleChecklist = (id: string) => {
    setCheckedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  // Filtered datasets
  const filteredPluginFiles = useMemo(
    () =>
      STANDARD_PLUGIN_STRUCTURE.filter(
        (e) =>
          !q ||
          e.path.toLowerCase().includes(q) ||
          e.purpose.toLowerCase().includes(q) ||
          (e.required ? 'required' : 'optional').includes(q)
      ),
    [q]
  );

  const filteredPluginSteps = useMemo(
    () =>
      PLUGIN_STEP_BY_STEP.filter(
        (s) =>
          !q ||
          s.title.toLowerCase().includes(q) ||
          s.summary.toLowerCase().includes(q) ||
          s.filePath.toLowerCase().includes(q) ||
          s.whyItMatters.toLowerCase().includes(q) ||
          (s.code ?? '').toLowerCase().includes(q)
      ),
    [q]
  );

  const filteredThemeFiles = useMemo(
    () =>
      STANDARD_THEME_STRUCTURE.filter(
        (e) =>
          !q ||
          e.path.toLowerCase().includes(q) ||
          e.purpose.toLowerCase().includes(q) ||
          (e.required ? 'required' : 'optional').includes(q)
      ),
    [q]
  );

  const filteredThemeSteps = useMemo(
    () =>
      THEME_STEP_BY_STEP.filter(
        (s) =>
          !q ||
          s.title.toLowerCase().includes(q) ||
          s.summary.toLowerCase().includes(q) ||
          s.filePath.toLowerCase().includes(q) ||
          s.whyItMatters.toLowerCase().includes(q) ||
          (s.code ?? '').toLowerCase().includes(q)
      ),
    [q]
  );

  const filteredCssTokens = useMemo(
    () =>
      STANDARD_CSS_TOKENS.filter(
        (t) =>
          !q ||
          t.variable.toLowerCase().includes(q) ||
          t.tokenPath.toLowerCase().includes(q) ||
          t.purpose.toLowerCase().includes(q)
      ),
    [q]
  );

  const filteredApiDocs = useMemo(
    () =>
      STANDARD_PLUGIN_API_DOCS.filter(
        (doc) =>
          !q ||
          doc.namespace.toLowerCase().includes(q) ||
          doc.title.toLowerCase().includes(q) ||
          doc.permission.toLowerCase().includes(q) ||
          doc.description.toLowerCase().includes(q) ||
          doc.signature.toLowerCase().includes(q)
      ),
    [q]
  );

  const permissionCategories = useMemo(
    () => ['All', ...Array.from(new Set(PERMISSIONS_GLOSSARY.map((p) => p.category)))],
    []
  );

  const filteredPermissions = useMemo(
    () =>
      PERMISSIONS_GLOSSARY.filter((p) => {
        if (permissionCategory !== 'All' && p.category !== permissionCategory) return false;
        if (!q) return true;
        return (
          p.permission.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          p.purpose.toLowerCase().includes(q) ||
          p.methods.toLowerCase().includes(q)
        );
      }),
    [permissionCategory, q]
  );

  const filteredSlots = useMemo(
    () =>
      SLOTS_DOC_LIST.filter(
        (s) =>
          !q ||
          s.name.toLowerCase().includes(q) ||
          s.surface.toLowerCase().includes(q) ||
          s.location.toLowerCase().includes(q) ||
          s.bestUsedFor.toLowerCase().includes(q)
      ),
    [q]
  );

  const filteredHooks = useMemo(
    () =>
      HOOKS_DOC_LIST.filter(
        (h) =>
          !q ||
          h.name.toLowerCase().includes(q) ||
          h.kind.toLowerCase().includes(q) ||
          h.whenFired.toLowerCase().includes(q) ||
          h.exampleUse.toLowerCase().includes(q)
      ),
    [q]
  );

  const filteredGates = useMemo(
    () =>
      MANDATORY_EXTENSION_NOTICE.gates.filter(
        (g) =>
          !q ||
          g.title.toLowerCase().includes(q) ||
          g.description.toLowerCase().includes(q) ||
          g.blocksOn.toLowerCase().includes(q)
      ),
    [q]
  );

  const filteredErrorCodes = useMemo(
    () =>
      STANDARD_ERROR_CODES_DOCS.filter(
        (e) =>
          !q ||
          e.code.toLowerCase().includes(q) ||
          e.errorClass.toLowerCase().includes(q) ||
          e.trigger.toLowerCase().includes(q) ||
          e.recovery.toLowerCase().includes(q)
      ),
    [q]
  );

  const filteredRejections = useMemo(
    () =>
      MANDATORY_EXTENSION_NOTICE.commonRejections.filter(
        (r) =>
          !q ||
          r.issue.toLowerCase().includes(q) ||
          r.whyBlocked.toLowerCase().includes(q) ||
          r.fix.toLowerCase().includes(q)
      ),
    [q]
  );

  const filteredFaq = useMemo(
    () =>
      DEVELOPER_FAQ.filter(
        (f) =>
          !q ||
          f.question.toLowerCase().includes(q) ||
          f.answer.toLowerCase().includes(q)
      ),
    [q]
  );

  const activeChecklistItems = useMemo(
    () =>
      PRE_SUBMIT_CHECKLIST.filter(
        (item) => item.target === 'both' || item.target === checklistMode
      ),
    [checklistMode]
  );

  const completedChecklistCount = activeChecklistItems.filter((item) => checkedIds[item.id]).length;

  const totalExternalApis = snapshot?.externalApis.length ?? 0;
  const enabledExternalApis = snapshot?.externalApis.filter((a) => a.enabled).length ?? 0;

  const showStart = chapter === 'all' || chapter === 'start';
  const showPlugin = chapter === 'all' || chapter === 'plugin-guide';
  const showTheme = chapter === 'all' || chapter === 'theme-guide';
  const showApi = chapter === 'all' || chapter === 'sdk-api';
  const showConcepts = chapter === 'all' || chapter === 'concepts';
  const showSecurity = chapter === 'all' || chapter === 'security';
  const showFaq = chapter === 'all' || chapter === 'faq';

  const startMatches =
    !q ||
    'getting started architecture microkernel core boundary install upload zip drop-in window.valdevracms portable valdevra.json'.includes(
      q
    );

  const policyMatches =
    !q ||
    'local-only external api settings https sdk @cmsvaldevra/sdk fetch xhr websocket axios permissions allowlist'.includes(
      q
    ) ||
    BLOCKED_NETWORK_APIS.some((name) => name.toLowerCase().includes(q));

  const hasVisibleResults =
    (showStart && startMatches) ||
    (showPlugin && (filteredPluginFiles.length > 0 || filteredPluginSteps.length > 0)) ||
    (showTheme &&
      (filteredThemeFiles.length > 0 ||
        filteredThemeSteps.length > 0 ||
        filteredCssTokens.length > 0)) ||
    (showApi && filteredApiDocs.length > 0) ||
    (showConcepts &&
      (filteredPermissions.length > 0 || filteredSlots.length > 0 || filteredHooks.length > 0)) ||
    (showSecurity &&
      (policyMatches || filteredGates.length > 0 || filteredErrorCodes.length > 0)) ||
    (showFaq && (filteredRejections.length > 0 || filteredFaq.length > 0));

  const offlineDocs = useMemo(
    () => [
      ...AI_BUILDER_PROMPTS.map((prompt) => ({
        id: `prompt-${prompt.id}`,
        label: `${prompt.title} (${prompt.modeLabel})`,
        filename: prompt.filename,
        meta: prompt.includes,
        build: prompt.build,
      })),
      {
        id: 'complete-guide',
        label: 'Complete Beginner-to-Pro Developer Guide',
        filename: `CMSVALDEVRA-COMPLETE-BUILDER-GUIDE-v${API_VERSION}.md`,
        meta: 'Full step-by-step plugin & theme tutorials, diagrams, permissions, slots, hooks, tokens & FAQ',
        build: buildCompleteBeginnerToProGuideMarkdown,
      },
      {
        id: 'notice',
        label: 'Mandatory Compliance Notice',
        filename: 'CMSVALDEVRA-EXTENSION-COMPLIANCE-NOTICE.md',
        meta: '4 non-negotiable acceptance rules, folder contracts & 6 verification gates',
        build: buildMandatoryComplianceNoticeMarkdown,
      },
      {
        id: 'handbook',
        label: 'Complete SDK API Handbook',
        filename: `CMSVALDEVRA-SDK-HANDBOOK-v${API_VERSION}.md`,
        meta: `${STANDARD_PLUGIN_API_DOCS.length} API namespaces & full TypeScript contracts`,
        build: buildCompleteSdkHandbookMarkdown,
      },
      {
        id: 'folders',
        label: 'Folder Structure Specification',
        filename: 'CMSVALDEVRA-FOLDER-SPEC.md',
        meta: 'Required vs optional plugin & theme files',
        build: buildFolderStructureSpecMarkdown,
      },
      {
        id: 'plugin-guide',
        label: 'Plugin Integration Guide',
        filename: 'CMSVALDEVRA-PLUGIN-GUIDE.md',
        meta: 'Hooks, slots, settings & permissions summary',
        build: buildPluginIntegrationGuideMarkdown,
      },
      {
        id: 'theme-guide',
        label: 'Theme Integration Guide',
        filename: 'CMSVALDEVRA-THEME-GUIDE.md',
        meta: '15 scoped tokens & 6 mandatory frontend slots',
        build: buildThemeIntegrationGuideMarkdown,
      },
    ],
    []
  );

  return (
    <div className="space-y-8">
      {/* Big Prominent Mandatory Compliance Notice */}
      <ExtensionComplianceNotice variant="full" onNavigate={navigateAdmin} />

      {/* Quiet Inline Reference Facts Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 rounded-lg border border-slate-200 bg-white">
        <div className="px-5 py-3.5">
          <p className="font-mono text-lg font-bold tabular-nums text-slate-900">
            {STANDARD_PLUGIN_API_DOCS.length}
          </p>
          <p className="text-xs text-slate-600">Official SDK API namespaces</p>
        </div>
        <div className="px-5 py-3.5">
          <p className="font-mono text-lg font-bold tabular-nums text-slate-900">
            {PERMISSIONS_GLOSSARY.length}
          </p>
          <p className="text-xs text-slate-600">RBAC plugin permissions</p>
        </div>
        <div className="px-5 py-3.5">
          <p className="font-mono text-lg font-bold tabular-nums text-slate-900">
            {SLOTS_DOC_LIST.length} / {STANDARD_CSS_TOKENS.length}
          </p>
          <p className="text-xs text-slate-600">UI slots &amp; theme CSS tokens</p>
        </div>
        <div className="px-5 py-3.5">
          <p className="font-mono text-lg font-bold tabular-nums text-slate-900">
            6 / 0
          </p>
          <p className="text-xs text-slate-600">Verification gates · Backend APIs</p>
        </div>
      </div>

      {/* One-Click External AI Builder Prompts (All-in-One + Plugin & Theme Special Modes) */}
      <AiBuilderPromptsBar onDownload={downloadMarkdown} />

      {/* Chapter Navigation & Live Search Toolbar */}
      <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 2xl:flex-row 2xl:items-center 2xl:justify-between">
        <div
          role="tablist"
          aria-label="Documentation chapters"
          className="flex items-center gap-1 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0"
        >
          {DOCS_CHAPTERS.map((item) => {
            const active = chapter === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => selectChapter(item.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 ${
                  active
                    ? 'bg-slate-900 text-white font-semibold'
                    : 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:max-w-sm 2xl:w-72 shrink-0">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Filter documentation rules and files"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search tutorials, APIs, permissions, errors..."
            className="w-full rounded-md border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
          />
        </div>
      </div>

      {/* Empty Search State */}
      {!hasVisibleResults ? (
        <div className="rounded-lg border border-slate-200 bg-white px-6 py-12 text-center space-y-3">
          <p className="text-sm font-semibold text-slate-900">
            No documentation entries match &ldquo;{query}&rdquo;
          </p>
          <p className="text-xs text-slate-600">
            Clear your search or switch to Read All to browse every guide, API method, permission,
            and verification rule.
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              selectChapter('all');
              setPermissionCategory('All');
            }}
            className="inline-flex items-center rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
          >
            Reset Filters
          </button>
        </div>
      ) : null}

      {/* ================================================================= */}
      {/* CHAPTER 1: GETTING STARTED & HOW CMSVALDEVRA PRO WORKS            */}
      {/* ================================================================= */}
      {showStart && startMatches ? (
        <section
          aria-labelledby="docs-getting-started"
          className="rounded-lg border border-slate-200 bg-white overflow-hidden"
        >
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 px-6 py-5">
            <div className="space-y-1">
              <p className="font-mono text-[11px] text-slate-500">
                Chapter 01 · Beginner Overview · 3 min read
              </p>
              <h2 id="docs-getting-started" className="text-lg font-bold text-slate-900">
                How ValdevraCMS Pro Works &amp; Where to Start
              </h2>
              <p className="text-sm text-slate-600 max-w-3xl leading-relaxed">
                ValdevraCMS Pro uses a <strong>microkernel architecture</strong>. The core handles
                storage, security, users, and routing. Your plugins and themes sit completely
                outside the core and talk to it through one frozen package:{' '}
                <code className="font-mono text-xs font-medium text-slate-900">
                  @cmsvaldevra/sdk
                </code>
                . That means you never edit core files, and your work keeps running safely across
                future CMS upgrades.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                downloadMarkdown(
                  `CMSVALDEVRA-COMPLETE-BUILDER-GUIDE-v${API_VERSION}.md`,
                  buildCompleteBeginnerToProGuideMarkdown()
                )
              }
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Download Full Guide (.md)</span>
            </button>
          </div>

          {/* Visual Architecture Diagram */}
          <CodeSnippetBlock
            title="ValdevraCMS Pro Isolated Architecture Diagram"
            language="diagram"
            code={ARCHITECTURE_OVERVIEW_ASCII}
            tone="light"
          />

          {/* Plugin vs Theme vs Portable JSON Decision Table */}
          <div className="px-6 py-5 space-y-3 border-b border-slate-200">
            <div className="space-y-0.5">
              <h3 className="text-sm font-semibold text-slate-900">
                Should I build a Plugin, a Theme, or a Portable Package?
              </h3>
              <p className="text-xs text-slate-600">
                Pick the right format before creating files so your extension fits cleanly into the
                CMS.
              </p>
            </div>
            <div className="overflow-x-auto -mx-6 px-6">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-y border-slate-200 bg-slate-50 text-slate-600">
                    <th className="py-2.5 pr-4 font-semibold w-40">Comparison</th>
                    <th className="py-2.5 px-4 font-semibold">Plugin (Features)</th>
                    <th className="py-2.5 px-4 font-semibold">Theme (Design)</th>
                    <th className="py-2.5 pl-4 font-semibold">Portable .valdevra.json</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {DECISION_COMPARISON.map((row) => (
                    <tr key={row.aspect}>
                      <td className="py-3 pr-4 font-semibold text-slate-900 align-top">
                        {row.aspect}
                      </td>
                      <td className="py-3 px-4 text-slate-600 leading-relaxed align-top">
                        {row.plugin}
                      </td>
                      <td className="py-3 px-4 text-slate-600 leading-relaxed align-top">
                        {row.theme}
                      </td>
                      <td className="py-3 pl-4 text-slate-600 leading-relaxed align-top">
                        {row.portable}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* 3 Ways to Install an External Extension */}
          <div className="grid grid-cols-1 lg:grid-cols-3 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
            {INSTALL_METHODS.map((method) => (
              <div key={method.step} className="p-6 space-y-3">
                <div className="space-y-0.5">
                  <p className="font-mono text-[11px] font-semibold tabular-nums text-amber-700">
                    Method {method.step}
                  </p>
                  <h3 className="text-sm font-semibold text-slate-900">{method.title}</h3>
                  <p className="text-xs text-slate-500">{method.audience}</p>
                </div>
                <ol className="space-y-2 text-xs text-slate-600 leading-relaxed list-decimal pl-4">
                  {method.steps.map((stepText) => (
                    <li key={stepText}>{stepText}</li>
                  ))}
                </ol>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* ================================================================= */}
      {/* CHAPTER 2: STEP-BY-STEP GUIDE — BUILD A PLUGIN                    */}
      {/* ================================================================= */}
      {showPlugin && (filteredPluginFiles.length > 0 || filteredPluginSteps.length > 0) ? (
        <section
          aria-labelledby="docs-plugin-guide"
          className="rounded-lg border border-slate-200 bg-white overflow-hidden"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 px-6 py-5">
            <div className="space-y-1">
              <p className="font-mono text-[11px] text-slate-500">
                Chapter 02 · Plugin Tutorial · 6 Copy-Ready Steps
              </p>
              <h2 id="docs-plugin-guide" className="text-lg font-bold text-slate-900">
                How to Build a Plugin from Scratch
              </h2>
              <p className="text-sm text-slate-600 max-w-3xl leading-relaxed">
                Follow these 6 exact steps to build a compliant plugin (
                <code className="font-mono text-xs text-slate-900">acme-reading-guide</code>) with
                a manifest, auto-generated admin settings, a theme-aware widget, lifecycle hooks,
                and an isolated unit test.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void handleCopy('plugin-ai-prompt', buildPluginSpecialistPrompt())}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-50 whitespace-nowrap"
              >
                {copiedId === 'plugin-ai-prompt' ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                    <span>Copied Plugin Prompt</span>
                  </>
                ) : (
                  <>
                    <Plug className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Plugin AI Prompt</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => void handleCopy('plugin-spec', buildFolderStructureSpecMarkdown())}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                {copiedId === 'plugin-spec' ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                    <span>Copied Spec</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Copy Folder Spec</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => navigateAdmin('/admin/api')}
                className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
              >
                <span>Open Scaffold Builder</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Visual Folder Tree */}
          <CodeSnippetBlock
            title="Exact Plugin Folder Structure — src/plugins/<plugin-id>/"
            language="tree"
            code={PLUGIN_FOLDER_ASCII}
            tone="light"
          />

          {/* File-by-File Table */}
          {filteredPluginFiles.length > 0 ? (
            <div className="overflow-x-auto border-b border-slate-200">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                    <th className="px-6 py-2.5 font-semibold w-56">File or Folder</th>
                    <th className="px-4 py-2.5 font-semibold w-28">Status</th>
                    <th className="px-6 py-2.5 font-semibold">Required Responsibility</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredPluginFiles.map((entry) => (
                    <tr key={entry.path} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-6 py-3 font-mono text-[12px] font-medium text-slate-900 whitespace-nowrap">
                        {entry.path}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={
                            entry.required ? 'font-semibold text-amber-800' : 'text-slate-500'
                          }
                        >
                          {entry.required ? 'Required' : 'Optional'}
                        </span>
                      </td>
                      <td className="px-6 py-3 text-slate-600 leading-relaxed">{entry.purpose}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}

          {/* 6 Detailed Walkthrough Steps */}
          <div className="divide-y divide-slate-200">
            {filteredPluginSteps.map((step) => (
              <article key={step.id} className="px-6 py-6 space-y-4">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                    <span className="font-mono font-semibold tabular-nums text-amber-700">
                      {step.step}
                    </span>
                    <span className="text-slate-300" aria-hidden="true">
                      ·
                    </span>
                    <code className="font-mono text-[11px] text-slate-600">{step.filePath}</code>
                  </div>
                  <h3 className="text-base font-semibold text-slate-900">{step.title}</h3>
                  <p className="text-sm text-slate-600 leading-relaxed max-w-4xl">{step.summary}</p>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs bg-slate-50 border border-slate-200 rounded-md p-4">
                  <div className="space-y-1">
                    <p className="font-semibold text-slate-900">Why this matters</p>
                    <p className="text-slate-600 leading-relaxed">{step.whyItMatters}</p>
                  </div>
                  <div className="space-y-1">
                    <p className="font-semibold text-slate-900">Key rules to remember</p>
                    <ul className="space-y-1 text-slate-600 list-disc pl-4 leading-relaxed">
                      {step.tips.map((tip) => (
                        <li key={tip}>{tip}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                {step.code ? (
                  <CodeSnippetBlock
                    title={step.filePath}
                    language={step.language}
                    code={step.code}
                  />
                ) : null}
              </article>
            ))}
          </div>

          {/* Expandable Real Portable Plugin Package Example */}
          <div className="border-t border-slate-200 bg-slate-50 px-6 py-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <p className="text-xs font-semibold text-slate-900">
                  Complete Portable Plugin Example (package.valdevra.json)
                </p>
                <p className="text-xs text-slate-600">
                  Paste or upload this exact JSON format inside Admin → Plugins → Upload Plugin for
                  instant browser-only installation.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPluginJson((prev) => !prev)}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100 whitespace-nowrap"
              >
                {showPluginJson ? (
                  <>
                    <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Hide JSON Example</span>
                  </>
                ) : (
                  <>
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>View JSON Example</span>
                  </>
                )}
              </button>
            </div>
            {showPluginJson ? (
              <CodeSnippetBlock
                title="acme-reading-guide.valdevra.json"
                language="json"
                code={samplePluginJson}
              />
            ) : null}
          </div>
        </section>
      ) : null}

      {/* ================================================================= */}
      {/* CHAPTER 3: STEP-BY-STEP GUIDE — BUILD A THEME                     */}
      {/* ================================================================= */}
      {showTheme &&
      (filteredThemeFiles.length > 0 ||
        filteredThemeSteps.length > 0 ||
        filteredCssTokens.length > 0) ? (
        <section
          aria-labelledby="docs-theme-guide"
          className="rounded-lg border border-slate-200 bg-white overflow-hidden"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 px-6 py-5">
            <div className="space-y-1">
              <p className="font-mono text-[11px] text-slate-500">
                Chapter 03 · Theme Tutorial · 6 Copy-Ready Steps · 15 Tokens · 7 Templates
              </p>
              <h2 id="docs-theme-guide" className="text-lg font-bold text-slate-900">
                How to Build a Theme from Scratch
              </h2>
              <p className="text-sm text-slate-600 max-w-3xl leading-relaxed">
                Themes control typography, colors, spacing, and page layout without touching stored
                content or breaking active plugins. Every theme lives in{' '}
                <code className="font-mono text-xs text-slate-900">src/themes/&lt;theme-id&gt;/</code>{' '}
                and scopes its CSS strictly to{' '}
                <code className="font-mono text-xs text-slate-900">
                  [data-valdevra-surface=&quot;frontend&quot;]
                </code>
                .
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void handleCopy('theme-ai-prompt', buildThemeSpecialistPrompt())}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-50 whitespace-nowrap"
              >
                {copiedId === 'theme-ai-prompt' ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                    <span>Copied Theme Prompt</span>
                  </>
                ) : (
                  <>
                    <Palette className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Theme AI Prompt</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => navigateAdmin(cmsRoutes.api('theme-api'))}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <span>Inspect Theme API &amp; Auditor</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          <CodeSnippetBlock
            title="Exact Theme Folder Structure — src/themes/<theme-id>/"
            language="tree"
            code={THEME_FOLDER_ASCII}
            tone="light"
          />

          {/* Theme Folder Table */}
          {filteredThemeFiles.length > 0 ? (
            <div className="overflow-x-auto border-b border-slate-200">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                    <th className="px-6 py-2.5 font-semibold w-56">File or Folder</th>
                    <th className="px-4 py-2.5 font-semibold w-28">Status</th>
                    <th className="px-6 py-2.5 font-semibold">Required Responsibility</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredThemeFiles.map((entry) => (
                    <tr key={entry.path} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-6 py-3 font-mono text-[12px] font-medium text-slate-900 whitespace-nowrap">
                        {entry.path}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={
                            entry.required ? 'font-semibold text-amber-800' : 'text-slate-500'
                          }
                        >
                          {entry.required ? 'Required' : 'Optional'}
                        </span>
                      </td>
                      <td className="px-6 py-3 text-slate-600 leading-relaxed">{entry.purpose}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}

          {/* 6 Theme Walkthrough Steps */}
          <div className="divide-y divide-slate-200">
            {filteredThemeSteps.map((step) => (
              <article key={step.id} className="px-6 py-6 space-y-4">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                    <span className="font-mono font-semibold tabular-nums text-amber-700">
                      {step.step}
                    </span>
                    <span className="text-slate-300" aria-hidden="true">
                      ·
                    </span>
                    <code className="font-mono text-[11px] text-slate-600">{step.filePath}</code>
                  </div>
                  <h3 className="text-base font-semibold text-slate-900">{step.title}</h3>
                  <p className="text-sm text-slate-600 leading-relaxed max-w-4xl">{step.summary}</p>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs bg-slate-50 border border-slate-200 rounded-md p-4">
                  <div className="space-y-1">
                    <p className="font-semibold text-slate-900">Why this matters</p>
                    <p className="text-slate-600 leading-relaxed">{step.whyItMatters}</p>
                  </div>
                  <div className="space-y-1">
                    <p className="font-semibold text-slate-900">Key rules to remember</p>
                    <ul className="space-y-1 text-slate-600 list-disc pl-4 leading-relaxed">
                      {step.tips.map((tip) => (
                        <li key={tip}>{tip}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                {step.code ? (
                  <CodeSnippetBlock
                    title={step.filePath}
                    language={step.language}
                    code={step.code}
                  />
                ) : null}
              </article>
            ))}
          </div>

          {/* All 15 Scoped Theme CSS Variables */}
          {filteredCssTokens.length > 0 ? (
            <div className="border-t border-slate-200">
              <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 space-y-0.5">
                <h3 className="text-sm font-semibold text-slate-900">
                  All {STANDARD_CSS_TOKENS.length} Required Scoped Theme CSS Tokens
                </h3>
                <p className="text-xs text-slate-600">
                  Every property in <code className="font-mono text-slate-900">tokens.ts</code> is
                  injected automatically as a scoped variable so both your templates and third-party
                  plugins share one cohesive palette and typography scale.
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-white text-slate-500">
                      <th className="px-6 py-2.5 font-semibold w-56">CSS Variable</th>
                      <th className="px-4 py-2.5 font-semibold w-64">tokens.ts Path</th>
                      <th className="px-6 py-2.5 font-semibold">Where It Applies</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredCssTokens.map((token) => (
                      <tr key={token.variable} className="hover:bg-slate-50/70 transition-colors">
                        <td className="px-6 py-2.5 font-mono text-[12px] font-medium text-slate-900 whitespace-nowrap">
                          {token.variable}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                          {token.tokenPath}
                        </td>
                        <td className="px-6 py-2.5 text-slate-600">{token.purpose}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}

          {/* Template Props Summary */}
          {!q ? (
            <div className="border-t border-slate-200">
              <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 space-y-0.5">
                <h3 className="text-sm font-semibold text-slate-900">
                  Props Passed Automatically to Every Theme Template
                </h3>
                <p className="text-xs text-slate-600">
                  ValdevraCMS Pro hydrates your templates with typed site data, menus, locale,
                  customizer settings, and XSS sanitizers.
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-white text-slate-500">
                      <th className="px-6 py-2.5 font-semibold w-44">Prop</th>
                      <th className="px-4 py-2.5 font-semibold w-60">Type</th>
                      <th className="px-6 py-2.5 font-semibold">Description</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {STANDARD_THEME_PROPS_DOCS.map((p) => (
                      <tr key={p.prop} className="hover:bg-slate-50/70 transition-colors">
                        <td className="px-6 py-2.5 font-mono text-[12px] font-medium text-slate-900 whitespace-nowrap">
                          {p.prop}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-[11px] text-slate-600">
                          {p.type}
                        </td>
                        <td className="px-6 py-2.5 text-slate-600 leading-relaxed">
                          {p.purpose}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}

          {/* Expandable Portable Theme JSON Example */}
          <div className="border-t border-slate-200 bg-slate-50 px-6 py-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <p className="text-xs font-semibold text-slate-900">
                  Complete Portable Theme Example (package.valdevra.json)
                </p>
                <p className="text-xs text-slate-600">
                  Upload inside Admin → Themes → Upload Theme to install and customize a theme
                  without touching source files.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowThemeJson((prev) => !prev)}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100 whitespace-nowrap"
              >
                {showThemeJson ? (
                  <>
                    <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Hide JSON Example</span>
                  </>
                ) : (
                  <>
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>View JSON Example</span>
                  </>
                )}
              </button>
            </div>
            {showThemeJson ? (
              <CodeSnippetBlock
                title="acme-journal.valdevra.json"
                language="json"
                code={sampleThemeJson}
              />
            ) : null}
          </div>
        </section>
      ) : null}

      {/* ================================================================= */}
      {/* CHAPTER 4: INTERACTIVE SDK API EXPLORER (ALL 27 NAMESPACES)       */}
      {/* ================================================================= */}
      {showApi && filteredApiDocs.length > 0 ? (
        <section
          aria-labelledby="docs-sdk-explorer"
          className="rounded-lg border border-slate-200 bg-white overflow-hidden"
        >
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 px-6 py-5">
            <div className="space-y-1">
              <p className="font-mono text-[11px] text-slate-500">
                Chapter 04 · Interactive Reference ·{' '}
                <span className="tabular-nums">
                  {filteredApiDocs.length} of {STANDARD_PLUGIN_API_DOCS.length}
                </span>{' '}
                namespaces
              </p>
              <h2 id="docs-sdk-explorer" className="text-lg font-bold text-slate-900">
                Official <code className="font-mono text-base">@cmsvaldevra/sdk</code> API Explorer
              </h2>
              <p className="text-sm text-slate-600 max-w-3xl">
                Click any API namespace below to read its plain-English description, required
                permission, exact TypeScript signature, and a copy-ready code example.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleCopy('sdk-handbook', buildCompleteSdkHandbookMarkdown())}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              {copiedId === 'sdk-handbook' ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                  <span>Copied Handbook</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Copy Full API Handbook</span>
                </>
              )}
            </button>
          </div>

          <div className="divide-y divide-slate-200">
            {filteredApiDocs.map((doc) => {
              const isOpen = expandedApiId === doc.id || Boolean(q);
              return (
                <div key={doc.id}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setExpandedApiId(isOpen ? null : doc.id)}
                    className="flex w-full items-center justify-between gap-4 px-6 py-3.5 text-left hover:bg-slate-50/80 transition-colors"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3 min-w-0">
                      <code className="font-mono text-xs font-semibold text-slate-900 shrink-0">
                        {doc.namespace}
                      </code>
                      <span className="hidden sm:inline text-slate-300" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-xs text-slate-600 truncate">{doc.title}</span>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="hidden md:inline font-mono text-[11px] text-slate-500">
                        {doc.permission === 'none' ? 'Always available' : doc.permission}
                      </span>
                      {isOpen ? (
                        <ChevronDown className="h-4 w-4 text-slate-400" aria-hidden="true" />
                      ) : (
                        <ChevronRight className="h-4 w-4 text-slate-400" aria-hidden="true" />
                      )}
                    </div>
                  </button>
                  {isOpen ? (
                    <div className="border-t border-slate-100 bg-slate-50/60 px-6 py-4 space-y-3">
                      <p className="text-xs leading-relaxed text-slate-700">{doc.description}</p>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-600">
                        <span>
                          <strong className="text-slate-900">Permission:</strong>{' '}
                          <code className="font-mono text-amber-800">
                            {doc.permission === 'none'
                              ? 'None required (always available)'
                              : doc.permission}
                          </code>
                        </span>
                        <span className="min-w-0 break-all">
                          <strong className="text-slate-900">Signature:</strong>{' '}
                          <code className="font-mono text-slate-800">{doc.signature}</code>
                        </span>
                      </div>
                      <CodeSnippetBlock
                        title={`${doc.namespace} — Example`}
                        language="ts"
                        code={doc.example}
                      />
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* ================================================================= */}
      {/* CHAPTER 5: SLOTS, HOOKS, LIFECYCLE & PERMISSIONS                  */}
      {/* ================================================================= */}
      {showConcepts &&
      (filteredPermissions.length > 0 || filteredSlots.length > 0 || filteredHooks.length > 0) ? (
        <section
          aria-labelledby="docs-concepts"
          className="rounded-lg border border-slate-200 bg-white overflow-hidden"
        >
          <div className="border-b border-slate-200 px-6 py-5 space-y-1">
            <p className="font-mono text-[11px] text-slate-500">
              Chapter 05 · Core Building Blocks · {PERMISSIONS_GLOSSARY.length} Permissions ·{' '}
              {SLOTS_DOC_LIST.length} Slots · {HOOKS_DOC_LIST.length} Hooks · 5 Lifecycle Stages
            </p>
            <h2 id="docs-concepts" className="text-lg font-bold text-slate-900">
              UI Injection Slots, Lifecycle Hooks &amp; Permissions Reference
            </h2>
            <p className="text-sm text-slate-600 max-w-3xl">
              Understand exactly where plugin widgets appear, how actions and filters work, when
              lifecycle methods fire, and which permission unlocks each capability.
            </p>
          </div>

          {/* 5A. Visual Wireframe & 11 Slots */}
          {filteredSlots.length > 0 ? (
            <div className="border-b border-slate-200">
              <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 space-y-0.5">
                <h3 className="text-sm font-semibold text-slate-900">
                  Where Plugin Widgets Render (All {SLOTS_DOC_LIST.length} Slots)
                </h3>
                <p className="text-xs text-slate-600">
                  Themes must render all{' '}
                  <span className="font-mono tabular-nums">{MANDATORY_THEME_SLOTS.length}</span>{' '}
                  frontend slots inside <code className="font-mono text-slate-900">Shell</code>.
                  Plugins register widgets into any zone using{' '}
                  <code className="font-mono text-slate-900">api.ui.registerSlot(name, Comp)</code>.
                </p>
              </div>
              <CodeSnippetBlock
                title="Storefront Page Layout & Mandatory Frontend Slots"
                language="wireframe"
                code={FRONTEND_SLOTS_WIREFRAME}
                tone="light"
              />
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-white text-slate-500">
                      <th className="px-6 py-2.5 font-semibold w-52">Slot Name</th>
                      <th className="px-4 py-2.5 font-semibold w-40">Surface</th>
                      <th className="px-4 py-2.5 font-semibold w-56">Exact Location</th>
                      <th className="px-6 py-2.5 font-semibold">Best Used For</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredSlots.map((slot) => (
                      <tr key={slot.name} className="hover:bg-slate-50/70 transition-colors">
                        <td className="px-6 py-2.5 font-mono text-[12px] font-medium text-slate-900 whitespace-nowrap">
                          {slot.name}
                        </td>
                        <td className="px-4 py-2.5 text-slate-700 whitespace-nowrap">
                          <span
                            className={
                              slot.surface.includes('Mandatory')
                                ? 'font-semibold text-amber-800'
                                : 'text-slate-600'
                            }
                          >
                            {slot.surface}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-slate-600">{slot.location}</td>
                        <td className="px-6 py-2.5 text-slate-600">{slot.bestUsedFor}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}

          {/* 5B. Actions & Filters */}
          {filteredHooks.length > 0 ? (
            <div className="border-b border-slate-200">
              <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 space-y-0.5">
                <h3 className="text-sm font-semibold text-slate-900">
                  Core Actions &amp; Filters ({HOOKS_DOC_LIST.length} Built-In Hooks)
                </h3>
                <p className="text-xs text-slate-600">
                  <strong>Actions</strong> notify your plugin that something happened (no return
                  value). <strong>Filters</strong> pass data through your function so you can modify
                  and return it (or throw an error to block an invalid save).
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-white text-slate-500">
                      <th className="px-6 py-2.5 font-semibold w-48">Hook Name</th>
                      <th className="px-4 py-2.5 font-semibold w-20">Type</th>
                      <th className="px-4 py-2.5 font-semibold">When Fired</th>
                      <th className="px-6 py-2.5 font-semibold">Common Use Case</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredHooks.map((hook) => (
                      <tr key={hook.name} className="hover:bg-slate-50/70 transition-colors">
                        <td className="px-6 py-2.5 font-mono text-[12px] font-medium text-slate-900 whitespace-nowrap">
                          {hook.name}
                        </td>
                        <td className="px-4 py-2.5 whitespace-nowrap">
                          <span
                            className={
                              hook.kind === 'Filter'
                                ? 'font-semibold text-amber-800'
                                : 'font-medium text-slate-700'
                            }
                          >
                            {hook.kind}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-slate-600 leading-relaxed">
                          {hook.whenFired}
                        </td>
                        <td className="px-6 py-2.5 text-slate-600 leading-relaxed">
                          {hook.exampleUse}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="px-6 py-4 bg-white border-t border-slate-100">
                <CodeSnippetBlock
                  title="Example — Using Filter & Action Hooks"
                  language="ts"
                  code={HOOK_EXAMPLE_SNIPPET}
                />
              </div>
            </div>
          ) : null}

          {/* 5C. Plugin Lifecycle Timeline */}
          {!q ? (
            <div className="border-b border-slate-200">
              <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 space-y-0.5">
                <h3 className="text-sm font-semibold text-slate-900">
                  Plugin Lifecycle Stages (Automatic Zero-Leak Cleanup)
                </h3>
                <p className="text-xs text-slate-600">
                  Every hook, slot, route, block, command, scheduled timer, and task queue
                  registered during <code className="font-mono text-slate-900">onActivate</code> is
                  purged automatically by <code className="font-mono text-slate-900">DisposalRegistry</code>{' '}
                  when deactivated.
                </p>
              </div>
              <div className="divide-y divide-slate-100">
                {LIFECYCLE_STAGES.map((stage) => (
                  <div
                    key={stage.method}
                    className="grid grid-cols-1 lg:grid-cols-12 gap-2 lg:gap-6 px-6 py-3.5 text-xs"
                  >
                    <div className="lg:col-span-3 flex items-baseline gap-2">
                      <span className="font-mono tabular-nums text-amber-700 font-semibold">
                        {stage.step}.
                      </span>
                      <code className="font-mono font-semibold text-slate-900">{stage.method}</code>
                    </div>
                    <div className="lg:col-span-4 text-slate-600 leading-relaxed">
                      {stage.whenCalled}
                    </div>
                    <div className="lg:col-span-5 text-slate-700 leading-relaxed">
                      <span className="font-semibold text-slate-900">Best practice: </span>
                      {stage.bestPractice}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {/* 5D. Permissions Glossary */}
          {filteredPermissions.length > 0 ? (
            <div>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between px-6 py-4 bg-slate-50 border-b border-slate-200">
                <div className="space-y-0.5">
                  <h3 className="text-sm font-semibold text-slate-900">
                    All {PERMISSIONS_GLOSSARY.length} Plugin Permissions (Least-Privilege RBAC)
                  </h3>
                  <p className="text-xs text-slate-600">
                    Declare only the permissions your plugin actually invokes inside{' '}
                    <code className="font-mono text-slate-900">manifest.permissions</code>.
                  </p>
                </div>
                <div className="flex items-center gap-1 overflow-x-auto">
                  {permissionCategories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setPermissionCategory(cat)}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                        permissionCategory === cat
                          ? 'bg-slate-900 text-white font-semibold'
                          : 'text-slate-600 hover:bg-slate-200 hover:text-slate-900'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-white text-slate-500">
                      <th className="px-6 py-2.5 font-semibold w-44">Permission</th>
                      <th className="px-4 py-2.5 font-semibold w-24">Risk</th>
                      <th className="px-4 py-2.5 font-semibold">What It Unlocks</th>
                      <th className="px-6 py-2.5 font-semibold">SDK Methods</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredPermissions.map((item) => (
                      <tr key={item.permission} className="hover:bg-slate-50/70 transition-colors">
                        <td className="px-6 py-2.5 font-mono text-[12px] font-medium text-slate-900 whitespace-nowrap">
                          {item.permission}
                        </td>
                        <td className="px-4 py-2.5 whitespace-nowrap">
                          <span
                            className={
                              item.risk === 'High'
                                ? 'font-semibold text-red-700'
                                : item.risk === 'Medium'
                                  ? 'font-semibold text-amber-800'
                                  : 'font-medium text-emerald-800'
                            }
                          >
                            {item.risk}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-slate-600 leading-relaxed">
                          {item.purpose}
                        </td>
                        <td className="px-6 py-2.5 font-mono text-[11px] text-slate-500">
                          {item.methods}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      {/* ================================================================= */}
      {/* CHAPTER 6: SECURITY, LOCAL-ONLY API POLICY, GATES & CHECKLIST     */}
      {/* ================================================================= */}
      {showSecurity &&
      (policyMatches || filteredGates.length > 0 || filteredErrorCodes.length > 0) ? (
        <div className="space-y-8">
          {/* 6A. Zero External Backend API Policy */}
          {policyMatches ? (
            <section
              aria-labelledby="docs-api-policy"
              className="rounded-lg border border-slate-200 bg-white overflow-hidden"
            >
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 px-6 py-5">
                <div className="space-y-1">
                  <p className="font-mono text-[11px] text-slate-500">
                    Chapter 06 · Security Architecture · Strict Local-Only Mode
                  </p>
                  <h2 id="docs-api-policy" className="text-lg font-bold text-slate-900">
                    Official SDK API &amp; Zero External Backend API Policy
                  </h2>
                  <p className="text-sm text-slate-600">
                    ValdevraCMS Pro ships with zero backend HTTP API routes. Optional public HTTPS
                    endpoints may only be registered visually by an administrator in Settings.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigateAdmin('/admin/settings')}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Manage Visual External APIs</span>
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 border-b border-slate-200">
                <div className="p-6 space-y-2">
                  <p className="text-xs font-semibold text-slate-900">Official Import Boundary</p>
                  <p className="text-xs leading-relaxed text-slate-600">
                    Import exclusively from{' '}
                    <code className="font-mono text-slate-900">@cmsvaldevra/sdk</code> (or{' '}
                    <code className="font-mono text-slate-900">window.ValdevraCMS</code> at
                    runtime). Core imports, app routes, and direct sibling extension imports are
                    blocked automatically.
                  </p>
                  <p className="pt-1 font-mono text-[11px] tabular-nums text-slate-500">
                    {STANDARD_PLUGIN_API_DOCS.length} SDK namespaces · API v{API_VERSION}
                  </p>
                </div>

                <div className="p-6 space-y-2">
                  <p className="text-xs font-semibold text-red-800">
                    Blocked Direct Network Clients
                  </p>
                  <p className="text-xs leading-relaxed text-slate-600">
                    The static source auditor flags these direct network calls as blocking security
                    errors inside any uploaded plugin or theme:
                  </p>
                  <p className="pt-1 font-mono text-[11px] text-slate-800 leading-relaxed">
                    {BLOCKED_NETWORK_APIS.join(' · ')}
                  </p>
                </div>

                <div className="p-6 space-y-2">
                  <p className="text-xs font-semibold text-emerald-800">
                    Current Visual Allowlist Status
                  </p>
                  <p className="text-xs leading-relaxed text-slate-600">
                    {totalExternalApis === 0
                      ? 'Strict local-only mode is active. Zero external API endpoints are registered in Settings.'
                      : `${enabledExternalApis} of ${totalExternalApis} administrator-approved public HTTPS endpoints are currently enabled.`}
                  </p>
                  <p className="pt-1 font-mono text-[11px] tabular-nums text-slate-500">
                    Active endpoints: {enabledExternalApis} / {totalExternalApis} · Secrets stored:
                    0
                  </p>
                </div>
              </div>

              <div className="px-6 py-4 bg-slate-50">
                <CodeSnippetBlock
                  title="Checking Admin-Approved External APIs Safely via SDK"
                  language="ts"
                  code={EXTERNAL_API_SAFE_SNIPPET}
                />
              </div>
            </section>
          ) : null}

          {/* 6B. Six-Gate Local Pre-Install Verification Pipeline */}
          {filteredGates.length > 0 ? (
            <section
              aria-labelledby="docs-verification-gates"
              className="rounded-lg border border-slate-200 bg-white overflow-hidden"
            >
              <div className="border-b border-slate-200 px-6 py-4 space-y-0.5">
                <h2
                  id="docs-verification-gates"
                  className="text-base font-semibold text-slate-900"
                >
                  Six-Gate Local Pre-Install Security &amp; Error Verification
                </h2>
                <p className="text-xs text-slate-500">
                  Every uploaded <code className="font-mono text-slate-800">.valdevra.json</code>,
                  folder, or <code className="font-mono text-slate-800">.zip</code> bundle must pass
                  all 6 gates locally before ValdevraCMS Pro enables installation.
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                      <th className="px-6 py-2.5 font-semibold w-16">Gate</th>
                      <th className="px-4 py-2.5 font-semibold w-56">Verification Check</th>
                      <th className="px-4 py-2.5 font-semibold">What ValdevraCMS Pro Verifies</th>
                      <th className="px-6 py-2.5 font-semibold">Blocked Automatically On</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredGates.map((gate) => (
                      <tr key={gate.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="px-6 py-3 font-mono font-semibold tabular-nums text-slate-900">
                          {gate.step}
                        </td>
                        <td className="px-4 py-3 font-semibold text-slate-900">{gate.title}</td>
                        <td className="px-4 py-3 text-slate-600 leading-relaxed">
                          {gate.description}
                        </td>
                        <td className="px-6 py-3 text-red-800/90 leading-relaxed">
                          {gate.blocksOn}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="border-t border-slate-200 bg-slate-50 px-6 py-3 text-xs text-slate-600 flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-emerald-700 shrink-0" aria-hidden="true" />
                <span>
                  <strong>Transactional Rollback:</strong> If an extension fails during live
                  activation after passing pre-install checks, the kernel automatically disposes all
                  registered hooks, routes, blocks, and slots and restores the previous clean state.
                </span>
              </div>
            </section>
          ) : null}

          {/* 6C. Interactive Pre-Install Readiness Checklist */}
          {!q ? (
            <section
              aria-labelledby="docs-readiness-checklist"
              data-testid="docs-readiness-checklist"
              className="rounded-lg border border-slate-200 bg-white overflow-hidden"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 px-6 py-4">
                <div className="space-y-0.5">
                  <h2
                    id="docs-readiness-checklist"
                    className="text-base font-semibold text-slate-900"
                  >
                    Interactive Pre-Install Readiness Checklist
                  </h2>
                  <p className="text-xs text-slate-600">
                    Tick through every required item before uploading your package ·{' '}
                    <span
                      className={`font-mono font-semibold tabular-nums ${
                        completedChecklistCount === activeChecklistItems.length
                          ? 'text-emerald-700'
                          : 'text-slate-900'
                      }`}
                    >
                      {completedChecklistCount} / {activeChecklistItems.length} ready
                    </span>
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <div className="inline-flex items-center gap-1 rounded-md bg-slate-100 p-1">
                    <button
                      type="button"
                      onClick={() => setChecklistMode('plugin')}
                      className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                        checklistMode === 'plugin'
                          ? 'bg-white text-slate-900 font-semibold shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Plugin
                    </button>
                    <button
                      type="button"
                      onClick={() => setChecklistMode('theme')}
                      className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                        checklistMode === 'theme'
                          ? 'bg-white text-slate-900 font-semibold shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Theme
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCheckedIds({})}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Reset</span>
                  </button>
                </div>
              </div>
              <div className="divide-y divide-slate-100">
                {activeChecklistItems.map((item) => {
                  const checked = Boolean(checkedIds[item.id]);
                  return (
                    <label
                      key={item.id}
                      className="flex items-start gap-3 px-6 py-3 text-xs cursor-pointer hover:bg-slate-50/70 transition-colors"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleChecklist(item.id)}
                        className="mt-0.5 h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900 shrink-0"
                      />
                      <span className="space-y-0.5">
                        <span
                          className={`block font-medium ${
                            checked ? 'line-through text-slate-400' : 'text-slate-900'
                          }`}
                        >
                          {item.label}
                        </span>
                        <span className="block text-slate-500">{item.detail}</span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </section>
          ) : null}

          {/* 6D. Standardized Error Codes Reference */}
          {filteredErrorCodes.length > 0 ? (
            <section
              aria-labelledby="docs-error-codes"
              className="rounded-lg border border-slate-200 bg-white overflow-hidden"
            >
              <div className="border-b border-slate-200 px-6 py-4 space-y-0.5">
                <h2 id="docs-error-codes" className="text-base font-semibold text-slate-900">
                  Standardized Error Codes &amp; Recovery ({filteredErrorCodes.length})
                </h2>
                <p className="text-xs text-slate-500">
                  Every kernel and SDK error returns a deterministic{' '}
                  <code className="font-mono text-slate-800">VALDEVRA_*</code> code so you know
                  exactly what went wrong and how to fix it.
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                      <th className="px-6 py-2.5 font-semibold w-64">Error Code</th>
                      <th className="px-4 py-2.5 font-semibold">When It Happens</th>
                      <th className="px-6 py-2.5 font-semibold">How to Resolve</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredErrorCodes.map((err) => (
                      <tr key={err.code} className="hover:bg-slate-50/70 transition-colors">
                        <td className="px-6 py-2.5 font-mono text-[11px] font-semibold text-red-800 whitespace-nowrap">
                          {err.code}
                        </td>
                        <td className="px-4 py-2.5 text-slate-600 leading-relaxed">
                          {err.trigger}
                        </td>
                        <td className="px-6 py-2.5 text-slate-700 leading-relaxed">
                          {err.recovery}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ) : null}
        </div>
      ) : null}

      {/* ================================================================= */}
      {/* CHAPTER 7: COMMON REJECTIONS & DEVELOPER FAQ                      */}
      {/* ================================================================= */}
      {showFaq && (filteredRejections.length > 0 || filteredFaq.length > 0) ? (
        <div className="space-y-8">
          {filteredRejections.length > 0 ? (
            <section
              aria-labelledby="docs-common-rejections"
              className="rounded-lg border border-slate-200 bg-white overflow-hidden"
            >
              <div className="border-b border-slate-200 px-6 py-5 space-y-1">
                <p className="font-mono text-[11px] text-slate-500">
                  Chapter 07 · Troubleshooting &amp; Answers
                </p>
                <h2 id="docs-common-rejections" className="text-lg font-bold text-slate-900">
                  Common Rejection Errors &amp; How to Fix Them
                </h2>
                <p className="text-sm text-slate-600">
                  Review these frequent mistakes before packaging a plugin or theme externally to
                  avoid upload rejections.
                </p>
              </div>
              <div className="divide-y divide-slate-100">
                {filteredRejections.map((item) => (
                  <div
                    key={item.id}
                    className="grid grid-cols-1 lg:grid-cols-12 gap-2 lg:gap-6 px-6 py-4 text-xs"
                  >
                    <div className="lg:col-span-4 font-semibold text-slate-900">{item.issue}</div>
                    <div className="lg:col-span-4 text-slate-600 leading-relaxed">
                      {item.whyBlocked}
                    </div>
                    <div className="lg:col-span-4 text-emerald-900 leading-relaxed">
                      <span className="font-semibold">Fix: </span>
                      {item.fix}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          {filteredFaq.length > 0 ? (
            <section
              aria-labelledby="docs-developer-faq"
              className="rounded-lg border border-slate-200 bg-white overflow-hidden"
            >
              <div className="border-b border-slate-200 px-6 py-4 space-y-0.5">
                <h2 id="docs-developer-faq" className="text-base font-semibold text-slate-900">
                  Frequently Asked Questions ({filteredFaq.length})
                </h2>
                <p className="text-xs text-slate-500">
                  Clear plain-English answers to common plugin, theme, storage, upgrade, and API
                  questions.
                </p>
              </div>
              <div className="divide-y divide-slate-200">
                {filteredFaq.map((faq) => {
                  const open = expandedFaqId === faq.id || Boolean(q);
                  return (
                    <div key={faq.id}>
                      <button
                        type="button"
                        aria-expanded={open}
                        onClick={() => setExpandedFaqId(open ? null : faq.id)}
                        className="flex w-full items-center justify-between gap-4 px-6 py-4 text-left hover:bg-slate-50/80 transition-colors"
                      >
                        <span className="text-sm font-medium text-slate-900">{faq.question}</span>
                        {open ? (
                          <ChevronDown
                            className="h-4 w-4 text-slate-400 shrink-0"
                            aria-hidden="true"
                          />
                        ) : (
                          <ChevronRight
                            className="h-4 w-4 text-slate-400 shrink-0"
                            aria-hidden="true"
                          />
                        )}
                      </button>
                      {open ? (
                        <div className="px-6 pb-4 text-xs sm:text-sm leading-relaxed text-slate-600 max-w-4xl">
                          {faq.answer}
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </section>
          ) : null}
        </div>
      ) : null}

      {/* ================================================================= */}
      {/* OFFLINE DOCUMENTATION DOWNLOADS (100% BROWSER-LOCAL)              */}
      {/* ================================================================= */}
      <section
        aria-labelledby="docs-offline-exports"
        className="rounded-lg border border-slate-200 bg-white overflow-hidden"
      >
        <div className="border-b border-slate-200 px-6 py-4 space-y-0.5">
          <h2 id="docs-offline-exports" className="text-base font-semibold text-slate-900">
            Local Offline Documentation Downloads
          </h2>
          <p className="text-xs text-slate-500">
            Generated directly inside your browser with zero external requests. Share these guides
            with anyone building external themes or plugins for ValdevraCMS Pro.
          </p>
        </div>
        <div className="divide-y divide-slate-100">
          {offlineDocs.map((doc) => (
            <div
              key={doc.id}
              className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between px-6 py-3.5 text-xs hover:bg-slate-50/70 transition-colors"
            >
              <div className="min-w-0 space-y-0.5">
                <p className="font-semibold text-slate-900">{doc.label}</p>
                <p className="text-slate-500 truncate">
                  <span className="font-mono text-[11px]">{doc.filename}</span> · {doc.meta}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleCopy(`doc-${doc.id}`, doc.build())}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  {copiedId === `doc-${doc.id}` ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => downloadMarkdown(doc.filename, doc.build())}
                  className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Download</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
