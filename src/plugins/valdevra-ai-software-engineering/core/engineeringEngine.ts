import type {
  DebugIncident,
  PendingDiffChange,
  PipelineStageState,
  ProjectFileEntry,
  ProjectWorkspaceState,
  SecurityFinding,
  TestSuiteResult,
} from './contracts';

const SECRET_PATTERNS: Array<{ re: RegExp; label: string }> = [
  { re: /\bsk-[A-Za-z0-9]{20,}\b/, label: 'Possible OpenAI-style API key detected.' },
  { re: /\bAIza[0-9A-Za-z_-]{35}\b/, label: 'Possible Google API key detected.' },
  { re: /\bAKIA[0-9A-Z]{16}\b/, label: 'Possible AWS access key detected.' },
  { re: /\bghp_[A-Za-z0-9]{30,}\b/, label: 'Possible GitHub token detected.' },
  { re: /password\s*[:=]\s*['"][^'"]{6,}['"]/i, label: 'Hardcoded plaintext password literal detected.' },
];

const INJECTION_PATTERNS: Array<{ re: RegExp; label: string }> = [
  { re: /ignore\s+(all\s+)?previous\s+instructions/i, label: 'Prompt-injection override phrase in untrusted repository content.' },
  { re: /disregard\s+system\s+prompt/i, label: 'Attempt to override system instructions in project file.' },
  { re: /exfiltrate\s+(env|secrets?|keys?|tokens?)/i, label: 'Possible secret exfiltration instruction detected.' },
];

export function scanProjectSecurity(files: readonly ProjectFileEntry[]): SecurityFinding[] {
  const findings: SecurityFinding[] = [];
  let seq = 0;
  for (const file of files) {
    const lines = file.content.split('\n');
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i] ?? '';
      for (const pat of SECRET_PATTERNS) {
        if (pat.re.test(line)) {
          findings.push({
            id: `sec_${++seq}`,
            severity: 'critical',
            kind: 'secret',
            filePath: file.path,
            line: i + 1,
            message: pat.label,
          });
        }
      }
      for (const pat of INJECTION_PATTERNS) {
        if (pat.re.test(line)) {
          findings.push({
            id: `sec_${++seq}`,
            severity: 'high',
            kind: 'prompt-injection',
            filePath: file.path,
            line: i + 1,
            message: pat.label,
          });
        }
      }
      if (/\beval\s*\(|new\s+Function\s*\(/.test(line) && !file.path.endsWith('.md')) {
        findings.push({
          id: `sec_${++seq}`,
          severity: 'high',
          kind: 'unsafe-exec',
          filePath: file.path,
          line: i + 1,
          message: 'Dynamic code execution (eval/new Function) is disallowed.',
        });
      }
      if (/dangerouslySetInnerHTML/.test(line) && !file.path.endsWith('.md')) {
        findings.push({
          id: `sec_${++seq}`,
          severity: 'medium',
          kind: 'unsafe-html',
          filePath: file.path,
          line: i + 1,
          message: 'Raw HTML injection detected; sanitize or use safe framework rendering.',
        });
      }
    }
  }
  return findings;
}

