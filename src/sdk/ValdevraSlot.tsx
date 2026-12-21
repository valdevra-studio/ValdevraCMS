import React from 'react';
import { useValdevraSdk } from './context';
import { ValdevraErrorBoundary } from './ValdevraErrorBoundary';
import type { ValdevraSlotContext, ValdevraSlotName } from './types';

export interface ValdevraSlotProps {
  name: ValdevraSlotName;
  context: ValdevraSlotContext;
  className?: string;
  style?: React.CSSProperties;
}

const EXPLICIT_LAYOUT_RE = /\b(flex|inline-flex|grid|inline-grid|gap-|space-y-|space-x-)\b/;

export function ValdevraSlot({ name, context, className, style }: ValdevraSlotProps) {
  const sdk = useValdevraSdk();
  const items = sdk
    .getSlotItems(name)
    .filter((item) => !item.permission || sdk.can(item.permission));

  if (items.length === 0) {
    return null;
  }

  const isHeadSlot = name === 'frontend.head';
  const slotIsolated = !isHeadSlot && sdk.enforceSlotIsolation !== false;
  const needsDefaultStackGap =
    !isHeadSlot &&
    items.length > 1 &&
    (!className || !EXPLICIT_LAYOUT_RE.test(className));
  const hideWhenAllEmpty = !isHeadSlot
    ? '[&:not(:has(>.valdevra-slot-item:not(:empty)))]:hidden'
    : '';
  const resolvedClassName = [
    !isHeadSlot ? 'min-w-0 max-w-full' : '',
    needsDefaultStackGap ? 'flex flex-col gap-3' : '',
    slotIsolated ? '[isolation:isolate]' : '',
    hideWhenAllEmpty,
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ') || undefined;

  const themeKey = context.themeId ?? '';

  return (
    <div
      data-valdevra-slot={name}
      data-slot-count={items.length}
      data-slot-isolated={slotIsolated ? 'true' : 'false'}
      className={resolvedClassName}
      style={style}
    >
      {items.map((item) => {
        const SlotComponent = item.Component;
        return (
          <div
            key={item.id}
            data-valdevra-plugin={item.pluginId}
            data-slot-priority={item.priority}
            className={
              isHeadSlot
                ? undefined
                : `valdevra-slot-item min-w-0 max-w-full overflow-x-clip empty:hidden${
                    slotIsolated ? ' [contain:layout_style] [isolation:isolate]' : ''
                  }`
            }
          >
            <ValdevraErrorBoundary
              key={`${item.id}:${themeKey}`}
              sourceLabel={`Slot "${name}" (${item.pluginId})`}
              pluginId={item.pluginId}
              onDisablePlugin={(pluginId) => sdk.disablePlugin(pluginId)}
              onError={(err) => sdk.reportError(`${item.pluginId}:${name}`, err)}
            >
              <SlotComponent context={context} pluginId={item.pluginId} />
            </ValdevraErrorBoundary>
          </div>
        );
      })}
    </div>
  );
}
