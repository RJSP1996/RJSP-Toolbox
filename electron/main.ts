import {
  app,
  BrowserWindow,
  ipcMain,
  Menu,
  nativeImage,
  Notification,
  screen,
  Tray,
} from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import type {
  InstalledProgram,
  JunkCategory,
  OperationProgressEvent,
  PowerPlanId,
  RegistryIssue,
  RepairTaskId,
  ScheduledTrayReport,
  ServiceStartupType,
  ServiceStatus,
  StartupItem,
} from '../src/core/types';
import type { ProcessPriorityClass } from '../src/core/telemetry';
import {
  applyPrivacyTweakWindows,
  cleanJunkCategoriesWindows,
  cleanRegistryIssuesWindows,
  collectLiveTelemetry,
  flushDnsCacheWindows,
  getHardwareSpecsWindows,
  getInitialNativeSnapshot,
  getInstalledSoftwareFingerprintWindows,
  getServicesAndTasksWindows,
  installWingetPackageWindows,
  killProcessWindows,
  listWingetUpdatesWindows,
  quarantinePathsWindows,
  relaunchAsAdminWindows,
  removeAppxPackageWindows,
  resetNetworkStackWindows,
  restoreBackupWindows,
  runCustomPowerShellWindows,
  runPingSweepWindows,
  runRepairTaskWindows,
  scanInstalledSoftwareSnapshotWindows,
  scanLargeAndDuplicateFilesNative,
  scanLiveJunkCategories,
  scanProgramLeftoversWindows,
  scanRegistryIssuesWindows,
  scanStorageTreemapWindows,
  setProcessPriorityWindows,
  setScheduledTaskStateWindows,
  setServiceStateWindows,
  switchDnsProviderWindows,
  switchPowerPlanWindows,
  syncWindowsLoginStartup,
  toggleStartupRegistryWindows,
  trimStandbyMemoryWindows,
  uninstallProgramWindows,
  upgradeWingetPackageWindows,
} from './windowsBackend';

interface WindowBounds {
  x?: number;
  y?: number;
  width: number;
  height: number;
  maximized?: boolean;
}

let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let isQuitting = false;
let minimizeToTrayEnabled = true;
let scheduledTimer: NodeJS.Timeout | null = null;
let lastScheduledReport: ScheduledTrayReport | null = null;
let scheduledCadenceLabel = 'Manual';
let lastSoftwareFingerprint = '';
let softwareWatchTimer: NodeJS.Timeout | null = null;
let softwareRefreshInFlight = false;
let lastFocusRefreshAt = 0;

async function syncInstalledSoftwareIfChanged(force = false): Promise<void> {
  if (process.platform !== 'win32') return;
  if (!mainWindow || mainWindow.isDestroyed() || softwareRefreshInFlight) return;
  softwareRefreshInFlight = true;
  try {
    if (!force) {
      const fp = await getInstalledSoftwareFingerprintWindows();
      if (!fp) return;
      if (lastSoftwareFingerprint && fp === lastSoftwareFingerprint) return;
      lastSoftwareFingerprint = fp;
    }
    const snap = await scanInstalledSoftwareSnapshotWindows();
    if (force) {
      const fp = await getInstalledSoftwareFingerprintWindows();
      if (fp) lastSoftwareFingerprint = fp;
    }
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('sys:installed-software-changed', snap);
    }
  } finally {
    softwareRefreshInFlight = false;
  }
}

