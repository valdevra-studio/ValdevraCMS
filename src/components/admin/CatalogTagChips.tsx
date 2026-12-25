import React, { useState } from 'react';
import { Tag } from '@/src/valdevra/iconsReact';

interface CatalogTagChipsProps {
  tags: readonly string[];
  activeTag?: string;
  onSelectTag?: (tag: string) => void;
  maxVisible?: number;
  className?: string;
}

export function CatalogTagChips({
  tags,
  activeTag = '',
  onSelectTag,
  maxVisible = 4,
  className = '',
}: CatalogTagChipsProps) {
  const [expanded, setExpanded] = useState(false);

  if (!tags || tags.length === 0) return null;
  const normalizedActive = activeTag.trim().toLowerCase();

  // Always keep the actively selected tag visible even if it sits beyond maxVisible.
  const visible = expanded
    ? tags
    : (() => {
        const base = tags.slice(0, maxVisible);
        if (
          normalizedActive &&
          !base.some((t) => t.toLowerCase() === normalizedActive)
        ) {
          const match = tags.find((t) => t.toLowerCase() === normalizedActive);
          if (match) return [...base, match];
        }
        return base;
      })();

  const remaining = tags.length - visible.length;

  return (
    <div className={`flex flex-wrap items-center gap-1 ${className}`}>
      {visible.map((tag) => {
        const isSelected = normalizedActive !== '' && tag.toLowerCase() === normalizedActive;
        if (onSelectTag) {
          return (
            <button
              key={tag}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSelectTag(isSelected ? '' : tag);
              }}
              className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-medium transition-colors cursor-pointer ${
                isSelected
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900'
              }`}
              title={isSelected ? `Clear tag filter "${tag}"` : `Filter catalog by tag "${tag}"`}
            >
              <Tag className="h-2.5 w-2.5 shrink-0 opacity-70" aria-hidden="true" />
              <span className="truncate max-w-[120px]">{tag}</span>
            </button>
          );
        }
        return (
          <span
            key={tag}
            className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-medium text-slate-600"
          >
            <Tag className="h-2.5 w-2.5 shrink-0 opacity-70" aria-hidden="true" />
            <span className="truncate max-w-[120px]">{tag}</span>
          </span>
        );
      })}
      {!expanded && remaining > 0 ? (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setExpanded(true);
          }}
          className="rounded border border-dashed border-slate-300 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 hover:border-slate-400 hover:bg-slate-50 hover:text-slate-900 cursor-pointer"
          title={`Show all tags (${tags.slice(maxVisible).join(', ')})`}
          aria-label={`Show ${remaining} more tags`}
        >
          +{remaining}
        </button>
      ) : null}
      {expanded && tags.length > maxVisible ? (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setExpanded(false);
          }}
          className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-medium text-slate-500 hover:border-slate-300 hover:text-slate-800 cursor-pointer"
        >
          Less
        </button>
      ) : null}
    </div>
  );
}
