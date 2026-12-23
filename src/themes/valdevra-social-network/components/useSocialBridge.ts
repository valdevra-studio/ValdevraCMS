import { useCallback, useMemo, useSyncExternalStore } from 'react';
import { useValdevraSdk } from '@cmsvaldevra/sdk';
import {
  SOCIAL_MASTER_SERVICE_ID,
  type SocialCapabilityId,
  type SocialServiceContract,
  type SocialSnapshotContract,
} from '../contracts';

export interface SocialBridgeState {
  service: SocialServiceContract | null;
  snap: SocialSnapshotContract | null;
  hasCap: (capabilityId: SocialCapabilityId) => boolean;
}

const noopSubscribe = () => () => {};

export function useSocialBridge(): SocialBridgeState {
  const sdk = useValdevraSdk();
  const service = sdk.getService
    ? sdk.getService<SocialServiceContract>(SOCIAL_MASTER_SERVICE_ID) ?? null
    : null;

  const subscribe = useCallback(
    (onChange: () => void) => (service ? service.subscribe(onChange) : noopSubscribe()),
    [service]
  );

  const getSnapshot = useCallback(
    () => (service ? service.getSnapshot() : null),
    [service]
  );

  const snap = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  const capSet = useMemo(() => {
    const set = new Set<SocialCapabilityId>();
    if (snap) {
      for (const cap of snap.capabilities) {
        if (cap.available) set.add(cap.id);
      }
    }
    return set;
  }, [snap]);

  const hasCap = useCallback(
    (capabilityId: SocialCapabilityId) => capSet.has(capabilityId),
    [capSet]
  );

  return { service, snap, hasCap };
}
