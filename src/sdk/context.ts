import { createContext, useContext } from 'react';
import type { ValdevraSlotName, ValdevraSlotRegistration } from './types';

export interface ValdevraSdkBridge {
  getSlotItems: (slotName: ValdevraSlotName) => ValdevraSlotRegistration[];
  disablePlugin: (pluginId: string) => Promise<void>;
  can: (permission: string) => boolean;
  reportError: (source: string, error: Error) => void;
  getService?: <T = unknown>(serviceId: string) => T | undefined;
  enforceSlotIsolation?: boolean;
  enableCodeLineNumbers?: boolean;
}

const defaultBridge: ValdevraSdkBridge = {
  getSlotItems: () => [],
  disablePlugin: async () => {},
  can: () => true,
  reportError: () => {},
  enforceSlotIsolation: true,
  enableCodeLineNumbers: true,
};

export const ValdevraSdkContext = createContext<ValdevraSdkBridge>(defaultBridge);

export function useValdevraSdk(): ValdevraSdkBridge {
  return useContext(ValdevraSdkContext);
}
