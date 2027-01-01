import { createInitialToolboxState, DEFAULT_APP_SETTINGS } from '../core/data';
import type {
  ActionResult,
  AppxPackageItem,
  HardwareSpecsSnapshot,
  InstalledProgram,
  JunkCategory,
  JunkCleanResult,
  OperationProgressEvent,
  PowerPlanId,
  PowerPlanOption,
  PrivacyTweakApplyResult,
  ProgramLeftover,
  RegistryCleanResult,
  RegistryIssue,
  RepairRunResult,
  RepairTaskId,
  ScannedFileItem,
  ScheduledTaskItem,
  ScheduledTrayReport,
  ScriptExecutionResult,
  ServiceStartupType,
  ServiceStatus,
  StartupItem,
  StorageNode,
  ToolboxState,
  UninstallResult,
  WindowsServiceItem,
  WingetPackageItem,
} from '../core/types';
import type { PingResult } from '../core/network';
import type {
  DiskVolumeInfo,
  ProcessEntry,
  ProcessPriorityClass,
} from '../core/telemetry';

export interface LiveSystemTelemetrySnapshot {
  cpuPercent: number;
  cpuTempCelsius?: number;
  ramUsedGb: number;
  ramTotalGb: number;
  diskUsedGb: number;
  diskTotalGb: number;
  gpuPercent?: number;
  gpuTempCelsius?: number;
  gpuVramUsedGb?: number;
  gpuVramTotalGb?: number;
  gpuName?: string;
  netDownMbps?: number;
  netUpMbps?: number;
  netAdapterName?: string;
  pingGatewayMs?: number;
  pingDnsMs?: number;
  packetLossPercent?: number;
  volumes?: DiskVolumeInfo[];
  processes?: ProcessEntry[];
}

export interface InstalledSoftwareSnapshot {
  startupItems: StartupItem[];
  programs: InstalledProgram[];
  appxPackages: AppxPackageItem[];
}

export interface NativeInitialSnapshot {
  isAdmin?: boolean;
  startupItems?: StartupItem[];
  junkCategories?: JunkCategory[];
  programs?: InstalledProgram[];
  powerPlans?: PowerPlanOption[];
  appxPackages?: AppxPackageItem[];
  privacyTweaksState?: Record<string, boolean>;
  storageRoots?: StorageNode[];
  metrics?: {
    memoryTotalGb?: number;
    memoryUsedGb?: number;
  };
}

