import React from 'react';
import { EnvConfigWorkspace } from '../config/EnvConfigWorkspace';

interface ProjectEnvConfigPanelProps {
  projectId: string;
}

export function ProjectEnvConfigPanel({ projectId }: ProjectEnvConfigPanelProps) {
  return (
    <div
      className="border-t pt-5"
      style={{ borderColor: 'var(--dash-border, #e2e8f0)' }}
    >
      <EnvConfigWorkspace scope="project" projectId={projectId} />
    </div>
  );
}
