import React from 'react';
import type { SocialLayoutTemplateId } from '../presets';

/**
 * Miniature structural wireframe diagram illustrating each social network layout template.
 * Pure visual schematic built with CSS blocks so it adapts to any light or dark surface.
 */
export function SocialTemplateWireframe({
  templateId,
  accentHex = '#0F52BA',
  active = false,
  className = '',
}: {
  templateId: SocialLayoutTemplateId;
  accentHex?: string;
  active?: boolean;
  className?: string;
}) {
  const frameBorder = active ? 'border-[var(--sn-accent,theme(colors.slate.900))]' : 'border-current/15';
  const blockBg = 'bg-current/12';
  const blockMuted = 'bg-current/8';
  const accentStyle: React.CSSProperties = { backgroundColor: accentHex };

  if (templateId === 'bento-magazine') {
    return (
      <div
        aria-hidden="true"
        className={`relative h-[74px] w-full rounded-md border ${frameBorder} bg-current/[0.03] p-1.5 flex flex-col gap-1.5 ${className}`}
      >
        <div className="flex items-center justify-between px-0.5">
          <span className="h-1.5 w-8 rounded-xs" style={accentStyle} />
          <div className="flex gap-1">
            <span className={`h-1 w-4 rounded-xs ${blockBg}`} />
            <span className={`h-1 w-4 rounded-xs ${blockBg}`} />
            <span className={`h-1 w-4 rounded-xs ${blockBg}`} />
          </div>
          <span className="h-2 w-4 rounded-xs" style={accentStyle} />
        </div>
        <div className="grid flex-1 grid-cols-2 gap-1.5">
          <div className={`rounded-sm ${blockMuted} p-1 flex flex-col gap-1`}>
            <span className={`h-5 w-full rounded-xs ${blockBg}`} />
            <span className={`h-1 w-3/4 rounded-xs ${blockBg}`} />
          </div>
          <div className={`rounded-sm ${blockMuted} p-1 flex flex-col gap-1`}>
            <span className={`h-5 w-full rounded-xs ${blockBg}`} />
            <span className={`h-1 w-2/3 rounded-xs ${blockBg}`} />
          </div>
        </div>
      </div>
    );
  }

  if (templateId === 'micro-timeline') {
    return (
      <div
        aria-hidden="true"
        className={`relative h-[74px] w-full rounded-md border ${frameBorder} bg-current/[0.03] p-1.5 flex flex-col gap-1.5 ${className}`}
      >
        <div className="flex items-center justify-between px-0.5">
          <span className="h-1.5 w-7 rounded-xs" style={accentStyle} />
          <span className="h-1.5 w-4 rounded-xs" style={accentStyle} />
        </div>
        <div className="mx-auto flex w-[56%] flex-1 flex-col justify-center gap-1 border-x border-current/12 px-2">
          <div className="flex items-center gap-1">
            <span className={`h-2 w-2 rounded-full ${blockBg}`} />
            <span className={`h-1 flex-1 rounded-xs ${blockBg}`} />
          </div>
          <span className={`h-px w-full ${blockBg}`} />
          <div className="flex items-center gap-1">
            <span className={`h-2 w-2 rounded-full ${blockBg}`} />
            <span className={`h-1 flex-1 rounded-xs ${blockBg}`} />
          </div>
          <span className={`h-px w-full ${blockBg}`} />
          <div className="flex items-center gap-1">
            <span className={`h-2 w-2 rounded-full ${blockBg}`} />
            <span className={`h-1 w-4/5 rounded-xs ${blockBg}`} />
          </div>
        </div>
      </div>
    );
  }

  if (templateId === 'forum-workspace') {
    return (
      <div
        aria-hidden="true"
        className={`relative h-[74px] w-full rounded-md border ${frameBorder} bg-current/[0.03] p-1.5 flex gap-1.5 ${className}`}
      >
        <div className={`w-[22%] rounded-sm ${blockMuted} p-1 flex flex-col gap-1`}>
          <span className="h-1.5 w-full rounded-xs" style={accentStyle} />
          <span className={`h-1 w-4/5 rounded-xs ${blockBg}`} />
          <span className={`h-1 w-full rounded-xs ${blockBg}`} />
          <span className={`h-1 w-3/4 rounded-xs ${blockBg}`} />
          <span className={`h-1 w-5/6 rounded-xs ${blockBg}`} />
        </div>
        <div className="flex flex-1 flex-col gap-1">
          {[0, 1, 2, 3].map((row) => (
            <div
              key={row}
              className={`flex items-center justify-between gap-1.5 rounded-xs ${blockMuted} px-1.5 py-1.5`}
            >
              <span className={`h-1 w-2/3 rounded-xs ${blockBg}`} />
              <span className={`h-1 w-4 rounded-xs ${blockBg}`} />
            </div>
          ))}
        </div>
        <div className={`w-[20%] rounded-sm ${blockMuted} p-1 flex flex-col gap-1`}>
          <span className={`h-1 w-full rounded-xs ${blockBg}`} />
          <span className={`h-3 w-full rounded-xs ${blockBg}`} />
          <span className={`h-3 w-full rounded-xs ${blockBg}`} />
        </div>
      </div>
    );
  }

  if (templateId === 'media-showcase') {
    return (
      <div
        aria-hidden="true"
        className={`relative h-[74px] w-full rounded-md border ${frameBorder} bg-current/[0.03] p-1.5 flex gap-1.5 ${className}`}
      >
        <div className={`w-[10%] rounded-sm ${blockMuted} flex flex-col items-center gap-1.5 py-1.5`}>
          <span className="h-2 w-2 rounded-xs" style={accentStyle} />
          <span className={`h-1.5 w-1.5 rounded-full ${blockBg}`} />
          <span className={`h-1.5 w-1.5 rounded-full ${blockBg}`} />
          <span className={`h-1.5 w-1.5 rounded-full ${blockBg}`} />
        </div>
        <div className="flex flex-1 flex-col gap-1.5">
          <div className={`grid grid-cols-[1.2fr_1fr] gap-1.5 rounded-sm ${blockMuted} p-1`}>
            <span className={`h-6 w-full rounded-xs ${blockBg}`} />
            <div className="flex flex-col justify-center gap-1">
              <span className="h-1.5 w-4/5 rounded-xs" style={accentStyle} />
              <span className={`h-1 w-full rounded-xs ${blockBg}`} />
              <span className={`h-1 w-2/3 rounded-xs ${blockBg}`} />
            </div>
          </div>
          <div className="grid flex-1 grid-cols-2 gap-1.5">
            <span className={`rounded-sm ${blockMuted}`} />
            <span className={`rounded-sm ${blockMuted}`} />
          </div>
        </div>
      </div>
    );
  }

  // Default: classic-commons
  return (
    <div
      aria-hidden="true"
      className={`relative h-[74px] w-full rounded-md border ${frameBorder} bg-current/[0.03] p-1.5 flex gap-1.5 ${className}`}
    >
      <div className={`w-[20%] rounded-sm ${blockMuted} p-1 flex flex-col gap-1`}>
        <span className="h-1.5 w-full rounded-xs" style={accentStyle} />
        <span className={`h-1 w-4/5 rounded-xs ${blockBg}`} />
        <span className={`h-1 w-3/4 rounded-xs ${blockBg}`} />
        <span className={`h-1 w-full rounded-xs ${blockBg}`} />
      </div>
      <div className="flex flex-1 flex-col gap-1">
        <div className="flex gap-1">
          {[0, 1, 2, 3, 4].map((dot) => (
            <span key={dot} className={`h-2.5 w-2.5 rounded-full ${blockBg}`} />
          ))}
        </div>
        <div className={`flex-1 rounded-sm ${blockMuted} p-1 flex flex-col gap-1`}>
          <span className={`h-1 w-1/2 rounded-xs ${blockBg}`} />
          <span className={`h-3 w-full rounded-xs ${blockBg}`} />
        </div>
      </div>
      <div className={`w-[22%] rounded-sm ${blockMuted} p-1 flex flex-col gap-1`}>
        <span className={`h-3 w-full rounded-xs ${blockBg}`} />
        <span className={`h-4 w-full rounded-xs ${blockBg}`} />
      </div>
    </div>
  );
}
