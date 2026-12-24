export const AI_ENG_SERVICE_ID = 'ai-engineering:core' as const;

export interface EngFileContract {
  path: string;
  language: string;
  content: string;
  updatedAt: string;
  modifiedBy: string;
}

export interface EngSnapshotContract {
  contractVersion: string;
  activeProjectId: string;
  aiPlatformConnected: boolean;
  capabilities: Array<{ id: string; moduleId: string; available: boolean }>;
  agents: Array<{ id: string; role: string; name: string; description: string; model: string; tools: string[]; status: string }>;
  projectIds: string[];
  workspace: {
    projectId: string;
    projectName: string;
    frameworkTarget: string;
    databaseProvider: 'postgresql' | 'firestore';
    activeBranch: string;
    files: EngFileContract[];
    commits: Array<{ id: string; branch: string; message: string; author: string; filesChanged: number; createdAt: string }>;
    workflows: Array<{ id: string; prompt: string; status: string; currentStage: number; stages: Array<{ stage: number; title: string; agentId: string; status: string; summary: string; durationMs: number }> }>;
    pendingDiffs: Array<{ id: string; title: string; reason: string; risk: string; filePath: string; before: string; after: string; status: string; createdAt: string }>;
    findings: Array<{ id: string; severity: string; kind: string; filePath: string; line: number; message: string }>;
    tests: Array<{ id: string; suite: string; status: string; detail: string; durationMs: number }>;
    incidents: Array<{ id: string; title: string; filePath: string; stackTrace: string; explanation: string; suggestedPatchBefore: string; suggestedPatchAfter: string; status: string }>;
    audits: Array<{ id: string; action: string; outcome: string; detail: string; timestamp: string }>;
    terminalOutput: Array<{ command: string; output: string; ok: boolean; at: string }>;
    memoryNotes: Array<{ id: string; text: string; createdAt: string }>;
    apiSpecs: Array<{ method: string; path: string; authRequired: boolean; summary: string }>;
    dbTables: Array<{ name: string; engine: string; columns: string[] }>;
    deploymentPreviewReady: boolean;
    lastBuildOk: boolean | null;
    lastBuildSummary: string;
  };
}

export interface EngServiceContract {
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => EngSnapshotContract;
  switchProject: (projectId: string) => unknown;
  generateApplication: (prompt: string, databaseOverride?: 'postgresql' | 'firestore') => unknown;
  saveFile: (filePath: string, content: string, author?: string) => void;
  proposeFeature: (featurePrompt: string) => void;
  resolvePendingDiff: (diffId: string, approve: boolean) => void;
  injectControlledFailure: () => void;
  applyDebugPatch: (incidentId: string) => void;
  runTestsAndScan: () => void;
  commitSnapshot: (message: string) => void;
  rollbackToCommit: (commitId: string) => void;
  runSafeCommand: (rawCmd: string) => void;
  controlWorkflow: (workflowId: string, action: 'pause' | 'resume' | 'cancel') => void;
  addMemoryNote: (text: string) => void;
}