function resolveIconPath(ext: 'ico' | 'png'): string {
  const candidates = [
    path.join(process.resourcesPath || '', `icon.${ext}`),
    path.join(__dirname, '..', 'build', `icon.${ext}`),
    path.join(app.getAppPath(), 'build', `icon.${ext}`),
  ];
  for (const candidate of candidates) {
    if (candidate && fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return candidates[1];
}

function getBoundsFile(): string {
  return path.join(app.getPath('userData'), 'window-bounds.json');
}

function computeSafeMinSize(area: Electron.Rectangle): { minWidth: number; minHeight: number } {
  const minWidth = Math.min(860, Math.max(560, Math.floor(area.width * 0.7)));
  const minHeight = Math.min(600, Math.max(460, Math.floor(area.height * 0.74)));
  return { minWidth, minHeight };
}

function clampBoundsToArea(
  bounds: { x?: number; y?: number; width: number; height: number },
  area: Electron.Rectangle
): { x: number; y: number; width: number; height: number } {
  const { minWidth, minHeight } = computeSafeMinSize(area);
  const width = Math.min(area.width, Math.max(minWidth, bounds.width));
  const height = Math.min(area.height, Math.max(minHeight, bounds.height));
  const defaultX = area.x + Math.round((area.width - width) / 2);
  const defaultY = area.y + Math.round((area.height - height) / 2);
  const x =
    typeof bounds.x === 'number'
      ? Math.max(area.x, Math.min(bounds.x, area.x + area.width - width))
      : defaultX;
  const y =
    typeof bounds.y === 'number'
      ? Math.max(area.y, Math.min(bounds.y, area.y + area.height - height))
      : defaultY;
  return { x, y, width, height };
}

function loadSafeWindowBounds(): WindowBounds {
  const primaryDisplay = screen.getPrimaryDisplay();
  const work = primaryDisplay.workArea;
  const fallbackWidth = Math.min(1480, Math.round(work.width * 0.86));
  const fallbackHeight = Math.min(940, Math.round(work.height * 0.88));
  const clampedFallback = clampBoundsToArea(
    { width: fallbackWidth, height: fallbackHeight },
    work
  );
  const fallback: WindowBounds = {
    ...clampedFallback,
    maximized: false,
  };

  try {
    const file = getBoundsFile();
    if (!fs.existsSync(file)) return fallback;
    const saved = JSON.parse(fs.readFileSync(file, 'utf-8')) as WindowBounds;
    if (typeof saved.width !== 'number' || typeof saved.height !== 'number') {
      return fallback;
    }

    const targetDisplay =
      typeof saved.x === 'number' && typeof saved.y === 'number'
        ? screen.getDisplayMatching({
            x: saved.x,
            y: saved.y,
            width: Math.max(400, saved.width),
            height: Math.max(300, saved.height),
          })
        : primaryDisplay;

    const clamped = clampBoundsToArea(saved, targetDisplay.workArea);
    return { ...clamped, maximized: Boolean(saved.maximized) };
  } catch {
    return fallback;
  }
}

function adaptWindowToCurrentDisplay(win: BrowserWindow): void {
  if (win.isDestroyed()) return;
  const bounds = win.isMaximized() ? win.getNormalBounds() : win.getBounds();
  const display = screen.getDisplayMatching(bounds);
  const area = display.workArea;
  const { minWidth, minHeight } = computeSafeMinSize(area);
  win.setMinimumSize(minWidth, minHeight);

  if (win.isMaximized() || win.isMinimized()) return;
  const clamped = clampBoundsToArea(bounds, area);
  if (
    clamped.x !== bounds.x ||
    clamped.y !== bounds.y ||
    clamped.width !== bounds.width ||
    clamped.height !== bounds.height
  ) {
    win.setBounds(clamped);
  }
}

let boundsSaveTimer: NodeJS.Timeout | null = null;

function saveWindowBounds(win: BrowserWindow, immediate = false): void {
  const flush = () => {
    try {
      if (win.isDestroyed()) return;
      const maximized = win.isMaximized();
      const bounds = maximized ? win.getNormalBounds() : win.getBounds();
      fs.writeFileSync(
        getBoundsFile(),
        JSON.stringify({ ...bounds, maximized }, null, 2),
        'utf-8'
      );
    } catch {
      // Ignore persistence errors
    }
  };

  if (boundsSaveTimer) {
    clearTimeout(boundsSaveTimer);
    boundsSaveTimer = null;
  }
  if (immediate) {
    flush();
  } else {
    boundsSaveTimer = setTimeout(flush, 250);
  }
}

function emitProgress(event: OperationProgressEvent): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('sys:operation-progress', event);
  }
}

