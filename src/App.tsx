import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createInitialToolboxState } from './core/data';
import {
  autoOptimizeStartupItems,
  calculateEstimatedBootSeconds,
  calculateJunkSummary,
  calculateStartupSummary,
  cleanSelectedJunk,
  formatBytes,
  removeProgramAndLeftovers,
  rescanJunkCategories,
  runFullAutoOptimization,
  selectSafeJunkCategories,
  toggleJunkCategory,
  toggleStartupItem,
} from './core/engine';
import {
  computeNextTelemetrySample,
  createInitialTelemetryHistory,
  type TelemetrySample,
} from './core/telemetry';
import type {
  AppSettings,
  OptimizationSummary,
  TabId,
  ToolboxState,
  UninstallResult,
} from './core/types';
import {
  closeAppWindow,
  isNativeElectron,
  loadPersistedState,
  minimizeAppWindow,
  savePersistedState,
  toggleMaximizeAppWindow,
} from './services/desktopBridge';
import { TitleBar } from './components/TitleBar';
import { TabNavigation } from './components/TabNavigation';
import { SystemOptimizerTab } from './components/SystemOptimizerTab';
import { PerformanceMonitorTab } from './components/PerformanceMonitorTab';
import { StartupManagerTab } from './components/StartupManagerTab';
import { JunkCleanerTab } from './components/JunkCleanerTab';
import { ProgramUninstallerTab } from './components/ProgramUninstallerTab';
import { SettingsModal } from './components/SettingsModal';

const BASE_DISK_USED_GB = 248.4;
const BASE_DISK_TOTAL_GB = 512.0;