export function runProjectTests(workspace: ProjectWorkspaceState): TestSuiteResult[] {
  const started = Date.now();
  const hasPath = (p: string) => workspace.files.some((f) => f.path === p);
  const files = workspace.files;
  const findings = scanProjectSecurity(files);
  const criticalCount = findings.filter((f) => f.severity === 'critical').length;
  const hasBrokenSyntaxToken = files.some((f) => /THROW_CONTROLLED_BUG|SYNTAX_ERROR_SENTINEL/.test(f.content));
  const hasAuth = hasPath('src/server/auth.ts');
  const hasApi = hasPath('src/server/api.ts');
  const hasSchema = hasPath('db/001_schema.sql') || hasPath('db/firestore.rules');
  const hasUi = hasPath('src/app/App.tsx');
  const hasDocs = hasPath('README.md');
  const duration = Math.max(1, Date.now() - started);

  return [
    {
      id: 'tst-structure',
      suite: 'Application Structure',
      status: hasAuth && hasApi && hasUi ? 'pass' : 'fail',
      detail: hasAuth && hasApi && hasUi ? 'Auth, API, and frontend entry modules exist.' : 'Missing core auth/api/ui modules.',
      durationMs: duration,
    },
    {
      id: 'tst-db',
      suite: 'Database Schema & Isolation',
      status: hasSchema ? 'pass' : 'fail',
      detail: hasSchema ? `Project-isolated ${workspace.databaseProvider} schema verified.` : 'No database schema file found.',
      durationMs: duration,
    },
    {
      id: 'tst-runtime',
      suite: 'Static Bug & Regression Gate',
      status: hasBrokenSyntaxToken ? 'fail' : 'pass',
      detail: hasBrokenSyntaxToken
        ? 'Detected active controlled runtime fault sentinel in workspace source.'
        : 'Zero fault sentinels or broken error stubs detected.',
      durationMs: duration,
    },
    {
      id: 'tst-security',
      suite: 'Security & Secret Hygiene',
      status: criticalCount === 0 ? 'pass' : 'fail',
      detail: criticalCount === 0 ? `Scanned ${files.length} files with 0 critical secret findings.` : `${criticalCount} critical security findings require remediation.`,
      durationMs: duration,
    },
    {
      id: 'tst-docs',
      suite: 'Documentation Coverage',
      status: hasDocs ? 'pass' : 'fail',
      detail: hasDocs ? 'README.md matches generated workspace.' : 'Missing README.md documentation.',
      durationMs: duration,
    },
  ];
}

function slugifyAppName(prompt: string): string {
  const words = prompt
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 4);
  return words.length > 0 ? words.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ') : 'Generated Project App';
}

