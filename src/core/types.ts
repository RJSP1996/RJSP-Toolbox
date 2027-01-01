export type TabId =
  | 'optimizer'
  | 'monitor'
  | 'startup'
  | 'services'
  | 'winget'
  | 'junk'
  | 'registry'
  | 'storage'
  | 'scripts'
  | 'network'
  | 'repair'
  | 'uninstaller'
  | 'privacy';

export type AccentTheme = 'blue' | 'emerald' | 'amber' | 'indigo';

export type ThemeMode = 'dark' | 'light' | 'high-contrast';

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

export interface JunkCleanResult {
  mode: 'native' | 'preview';
  cleanedBytes: number;
  filesRemoved: number;
  skippedLockedCount: number;
  updatedCategories?: JunkCategory[];
  error?: string;
}

export interface PrivacyTweakApplyResult {
  ok: boolean;
  tweakId: string;
  verifiedEnabled: boolean;
  error?: string;
}

export interface ActionResult {
  ok: boolean;
  error?: string;
  output?: string;
}

export interface OperationProgressEvent {
  operation:
    | 'optimize'
    | 'repair'
    | 'scan-junk'
    | 'clean-junk'
    | 'junk-clean'
    | 'scan-registry'
    | 'registry-scan'
    | 'registry-clean'
    | 'scan-storage';
  percent: number;
  message: string;
  taskId?: string;
  logLine?: string;
  line?: string;
  done?: boolean;
}

export interface ScheduledTrayReport {
  timestamp: string;
  cleanedBytes: number;
  filesRemoved: number;
  skippedLockedCount: number;
  trimmedMb: number;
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
  installLocation?: string;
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
    | 'registry-clean'
    | 'restore-point'
    | 'recycle-quarantine'
    | 'privacy-tweak-backup'
    | 'appx-remove'
    | 'power-plan'
    | 'preset-profile'
    | 'network-dns'
    | 'system-repair'
    | 'service-backup'
    | 'winget-action'
    | 'script-run'
    | 'auto-remediation';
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
  ok?: boolean;
  error?: string;
  programName: string;
  reclaimedBytes: number;
  purgedLeftovers: number;
  restorePointCreated: boolean;
  registryBackupCreated: boolean;
}

export interface AutoRemediationSettings {
  enabled: boolean;
  autoTrimRam: boolean;
  autoCleanJunk: boolean;
  cooldownMinutes: number;
}

export interface AppSettings {
  accent: AccentTheme;
  themeMode: ThemeMode;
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
  autoRemediation: AutoRemediationSettings;
  duplicateScanFolders: string[];
  ignoredStartupIds: string[];
  ignoredJunkCategoryIds: string[];
  ignoredRegistryKeys: string[];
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

// --- New Power-User Types ---

export type ServiceStartupType = 'Automatic' | 'Manual' | 'Disabled';
export type ServiceStatus = 'Running' | 'Stopped';
export type ServiceCategory = 'Telemetry' | 'Performance' | 'Networking' | 'Update' | 'System';

export interface WindowsServiceItem {
  id: string;
  name: string;
  displayName: string;
  description: string;
  category: ServiceCategory;
  status: ServiceStatus;
  startupType: ServiceStartupType;
  recommendedStartupType?: ServiceStartupType;
  safeToDisable: boolean;
  ramMb: number;
}

export type ScheduledTaskState = 'Ready' | 'Running' | 'Disabled';

export interface ScheduledTaskItem {
  id: string;
  name: string;
  taskPath: string;
  publisher: string;
  trigger: string;
  nextRun: string;
  lastRun: string;
  state: ScheduledTaskState;
  impact: StartupImpact;
  safeToDisable: boolean;
}

export interface WingetPackageItem {
  id: string;
  packageId: string;
  name: string;
  publisher: string;
  installedVersion?: string;
  availableVersion: string;
  category: 'Runtimes' | 'Utilities' | 'Browsers' | 'Developer' | 'Media';
  sizeMb: number;
  installed: boolean;
  hasUpdate: boolean;
  selected: boolean;
  description: string;
}

export interface StorageNode {
  id: string;
  name: string;
  path: string;
  sizeBytes: number;
  fileCount: number;
  kind: 'drive' | 'folder' | 'file';
  category: 'system' | 'apps' | 'media' | 'cache' | 'archives';
  safeToClean: boolean;
  children?: StorageNode[];
}

export type ScriptRiskLevel = 'Safe' | 'Moderate' | 'Admin';

export interface PowerShellSnippet {
  id: string;
  name: string;
  category: 'Performance' | 'Network' | 'Privacy' | 'Maintenance' | 'Custom';
  description: string;
  risk: ScriptRiskLevel;
  script: string;
  dryRunTargets: {
    kind: 'registry' | 'service' | 'file' | 'command';
    target: string;
    before: string;
    after: string;
  }[];
  isCustom?: boolean;
  lastRunAt?: string;
}

export interface ScriptExecutionResult {
  ok: boolean;
  exitCode: number;
  output: string;
  durationMs: number;
  executedAt: string;
}

export interface DryRunDiffItem {
  id: string;
  kind: 'registry' | 'service' | 'file' | 'startup' | 'command';
  target: string;
  action: string;
  before: string;
  after: string;
  impact: string;
  reversible: boolean;
}

export interface HealthHistoryPoint {
  id: string;
  timestamp: string;
  label: string;
  score: number;
  bootSeconds: number;
  memoryUsedGb: number;
  junkGb: number;
}

export interface AutoRemediationEvent {
  id: string;
  timestamp: string;
  rule: 'ram-trim' | 'junk-clean';
  title: string;
  detail: string;
  metricBefore: string;
  metricAfter: string;
}

export type RegistryIssueCategory =
  | 'App Cache'
  | 'Startup Entries'
  | 'Software Paths'
  | 'Shared DLLs'
  | 'File Associations'
  | 'COM & Extensions'
  | 'MRU & History';

export type RegistryIssueRisk = 'Safe' | 'Moderate';

export type RegistryIssueKind = 'value' | 'key';

export interface RegistryIssue {
  id: string;
  hive: 'HKCU' | 'HKLM';
  registryPath: string;
  valueName?: string;
  kind: RegistryIssueKind;
  category: RegistryIssueCategory;
  risk: RegistryIssueRisk;
  title: string;
  detail: string;
  targetPath?: string;
  selected: boolean;
  lastError?: string;
}

export interface RegistryCleanFailure {
  id: string;
  error: string;
}

export interface RegistryCleanResult {
  mode: 'native' | 'preview';
  cleanedIds: string[];
  failed: RegistryCleanFailure[];
  backupPath?: string;
  verifiedAt: string;
}

export interface ToolboxState {
  metrics: SystemMetrics;
  baseline: OptimizationBaseline;
  modules: OptimizationModule[];
  startupItems: StartupItem[];
  junkCategories: JunkCategory[];
  registryIssues: RegistryIssue[];
  scannedFiles: ScannedFileItem[];
  programs: InstalledProgram[];
  powerPlans: PowerPlanOption[];
  privacyTweaks: PrivacyTweak[];
  appxPackages: AppxPackageItem[];
  services: WindowsServiceItem[];
  scheduledTasks: ScheduledTaskItem[];
  wingetPackages: WingetPackageItem[];
  storageRoots: StorageNode[];
  powerShellSnippets: PowerShellSnippet[];
  healthHistory: HealthHistoryPoint[];
  remediationEvents: AutoRemediationEvent[];
  backups: BackupEntry[];
  settings: AppSettings;
  activePresetId?: OptimizationPresetId | null;
  activeDnsProviderId?: string;
}
