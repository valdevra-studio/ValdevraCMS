import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  BookOpen,
  Bot,
  CheckCircle2,
  Code2,
  Database,
  Download,
  FileCode2,
  FlaskConical,
  GitBranch,
  Globe,
  Layers,
  LayoutDashboard,
  Menu,
  Play,
  Plus,
  RotateCcw,
  Save,
  ShieldCheck,
  Terminal,
  Wrench,
  X,
} from '@/src/valdevra/iconsReact';
import {
  aiEngThemeCustomizerDefaults,
  type AiEngThemeCustomizer,
} from '../customizer';
import { useEngineeringBridge } from './useEngineeringBridge';
import {
  ProjectDashboardButton,
  useThemeProjectContext,
} from '../../shared/projectDashboard';

export type StudioSectionId = AiEngThemeCustomizer['defaultSection'];

export function resolveEngThemeCustomizer(raw: Record<string, unknown> | undefined): AiEngThemeCustomizer {
  const src = raw ?? {};
  return {
    studioTitle: typeof src.studioTitle === 'string' && src.studioTitle.trim() ? src.studioTitle : aiEngThemeCustomizerDefaults.studioTitle,
    colorMode: src.colorMode === 'obsidian' || src.colorMode === 'paper' ? src.colorMode : 'slate',
    accentColor: typeof src.accentColor === 'string' && src.accentColor.trim() ? src.accentColor : aiEngThemeCustomizerDefaults.accentColor,
    defaultSection: (typeof src.defaultSection === 'string' ? src.defaultSection : 'dashboard') as StudioSectionId,
    showTerminalPanel: typeof src.showTerminalPanel === 'boolean' ? src.showTerminalPanel : true,
    compactSidebar: typeof src.compactSidebar === 'boolean' ? src.compactSidebar : false,
  };
}

interface NavSpec {
  id: StudioSectionId;
  label: string;
  capability?: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_SPECS: NavSpec[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'builder', label: 'App Builder', capability: 'engineering.scaffolding', icon: Play },
  { id: 'workspace', label: 'Workspace & Code', capability: 'engineering.code-generation', icon: Code2 },
  { id: 'architecture', label: 'Architecture', capability: 'engineering.architecture', icon: Layers },
  { id: 'agents', label: 'Agents', capability: 'engineering.automation', icon: Bot },
  { id: 'database', label: 'Database', capability: 'engineering.database', icon: Database },
  { id: 'api', label: 'API Studio', capability: 'engineering.api', icon: Globe },
  { id: 'testing', label: 'Testing', capability: 'engineering.testing', icon: FlaskConical },
  { id: 'debugging', label: 'Debugging', capability: 'engineering.debugging', icon: Wrench },
  { id: 'review', label: 'Code Review', capability: 'engineering.code-review', icon: FileCode2 },
  { id: 'docs', label: 'Documentation', capability: 'engineering.documentation', icon: BookOpen },
  { id: 'git', label: 'Git', capability: 'engineering.git', icon: GitBranch },
  { id: 'deploy', label: 'Build & Deploy', capability: 'engineering.deployment', icon: Activity },
  { id: 'security', label: 'Security & Audit', capability: 'engineering.security', icon: ShieldCheck },
];