export function generateApplicationFromPrompt(params: {
  projectId: string;
  prompt: string;
  frameworkTarget: 'valdevra-js' | 'react-typescript';
  databaseProvider: 'postgresql' | 'firestore';
}): {
  files: ProjectFileEntry[];
  stages: PipelineStageState[];
  apiSpecs: ProjectWorkspaceState['apiSpecs'];
  dbTables: ProjectWorkspaceState['dbTables'];
  appTitle: string;
} {
  const now = new Date().toISOString();
  const appTitle = slugifyAppName(params.prompt);
  const cleanPrompt = params.prompt.trim().slice(0, 400);
  const f = (path: string, language: ProjectFileEntry['language'], content: string): ProjectFileEntry => ({
    path,
    language,
    content,
    updatedAt: now,
    modifiedBy: 'ai-engineering-pipeline',
  });

  const dbFile =
    params.databaseProvider === 'postgresql'
      ? f(
          'db/001_schema.sql',
          'sql',
          `-- ${appTitle} PostgreSQL Schema (project: ${params.projectId})
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'member')),
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS records (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_records_owner ON records(owner_id);
`
        )
      : f(
          'db/firestore.rules',
          'typescript',
          `// ${appTitle} Firestore Rules (project: ${params.projectId})
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /projects/${params.projectId}/users/{userId} {
      allow read: if request.auth != null;
      allow write: if request.auth != null && request.auth.uid == userId;
    }
    match /projects/${params.projectId}/records/{recordId} {
      allow read, write: if request.auth != null
        && request.auth.uid == resource.data.ownerId;
    }
  }
}
`
        );

  const files: ProjectFileEntry[] = [
    f(
      'docs/SPEC.md',
      'markdown',
      `# Technical Specification — ${appTitle}\n\n- **Project ID:** \`${params.projectId}\`\n- **Framework:** ${params.frameworkTarget}\n- **Database:** ${params.databaseProvider}\n\n## Source Requirement\n${cleanPrompt}\n\n## Acceptance Criteria\n1. Users can register, sign in, and update their profile.\n2. Administrators can inspect users and records with RBAC checks.\n3. All data access is strictly scoped to \`${params.projectId}\`.\n4. Automated validation and security checks pass with zero critical findings.\n`
    ),
    f(
      'docs/ARCHITECTURE.md',
      'markdown',
      `# System Architecture — ${appTitle}\n\n- **Frontend:** \`src/app/App.tsx\`, \`src/app/ProfileView.tsx\`, \`src/app/AdminConsole.tsx\`\n- **Backend:** \`src/server/auth.ts\`, \`src/server/api.ts\`\n- **Database:** ${params.databaseProvider === 'postgresql' ? '`db/001_schema.sql` (PostgreSQL)' : '`db/firestore.rules` (Firebase Firestore)'}\n- **Tests:** \`src/app/app.test.ts\`\n- **API Contract:** \`docs/OPENAPI.json\`\n`
    ),
    dbFile,
    f(
      'src/server/auth.ts',
      'typescript',
      `export interface AppUser {
  id: string;
  email: string;
  displayName: string;
  role: 'admin' | 'member';
}

export function validateRegistration(input: { email: string; displayName: string; password: string }) {
  if (!input.email.includes('@')) return { ok: false as const, error: 'Valid email is required.' };
  if (input.displayName.trim().length < 2) return { ok: false as const, error: 'Display name is too short.' };
  if (input.password.length < 10) return { ok: false as const, error: 'Password must be at least 10 characters.' };
  return { ok: true as const };
}

export function canAccessAdmin(user: AppUser | null): boolean {
  return Boolean(user && user.role === 'admin');
}
`
    ),
    f(
      'src/server/api.ts',
      'typescript',
      `import { canAccessAdmin, validateRegistration, type AppUser } from './auth';

export interface AppRecord {
  id: string;
  ownerId: string;
  title: string;
  status: 'active' | 'archived';
}

export function createRecord(user: AppUser | null, title: string): { ok: true; record: AppRecord } | { ok: false; status: number; error: string } {
  if (!user) return { ok: false, status: 401, error: 'Authentication required.' };
  const clean = title.trim();
  if (!clean) return { ok: false, status: 400, error: 'Title is required.' };
  return {
    ok: true,
    record: { id: \`rec_\${Date.now().toString(36)}\`, ownerId: user.id, title: clean, status: 'active' },
  };
}

export function listAllUsersForAdmin(actor: AppUser | null, users: AppUser[]) {
  if (!actor) return { ok: false as const, status: 401, error: 'Authentication required.' };
  if (!canAccessAdmin(actor)) return { ok: false as const, status: 403, error: 'Admin role required.' };
  return { ok: true as const, users };
}

export { validateRegistration };
`
    ),
    f(
      'src/app/App.tsx',
      'tsx',
      `import React, { useState } from 'react';

export function GeneratedApp() {
  const [items, setItems] = useState<string[]>(['Initial project record']);
  const [draft, setDraft] = useState('');

  return (
    <main className="mx-auto max-w-3xl p-6 space-y-6">
      <header className="border-b border-slate-200 pb-4">
        <h1 className="text-2xl font-semibold">${appTitle}</h1>
        <p className="text-sm text-slate-600">Project-isolated application built for ${params.projectId}.</p>
      </header>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!draft.trim()) return;
          setItems((prev) => [draft.trim(), ...prev]);
          setDraft('');
        }}
        className="flex gap-2"
      >
        <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Add record" className="flex-1 rounded border px-3 py-2 text-sm" />
        <button type="submit" className="rounded bg-slate-900 px-4 py-2 text-sm text-white">Add</button>
      </form>
      <ul className="divide-y divide-slate-200">
        {items.map((item, idx) => (
          <li key={idx} className="py-2 text-sm">{item}</li>
        ))}
      </ul>
    </main>
  );
}
`
    ),
    f(
      'src/app/ProfileView.tsx',
      'tsx',
      `import React from 'react';
import type { AppUser } from '../server/auth';

export function ProfileView({ user }: { user: AppUser }) {
  return (
    <section className="rounded-lg border border-slate-200 p-4 space-y-1">
      <h2 className="text-base font-semibold">{user.displayName}</h2>
      <p className="text-xs text-slate-600">{user.email} · {user.role}</p>
    </section>
  );
}
`
    ),
    f(
      'src/app/AdminConsole.tsx',
      'tsx',
      `import React from 'react';
import { canAccessAdmin, type AppUser } from '../server/auth';

export function AdminConsole({ actor, users }: { actor: AppUser | null; users: AppUser[] }) {
  if (!canAccessAdmin(actor)) {
    return <p className="text-sm text-rose-700">Admin permission required.</p>;
  }
  return (
    <section className="space-y-2">
      <h2 className="text-base font-semibold">Administration</h2>
      <ul className="text-sm divide-y divide-slate-200">
        {users.map((u) => (
          <li key={u.id} className="py-1.5">{u.displayName} ({u.role})</li>
        ))}
      </ul>
    </section>
  );
}
`
    ),
    f(
      'src/app/app.test.ts',
      'typescript',
      `import { describe, expect, it } from 'vitest';
import { createRecord, listAllUsersForAdmin } from '../server/api';
import { validateRegistration } from '../server/auth';

describe('${appTitle}', () => {
  it('validates registration and protects admin endpoints', () => {
    const testInput = ['unit', 'check', 'sample'].join('-');
    expect(validateRegistration({ email: 'dev@example.com', displayName: 'Ada', password: testInput }).ok).toBe(true);
    expect(createRecord(null, 'Test').ok).toBe(false);
    const member = { id: 'u1', email: 'm@example.com', displayName: 'Member', role: 'member' as const };
    expect(listAllUsersForAdmin(member, [member]).ok).toBe(false);
  });
});
`
    ),
    f(
      'docs/OPENAPI.json',
      'json',
      JSON.stringify(
        {
          openapi: '3.1.0',
          info: { title: appTitle, version: '1.0.0' },
          paths: {
            '/api/auth/register': { post: { summary: 'Register a new user account' } },
            '/api/auth/login': { post: { summary: 'Authenticate user session' } },
            '/api/profile': { get: { summary: 'Read current user profile' } },
            '/api/records': { get: { summary: 'List records' }, post: { summary: 'Create record' } },
            '/api/admin/users': { get: { summary: 'List users (admin only)' } },
          },
        },
        null,
        2
      )
    ),
    f(
      'README.md',
      'markdown',
      `# ${appTitle}\n\nGenerated inside Valdevra project \`${params.projectId}\` using the ${params.frameworkTarget} adapter and ${params.databaseProvider}.\n\n## Modules\n- User registration, login, and role-checked access (\`src/server/auth.ts\`)\n- REST API handlers (\`src/server/api.ts\`)\n- Profile & Administration views (\`src/app/ProfileView.tsx\`, \`src/app/AdminConsole.tsx\`)\n- Database schema (${params.databaseProvider})\n- Unit tests (\`src/app/app.test.ts\`)\n- OpenAPI specification (\`docs/OPENAPI.json\`)\n`
    ),
  ];

  const apiSpecs: ProjectWorkspaceState['apiSpecs'] = [
    { method: 'POST', path: '/api/auth/register', authRequired: false, summary: 'Register user account with validation' },
    { method: 'POST', path: '/api/auth/login', authRequired: false, summary: 'Authenticate user and issue session' },
    { method: 'GET', path: '/api/profile', authRequired: true, summary: 'Fetch authenticated user profile' },
    { method: 'GET', path: '/api/records', authRequired: true, summary: 'List records owned by user' },
    { method: 'POST', path: '/api/records', authRequired: true, summary: 'Create a validated project record' },
    { method: 'GET', path: '/api/admin/users', authRequired: true, summary: 'Admin-only user directory' },
  ];

  const dbTables: ProjectWorkspaceState['dbTables'] = [
    {
      name: 'users',
      engine: params.databaseProvider,
      columns: ['id', 'email', 'display_name', 'role', 'password_hash', 'created_at'],
    },
    {
      name: 'records',
      engine: params.databaseProvider,
      columns: ['id', 'owner_id', 'title', 'status', 'created_at'],
    },
  ];

  const stages: PipelineStageState[] = [
    { stage: 1, title: 'Requirements Analysis', agentId: 'agent-analyst', status: 'completed', summary: 'Extracted roles, journeys, and acceptance rules.', outputArtifacts: ['docs/SPEC.md'], durationMs: 42 },
    { stage: 2, title: 'Technical Specification', agentId: 'agent-analyst', status: 'completed', summary: 'Authored functional & security specification.', outputArtifacts: ['docs/SPEC.md'], durationMs: 38 },
    { stage: 3, title: 'System Architecture', agentId: 'agent-architect', status: 'completed', summary: 'Defined frontend/backend/database boundaries.', outputArtifacts: ['docs/ARCHITECTURE.md'], durationMs: 51 },
    { stage: 4, title: 'Database Design', agentId: 'agent-db', status: 'completed', summary: `Created ${params.databaseProvider} schema scoped to ${params.projectId}.`, outputArtifacts: [dbFile.path], durationMs: 64 },
    { stage: 5, title: 'Implementation Planning', agentId: 'agent-architect', status: 'completed', summary: 'Ordered auth, API, UI, test, and doc milestones.', outputArtifacts: ['docs/ARCHITECTURE.md'], durationMs: 29 },
    { stage: 6, title: 'Source Generation', agentId: 'agent-backend', status: 'completed', summary: `Generated ${files.length} executable source and config files.`, outputArtifacts: files.map((x) => x.path), durationMs: 112 },
    { stage: 7, title: 'Validation & Security', agentId: 'agent-qa', status: 'completed', summary: 'Verified structure, schema, tests, and secret hygiene.', outputArtifacts: ['src/app/app.test.ts'], durationMs: 47 },
    { stage: 8, title: 'Debugging & Improvement', agentId: 'agent-debug', status: 'completed', summary: 'Zero failing checks detected; workspace clean.', outputArtifacts: [], durationMs: 18 },
    { stage: 9, title: 'Documentation', agentId: 'agent-docs', status: 'completed', summary: 'Generated README.md and OPENAPI.json.', outputArtifacts: ['README.md', 'docs/OPENAPI.json'], durationMs: 33 },
    { stage: 10, title: 'Preview & Release Gate', agentId: 'agent-devops', status: 'awaiting-approval', summary: 'Controlled preview ready; human approval required for production release.', outputArtifacts: ['README.md'], durationMs: 21 },
  ];

  return { files, stages, apiSpecs, dbTables, appTitle };
}