export default function App() {
  const [state, setState] = useState<ToolboxState>(() => loadPersistedState());
  const [activeTab, setActiveTab] = useState<TabId>('optimizer');
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Window state (synced with Electron IPC when running natively)
  const [isMaximized, setIsMaximized] = useState<boolean>(() => isNativeElectron());
  const [isMinimizedWeb, setIsMinimizedWeb] = useState(false);
  const [isClosedWeb, setIsClosedWeb] = useState(false);

  // Automated optimizer pipeline state
  const [isOptimizing, setIsOptimizing] = useState(false);
  const [optimizeProgress, setOptimizeProgress] = useState(0);
  const [optimizeStepLabel, setOptimizeStepLabel] = useState('');
  const [lastOptSummary, setLastOptSummary] = useState<OptimizationSummary | null>(null);

  // Real-time Performance Monitor telemetry state
  const [sampleIntervalMs, setSampleIntervalMs] = useState<1000 | 2000 | 5000>(1000);
  const [isTelemetryPaused, setIsTelemetryPaused] = useState(false);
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

  // Persist toolbox state cleanly
  useEffect(() => {
    savePersistedState(state);
  }, [state]);

  // Sync Electron native maximize state & hardware snapshot
  useEffect(() => {
    const desktop = window.rjspDesktop;
    if (!desktop?.isNativeDesktop) return;

    let active = true;
    void desktop.windowControls.isMaximized().then((max) => {
      if (active) setIsMaximized(max);
    });

    const unsub = desktop.windowControls.onMaximizeChange((max) => {
      setIsMaximized(max);
    });

    if (desktop.system.getInitialState) {
      void desktop.system.getInitialState().then((nativeSnap) => {
        if (!active || !nativeSnap?.metrics) return;
        setState((prev) => ({
          ...prev,
          metrics: {
            ...prev.metrics,
            memoryTotalGb: nativeSnap.metrics?.memoryTotalGb ?? prev.metrics.memoryTotalGb,
            memoryUsedGb: nativeSnap.metrics?.memoryUsedGb ?? prev.metrics.memoryUsedGb,
          },
        }));
      });
    }

    return () => {
      active = false;
      unsub();
    };
  }, []);

  // Real-time system performance monitor sampling loop
  useEffect(() => {
    if (isTelemetryPaused || isClosedWeb) return;

    const timer = window.setInterval(async () => {
      tickRef.current += 1;
      const anchor = telemetryAnchorRef.current;

      if (window.rjspDesktop?.system.getLiveTelemetry) {
        try {
          const live = await window.rjspDesktop.system.getLiveTelemetry();
          if (live) {
            setTelemetryHistory((prev) => {
              const last = prev[prev.length - 1] ?? null;
              const next = computeNextTelemetrySample(
                last,
                {
                  ...anchor,
                  baseCpu: live.cpuPercent,
                  baseRamUsedGb: live.ramUsedGb,
                  ramTotalGb: live.ramTotalGb,
                  diskUsedGb: live.diskUsedGb,
                  diskTotalGb: live.diskTotalGb,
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

      setTelemetryHistory((prev) => {
        const last = prev[prev.length - 1] ?? null;
        const next = computeNextTelemetrySample(
          last,
          { ...anchor, tick: tickRef.current },
          Date.now()
        );
        return [...prev.slice(1), next];
      });
    }, sampleIntervalMs);

    return () => {
      window.clearInterval(timer);
    };
  }, [sampleIntervalMs, isTelemetryPaused, isClosedWeb]);

  const startupSummary = useMemo(
    () => calculateStartupSummary(state.startupItems),
    [state.startupItems]
  );

  const junkSummary = useMemo(
    () => calculateJunkSummary(state.junkCategories),
    [state.junkCategories]
  );

  const handleRunFullOptimize = useCallback(() => {
    if (isOptimizing) return;
    setIsOptimizing(true);
    setOptimizeProgress(18);
    setOptimizeStepLabel('Scanning temporary directories and browser caches...');

    window.setTimeout(() => {
      setOptimizeProgress(48);
      setOptimizeStepLabel('Tuning high-impact startup delays...');
    }, 180);

    window.setTimeout(() => {
      setOptimizeProgress(78);
      setOptimizeStepLabel('Trimming standby memory and flushing DNS cache...');
    }, 360);

    window.setTimeout(() => {
      if (window.rjspDesktop?.system.runFullOptimize) {
        void window.rjspDesktop.system.runFullOptimize(state);
      }
      setState((prev) => {
        const { nextState, summary } = runFullAutoOptimization(prev, new Date().toISOString());
        setLastOptSummary(summary);
        return nextState;
      });
      setOptimizeProgress(100);
      setOptimizeStepLabel('Complete');
      setIsOptimizing(false);
    }, 560);
  }, [isOptimizing, state]);

  const handleTrimMemory = useCallback(() => {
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

  const handleToggleStartupItem = useCallback((id: string) => {
    setState((prev) => {
      const updatedItems = toggleStartupItem(prev.startupItems, id);
      const nextBoot = calculateEstimatedBootSeconds(updatedItems);
      return {
        ...prev,
        startupItems: updatedItems,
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
      const optimized = autoOptimizeStartupItems(prev.startupItems);
      result = {
        disabledCount: optimized.disabledCount,
        bootSavedSeconds: optimized.bootSavedSeconds,
      };
      const nextBoot = calculateEstimatedBootSeconds(optimized.items);
      return {
        ...prev,
        startupItems: optimized.items,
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
                    ? `Disabled ${optimized.disabledCount} startup items (-${optimized.bootSavedSeconds}s boot)`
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
      junkCategories: selectSafeJunkCategories(prev.junkCategories),
    }));
  }, []);

  const handleCleanSelectedJunk = useCallback(() => {
    let summary = { cleanedBytes: 0, filesRemoved: 0 };
    setState((prev) => {
      const res = cleanSelectedJunk(prev.junkCategories);
      summary = { cleanedBytes: res.cleanedBytes, filesRemoved: res.filesRemoved };
      if (window.rjspDesktop?.system.cleanJunkCategories) {
        void window.rjspDesktop.system.cleanJunkCategories(prev.junkCategories);
      }
      return {
        ...prev,
        junkCategories: res.categories,
        metrics: {
          ...prev.metrics,
          totalSpaceFreedBytes: prev.metrics.totalSpaceFreedBytes + res.cleanedBytes,
        },
        modules: prev.modules.map((m) =>
          m.id === 'disk-hygiene' && res.cleanedBytes > 0
            ? {
                ...m,
                status: 'optimized',
                lastResult: `Cleaned ${formatBytes(res.cleanedBytes)} (${res.filesRemoved.toLocaleString()} files)`,
              }
            : m
        ),
      };
    });
    return summary;
  }, []);

  const handleRescanJunk = useCallback(() => {
    setState((prev) => ({
      ...prev,
      junkCategories: rescanJunkCategories(prev.junkCategories),
    }));
  }, []);

  const handleUninstallProgram = useCallback((programId: string): UninstallResult | null => {
    let uninstallSummary: UninstallResult | null = null;
    setState((prev) => {
      const { programs, result } = removeProgramAndLeftovers(
        prev.programs,
        programId,
        prev.settings.deepLeftoverPurge
      );
      uninstallSummary = result;
      if (!result) return prev;
      return {
        ...prev,
        programs,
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

  const handleUpdateSettings = useCallback((partial: Partial<AppSettings>) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...partial },
    }));
  }, []);

  const handleResetWorkspace = useCallback(() => {
    const fresh = createInitialToolboxState();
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
      setIsMinimizedWeb(true);
    }
  }, []);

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
    } else {
      setIsClosedWeb(true);
    }
  }, []);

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
        className="flex h-screen w-screen items-end justify-start bg-[#121316] p-6"
      >
        <button
          type="button"
          onClick={() => setIsMinimizedWeb(false)}
          className="btn-press flex items-center gap-2.5 rounded-lg border border-[#32353D] bg-[#202227] px-4 py-2.5 text-xs font-semibold text-[#F3F4F6] shadow-xl hover:bg-[#282B33]"
        >
          <img src="./icon.png" alt="" width={18} height={18} className="h-4.5 w-4.5 rounded" />
          <span>Restore RJSP Toolbox</span>
        </button>
      </div>
    );
  }

  const nativeWindowMode = isNativeElectron() || isMaximized;

  return (
    <div
      data-accent={state.settings.accent}
      className={`flex h-screen w-screen flex-col overflow-hidden bg-[#121316] ${
        nativeWindowMode ? '' : 'items-center justify-center sm:p-3'
      }`}
    >
      <div
        className={`flex h-full w-full flex-col overflow-hidden bg-[#16171A] ${
          nativeWindowMode
            ? ''
            : 'sm:max-w-[1380px] sm:rounded-xl sm:border sm:border-[#2E3138] sm:shadow-2xl'
        }`}
      >
        <TitleBar
          isMaximized={isMaximized}
          onMinimize={handleMinimize}
          onToggleMaximize={handleToggleMaximize}
          onClose={handleClose}
          onOpenSettings={() => setSettingsOpen(true)}
        />

        <TabNavigation
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          activeStartupCount={startupSummary.active}
          reclaimableJunkLabel={formatBytes(junkSummary.totalBytes)}
          installedAppsCount={state.programs.length}
        />

        <main className="flex-1 overflow-y-auto px-4 py-5 sm:px-6">
          <div className="mx-auto max-w-6xl">
            {activeTab === 'optimizer' && (
              <SystemOptimizerTab
                metrics={state.metrics}
                modules={state.modules}
                reclaimableJunkBytes={junkSummary.selectedBytes}
                highImpactStartupCount={startupSummary.highImpactActive}
                isOptimizing={isOptimizing}
                progressPercent={optimizeProgress}
                activeStepLabel={optimizeStepLabel}
                lastSummary={lastOptSummary}
                onRunFullOptimize={handleRunFullOptimize}
                onNavigateTab={setActiveTab}
              />
            )}

            {activeTab === 'monitor' && (
              <PerformanceMonitorTab
                history={telemetryHistory}
                sampleIntervalMs={sampleIntervalMs}
                isPaused={isTelemetryPaused}
                activeStartupCount={startupSummary.active}
                reclaimableJunkLabel={formatBytes(junkSummary.totalBytes)}
                onChangeInterval={setSampleIntervalMs}
                onTogglePause={() => setIsTelemetryPaused((p) => !p)}
                onTrimMemory={handleTrimMemory}
                onNavigateTab={setActiveTab}
              />
            )}

            {activeTab === 'startup' && (
              <StartupManagerTab
                items={state.startupItems}
                onToggleItem={handleToggleStartupItem}
                onAutoOptimizeStartup={handleAutoOptimizeStartup}
              />
            )}

            {activeTab === 'junk' && (
              <JunkCleanerTab
                categories={state.junkCategories}
                totalSpaceFreedBytes={state.metrics.totalSpaceFreedBytes}
                onToggleCategory={handleToggleJunkCategory}
                onSelectSafeDefaults={handleSelectSafeJunkDefaults}
                onCleanSelected={handleCleanSelectedJunk}
                onRescan={handleRescanJunk}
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
          </div>
        </main>
      </div>

      <SettingsModal
        open={settingsOpen}
        settings={state.settings}
        onUpdateSettings={handleUpdateSettings}
        onResetWorkspace={handleResetWorkspace}
        onClose={() => setSettingsOpen(false)}
      />
    </div>
  );
}
