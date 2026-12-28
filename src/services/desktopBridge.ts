import { createInitialToolboxState } from '../core/data';
import type {
  AppSettings,
  InstalledProgram,
  JunkCategory,
  OptimizationSummary,
  StartupItem,
  ToolboxState,
  UninstallResult,
} from '../core/types';

export interface RjspDesktopApi {
  isNativeDesktop: boolean;
  platform: string;
  windowControls: {
    minimize: () => Promise<void>;
    toggleMaximize: () => Promise<boolean>;
    close: () => Promise<void>;
    isMaximized: () => Promise<boolean>;
    onMaximizeChange: (cb: (maximized: boolean) => void) => () => void;
  };
  system: {
    getInitialState?: () => Promise<Partial<ToolboxState> | null>;
    getLiveTelemetry?: () => Promise<{
      cpuPercent: number;
      cpuClockGhz: number;
      ramUsedGb: number;
      ramTotalGb: number;
      diskUsedGb: number;
      diskTotalGb: number;
    } | null>;
    runFullOptimize?: (state: ToolboxState) => Promise<OptimizationSummary | null>;
    toggleStartupItem?: (item: StartupItem) => Promise<boolean>;
    cleanJunkCategories?: (categories: JunkCategory[]) => Promise<{ cleanedBytes: number; filesRemoved: number } | null>;
    uninstallProgram?: (program: InstalledProgram, purgeLeftovers: boolean) => Promise<UninstallResult | null>;
  };
}

declare global {
  interface Window {
    rjspDesktop?: RjspDesktopApi;
  }
}

const STORAGE_KEY = 'rjsp_toolbox_state_v1';

export function isNativeElectron(): boolean {
  return typeof window !== 'undefined' && Boolean(window.rjspDesktop?.isNativeDesktop);
}

export function loadPersistedState(): ToolboxState {
  const fallback = createInitialToolboxState();
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<ToolboxState>;
    return {
      metrics: { ...fallback.metrics, ...(parsed.metrics ?? {}) },
      modules: Array.isArray(parsed.modules) && parsed.modules.length > 0 ? parsed.modules : fallback.modules,
      startupItems:
        Array.isArray(parsed.startupItems) && parsed.startupItems.length > 0
          ? parsed.startupItems
          : fallback.startupItems,
      junkCategories:
        Array.isArray(parsed.junkCategories) && parsed.junkCategories.length > 0
          ? parsed.junkCategories
          : fallback.junkCategories,
      programs:
        Array.isArray(parsed.programs) ? parsed.programs : fallback.programs,
      settings: { ...fallback.settings, ...(parsed.settings ?? {}) },
    };
  } catch {
    return fallback;
  }
}

export function savePersistedState(state: ToolboxState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function saveSettingsOnly(settings: AppSettings): void {
  const current = loadPersistedState();
  savePersistedState({ ...current, settings });
}

export async function minimizeAppWindow(): Promise<void> {
  if (window.rjspDesktop?.windowControls) {
    await window.rjspDesktop.windowControls.minimize();
  }
}

export async function toggleMaximizeAppWindow(): Promise<boolean | null> {
  if (window.rjspDesktop?.windowControls) {
    return await window.rjspDesktop.windowControls.toggleMaximize();
  }
  return null;
}

export async function closeAppWindow(): Promise<void> {
  if (window.rjspDesktop?.windowControls) {
    await window.rjspDesktop.windowControls.close();
  }
}