export function EngineeringStudioApp({ config }: { config: AiEngThemeCustomizer }) {
  const projectCtx = useThemeProjectContext();
  const { service, snap, hasCap } = useEngineeringBridge();
  const [section, setSection] = useState<StudioSectionId>(config.defaultSection);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [appPrompt, setAppPrompt] = useState(
    'Build a SaaS workspace application with user registration, login, user profiles, admin dashboard, REST APIs, database schema, tests, and docs.'
  );
  const [dbChoice, setDbChoice] = useState<'postgresql' | 'firestore'>('postgresql');
  const [featurePrompt, setFeaturePrompt] = useState('Add search filter helper to records API');
  const [selectedPath, setSelectedPath] = useState('');
  const [fileSearch, setFileSearch] = useState('');
  const [draftsByKey, setDraftsByKey] = useState<Record<string, string>>({});
  const [newFileName, setNewFileName] = useState('');
  const [showNewFile, setShowNewFile] = useState(false);
  const [showExplain, setShowExplain] = useState(false);
  const [selectedEndpointKey, setSelectedEndpointKey] = useState('');
  const [commitMessage, setCommitMessage] = useState('');
  const [terminalCmd, setTerminalCmd] = useState('test');
  const [newProjectId, setNewProjectId] = useState('');
  const [memoryInput, setMemoryInput] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  const isLight = config.colorMode === 'paper';
  const palette = isLight
    ? {
        bg: 'bg-[#F8FAFC] text-[#0F172A]',
        surface: 'bg-white border-slate-200',
        muted: 'bg-slate-100 text-slate-600',
        subtleText: 'text-slate-600',
        input: 'bg-white border-slate-300 text-slate-900',
        sidebar: 'bg-white border-slate-200',
      }
    : config.colorMode === 'obsidian'
      ? {
          bg: 'bg-[#09090B] text-[#F4F4F5]',
          surface: 'bg-[#111113] border-zinc-800',
          muted: 'bg-zinc-900 text-zinc-400',
          subtleText: 'text-zinc-400',
          input: 'bg-zinc-950 border-zinc-800 text-zinc-100',
          sidebar: 'bg-[#0C0C0E] border-zinc-800',
        }
      : {
          bg: 'bg-[#0F172A] text-[#F1F5F9]',
          surface: 'bg-[#111827] border-slate-800',
          muted: 'bg-slate-800/70 text-slate-400',
          subtleText: 'text-slate-400',
          input: 'bg-slate-950 border-slate-800 text-slate-100',
          sidebar: 'bg-[#0B1120] border-slate-800',
        };
  const cssVars = (
    isLight
      ? {
          '--valdevra-surface': '#FFFFFF',
          '--valdevra-text': '#0F172A',
          '--valdevra-border': '#CBD5E1',
          '--valdevra-accent': config.accentColor,
          '--valdevra-accent-text': '#FFFFFF',
        }
      : config.colorMode === 'obsidian'
        ? {
            '--valdevra-surface': '#111113',
            '--valdevra-text': '#F4F4F5',
            '--valdevra-border': '#27272A',
            '--valdevra-accent': config.accentColor,
            '--valdevra-accent-text': '#FFFFFF',
          }
        : {
            '--valdevra-surface': '#111827',
            '--valdevra-text': '#F1F5F9',
            '--valdevra-border': '#1E293B',
            '--valdevra-accent': config.accentColor,
            '--valdevra-accent-text': '#FFFFFF',
          }
  ) as React.CSSProperties;

  const visibleNav = useMemo(
    () => NAV_SPECS.filter((item) => !item.capability || !snap || hasCap(item.capability)),
    [snap, hasCap]
  );

  const filteredFiles = useMemo(() => {
    const q = fileSearch.trim().toLowerCase();
    return (snap?.workspace.files ?? []).filter((f) => !q || f.path.toLowerCase().includes(q));
  }, [snap?.workspace.files, fileSearch]);

  const activeFile = useMemo(
    () => filteredFiles.find((f) => f.path === selectedPath) ?? filteredFiles[0] ?? null,
    [filteredFiles, selectedPath]
  );

  const activeDraftKey = activeFile && snap ? `${snap.activeProjectId}:${activeFile.path}` : '';
  const activeDraftValue = activeFile
    ? (activeDraftKey in draftsByKey ? draftsByKey[activeDraftKey]! : activeFile.content)
    : '';
  const isEditorDirty = Boolean(activeFile && activeDraftKey in draftsByKey && draftsByKey[activeDraftKey] !== activeFile.content);

  const fileExplanation = useMemo(() => {
    if (!activeFile) return null;
    const text = activeDraftValue;
    const lines = text.split('\n');
    const imports = lines.filter((l) => /^\s*import\s+/.test(l)).length;
    const exports = Array.from(
      text.matchAll(/^\s*export\s+(?:async\s+)?(?:function|const|class|interface|type)\s+([A-Za-z0-9_]+)/gm)
    ).map((m) => m[1] ?? '');
    const tables = Array.from(text.matchAll(/CREATE\s+TABLE\s+IF\s+NOT\s+EXISTS\s+([A-Za-z0-9_]+)/gi)).map((m) => m[1] ?? '');
    return { lineCount: lines.length, charCount: text.length, imports, exports, tables };
  }, [activeFile, activeDraftValue]);

  const clearDraftKey = (key: string) => {
    setDraftsByKey((prev) => {
      if (!(key in prev)) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const downloadJsonFile = (filename: string, payload: unknown) => {
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!service || !snap) {
    return (
      <div style={cssVars} className={`min-h-screen ${palette.bg} flex items-center justify-center p-6`}>
        <div className={`max-w-lg w-full rounded-xl border ${palette.surface} p-8 space-y-4`}>
          <p className={`text-xs ${palette.subtleText}`}>
            Project theme installed · Data preserved
          </p>
          <h1 className="text-xl font-semibold tracking-tight">{config.studioTitle}</h1>
          <p className={`text-sm leading-relaxed ${palette.subtleText}`}>
            The AI Software Engineering Master plugin (<span className="font-mono">valdevra-ai-software-engineering</span>) is currently inactive or not linked to this project. All project source files, generated apps, database records, Git history, and documentation remain safely preserved.
          </p>
          <div className="flex flex-wrap gap-2 pt-2">
            <button
              type="button"
              onClick={() => projectCtx.navigateToProject('/admin/plugins')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-500 cursor-pointer"
            >
              <span>Activate Master Plugin</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <ProjectDashboardButton forceVisible />
          </div>
        </div>
      </div>
    );
  }

  const ws = snap.workspace;
  const openFindings = ws.findings.length;
  const passingTests = ws.tests.filter((t) => t.status === 'pass').length;
  const pendingDiffs = ws.pendingDiffs.filter((d) => d.status === 'pending');

  const navList = (
    <nav aria-label="Studio navigation" className="space-y-0.5 p-3">
      {visibleNav.map((item) => {
        const Icon = item.icon;
        const active = section === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              setSection(item.id);
              setMobileNavOpen(false);
            }}
            className={`w-full flex items-center gap-2.5 rounded-lg px-3 ${
              config.compactSidebar ? 'py-1.5' : 'py-2'
            } text-xs font-medium text-left whitespace-nowrap cursor-pointer transition-colors ${
              active
                ? 'bg-indigo-600 text-white'
                : `${palette.subtleText} hover:bg-slate-800/40 hover:text-current`
            }`}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">{item.label}</span>
          </button>
        );
      })}
    </nav>
  );

  return (
    <div style={cssVars} className={`min-h-screen flex ${palette.bg}`}>
      {/* Desktop Sidebar */}
      <aside className={`hidden lg:flex lg:w-60 lg:flex-col lg:shrink-0 border-r ${palette.sidebar}`}>
        <div className={`px-4 py-4 border-b ${palette.sidebar}`}>
          <p className="text-sm font-semibold tracking-tight whitespace-nowrap truncate">{config.studioTitle}</p>
          <p className={`text-[11px] font-mono mt-0.5 truncate ${palette.subtleText}`}>{ws.projectId}</p>
        </div>
        <div className="flex-1 overflow-y-auto">{navList}</div>
        <div className={`p-3 border-t ${palette.sidebar} text-[11px] ${palette.subtleText} space-y-2`}>
          <p className="font-mono">{snap.capabilities.filter((c) => c.available).length}/{snap.capabilities.length} modules live</p>
          <ProjectDashboardButton compact fullWidth />
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/50" onClick={() => setMobileNavOpen(false)} />
          <aside className={`relative z-10 w-64 max-w-[85vw] flex flex-col border-r ${palette.sidebar}`}>
            <div className={`px-4 py-4 flex items-center justify-between border-b ${palette.sidebar}`}>
              <span className="text-sm font-semibold">{config.studioTitle}</span>
              <button type="button" onClick={() => setMobileNavOpen(false)} aria-label="Close navigation" className="cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">{navList}</div>
            <div className={`p-3 border-t ${palette.sidebar} text-[11px] ${palette.subtleText} space-y-2`}>
              <p className="font-mono">{snap.capabilities.filter((c) => c.available).length}/{snap.capabilities.length} modules live</p>
              <ProjectDashboardButton
                compact
                fullWidth
                onClickBeforeNavigate={() => setMobileNavOpen(false)}
              />
            </div>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header
          style={
            projectCtx.canAccessDashboard &&
            projectCtx.enforceTopRightOverlay &&
            projectCtx.settings.placement !== 'header'
              ? ({ '--rtp-right': `${projectCtx.settings.offsetRightPx}px` } as React.CSSProperties)
              : undefined
          }
          className={`h-14 pl-4 sm:pl-6 border-b ${palette.sidebar} flex items-center justify-between gap-3 ${
            projectCtx.canAccessDashboard &&
            projectCtx.enforceTopRightOverlay &&
            projectCtx.settings.placement !== 'header'
              ? 'eng-header-rtp-clearance'
              : 'pr-4 sm:pr-6'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden rounded-md p-1.5 cursor-pointer"
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
            </button>
            <p className="text-xs truncate">
              <span className={palette.subtleText}>{ws.projectId} / </span>
              <span className="font-medium">{NAV_SPECS.find((n) => n.id === section)?.label}</span>
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <ProjectDashboardButton compact className="hidden sm:inline-flex" />
            <button
              type="button"
              onClick={() => {
                service.runTestsAndScan();
                setNotice('Validated workspace tests and security scan.');
              }}
              className="rounded-lg bg-indigo-600 px-3 sm:px-3.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-500 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Run Checks
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 pb-24 space-y-6 max-w-[1440px] w-full">
          {notice && (
            <div className={`flex items-center justify-between rounded-lg border ${palette.surface} px-4 py-2 text-xs`}>
              <span>{notice}</span>
              <button type="button" onClick={() => setNotice(null)} className="underline cursor-pointer">Dismiss</button>
            </div>
          )}

          {section === 'dashboard' && (
            <div className="space-y-6">
              <div className="space-y-1">
                <h1 className="text-2xl font-semibold tracking-tight">{ws.projectName}</h1>
                <p className={`text-sm ${palette.subtleText}`}>
                  Framework {ws.frameworkTarget} · Database {ws.databaseProvider} · Branch {ws.activeBranch} · AI Platform {snap.aiPlatformConnected ? 'linked' : 'local coordinator'}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                <div className={`rounded-xl border ${palette.surface} p-4`}>
                  <p className={`text-xs ${palette.subtleText}`}>Source Files</p>
                  <p className="mt-1 text-2xl font-semibold font-mono tabular-nums">{ws.files.length}</p>
                </div>
                <div className={`rounded-xl border ${palette.surface} p-4`}>
                  <p className={`text-xs ${palette.subtleText}`}>Test Suites</p>
                  <p className="mt-1 text-2xl font-semibold font-mono tabular-nums">
                    {ws.tests.length > 0 ? `${passingTests}/${ws.tests.length}` : '0'}
                  </p>
                </div>
                <div className={`rounded-xl border ${palette.surface} p-4`}>
                  <p className={`text-xs ${palette.subtleText}`}>Pending Reviews</p>
                  <p className="mt-1 text-2xl font-semibold font-mono tabular-nums">{pendingDiffs.length}</p>
                </div>
                <div className={`rounded-xl border ${palette.surface} p-4`}>
                  <p className={`text-xs ${palette.subtleText}`}>Security Findings</p>
                  <p className="mt-1 text-2xl font-semibold font-mono tabular-nums">{openFindings}</p>
                </div>
              </div>
              <div className="grid gap-4 lg:grid-cols-2">
                <div className={`rounded-xl border ${palette.surface} p-5 space-y-3`}>
                  <h2 className="text-sm font-semibold">Project Workspace Switcher</h2>
                  <div className="flex flex-wrap gap-2">
                    {snap.projectIds.map((pid) => (
                      <button
                        key={pid}
                        type="button"
                        onClick={() => service.switchProject(pid)}
                        className={`rounded-md px-3 py-1.5 text-xs font-mono cursor-pointer ${
                          pid === ws.projectId ? 'bg-indigo-600 text-white' : `border ${palette.surface}`
                        }`}
                      >
                        {pid}
                      </button>
                    ))}
                  </div>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!newProjectId.trim()) return;
                      service.switchProject(newProjectId.trim());
                      setNotice(`Switched to isolated workspace ${newProjectId.trim()}.`);
                      setNewProjectId('');
                    }}
                    className="flex gap-2"
                  >
                    <input
                      value={newProjectId}
                      onChange={(e) => setNewProjectId(e.target.value)}
                      placeholder="New project ID (e.g. project-b)"
                      className={`flex-1 rounded-lg border px-3 py-1.5 text-xs ${palette.input}`}
                    />
                    <button type="submit" className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white cursor-pointer whitespace-nowrap">
                      Open Project
                    </button>
                  </form>
                </div>
                <div className={`rounded-xl border ${palette.surface} p-5 space-y-3`}>
                  <h2 className="text-sm font-semibold">Quick Actions</h2>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={() => setSection('builder')} className="rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white cursor-pointer">
                      Build Application
                    </button>
                    <button type="button" onClick={() => setSection('workspace')} className={`rounded-lg border ${palette.surface} px-3.5 py-2 text-xs font-medium cursor-pointer`}>
                      Open Editor
                    </button>
                    <button type="button" onClick={() => setSection('debugging')} className={`rounded-lg border ${palette.surface} px-3.5 py-2 text-xs font-medium cursor-pointer`}>
                      Debug Center
                    </button>
                  </div>
                  <p className={`text-xs ${palette.subtleText}`}>{ws.lastBuildSummary}</p>
                </div>
              </div>
            </div>
          )}

          {section === 'builder' && (
            <div className="space-y-5">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  service.generateApplication(appPrompt, dbChoice);
                  setNotice(`Generated full application stack targeting ${dbChoice}.`);
                }}
                className={`rounded-xl border ${palette.surface} p-5 space-y-4`}
              >
                <div>
                  <h1 className="text-lg font-semibold">AI Application Builder</h1>
                  <p className={`text-xs ${palette.subtleText}`}>
                    Executes the 10-stage pipeline creating real auth, profile, admin, DB schema, API, UI, test, and OpenAPI files.
                  </p>
                </div>
                <textarea
                  value={appPrompt}
                  onChange={(e) => setAppPrompt(e.target.value)}
                  rows={3}
                  className={`w-full rounded-lg border p-3 text-sm ${palette.input}`}
                />
                <div className="flex flex-wrap items-center gap-3">
                  <select
                    value={dbChoice}
                    onChange={(e) => setDbChoice(e.target.value as 'postgresql' | 'firestore')}
                    className={`rounded-lg border px-3 py-2 text-xs ${palette.input}`}
                  >
                    <option value="postgresql">PostgreSQL</option>
                    <option value="firestore">Firebase Firestore</option>
                  </select>
                  <button type="submit" className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white cursor-pointer">
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Generate Full App</span>
                  </button>
                </div>
              </form>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  service.proposeFeature(featurePrompt);
                  setNotice('Created reviewable incremental diff in Code Review.');
                }}
                className={`rounded-xl border ${palette.surface} p-5 flex flex-wrap items-center gap-2`}
              >
                <input
                  value={featurePrompt}
                  onChange={(e) => setFeaturePrompt(e.target.value)}
                  className={`flex-1 min-w-[220px] rounded-lg border px-3 py-2 text-xs ${palette.input}`}
                />
                <button type="submit" className={`rounded-lg border ${palette.surface} px-3.5 py-2 text-xs font-medium cursor-pointer whitespace-nowrap`}>
                  Propose Incremental Feature
                </button>
              </form>

              {ws.workflows[0] && (
                <div className={`rounded-xl border ${palette.surface} p-5 space-y-2`}>
                  <h2 className="text-sm font-semibold">Latest 10-Stage Run</h2>
                  <div className="divide-y divide-slate-800/40 text-xs">
                    {ws.workflows[0].stages.map((st) => (
                      <div key={st.stage} className="py-2 flex items-center justify-between gap-2">
                        <span>
                          <span className={`font-mono mr-2 ${palette.subtleText}`}>{String(st.stage).padStart(2, '0')}.</span>
                          <span className="font-medium">{st.title}</span>
                          <span className={`ml-2 ${palette.subtleText}`}>{st.summary}</span>
                        </span>
                        <span className="font-mono text-[11px] whitespace-nowrap">{st.status}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {section === 'workspace' && (
            <div className="space-y-4">
              <div className="grid gap-4 lg:grid-cols-[260px_1fr]">
                <div className={`rounded-xl border ${palette.surface} p-3 space-y-2 max-h-[560px] overflow-y-auto`}>
                  <div className="flex items-center gap-1.5">
                    <input
                      value={fileSearch}
                      onChange={(e) => setFileSearch(e.target.value)}
                      placeholder="Search files..."
                      className={`flex-1 min-w-0 rounded-lg border px-2.5 py-1.5 text-xs ${palette.input}`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewFile((v) => !v)}
                      title="New file"
                      aria-label="Create new file"
                      className={`rounded-lg border ${palette.surface} p-1.5 cursor-pointer shrink-0`}
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                  {showNewFile && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const clean = newFileName.trim().replace(/^\/+/, '');
                        if (!clean || clean.includes('..')) {
                          setNotice('Provide a valid relative file path.');
                          return;
                        }
                        service.saveFile(clean, `// ${clean}\n`, 'operator');
                        setSelectedPath(clean);
                        clearDraftKey(`${snap.activeProjectId}:${clean}`);
                        setNewFileName('');
                        setShowNewFile(false);
                        setNotice(`Created ${clean}.`);
                      }}
                      className="flex gap-1"
                    >
                      <input
                        value={newFileName}
                        onChange={(e) => setNewFileName(e.target.value)}
                        placeholder="src/app/helper.ts"
                        className={`flex-1 min-w-0 rounded border px-2 py-1 font-mono text-[11px] ${palette.input}`}
                      />
                      <button type="submit" className="rounded bg-indigo-600 px-2 py-1 text-[11px] text-white cursor-pointer">
                        Add
                      </button>
                    </form>
                  )}
                  <ul className="space-y-0.5">
                    {filteredFiles.map((f) => (
                      <li key={f.path}>
                        <button
                          type="button"
                          onClick={() => setSelectedPath(f.path)}
                          className={`w-full text-left font-mono text-[11px] rounded-md px-2.5 py-1.5 truncate cursor-pointer ${
                            activeFile?.path === f.path ? 'bg-indigo-600 text-white' : `${palette.subtleText} hover:bg-slate-800/40`
                          }`}
                        >
                          {f.path}
                        </button>
                      </li>
                    ))}
                  </ul>
                  <div className="pt-2 border-t border-slate-800/30">
                    <button
                      type="button"
                      onClick={() => {
                        downloadJsonFile(`${ws.projectId}-workspace.json`, {
                          projectId: ws.projectId,
                          databaseProvider: ws.databaseProvider,
                          branch: ws.activeBranch,
                          exportedAt: new Date().toISOString(),
                          files: ws.files,
                        });
                        setNotice(`Exported ${ws.files.length} workspace files.`);
                      }}
                      className={`w-full inline-flex items-center justify-center gap-1.5 rounded-lg border ${palette.surface} px-2.5 py-1.5 text-xs cursor-pointer`}
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Export Project JSON</span>
                    </button>
                  </div>
                </div>
                <div className={`rounded-xl border ${palette.surface} p-4 space-y-3 min-w-0`}>
                  {activeFile ? (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <p className="font-mono text-xs truncate">{activeFile.path}</p>
                          {isEditorDirty && (
                            <span className="font-mono text-[11px] text-amber-500">unsaved</span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => setShowExplain((v) => !v)}
                            className={`rounded-md border ${palette.surface} px-2.5 py-1 text-xs cursor-pointer`}
                          >
                            {showExplain ? 'Hide Analysis' : 'Explain'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              service.saveFile(activeFile.path, activeDraftValue);
                              clearDraftKey(activeDraftKey);
                              setNotice(`Saved ${activeFile.path}.`);
                            }}
                            disabled={!isEditorDirty}
                            className="inline-flex items-center gap-1 rounded-md bg-indigo-600 px-3 py-1 text-xs text-white cursor-pointer disabled:opacity-50"
                          >
                            <Save className="h-3 w-3" aria-hidden="true" />
                            <span>Save</span>
                          </button>
                        </div>
                      </div>
                      {showExplain && fileExplanation && (
                        <div className={`rounded-lg border p-3 text-xs space-y-1 ${palette.input}`}>
                          <p className="font-medium">Static File Analysis</p>
                          <p className={`font-mono text-[11px] ${palette.subtleText}`}>
                            {fileExplanation.lineCount} lines · {fileExplanation.charCount} chars · {fileExplanation.imports} imports
                          </p>
                          {fileExplanation.exports.length > 0 && (
                            <p className="font-mono text-[11px]">Exports: {fileExplanation.exports.join(', ')}</p>
                          )}
                          {fileExplanation.tables.length > 0 && (
                            <p className="font-mono text-[11px]">Tables: {fileExplanation.tables.join(', ')}</p>
                          )}
                        </div>
                      )}
                      <textarea
                        value={activeDraftValue}
                        onChange={(e) => {
                          const val = e.target.value;
                          setDraftsByKey((prev) => ({ ...prev, [activeDraftKey]: val }));
                        }}
                        onKeyDown={(e) => {
                          if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
                            e.preventDefault();
                            service.saveFile(activeFile.path, activeDraftValue);
                            clearDraftKey(activeDraftKey);
                            setNotice(`Saved ${activeFile.path}.`);
                          }
                        }}
                        className={`w-full h-[420px] rounded-lg border p-3 font-mono text-xs leading-relaxed ${palette.input}`}
                      />
                    </>
                  ) : (
                    <p className={`text-xs ${palette.subtleText}`}>No files in workspace yet.</p>
                  )}
                </div>
              </div>

              {config.showTerminalPanel && (
                <div className={`rounded-xl border ${palette.surface} p-4 space-y-3`}>
                  <div className="flex items-center gap-2 text-xs font-semibold">
                    <Terminal className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Safe Command Runner</span>
                    <span className={`font-normal ${palette.subtleText}`}>Allowed: ls, files, test, scan, status</span>
                  </div>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      service.runSafeCommand(terminalCmd);
                    }}
                    className="flex gap-2"
                  >
                    <input
                      value={terminalCmd}
                      onChange={(e) => setTerminalCmd(e.target.value)}
                      className={`flex-1 rounded-lg border px-3 py-1.5 font-mono text-xs ${palette.input}`}
                    />
                    <button type="submit" className="rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs text-white cursor-pointer">
                      Run
                    </button>
                  </form>
                  {ws.terminalOutput.length > 0 && (
                    <div className="space-y-2">
                      {ws.terminalOutput.slice(0, 5).map((entry, idx) => (
                        <div key={`${entry.at}-${idx}`} className={`rounded-lg border p-3 text-xs font-mono ${palette.input}`}>
                          <div className="flex items-center justify-between gap-2 pb-1 text-[11px]">
                            <span>$ {entry.command}</span>
                            <span className={entry.ok ? 'text-emerald-500' : 'text-rose-500'}>
                              {entry.ok ? 'ok' : 'blocked/fail'}
                            </span>
                          </div>
                          <pre className="whitespace-pre-wrap overflow-x-auto">{entry.output}</pre>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {section === 'architecture' && (
            <div className={`rounded-xl border ${palette.surface} p-5 space-y-4`}>
              <h1 className="text-lg font-semibold">Architecture Diagram</h1>
              <div className="overflow-x-auto">
                <svg viewBox="0 0 760 180" className="w-full min-w-[540px] h-auto" role="img" aria-label="Project application architecture">
                  <rect x="20" y="45" width="150" height="80" rx="8" fill="none" stroke="#64748b" strokeWidth="1.5" />
                  <text x="95" y="80" textAnchor="middle" className="fill-current text-xs font-semibold">Frontend UI</text>
                  <text x="95" y="100" textAnchor="middle" fill="#94a3b8" className="text-[10px]">App · Profile · Admin</text>
                  <rect x="220" y="45" width="150" height="80" rx="8" fill="none" stroke="#4f46e5" strokeWidth="1.5" />
                  <text x="295" y="80" textAnchor="middle" className="fill-current text-xs font-semibold">Auth & API</text>
                  <text x="295" y="100" textAnchor="middle" fill="#94a3b8" className="text-[10px]">{ws.apiSpecs.length} endpoints</text>
                  <rect x="420" y="45" width="150" height="80" rx="8" fill="none" stroke="#16a34a" strokeWidth="1.5" />
                  <text x="495" y="80" textAnchor="middle" className="fill-current text-xs font-semibold">{ws.databaseProvider}</text>
                  <text x="495" y="100" textAnchor="middle" fill="#94a3b8" className="text-[10px]">{ws.dbTables.length} entities</text>
                  <rect x="615" y="45" width="125" height="80" rx="8" fill="none" stroke="#64748b" strokeWidth="1.5" />
                  <text x="677" y="80" textAnchor="middle" className="fill-current text-xs font-semibold">Tests & Docs</text>
                  <text x="677" y="100" textAnchor="middle" fill="#94a3b8" className="text-[10px]">OpenAPI · Vitest</text>
                  <line x1="170" y1="85" x2="220" y2="85" stroke="#64748b" strokeWidth="1.5" />
                  <line x1="370" y1="85" x2="420" y2="85" stroke="#64748b" strokeWidth="1.5" />
                  <line x1="570" y1="85" x2="615" y2="85" stroke="#64748b" strokeWidth="1.5" />
                </svg>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  service.addMemoryNote(memoryInput);
                  setMemoryInput('');
                }}
                className="flex gap-2"
              >
                <input
                  value={memoryInput}
                  onChange={(e) => setMemoryInput(e.target.value)}
                  placeholder="Record architectural decision..."
                  className={`flex-1 rounded-lg border px-3 py-1.5 text-xs ${palette.input}`}
                />
                <button type="submit" className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs text-white cursor-pointer">
                  Save Note
                </button>
              </form>
              {ws.memoryNotes.length > 0 && (
                <ul className={`text-xs space-y-1 ${palette.subtleText}`}>
                  {ws.memoryNotes.map((m) => <li key={m.id}>{m.text}</li>)}
                </ul>
              )}
            </div>
          )}

          {section === 'agents' && (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {snap.agents.map((a) => (
                  <div key={a.id} className={`rounded-xl border ${palette.surface} p-4 space-y-1.5`}>
                    <p className={`text-xs ${palette.subtleText}`}>{a.role} · {a.model}</p>
                    <h3 className="text-sm font-semibold">{a.name}</h3>
                    <p className={`text-xs ${palette.subtleText}`}>{a.description}</p>
                  </div>
                ))}
              </div>
              {ws.workflows.length > 0 && (
                <div className={`rounded-xl border ${palette.surface} p-4 space-y-2`}>
                  <h2 className="text-sm font-semibold">Workflow Runs</h2>
                  {ws.workflows.map((wf) => (
                    <div key={wf.id} className="flex flex-wrap items-center justify-between gap-2 text-xs py-2 border-t border-slate-800/30">
                      <span className="truncate max-w-md">{wf.prompt}</span>
                      <div className="flex items-center gap-2 font-mono">
                        <span>{wf.status}</span>
                        <button type="button" onClick={() => service.controlWorkflow(wf.id, 'pause')} className="underline cursor-pointer">Pause</button>
                        <button type="button" onClick={() => service.controlWorkflow(wf.id, 'resume')} className="underline cursor-pointer">Resume</button>
                        <button type="button" onClick={() => service.controlWorkflow(wf.id, 'cancel')} className="underline cursor-pointer">Cancel</button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {section === 'database' && (() => {
            const schemaFile = ws.files.find((f) => f.path === 'db/001_schema.sql' || f.path === 'db/firestore.rules');
            return (
              <div className={`rounded-xl border ${palette.surface} p-5 space-y-4`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h1 className="text-lg font-semibold">Database Studio ({ws.databaseProvider})</h1>
                  <div className="flex items-center gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        const nextDb = ws.databaseProvider === 'postgresql' ? 'firestore' : 'postgresql';
                        setDbChoice(nextDb);
                        service.generateApplication(appPrompt, nextDb);
                        setNotice(`Regenerated workspace schema targeting ${nextDb}.`);
                      }}
                      className={`rounded-lg border ${palette.surface} px-3 py-1.5 cursor-pointer`}
                    >
                      Switch to {ws.databaseProvider === 'postgresql' ? 'Firestore' : 'PostgreSQL'}
                    </button>
                  </div>
                </div>
                {ws.dbTables.length === 0 ? (
                  <p className={`text-xs ${palette.subtleText}`}>Generate an application to inspect PostgreSQL tables or Firestore collections.</p>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {ws.dbTables.map((t) => (
                      <div key={t.name} className={`rounded-lg border ${palette.surface} p-4 space-y-2`}>
                        <p className="font-mono text-sm font-semibold">{t.name}</p>
                        <p className={`font-mono text-xs ${palette.subtleText}`}>{t.columns.join(' · ')}</p>
                      </div>
                    ))}
                  </div>
                )}
                {schemaFile && (
                  <div className="space-y-1.5 pt-2">
                    <p className="font-mono text-xs font-medium">{schemaFile.path}</p>
                    <pre className={`rounded-lg border p-3 text-xs font-mono overflow-x-auto max-h-72 ${palette.input}`}>
                      {schemaFile.content}
                    </pre>
                  </div>
                )}
              </div>
            );
          })()}

          {section === 'api' && (() => {
            const activeEp = ws.apiSpecs.find((ep) => `${ep.method}:${ep.path}` === selectedEndpointKey) ?? ws.apiSpecs[0] ?? null;
            const openApiFile = ws.files.find((f) => f.path === 'docs/OPENAPI.json');
            return (
              <div className="space-y-4">
                <div className={`rounded-xl border ${palette.surface} p-5 space-y-3`}>
                  <h1 className="text-lg font-semibold">API Studio</h1>
                  {ws.apiSpecs.length === 0 ? (
                    <p className={`text-xs ${palette.subtleText}`}>Generate an application to populate OpenAPI endpoints.</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className={palette.subtleText}>
                          <tr><th className="py-2 pr-4">Method</th><th className="py-2 pr-4">Path</th><th className="py-2 pr-4">Auth</th><th className="py-2">Summary</th></tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/30">
                          {ws.apiSpecs.map((ep) => {
                            const key = `${ep.method}:${ep.path}`;
                            return (
                              <tr
                                key={key}
                                onClick={() => setSelectedEndpointKey(key)}
                                className={`cursor-pointer ${activeEp && `${activeEp.method}:${activeEp.path}` === key ? 'bg-indigo-600/10' : ''}`}
                              >
                                <td className="py-2 pr-4 font-mono font-semibold">{ep.method}</td>
                                <td className="py-2 pr-4 font-mono">{ep.path}</td>
                                <td className="py-2 pr-4">{ep.authRequired ? 'Required' : 'Public'}</td>
                                <td className={`py-2 ${palette.subtleText}`}>{ep.summary}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
                {activeEp && (
                  <div className={`rounded-xl border ${palette.surface} p-5 space-y-2`}>
                    <h2 className="font-mono text-xs font-semibold">
                      {activeEp.method} {activeEp.path}
                    </h2>
                    <p className={`text-xs ${palette.subtleText}`}>{activeEp.summary}</p>
                    <pre className={`rounded-lg border p-3 text-xs font-mono overflow-x-auto ${palette.input}`}>
{`curl -X ${activeEp.method} "https://your-project.example${activeEp.path}"${
  activeEp.authRequired ? ' \\\n  -H "Authorization: Bearer $TOKEN"' : ''
}${activeEp.method === 'POST' ? ' \\\n  -H "Content-Type: application/json" \\\n  -d \'{}\'' : ''}`}
                    </pre>
                  </div>
                )}
                {openApiFile && (
                  <div className={`rounded-xl border ${palette.surface} p-5 space-y-2`}>
                    <h2 className="font-mono text-xs font-semibold">docs/OPENAPI.json</h2>
                    <pre className={`rounded-lg border p-3 text-xs font-mono overflow-x-auto max-h-60 ${palette.input}`}>
                      {openApiFile.content}
                    </pre>
                  </div>
                )}
              </div>
            );
          })()}

          {section === 'testing' && (
            <div className={`rounded-xl border ${palette.surface} p-5 space-y-4`}>
              <div className="flex items-center justify-between gap-2">
                <h1 className="text-lg font-semibold">Testing Workspace</h1>
                <button type="button" onClick={() => service.runTestsAndScan()} className="rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs text-white cursor-pointer">
                  Run All Suites
                </button>
              </div>
              <div className="divide-y divide-slate-800/30 text-xs">
                {ws.tests.map((t) => (
                  <div key={t.id} className="py-2.5 flex items-start justify-between gap-3">
                    <div>
                      <p className="font-medium">{t.suite}</p>
                      <p className={palette.subtleText}>{t.detail}</p>
                    </div>
                    <span className={`font-mono ${t.status === 'pass' ? 'text-emerald-500' : 'text-rose-500'}`}>{t.status.toUpperCase()}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {section === 'debugging' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h1 className="text-lg font-semibold">Debugging Workspace</h1>
                <button
                  type="button"
                  onClick={() => {
                    service.injectControlledFailure();
                    setNotice('Introduced controlled fault to test AI debugging and patch verification.');
                  }}
                  className={`rounded-lg border ${palette.surface} px-3.5 py-1.5 text-xs font-medium cursor-pointer`}
                >
                  Simulate Controlled Fault
                </button>
              </div>
              {ws.incidents.length === 0 ? (
                <p className={`text-xs ${palette.subtleText}`}>No active incidents. Trigger a controlled fault to test recovery patching.</p>
              ) : (
                ws.incidents.map((inc) => (
                  <div key={inc.id} className={`rounded-xl border ${palette.surface} p-4 space-y-2 text-xs`}>
                    <div className="flex items-center justify-between">
                      <p className="font-semibold text-sm">{inc.title}</p>
                      <span className="font-mono">{inc.status}</span>
                    </div>
                    <p className={palette.subtleText}>{inc.explanation}</p>
                    <pre className={`rounded border p-2 font-mono overflow-x-auto ${palette.input}`}>{inc.stackTrace}</pre>
                    {inc.status === 'open' && (
                      <button
                        type="button"
                        onClick={() => {
                          service.applyDebugPatch(inc.id);
                          setNotice('Applied debugging patch and re-ran validation suites.');
                        }}
                        className="rounded-lg bg-indigo-600 px-3.5 py-1.5 text-white cursor-pointer"
                      >
                        Apply & Verify Patch
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {section === 'review' && (
            <div className="space-y-4">
              <h1 className="text-lg font-semibold">Code Review Workspace</h1>
              {ws.pendingDiffs.length === 0 ? (
                <p className={`text-xs ${palette.subtleText}`}>No review items queued. Propose an incremental feature in App Builder.</p>
              ) : (
                ws.pendingDiffs.map((diff) => (
                  <div key={diff.id} className={`rounded-xl border ${palette.surface} p-4 space-y-3 text-xs`}>
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="font-semibold text-sm">{diff.title}</p>
                        <p className={`font-mono ${palette.subtleText}`}>{diff.filePath} · risk {diff.risk}</p>
                      </div>
                      <span className="font-mono">{diff.status}</span>
                    </div>
                    <pre className={`rounded border p-3 font-mono max-h-48 overflow-auto ${palette.input}`}>
                      {diff.after.slice(diff.before.length) || 'No delta.'}
                    </pre>
                    {diff.status === 'pending' && (
                      <div className="flex gap-2">
                        <button type="button" onClick={() => service.resolvePendingDiff(diff.id, true)} className="rounded-lg bg-indigo-600 px-3 py-1.5 text-white cursor-pointer">
                          Approve & Apply
                        </button>
                        <button type="button" onClick={() => service.resolvePendingDiff(diff.id, false)} className={`rounded-lg border ${palette.surface} px-3 py-1.5 cursor-pointer`}>
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {section === 'docs' && (
            <div className="space-y-4">
              {ws.files.filter((f) => f.path.endsWith('.md') || f.path.endsWith('OPENAPI.json')).map((doc) => (
                <article key={doc.path} className={`rounded-xl border ${palette.surface} p-5 space-y-2`}>
                  <h2 className="font-mono text-xs font-semibold">{doc.path}</h2>
                  <pre className={`text-xs font-mono whitespace-pre-wrap ${palette.subtleText}`}>{doc.content}</pre>
                </article>
              ))}
            </div>
          )}

          {section === 'git' && (
            <div className={`rounded-xl border ${palette.surface} p-5 space-y-4`}>
              <h1 className="text-lg font-semibold">Git History (branch: {ws.activeBranch})</h1>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const msg = commitMessage.trim() || `chore: snapshot ${ws.files.length} files`;
                  service.commitSnapshot(msg);
                  setCommitMessage('');
                  setNotice(`Recorded commit "${msg}".`);
                }}
                className="flex flex-wrap gap-2"
              >
                <input
                  value={commitMessage}
                  onChange={(e) => setCommitMessage(e.target.value)}
                  placeholder="Commit message (e.g. feat: add user profile validation)"
                  className={`flex-1 min-w-[220px] rounded-lg border px-3 py-1.5 text-xs ${palette.input}`}
                />
                <button type="submit" className="rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white cursor-pointer whitespace-nowrap">
                  Commit Snapshot
                </button>
              </form>
              {ws.commits.length === 0 ? (
                <p className={`text-xs ${palette.subtleText}`}>No commits recorded yet.</p>
              ) : (
                <div className="divide-y divide-slate-800/30 text-xs">
                  {ws.commits.map((c) => (
                    <div key={c.id} className="py-2.5 flex items-center justify-between gap-3">
                      <div>
                        <p className="font-medium">{c.message}</p>
                        <p className={`font-mono ${palette.subtleText}`}>{c.id} · {c.filesChanged} files</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          service.rollbackToCommit(c.id);
                          setNotice(`Rolled workspace back to ${c.id}.`);
                        }}
                        className={`inline-flex items-center gap-1 rounded-md border ${palette.surface} px-2.5 py-1 cursor-pointer`}
                      >
                        <RotateCcw className="h-3 w-3" aria-hidden="true" />
                        <span>Rollback</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {section === 'deploy' && (
            <div className={`rounded-xl border ${palette.surface} p-5 space-y-4`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h1 className="text-lg font-semibold">Build & Deployment</h1>
                  <p className={`text-sm ${palette.subtleText}`}>{ws.lastBuildSummary}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    downloadJsonFile(`${ws.projectId}-release-manifest.json`, {
                      projectId: ws.projectId,
                      branch: ws.activeBranch,
                      databaseProvider: ws.databaseProvider,
                      deploymentPreviewReady: ws.deploymentPreviewReady,
                      filesCount: ws.files.length,
                      tests: ws.tests,
                      findingsCount: ws.findings.length,
                      exportedAt: new Date().toISOString(),
                    });
                    setNotice('Downloaded release manifest JSON.');
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg border ${palette.surface} px-3 py-1.5 text-xs cursor-pointer`}
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Export Manifest</span>
                </button>
              </div>
              <p className="inline-flex items-center gap-2 text-xs">
                <CheckCircle2 className={`h-4 w-4 ${ws.deploymentPreviewReady ? 'text-emerald-500' : 'text-slate-500'}`} aria-hidden="true" />
                <span>{ws.deploymentPreviewReady ? 'Controlled preview verified — production release requires human approval and configured live DB/hosting credentials.' : 'Run checks to verify build readiness before release.'}</span>
              </p>
              <div className="divide-y divide-slate-800/30 text-xs">
                <div className="py-2 flex items-center justify-between">
                  <span>Automated test suites</span>
                  <span className="font-mono">
                    {ws.tests.length > 0 ? `${ws.tests.filter((t) => t.status === 'pass').length}/${ws.tests.length} pass` : 'not run'}
                  </span>
                </div>
                <div className="py-2 flex items-center justify-between">
                  <span>Critical security findings</span>
                  <span className="font-mono">{ws.findings.filter((f) => f.severity === 'critical').length}</span>
                </div>
                <div className="py-2 flex items-center justify-between">
                  <span>Pending code reviews</span>
                  <span className="font-mono">{ws.pendingDiffs.filter((d) => d.status === 'pending').length}</span>
                </div>
                <div className="py-2 flex items-center justify-between">
                  <span>Open debugging incidents</span>
                  <span className="font-mono">{ws.incidents.filter((i) => i.status === 'open').length}</span>
                </div>
              </div>
            </div>
          )}

          {section === 'security' && (
            <div className="space-y-4">
              <div className={`rounded-xl border ${palette.surface} p-5 space-y-2`}>
                <h1 className="text-lg font-semibold">Security Findings ({ws.findings.length})</h1>
                {ws.findings.length === 0 ? (
                  <p className={`text-xs ${palette.subtleText}`}>Zero leaked secrets, prompt-injection patterns, or unsafe code detected.</p>
                ) : (
                  <ul className="divide-y divide-slate-800/30 text-xs">
                    {ws.findings.map((f) => (
                      <li key={f.id} className="py-2">
                        <span className="font-mono font-semibold mr-2">{f.severity.toUpperCase()}</span>
                        <span className={`font-mono mr-2 ${palette.subtleText}`}>{f.filePath}:{f.line}</span>
                        <span>{f.message}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className={`rounded-xl border ${palette.surface} p-5 space-y-2`}>
                <h2 className="text-sm font-semibold">Audit Trail</h2>
                <ul className="divide-y divide-slate-800/30 text-xs">
                  {ws.audits.slice(0, 12).map((a) => (
                    <li key={a.id} className="py-1.5 flex items-center justify-between gap-2">
                      <span><span className="font-mono mr-2">{a.action}</span><span className={palette.subtleText}>{a.detail}</span></span>
                      <span className="font-mono">{a.outcome}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
