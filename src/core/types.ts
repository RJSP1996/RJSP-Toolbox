export type TabId = 'optimizer' | 'monitor' | 'startup' | 'junk' | 'uninstaller';

export type AccentTheme = 'blue' | 'emerald' | 'amber' | 'indigo';

export type StartupImpact = 'high' | 'medium' | 'low';

export interface StartupItem {
  id: string;
  name: string;
  publisher: string;
  location: string;
  command: string;
  impact: StartupImpact;
  bootDelayMs: number;
  enabled: boolean;
  essential: boolean;
}

export interface JunkCategory {
  id: string;
  name: string;
  description: string;
  paths: string[];
  sizeBytes: number;
  fileCount: number;
  selected: boolean;
  safeAutoClean: boolean;
  cleaned: boolean;
}

export type LeftoverType = 'folder' | 'registry' | 'cache';

export interface LeftoverEntry {
  id: string;
  type: LeftoverType;
  path: string;
  sizeBytes: number;
}

export interface InstalledProgram {
  id: string;
  name: string;
  publisher: string;
  version: string;
  installDate: string;
  installSizeBytes: number;
  installPath: string;
  leftovers: LeftoverEntry[];
}

export interface OptimizationModule {
  id: string;
  title: string;
  description: string;
  estimatedGain: string;
  status: 'pending' | 'running' | 'optimized';
  lastResult?: string;
}

export interface SystemMetrics {
  cpuUsagePercent: number;
  memoryUsedGb: number;
  memoryTotalGb: number;
  memoryFreedMbSession: number;
  estimatedBootSeconds: number;
  totalSpaceFreedBytes: number;
  uninstalledAppsCount: number;
  purgedLeftoversCount: number;
  lastFullOptimizeAt: string | null;
}

export interface AppSettings {
  accent: AccentTheme;
  autoScanOnLaunch: boolean;
  deepLeftoverPurge: boolean;
  preserveBrowserSessions: boolean;
  rememberWindowBounds: boolean;
}

export interface ToolboxState {
  metrics: SystemMetrics;
  modules: OptimizationModule[];
  startupItems: StartupItem[];
  junkCategories: JunkCategory[];
  programs: InstalledProgram[];
  settings: AppSettings;
}

export interface OptimizationSummary {
  junkCleanedBytes: number;
  filesRemoved: number;
  startupDisabledCount: number;
  bootSavedSeconds: number;
  memoryFreedMb: number;
}

export interface UninstallResult {
  programName: string;
  reclaimedBytes: number;
  purgedLeftovers: number;
}
