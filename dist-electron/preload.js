"use strict";

// electron/preload.ts
var import_electron = require("electron");
var api = {
  isNativeDesktop: true,
  platform: process.platform,
  windowControls: {
    minimize: () => import_electron.ipcRenderer.invoke("window:minimize"),
    toggleMaximize: () => import_electron.ipcRenderer.invoke("window:toggle-maximize"),
    close: () => import_electron.ipcRenderer.invoke("window:close"),
    isMaximized: () => import_electron.ipcRenderer.invoke("window:is-maximized"),
    onMaximizeChange: (cb) => {
      const listener = (_ev, maximized) => cb(maximized);
      import_electron.ipcRenderer.on("window:maximize-changed", listener);
      return () => import_electron.ipcRenderer.removeListener("window:maximize-changed", listener);
    }
  },
  system: {
    getInitialState: () => import_electron.ipcRenderer.invoke("sys:initial-state"),
    refreshInstalledSoftware: () => import_electron.ipcRenderer.invoke("sys:refresh-installed-software"),
    onInstalledSoftwareChanged: (cb) => {
      const listener = (_ev, snapshot) => cb(snapshot);
      import_electron.ipcRenderer.on("sys:installed-software-changed", listener);
      return () => import_electron.ipcRenderer.removeListener("sys:installed-software-changed", listener);
    },
    relaunchAsAdmin: () => import_electron.ipcRenderer.invoke("sys:relaunch-admin"),
    getLiveTelemetry: () => import_electron.ipcRenderer.invoke("sys:live-telemetry"),
    syncTraySchedule: (opts) => import_electron.ipcRenderer.invoke("sys:sync-tray-schedule", opts),
    onScheduledCleanup: (cb) => {
      const listener = (_ev, report) => cb(report);
      import_electron.ipcRenderer.on("sys:scheduled-cleanup-done", listener);
      return () => import_electron.ipcRenderer.removeListener("sys:scheduled-cleanup-done", listener);
    },
    onOperationProgress: (cb) => {
      const listener = (_ev, ev) => cb(ev);
      import_electron.ipcRenderer.on("sys:operation-progress", listener);
      return () => import_electron.ipcRenderer.removeListener("sys:operation-progress", listener);
    },
    runFullOptimize: (opts) => import_electron.ipcRenderer.invoke("sys:run-full-optimize", opts),
    trimMemory: () => import_electron.ipcRenderer.invoke("sys:trim-memory"),
    killProcess: (pid) => import_electron.ipcRenderer.invoke("sys:kill-process", pid),
    setProcessPriority: (opts) => import_electron.ipcRenderer.invoke("sys:set-process-priority", opts),
    toggleStartupItem: (item) => import_electron.ipcRenderer.invoke("sys:toggle-startup", item),
    cleanJunkCategories: (opts) => import_electron.ipcRenderer.invoke("sys:clean-junk", opts),
    rescanJunk: () => import_electron.ipcRenderer.invoke("sys:rescan-junk"),
    scanRegistryIssues: () => import_electron.ipcRenderer.invoke("sys:scan-registry"),
    cleanRegistryIssues: (opts) => import_electron.ipcRenderer.invoke("sys:clean-registry", opts),
    scanLargeAndDuplicates: (folders) => import_electron.ipcRenderer.invoke("sys:scan-large-duplicates", folders),
    quarantineFilePaths: (opts) => import_electron.ipcRenderer.invoke("sys:quarantine-paths", opts),
    switchPowerPlan: (opts) => import_electron.ipcRenderer.invoke("sys:switch-power-plan", opts),
    applyPrivacyTweak: (opts) => import_electron.ipcRenderer.invoke("sys:apply-privacy-tweak", opts),
    removeAppxPackage: (packageFullName) => import_electron.ipcRenderer.invoke("sys:remove-appx", packageFullName),
    scanProgramLeftovers: (program) => import_electron.ipcRenderer.invoke("sys:scan-program-leftovers", program),
    uninstallProgram: (opts) => import_electron.ipcRenderer.invoke("sys:uninstall-program", opts),
    restoreBackup: (backupPath) => import_electron.ipcRenderer.invoke("sys:restore-backup", backupPath),
    switchDnsProvider: (opts) => import_electron.ipcRenderer.invoke("sys:switch-dns", opts),
    flushDnsCache: () => import_electron.ipcRenderer.invoke("sys:flush-dns"),
    resetNetworkStack: () => import_electron.ipcRenderer.invoke("sys:reset-network-stack"),
    runPingSweep: (activeDnsHost) => import_electron.ipcRenderer.invoke("sys:ping-sweep", activeDnsHost),
    runRepairTask: (taskId) => import_electron.ipcRenderer.invoke("sys:run-repair-task", taskId),
    getHardwareSpecs: () => import_electron.ipcRenderer.invoke("sys:hardware-specs"),
    showToastNotification: (opts) => import_electron.ipcRenderer.invoke("sys:toast", opts),
    getServicesAndTasks: () => import_electron.ipcRenderer.invoke("sys:services-tasks"),
    setServiceState: (opts) => import_electron.ipcRenderer.invoke("sys:set-service-state", opts),
    setScheduledTaskState: (opts) => import_electron.ipcRenderer.invoke("sys:set-scheduled-task", opts),
    listWingetUpdates: () => import_electron.ipcRenderer.invoke("sys:winget-list"),
    upgradeWingetPackage: (packageId) => import_electron.ipcRenderer.invoke("sys:winget-upgrade", packageId),
    installWingetPackage: (packageId) => import_electron.ipcRenderer.invoke("sys:winget-install", packageId),
    scanStorageTreemap: (rootPath) => import_electron.ipcRenderer.invoke("sys:scan-storage-treemap", rootPath),
    runCustomPowerShell: (script) => import_electron.ipcRenderer.invoke("sys:run-powershell", script),
    updateTrayStatus: (opts) => import_electron.ipcRenderer.invoke("sys:update-tray-status", opts)
  }
};
import_electron.contextBridge.exposeInMainWorld("rjspDesktop", api);
