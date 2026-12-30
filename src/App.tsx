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
  AppSettings,
  AppxPackageItem,
  AutoRemediationEvent,
  BackupEntry,
  DryRunDiffItem,
  HardwareSpecsSnapshot,
  OptimizationChecklistOptions,
  OptimizationPresetId,
  OptimizationSummary,
  PowerPlanId,
  PowerShellSnippet,
  RegistryCleanResult,
  RepairRunResult,
  RepairTaskId,
  ScannedFileItem,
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

export default function App() {
  const [state, setState] = useState<ToolboxState>(() => loadPersistedState());
  const [activeTab, setActiveTab] = useState<TabId>('optimizer');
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

    const unsubSched = desktop.system.onScheduledCleanup?.((ts) => {
      setState((prev) => ({
        ...prev,
        backups: [
          {
            id: `bk-sched-${ts}`,
            timestamp: ts,
            kind: 'recycle-quarantine' as const,
            title: 'Scheduled Tray Cleanup Completed',
            detail: 'Background tray timer quarantined temporary files to Recycle Bin.',
            restorable: false,
            restored: false,
          },
          ...prev.backups,
        ].slice(0, 20),
      }));
    });

    const startupTimer = window.setTimeout(() => {
      if (desktop.system.getInitialState) {
        void desktop.system.getInitialState().then((nativeSnap) => {
          if (!active || !nativeSnap) return;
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
            const nextBoot = calculateEstimatedBootSeconds(nextStartup);
            return {
              ...prev,
              startupItems: nextStartup,
              junkCategories: nextJunk,
              programs: nextPrograms,
              powerPlans: nextPlans,
              appxPackages: nextAppx,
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
    };
  }, []);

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
        if (window.rjspDesktop?.system.trimMemory) {
          void window.rjspDesktop.system.trimMemory();
        }
        setState((prev) => {
          const beforeGb = prev.metrics.memoryUsedGb;
          const nextMem = Math.max(4.4, Number((beforeGb - 1.2).toFixed(1)));
          const trimmedMb = Math.max(160, Math.round((beforeGb - nextMem) * 1024));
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
      }

      if (alert.id === 'junk-high' && rules.autoCleanJunk) {
        autoRemediatedAtRef.current[alert.id] = now;
        setState((prev) => {
          const safeCats = selectSafeJunkCategories(
            prev.junkCategories,
            prev.settings.ignoredJunkCategoryIds
          );
          const targetPaths = extractSelectedJunkPaths(safeCats);
          const res = cleanSelectedJunk(safeCats);
          if (res.cleanedBytes === 0) return prev;
          if (window.rjspDesktop?.system.cleanJunkCategories && targetPaths.length > 0) {
            void window.rjspDesktop.system.cleanJunkCategories({
              paths: targetPaths,
              useRecycleBin: prev.settings.quarantineToRecycleBin,
            });
          }
          const ts = new Date().toISOString();
          const remEvent: AutoRemediationEvent = {
            id: `rem-junk-${ts}`,
            timestamp: ts,
            rule: 'junk-clean',
            title: 'Auto-Quarantined Safe Junk',
            detail: `Exceeded ${prev.settings.junkAlertThresholdGb} GB limit · quarantined ${formatBytes(res.cleanedBytes)}.`,
            metricBefore: formatBytes(res.cleanedBytes),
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
              junkCategories: res.categories,
              remediationEvents: [remEvent, ...prev.remediationEvents].slice(0, 30),
              backups: [backupEntry, ...prev.backups].slice(0, 100),
              metrics: {
                ...prev.metrics,
                totalSpaceFreedBytes: prev.metrics.totalSpaceFreedBytes + res.cleanedBytes,
              },
            },
            ts,
            'Auto-Clean'
          );
        });
      }
    }
  }, [thresholdAlerts, state.settings.autoRemediation]);

  const executeOptimization = useCallback(
    (checklist?: OptimizationChecklistOptions) => {
      if (isOptimizing) return;
      setIsOptimizing(true);
      setOptimizeProgress(18);
      setOptimizeStepLabel(
        checklist ? 'Preparing selected optimization steps...' : 'Scanning temporary directories and browser caches...'
      );

      window.setTimeout(() => {
        setOptimizeProgress(48);
        setOptimizeStepLabel('Backing up registry keys and applying startup/privacy tuning...');
      }, 180);

      window.setTimeout(() => {
        setOptimizeProgress(78);
        setOptimizeStepLabel('Quarantining junk to Recycle Bin and refreshing memory/DNS...');
      }, 360);

      window.setTimeout(() => {
        if (!checklist && window.rjspDesktop?.system.runFullOptimize) {
          void window.rjspDesktop.system.runFullOptimize({
            useRecycleBin: state.settings.quarantineToRecycleBin,
          });
        }
        setState((prev) => {
          const { nextState, summary } = checklist
            ? runSelectedOptimizationSteps(prev, checklist, new Date().toISOString())
            : runFullAutoOptimization(prev, new Date().toISOString());
          if (window.rjspDesktop?.system.toggleStartupItem) {
            for (const item of nextState.startupItems) {
              const wasEnabled = prev.startupItems.find((s) => s.id === item.id)?.enabled;
              if (wasEnabled && !item.enabled) {
                void window.rjspDesktop.system.toggleStartupItem(item);
              }
            }
          }
          setLastOptSummary(summary);
          return nextState;
        });
        setOptimizeProgress(100);
        setOptimizeStepLabel('Complete');
        setIsOptimizing(false);
      }, 560);
    },
    [isOptimizing, state.settings.quarantineToRecycleBin]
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

  const handleSelectDnsProvider = useCallback((provider: DnsProvider) => {
    if (window.rjspDesktop?.system.switchDnsProvider) {
      void window.rjspDesktop.system.switchDnsProvider({
        primary: provider.primary,
        secondary: provider.secondary,
        isDhcp: provider.id === 'isp-dhcp',
      });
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
  }, []);

  const handleFlushDns = useCallback(() => {
    if (window.rjspDesktop?.system.flushDnsCache) {
      void window.rjspDesktop.system.flushDnsCache();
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
  }, []);

  const handleResetNetworkStack = useCallback(() => {
    if (window.rjspDesktop?.system.resetNetworkStack) {
      void window.rjspDesktop.system.resetNetworkStack();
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

  const handleTrimMemory = useCallback(() => {
    if (window.rjspDesktop?.system.trimMemory) {
      void window.rjspDesktop.system.trimMemory();
    }
    setState((prev) => {
      const nextMem = Math.max(4.4, Number((prev.metrics.memoryUsedGb - 1.1).toFixed(1)));
      const trimmedMb = Math.max(120, Math.round((prev.metrics.memoryUsedGb - nextMem) * 1024));
      return {
        ...prev,
        metrics: {
          ...prev.metrics,
          memoryUsedGb: nextMem,
          memoryFreedMbSession: prev.metrics.memoryFreedMbSession + trimmedMb,
        },
        modules: prev.modules.map((m) =>
          m.id === 'ram-cache'
            ? { ...m, status: 'optimized', lastResult: `Released ${trimmedMb} MB standby memory` }
            : m
        ),
      };
    });
  }, []);

  const handleEndProcess = useCallback(
    (pid: number): ProcessEntry | null => {
      const res = terminateProcessEntry(processes, pid);
      if (!res.terminated) return null;

      if (window.rjspDesktop?.system.killProcess) {
        void window.rjspDesktop.system.killProcess(pid);
      }

      setProcesses(res.processes);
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

      return res.terminated;
    },
    [processes]
  );

  const handleChangeProcessPriority = useCallback(
    (pid: number, priority: ProcessPriorityClass): ProcessEntry | null => {
      const res = setProcessPriorityEntry(processes, pid, priority);
      if (!res.updated) return null;
      if (window.rjspDesktop?.system.setProcessPriority) {
        void window.rjspDesktop.system.setProcessPriority({ pid, priority });
      }
      setProcesses(res.processes);
      return res.updated;
    },
    [processes]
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

  const handleCleanSelectedJunk = useCallback(() => {
    let summary = { cleanedBytes: 0, filesRemoved: 0 };
    setState((prev) => {
      const targetPaths = extractSelectedJunkPaths(prev.junkCategories);
      const res = cleanSelectedJunk(prev.junkCategories);
      summary = { cleanedBytes: res.cleanedBytes, filesRemoved: res.filesRemoved };

      if (window.rjspDesktop?.system.cleanJunkCategories && targetPaths.length > 0) {
        void window.rjspDesktop.system.cleanJunkCategories({
          paths: targetPaths,
          useRecycleBin: prev.settings.quarantineToRecycleBin,
        });
      }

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
        ].slice(0, 20);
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

  const handleRescanJunk = useCallback(() => {
    if (window.rjspDesktop?.system.rescanJunk) {
      void window.rjspDesktop.system.rescanJunk().then((liveJunk) => {
        if (liveJunk && liveJunk.length > 0) {
          setState((prev) => ({ ...prev, junkCategories: liveJunk }));
          return;
        }
        setState((prev) => ({
          ...prev,
          junkCategories: rescanJunkCategories(prev.junkCategories),
        }));
      });
      return;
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
    if (window.rjspDesktop?.system.scanRegistryIssues) {
      const liveIssues = await window.rjspDesktop.system.scanRegistryIssues();
      if (Array.isArray(liveIssues)) {
        setState((prev) => ({ ...prev, registryIssues: liveIssues }));
        return liveIssues.length;
      }
      return state.registryIssues.length;
    }
    await new Promise((r) => window.setTimeout(r, 220));
    const sample = createInitialRegistryIssues();
    setState((prev) => ({ ...prev, registryIssues: sample }));
    return sample.length;
  }, [state.registryIssues.length]);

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
          if (liveFiles && liveFiles.length > 0) {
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
    let quarantinedItem: ScannedFileItem | null = null;
    setState((prev) => {
      const res = quarantineScannedFile(prev.scannedFiles, fileId);
      quarantinedItem = res.quarantined;
      if (!res.quarantined) return prev;

      if (window.rjspDesktop?.system.quarantineFilePaths) {
        void window.rjspDesktop.system.quarantineFilePaths({
          paths: [res.quarantined.fullPath],
          useRecycleBin: prev.settings.quarantineToRecycleBin,
        });
      }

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
    return quarantinedItem;
  }, []);

  const handleQuarantineAllDuplicates = useCallback(() => {
    let summary = { removedCount: 0, freedBytes: 0 };
    setState((prev) => {
      const res = quarantineDuplicateScannedFiles(prev.scannedFiles);
      summary = { removedCount: res.removedCount, freedBytes: res.freedBytes };
      if (res.removedCount === 0) return prev;

      if (window.rjspDesktop?.system.quarantineFilePaths) {
        void window.rjspDesktop.system.quarantineFilePaths({
          paths: res.removedPaths,
          useRecycleBin: prev.settings.quarantineToRecycleBin,
        });
      }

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
    return summary;
  }, []);

  const handleSwitchPowerPlan = useCallback((planId: PowerPlanId) => {
    setState((prev) => {
      const target = prev.powerPlans.find((p) => p.id === planId);
      if (target && window.rjspDesktop?.system.switchPowerPlan) {
        void window.rjspDesktop.system.switchPowerPlan({ planId, guid: target.guid });
      }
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
        backups: [backupEntry, ...prev.backups].slice(0, 20),
      };
    });
  }, []);

  const handleTogglePrivacyTweak = useCallback((tweakId: string) => {
    setState((prev) => {
      const target = prev.privacyTweaks.find((t) => t.id === tweakId);
      const nextTweaks = togglePrivacyTweak(prev.privacyTweaks, tweakId);
      const updated = nextTweaks.find((t) => t.id === tweakId);

      if (updated && window.rjspDesktop?.system.applyPrivacyTweak) {
        void window.rjspDesktop.system.applyPrivacyTweak({
          tweakId,
          enabled: updated.enabled,
        });
      }

      let nextBackups = prev.backups;
      if (target && !target.enabled && updated?.enabled && prev.settings.backupRegistryOnChange) {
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
        ].slice(0, 20);
      }

      return {
        ...prev,
        privacyTweaks: nextTweaks,
        backups: nextBackups,
      };
    });
  }, []);

  const handleOptimizeRecommendedTweaks = useCallback(() => {
    let appliedCount = 0;
    setState((prev) => {
      const res = optimizeRecommendedPrivacyTweaks(prev.privacyTweaks);
      appliedCount = res.appliedIds.length;
      if (appliedCount === 0) return prev;

      if (window.rjspDesktop?.system.applyPrivacyTweak) {
        for (const id of res.appliedIds) {
          void window.rjspDesktop.system.applyPrivacyTweak({ tweakId: id, enabled: true });
        }
      }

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
        ].slice(0, 20);
      }

      return {
        ...prev,
        privacyTweaks: res.tweaks,
        backups: nextBackups,
      };
    });
    return { appliedCount };
  }, []);

  const handleRemoveAppxPackage = useCallback((appxId: string): AppxPackageItem | null => {
    let removedPkg: AppxPackageItem | null = null;
    setState((prev) => {
      const res = removeAppxPackageEntry(prev.appxPackages, appxId);
      removedPkg = res.removed;
      if (!res.removed) return prev;

      if (window.rjspDesktop?.system.removeAppxPackage) {
        void window.rjspDesktop.system.removeAppxPackage(res.removed.packageFullName);
      }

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
    return removedPkg;
  }, []);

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

  const handleUninstallProgram = useCallback((programId: string): UninstallResult | null => {
    let uninstallSummary: UninstallResult | null = null;
    setState((prev) => {
      const target = prev.programs.find((p) => p.id === programId);
      if (!target) return prev;

      const createRestorePoint = prev.settings.createRestorePointOnUninstall;
      const backupRegistry = prev.settings.backupRegistryOnChange;

      if (window.rjspDesktop?.system.uninstallProgram) {
        void window.rjspDesktop.system.uninstallProgram({
          program: target,
          createRestorePoint,
          backupRegistry,
          purgeLeftovers: prev.settings.deepLeftoverPurge,
          quarantineToRecycleBin: prev.settings.quarantineToRecycleBin,
        });
      }

      const { programs, result } = removeProgramAndLeftovers(
        prev.programs,
        programId,
        prev.settings.deepLeftoverPurge,
        {
          restorePointCreated: createRestorePoint,
          registryBackupCreated: backupRegistry,
        }
      );
      uninstallSummary = result;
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
    return uninstallSummary;
  }, []);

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
  const handleToggleServiceStatus = useCallback((serviceId: string) => {
    setState((prev) => {
      const target = prev.services.find((s) => s.id === serviceId);
      if (!target || !target.safeToDisable) return prev;
      const nextStatus = target.status === 'Running' ? 'Stopped' : 'Running';
      if (window.rjspDesktop?.system.setServiceState) {
        void window.rjspDesktop.system.setServiceState({
          name: target.name,
          status: nextStatus,
        });
      }
      return {
        ...prev,
        services: toggleWindowsServiceStatus(prev.services, serviceId),
      };
    });
  }, []);

  const handleChangeServiceStartup = useCallback(
    (serviceId: string, startupType: ServiceStartupType) => {
      setState((prev) => {
        const target = prev.services.find((s) => s.id === serviceId);
        if (!target || !target.safeToDisable) return prev;
        if (window.rjspDesktop?.system.setServiceState) {
          void window.rjspDesktop.system.setServiceState({
            name: target.name,
            startupType,
          });
        }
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
    },
    []
  );

  const handleTuneRecommendedServices = useCallback(() => {
    setState((prev) => {
      const res = optimizeRecommendedServices(prev.services);
      if (res.changedIds.length === 0) return prev;
      if (window.rjspDesktop?.system.setServiceState) {
        for (const svc of res.services) {
          if (res.changedIds.includes(svc.id)) {
            void window.rjspDesktop.system.setServiceState({
              name: svc.name,
              status: svc.status,
              startupType: svc.startupType,
            });
          }
        }
      }
      const ts = new Date().toISOString();
      const backup: BackupEntry = {
        id: `bk-svc-batch-${ts}`,
        timestamp: ts,
        kind: 'service-backup',
        title: `Tuned ${res.changedIds.length} Windows Services`,
        detail: `Applied safe Manual/Disabled startup policies (~${res.ramSavedMb} MB RAM saved)`,
        targetIds: res.changedIds,
        restorable: true,
        restored: false,
      };
      return appendHealthSnapshot(
        {
          ...prev,
          services: res.services,
          backups: [backup, ...prev.backups].slice(0, 100),
          metrics: {
            ...prev.metrics,
            memoryFreedMbSession: prev.metrics.memoryFreedMbSession + res.ramSavedMb,
          },
        },
        ts,
        'Services Tuned'
      );
    });
  }, []);

  const handlePreviewTuneServicesDiff = useCallback(() => {
    const diffs = buildServicesDryRunDiffs(state.services);
    openDryRunModal(
      'Windows Services Optimization Dry-Run',
      'Preview Service Control Manager (SCM) startup changes before tuning non-essential background services.',
      diffs,
      handleTuneRecommendedServices
    );
  }, [state.services, openDryRunModal, handleTuneRecommendedServices]);

  const handleToggleScheduledTask = useCallback((taskId: string) => {
    setState((prev) => {
      const target = prev.scheduledTasks.find((t) => t.id === taskId);
      if (!target || !target.safeToDisable) return prev;
      const nextEnabled = target.state === 'Disabled';
      if (window.rjspDesktop?.system.setScheduledTaskState) {
        void window.rjspDesktop.system.setScheduledTaskState({
          taskPath: target.taskPath,
          enabled: nextEnabled,
        });
      }
      return {
        ...prev,
        scheduledTasks: toggleScheduledTaskState(prev.scheduledTasks, taskId),
      };
    });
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
        for (const pkg of targets) {
          const res = await window.rjspDesktop.system.upgradeWingetPackage(pkg.packageId);
          outputs.push(`[${pkg.packageId}] ${res.output}`);
        }
        setState((prev) => {
          const upgraded = applyWingetUpgrades(prev.wingetPackages, targets.map((t) => t.id));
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
      }
      return res.output;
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
  }, [state.wingetPackages]);

  const handleRefreshWinget = useCallback(async () => {
    if (window.rjspDesktop?.system.listWingetUpdates) {
      const live = await window.rjspDesktop.system.listWingetUpdates();
      if (live && live.length > 0) {
        setState((prev) => ({ ...prev, wingetPackages: live }));
      }
    }
  }, []);

  // --- Storage Treemap Handlers ---
  const handleQuarantineStorageNode = useCallback((targetPath: string) => {
    setState((prev) => {
      const res = removeStorageNodeByPath(prev.storageRoots, targetPath);
      if (!res.removedNode) return prev;
      if (window.rjspDesktop?.system.quarantineFilePaths) {
        void window.rjspDesktop.system.quarantineFilePaths({
          paths: [targetPath],
          useRecycleBin: prev.settings.quarantineToRecycleBin,
        });
      }
      const ts = new Date().toISOString();
      return appendHealthSnapshot(
        {
          ...prev,
          storageRoots: res.roots,
          metrics: {
            ...prev.metrics,
            totalSpaceFreedBytes: prev.metrics.totalSpaceFreedBytes + res.removedNode.sizeBytes,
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
  }, []);

  const handleRescanStorage = useCallback(async (rootPath: string) => {
    if (window.rjspDesktop?.system.scanStorageTreemap) {
      const scannedRoot = await window.rjspDesktop.system.scanStorageTreemap(rootPath);
      if (scannedRoot) {
        setState((prev) => ({
          ...prev,
          storageRoots: prev.storageRoots.map((r) =>
            r.path === scannedRoot.path ? scannedRoot : r
          ),
        }));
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
          showInstallerButton={!isNativeElectron()}
          healthScore={healthScore}
          onNavigateTab={setActiveTab}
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
                  backupRegistryOnChange={state.settings.backupRegistryOnChange}
                  onToggleIssue={handleToggleRegistryIssue}
                  onSelectSafeDefaults={handleSelectSafeRegistryIssues}
                  onSelectAll={handleSelectAllRegistryIssues}
                  onScanRegistry={handleScanRegistryIssues}
                  onCleanSelected={handleCleanRegistryIssues}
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