function formatTrayBytes(bytes: number): string {
  if (bytes <= 0) return '0 B';
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(0)} KB`;
  if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
}

function updateTrayMenu(): void {
  if (!tray) return;
  const statusLabel = lastScheduledReport
    ? `Last Auto-Clean: ${formatTrayBytes(lastScheduledReport.cleanedBytes)} · ${lastScheduledReport.trimmedMb} MB RAM`
    : `Schedule: ${scheduledCadenceLabel}`;

  const menu = Menu.buildFromTemplate([
    {
      label: 'Open RJSP Toolbox',
      click: () => {
        mainWindow?.show();
        mainWindow?.focus();
      },
    },
    {
      label: statusLabel,
      enabled: false,
    },
    { type: 'separator' },
    {
      label: 'Run Scheduled Cleanup Now',
      click: () => {
        void performScheduledCleanup('tray-manual');
      },
    },
    {
      label: 'Quick Trim Memory',
      click: () => {
        void trimStandbyMemoryWindows();
      },
    },
    { type: 'separator' },
    {
      label: 'Quit RJSP Toolbox',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);
  tray.setContextMenu(menu);
}

async function performScheduledCleanup(_trigger: 'timer' | 'tray-manual'): Promise<void> {
  const junkRes = await cleanJunkCategoriesWindows(
    {
      paths: ['%TEMP%', '%LOCALAPPDATA%\\Microsoft\\Windows\\WER\\ReportQueue'],
      useRecycleBin: true,
    },
    emitProgress
  );
  const ramRes = await trimStandbyMemoryWindows();
  const report: ScheduledTrayReport = {
    timestamp: new Date().toISOString(),
    cleanedBytes: junkRes.cleanedBytes,
    filesRemoved: junkRes.filesRemoved,
    skippedLockedCount: junkRes.skippedLockedCount,
    trimmedMb: ramRes.trimmedMb,
  };
  lastScheduledReport = report;
  updateTrayMenu();
  if (tray) {
    tray.setToolTip(
      `RJSP Toolbox · Last clean ${formatTrayBytes(report.cleanedBytes)} · ${report.trimmedMb} MB RAM`
    );
  }
  if (Notification.isSupported()) {
    new Notification({
      title: 'RJSP Toolbox · Background Maintenance Complete',
      body: `Quarantined ${formatTrayBytes(report.cleanedBytes)} (${report.filesRemoved} files) and trimmed ${report.trimmedMb} MB standby RAM.`,
      icon: resolveIconPath('png'),
    }).show();
  }
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('sys:scheduled-cleanup-done', report);
  }
}

function setupTray(): void {
  if (tray) return;
  const pngPath = resolveIconPath('png');
  const icon = nativeImage.createFromPath(pngPath).resize({ width: 16, height: 16 });
  tray = new Tray(icon);
  tray.setToolTip('RJSP Toolbox · Automated System Optimizer');
  updateTrayMenu();
  tray.on('double-click', () => {
    mainWindow?.show();
    mainWindow?.focus();
  });
}

function createWindow(): void {
  const startMinimized = process.argv.includes('--minimized-tray');
  const bounds = loadSafeWindowBounds();
  const activeDisplay = screen.getDisplayMatching({
    x: bounds.x ?? 0,
    y: bounds.y ?? 0,
    width: bounds.width,
    height: bounds.height,
  });
  const { minWidth, minHeight } = computeSafeMinSize(activeDisplay.workArea);
  const iconPath = resolveIconPath(process.platform === 'win32' ? 'ico' : 'png');

  mainWindow = new BrowserWindow({
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    minWidth,
    minHeight,
    frame: false,
    show: false,
    backgroundColor: '#16171A',
    icon: iconPath,
    title: 'RJSP Toolbox',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  if (bounds.maximized) {
    mainWindow.maximize();
  }

  const indexHtml = path.join(__dirname, '..', 'dist', 'index.html');
  void mainWindow.loadFile(indexHtml);

  mainWindow.once('ready-to-show', () => {
    if (mainWindow) {
      adaptWindowToCurrentDisplay(mainWindow);
    }
    if (!startMinimized) {
      mainWindow?.show();
    }
  });

  mainWindow.on('maximize', () => {
    mainWindow?.webContents.send('window:maximize-changed', true);
  });
  mainWindow.on('unmaximize', () => {
    if (mainWindow) adaptWindowToCurrentDisplay(mainWindow);
    mainWindow?.webContents.send('window:maximize-changed', false);
  });
  mainWindow.on('resize', () => {
    if (mainWindow && !mainWindow.isMinimized()) saveWindowBounds(mainWindow, false);
  });
  mainWindow.on('move', () => {
    if (mainWindow && !mainWindow.isMinimized()) saveWindowBounds(mainWindow, false);
  });
  mainWindow.on('moved', () => {
    if (mainWindow) adaptWindowToCurrentDisplay(mainWindow);
  });
  mainWindow.on('focus', () => {
    const now = Date.now();
    if (now - lastFocusRefreshAt > 2500) {
      lastFocusRefreshAt = now;
      void syncInstalledSoftwareIfChanged(false);
    }
  });
  mainWindow.on('close', (e) => {
    if (mainWindow) saveWindowBounds(mainWindow, true);
    if (!isQuitting && minimizeToTrayEnabled) {
      e.preventDefault();
      mainWindow?.hide();
    }
  });
}

const gotSingleLock = app.requestSingleInstanceLock();
if (!gotSingleLock) {
  app.quit();
} else {
  app.setAppUserModelId('com.rjsp.toolbox');

  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });

  void app.whenReady().then(() => {
    setupTray();
    createWindow();

    // Auto-adapt window dimensions and min-size if monitor resolution, DPI scaling, or display layout changes
    const handleDisplayChange = () => {
      if (mainWindow) adaptWindowToCurrentDisplay(mainWindow);
    };
    screen.on('display-metrics-changed', handleDisplayChange);
    screen.on('display-added', handleDisplayChange);
    screen.on('display-removed', handleDisplayChange);

    // Window control IPC
    ipcMain.handle('window:minimize', () => {
      mainWindow?.minimize();
    });
    ipcMain.handle('window:toggle-maximize', () => {
      if (!mainWindow) return false;
      if (mainWindow.isMaximized()) mainWindow.unmaximize();
      else mainWindow.maximize();
      return mainWindow.isMaximized();
    });
    ipcMain.handle('window:close', () => {
      if (minimizeToTrayEnabled && !isQuitting) {
        mainWindow?.hide();
      } else {
        isQuitting = true;
        mainWindow?.close();
      }
    });
    ipcMain.handle('window:is-maximized', () => mainWindow?.isMaximized() ?? false);

    // Native Windows automation IPC
    ipcMain.handle('sys:initial-state', async () => {
      const snap = await getInitialNativeSnapshot();
      if (process.platform === 'win32') {
        void getInstalledSoftwareFingerprintWindows().then((fp) => {
          if (fp) lastSoftwareFingerprint = fp;
        });
      }
      return snap;
    });
    ipcMain.handle('sys:refresh-installed-software', async () => {
      const snap = await scanInstalledSoftwareSnapshotWindows();
      if (process.platform === 'win32') {
        const fp = await getInstalledSoftwareFingerprintWindows();
        if (fp) lastSoftwareFingerprint = fp;
      }
      return snap;
    });
    ipcMain.handle('sys:relaunch-admin', async () => {
      app.releaseSingleInstanceLock();
      const res = await relaunchAsAdminWindows(app.getAppPath());
      if (res.ok) {
        isQuitting = true;
        setTimeout(() => app.quit(), 150);
      } else {
        app.requestSingleInstanceLock();
      }
      return res;
    });
    ipcMain.handle('sys:live-telemetry', async () => collectLiveTelemetry());

    if (softwareWatchTimer) clearInterval(softwareWatchTimer);
    softwareWatchTimer = setInterval(() => {
      if (
        process.platform === 'win32' &&
        mainWindow &&
        !mainWindow.isDestroyed() &&
        mainWindow.isVisible() &&
        !mainWindow.isMinimized()
      ) {
        void syncInstalledSoftwareIfChanged(false);
      }
    }, 5000);
    ipcMain.handle(
      'sys:sync-tray-schedule',
      async (
        _ev,
        opts: { minimizeToTray: boolean; scheduledCleanup: string; launchAtStartupMinimized: boolean }
      ) => {
        minimizeToTrayEnabled = opts.minimizeToTray;
        scheduledCadenceLabel =
          opts.scheduledCleanup === '6h'
            ? 'Every 6h'
            : opts.scheduledCleanup === 'daily'
              ? 'Daily'
              : 'Manual';
        updateTrayMenu();
        await syncWindowsLoginStartup(opts.launchAtStartupMinimized);

        if (scheduledTimer) {
          clearInterval(scheduledTimer);
          scheduledTimer = null;
        }
        const cadenceMs =
          opts.scheduledCleanup === '6h'
            ? 6 * 3600 * 1000
            : opts.scheduledCleanup === 'daily'
              ? 24 * 3600 * 1000
              : 0;
        if (cadenceMs > 0) {
          scheduledTimer = setInterval(() => {
            void performScheduledCleanup('timer');
          }, cadenceMs);
        }
      }
    );

    ipcMain.handle('sys:run-full-optimize', async (_ev, opts: { useRecycleBin: boolean }) => {
      await cleanJunkCategoriesWindows(
        { paths: ['%TEMP%'], useRecycleBin: opts.useRecycleBin },
        emitProgress
      );
      await trimStandbyMemoryWindows();
    });
    ipcMain.handle('sys:trim-memory', async () => trimStandbyMemoryWindows());
    ipcMain.handle('sys:kill-process', async (_ev, pid: number) => killProcessWindows(pid));
    ipcMain.handle(
      'sys:set-process-priority',
      async (_ev, opts: { pid: number; priority: ProcessPriorityClass }) =>
        setProcessPriorityWindows(opts.pid, opts.priority)
    );
    ipcMain.handle('sys:toggle-startup', async (_ev, item: StartupItem) =>
      toggleStartupRegistryWindows(item)
    );
    ipcMain.handle(
      'sys:clean-junk',
      async (
        _ev,
        opts: { paths: string[]; useRecycleBin: boolean; categories?: JunkCategory[] }
      ) => cleanJunkCategoriesWindows(opts, emitProgress)
    );
    ipcMain.handle('sys:rescan-junk', async () => scanLiveJunkCategories());
    ipcMain.handle('sys:scan-registry', async () => scanRegistryIssuesWindows(emitProgress));
    ipcMain.handle(
      'sys:clean-registry',
      async (_ev, opts: { issues: RegistryIssue[]; backupRegistry: boolean }) =>
        cleanRegistryIssuesWindows(opts)
    );
    ipcMain.handle('sys:scan-large-duplicates', async (_ev, folders: string[]) =>
      scanLargeAndDuplicateFilesNative(folders)
    );
    ipcMain.handle(
      'sys:quarantine-paths',
      async (_ev, opts: { paths: string[]; useRecycleBin: boolean }) =>
        quarantinePathsWindows(opts.paths, opts.useRecycleBin)
    );
    ipcMain.handle(
      'sys:switch-power-plan',
      async (_ev, opts: { planId: PowerPlanId; guid: string }) =>
        switchPowerPlanWindows(opts.planId, opts.guid)
    );
    ipcMain.handle(
      'sys:apply-privacy-tweak',
      async (_ev, opts: { tweakId: string; enabled: boolean }) =>
        applyPrivacyTweakWindows(opts.tweakId, opts.enabled)
    );
    ipcMain.handle('sys:remove-appx', async (_ev, packageFullName: string) =>
      removeAppxPackageWindows(packageFullName)
    );
    ipcMain.handle('sys:scan-program-leftovers', async (_ev, program: InstalledProgram) =>
      scanProgramLeftoversWindows(program)
    );
    ipcMain.handle('sys:uninstall-program', async (_ev, opts) => uninstallProgramWindows(opts));
    ipcMain.handle('sys:restore-backup', async (_ev, backupPath: string) =>
      restoreBackupWindows(backupPath)
    );
    ipcMain.handle(
      'sys:switch-dns',
      async (_ev, opts: { primary: string; secondary: string; isDhcp: boolean }) =>
        switchDnsProviderWindows(opts.primary, opts.secondary, opts.isDhcp)
    );
    ipcMain.handle('sys:flush-dns', async () => flushDnsCacheWindows());
    ipcMain.handle('sys:reset-network-stack', async () => resetNetworkStackWindows());
    ipcMain.handle('sys:ping-sweep', async (_ev, activeDnsHost: string) =>
      runPingSweepWindows(activeDnsHost)
    );
    ipcMain.handle('sys:run-repair-task', async (_ev, taskId: RepairTaskId) =>
      runRepairTaskWindows(taskId, emitProgress)
    );
    ipcMain.handle('sys:hardware-specs', async () => getHardwareSpecsWindows());
    ipcMain.handle('sys:services-tasks', async () => getServicesAndTasksWindows());
    ipcMain.handle(
      'sys:set-service-state',
      async (_ev, opts: { name: string; status?: ServiceStatus; startupType?: ServiceStartupType }) =>
        setServiceStateWindows(opts)
    );
    ipcMain.handle(
      'sys:set-scheduled-task',
      async (_ev, opts: { taskPath: string; enabled: boolean }) =>
        setScheduledTaskStateWindows(opts)
    );
    ipcMain.handle('sys:winget-list', async () => listWingetUpdatesWindows());
    ipcMain.handle('sys:winget-upgrade', async (_ev, packageId: string) =>
      upgradeWingetPackageWindows(packageId)
    );
    ipcMain.handle('sys:winget-install', async (_ev, packageId: string) =>
      installWingetPackageWindows(packageId)
    );
    ipcMain.handle('sys:scan-storage-treemap', async (_ev, rootPath: string) =>
      scanStorageTreemapWindows(rootPath)
    );
    ipcMain.handle('sys:run-powershell', async (_ev, script: string) =>
      runCustomPowerShellWindows(script)
    );
    ipcMain.handle(
      'sys:update-tray-status',
      async (_ev, opts: { tooltip: string; healthScore: number }) => {
        if (tray && opts?.tooltip) {
          tray.setToolTip(opts.tooltip);
        }
      }
    );
    ipcMain.handle('sys:toast', async (_ev, opts: { title: string; body: string }) => {
      if (Notification.isSupported()) {
        new Notification({
          title: opts.title,
          body: opts.body,
          icon: resolveIconPath('png'),
        }).show();
      }
    });
  });

  app.on('before-quit', () => {
    isQuitting = true;
    if (scheduledTimer) clearInterval(scheduledTimer);
    if (softwareWatchTimer) {
      clearInterval(softwareWatchTimer);
      softwareWatchTimer = null;
    }
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin' && !minimizeToTrayEnabled) {
      app.quit();
    }
  });
}
