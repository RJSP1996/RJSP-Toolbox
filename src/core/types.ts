export type TabId =
  | 'optimizer'
  | 'monitor'
  | 'startup'
  | 'junk'
  | 'network'
  | 'repair'
  | 'uninstaller'
  | 'privacy';

export type AccentTheme = 'blue' | 'emerald' | 'amber' | 'indigo';

export type ScheduledCleanupCadence = 'off' | '6h' | 'daily';

export type StartupImpact = 'high' | 'medium' | 'low';

export type PowerPlanId =
  | 'balanced'
  | 'high-performance'
  | 'ultimate-performance'
  | 'power-saver';

export interface PowerPlanOption {
  id: PowerPlanId;
  guid: string;
  name: string;
  description: string;
  active: boolean;
}

export interface PrivacyTweak {
  id: string;
  name: string;
  category: 'Privacy' | 'Telemetry' | 'Services' | 'Gaming';
  description: string;
  registryOrService: string;
  recommended: boolean;
  enabled: boolean;
}

export interface AppxPackageItem {
  id: string;
  name: string;
  publisher: string;
  packageFullName: string;
  version: string;
  sizeBytes: number;
  safeToRemove: boolean;
}

export interface ScannedFileItem {
  id: string;
  name: string;
  fullPath: string;
  directory: string;
  sizeBytes: number;
  kind: 'duplicate' | 'large';
  hashGroup?: string;
  duplicateCount?: number;
  modifiedDate: string;
}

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
  registryHive?: string;
  registryPath?: string;
  valueName?: string;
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
}

export interface ProgramLeftover {
  id: string;
  path: string;
  type: 'folder' | 'registry' | 'file';
  sizeBytes: number;
}

export interface InstalledProgram {
  id: string;
  name: string;
  publisher: string;
  version: string;
  sizeBytes: number;
  installDate: string;
  uninstallString?: string;
  leftovers: ProgramLeftover[];
}

export interface OptimizationModule {
  id: string;
  title: string;
  description: string;
  status: 'pending' | 'optimized';
  estimatedGain: string;
  lastResult?: string;
}

export interface SystemMetrics {
  cpuUsagePercent: number;
  memoryTotalGb: number;
  memoryUsedGb: number;
  estimatedBootSeconds: number;
  totalSpaceFreedBytes: number;
  uninstalledAppsCount: number;
  purgedLeftoversCount: number;
  memoryFreedMbSession: number;
  lastFullOptimizeAt: string | null;
}

export interface OptimizationBaseline {
  bootSeconds: number;
  memoryUsedGb: number;
  reclaimableJunkBytes: number;
  pingMs: number;
}

export interface BackupEntry {
  id: string;
  timestamp: string;
  kind:
    | 'startup-backup'
    | 'registry-backup'
    | 'restore-point'
    | 'recycle-quarantine'
    | 'privacy-tweak-backup'
    | 'appx-remove'
    | 'power-plan'
    | 'preset-profile'
    | 'network-dns'
    | 'system-repair';
  title: string;
  detail: string;
  targetIds?: string[];
  backupPath?: string;
  restorable: boolean;
  restored: boolean;
}

export interface OptimizationSummary {
  junkCleanedBytes: number;
  filesRemoved: number;
  startupDisabledCount: number;
  bootSavedSeconds: number;
  memoryFreedMb: number;
  timestamp: string;
}

export interface UninstallResult {
  programName: string;
  reclaimedBytes: number;
  purgedLeftovers: number;
  restorePointCreated: boolean;
  registryBackupCreated: boolean;
}

export interface AppSettings {
  accent: AccentTheme;
  createRestorePointOnUninstall: boolean;
  backupRegistryOnChange: boolean;
  quarantineToRecycleBin: boolean;
  toastAlertsEnabled: boolean;
  minimizeToTray: boolean;
  launchAtStartupMinimized: boolean;
  preserveBrowserSessions: boolean;
  deepLeftoverPurge: boolean;
  ramAlertThresholdPercent: number;
  junkAlertThresholdGb: number;
  tempAlertThresholdC: number;
  scheduledCleanup: ScheduledCleanupCadence;
  duplicateScanFolders: string[];
  ignoredStartupIds: string[];
  ignoredJunkCategoryIds: string[];
  ignoredPathPatterns: string[];
}

export type RepairTaskId =
  | 'sfc-scan'
  | 'dism-restore'
  | 'wu-reset'
  | 'icon-cache'
  | 'font-cache'
  | 'temp-spooler';

export interface RepairRunResult {
  taskId: RepairTaskId;
  ok: boolean;
  exitCode: number;
  output: string;
  durationMs: number;
}

export interface DriveSmartInfo {
  model: string;
  interfaceType: string;
  mediaType: string;
  sizeGb: number;
  healthStatus: 'Healthy' | 'Warning' | 'Critical';
  temperatureC?: number;
  wearPercent?: number;
  powerOnHours?: number;
}

export interface HardwareSpecsSnapshot {
  hostname: string;
  osName: string;
  osBuild: string;
  architecture: string;
  uptimeHours: number;
  cpuModel: string;
  cpuCores: number;
  cpuThreads: number;
  cpuBaseGhz: number;
  ramTotalGb: number;
  ramSummary: string;
  motherboard: string;
  biosVersion: string;
  gpuModel: string;
  gpuVramGb: number;
  drives: DriveSmartInfo[];
  collectedAt: string;
}

export type OptimizationPresetId =
  | 'balanced-work'
  | 'gaming-boost'
  | 'max-battery'
  | 'quiet-private';

export interface OptimizationChecklistOptions {
  cleanJunk: boolean;
  optimizeStartup: boolean;
  trimMemory: boolean;
  hardenPrivacy: boolean;
  flushDns: boolean;
}

export interface HealthScoreFactor {
  id: string;
  label: string;
  deduction: number;
  maxDeduction: number;
  status: 'good' | 'warn' | 'critical';
  detail: string;
  targetTab: TabId;
}

export interface SystemHealthScore {
  score: number;
  grade: 'Optimal' | 'Good' | 'Fair' | 'Needs Attention';
  factors: HealthScoreFactor[];
}

export interface OptimizationPreset {
  id: OptimizationPresetId;
  name: string;
  tagline: string;
  description: string;
  powerPlanId: PowerPlanId;
  enableTweakIds: string[];
  disableStartupIds: string[];
  trimMemory: boolean;
  flushDns: boolean;
  badgeText: string;
}

export interface ToolboxState {
  metrics: SystemMetrics;
  baseline: OptimizationBaseline;
  modules: OptimizationModule[];
  startupItems: StartupItem[];
  junkCategories: JunkCategory[];
  scannedFiles: ScannedFileItem[];
  programs: InstalledProgram[];
  powerPlans: PowerPlanOption[];
  privacyTweaks: PrivacyTweak[];
  appxPackages: AppxPackageItem[];
  backups: BackupEntry[];
  settings: AppSettings;
  activePresetId?: OptimizationPresetId | null;
  activeDnsProviderId?: string;
}