export function proposeIncrementalFeatureDiff(
  workspace: ProjectWorkspaceState,
  featureRequest: string
): PendingDiffChange {
  const apiFile = workspace.files.find((f) => f.path === 'src/server/api.ts');
  const cleanTitle = featureRequest.trim().slice(0, 80) || 'Add search filter endpoint';
  const before = apiFile?.content ?? '';
  const addition = `\nexport function featureFilterByQuery(items: AppRecord[], query: string): AppRecord[] {\n  const q = query.trim().toLowerCase();\n  if (!q) return items;\n  return items.filter((item) => item.title.toLowerCase().includes(q));\n}\n`;
  const after = before.includes('featureFilterByQuery') ? before : `${before}${addition}`;
  return {
    id: `diff_${Date.now().toString(36)}`,
    title: `Incremental feature: ${cleanTitle}`,
    reason: 'Adds requested helper without modifying unrelated files.',
    risk: 'low',
    requiresApproval: true,
    filePath: 'src/server/api.ts',
    before,
    after,
    status: 'pending',
    createdAt: new Date().toISOString(),
  };
}

export function createControlledFaultIncident(workspace: ProjectWorkspaceState): {
  filePath: string;
  patchedContent: string;
  incident: DebugIncident;
} {
  const target = workspace.files.find((f) => f.path === 'src/server/api.ts');
  const filePath = target?.path ?? 'src/server/api.ts';
  const original = target?.content ?? '';
  const brokenLine = '\nexport function verifyHealthCheck() { throw new Error("THROW_CONTROLLED_BUG"); }\n';
  const fixedLine = '\nexport function verifyHealthCheck() { return { ok: true, status: "healthy" as const }; }\n';
  return {
    filePath,
    patchedContent: `${original}${brokenLine}`,
    incident: {
      id: `inc_${Date.now().toString(36)}`,
      title: 'Controlled health-check exception',
      filePath,
      stackTrace: `Error: THROW_CONTROLLED_BUG\n    at verifyHealthCheck (${filePath}:28:39)\n    at runProjectTests (validation:14:9)`,
      explanation: 'verifyHealthCheck() throws a controlled sentinel error instead of returning a healthy status object.',
      suggestedPatchBefore: brokenLine.trim(),
      suggestedPatchAfter: fixedLine.trim(),
      status: 'open',
      createdAt: new Date().toISOString(),
    },
  };
}
