import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bell, Loader2, X } from 'lucide-react';
import { createInitialToolboxState } from './core/data';
import {
  appendHealthSnapshot,
  applyOptimizationPreset,
  autoOptimizeStartupItems,
  calculateEstimatedBootSeconds,
  calculateJunkSummary,
  calculateStartupSummary,
  calculateSystemHealthScore,
  cleanSelectedJunk,
  formatBytes,
  mergeInstalledPrograms,
  mergeStartupItems,
  OPTIMIZATION_PRESETS,
  optimizeRecommendedPrivacyTweaks,
  quarantineDuplicateScannedFiles,
  quarantineScannedFile,
  removeAppxPackageEntry,
  removeProgramAndLeftovers,
  rescanJunkCategories,
  restoreSafetyBackup,
  runFullAutoOptimization,
  runSelectedOptimizationSteps,
  selectSafeJunkCategories,
  switchPowerPlan,
  toggleJunkCategory,
  togglePrivacyTweak,
  toggleStartupItem,
} from './core/engine';
import {
  applyRegistryCleanResult,
  createInitialRegistryIssues,
  filterIgnoredRegistryIssues,
  getRegistryIgnoreSignature,
  selectAllRegistryIssues,
  selectSafeRegistryIssues,
  toggleRegistryIssueSelection,
} from './core/registry';
import {
  applyWingetUpgrades,
  buildChecklistDryRunDiffs,
  buildPresetDryRunDiffs,
  buildServicesDryRunDiffs,
  createInitialStorageRoots,
  installWingetCatalogPackage,
  mergeWingetPackages,
  optimizeRecommendedServices,
  removeStorageNodeByPath,
  setWindowsServiceStartupType,
  simulatePowerShellExecution,
  toggleScheduledTaskState,
  toggleWindowsServiceStatus,
  toggleWingetSelection,
} from './core/powerTools';
import type { DnsProvider, PingResult } from './core/network';
import { createInitialHardwareSpecs, REPAIR_TASKS } from './core/systemInfo';
import {
  computeNextTelemetrySample,
  createInitialProcesses,
  createInitialTelemetryHistory,
  evaluateThresholdAlerts,
  setProcessPriorityEntry,
  stepProcessesSample,
  terminateProcessEntry,
  type ProcessEntry,
  type ProcessPriorityClass,
  type TelemetrySample,
  type ThresholdAlert,
} from './core/telemetry';
import {
  buildAuditReportData,
  formatAuditReportText,
  triggerTextFileDownload,
} from './core/report';
import type {
  ActionResult,
  AppSettings,
  AppxPackageItem,
  AutoRemediationEvent,
  BackupEntry,
  DryRunDiffItem,
  HardwareSpecsSnapshot,
  JunkCleanResult,
  OptimizationChecklistOptions,
  OptimizationPresetId,
  OptimizationSummary,
  PowerPlanId,
  PowerPlanOption,
  PowerShellSnippet,
  PrivacyTweakApplyResult,
  RegistryCleanResult,
  RegistryIssue,
  RepairRunResult,
  RepairTaskId,
  ScannedFileItem,
  ScheduledTrayReport,
  ScriptExecutionResult,
  ServiceStartupType,
  TabId,
  ToolboxState,
  UninstallResult,
} from './core/types';
import {
  closeAppWindow,
  extractSelectedJunkPaths,
  isNativeElectron,
  loadPersistedState,
  minimizeAppWindow,
  savePersistedState,
  toggleMaximizeAppWindow,
  type InstalledSoftwareSnapshot,
} from './services/desktopBridge';
import { TitleBar } from './components/TitleBar';
import { SidebarNavigation } from './components/SidebarNavigation';
import { SystemOptimizerTab } from './components/SystemOptimizerTab';
import type { CommandPaletteAction } from './components/CommandPaletteModal';

const PerformanceMonitorTab = lazy(() =>
  import('./components/PerformanceMonitorTab').then((m) => ({ default: m.PerformanceMonitorTab }))
);
const StartupManagerTab = lazy(() =>
  import('./components/StartupManagerTab').then((m) => ({ default: m.StartupManagerTab }))
);
const ServicesAndTasksTab = lazy(() =>
  import('./components/ServicesAndTasksTab').then((m) => ({ default: m.ServicesAndTasksTab }))
);
const WingetManagerTab = lazy(() =>
  import('./components/WingetManagerTab').then((m) => ({ default: m.WingetManagerTab }))
);
const JunkCleanerTab = lazy(() =>
  import('./components/JunkCleanerTab').then((m) => ({ default: m.JunkCleanerTab }))
);
const RegistryCleanerTab = lazy(() =>
  import('./components/RegistryCleanerTab').then((m) => ({ default: m.RegistryCleanerTab }))
);
const StorageAnalyzerTab = lazy(() =>
  import('./components/StorageAnalyzerTab').then((m) => ({ default: m.StorageAnalyzerTab }))
);
const ScriptRunnerTab = lazy(() =>
  import('./components/ScriptRunnerTab').then((m) => ({ default: m.ScriptRunnerTab }))
);
const NetworkToolkitTab = lazy(() =>
  import('./components/NetworkToolkitTab').then((m) => ({ default: m.NetworkToolkitTab }))
);
const RepairAndSpecsTab = lazy(() =>
  import('./components/RepairAndSpecsTab').then((m) => ({ default: m.RepairAndSpecsTab }))
);
const ProgramUninstallerTab = lazy(() =>
  import('./components/ProgramUninstallerTab').then((m) => ({ default: m.ProgramUninstallerTab }))
);
const PrivacyTweaksTab = lazy(() =>
  import('./components/PrivacyTweaksTab').then((m) => ({ default: m.PrivacyTweaksTab }))
);
const SettingsModal = lazy(() =>
  import('./components/SettingsModal').then((m) => ({ default: m.SettingsModal }))
);
const InstallerDownloadModal = lazy(() =>
  import('./components/InstallerDownloadModal').then((m) => ({ default: m.InstallerDownloadModal }))
);
const OptimizePreviewModal = lazy(() =>
  import('./components/OptimizePreviewModal').then((m) => ({ default: m.OptimizePreviewModal }))
);
const DryRunDiffModal = lazy(() =>
  import('./components/DryRunDiffModal').then((m) => ({ default: m.DryRunDiffModal }))
);
const RollbackHistoryModal = lazy(() =>
  import('./components/RollbackHistoryModal').then((m) => ({ default: m.RollbackHistoryModal }))
);
const CommandPaletteModal = lazy(() =>
  import('./components/CommandPaletteModal').then((m) => ({ default: m.CommandPaletteModal }))
);

const BASE_DISK_USED_GB = 248.4;
const BASE_DISK_TOTAL_GB = 512.0;

function normalizeActionResult(
  raw: ActionResult | boolean | undefined | null,
  fallbackError = 'Windows denied this operation. Try running as Administrator.'
): ActionResult {
  if (raw === undefined || raw === null) return { ok: true };
  if (typeof raw === 'boolean') return raw ? { ok: true } : { ok: false, error: fallbackError };
  return raw;
}