export interface DesktopBridgeApi {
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
    getInitialState?: () => Promise<NativeInitialSnapshot | null>;
    refreshInstalledSoftware?: () => Promise<InstalledSoftwareSnapshot | null>;
    onInstalledSoftwareChanged?: (cb: (snapshot: InstalledSoftwareSnapshot) => void) => () => void;
    relaunchAsAdmin?: () => Promise<ActionResult | boolean>;
    getLiveTelemetry?: () => Promise<LiveSystemTelemetrySnapshot | null>;
    syncTraySchedule?: (opts: {
      minimizeToTray: boolean;
      scheduledCleanup: string;
      launchAtStartupMinimized: boolean;
    }) => Promise<void>;
    onScheduledCleanup?: (cb: (report: ScheduledTrayReport | string) => void) => () => void;
    onOperationProgress?: (cb: (event: OperationProgressEvent) => void) => () => void;
    runFullOptimize?: (opts: { useRecycleBin: boolean }) => Promise<void>;
    trimMemory?: () => Promise<{ ok: boolean; trimmedMb?: number }>;
    killProcess?: (pid: number) => Promise<ActionResult | boolean>;
    setProcessPriority?: (opts: {
      pid: number;
      priority: ProcessPriorityClass;
    }) => Promise<ActionResult | boolean>;
    toggleStartupItem?: (item: StartupItem) => Promise<boolean>;
    cleanJunkCategories?: (opts: {
      paths: string[];
      useRecycleBin: boolean;
      categories?: JunkCategory[];
    }) => Promise<JunkCleanResult | boolean>;
    rescanJunk?: () => Promise<JunkCategory[] | null>;
    scanRegistryIssues?: () => Promise<RegistryIssue[] | null>;
    cleanRegistryIssues?: (opts: {
      issues: RegistryIssue[];
      backupRegistry: boolean;
    }) => Promise<RegistryCleanResult>;
    scanLargeAndDuplicates?: (folders: string[]) => Promise<ScannedFileItem[] | null>;
    quarantineFilePaths?: (opts: {
      paths: string[];
      useRecycleBin: boolean;
    }) => Promise<ActionResult | boolean>;
    switchPowerPlan?: (opts: { planId: PowerPlanId; guid: string }) => Promise<boolean>;
    applyPrivacyTweak?: (opts: {
      tweakId: string;
      enabled: boolean;
    }) => Promise<PrivacyTweakApplyResult | boolean>;
    removeAppxPackage?: (packageFullName: string) => Promise<ActionResult | boolean>;
    scanProgramLeftovers?: (program: InstalledProgram) => Promise<ProgramLeftover[]>;
    uninstallProgram?: (opts: {
      program: InstalledProgram;
      createRestorePoint: boolean;
      backupRegistry: boolean;
      purgeLeftovers: boolean;
      quarantineToRecycleBin: boolean;
    }) => Promise<UninstallResult | boolean>;
    restoreBackup?: (backupPath: string) => Promise<boolean>;
    switchDnsProvider?: (opts: {
      primary: string;
      secondary: string;
      isDhcp: boolean;
    }) => Promise<ActionResult | boolean>;
    flushDnsCache?: () => Promise<ActionResult | boolean>;
    resetNetworkStack?: () => Promise<ActionResult | boolean>;
    runPingSweep?: (activeDnsHost: string) => Promise<PingResult[] | null>;
    runRepairTask?: (taskId: RepairTaskId) => Promise<RepairRunResult>;
    getHardwareSpecs?: () => Promise<HardwareSpecsSnapshot | null>;
    showToastNotification?: (opts: { title: string; body: string }) => Promise<void>;
    getServicesAndTasks?: () => Promise<{
      services: WindowsServiceItem[];
      tasks: ScheduledTaskItem[];
    } | null>;
    setServiceState?: (opts: {
      name: string;
      status?: ServiceStatus;
      startupType?: ServiceStartupType;
    }) => Promise<ActionResult | boolean>;
    setScheduledTaskState?: (opts: {
      taskPath: string;
      enabled: boolean;
    }) => Promise<ActionResult | boolean>;
    listWingetUpdates?: () => Promise<WingetPackageItem[] | null>;
    upgradeWingetPackage?: (packageId: string) => Promise<{ ok: boolean; output: string }>;
    installWingetPackage?: (packageId: string) => Promise<{ ok: boolean; output: string }>;
    scanStorageTreemap?: (rootPath: string) => Promise<StorageNode | null>;
    runCustomPowerShell?: (script: string) => Promise<ScriptExecutionResult>;
    updateTrayStatus?: (opts: { tooltip: string; healthScore: number }) => Promise<void>;
  };
}

declare global {
  interface Window {
    rjspDesktop?: DesktopBridgeApi;
  }
}

const STORAGE_KEY = 'rjsp-toolbox-state-v1.4.0';

export function isNativeElectron(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.rjspDesktop?.isNativeDesktop) return true;
  if (typeof navigator !== 'undefined' && /Electron/i.test(navigator.userAgent)) return true;
  return window.location?.protocol === 'file:';
}

