import { createStore } from '@valdevra/core';
import { useStore } from '@valdevra/react';
import type { KernelSnapshot, ValdevraKernel } from './kernel';

export interface ValdevraRuntimeStoreState extends Record<string, unknown> {
  kernel: ValdevraKernel | null;
  snapshot: KernelSnapshot | null;
  commandPaletteOpen: boolean;
  previewDashboardThemeId: string | null;
}

export const valdevraRuntimeStore = createStore({
  name: 'cms.runtimeStore',
  initialState: {
    kernel: null as ValdevraKernel | null,
    snapshot: null as KernelSnapshot | null,
    commandPaletteOpen: false,
    previewDashboardThemeId: null as string | null,
  } satisfies ValdevraRuntimeStoreState,
  actions: {
    setKernel: (state: ValdevraRuntimeStoreState, kernel: ValdevraKernel) => ({
      ...state,
      kernel,
      snapshot: kernel.getSnapshot(),
    }),
    refreshSnapshot: (state: ValdevraRuntimeStoreState) => ({
      ...state,
      snapshot: state.kernel ? state.kernel.getSnapshot() : state.snapshot,
    }),
    setCommandPaletteOpen: (state: ValdevraRuntimeStoreState, open: boolean) => ({
      ...state,
      commandPaletteOpen: open,
    }),
    toggleCommandPalette: (state: ValdevraRuntimeStoreState) => ({
      ...state,
      commandPaletteOpen: !state.commandPaletteOpen,
    }),
    setPreviewDashboardThemeId: (state: ValdevraRuntimeStoreState, themeId: string | null) => ({
      ...state,
      previewDashboardThemeId: themeId,
    }),
  },
});

export interface ValdevraRuntimeStoreHook extends ValdevraRuntimeStoreState {
  setKernel: (kernel: ValdevraKernel) => void;
  refreshSnapshot: () => void;
  setCommandPaletteOpen: (open: boolean) => void;
  toggleCommandPalette: () => void;
  setPreviewDashboardThemeId: (themeId: string | null) => void;
}

export function useValdevraStore(): ValdevraRuntimeStoreHook {
  const state = useStore(valdevraRuntimeStore);
  return {
    ...state,
    setKernel: valdevraRuntimeStore.actions.setKernel,
    refreshSnapshot: valdevraRuntimeStore.actions.refreshSnapshot,
    setCommandPaletteOpen: valdevraRuntimeStore.actions.setCommandPaletteOpen,
    toggleCommandPalette: valdevraRuntimeStore.actions.toggleCommandPalette,
    setPreviewDashboardThemeId: valdevraRuntimeStore.actions.setPreviewDashboardThemeId,
  };
}
