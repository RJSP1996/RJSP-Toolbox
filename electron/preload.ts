import { contextBridge, ipcRenderer } from 'electron';
import type { DesktopBridgeApi } from '../src/services/desktopBridge';

const api: DesktopBridgeApi = {
  isNativeDesktop: true,
  platform: process.platform,
  windowControls: {
    minimize: () => ipcRenderer.invoke('window:minimize'),
    toggleMaximize: () => ipcRenderer.invoke('window:toggle-maximize'),
    close: () => ipcRenderer.invoke('window:close'),
    isMaximized: () => ipcRenderer.invoke('window:is-maximized'),
    onMaximizeChange: (cb) => {
      const listener = (_ev: Electron.IpcRendererEvent, maximized: boolean) => cb(maximized);
      ipcRenderer.on('window:maximize-changed', listener);
      return () => ipcRenderer.removeListener('window:maximize-changed', listener);
    },
  },
  system: {
    getInitialState: () => ipcRenderer.invoke('sys:initial-state'),
    refreshInstalledSoftware: () => ipcRenderer.invoke('sys:refresh-installed-software'),
    onInstalledSoftwareChanged: (cb) => {
      const listener = (_ev: Electron.IpcRendererEvent, snapshot: unknown) =>
        cb(snapshot as Parameters<typeof cb>[0]);
      ipcRenderer.on('sys:installed-software-changed', listener);
      return () => ipcRenderer.removeListener('sys:installed-software-changed', listener);
    },
    relaunchAsAdmin: () => ipcRenderer.invoke('sys:relaunch-admin'),
    getLiveTelemetry: () => ipcRenderer.invoke('sys:live-telemetry'),
    syncTraySchedule: (opts) => ipcRenderer.invoke('sys:sync-tray-schedule', opts),
    onScheduledCleanup: (cb) => {
      const listener = (_ev: Electron.IpcRendererEvent, report: unknown) =>
        cb(report as Parameters<typeof cb>[0]);
      ipcRenderer.on('sys:scheduled-cleanup-done', listener);
      return () => ipcRenderer.removeListener('sys:scheduled-cleanup-done', listener);
    },
    onOperationProgress: (cb) => {
      const listener = (_ev: Electron.IpcRendererEvent, ev: unknown) =>
        cb(ev as Parameters<typeof cb>[0]);
      ipcRenderer.on('sys:operation-progress', listener);
      return () => ipcRenderer.removeListener('sys:operation-progress', listener);
    },
    runFullOptimize: (opts) => ipcRenderer.invoke('sys:run-full-optimize', opts),
    trimMemory: () => ipcRenderer.invoke('sys:trim-memory'),
    killProcess: (pid) => ipcRenderer.invoke('sys:kill-process', pid),
    setProcessPriority: (opts) => ipcRenderer.invoke('sys:set-process-priority', opts),
    toggleStartupItem: (item) => ipcRenderer.invoke('sys:toggle-startup', item),
    cleanJunkCategories: (opts) => ipcRenderer.invoke('sys:clean-junk', opts),
    rescanJunk: () => ipcRenderer.invoke('sys:rescan-junk'),
    scanRegistryIssues: () => ipcRenderer.invoke('sys:scan-registry'),
    cleanRegistryIssues: (opts) => ipcRenderer.invoke('sys:clean-registry', opts),
    scanLargeAndDuplicates: (folders) => ipcRenderer.invoke('sys:scan-large-duplicates', folders),
    quarantineFilePaths: (opts) => ipcRenderer.invoke('sys:quarantine-paths', opts),
    switchPowerPlan: (opts) => ipcRenderer.invoke('sys:switch-power-plan', opts),
    applyPrivacyTweak: (opts) => ipcRenderer.invoke('sys:apply-privacy-tweak', opts),
    removeAppxPackage: (packageFullName) => ipcRenderer.invoke('sys:remove-appx', packageFullName),
    scanProgramLeftovers: (program) => ipcRenderer.invoke('sys:scan-program-leftovers', program),
    uninstallProgram: (opts) => ipcRenderer.invoke('sys:uninstall-program', opts),
    restoreBackup: (backupPath) => ipcRenderer.invoke('sys:restore-backup', backupPath),
    switchDnsProvider: (opts) => ipcRenderer.invoke('sys:switch-dns', opts),
    flushDnsCache: () => ipcRenderer.invoke('sys:flush-dns'),
    resetNetworkStack: () => ipcRenderer.invoke('sys:reset-network-stack'),
    runPingSweep: (activeDnsHost) => ipcRenderer.invoke('sys:ping-sweep', activeDnsHost),
    runRepairTask: (taskId) => ipcRenderer.invoke('sys:run-repair-task', taskId),
    getHardwareSpecs: () => ipcRenderer.invoke('sys:hardware-specs'),
    showToastNotification: (opts) => ipcRenderer.invoke('sys:toast', opts),
    getServicesAndTasks: () => ipcRenderer.invoke('sys:services-tasks'),
    setServiceState: (opts) => ipcRenderer.invoke('sys:set-service-state', opts),
    setScheduledTaskState: (opts) => ipcRenderer.invoke('sys:set-scheduled-task', opts),
    listWingetUpdates: () => ipcRenderer.invoke('sys:winget-list'),
    upgradeWingetPackage: (packageId) => ipcRenderer.invoke('sys:winget-upgrade', packageId),
    installWingetPackage: (packageId) => ipcRenderer.invoke('sys:winget-install', packageId),
    scanStorageTreemap: (rootPath) => ipcRenderer.invoke('sys:scan-storage-treemap', rootPath),
    runCustomPowerShell: (script) => ipcRenderer.invoke('sys:run-powershell', script),
    updateTrayStatus: (opts) => ipcRenderer.invoke('sys:update-tray-status', opts),
  },
};

contextBridge.exposeInMainWorld('rjspDesktop', api);
