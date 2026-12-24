import { useCallback, useMemo, useSyncExternalStore } from 'react';
import { useValdevraSdk } from '@cmsvaldevra/sdk';
import {
  AI_ENG_SERVICE_ID,
  type EngServiceContract,
  type EngSnapshotContract,
} from '../contracts';

const noopSubscribe = () => () => {};

export function useEngineeringBridge() {
  const sdk = useValdevraSdk();
  const service = sdk.getService
    ? sdk.getService<EngServiceContract>(AI_ENG_SERVICE_ID) ?? null
    : null;

  const subscribe = useCallback(
    (onChange: () => void) => (service ? service.subscribe(onChange) : noopSubscribe()),
    [service]
  );

  const getSnapshot = useCallback(
    (): EngSnapshotContract | null => (service ? service.getSnapshot() : null),
    [service]
  );

  const snap = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  const capSet = useMemo(() => {
    const s = new Set<string>();
    for (const c of snap?.capabilities ?? []) {
      if (c.available) s.add(c.id);
    }
    return s;
  }, [snap]);

  const hasCap = useCallback((capId: string) => capSet.has(capId), [capSet]);

  return { service, snap, hasCap };
}