export default function App() {
  const [state, setState] = useState<ToolboxState>(() => loadPersistedState());
  const [activeTab, setActiveTab] = useState<TabId>('optimizer');
  const [isAdminUser, setIsAdminUser] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 1180 : false
  );
  const manualSidebarOverrideRef = useRef(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [installerOpen, setInstallerOpen] = useState(false);
  const [previewChecklistOpen, setPreviewChecklistOpen] = useState(false);
  const [rollbackHistoryOpen, setRollbackHistoryOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [dryRunModal, setDryRunModal] = useState<{
    open: boolean;
    title: string;
    subtitle: string;
    diffs: DryRunDiffItem[];
    onConfirm: () => void;
  }>({
    open: false,
    title: '',
    subtitle: '',
    diffs: [],
    onConfirm: () => {},
  });
  const [hardwareSpecs, setHardwareSpecs] = useState<HardwareSpecsSnapshot>(() =>
    createInitialHardwareSpecs()
  );
  const [isRefreshingSpecs, setIsRefreshingSpecs] = useState(false);
  const [dismissedAlertIds, setDismissedAlertIds] = useState<string[]>([]);
  const notifiedNativeRef = useRef<Record<string, number>>({});
  const autoRemediatedAtRef = useRef<Record<string, number>>({});
  const activeTabRef = useRef(activeTab);
  activeTabRef.current = activeTab;
  const lastSoftwareSyncRef = useRef(0);
  const lastWingetSyncRef = useRef(0);
  const wingetNeedsRefreshRef = useRef(false);

  const applyInstalledSoftwareSnapshot = useCallback((snap: InstalledSoftwareSnapshot) => {
    setState((prev) => {
      const nextStartup =
        snap.startupItems && snap.startupItems.length > 0
          ? mergeStartupItems(prev.startupItems, snap.startupItems)
          : prev.startupItems;
      const nextPrograms = Array.isArray(snap.programs)
        ? mergeInstalledPrograms(prev.programs, snap.programs)
        : prev.programs;
      const nextAppx = Array.isArray(snap.appxPackages)
        ? snap.appxPackages
        : prev.appxPackages;
      const nextBoot = calculateEstimatedBootSeconds(nextStartup);
      return {
        ...prev,
        startupItems: nextStartup,
        programs: nextPrograms,
        appxPackages: nextAppx,
        metrics: {
          ...prev.metrics,
          estimatedBootSeconds: nextBoot,
        },
      };
    });
  }, []);

  const handleRefreshInstalledSoftware = useCallback(async (): Promise<void> => {
    if (!window.rjspDesktop?.system.refreshInstalledSoftware) return;
    const snap = await window.rjspDesktop.system.refreshInstalledSoftware();
    if (!snap) return;
    if (snap.programs.length > 0 || snap.appxPackages.length > 0 || snap.startupItems.length > 0) {
      lastSoftwareSyncRef.current = Date.now();
      applyInstalledSoftwareSnapshot(snap);
    }
  }, [applyInstalledSoftwareSnapshot]);

  // Auto-adapt sidebar layout smoothly when monitor resolution, DPI scaling, or window width changes
  useEffect(() => {
    let resizeRaf = 0;
    const onResize = () => {
      if (manualSidebarOverrideRef.current) return;
      if (resizeRaf) window.cancelAnimationFrame(resizeRaf);
      resizeRaf = window.requestAnimationFrame(() => {
        setSidebarCollapsed(window.innerWidth < 1180);
      });
    };
    window.addEventListener('resize', onResize, { passive: true });
    return () => {
      window.removeEventListener('resize', onResize);
      if (resizeRaf) window.cancelAnimationFrame(resizeRaf);
    };
  }, []);

  // Global Ctrl+K / Cmd+K shortcut for Command Palette
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Window state (synced with Electron IPC when running natively)
  const [isMaximized, setIsMaximized] = useState<boolean>(() => isNativeElectron());
  const [isMinimizedWeb, setIsMinimizedWeb] = useState(false);
  const [isTrayWeb, setIsTrayWeb] = useState(false);
  const [isClosedWeb, setIsClosedWeb] = useState(false);

  // Automated optimizer pipeline state
  const [isOptimizing, setIsOptimizing] = useState(false);
  const [optimizeProgress, setOptimizeProgress] = useState(0);
  const [optimizeStepLabel, setOptimizeStepLabel] = useState('');
  const [lastOptSummary, setLastOptSummary] = useState<OptimizationSummary | null>(null);

  // Real-time Performance Monitor telemetry & process state
  const [sampleIntervalMs, setSampleIntervalMs] = useState<1000 | 2000 | 5000>(1000);
  const [isTelemetryPaused, setIsTelemetryPaused] = useState(false);
  const [processes, setProcesses] = useState<ProcessEntry[]>(() => createInitialProcesses());
  const processesRef = useRef(processes);
  processesRef.current = processes;
  const tickRef = useRef(24);

  const isOptimized = useMemo(
    () => state.modules.every((m) => m.status === 'optimized'),
    [state.modules]
  );

  const freedDiskGb = state.metrics.totalSpaceFreedBytes / 1024 ** 3;
  const currentDiskUsedGb = Math.max(40, Number((BASE_DISK_USED_GB - freedDiskGb).toFixed(1)));

  const [telemetryHistory, setTelemetryHistory] = useState<TelemetrySample[]>(() =>
    createInitialTelemetryHistory(
      {
        baseCpu: state.metrics.cpuUsagePercent,
        baseRamUsedGb: state.metrics.memoryUsedGb,
        ramTotalGb: state.metrics.memoryTotalGb,
        diskUsedGb: currentDiskUsedGb,
        diskTotalGb: BASE_DISK_TOTAL_GB,
        isOptimized,
      },
      24
    )
  );

  // Keep latest state metrics accessible to the telemetry interval without recreating timer
  const telemetryAnchorRef = useRef({
    baseCpu: state.metrics.cpuUsagePercent,
    baseRamUsedGb: state.metrics.memoryUsedGb,
    ramTotalGb: state.metrics.memoryTotalGb,
    diskUsedGb: currentDiskUsedGb,
    diskTotalGb: BASE_DISK_TOTAL_GB,
    isOptimized,
  });

  useEffect(() => {
    telemetryAnchorRef.current = {
      baseCpu: state.metrics.cpuUsagePercent,
      baseRamUsedGb: state.metrics.memoryUsedGb,
      ramTotalGb: state.metrics.memoryTotalGb,
      diskUsedGb: currentDiskUsedGb,
      diskTotalGb: BASE_DISK_TOTAL_GB,
      isOptimized,
    };
  }, [
    state.metrics.cpuUsagePercent,
    state.metrics.memoryUsedGb,
    state.metrics.memoryTotalGb,
    currentDiskUsedGb,
    isOptimized,
  ]);

  // Debounce toolbox state persistence so rapid UI updates stay 60fps, flushing on unload
  const latestStateRef = useRef(state);
  latestStateRef.current = state;
  useEffect(() => {
    const handle = window.setTimeout(() => {
      savePersistedState(state);
    }, 300);
    return () => {
      window.clearTimeout(handle);
    };
  }, [state]);

  useEffect(() => {
    const flushState = () => savePersistedState(latestStateRef.current);
    window.addEventListener('beforeunload', flushState);
    return () => {
      window.removeEventListener('beforeunload', flushState);
      flushState();
    };
  }, []);

  // Sync themeMode and accent onto document root for full-window & modal theme styling
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', state.settings.themeMode);
    document.documentElement.setAttribute('data-accent', state.settings.accent);
  }, [state.settings.themeMode, state.settings.accent]);

  // Sync Windows tray, login startup, & scheduled cleanup settings with Electron
  useEffect(() => {
    if (window.rjspDesktop?.system.syncTraySchedule) {
      void window.rjspDesktop.system.syncTraySchedule({
        minimizeToTray: state.settings.minimizeToTray,
        scheduledCleanup: state.settings.scheduledCleanup,
        launchAtStartupMinimized: state.settings.launchAtStartupMinimized,
      });
    }
  }, [
    state.settings.minimizeToTray,
    state.settings.scheduledCleanup,
    state.settings.launchAtStartupMinimized,
  ]);

  // Sync Electron native maximize state, hardware snapshot, and scheduled tray events
  useEffect(() => {
    const desktop = window.rjspDesktop;
    if (!desktop?.isNativeDesktop) return;

    let active = true;
    void desktop.windowControls.isMaximized().then((max) => {
      if (active) setIsMaximized(max);
    });

    const unsubMax = desktop.windowControls.onMaximizeChange((max) => {
      setIsMaximized(max);
    });

    const unsubSched = desktop.system.onScheduledCleanup?.((rawReport) => {
      const report: ScheduledTrayReport =
        typeof rawReport === 'string'
          ? {
              timestamp: rawReport,
              cleanedBytes: 0,
              filesRemoved: 0,
              skippedLockedCount: 0,
              trimmedMb: 0,
            }
          : rawReport;
      const ts = report.timestamp || new Date().toISOString();
      const summaryDetail =
        report.cleanedBytes > 0 || report.trimmedMb > 0
          ? `Tray cleanup freed ${formatBytes(report.cleanedBytes)} (${report.filesRemoved} files${report.skippedLockedCount > 0 ? `, ${report.skippedLockedCount} locked skipped` : ''}) & ${report.trimmedMb} MB standby RAM.`
          : 'Scheduled tray maintenance checked temp folders & working sets (no excess files found).';

      setState((prev) => {
        const nextState: ToolboxState = {
          ...prev,
          metrics: {
            ...prev.metrics,
            totalSpaceFreedBytes: prev.metrics.totalSpaceFreedBytes + report.cleanedBytes,
            memoryFreedMbSession: prev.metrics.memoryFreedMbSession + report.trimmedMb,
          },
          remediationEvents: [
            {
              id: `rem-sched-${ts}`,
              timestamp: ts,
              rule: 'junk-clean' as const,
              title: 'Scheduled Tray Maintenance',
              detail: summaryDetail,
              metricBefore: formatBytes(report.cleanedBytes),
              metricAfter: `${report.trimmedMb} MB RAM trimmed`,
            },
            ...prev.remediationEvents,
          ].slice(0, 30),
          backups: [
            {
              id: `bk-sched-${ts}`,
              timestamp: ts,
              kind: 'recycle-quarantine' as const,
              title: 'Scheduled Tray Cleanup Completed',
              detail: summaryDetail,
              restorable: false,
              restored: false,
            },
            ...prev.backups,
          ].slice(0, 40),
        };
        return report.cleanedBytes > 0 || report.trimmedMb > 0
          ? appendHealthSnapshot(nextState, ts, 'Scheduled Tray Clean')
          : nextState;
      });

      if (desktop.system.rescanJunk) {
        void desktop.system.rescanJunk().then((liveJunk) => {
          if (active && liveJunk && liveJunk.length > 0) {
            setState((prev) => ({ ...prev, junkCategories: liveJunk }));
          }
        });
      }
    });

    const unsubSoftware = desktop.system.onInstalledSoftwareChanged?.((snap) => {
      if (!active || !snap) return;
      if (snap.programs.length > 0 || snap.appxPackages.length > 0 || snap.startupItems.length > 0) {
        lastSoftwareSyncRef.current = Date.now();
        applyInstalledSoftwareSnapshot(snap);
        wingetNeedsRefreshRef.current = true;
        if (activeTabRef.current === 'winget' && desktop.system.listWingetUpdates) {
          lastWingetSyncRef.current = Date.now();
          void desktop.system.listWingetUpdates().then((live) => {
            if (active && Array.isArray(live)) {
              wingetNeedsRefreshRef.current = false;
              setState((prev) => ({
                ...prev,
                wingetPackages: mergeWingetPackages(prev.wingetPackages, live),
              }));
            }
          });
        }
      }
    });

    const startupTimer = window.setTimeout(() => {
      if (desktop.system.getInitialState) {
        void desktop.system.getInitialState().then((nativeSnap) => {
          if (!active || !nativeSnap) return;
          if (typeof nativeSnap.isAdmin === 'boolean') {
            setIsAdminUser(nativeSnap.isAdmin);
          }
          setState((prev) => {
            const nextStartup =
              nativeSnap.startupItems && nativeSnap.startupItems.length > 0
                ? nativeSnap.startupItems
                : prev.startupItems;
            const nextJunk =
              nativeSnap.junkCategories && nativeSnap.junkCategories.length > 0
                ? nativeSnap.junkCategories
                : prev.junkCategories;
            const nextPrograms =
              nativeSnap.programs && nativeSnap.programs.length > 0
                ? nativeSnap.programs
                : prev.programs;
            const nextPlans =
              nativeSnap.powerPlans && nativeSnap.powerPlans.length > 0
                ? nativeSnap.powerPlans
                : prev.powerPlans;
            const nextAppx =
              nativeSnap.appxPackages && nativeSnap.appxPackages.length > 0
                ? nativeSnap.appxPackages
                : prev.appxPackages;
            const nextStorageRoots =
              nativeSnap.storageRoots && nativeSnap.storageRoots.length > 0
                ? nativeSnap.storageRoots
                : prev.storageRoots;
            const nextPrivacy = nativeSnap.privacyTweaksState
              ? prev.privacyTweaks.map((tw) =>
                  typeof nativeSnap.privacyTweaksState?.[tw.id] === 'boolean'
                    ? { ...tw, enabled: Boolean(nativeSnap.privacyTweaksState[tw.id]) }
                    : tw
                )
              : prev.privacyTweaks;
            const nextRegistry = filterIgnoredRegistryIssues(
              prev.registryIssues,
              prev.settings.ignoredRegistryKeys
            );
            const nextBoot = calculateEstimatedBootSeconds(nextStartup);
            return {
              ...prev,
              startupItems: nextStartup,
              junkCategories: nextJunk,
              programs: nextPrograms,
              powerPlans: nextPlans,
              appxPackages: nextAppx,
              storageRoots: nextStorageRoots,
              privacyTweaks: nextPrivacy,
              registryIssues: nextRegistry,
              metrics: {
                ...prev.metrics,
                memoryTotalGb: nativeSnap.metrics?.memoryTotalGb ?? prev.metrics.memoryTotalGb,
                memoryUsedGb: nativeSnap.metrics?.memoryUsedGb ?? prev.metrics.memoryUsedGb,
                estimatedBootSeconds: nextBoot,
              },
            };
          });
        });
      }

      if (desktop.system.getHardwareSpecs) {
        void desktop.system.getHardwareSpecs().then((liveSpecs) => {
          if (active && liveSpecs) {
            setHardwareSpecs(liveSpecs);
          }
        });
      }
    }, 80);

    return () => {
      active = false;
      window.clearTimeout(startupTimer);
      unsubMax();
      unsubSched?.();
      unsubSoftware?.();
    };
  }, [applyInstalledSoftwareSnapshot]);

  // Pause background sampling automatically when window/tab is minimized or hidden
  const [isPageVisible, setIsPageVisible] = useState<boolean>(() =>
    typeof document === 'undefined' ? true : document.visibilityState !== 'hidden'
  );
  useEffect(() => {
    const onVisibility = () => {
      setIsPageVisible(document.visibilityState !== 'hidden');
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  // Real-time system performance monitor & process sampling loop (idle-aware & zero-bloat)
  useEffect(() => {
    if (isTelemetryPaused || isClosedWeb || !isPageVisible) return;

    const isMonitorActive = activeTab === 'monitor';
    const needsBackgroundAlerts =
      state.settings.toastAlertsEnabled || state.settings.autoRemediation.enabled;

    // Off the Monitor tab, slow down polling substantially so background CPU stays near 0%
    if (!isMonitorActive && !needsBackgroundAlerts) {
      return;
    }

    const effectiveIntervalMs = isMonitorActive
      ? sampleIntervalMs
      : window.rjspDesktop?.system.getLiveTelemetry
        ? 15_000
        : 8_000;

    const timer = window.setInterval(async () => {
      tickRef.current += 1;
      const anchor = telemetryAnchorRef.current;

      if (window.rjspDesktop?.system.getLiveTelemetry) {
        try {
          const live = await window.rjspDesktop.system.getLiveTelemetry();
          if (live) {
            if (isMonitorActive) {
              if (live.processes && live.processes.length > 0) {
                setProcesses(live.processes);
              } else {
                setProcesses((prev) => stepProcessesSample(prev, tickRef.current));
              }
            }

            setTelemetryHistory((prev) => {
              const last = prev[prev.length - 1] ?? null;
              const next = computeNextTelemetrySample(
                last,
                {
                  ...anchor,
                  baseCpu: live.cpuPercent,
                  cpuTempCelsius: live.cpuTempCelsius,
                  baseRamUsedGb: live.ramUsedGb,
                  ramTotalGb: live.ramTotalGb,
                  diskUsedGb: live.diskUsedGb,
                  diskTotalGb: live.diskTotalGb,
                  gpuPercent: live.gpuPercent,
                  gpuTempCelsius: live.gpuTempCelsius,
                  gpuVramUsedGb: live.gpuVramUsedGb,
                  gpuVramTotalGb: live.gpuVramTotalGb,
                  gpuName: live.gpuName,
                  netDownMbps: live.netDownMbps,
                  netUpMbps: live.netUpMbps,
                  netAdapterName: live.netAdapterName,
                  pingGatewayMs: live.pingGatewayMs,
                  pingDnsMs: live.pingDnsMs,
                  packetLossPercent: live.packetLossPercent,
                  volumes: live.volumes,
                  tick: tickRef.current,
                },
                Date.now()
              );
              return [...prev.slice(1), next];
            });
            return;
          }
        } catch {
          // Fall back to local telemetry sampler cleanly
        }
      }

      if (isMonitorActive) {
        setProcesses((prev) => stepProcessesSample(prev, tickRef.current));
      }
      setTelemetryHistory((prev) => {
        const last = prev[prev.length - 1] ?? null;
        const next = computeNextTelemetrySample(
          last,
          { ...anchor, tick: tickRef.current },
          Date.now()
        );
        return [...prev.slice(1), next];
      });
    }, effectiveIntervalMs);

    return () => {
      window.clearInterval(timer);
    };
  }, [
    sampleIntervalMs,
    isTelemetryPaused,
    isClosedWeb,
    isPageVisible,
    activeTab,
    state.settings.toastAlertsEnabled,
    state.settings.autoRemediation.enabled,
  ]);

  const startupSummary = useMemo(
    () => calculateStartupSummary(state.startupItems),
    [state.startupItems]
  );

  const junkSummary = useMemo(
    () => calculateJunkSummary(state.junkCategories),
    [state.junkCategories]
  );

  const healthScore = useMemo(() => calculateSystemHealthScore(state), [state]);

  const latestTelemetry = telemetryHistory[telemetryHistory.length - 1];

  const thresholdAlerts: ThresholdAlert[] = useMemo(() => {
    if (!latestTelemetry) return [];
    return evaluateThresholdAlerts(latestTelemetry, junkSummary.totalBytes, state.settings).filter(
      (a) => !dismissedAlertIds.includes(a.id)
    );
  }, [latestTelemetry, junkSummary.totalBytes, state.settings, dismissedAlertIds]);

  // Sync tray status tooltip with live health score in Electron
  useEffect(() => {
    if (window.rjspDesktop?.system.updateTrayStatus) {
      void window.rjspDesktop.system.updateTrayStatus({
        tooltip: `RJSP Toolbox · Health ${healthScore.score}/100 (${healthScore.grade})`,
        healthScore: healthScore.score,
      });
    }
  }, [healthScore.score, healthScore.grade]);

  // Dispatch native Windows Toast notifications & Auto-Remediation rules on threshold breach
  useEffect(() => {
    const now = Date.now();
    if (window.rjspDesktop?.system.showToastNotification) {
      for (const alert of thresholdAlerts) {
        const lastSent = notifiedNativeRef.current[alert.id] ?? 0;
        if (now - lastSent > 300_000) {
          notifiedNativeRef.current[alert.id] = now;
          void window.rjspDesktop.system.showToastNotification({
            title: `RJSP Toolbox · ${alert.title}`,
            body: alert.message,
          });
        }
      }
    }

    const rules = state.settings.autoRemediation;
    if (!rules?.enabled || thresholdAlerts.length === 0) return;
    const cooldownMs = Math.max(1, rules.cooldownMinutes) * 60 * 1000;

    for (const alert of thresholdAlerts) {
      const lastRemediated = autoRemediatedAtRef.current[alert.id] ?? 0;
      if (now - lastRemediated < cooldownMs) continue;

      if (alert.id === 'ram-high' && rules.autoTrimRam) {
        autoRemediatedAtRef.current[alert.id] = now;
        const applyRamMetrics = (verifiedMb: number | null) => {
          setState((prev) => {
            const beforeGb = prev.metrics.memoryUsedGb;
            const trimmedMb =
              verifiedMb !== null
                ? verifiedMb
                : Math.max(120, Math.round((beforeGb - Math.max(4.4, beforeGb - 1.2)) * 1024));
            const nextMem = Math.max(
              2.0,
              Number((beforeGb - trimmedMb / 1024).toFixed(1))
            );
            const ts = new Date().toISOString();
            const remEvent: AutoRemediationEvent = {
              id: `rem-ram-${ts}`,
              timestamp: ts,
              rule: 'ram-trim',
              title: 'Auto-Trimmed Standby RAM',
              detail: `Threshold >${prev.settings.ramAlertThresholdPercent}% triggered EmptyWorkingSet (${trimmedMb} MB released).`,
              metricBefore: `${beforeGb.toFixed(1)} GB`,
              metricAfter: `${nextMem.toFixed(1)} GB`,
            };
            const backupEntry: BackupEntry = {
              id: `bk-rem-ram-${ts}`,
              timestamp: ts,
              kind: 'auto-remediation',
              title: remEvent.title,
              detail: remEvent.detail,
              restorable: false,
              restored: false,
            };
            return appendHealthSnapshot(
              {
                ...prev,
                remediationEvents: [remEvent, ...prev.remediationEvents].slice(0, 30),
                backups: [backupEntry, ...prev.backups].slice(0, 100),
                metrics: {
                  ...prev.metrics,
                  memoryUsedGb: nextMem,
                  memoryFreedMbSession: prev.metrics.memoryFreedMbSession + trimmedMb,
                },
              },
              ts,
              'Auto-Remediation'
            );
          });
        };

        if (window.rjspDesktop?.system.trimMemory) {
          void window.rjspDesktop.system.trimMemory().then((res) => {
            applyRamMetrics(Math.max(0, res?.trimmedMb ?? 0));
          });
        } else {
          applyRamMetrics(null);
        }
      }

      if (alert.id === 'junk-high' && rules.autoCleanJunk) {
        autoRemediatedAtRef.current[alert.id] = now;
        const snapshot = latestStateRef.current;
        const safeCats = selectSafeJunkCategories(
          snapshot.junkCategories,
          snapshot.settings.ignoredJunkCategoryIds
        );
        const targetPaths = extractSelectedJunkPaths(safeCats);

        const commitAutoJunk = (
          cleanedBytes: number,
          nextCats: typeof safeCats
        ) => {
          if (cleanedBytes <= 0) return;
          setState((prev) => {
            const ts = new Date().toISOString();
            const remEvent: AutoRemediationEvent = {
              id: `rem-junk-${ts}`,
              timestamp: ts,
              rule: 'junk-clean',
              title: 'Auto-Quarantined Safe Junk',
              detail: `Exceeded ${prev.settings.junkAlertThresholdGb} GB limit · verified ${formatBytes(cleanedBytes)} cleaned.`,
              metricBefore: formatBytes(cleanedBytes),
              metricAfter: '0 B',
            };
            const backupEntry: BackupEntry = {
              id: `bk-rem-junk-${ts}`,
              timestamp: ts,
              kind: 'auto-remediation',
              title: remEvent.title,
              detail: remEvent.detail,
              restorable: false,
              restored: false,
            };
            return appendHealthSnapshot(
              {
                ...prev,
                junkCategories: nextCats,
                remediationEvents: [remEvent, ...prev.remediationEvents].slice(0, 30),
                backups: [backupEntry, ...prev.backups].slice(0, 100),
                metrics: {
                  ...prev.metrics,
                  totalSpaceFreedBytes: prev.metrics.totalSpaceFreedBytes + cleanedBytes,
                },
              },
              ts,
              'Auto-Clean'
            );
          });
        };

        if (window.rjspDesktop?.system.cleanJunkCategories && targetPaths.length > 0) {
          void window.rjspDesktop.system
            .cleanJunkCategories({
              paths: targetPaths,
              useRecycleBin: snapshot.settings.quarantineToRecycleBin,
              categories: safeCats,
            })
            .then((rawRes) => {
              const res: JunkCleanResult =
                typeof rawRes === 'boolean'
                  ? {
                      mode: 'native',
                      cleanedBytes: 0,
                      filesRemoved: 0,
                      skippedLockedCount: 0,
                    }
                  : rawRes;
              commitAutoJunk(
                res.cleanedBytes,
                res.updatedCategories ?? safeCats
              );
            });
        } else {
          const res = cleanSelectedJunk(safeCats);
          commitAutoJunk(res.cleanedBytes, res.categories);
        }
      }
    }
  }, [thresholdAlerts, state.settings.autoRemediation]);

  const executeOptimization = useCallback(
    async (checklist?: OptimizationChecklistOptions) => {
      if (isOptimizing) return;
      const steps: OptimizationChecklistOptions = checklist ?? {
        cleanJunk: true,
        optimizeStartup: true,
        trimMemory: true,
        hardenPrivacy: true,
        flushDns: true,
      };
      const hasNative = Boolean(window.rjspDesktop?.isNativeDesktop && window.rjspDesktop?.system);
      setIsOptimizing(true);
      setOptimizeProgress(10);
      setOptimizeStepLabel(
        hasNative
          ? 'Preparing real Windows optimization steps...'
          : 'Running optimization preview steps...'
      );

      if (!hasNative) {
        await new Promise((r) => window.setTimeout(r, 180));
        setOptimizeProgress(55);
        setOptimizeStepLabel('Applying local simulation changes...');
        await new Promise((r) => window.setTimeout(r, 220));
        setState((prev) => {
          const { nextState, summary } = checklist
            ? runSelectedOptimizationSteps(prev, checklist, new Date().toISOString())
            : runFullAutoOptimization(prev, new Date().toISOString());
          setLastOptSummary(summary);
          return nextState;
        });
        setOptimizeProgress(100);
        setOptimizeStepLabel('Complete');
        setIsOptimizing(false);
        return;
      }

      const desktopSys = window.rjspDesktop!.system;
      const base = latestStateRef.current;
      const ts = new Date().toISOString();

      let nextJunkCats = base.junkCategories;
      let cleanedBytes = 0;
      let filesRemoved = 0;
      let lockedSkipped = 0;

      if (steps.cleanJunk) {
        setOptimizeProgress(18);
        setOptimizeStepLabel('Cleaning selected junk & browser caches on disk...');
        const selectedCats = checklist
          ? selectSafeJunkCategories(base.junkCategories, base.settings.ignoredJunkCategoryIds)
          : base.junkCategories.map((c) =>
              base.settings.ignoredJunkCategoryIds.includes(c.id)
                ? { ...c, selected: false }
                : c
            );
        const targetPaths = extractSelectedJunkPaths(selectedCats);
        if (targetPaths.length > 0 && desktopSys.cleanJunkCategories) {
          const raw = await desktopSys.cleanJunkCategories({
            paths: targetPaths,
            useRecycleBin: base.settings.quarantineToRecycleBin,
            categories: selectedCats,
          });
          if (typeof raw !== 'boolean') {
            cleanedBytes = raw.cleanedBytes;
            filesRemoved = raw.filesRemoved;
            lockedSkipped = raw.skippedLockedCount;
            if (raw.updatedCategories && raw.updatedCategories.length > 0) {
              nextJunkCats = raw.updatedCategories;
            }
          }
        }
      }

      let nextStartupItems = base.startupItems;
      let startupDisabledCount = 0;
      let bootSavedSeconds = 0;
      const disabledStartupIds: string[] = [];

      if (steps.optimizeStartup) {
        setOptimizeProgress(42);
        setOptimizeStepLabel('Disabling non-essential Windows startup entries...');
        const startupPlan = autoOptimizeStartupItems(
          base.startupItems,
          base.settings.ignoredStartupIds
        );
        const verifiedDisabled = new Set<string>();
        for (const id of startupPlan.disabledIds) {
          const item = startupPlan.items.find((s) => s.id === id);
          if (!item) continue;
          const ok = desktopSys.toggleStartupItem
            ? await desktopSys.toggleStartupItem(item)
            : true;
          if (ok) {
            verifiedDisabled.add(id);
            disabledStartupIds.push(id);
          }
        }
        nextStartupItems = base.startupItems.map((s) =>
          verifiedDisabled.has(s.id) ? { ...s, enabled: false } : s
        );
        startupDisabledCount = verifiedDisabled.size;
        bootSavedSeconds = Math.max(
          0,
          calculateEstimatedBootSeconds(base.startupItems) -
            calculateEstimatedBootSeconds(nextStartupItems)
        );
      }

      let trimmedMb = 0;
      if (steps.trimMemory) {
        setOptimizeProgress(66);
        setOptimizeStepLabel('Trimming working sets & releasing standby RAM...');
        if (desktopSys.trimMemory) {
          const memRes = await desktopSys.trimMemory();
          trimmedMb = Math.max(0, memRes?.trimmedMb ?? 0);
        }
      }

      let nextPrivacyTweaks = base.privacyTweaks;
      const verifiedTweakIds: string[] = [];
      let privacyFailedCount = 0;
      if (steps.hardenPrivacy) {
        setOptimizeProgress(82);
        setOptimizeStepLabel('Applying recommended Windows privacy tweaks...');
        const candidates = base.privacyTweaks.filter((t) => !t.enabled && t.recommended);
        const verifiedMap = new Map<string, boolean>();
        for (const tw of candidates) {
          if (desktopSys.applyPrivacyTweak) {
            const raw = await desktopSys.applyPrivacyTweak({ tweakId: tw.id, enabled: true });
            const verified =
              typeof raw === 'boolean' ? raw : Boolean(raw.verifiedEnabled);
            verifiedMap.set(tw.id, verified);
            if (verified) {
              verifiedTweakIds.push(tw.id);
            } else {
              privacyFailedCount += 1;
            }
          }
        }
        nextPrivacyTweaks = base.privacyTweaks.map((tw) =>
          verifiedMap.has(tw.id) ? { ...tw, enabled: Boolean(verifiedMap.get(tw.id)) } : tw
        );
      }

      let dnsFlushed = false;
      if (steps.flushDns) {
        setOptimizeProgress(92);
        setOptimizeStepLabel('Flushing Windows DNS resolver cache...');
        if (desktopSys.flushDnsCache) {
          const dnsRaw = await desktopSys.flushDnsCache();
          dnsFlushed = typeof dnsRaw === 'boolean' ? dnsRaw : dnsRaw.ok;
        }
      }

      const summary: OptimizationSummary = {
        junkCleanedBytes: cleanedBytes,
        filesRemoved,
        startupDisabledCount,
        bootSavedSeconds,
        memoryFreedMb: trimmedMb,
        timestamp: ts,
      };

      setState((prev) => {
        const addedBackups: BackupEntry[] = [];
        if (cleanedBytes > 0) {
          addedBackups.push({
            id: `bk-opt-junk-${ts}`,
            timestamp: ts,
            kind: 'recycle-quarantine',
            title: `${prev.settings.quarantineToRecycleBin ? 'Quarantined' : 'Cleaned'} ${formatBytes(cleanedBytes)} Junk`,
            detail: `${filesRemoved.toLocaleString()} temporary files processed${lockedSkipped > 0 ? ` (${lockedSkipped} locked skipped)` : ''}`,
            restorable: false,
            restored: false,
          });
        }
        if (disabledStartupIds.length > 0 && prev.settings.backupRegistryOnChange) {
          addedBackups.push({
            id: `bk-opt-startup-${ts}`,
            timestamp: ts,
            kind: 'startup-backup',
            title: `Disabled ${disabledStartupIds.length} Startup Entries`,
            detail: `Saved Run key state (-${bootSavedSeconds}s boot)`,
            targetIds: disabledStartupIds,
            restorable: true,
            restored: false,
          });
        }
        if (verifiedTweakIds.length > 0 && prev.settings.backupRegistryOnChange) {
          addedBackups.push({
            id: `bk-opt-priv-${ts}`,
            timestamp: ts,
            kind: 'privacy-tweak-backup',
            title: `Hardened ${verifiedTweakIds.length} Privacy Tweaks`,
            detail:
              privacyFailedCount > 0
                ? `${verifiedTweakIds.length} verified · ${privacyFailedCount} blocked by Windows permissions`
                : 'Verified Windows privacy registry settings applied',
            targetIds: verifiedTweakIds,
            restorable: true,
            restored: false,
          });
        }
        if (dnsFlushed) {
          addedBackups.push({
            id: `bk-opt-dns-${ts}`,
            timestamp: ts,
            kind: 'network-dns',
            title: 'Flushed DNS Resolver Cache',
            detail: 'Executed ipconfig /flushdns',
            restorable: false,
            restored: false,
          });
        }

        const nextBoot = calculateEstimatedBootSeconds(nextStartupItems);
        const nextMemUsed = Math.max(
          2.0,
          Number((prev.metrics.memoryUsedGb - trimmedMb / 1024).toFixed(1))
        );

        const updatedState: ToolboxState = {
          ...prev,
          junkCategories: nextJunkCats,
          startupItems: nextStartupItems,
          privacyTweaks: nextPrivacyTweaks,
          backups: [...addedBackups, ...prev.backups].slice(0, 100),
          metrics: {
            ...prev.metrics,
            memoryUsedGb: nextMemUsed,
            estimatedBootSeconds: nextBoot,
            totalSpaceFreedBytes: prev.metrics.totalSpaceFreedBytes + cleanedBytes,
            memoryFreedMbSession: prev.metrics.memoryFreedMbSession + trimmedMb,
            lastFullOptimizeAt: ts,
          },
          modules: prev.modules.map((m) => {
            if (m.id === 'disk-hygiene' && steps.cleanJunk) {
              return {
                ...m,
                status: 'optimized',
                lastResult: `Verified ${formatBytes(cleanedBytes)} cleaned (${filesRemoved.toLocaleString()} files${lockedSkipped > 0 ? `, ${lockedSkipped} locked` : ''})`,
              };
            }
            if (m.id === 'boot-accel' && steps.optimizeStartup) {
              return {
                ...m,
                status: 'optimized',
                lastResult:
                  startupDisabledCount > 0
                    ? `Disabled ${startupDisabledCount} startup entries (-${bootSavedSeconds}s boot)`
                    : 'Startup sequence already lean',
              };
            }
            if (m.id === 'ram-cache' && steps.trimMemory) {
              return {
                ...m,
                status: 'optimized',
                lastResult: `Released ${trimmedMb} MB standby memory`,
              };
            }
            if (m.id === 'privacy-shield' && steps.hardenPrivacy) {
              return {
                ...m,
                status: privacyFailedCount === 0 ? 'optimized' : m.status,
                lastResult:
                  privacyFailedCount > 0
                    ? `${verifiedTweakIds.length} applied · ${privacyFailedCount} blocked (run as Admin)`
                    : `${verifiedTweakIds.length} privacy tweaks verified`,
              };
            }
            if (m.id === 'net-latency' && steps.flushDns) {
              return {
                ...m,
                status: dnsFlushed ? 'optimized' : m.status,
                lastResult: dnsFlushed ? 'DNS resolver cache flushed' : m.lastResult,
              };
            }
            return m;
          }),
        };

        return appendHealthSnapshot(updatedState, ts, checklist ? 'Custom Optimize' : 'Full Optimize');
      });

      setLastOptSummary(summary);
      setOptimizeProgress(100);
      setOptimizeStepLabel('Complete');
      setIsOptimizing(false);
    },
    [isOptimizing]
  );

  const handleRunFullOptimize = useCallback(() => {
    executeOptimization();
  }, [executeOptimization]);

  const handleApplyChecklistOptimize = useCallback(
    (options: OptimizationChecklistOptions) => {
      executeOptimization(options);
    },
    [executeOptimization]
  );

  const handleApplyPreset = useCallback((presetId: OptimizationPresetId) => {
    setState((prev) => {
      const { nextState, preset } = applyOptimizationPreset(
        prev,
        presetId,
        new Date().toISOString()
      );
      if (window.rjspDesktop?.system.switchPowerPlan) {
        const plan = nextState.powerPlans.find((p) => p.id === preset.powerPlanId);
        if (plan) {
          void window.rjspDesktop.system.switchPowerPlan({
            planId: plan.id,
            guid: plan.guid,
          });
        }
      }
      return nextState;
    });
  }, []);

  const handleSelectDnsProvider = useCallback(
    async (provider: DnsProvider): Promise<ActionResult> => {
      if (window.rjspDesktop?.system.switchDnsProvider) {
        const raw = await window.rjspDesktop.system.switchDnsProvider({
          primary: provider.primary,
          secondary: provider.secondary,
          isDhcp: provider.id === 'isp-dhcp',
        });
        const res = normalizeActionResult(
          raw,
          'Could not modify adapter DNS settings (Administrator privileges may be required).'
        );
        if (!res.ok) return res;
      }
      setState((prev) => {
        const ts = new Date().toISOString();
        const backupEntry: BackupEntry = {
          id: `bk-dns-${provider.id}-${ts}`,
          timestamp: ts,
          kind: 'network-dns',
          title: `Switched DNS Resolver to ${provider.name}`,
          detail:
            provider.id === 'isp-dhcp'
              ? 'Restored automatic DHCP DNS assignment and flushed resolver cache'
              : `Set primary ${provider.primary} / secondary ${provider.secondary} and flushed cache`,
          restorable: false,
          restored: false,
        };
        return {
          ...prev,
          activeDnsProviderId: provider.id,
          backups: [backupEntry, ...prev.backups].slice(0, 100),
        };
      });
      return { ok: true };
    },
    []
  );

  const handleFlushDns = useCallback(async (): Promise<ActionResult> => {
    if (window.rjspDesktop?.system.flushDnsCache) {
      const raw = await window.rjspDesktop.system.flushDnsCache();
      const res = normalizeActionResult(raw, 'Failed to flush Windows DNS resolver cache.');
      if (!res.ok) return res;
    }
    setState((prev) => {
      const ts = new Date().toISOString();
      const backupEntry: BackupEntry = {
        id: `bk-dns-flush-${ts}`,
        timestamp: ts,
        kind: 'network-dns',
        title: 'Flushed Windows DNS Resolver Cache',
        detail: 'Cleared stale DNS entries (ipconfig /flushdns) across active adapters',
        restorable: false,
        restored: false,
      };
      return {
        ...prev,
        backups: [backupEntry, ...prev.backups].slice(0, 100),
      };
    });
    return { ok: true };
  }, []);

  const handleResetNetworkStack = useCallback(async (): Promise<ActionResult> => {
    if (window.rjspDesktop?.system.resetNetworkStack) {
      const raw = await window.rjspDesktop.system.resetNetworkStack();
      const res = normalizeActionResult(
        raw,
        'Winsock & TCP/IP stack reset requires Administrator privileges.'
      );
      if (!res.ok) return res;
    }
    setState((prev) => {
      const ts = new Date().toISOString();
      const backupEntry: BackupEntry = {
        id: `bk-net-reset-${ts}`,
        timestamp: ts,
        kind: 'network-dns',
        title: 'Reset Winsock & TCP/IP Stack',
        detail: 'Executed netsh winsock reset and TCP/IP catalog refresh',
        restorable: false,
        restored: false,
      };
      return {
        ...prev,
        backups: [backupEntry, ...prev.backups].slice(0, 100),
      };
    });
    return { ok: true };
  }, []);

  const handleRunPingSweep = useCallback(async (activeDnsHost: string): Promise<PingResult[] | null> => {
    if (!window.rjspDesktop?.system.runPingSweep) return null;
    return window.rjspDesktop.system.runPingSweep(activeDnsHost);
  }, []);

  const handleRefreshHardwareSpecs = useCallback(() => {
    if (isRefreshingSpecs) return;
    setIsRefreshingSpecs(true);
    if (window.rjspDesktop?.system.getHardwareSpecs) {
      void window.rjspDesktop.system
        .getHardwareSpecs()
        .then((live) => {
          if (live) setHardwareSpecs(live);
        })
        .finally(() => setIsRefreshingSpecs(false));
      return;
    }
    window.setTimeout(() => {
      setHardwareSpecs((prev) => ({
        ...prev,
        collectedAt: new Date().toISOString(),
        uptimeHours: Number((prev.uptimeHours + 0.02).toFixed(2)),
      }));
      setIsRefreshingSpecs(false);
    }, 280);
  }, [isRefreshingSpecs]);

  const handleRunRepairTask = useCallback(async (taskId: RepairTaskId): Promise<RepairRunResult> => {
    const task = REPAIR_TASKS.find((t) => t.id === taskId);
    let result: RepairRunResult;

    if (window.rjspDesktop?.system.runRepairTask) {
      result = await window.rjspDesktop.system.runRepairTask(taskId);
    } else {
      await new Promise((resolve) => window.setTimeout(resolve, 650));
      result = {
        taskId,
        ok: true,
        exitCode: 0,
        output: (task?.simulatedOutput ?? ['Repair task completed.']).join('\n'),
        durationMs: 650,
      };
    }

    const ts = new Date().toISOString();
    setState((prev) => {
      const entry: BackupEntry = {
        id: `bk-repair-${taskId}-${ts}`,
        timestamp: ts,
        kind: 'system-repair',
        title: `${result.ok ? 'Ran' : 'Attempted'} ${task?.title ?? taskId}`,
        detail: `${task?.command ?? taskId} · ${result.ok ? 'Completed' : 'Finished with warnings'} (${(result.durationMs / 1000).toFixed(1)}s)`,
        restorable: false,
        restored: false,
      };
      return {
        ...prev,
        backups: [entry, ...prev.backups].slice(0, 100),
      };
    });

    return result;
  }, []);

  const handleToggleIgnoreStartup = useCallback((id: string) => {
    setState((prev) => {
      const exists = prev.settings.ignoredStartupIds.includes(id);
      const ignoredStartupIds = exists
        ? prev.settings.ignoredStartupIds.filter((item) => item !== id)
        : [...prev.settings.ignoredStartupIds, id];
      return {
        ...prev,
        settings: {
          ...prev.settings,
          ignoredStartupIds,
        },
      };
    });
  }, []);

  const handleToggleIgnoreJunkCategory = useCallback((id: string) => {
    setState((prev) => {
      const exists = prev.settings.ignoredJunkCategoryIds.includes(id);
      const ignoredJunkCategoryIds = exists
        ? prev.settings.ignoredJunkCategoryIds.filter((item) => item !== id)
        : [...prev.settings.ignoredJunkCategoryIds, id];
      return {
        ...prev,
        settings: {
          ...prev.settings,
          ignoredJunkCategoryIds,
        },
        junkCategories: exists
          ? prev.junkCategories
          : prev.junkCategories.map((c) => (c.id === id ? { ...c, selected: false } : c)),
      };
    });
  }, []);

  const handleTrimMemory = useCallback(async (): Promise<{ ok: boolean; trimmedMb?: number }> => {
    const commitTrim = (verifiedMb: number | null): number => {
      let computedMb = 0;
      setState((prev) => {
        const beforeGb = prev.metrics.memoryUsedGb;
        const trimmedMb =
          verifiedMb !== null
            ? verifiedMb
            : Math.max(120, Math.round((beforeGb - Math.max(4.4, beforeGb - 1.1)) * 1024));
        computedMb = trimmedMb;
        const nextMem = Math.max(2.0, Number((beforeGb - trimmedMb / 1024).toFixed(1)));
        return {
          ...prev,
          metrics: {
            ...prev.metrics,
            memoryUsedGb: nextMem,
            memoryFreedMbSession: prev.metrics.memoryFreedMbSession + trimmedMb,
          },
          modules: prev.modules.map((m) =>
            m.id === 'ram-cache'
              ? {
                  ...m,
                  status: 'optimized',
                  lastResult:
                    trimmedMb > 0
                      ? `Released ${trimmedMb} MB standby memory`
                      : 'Working sets already optimal (0 MB released)',
                }
              : m
          ),
        };
      });
      return verifiedMb !== null ? verifiedMb : computedMb;
    };

    if (window.rjspDesktop?.system.trimMemory) {
      const res = await window.rjspDesktop.system.trimMemory();
      const trimmedMb = Math.max(0, res?.trimmedMb ?? 0);
      commitTrim(trimmedMb);
      return { ok: true, trimmedMb };
    }
    const trimmedMb = commitTrim(null);
    return { ok: true, trimmedMb };
  }, []);

  const handleEndProcess = useCallback(
    async (pid: number): Promise<{ ok: boolean; entry?: ProcessEntry; error?: string }> => {
      const currentProcesses = processesRef.current;
      const res = terminateProcessEntry(currentProcesses, pid);
      if (!res.terminated) {
        return {
          ok: false,
          error: 'Protected Windows system process cannot be terminated.',
        };
      }

      if (window.rjspDesktop?.system.killProcess) {
        const raw = await window.rjspDesktop.system.killProcess(pid);
        const act = normalizeActionResult(
          raw,
          `Unable to terminate ${res.terminated.name} (PID ${pid}). Administrator privileges may be required.`
        );
        if (!act.ok) {
          return { ok: false, error: act.error };
        }
      }

      setProcesses((prev) => terminateProcessEntry(prev, pid).processes);
      setState((prev) => {
        const freedGb = res.terminated!.memoryMb / 1024;
        const nextMem = Math.max(3.6, Number((prev.metrics.memoryUsedGb - freedGb).toFixed(1)));
        const nextCpu = Math.max(
          4,
          Number((prev.metrics.cpuUsagePercent - res.terminated!.cpuPercent * 0.6).toFixed(0))
        );
        return {
          ...prev,
          metrics: {
            ...prev.metrics,
            cpuUsagePercent: nextCpu,
            memoryUsedGb: nextMem,
            memoryFreedMbSession: prev.metrics.memoryFreedMbSession + res.terminated!.memoryMb,
          },
        };
      });

      return { ok: true, entry: res.terminated };
    },
    []
  );

  const handleChangeProcessPriority = useCallback(
    async (
      pid: number,
      priority: ProcessPriorityClass
    ): Promise<{ ok: boolean; entry?: ProcessEntry; error?: string }> => {
      const currentProcesses = processesRef.current;
      const res = setProcessPriorityEntry(currentProcesses, pid, priority);
      if (!res.updated) {
        return {
          ok: false,
          error: 'Protected Windows system process priority cannot be modified.',
        };
      }
      if (window.rjspDesktop?.system.setProcessPriority) {
        const raw = await window.rjspDesktop.system.setProcessPriority({ pid, priority });
        const act = normalizeActionResult(
          raw,
          `Unable to change priority for ${res.updated.name} (PID ${pid}). Administrator privileges may be required.`
        );
        if (!act.ok) {
          return { ok: false, error: act.error };
        }
      }
      setProcesses((prev) => setProcessPriorityEntry(prev, pid, priority).processes);
      return { ok: true, entry: res.updated };
    },
    []
  );

  const handleToggleStartupItem = useCallback((id: string) => {
    setState((prev) => {
      const target = prev.startupItems.find((item) => item.id === id);
      const updatedItems = toggleStartupItem(prev.startupItems, id);
      const toggledItem = updatedItems.find((item) => item.id === id);
      const nextBoot = calculateEstimatedBootSeconds(updatedItems);

      if (toggledItem && window.rjspDesktop?.system.toggleStartupItem) {
        void window.rjspDesktop.system.toggleStartupItem(toggledItem);
      }

      let nextBackups = prev.backups;
      if (target?.enabled && toggledItem && !toggledItem.enabled && prev.settings.backupRegistryOnChange) {
        const ts = new Date().toISOString();
        const backupEntry: BackupEntry = {
          id: `bk-st-${id}-${ts}`,
          timestamp: ts,
          kind: 'startup-backup',
          title: `Backed Up ${toggledItem.name}`,
          detail: `Saved ${toggledItem.location} state before disabling startup launch`,
          targetIds: [toggledItem.id],
          restorable: true,
          restored: false,
        };
        nextBackups = [backupEntry, ...prev.backups].slice(0, 20);
      }

      return {
        ...prev,
        startupItems: updatedItems,
        backups: nextBackups,
        metrics: {
          ...prev.metrics,
          estimatedBootSeconds: nextBoot,
        },
      };
    });
  }, []);

  const handleAutoOptimizeStartup = useCallback(() => {
    let result = { disabledCount: 0, bootSavedSeconds: 0 };
    setState((prev) => {
      const optimized = autoOptimizeStartupItems(
        prev.startupItems,
        prev.settings.ignoredStartupIds
      );
      result = {
        disabledCount: optimized.disabledCount,
        bootSavedSeconds: optimized.bootSavedSeconds,
      };
      const nextBoot = calculateEstimatedBootSeconds(optimized.items);

      if (window.rjspDesktop?.system.toggleStartupItem && optimized.disabledIds.length > 0) {
        const idSet = new Set(optimized.disabledIds);
        for (const item of optimized.items) {
          if (idSet.has(item.id)) {
            void window.rjspDesktop.system.toggleStartupItem(item);
          }
        }
      }

      let nextBackups = prev.backups;
      if (optimized.disabledCount > 0 && prev.settings.backupRegistryOnChange) {
        const ts = new Date().toISOString();
        nextBackups = [
          {
            id: `bk-startup-${ts}`,
            timestamp: ts,
            kind: 'startup-backup' as const,
            title: `Backed Up ${optimized.disabledCount} Startup Entries`,
            detail: `Saved HKCU/HKLM Run snapshot before disabling (-${optimized.bootSavedSeconds}s boot)`,
            targetIds: optimized.disabledIds,
            restorable: true,
            restored: false,
          },
          ...prev.backups,
        ].slice(0, 20);
      }

      return {
        ...prev,
        startupItems: optimized.items,
        backups: nextBackups,
        metrics: {
          ...prev.metrics,
          estimatedBootSeconds: nextBoot,
          cpuUsagePercent: Math.max(7, prev.metrics.cpuUsagePercent - optimized.disabledCount),
        },
        modules: prev.modules.map((m) =>
          m.id === 'boot-accel'
            ? {
                ...m,
                status: 'optimized',
                lastResult:
                  optimized.disabledCount > 0
                    ? `Backed up & disabled ${optimized.disabledCount} startup items (-${optimized.bootSavedSeconds}s boot)`
                    : 'Startup sequence already tuned',
              }
            : m
        ),
      };
    });
    return result;
  }, []);

  const handleToggleJunkCategory = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      junkCategories: toggleJunkCategory(prev.junkCategories, id),
    }));
  }, []);

  const handleSelectSafeJunkDefaults = useCallback(() => {
    setState((prev) => ({
      ...prev,
      junkCategories: selectSafeJunkCategories(
        prev.junkCategories,
        prev.settings.ignoredJunkCategoryIds
      ),
    }));
  }, []);

  const handleCleanSelectedJunk = useCallback(async (): Promise<JunkCleanResult> => {
    const snap = latestStateRef.current;
    const targetPaths = extractSelectedJunkPaths(snap.junkCategories);

    if (window.rjspDesktop?.system.cleanJunkCategories) {
      if (targetPaths.length === 0) {
        return {
          mode: 'native',
          cleanedBytes: 0,
          filesRemoved: 0,
          skippedLockedCount: 0,
        };
      }
      const raw = await window.rjspDesktop.system.cleanJunkCategories({
        paths: targetPaths,
        useRecycleBin: snap.settings.quarantineToRecycleBin,
        categories: snap.junkCategories,
      });
      const result: JunkCleanResult =
        typeof raw === 'boolean'
          ? {
              mode: 'native',
              cleanedBytes: 0,
              filesRemoved: 0,
              skippedLockedCount: 0,
              error: raw ? undefined : 'Failed to clean junk directories.',
            }
          : raw;

      setState((prev) => {
        const nextCategories = result.updatedCategories ?? prev.junkCategories;
        let nextBackups = prev.backups;
        if (result.cleanedBytes > 0) {
          const ts = new Date().toISOString();
          nextBackups = [
            {
              id: `bk-junk-${ts}`,
              timestamp: ts,
              kind: 'recycle-quarantine' as const,
              title: prev.settings.quarantineToRecycleBin
                ? 'Quarantined Junk to Recycle Bin'
                : 'Deleted Junk Files',
              detail: `${result.filesRemoved.toLocaleString()} files (${formatBytes(result.cleanedBytes)})${result.skippedLockedCount > 0 ? ` · ${result.skippedLockedCount} locked skipped` : ''}`,
              restorable: false,
              restored: false,
            },
            ...prev.backups,
          ].slice(0, 100);
        }

        return {
          ...prev,
          junkCategories: nextCategories,
          backups: nextBackups,
          metrics: {
            ...prev.metrics,
            totalSpaceFreedBytes: prev.metrics.totalSpaceFreedBytes + result.cleanedBytes,
          },
          modules: prev.modules.map((m) =>
            m.id === 'disk-hygiene' && result.cleanedBytes > 0
              ? {
                  ...m,
                  status: 'optimized',
                  lastResult: `Verified ${formatBytes(result.cleanedBytes)} (${result.filesRemoved.toLocaleString()} files)`,
                }
              : m
          ),
        };
      });

      return result;
    }

    await new Promise((r) => window.setTimeout(r, 180));
    let summary: JunkCleanResult = {
      mode: 'preview',
      cleanedBytes: 0,
      filesRemoved: 0,
      skippedLockedCount: 0,
    };
    setState((prev) => {
      const res = cleanSelectedJunk(prev.junkCategories);
      summary = {
        mode: 'preview',
        cleanedBytes: res.cleanedBytes,
        filesRemoved: res.filesRemoved,
        skippedLockedCount: 0,
      };

      let nextBackups = prev.backups;
      if (res.cleanedBytes > 0 && prev.settings.quarantineToRecycleBin) {
        const ts = new Date().toISOString();
        nextBackups = [
          {
            id: `bk-junk-${ts}`,
            timestamp: ts,
            kind: 'recycle-quarantine' as const,
            title: 'Quarantined Junk to Recycle Bin',
            detail: `${res.filesRemoved.toLocaleString()} temporary files (${formatBytes(res.cleanedBytes)}) sent to Recycle Bin`,
            restorable: false,
            restored: false,
          },
          ...prev.backups,
        ].slice(0, 100);
      }

      return {
        ...prev,
        junkCategories: res.categories,
        backups: nextBackups,
        metrics: {
          ...prev.metrics,
          totalSpaceFreedBytes: prev.metrics.totalSpaceFreedBytes + res.cleanedBytes,
        },
        modules: prev.modules.map((m) =>
          m.id === 'disk-hygiene' && res.cleanedBytes > 0
            ? {
                ...m,
                status: 'optimized',
                lastResult: `${prev.settings.quarantineToRecycleBin ? 'Quarantined' : 'Cleaned'} ${formatBytes(res.cleanedBytes)} (${res.filesRemoved.toLocaleString()} files)`,
              }
            : m
        ),
      };
    });
    return summary;
  }, []);

  const handleRescanJunk = useCallback(async (): Promise<void> => {
    if (window.rjspDesktop?.system.rescanJunk) {
      const liveJunk = await window.rjspDesktop.system.rescanJunk();
      if (liveJunk && liveJunk.length > 0) {
        setState((prev) => ({ ...prev, junkCategories: liveJunk }));
        return;
      }
    }
    setState((prev) => ({
      ...prev,
      junkCategories: rescanJunkCategories(prev.junkCategories),
    }));
  }, []);

  // --- Windows Registry Cleaner Handlers (real verification, never faked) ---
  const handleToggleRegistryIssue = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      registryIssues: toggleRegistryIssueSelection(prev.registryIssues, id),
    }));
  }, []);

  const handleSelectSafeRegistryIssues = useCallback(() => {
    setState((prev) => ({
      ...prev,
      registryIssues: selectSafeRegistryIssues(prev.registryIssues),
    }));
  }, []);

  const handleSelectAllRegistryIssues = useCallback((selected: boolean) => {
    setState((prev) => ({
      ...prev,
      registryIssues: selectAllRegistryIssues(prev.registryIssues, selected),
    }));
  }, []);

  const handleScanRegistryIssues = useCallback(async (): Promise<number> => {
    const ignored = latestStateRef.current.settings.ignoredRegistryKeys;
    if (window.rjspDesktop?.system.scanRegistryIssues) {
      const liveIssues = await window.rjspDesktop.system.scanRegistryIssues();
      if (Array.isArray(liveIssues)) {
        const filtered = filterIgnoredRegistryIssues(liveIssues, ignored);
        setState((prev) => ({ ...prev, registryIssues: filtered }));
        return filtered.length;
      }
      return latestStateRef.current.registryIssues.length;
    }
    await new Promise((r) => window.setTimeout(r, 220));
    const sample = filterIgnoredRegistryIssues(createInitialRegistryIssues(), ignored);
    setState((prev) => ({ ...prev, registryIssues: sample }));
    return sample.length;
  }, []);

  const handleIgnoreRegistryIssue = useCallback((issue: RegistryIssue) => {
    const sig = getRegistryIgnoreSignature(issue);
    setState((prev) => {
      const alreadyIgnored = prev.settings.ignoredRegistryKeys.some(
        (k) => k.toLowerCase() === sig.toLowerCase()
      );
      const ignoredRegistryKeys = alreadyIgnored
        ? prev.settings.ignoredRegistryKeys
        : [...prev.settings.ignoredRegistryKeys, sig];
      return {
        ...prev,
        settings: {
          ...prev.settings,
          ignoredRegistryKeys,
        },
        registryIssues: filterIgnoredRegistryIssues(prev.registryIssues, ignoredRegistryKeys),
      };
    });
  }, []);

  const handleUnignoreRegistryKey = useCallback((signature: string) => {
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        ignoredRegistryKeys: prev.settings.ignoredRegistryKeys.filter(
          (k) => k.toLowerCase() !== signature.toLowerCase()
        ),
      },
    }));
  }, []);

  const handleClearIgnoredRegistryKeys = useCallback(() => {
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        ignoredRegistryKeys: [],
      },
    }));
  }, []);

  const handleUndoLastRegistryClean = useCallback(
    async (backupId: string): Promise<boolean> => {
      const target = latestStateRef.current.backups.find((b) => b.id === backupId);
      if (!target || !target.restorable || target.restored) return false;
      if (target.backupPath && window.rjspDesktop?.system.restoreBackup) {
        const ok = await window.rjspDesktop.system.restoreBackup(target.backupPath);
        if (!ok) return false;
      }
      setState((prev) => restoreSafetyBackup(prev, backupId));
      await handleScanRegistryIssues();
      return true;
    },
    [handleScanRegistryIssues]
  );

  const handleCleanRegistryIssues = useCallback(async (): Promise<RegistryCleanResult> => {
    const selectedIssues = state.registryIssues.filter((i) => i.selected);
    if (selectedIssues.length === 0) {
      return {
        mode: isNativeElectron() ? 'native' : 'preview',
        cleanedIds: [],
        failed: [],
        verifiedAt: new Date().toISOString(),
      };
    }

    if (window.rjspDesktop?.system.cleanRegistryIssues) {
      const result = await window.rjspDesktop.system.cleanRegistryIssues({
        issues: selectedIssues,
        backupRegistry: state.settings.backupRegistryOnChange,
      });

      setState((prev) => {
        const nextIssues = applyRegistryCleanResult(
          prev.registryIssues,
          result.cleanedIds,
          result.failed
        );
        const ts = result.verifiedAt || new Date().toISOString();
        const backupEntry: BackupEntry = {
          id: `bk-regclean-${ts}`,
          timestamp: ts,
          kind: 'registry-clean',
          title: `Cleaned ${result.cleanedIds.length} Windows Registry Entry/Entries`,
          detail:
            result.failed.length > 0
              ? `Verified ${result.cleanedIds.length} removed · ${result.failed.length} failed (elevation/permission error)${result.backupPath ? ` · Backup: ${result.backupPath}` : ''}`
              : `Verified ${result.cleanedIds.length} removed from HKCU/HKLM${result.backupPath ? ` · Backup: ${result.backupPath}` : ''}`,
          backupPath: result.backupPath,
          restorable: Boolean(result.backupPath),
          restored: false,
        };
        return {
          ...prev,
          registryIssues: nextIssues,
          backups:
            result.cleanedIds.length > 0 || result.backupPath
              ? [backupEntry, ...prev.backups].slice(0, 100)
              : prev.backups,
        };
      });

      return result;
    }

    // Browser preview mode: clearly marked as preview-only (never fakes native Windows cleaning)
    await new Promise((r) => window.setTimeout(r, 260));
    const verifiedAt = new Date().toISOString();
    const cleanedIds = selectedIssues.map((i) => i.id);
    setState((prev) => {
      const nextIssues = applyRegistryCleanResult(prev.registryIssues, cleanedIds, []);
      const backupEntry: BackupEntry = {
        id: `bk-regclean-prev-${verifiedAt}`,
        timestamp: verifiedAt,
        kind: 'registry-clean',
        title: `[Preview] Cleared ${cleanedIds.length} Sample Registry Entry/Entries`,
        detail: 'Browser preview simulation only (no live Windows Registry modified).',
        restorable: false,
        restored: false,
      };
      return {
        ...prev,
        registryIssues: nextIssues,
        backups: [backupEntry, ...prev.backups].slice(0, 100),
      };
    });
    return {
      mode: 'preview',
      cleanedIds,
      failed: [],
      verifiedAt,
    };
  }, [state.registryIssues, state.settings.backupRegistryOnChange]);

  const handleToggleScanFolder = useCallback((folder: string) => {
    setState((prev) => {
      const exists = prev.settings.duplicateScanFolders.includes(folder);
      const nextFolders = exists
        ? prev.settings.duplicateScanFolders.filter((f) => f !== folder)
        : [...prev.settings.duplicateScanFolders, folder];
      return {
        ...prev,
        settings: {
          ...prev.settings,
          duplicateScanFolders: nextFolders.length > 0 ? nextFolders : [folder],
        },
      };
    });
  }, []);

  const handleScanLargeAndDuplicates = useCallback(() => {
    if (window.rjspDesktop?.system.scanLargeAndDuplicates) {
      void window.rjspDesktop.system
        .scanLargeAndDuplicates(state.settings.duplicateScanFolders)
        .then((liveFiles) => {
          if (Array.isArray(liveFiles)) {
            setState((prev) => ({ ...prev, scannedFiles: liveFiles }));
          }
        });
    } else {
      setState((prev) => ({
        ...prev,
        scannedFiles:
          prev.scannedFiles.length > 0
            ? prev.scannedFiles
            : createInitialToolboxState().scannedFiles.filter((f) =>
                prev.settings.duplicateScanFolders.includes(f.directory)
              ),
      }));
    }
  }, [state.settings.duplicateScanFolders]);

  const handleQuarantineScannedFile = useCallback((fileId: string): ScannedFileItem | null => {
    const snap = latestStateRef.current;
    const previewRes = quarantineScannedFile(snap.scannedFiles, fileId);
    if (!previewRes.quarantined) return null;
    const target = previewRes.quarantined;

    const commitFileRemoval = () => {
      setState((prev) => {
        const res = quarantineScannedFile(prev.scannedFiles, fileId);
        if (!res.quarantined) return prev;
        const ts = new Date().toISOString();
        const backupEntry: BackupEntry = {
          id: `bk-sf-${fileId}-${ts}`,
          timestamp: ts,
          kind: 'recycle-quarantine',
          title: `Quarantined ${res.quarantined.name}`,
          detail: `Moved ${formatBytes(res.quarantined.sizeBytes)} (${res.quarantined.kind}) from ${res.quarantined.directory}`,
          restorable: false,
          restored: false,
        };
        return {
          ...prev,
          scannedFiles: res.files,
          backups: [backupEntry, ...prev.backups].slice(0, 20),
          metrics: {
            ...prev.metrics,
            totalSpaceFreedBytes: prev.metrics.totalSpaceFreedBytes + res.quarantined.sizeBytes,
          },
        };
      });
    };

    if (window.rjspDesktop?.system.quarantineFilePaths) {
      void window.rjspDesktop.system
        .quarantineFilePaths({
          paths: [target.fullPath],
          useRecycleBin: snap.settings.quarantineToRecycleBin,
        })
        .then((raw) => {
          if (normalizeActionResult(raw).ok) {
            commitFileRemoval();
          }
        });
      return target;
    }

    commitFileRemoval();
    return target;
  }, []);

  const handleQuarantineAllDuplicates = useCallback(() => {
    const snap = latestStateRef.current;
    const previewRes = quarantineDuplicateScannedFiles(snap.scannedFiles);
    if (previewRes.removedCount === 0) {
      return { removedCount: 0, freedBytes: 0 };
    }

    const commitDupRemoval = () => {
      setState((prev) => {
        const res = quarantineDuplicateScannedFiles(prev.scannedFiles);
        if (res.removedCount === 0) return prev;
        const ts = new Date().toISOString();
        const backupEntry: BackupEntry = {
          id: `bk-dup-batch-${ts}`,
          timestamp: ts,
          kind: 'recycle-quarantine',
          title: `Quarantined ${res.removedCount} Duplicate Files`,
          detail: `Moved ${formatBytes(res.freedBytes)} of SHA-256 duplicates to Recycle Bin`,
          restorable: false,
          restored: false,
        };
        return {
          ...prev,
          scannedFiles: res.files,
          backups: [backupEntry, ...prev.backups].slice(0, 20),
          metrics: {
            ...prev.metrics,
            totalSpaceFreedBytes: prev.metrics.totalSpaceFreedBytes + res.freedBytes,
          },
        };
      });
    };

    if (window.rjspDesktop?.system.quarantineFilePaths) {
      void window.rjspDesktop.system
        .quarantineFilePaths({
          paths: previewRes.removedPaths,
          useRecycleBin: snap.settings.quarantineToRecycleBin,
        })
        .then((raw) => {
          if (normalizeActionResult(raw).ok) {
            commitDupRemoval();
          }
        });
      return { removedCount: previewRes.removedCount, freedBytes: previewRes.freedBytes };
    }

    commitDupRemoval();
    return { removedCount: previewRes.removedCount, freedBytes: previewRes.freedBytes };
  }, []);

  const handleSwitchPowerPlan = useCallback(async (planId: PowerPlanId): Promise<boolean> => {
    const target = latestStateRef.current.powerPlans.find((p) => p.id === planId);
    let ok = true;
    if (target && window.rjspDesktop?.system.switchPowerPlan) {
      ok = await window.rjspDesktop.system.switchPowerPlan({ planId, guid: target.guid });
    }
    if (!ok) return false;
    setState((prev) => {
      const nextPlans = switchPowerPlan(prev.powerPlans, planId);
      const ts = new Date().toISOString();
      const backupEntry: BackupEntry = {
        id: `bk-pwr-${planId}-${ts}`,
        timestamp: ts,
        kind: 'power-plan',
        title: `Activated Power Plan: ${target?.name ?? planId}`,
        detail: 'Updated active Windows powercfg scheme for workload responsiveness',
        restorable: false,
        restored: false,
      };
      return {
        ...prev,
        powerPlans: nextPlans,
        backups: [backupEntry, ...prev.backups].slice(0, 100),
      };
    });
    return true;
  }, []);

  const handleTogglePrivacyTweak = useCallback(
    async (tweakId: string): Promise<PrivacyTweakApplyResult | void> => {
      const snap = latestStateRef.current;
      const target = snap.privacyTweaks.find((t) => t.id === tweakId);
      if (!target) return;
      const desiredEnabled = !target.enabled;

      if (window.rjspDesktop?.system.applyPrivacyTweak) {
        const raw = await window.rjspDesktop.system.applyPrivacyTweak({
          tweakId,
          enabled: desiredEnabled,
        });
        const res: PrivacyTweakApplyResult =
          typeof raw === 'boolean'
            ? {
                ok: raw,
                tweakId,
                verifiedEnabled: raw ? desiredEnabled : target.enabled,
              }
            : raw;

        setState((prev) => {
          const nextTweaks = prev.privacyTweaks.map((t) =>
            t.id === tweakId ? { ...t, enabled: res.verifiedEnabled } : t
          );
          let nextBackups = prev.backups;
          if (
            res.ok &&
            !target.enabled &&
            res.verifiedEnabled &&
            prev.settings.backupRegistryOnChange
          ) {
            const ts = new Date().toISOString();
            nextBackups = [
              {
                id: `bk-tw-${tweakId}-${ts}`,
                timestamp: ts,
                kind: 'privacy-tweak-backup' as const,
                title: `Backed Up Privacy Tweak: ${target.name}`,
                detail: `Saved ${target.registryOrService} prior to applying optimization`,
                targetIds: [tweakId],
                restorable: true,
                restored: false,
              },
              ...prev.backups,
            ].slice(0, 100);
          }
          return {
            ...prev,
            privacyTweaks: nextTweaks,
            backups: nextBackups,
          };
        });

        return res;
      }

      setState((prev) => {
        const cur = prev.privacyTweaks.find((t) => t.id === tweakId);
        const nextTweaks = togglePrivacyTweak(prev.privacyTweaks, tweakId);
        const updated = nextTweaks.find((t) => t.id === tweakId);
        let nextBackups = prev.backups;
        if (cur && !cur.enabled && updated?.enabled && prev.settings.backupRegistryOnChange) {
          const ts = new Date().toISOString();
          nextBackups = [
            {
              id: `bk-tw-${tweakId}-${ts}`,
              timestamp: ts,
              kind: 'privacy-tweak-backup' as const,
              title: `Backed Up Privacy Tweak: ${updated.name}`,
              detail: `Saved ${updated.registryOrService} prior to applying optimization`,
              targetIds: [tweakId],
              restorable: true,
              restored: false,
            },
            ...prev.backups,
          ].slice(0, 100);
        }
        return {
          ...prev,
          privacyTweaks: nextTweaks,
          backups: nextBackups,
        };
      });

      return { ok: true, tweakId, verifiedEnabled: desiredEnabled };
    },
    []
  );

  const handleOptimizeRecommendedTweaks = useCallback(async () => {
    const snap = latestStateRef.current;
    const candidates = snap.privacyTweaks.filter((t) => !t.enabled && t.recommended);
    if (candidates.length === 0) {
      return { appliedCount: 0, failedCount: 0 };
    }

    if (window.rjspDesktop?.system.applyPrivacyTweak) {
      const verifiedIds: string[] = [];
      let failedCount = 0;
      let lastError: string | undefined;
      const verifiedMap = new Map<string, boolean>();

      for (const tw of candidates) {
        const raw = await window.rjspDesktop.system.applyPrivacyTweak({
          tweakId: tw.id,
          enabled: true,
        });
        const res: PrivacyTweakApplyResult =
          typeof raw === 'boolean'
            ? { ok: raw, tweakId: tw.id, verifiedEnabled: raw }
            : raw;
        verifiedMap.set(tw.id, res.verifiedEnabled);
        if (res.ok && res.verifiedEnabled) {
          verifiedIds.push(tw.id);
        } else {
          failedCount += 1;
          lastError = res.error ?? lastError;
        }
      }

      setState((prev) => {
        const nextTweaks = prev.privacyTweaks.map((t) =>
          verifiedMap.has(t.id) ? { ...t, enabled: Boolean(verifiedMap.get(t.id)) } : t
        );
        let nextBackups = prev.backups;
        if (verifiedIds.length > 0 && prev.settings.backupRegistryOnChange) {
          const ts = new Date().toISOString();
          nextBackups = [
            {
              id: `bk-tw-batch-${ts}`,
              timestamp: ts,
              kind: 'privacy-tweak-backup' as const,
              title: `Applied ${verifiedIds.length} Privacy & Service Tweaks`,
              detail: 'Saved verified registry & service state snapshots for one-click rollback',
              targetIds: verifiedIds,
              restorable: true,
              restored: false,
            },
            ...prev.backups,
          ].slice(0, 100);
        }
        return {
          ...prev,
          privacyTweaks: nextTweaks,
          backups: nextBackups,
        };
      });

      return { appliedCount: verifiedIds.length, failedCount, error: lastError };
    }

    let appliedCount = 0;
    setState((prev) => {
      const res = optimizeRecommendedPrivacyTweaks(prev.privacyTweaks);
      appliedCount = res.appliedIds.length;
      if (appliedCount === 0) return prev;
      let nextBackups = prev.backups;
      if (prev.settings.backupRegistryOnChange) {
        const ts = new Date().toISOString();
        nextBackups = [
          {
            id: `bk-tw-batch-${ts}`,
            timestamp: ts,
            kind: 'privacy-tweak-backup' as const,
            title: `Applied ${appliedCount} Privacy & Service Tweaks`,
            detail: 'Saved registry & service state snapshots for one-click rollback',
            targetIds: res.appliedIds,
            restorable: true,
            restored: false,
          },
          ...prev.backups,
        ].slice(0, 100);
      }
      return {
        ...prev,
        privacyTweaks: res.tweaks,
        backups: nextBackups,
      };
    });
    return { appliedCount, failedCount: 0 };
  }, []);

  const handleRemoveAppxPackage = useCallback((appxId: string): AppxPackageItem | null => {
    const snap = latestStateRef.current;
    const previewRes = removeAppxPackageEntry(snap.appxPackages, appxId);
    if (!previewRes.removed) return null;
    const targetPkg = previewRes.removed;

    const commitAppxRemoval = () => {
      setState((prev) => {
        const res = removeAppxPackageEntry(prev.appxPackages, appxId);
        if (!res.removed) return prev;
        const ts = new Date().toISOString();
        const backupEntry: BackupEntry = {
          id: `bk-appx-${appxId}-${ts}`,
          timestamp: ts,
          kind: 'appx-remove',
          title: `Removed Appx Package: ${res.removed.name}`,
          detail: `Uninstalled ${res.removed.packageFullName} (${formatBytes(res.removed.sizeBytes)})`,
          restorable: false,
          restored: false,
        };
        return {
          ...prev,
          appxPackages: res.packages,
          backups: [backupEntry, ...prev.backups].slice(0, 20),
          metrics: {
            ...prev.metrics,
            totalSpaceFreedBytes: prev.metrics.totalSpaceFreedBytes + res.removed.sizeBytes,
            uninstalledAppsCount: prev.metrics.uninstalledAppsCount + 1,
          },
        };
      });
    };

    if (window.rjspDesktop?.system.removeAppxPackage) {
      void window.rjspDesktop.system
        .removeAppxPackage(targetPkg.packageFullName)
        .then((raw) => {
          if (normalizeActionResult(raw).ok) {
            commitAppxRemoval();
            wingetNeedsRefreshRef.current = true;
            void handleRefreshInstalledSoftware();
          }
        });
      return targetPkg;
    }

    commitAppxRemoval();
    return targetPkg;
  }, [handleRefreshInstalledSoftware]);

  const handleExportAuditReport = useCallback(
    (format: 'json' | 'txt') => {
      const report = buildAuditReportData(state, processes, isNativeElectron());
      const stamp = report.generatedAt.slice(0, 10);
      if (format === 'json') {
        triggerTextFileDownload(
          `RJSP-Toolbox-Audit-Report-${stamp}.json`,
          JSON.stringify(report, null, 2),
          'application/json'
        );
      } else {
        triggerTextFileDownload(
          `RJSP-Toolbox-Audit-Report-${stamp}.txt`,
          formatAuditReportText(report),
          'text/plain;charset=utf-8'
        );
      }
    },
    [state, processes]
  );

  const handleInspectProgramLeftovers = useCallback(async (programId: string): Promise<void> => {
    const target = latestStateRef.current.programs.find((p) => p.id === programId);
    if (!target || !window.rjspDesktop?.system.scanProgramLeftovers) return;
    const leftovers = await window.rjspDesktop.system.scanProgramLeftovers(target);
    if (!Array.isArray(leftovers)) return;
    setState((prev) => ({
      ...prev,
      programs: prev.programs.map((p) => (p.id === programId ? { ...p, leftovers } : p)),
    }));
  }, []);

  const handleUninstallProgram = useCallback(
    async (programId: string): Promise<UninstallResult | null> => {
      const snap = latestStateRef.current;
      const target = snap.programs.find((p) => p.id === programId);
      if (!target) return null;

      const createRestorePoint = snap.settings.createRestorePointOnUninstall;
      const backupRegistry = snap.settings.backupRegistryOnChange;
      const purgeLeftovers = snap.settings.deepLeftoverPurge;

      if (window.rjspDesktop?.system.uninstallProgram) {
        const raw = await window.rjspDesktop.system.uninstallProgram({
          program: target,
          createRestorePoint,
          backupRegistry,
          purgeLeftovers,
          quarantineToRecycleBin: snap.settings.quarantineToRecycleBin,
        });

        let verifiedResult: UninstallResult;
        if (typeof raw === 'boolean') {
          if (!raw) {
            return {
              ok: false,
              programName: target.name,
              purgedLeftovers: 0,
              reclaimedBytes: 0,
              restorePointCreated: false,
              registryBackupCreated: false,
              error: `Failed to uninstall ${target.name}. Try running as Administrator.`,
            };
          }
          const sim = removeProgramAndLeftovers(snap.programs, programId, purgeLeftovers, {
            restorePointCreated: createRestorePoint,
            registryBackupCreated: backupRegistry,
          });
          verifiedResult = sim.result ?? {
            ok: true,
            programName: target.name,
            purgedLeftovers: 0,
            reclaimedBytes: target.sizeBytes,
            restorePointCreated: createRestorePoint,
            registryBackupCreated: backupRegistry,
          };
        } else {
          if (raw.ok === false) {
            return raw;
          }
          verifiedResult = { ...raw, ok: true };
        }

        setState((prev) => {
          const ts = new Date().toISOString();
          const addedBackups: BackupEntry[] = [];
          if (verifiedResult.registryBackupCreated) {
            addedBackups.push({
              id: `bk-reg-${programId}-${ts}`,
              timestamp: ts,
              kind: 'registry-backup',
              title: `Backed Up ${verifiedResult.programName} Registry Keys`,
              detail: 'Exported .reg rollback snapshot prior to leftover purge',
              restorable: false,
              restored: false,
            });
          }
          if (verifiedResult.restorePointCreated) {
            addedBackups.push({
              id: `bk-rp-${programId}-${ts}`,
              timestamp: ts,
              kind: 'restore-point',
              title: `Windows Restore Point (${verifiedResult.programName})`,
              detail: 'Created pre-uninstall system checkpoint prior to removal',
              restorable: false,
              restored: false,
            });
          }
          return {
            ...prev,
            programs: prev.programs.filter((p) => p.id !== programId),
            backups: [...addedBackups, ...prev.backups].slice(0, 20),
            metrics: {
              ...prev.metrics,
              totalSpaceFreedBytes:
                prev.metrics.totalSpaceFreedBytes + verifiedResult.reclaimedBytes,
              uninstalledAppsCount: prev.metrics.uninstalledAppsCount + 1,
              purgedLeftoversCount:
                prev.metrics.purgedLeftoversCount + verifiedResult.purgedLeftovers,
            },
          };
        });

        wingetNeedsRefreshRef.current = true;
        void handleRefreshInstalledSoftware();

        return verifiedResult;
      }

      let previewSummary: UninstallResult | null = null;
      setState((prev) => {
        const { programs, result } = removeProgramAndLeftovers(
          prev.programs,
          programId,
          prev.settings.deepLeftoverPurge,
          {
            restorePointCreated: prev.settings.createRestorePointOnUninstall,
            registryBackupCreated: prev.settings.backupRegistryOnChange,
          }
        );
        previewSummary = result;
        if (!result) return prev;

        const ts = new Date().toISOString();
        const addedBackups: BackupEntry[] = [];
        if (result.registryBackupCreated) {
          addedBackups.push({
            id: `bk-reg-${programId}-${ts}`,
            timestamp: ts,
            kind: 'registry-backup',
            title: `Backed Up ${result.programName} Registry Keys`,
            detail: 'Exported .reg rollback snapshot prior to silent leftover purge',
            restorable: true,
            restored: false,
          });
        }
        if (result.restorePointCreated) {
          addedBackups.push({
            id: `bk-rp-${programId}-${ts}`,
            timestamp: ts,
            kind: 'restore-point',
            title: `Windows Restore Point (${result.programName})`,
            detail: 'Created pre-uninstall system checkpoint prior to silent removal',
            restorable: false,
            restored: false,
          });
        }

        return {
          ...prev,
          programs,
          backups: [...addedBackups, ...prev.backups].slice(0, 20),
          metrics: {
            ...prev.metrics,
            totalSpaceFreedBytes: prev.metrics.totalSpaceFreedBytes + result.reclaimedBytes,
            uninstalledAppsCount: prev.metrics.uninstalledAppsCount + 1,
            purgedLeftoversCount: prev.metrics.purgedLeftoversCount + result.purgedLeftovers,
          },
        };
      });
      return previewSummary;
    },
    [handleRefreshInstalledSoftware]
  );

  const handleRestoreBackup = useCallback(
    (backupId: string) => {
      const target = state.backups.find((b) => b.id === backupId);
      if (!target || !target.restorable || target.restored) return;

      if (target.backupPath && window.rjspDesktop?.system.restoreBackup) {
        void window.rjspDesktop.system.restoreBackup(target.backupPath);
      }

      if (
        target.kind === 'startup-backup' &&
        target.targetIds &&
        window.rjspDesktop?.system.toggleStartupItem
      ) {
        const idSet = new Set(target.targetIds);
        for (const item of state.startupItems) {
          if (idSet.has(item.id)) {
            void window.rjspDesktop.system.toggleStartupItem({ ...item, enabled: true });
          }
        }
      }

      if (
        target.kind === 'privacy-tweak-backup' &&
        target.targetIds &&
        window.rjspDesktop?.system.applyPrivacyTweak
      ) {
        for (const tweakId of target.targetIds) {
          void window.rjspDesktop.system.applyPrivacyTweak({ tweakId, enabled: false });
        }
      }

      setState((prev) => restoreSafetyBackup(prev, backupId));
    },
    [state.backups, state.startupItems]
  );

  const handleUpdateSettings = useCallback((partial: Partial<AppSettings>) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...partial },
    }));
  }, []);

  const handleResetWorkspace = useCallback(() => {
    const fresh = createInitialToolboxState();
    setProcesses(createInitialProcesses());
    setDismissedAlertIds([]);
    setState((prev) => ({
      ...fresh,
      settings: prev.settings,
    }));
    setLastOptSummary(null);
  }, []);

  const handleMinimize = useCallback(() => {
    if (isNativeElectron()) {
      void minimizeAppWindow();
    } else {
      setIsTrayWeb(state.settings.minimizeToTray);
      setIsMinimizedWeb(true);
    }
  }, [state.settings.minimizeToTray]);

  const handleToggleMaximize = useCallback(() => {
    if (isNativeElectron()) {
      void toggleMaximizeAppWindow().then((max) => {
        if (typeof max === 'boolean') setIsMaximized(max);
      });
    } else {
      setIsMaximized((prev) => !prev);
    }
  }, []);

  const handleClose = useCallback(() => {
    if (isNativeElectron()) {
      void closeAppWindow();
    } else if (state.settings.minimizeToTray) {
      setIsTrayWeb(true);
      setIsMinimizedWeb(true);
    } else {
      setIsClosedWeb(true);
    }
  }, [state.settings.minimizeToTray]);

  const handleRelaunchAsAdmin = useCallback(() => {
    if (window.rjspDesktop?.system.relaunchAsAdmin) {
      void window.rjspDesktop.system.relaunchAsAdmin();
    }
  }, []);

  // --- Dry-Run Diff Preview Helpers ---
  const openDryRunModal = useCallback(
    (title: string, subtitle: string, diffs: DryRunDiffItem[], onConfirm: () => void) => {
      setDryRunModal({ open: true, title, subtitle, diffs, onConfirm });
    },
    []
  );

  const handlePreviewFullOptimizeDiff = useCallback(() => {
    const diffs = buildChecklistDryRunDiffs(state, {
      cleanJunk: true,
      optimizeStartup: true,
      trimMemory: true,
      hardenPrivacy: true,
      flushDns: true,
    });
    openDryRunModal(
      'Full Auto-Optimize Dry-Run Diff',
      'Inspect every file quarantine, startup Run key, registry tweak, and memory action before applying.',
      diffs,
      handleRunFullOptimize
    );
  }, [state, openDryRunModal, handleRunFullOptimize]);

  const handlePreviewChecklistDiff = useCallback(
    (options: OptimizationChecklistOptions) => {
      const diffs = buildChecklistDryRunDiffs(state, options);
      openDryRunModal(
        'Selected Optimization Dry-Run Diff',
        'Review the exact registry, startup, and file changes for your selected checklist steps.',
        diffs,
        () => handleApplyChecklistOptimize(options)
      );
    },
    [state, openDryRunModal, handleApplyChecklistOptimize]
  );

  const handlePreviewPresetDiff = useCallback(
    (presetId: OptimizationPresetId) => {
      const preset = OPTIMIZATION_PRESETS.find((p) => p.id === presetId) ?? OPTIMIZATION_PRESETS[0];
      const diffs = buildPresetDryRunDiffs(state, preset);
      openDryRunModal(
        `Preset Dry-Run: ${preset.name}`,
        preset.description,
        diffs,
        () => handleApplyPreset(presetId)
      );
    },
    [state, openDryRunModal, handleApplyPreset]
  );

  // --- Windows Services & Scheduled Tasks Handlers ---
  const handleToggleServiceStatus = useCallback(async (serviceId: string): Promise<ActionResult> => {
    const target = latestStateRef.current.services.find((s) => s.id === serviceId);
    if (!target || !target.safeToDisable) {
      return { ok: false, error: 'Protected Windows core service cannot be toggled.' };
    }
    const nextStatus = target.status === 'Running' ? 'Stopped' : 'Running';
    if (window.rjspDesktop?.system.setServiceState) {
      const raw = await window.rjspDesktop.system.setServiceState({
        name: target.name,
        status: nextStatus,
      });
      const res = normalizeActionResult(
        raw,
        `Could not change state of ${target.displayName}. Administrator privileges may be required.`
      );
      if (!res.ok) return res;
    }
    setState((prev) => ({
      ...prev,
      services: toggleWindowsServiceStatus(prev.services, serviceId),
    }));
    return {
      ok: true,
      output: `${target.displayName} is now ${nextStatus}.`,
    };
  }, []);

  const handleChangeServiceStartup = useCallback(
    async (serviceId: string, startupType: ServiceStartupType): Promise<ActionResult> => {
      const target = latestStateRef.current.services.find((s) => s.id === serviceId);
      if (!target || !target.safeToDisable) {
        return { ok: false, error: 'Protected Windows core service startup type cannot be modified.' };
      }
      if (window.rjspDesktop?.system.setServiceState) {
        const raw = await window.rjspDesktop.system.setServiceState({
          name: target.name,
          startupType,
        });
        const res = normalizeActionResult(
          raw,
          `Could not update startup policy for ${target.displayName}. Administrator privileges may be required.`
        );
        if (!res.ok) return res;
      }
      setState((prev) => {
        const ts = new Date().toISOString();
        const backup: BackupEntry = {
          id: `bk-svc-${serviceId}-${ts}`,
          timestamp: ts,
          kind: 'service-backup',
          title: `Updated Service: ${target.displayName}`,
          detail: `Changed startup type from ${target.startupType} to ${startupType}`,
          targetIds: [serviceId],
          restorable: true,
          restored: false,
        };
        return {
          ...prev,
          services: setWindowsServiceStartupType(prev.services, serviceId, startupType),
          backups: [backup, ...prev.backups].slice(0, 100),
        };
      });
      return {
        ok: true,
        output: `Set ${target.displayName} startup type to ${startupType}.`,
      };
    },
    []
  );

  const handleTuneRecommendedServices = useCallback(async (): Promise<ActionResult> => {
    const snap = latestStateRef.current;
    const res = optimizeRecommendedServices(snap.services);
    if (res.changedIds.length === 0) {
      return { ok: true, output: 'All recommended background services are already tuned.' };
    }

    let succeededIds = [...res.changedIds];
    let failedCount = 0;
    let firstError: string | undefined;

    if (window.rjspDesktop?.system.setServiceState) {
      succeededIds = [];
      for (const svc of res.services) {
        if (!res.changedIds.includes(svc.id)) continue;
        const raw = await window.rjspDesktop.system.setServiceState({
          name: svc.name,
          status: svc.status,
          startupType: svc.startupType,
        });
        const act = normalizeActionResult(
          raw,
          `Could not tune ${svc.displayName}. Administrator privileges may be required.`
        );
        if (act.ok) {
          succeededIds.push(svc.id);
        } else {
          failedCount += 1;
          firstError = firstError ?? act.error;
        }
      }
      if (succeededIds.length === 0) {
        return {
          ok: false,
          error:
            firstError ||
            'Could not update Windows services. Try Relaunch as Admin in the titlebar.',
        };
      }
    }

    const succeededSet = new Set(succeededIds);
    setState((prev) => {
      const nextServices = prev.services.map((orig) => {
        if (!succeededSet.has(orig.id)) return orig;
        const tuned = res.services.find((s) => s.id === orig.id);
        return tuned ?? orig;
      });
      const ramSavedMb = prev.services
        .filter((s) => succeededSet.has(s.id) && s.status === 'Running')
        .reduce((sum, s) => sum + s.ramMb, 0);
      const ts = new Date().toISOString();
      const backup: BackupEntry = {
        id: `bk-svc-batch-${ts}`,
        timestamp: ts,
        kind: 'service-backup',
        title: `Tuned ${succeededIds.length} Windows Services`,
        detail: `Applied safe Manual/Disabled startup policies (~${ramSavedMb} MB RAM saved)`,
        targetIds: succeededIds,
        restorable: true,
        restored: false,
      };
      return appendHealthSnapshot(
        {
          ...prev,
          services: nextServices,
          backups: [backup, ...prev.backups].slice(0, 100),
          metrics: {
            ...prev.metrics,
            memoryFreedMbSession: prev.metrics.memoryFreedMbSession + ramSavedMb,
          },
        },
        ts,
        'Services Tuned'
      );
    });

    if (failedCount > 0) {
      return {
        ok: true,
        output: `Verified ${succeededIds.length} service(s) tuned; ${failedCount} blocked by permissions (${firstError ?? 'try Relaunch as Admin'}).`,
      };
    }
    return {
      ok: true,
      output: `Verified ${succeededIds.length} background service(s) tuned and saved to rollback history.`,
    };
  }, []);

  const handlePreviewTuneServicesDiff = useCallback(() => {
    const diffs = buildServicesDryRunDiffs(state.services);
    openDryRunModal(
      'Windows Services Optimization Dry-Run',
      'Preview Service Control Manager (SCM) startup changes before tuning non-essential background services.',
      diffs,
      () => {
        void handleTuneRecommendedServices();
      }
    );
  }, [state.services, openDryRunModal, handleTuneRecommendedServices]);

  const handleToggleScheduledTask = useCallback(async (taskId: string): Promise<ActionResult> => {
    const target = latestStateRef.current.scheduledTasks.find((t) => t.id === taskId);
    if (!target || !target.safeToDisable) {
      return { ok: false, error: 'Protected Windows scheduled task cannot be toggled.' };
    }
    const nextEnabled = target.state === 'Disabled';
    if (window.rjspDesktop?.system.setScheduledTaskState) {
      const raw = await window.rjspDesktop.system.setScheduledTaskState({
        taskPath: target.taskPath,
        enabled: nextEnabled,
      });
      const res = normalizeActionResult(
        raw,
        `Could not update scheduled task "${target.name}". Administrator privileges may be required.`
      );
      if (!res.ok) return res;
    }
    setState((prev) => ({
      ...prev,
      scheduledTasks: toggleScheduledTaskState(prev.scheduledTasks, taskId),
    }));
    return {
      ok: true,
      output: `${target.name} ${nextEnabled ? 'enabled' : 'disabled'} in Task Scheduler.`,
    };
  }, []);

  const handleRefreshServicesAndTasks = useCallback(() => {
    if (window.rjspDesktop?.system.getServicesAndTasks) {
      void window.rjspDesktop.system.getServicesAndTasks().then((live) => {
        if (!live) return;
        setState((prev) => ({
          ...prev,
          services: live.services.length > 0 ? live.services : prev.services,
          scheduledTasks: live.tasks.length > 0 ? live.tasks : prev.scheduledTasks,
        }));
      });
    }
  }, []);

  // --- Winget Manager Handlers ---
  const handleToggleWingetSelect = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      wingetPackages: toggleWingetSelection(prev.wingetPackages, id),
    }));
  }, []);

  const handleUpgradeWingetSelected = useCallback(
    async (targetIds?: string[]): Promise<string> => {
      const targets = state.wingetPackages.filter(
        (p) => p.installed && p.hasUpdate && (targetIds ? targetIds.includes(p.id) : p.selected)
      );
      if (targets.length === 0) return 'No upgradable packages selected.';

      if (window.rjspDesktop?.system.upgradeWingetPackage) {
        const outputs: string[] = [];
        const succeededIds: string[] = [];
        for (const pkg of targets) {
          const res = await window.rjspDesktop.system.upgradeWingetPackage(pkg.packageId);
          outputs.push(
            `[${pkg.packageId}] ${res.ok ? 'OK' : 'FAILED'}: ${res.output}`
          );
          if (res.ok) {
            succeededIds.push(pkg.id);
          }
        }
        if (succeededIds.length > 0) {
          setState((prev) => {
            const upgraded = applyWingetUpgrades(prev.wingetPackages, succeededIds);
            const ts = new Date().toISOString();
            return {
              ...prev,
              wingetPackages: upgraded.packages,
              backups: [
                {
                  id: `bk-wg-${ts}`,
                  timestamp: ts,
                  kind: 'winget-action' as const,
                  title: `Upgraded ${upgraded.upgradedCount} Winget Package(s)`,
                  detail: upgraded.upgradedNames.join(', '),
                  restorable: false,
                  restored: false,
                },
                ...prev.backups,
              ].slice(0, 100),
            };
          });
          void handleRefreshInstalledSoftware();
        }
        return outputs.join('\n');
      }

      await new Promise((r) => window.setTimeout(r, 450));
      let logLine = '';
      setState((prev) => {
        const res = applyWingetUpgrades(prev.wingetPackages, targetIds);
        const ts = new Date().toISOString();
        logLine = `Successfully upgraded ${res.upgradedCount} package(s): ${res.upgradedNames.join(', ')}.`;
        return {
          ...prev,
          wingetPackages: res.packages,
          backups: [
            {
              id: `bk-wg-${ts}`,
              timestamp: ts,
              kind: 'winget-action' as const,
              title: `Upgraded ${res.upgradedCount} Winget Package(s)`,
              detail: res.upgradedNames.join(', '),
              restorable: false,
              restored: false,
            },
            ...prev.backups,
          ].slice(0, 100),
        };
      });
      return logLine || 'Upgrade completed.';
    },
    [state.wingetPackages]
  );

  const handleInstallWingetPackage = useCallback(async (idOrPackageId: string): Promise<string> => {
    const existing = state.wingetPackages.find(
      (p) => p.id === idOrPackageId || p.packageId === idOrPackageId
    );
    const pkgId = existing?.packageId ?? idOrPackageId;

    if (window.rjspDesktop?.system.installWingetPackage) {
      const res = await window.rjspDesktop.system.installWingetPackage(pkgId);
      if (res.ok) {
        setState((prev) => ({
          ...prev,
          wingetPackages: installWingetCatalogPackage(prev.wingetPackages, idOrPackageId).packages,
        }));
        void handleRefreshInstalledSoftware();
        return `[${pkgId}] OK: ${res.output}`;
      }
      return `[${pkgId}] FAILED: ${res.output}`;
    }

    await new Promise((r) => window.setTimeout(r, 420));
    setState((prev) => {
      const res = installWingetCatalogPackage(prev.wingetPackages, idOrPackageId);
      const ts = new Date().toISOString();
      return {
        ...prev,
        wingetPackages: res.packages,
        backups: res.installedPkg
          ? [
              {
                id: `bk-wg-inst-${ts}`,
                timestamp: ts,
                kind: 'winget-action' as const,
                title: `Installed ${res.installedPkg.name}`,
                detail: `winget install --id ${res.installedPkg.packageId}`,
                restorable: false,
                restored: false,
              },
              ...prev.backups,
            ].slice(0, 100)
          : prev.backups,
      };
    });
    return `Installed ${pkgId} silently via Winget.`;
  }, [state.wingetPackages, handleRefreshInstalledSoftware]);

  const handleRefreshWinget = useCallback(async () => {
    if (window.rjspDesktop?.system.listWingetUpdates) {
      const live = await window.rjspDesktop.system.listWingetUpdates();
      if (Array.isArray(live)) {
        wingetNeedsRefreshRef.current = false;
        lastWingetSyncRef.current = Date.now();
        setState((prev) => ({
          ...prev,
          wingetPackages: mergeWingetPackages(prev.wingetPackages, live),
        }));
      }
    }
  }, []);

  // Auto-refresh installed software & Winget lists when switching into tabs that display them
  useEffect(() => {
    if (!isNativeElectron()) return;
    if (
      activeTab === 'uninstaller' ||
      activeTab === 'junk' ||
      activeTab === 'privacy' ||
      activeTab === 'startup'
    ) {
      if (Date.now() - lastSoftwareSyncRef.current > 2000) {
        void handleRefreshInstalledSoftware();
      }
    } else if (activeTab === 'winget') {
      if (wingetNeedsRefreshRef.current || Date.now() - lastWingetSyncRef.current > 15000) {
        lastWingetSyncRef.current = Date.now();
        void handleRefreshWinget();
      }
    }
  }, [activeTab, handleRefreshInstalledSoftware, handleRefreshWinget]);

  // --- Storage Treemap Handlers ---
  const handleQuarantineStorageNode = useCallback(
    async (targetPath: string): Promise<ActionResult> => {
      const snap = latestStateRef.current;
      const preview = removeStorageNodeByPath(snap.storageRoots, targetPath);
      if (!preview.removedNode) {
        return { ok: false, error: 'Target folder could not be found in storage treemap.' };
      }

      if (window.rjspDesktop?.system.quarantineFilePaths) {
        const raw = await window.rjspDesktop.system.quarantineFilePaths({
          paths: [targetPath],
          useRecycleBin: snap.settings.quarantineToRecycleBin,
        });
        const act = normalizeActionResult(
          raw,
          `Could not quarantine ${targetPath}. A file inside may be open or require Administrator privileges.`
        );
        if (!act.ok) return act;
      }

      setState((prev) => {
        const res = removeStorageNodeByPath(prev.storageRoots, targetPath);
        if (!res.removedNode) return prev;
        const ts = new Date().toISOString();
        return appendHealthSnapshot(
          {
            ...prev,
            storageRoots: res.roots,
            metrics: {
              ...prev.metrics,
              totalSpaceFreedBytes:
                prev.metrics.totalSpaceFreedBytes + res.removedNode.sizeBytes,
            },
            backups: [
              {
                id: `bk-tree-${ts}`,
                timestamp: ts,
                kind: 'recycle-quarantine' as const,
                title: `Quarantined Folder: ${res.removedNode.name}`,
                detail: `Moved ${formatBytes(res.removedNode.sizeBytes)} from ${targetPath} to Recycle Bin`,
                restorable: false,
                restored: false,
              },
              ...prev.backups,
            ].slice(0, 100),
          },
          ts,
          'Storage Treemap Clean'
        );
      });
      return {
        ok: true,
        output: `Quarantined ${preview.removedNode.name} (${formatBytes(preview.removedNode.sizeBytes)}).`,
      };
    },
    []
  );

  const handleRescanStorage = useCallback(async (rootPath: string) => {
    if (window.rjspDesktop?.system.scanStorageTreemap) {
      const scannedRoot = await window.rjspDesktop.system.scanStorageTreemap(rootPath);
      if (scannedRoot) {
        setState((prev) => {
          const exists = prev.storageRoots.some(
            (r) =>
              r.id === scannedRoot.id ||
              r.path.toLowerCase() === scannedRoot.path.toLowerCase()
          );
          return {
            ...prev,
            storageRoots: exists
              ? prev.storageRoots.map((r) =>
                  r.id === scannedRoot.id ||
                  r.path.toLowerCase() === scannedRoot.path.toLowerCase()
                    ? scannedRoot
                    : r
                )
              : [...prev.storageRoots, scannedRoot],
          };
        });
        return;
      }
    }
    await new Promise((r) => window.setTimeout(r, 320));
    setState((prev) => ({
      ...prev,
      storageRoots:
        prev.storageRoots.length > 0 ? prev.storageRoots : createInitialStorageRoots(),
    }));
  }, []);

  // --- PowerShell Script Runner Handlers ---
  const handleRunPowerShellSnippet = useCallback(
    async (snippet: PowerShellSnippet): Promise<ScriptExecutionResult> => {
      let result: ScriptExecutionResult;
      if (window.rjspDesktop?.system.runCustomPowerShell) {
        result = await window.rjspDesktop.system.runCustomPowerShell(snippet.script);
      } else {
        await new Promise((r) => window.setTimeout(r, 350));
        result = simulatePowerShellExecution(snippet);
      }
      const ts = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        powerShellSnippets: prev.powerShellSnippets.map((s) =>
          s.id === snippet.id ? { ...s, lastRunAt: ts } : s
        ),
        backups: [
          {
            id: `bk-ps-${snippet.id}-${ts}`,
            timestamp: ts,
            kind: 'script-run' as const,
            title: `Executed PowerShell: ${snippet.name}`,
            detail: `${snippet.risk} script · Exit ${result.exitCode} (${(result.durationMs / 1000).toFixed(2)}s)`,
            restorable: false,
            restored: false,
          },
          ...prev.backups,
        ].slice(0, 100),
      }));
      return result;
    },
    []
  );

  const handleSaveCustomSnippet = useCallback((snippet: PowerShellSnippet) => {
    setState((prev) => ({
      ...prev,
      powerShellSnippets: [snippet, ...prev.powerShellSnippets],
    }));
  }, []);

  const handleDeleteCustomSnippet = useCallback((snippetId: string) => {
    setState((prev) => ({
      ...prev,
      powerShellSnippets: prev.powerShellSnippets.filter((s) => s.id !== snippetId),
    }));
  }, []);

  const commandPaletteActions = useMemo<CommandPaletteAction[]>(() => {
    const actions: CommandPaletteAction[] = [
      {
        id: 'nav-optimizer',
        label: 'Go to System Optimizer',
        group: 'Navigation',
        keywords: 'home dashboard overview health trends',
        icon: 'optimizer',
        run: () => setActiveTab('optimizer'),
      },
      {
        id: 'nav-monitor',
        label: 'Go to Performance Monitor',
        group: 'Navigation',
        keywords: 'cpu ram gpu temp process telemetry',
        icon: 'monitor',
        run: () => setActiveTab('monitor'),
      },
      {
        id: 'nav-startup',
        label: 'Go to Startup Manager',
        group: 'Navigation',
        keywords: 'boot apps delay protect ignore',
        icon: 'startup',
        run: () => setActiveTab('startup'),
      },
      {
        id: 'nav-services',
        label: 'Go to Windows Services & Scheduled Tasks',
        group: 'Navigation',
        keywords: 'services scm diagtrack sysmain scheduled tasks',
        icon: 'services',
        run: () => setActiveTab('services'),
      },
      {
        id: 'nav-winget',
        label: 'Go to Winget Software Updater',
        group: 'Navigation',
        keywords: 'winget update packages install apps',
        icon: 'winget',
        run: () => setActiveTab('winget'),
      },
      {
        id: 'nav-junk',
        label: 'Go to Junk Cleaner & Duplicates',
        group: 'Navigation',
        keywords: 'temp cache duplicate cleanup disk space',
        icon: 'junk',
        run: () => setActiveTab('junk'),
      },
      {
        id: 'nav-registry',
        label: 'Go to Windows Registry Cleaner',
        group: 'Navigation',
        keywords: 'registry hkcu hklm muicache appcompat backup reg clean',
        icon: 'registry',
        run: () => setActiveTab('registry'),
      },
      {
        id: 'nav-storage',
        label: 'Go to Interactive Storage Treemap',
        group: 'Navigation',
        keywords: 'treemap folders disk analyzer drilldown',
        icon: 'storage',
        run: () => setActiveTab('storage'),
      },
      {
        id: 'nav-scripts',
        label: 'Go to Custom PowerShell Runner',
        group: 'Navigation',
        keywords: 'powershell script tweak runner automation',
        icon: 'scripts',
        run: () => setActiveTab('scripts'),
      },
      {
        id: 'nav-network',
        label: 'Go to Network & DNS Toolkit',
        group: 'Navigation',
        keywords: 'ping speed dns winsock tcp',
        icon: 'network',
        run: () => setActiveTab('network'),
      },
      {
        id: 'nav-repair',
        label: 'Go to Repair & Hardware Specs',
        group: 'Navigation',
        keywords: 'sfc dism smart drive specs cpu motherboard bios',
        icon: 'repair',
        run: () => setActiveTab('repair'),
      },
      {
        id: 'nav-uninstaller',
        label: 'Go to Program Uninstaller',
        group: 'Navigation',
        keywords: 'remove apps leftovers purge',
        icon: 'uninstaller',
        run: () => setActiveTab('uninstaller'),
      },
      {
        id: 'nav-privacy',
        label: 'Go to Privacy & Tweaks',
        group: 'Navigation',
        keywords: 'telemetry power plan appx bloatware',
        icon: 'privacy',
        run: () => setActiveTab('privacy'),
      },
      {
        id: 'act-dry-run-full',
        label: 'Preview Full Auto-Optimize Dry-Run Diff',
        group: 'Optimization',
        keywords: 'diff preview dry run registry files',
        icon: 'checklist',
        run: () => handlePreviewFullOptimizeDiff(),
      },
      {
        id: 'act-optimize',
        label: 'Run Full Auto-Optimize',
        group: 'Optimization',
        keywords: 'clean startup ram boost one click',
        icon: 'optimize',
        run: () => {
          setActiveTab('optimizer');
          handleRunFullOptimize();
        },
      },
      {
        id: 'act-checklist',
        label: 'Open Optimization Preview Checklist',
        group: 'Optimization',
        keywords: 'review select steps confirm',
        icon: 'checklist',
        run: () => setPreviewChecklistOpen(true),
      },
      {
        id: 'act-preset-gaming',
        label: 'Apply Preset: Gaming Boost',
        group: 'Optimization',
        keywords: 'fps ultimate performance latency',
        icon: 'preset',
        run: () => handleApplyPreset('gaming-boost'),
      },
      {
        id: 'act-preset-work',
        label: 'Apply Preset: Balanced Work',
        group: 'Optimization',
        keywords: 'office productivity balanced',
        icon: 'preset',
        run: () => handleApplyPreset('balanced-work'),
      },
      {
        id: 'act-preset-battery',
        label: 'Apply Preset: Max Battery',
        group: 'Optimization',
        keywords: 'power saver laptop energy',
        icon: 'preset',
        run: () => handleApplyPreset('max-battery'),
      },
      {
        id: 'act-preset-privacy',
        label: 'Apply Preset: Quiet & Private',
        group: 'Optimization',
        keywords: 'telemetry harden silent',
        icon: 'preset',
        run: () => handleApplyPreset('quiet-private'),
      },
      {
        id: 'net-flush-dns',
        label: 'Flush Windows DNS Cache',
        group: 'Network & Repair',
        keywords: 'ipconfig flushdns resolver',
        icon: 'network',
        run: () => {
          handleFlushDns();
          setActiveTab('network');
        },
      },
      {
        id: 'net-reset-stack',
        label: 'Reset Winsock & TCP/IP Stack',
        group: 'Network & Repair',
        keywords: 'netsh repair network',
        icon: 'repair',
        run: () => {
          handleResetNetworkStack();
          setActiveTab('network');
        },
      },
      {
        id: 'ws-rollback',
        label: 'Open Backup & Rollback History',
        group: 'Workspace',
        keywords: 'restore undo snapshots audit',
        icon: 'history',
        run: () => setRollbackHistoryOpen(true),
      },
      {
        id: 'ws-settings',
        label: 'Open Settings & Ignore Lists',
        group: 'Workspace',
        keywords: 'preferences accent alerts profile',
        icon: 'settings',
        run: () => setSettingsOpen(true),
      },
    ];

    if (!isNativeElectron()) {
      actions.push({
        id: 'ws-installer',
        label: 'Download Windows Build Kit (.zip)',
        group: 'Workspace',
        keywords: 'exe installer desktop package',
        icon: 'installer',
        run: () => setInstallerOpen(true),
      });
    }

    return actions;
  }, [
    handleApplyPreset,
    handleFlushDns,
    handlePreviewFullOptimizeDiff,
    handleResetNetworkStack,
    handleRunFullOptimize,
  ]);

  if (isClosedWeb) {
    return (
      <div
        data-accent={state.settings.accent}
        className="flex h-screen w-screen flex-col items-center justify-center bg-[#121316] p-6 text-center"
      >
        <img
          src="./icon.png"
          alt="RJSP Toolbox icon"
          width={56}
          height={56}
          className="h-14 w-14 rounded-xl"
        />
        <h1 className="mt-4 text-lg font-semibold text-[#F3F4F6]">RJSP Toolbox Closed</h1>
        <p className="mt-1 max-w-sm text-xs text-[#888E9B]">
          Background monitoring paused cleanly with zero active processes.
        </p>
        <button
          type="button"
          onClick={() => setIsClosedWeb(false)}
          className="btn-press mt-5 rounded-lg bg-[var(--accent-primary)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-hover)]"
        >
          Relaunch RJSP Toolbox
        </button>
      </div>
    );
  }

  if (isMinimizedWeb) {
    return (
      <div
        data-accent={state.settings.accent}
        className="flex h-screen w-screen items-end justify-end bg-[#121316] p-6"
      >
        <div className="flex items-center gap-2 rounded-xl border border-[#32353D] bg-[#202227] p-2 shadow-2xl">
          <button
            type="button"
            onClick={() => {
              setIsMinimizedWeb(false);
              setIsTrayWeb(false);
            }}
            className="btn-press flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-semibold text-[#F3F4F6] hover:bg-[#282B33]"
          >
            <img src="./icon.png" alt="" width={18} height={18} className="h-4.5 w-4.5 rounded" />
            <span>
              {isTrayWeb
                ? 'RJSP Toolbox (System Tray · Click to Restore)'
                : 'Restore RJSP Toolbox'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              setIsMinimizedWeb(false);
              setIsTrayWeb(false);
              setIsClosedWeb(true);
            }}
            className="btn-press rounded-lg border border-[#343842] bg-[#181A1E] px-3 py-2 text-xs font-medium text-[#9BA1AE] hover:text-white"
          >
            Exit
          </button>
        </div>
      </div>
    );
  }

  const nativeWindowMode = isNativeElectron() || isMaximized;
  const runningServicesCount = useMemo(
    () => state.services.filter((s) => s.status === 'Running').length,
    [state.services]
  );
  const wingetUpdatesCount = useMemo(
    () => state.wingetPackages.filter((p) => p.installed && p.hasUpdate).length,
    [state.wingetPackages]
  );
  const lastRegistryBackup = useMemo(
    () =>
      state.backups.find(
        (b) => b.kind === 'registry-clean' && b.restorable && !b.restored
      ) ?? null,
    [state.backups]
  );

  return (
    <div
      data-accent={state.settings.accent}
      data-theme={state.settings.themeMode}
      className={`flex h-dvh w-screen flex-col overflow-hidden bg-[#121316] ${
        nativeWindowMode ? '' : 'items-center justify-center sm:p-2 lg:p-3'
      }`}
    >
      <div
        className={`flex h-full w-full flex-col overflow-hidden bg-[#16171A] ${
          nativeWindowMode
            ? ''
            : 'sm:max-w-[1680px] sm:rounded-xl sm:border sm:border-[#2E3138] sm:shadow-2xl'
        }`}
      >
        <TitleBar
          isMaximized={isMaximized}
          isNativeDesktop={isNativeElectron()}
          isAdmin={isAdminUser}
          showInstallerButton={!isNativeElectron()}
          healthScore={healthScore}
          onNavigateTab={setActiveTab}
          onRelaunchAsAdmin={handleRelaunchAsAdmin}
          onMinimize={handleMinimize}
          onToggleMaximize={handleToggleMaximize}
          onClose={handleClose}
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenCommandPalette={() => setCommandPaletteOpen(true)}
          onOpenInstaller={() => setInstallerOpen(true)}
        />

        <div className="flex flex-1 min-h-0 flex-col md:flex-row">
          <SidebarNavigation
            activeTab={activeTab}
            collapsed={sidebarCollapsed}
            onToggleCollapse={() => {
              manualSidebarOverrideRef.current = true;
              setSidebarCollapsed((c) => !c);
            }}
            onSelectTab={setActiveTab}
            onOpenRollbackHistory={() => setRollbackHistoryOpen(true)}
            activeStartupCount={startupSummary.active}
            runningServicesCount={runningServicesCount}
            wingetUpdatesCount={wingetUpdatesCount}
            reclaimableJunkLabel={formatBytes(junkSummary.totalBytes)}
            registryIssuesCount={state.registryIssues.length}
            currentPingMs={latestTelemetry?.pingDnsMs ?? state.baseline.pingMs}
            installedAppsCount={state.programs.length}
            appxCount={state.appxPackages.length}
            backupsCount={state.backups.length}
            autoRemediationEnabled={state.settings.autoRemediation.enabled}
          />

          <div className="flex flex-1 min-w-0 flex-col overflow-hidden">

        {thresholdAlerts.length > 0 && (
          <div
            role="status"
            aria-label="Threshold alert notifications"
            className="shrink-0 border-b border-[#3F3222] bg-[#241E16] px-4 py-2 sm:px-6"
          >
            <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-[#FDE68A]">
                <Bell className="h-3.5 w-3.5 shrink-0 text-[#FBBF24]" aria-hidden="true" />
                <span className="font-semibold">{thresholdAlerts[0].title}:</span>
                <span className="text-[#E5D3B3]">{thresholdAlerts[0].message}</span>
              </div>
              <div className="flex items-center gap-2">
                {thresholdAlerts[0].id === 'junk-high' && activeTab !== 'junk' && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('junk')}
                    className="font-medium text-[var(--accent-text)] hover:underline whitespace-nowrap"
                  >
                    Open Junk Cleaner
                  </button>
                )}
                {thresholdAlerts[0].id === 'ram-high' && (
                  <button
                    type="button"
                    onClick={handleTrimMemory}
                    className="font-medium text-[var(--accent-text)] hover:underline whitespace-nowrap"
                  >
                    Trim RAM Now
                  </button>
                )}
                <button
                  type="button"
                  aria-label="Dismiss threshold alert"
                  onClick={() =>
                    setDismissedAlertIds((prev) => [...prev, thresholdAlerts[0].id])
                  }
                  className="rounded p-0.5 text-[#A89B86] hover:text-white"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        )}

        <main className="flex-1 overflow-y-auto px-3 py-4 sm:px-6 sm:py-5">
          <div className="mx-auto w-full max-w-[1520px]">
            <Suspense
              fallback={
                <div className="flex min-h-[260px] items-center justify-center rounded-xl border border-[#2A2D34] bg-[#1C1E22] text-xs text-[#9BA1AE]">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin text-[var(--accent-text)]" aria-hidden="true" />
                  <span>Loading module...</span>
                </div>
              }
            >
              {activeTab === 'optimizer' && (
                <SystemOptimizerTab
                  metrics={state.metrics}
                  baseline={state.baseline}
                  currentPingMs={latestTelemetry?.pingDnsMs ?? state.baseline.pingMs}
                  modules={state.modules}
                  backups={state.backups}
                  healthHistory={state.healthHistory}
                  remediationEvents={state.remediationEvents}
                  settings={state.settings}
                  reclaimableJunkBytes={junkSummary.selectedBytes}
                  highImpactStartupCount={startupSummary.highImpactActive}
                  isOptimizing={isOptimizing}
                  progressPercent={optimizeProgress}
                  activeStepLabel={optimizeStepLabel}
                  lastSummary={lastOptSummary}
                  activePresetId={state.activePresetId}
                  onRunFullOptimize={handleRunFullOptimize}
                  onPreviewFullOptimizeDiff={handlePreviewFullOptimizeDiff}
                  onOpenPreviewChecklist={() => setPreviewChecklistOpen(true)}
                  onApplyPreset={handleApplyPreset}
                  onPreviewPresetDiff={handlePreviewPresetDiff}
                  onOpenRollbackHistory={() => setRollbackHistoryOpen(true)}
                  onRestoreBackup={handleRestoreBackup}
                  onExportAuditReport={handleExportAuditReport}
                  onNavigateTab={setActiveTab}
                />
              )}

              {activeTab === 'monitor' && (
                <PerformanceMonitorTab
                  history={telemetryHistory}
                  processes={processes}
                  sampleIntervalMs={sampleIntervalMs}
                  isPaused={isTelemetryPaused}
                  activeStartupCount={startupSummary.active}
                  reclaimableJunkLabel={formatBytes(junkSummary.totalBytes)}
                  tempAlertThresholdC={state.settings.tempAlertThresholdC}
                  onChangeInterval={setSampleIntervalMs}
                  onTogglePause={() => setIsTelemetryPaused((p) => !p)}
                  onTrimMemory={handleTrimMemory}
                  onEndProcess={handleEndProcess}
                  onChangeProcessPriority={handleChangeProcessPriority}
                  onNavigateTab={setActiveTab}
                />
              )}

              {activeTab === 'startup' && (
                <StartupManagerTab
                  items={state.startupItems}
                  ignoredStartupIds={state.settings.ignoredStartupIds}
                  onToggleItem={handleToggleStartupItem}
                  onToggleIgnoreStartup={handleToggleIgnoreStartup}
                  onAutoOptimizeStartup={handleAutoOptimizeStartup}
                  onRefreshStartup={handleRefreshInstalledSoftware}
                />
              )}

              {activeTab === 'services' && (
                <ServicesAndTasksTab
                  services={state.services}
                  scheduledTasks={state.scheduledTasks}
                  onToggleServiceStatus={handleToggleServiceStatus}
                  onChangeServiceStartup={handleChangeServiceStartup}
                  onPreviewTuneServices={handlePreviewTuneServicesDiff}
                  onTuneRecommendedServices={handleTuneRecommendedServices}
                  onToggleScheduledTask={handleToggleScheduledTask}
                  onRefreshServicesAndTasks={handleRefreshServicesAndTasks}
                />
              )}

              {activeTab === 'winget' && (
                <WingetManagerTab
                  packages={state.wingetPackages}
                  onToggleSelectPackage={handleToggleWingetSelect}
                  onUpgradeSelected={handleUpgradeWingetSelected}
                  onInstallPackage={handleInstallWingetPackage}
                  onRefreshWinget={handleRefreshWinget}
                />
              )}

              {activeTab === 'junk' && (
                <JunkCleanerTab
                  categories={state.junkCategories}
                  scannedFiles={state.scannedFiles}
                  programs={state.programs}
                  totalDiskGb={BASE_DISK_TOTAL_GB}
                  usedDiskGb={currentDiskUsedGb}
                  scanFolders={state.settings.duplicateScanFolders}
                  ignoredJunkCategoryIds={state.settings.ignoredJunkCategoryIds}
                  ignoredPathPatterns={state.settings.ignoredPathPatterns}
                  totalSpaceFreedBytes={state.metrics.totalSpaceFreedBytes}
                  quarantineToRecycleBin={state.settings.quarantineToRecycleBin}
                  onToggleCategory={handleToggleJunkCategory}
                  onToggleIgnoreJunkCategory={handleToggleIgnoreJunkCategory}
                  onSelectSafeDefaults={handleSelectSafeJunkDefaults}
                  onCleanSelected={handleCleanSelectedJunk}
                  onRescan={handleRescanJunk}
                  onToggleScanFolder={handleToggleScanFolder}
                  onScanLargeAndDuplicates={handleScanLargeAndDuplicates}
                  onQuarantineScannedFile={handleQuarantineScannedFile}
                  onQuarantineAllDuplicates={handleQuarantineAllDuplicates}
                  onNavigateTab={setActiveTab}
                />
              )}

              {activeTab === 'registry' && (
                <RegistryCleanerTab
                  issues={state.registryIssues}
                  ignoredRegistryKeys={state.settings.ignoredRegistryKeys}
                  backupRegistryOnChange={state.settings.backupRegistryOnChange}
                  lastRegistryBackup={lastRegistryBackup}
                  onToggleIssue={handleToggleRegistryIssue}
                  onIgnoreIssue={handleIgnoreRegistryIssue}
                  onUnignoreKey={handleUnignoreRegistryKey}
                  onClearIgnoredKeys={handleClearIgnoredRegistryKeys}
                  onSelectSafeDefaults={handleSelectSafeRegistryIssues}
                  onSelectAll={handleSelectAllRegistryIssues}
                  onScanRegistry={handleScanRegistryIssues}
                  onCleanSelected={handleCleanRegistryIssues}
                  onUndoLastClean={handleUndoLastRegistryClean}
                  onOpenDryRunPreview={openDryRunModal}
                />
              )}

              {activeTab === 'storage' && (
                <StorageAnalyzerTab
                  roots={state.storageRoots}
                  onQuarantineNode={handleQuarantineStorageNode}
                  onRescanStorage={handleRescanStorage}
                />
              )}

              {activeTab === 'scripts' && (
                <ScriptRunnerTab
                  snippets={state.powerShellSnippets}
                  onRunSnippet={handleRunPowerShellSnippet}
                  onSaveCustomSnippet={handleSaveCustomSnippet}
                  onDeleteCustomSnippet={handleDeleteCustomSnippet}
                  onOpenDryRunPreview={openDryRunModal}
                />
              )}

              {activeTab === 'network' && (
                <NetworkToolkitTab
                  activeDnsProviderId={state.activeDnsProviderId ?? 'cloudflare'}
                  currentPingMs={latestTelemetry?.pingDnsMs ?? state.baseline.pingMs}
                  netDownMbps={latestTelemetry?.netDownMbps}
                  netUpMbps={latestTelemetry?.netUpMbps}
                  adapterName={latestTelemetry?.netAdapterName}
                  onSelectDnsProvider={handleSelectDnsProvider}
                  onFlushDns={handleFlushDns}
                  onResetNetworkStack={handleResetNetworkStack}
                  onRunPingSweep={handleRunPingSweep}
                />
              )}

              {activeTab === 'repair' && (
                <RepairAndSpecsTab
                  specs={hardwareSpecs}
                  isRefreshingSpecs={isRefreshingSpecs}
                  onRefreshSpecs={handleRefreshHardwareSpecs}
                  onRunRepairTask={handleRunRepairTask}
                />
              )}

              {activeTab === 'uninstaller' && (
                <ProgramUninstallerTab
                  programs={state.programs}
                  deepLeftoverPurge={state.settings.deepLeftoverPurge}
                  uninstalledAppsCount={state.metrics.uninstalledAppsCount}
                  purgedLeftoversCount={state.metrics.purgedLeftoversCount}
                  onUninstallProgram={handleUninstallProgram}
                  onRefreshPrograms={handleRefreshInstalledSoftware}
                  onScanLeftovers={
                    window.rjspDesktop?.system.scanProgramLeftovers
                      ? handleInspectProgramLeftovers
                      : undefined
                  }
                />
              )}

              {activeTab === 'privacy' && (
                <PrivacyTweaksTab
                  powerPlans={state.powerPlans}
                  privacyTweaks={state.privacyTweaks}
                  appxPackages={state.appxPackages}
                  onSwitchPowerPlan={handleSwitchPowerPlan}
                  onTogglePrivacyTweak={handleTogglePrivacyTweak}
                  onOptimizeRecommendedTweaks={handleOptimizeRecommendedTweaks}
                  onRemoveAppxPackage={handleRemoveAppxPackage}
                  onRefreshAppx={handleRefreshInstalledSoftware}
                />
              )}
            </Suspense>
          </div>
        </main>
          </div>
        </div>
      </div>

      <Suspense fallback={null}>
        {settingsOpen && (
          <SettingsModal
            open={settingsOpen}
            settings={state.settings}
            showBuildKitButton={!isNativeElectron()}
            onUpdateSettings={handleUpdateSettings}
            onResetWorkspace={handleResetWorkspace}
            onClose={() => setSettingsOpen(false)}
          />
        )}

        {!isNativeElectron() && installerOpen && (
          <InstallerDownloadModal
            open={installerOpen}
            onClose={() => setInstallerOpen(false)}
          />
        )}

        {previewChecklistOpen && (
          <OptimizePreviewModal
            open={previewChecklistOpen}
            state={state}
            settings={state.settings}
            onApplySelected={handleApplyChecklistOptimize}
            onPreviewDiff={handlePreviewChecklistDiff}
            onClose={() => setPreviewChecklistOpen(false)}
          />
        )}

        {dryRunModal.open && (
          <DryRunDiffModal
            open={dryRunModal.open}
            title={dryRunModal.title}
            subtitle={dryRunModal.subtitle}
            diffs={dryRunModal.diffs}
            onConfirm={dryRunModal.onConfirm}
            onClose={() => setDryRunModal((prev) => ({ ...prev, open: false }))}
          />
        )}

        {rollbackHistoryOpen && (
          <RollbackHistoryModal
            open={rollbackHistoryOpen}
            backups={state.backups}
            onRestoreBackup={handleRestoreBackup}
            onExportAuditReport={handleExportAuditReport}
            onClose={() => setRollbackHistoryOpen(false)}
          />
        )}

        {commandPaletteOpen && (
          <CommandPaletteModal
            open={commandPaletteOpen}
            actions={commandPaletteActions}
            onClose={() => setCommandPaletteOpen(false)}
          />
        )}
      </Suspense>
    </div>
  );
}