export function loadPersistedState(): ToolboxState {
  const initial = createInitialToolboxState();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return initial;
    const parsed = JSON.parse(raw) as Partial<ToolboxState>;
    return {
      ...initial,
      ...parsed,
      metrics: { ...initial.metrics, ...(parsed.metrics ?? {}) },
      baseline: { ...initial.baseline, ...(parsed.baseline ?? {}) },
      settings: {
        ...DEFAULT_APP_SETTINGS,
        ...(parsed.settings ?? {}),
        autoRemediation: {
          ...DEFAULT_APP_SETTINGS.autoRemediation,
          ...(parsed.settings?.autoRemediation ?? {}),
        },
      },
      modules: Array.isArray(parsed.modules) && parsed.modules.length > 0 ? parsed.modules : initial.modules,
      startupItems:
        Array.isArray(parsed.startupItems) && parsed.startupItems.length > 0
          ? parsed.startupItems
          : initial.startupItems,
      junkCategories:
        Array.isArray(parsed.junkCategories) && parsed.junkCategories.length > 0
          ? parsed.junkCategories
          : initial.junkCategories,
      registryIssues:
        Array.isArray(parsed.registryIssues) ? parsed.registryIssues : initial.registryIssues,
      scannedFiles:
        Array.isArray(parsed.scannedFiles) ? parsed.scannedFiles : initial.scannedFiles,
      programs:
        Array.isArray(parsed.programs) ? parsed.programs : initial.programs,
      powerPlans:
        Array.isArray(parsed.powerPlans) && parsed.powerPlans.length > 0
          ? parsed.powerPlans
          : initial.powerPlans,
      privacyTweaks:
        Array.isArray(parsed.privacyTweaks) && parsed.privacyTweaks.length > 0
          ? parsed.privacyTweaks
          : initial.privacyTweaks,
      appxPackages:
        Array.isArray(parsed.appxPackages) ? parsed.appxPackages : initial.appxPackages,
      services:
        Array.isArray(parsed.services) && parsed.services.length > 0
          ? parsed.services
          : initial.services,
      scheduledTasks:
        Array.isArray(parsed.scheduledTasks) && parsed.scheduledTasks.length > 0
          ? parsed.scheduledTasks
          : initial.scheduledTasks,
      wingetPackages:
        Array.isArray(parsed.wingetPackages) && parsed.wingetPackages.length > 0
          ? parsed.wingetPackages
          : initial.wingetPackages,
      storageRoots:
        Array.isArray(parsed.storageRoots) && parsed.storageRoots.length > 0
          ? parsed.storageRoots
          : initial.storageRoots,
      powerShellSnippets:
        Array.isArray(parsed.powerShellSnippets) && parsed.powerShellSnippets.length > 0
          ? parsed.powerShellSnippets
          : initial.powerShellSnippets,
      healthHistory:
        Array.isArray(parsed.healthHistory) && parsed.healthHistory.length > 0
          ? parsed.healthHistory
          : initial.healthHistory,
      remediationEvents:
        Array.isArray(parsed.remediationEvents) ? parsed.remediationEvents : initial.remediationEvents,
      backups: Array.isArray(parsed.backups) ? parsed.backups : initial.backups,
      activePresetId: parsed.activePresetId ?? initial.activePresetId,
      activeDnsProviderId:
        typeof parsed.activeDnsProviderId === 'string' && parsed.activeDnsProviderId.length > 0
          ? parsed.activeDnsProviderId
          : initial.activeDnsProviderId,
    };
  } catch {
    return initial;
  }
}

export function savePersistedState(state: ToolboxState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export async function minimizeAppWindow(): Promise<void> {
  await window.rjspDesktop?.windowControls.minimize();
}

export async function toggleMaximizeAppWindow(): Promise<boolean | undefined> {
  return await window.rjspDesktop?.windowControls.toggleMaximize();
}

export async function closeAppWindow(): Promise<void> {
  await window.rjspDesktop?.windowControls.close();
}

export function extractSelectedJunkPaths(categories: JunkCategory[]): string[] {
  const paths: string[] = [];
  for (const cat of categories) {
    if (cat.selected && cat.sizeBytes > 0) {
      paths.push(...cat.paths);
    }
  }
  return paths;
}
