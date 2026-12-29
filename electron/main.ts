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
  PowerPlanId,
  RepairTaskId,
  ServiceStartupType,
  ServiceStatus,
  StartupItem,
} from '../src/core/types';
import type { ProcessPriorityClass } from '../src/core/telemetry';
import {
  applyPrivacyTweakWindows,
  collectLiveTelemetry,
  flushDnsCacheWindows,
  getHardwareSpecsWindows,
  getInitialNativeSnapshot,
  getServicesAndTasksWindows,
  installWingetPackageWindows,
  killProcessWindows,
  listWingetUpdatesWindows,
  quarantinePathsWindows,
  removeAppxPackageWindows,
  resetNetworkStackWindows,
  restoreBackupWindows,
  runCustomPowerShellWindows,
  runPingSweepWindows,
  runRepairTaskWindows,
  scanLargeAndDuplicateFilesNative,
  scanLiveJunkCategories,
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

function loadSafeWindowBounds(): WindowBounds {
  const primaryDisplay = screen.getPrimaryDisplay();
  const work = primaryDisplay.workArea;
  const fallback: WindowBounds = {
    width: Math.min(1280, Math.max(960, Math.round(work.width * 0.82))),
    height: Math.min(840, Math.max(660, Math.round(work.height * 0.84))),
    maximized: false,
  };

  try {
    const file = getBoundsFile();
    if (!fs.existsSync(file)) return fallback;
    const saved = JSON.parse(fs.readFileSync(file, 'utf-8')) as WindowBounds;
    if (typeof saved.width !== 'number' || typeof saved.height !== 'number') {
      return fallback;
    }

    const width = Math.max(920, Math.min(saved.width, work.width));
    const height = Math.max(640, Math.min(saved.height, work.height));

    if (typeof saved.x === 'number' && typeof saved.y === 'number') {
      const targetDisplay = screen.getDisplayMatching({
        x: saved.x,
        y: saved.y,
        width,
        height,
      });
      const area = targetDisplay.workArea;
      const inBoundsX = saved.x >= area.x - 40 && saved.x + 180 <= area.x + area.width;
      const inBoundsY = saved.y >= area.y - 20 && saved.y + 120 <= area.y + area.height;
      if (inBoundsX && inBoundsY) {
        return { x: saved.x, y: saved.y, width, height, maximized: saved.maximized };
      }
    }
    return { width, height, maximized: saved.maximized };
  } catch {
    return fallback;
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

function setupTray(): void {
  if (tray) return;
  const pngPath = resolveIconPath('png');
  const icon = nativeImage.createFromPath(pngPath).resize({ width: 16, height: 16 });
  tray = new Tray(icon);
  tray.setToolTip('RJSP Toolbox · Automated System Optimizer');
  const menu = Menu.buildFromTemplate([
    {
      label: 'Open RJSP Toolbox',
      click: () => {
        mainWindow?.show();
        mainWindow?.focus();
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
  tray.on('double-click', () => {
    mainWindow?.show();
    mainWindow?.focus();
  });
}

function createWindow(): void {
  const startMinimized = process.argv.includes('--minimized-tray');
  const bounds = loadSafeWindowBounds();
  const iconPath = resolveIconPath(process.platform === 'win32' ? 'ico' : 'png');

  mainWindow = new BrowserWindow({
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    minWidth: 920,
    minHeight: 640,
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
    if (!startMinimized) {
      mainWindow?.show();
    }
  });

  mainWindow.on('maximize', () => {
    mainWindow?.webContents.send('window:maximize-changed', true);
  });
  mainWindow.on('unmaximize', () => {
    mainWindow?.webContents.send('window:maximize-changed', false);
  });
  mainWindow.on('resize', () => {
    if (mainWindow && !mainWindow.isMinimized()) saveWindowBounds(mainWindow, false);
  });
  mainWindow.on('move', () => {
    if (mainWindow && !mainWindow.isMinimized()) saveWindowBounds(mainWindow, false);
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
    ipcMain.handle('sys:initial-state', async () => getInitialNativeSnapshot());
    ipcMain.handle('sys:live-telemetry', async () => collectLiveTelemetry());
    ipcMain.handle(
      'sys:sync-tray-schedule',
      async (
        _ev,
        opts: { minimizeToTray: boolean; scheduledCleanup: string; launchAtStartupMinimized: boolean }
      ) => {
        minimizeToTrayEnabled = opts.minimizeToTray;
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
          scheduledTimer = setInterval(async () => {
            await quarantinePathsWindows(['%TEMP%'], true);
            await trimStandbyMemoryWindows();
            mainWindow?.webContents.send('sys:scheduled-cleanup-done', new Date().toISOString());
          }, cadenceMs);
        }
      }
    );

    ipcMain.handle('sys:run-full-optimize', async (_ev, opts: { useRecycleBin: boolean }) => {
      await quarantinePathsWindows(['%TEMP%'], opts.useRecycleBin);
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
      async (_ev, opts: { paths: string[]; useRecycleBin: boolean }) =>
        quarantinePathsWindows(opts.paths, opts.useRecycleBin)
    );
    ipcMain.handle('sys:rescan-junk', async () => scanLiveJunkCategories());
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
      runRepairTaskWindows(taskId)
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
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin' && !minimizeToTrayEnabled) {
      app.quit();
    }
  });
}
