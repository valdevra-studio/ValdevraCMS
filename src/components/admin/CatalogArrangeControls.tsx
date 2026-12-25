import React from 'react';
import { ArrowDown, ArrowUp, Pencil } from '@/src/valdevra/iconsReact';

interface CatalogArrangeControlsProps {
  label: string;
  position: number;
  total: number;
  pinned?: boolean;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onPinTop: () => void;
  onEdit: () => void;
}

export function CatalogArrangeControls({
  label,
  position,
  total,
  pinned = false,
  onMoveUp,
  onMoveDown,
  onPinTop,
  onEdit,
}: CatalogArrangeControlsProps) {
  return (
    <div
      className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-dashed border-sky-300 bg-sky-50/70 px-2 py-1.5"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-sky-900">
        <span className="font-mono tabular-nums">
          #{position + 1}
        </span>
        {pinned ? (
          <span className="rounded bg-sky-700 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-white">
            Pinned
          </span>
        ) : null}
      </div>

      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={onPinTop}
          disabled={position === 0 && pinned}
          title={`Pin ${label} to top`}
          aria-label={`Pin ${label} to top`}
          className="rounded border border-sky-200 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-sky-900 hover:bg-sky-100 disabled:opacity-40 cursor-pointer"
        >
          Top
        </button>
        <button
          type="button"
          onClick={onMoveUp}
          disabled={position === 0}
          title={`Move ${label} up`}
          aria-label={`Move ${label} up`}
          className="inline-flex h-6 w-6 items-center justify-center rounded border border-sky-200 bg-white text-sky-900 hover:bg-sky-100 disabled:opacity-40 cursor-pointer"
        >
          <ArrowUp className="h-3 w-3" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={onMoveDown}
          disabled={position >= total - 1}
          title={`Move ${label} down`}
          aria-label={`Move ${label} down`}
          className="inline-flex h-6 w-6 items-center justify-center rounded border border-sky-200 bg-white text-sky-900 hover:bg-sky-100 disabled:opacity-40 cursor-pointer"
        >
          <ArrowDown className="h-3 w-3" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={onEdit}
          title={`Edit tags & category for ${label}`}
          aria-label={`Edit tags and category for ${label}`}
          className="inline-flex items-center gap-1 rounded border border-sky-300 bg-white px-2 py-0.5 text-[10px] font-semibold text-sky-900 hover:bg-sky-100 cursor-pointer"
        >
          <Pencil className="h-2.5 w-2.5" aria-hidden="true" />
          Edit
        </button>
      </div>
    </div>
  );
}
