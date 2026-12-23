import React, { useState, type ErrorInfo, type ReactNode } from 'react';
import { VwfErrorBoundary } from '@valdevra/react';
import { AlertTriangle, PowerOff, RotateCcw } from '@/src/valdevra/iconsReact';

export interface ValdevraErrorBoundaryProps {
  children: ReactNode;
  sourceLabel: string;
  pluginId?: string;
  onDisablePlugin?: (pluginId: string) => void | Promise<void>;
  onError?: (error: Error, info: ErrorInfo) => void;
  fallback?: ReactNode;
}

export function ValdevraErrorBoundary({
  children,
  sourceLabel,
  pluginId,
  onDisablePlugin,
  onError,
  fallback,
}: ValdevraErrorBoundaryProps) {
  const [disabling, setDisabling] = useState(false);

  return (
    <VwfErrorBoundary
      onError={onError}
      fallback={(error, reset) => {
        if (fallback !== undefined) {
          return fallback;
        }

        const handleDisable = async () => {
          if (!pluginId || !onDisablePlugin || disabling) return;
          setDisabling(true);
          try {
            await onDisablePlugin(pluginId);
          } finally {
            setDisabling(false);
          }
        };

        return (
          <div
            role="alert"
            data-valdevra-boundary="vwf"
            className="rounded-lg border border-red-200 bg-red-50/90 p-4 text-sm text-red-950"
          >
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
              <div className="min-w-0 flex-1 space-y-2">
                <div>
                  <p className="font-semibold text-red-900">
                    Isolated Fault in {sourceLabel}
                  </p>
                  <p className="mt-0.5 font-mono text-xs text-red-800 break-words">
                    {error.message || 'Unexpected rendering error'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={reset}
                    className="inline-flex items-center gap-1.5 rounded-md border border-red-300 bg-white px-2.5 py-1 text-xs font-medium text-red-900 hover:bg-red-100 transition-colors cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    Retry Component
                  </button>
                  {pluginId && onDisablePlugin ? (
                    <button
                      type="button"
                      disabled={disabling}
                      onClick={() => void handleDisable()}
                      className="inline-flex items-center gap-1.5 rounded-md bg-red-700 px-2.5 py-1 text-xs font-medium text-white hover:bg-red-800 disabled:opacity-60 transition-colors cursor-pointer"
                    >
                      <PowerOff className="h-3.5 w-3.5" aria-hidden="true" />
                      {disabling ? `Disabling ${pluginId}...` : `Disable Plugin (${pluginId})`}
                    </button>
                  ) : null}
                </div>
              </div>
            </div>
          </div>
        );
      }}
    >
      {children}
    </VwfErrorBoundary>
  );
}
