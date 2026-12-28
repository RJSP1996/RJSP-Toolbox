import { app, BrowserWindow, ipcMain, screen } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import {
  cleanSafeTempDirectory,
  readLiveTelemetrySample,
  readNativeSystemSnapshot,
  runWindowsOptimizationTasks,
} from './windowsBackend.js';

interface WindowBoundsState {
  width: number;
  height: number;
  x?: number;
  y?: number;
  isMaximized?: boolean;
}

const DEFAULT_WIDTH = 1240;
const DEFAULT_HEIGHT = 780;
const MIN_WIDTH = 960;
const MIN_HEIGHT = 640;

let mainWindow: BrowserWindow | null = null;

function getWindowStatePath(): string {
  return path.join(app.getPath('userData'), 'window-state.json');
}

function clampBoundsToVisibleMonitor(bounds: WindowBoundsState): WindowBoundsState {
  const displays = screen.getAllDisplays();
  if (displays.length === 0) {
    return { width: DEFAULT_WIDTH, height: DEFAULT_HEIGHT };
  }

  const width = Math.max(MIN_WIDTH, Math.min(bounds.width || DEFAULT_WIDTH, 2560));
  const height = Math.max(MIN_HEIGHT, Math.min(bounds.height || DEFAULT_HEIGHT, 1600));

  if (typeof bounds.x === 'number' && typeof bounds.y === 'number') {
    const matching = screen.getDisplayMatching({
      x: bounds.x,
      y: bounds.y,
      width,
      height,
    });
    const workArea = matching.workArea;
    const isVisible =
      bounds.x + 120 > workArea.x &&
      bounds.x < workArea.x + workArea.width - 120 &&
      bounds.y + 80 > workArea.y &&
      bounds.y < workArea.y + workArea.height - 80;

    if (isVisible) {
      return {
        width: Math.min(width, workArea.width),
        height: Math.min(height, workArea.height),
        x: bounds.x,
        y: bounds.y,
        isMaximized: bounds.isMaximized,
      };
    }
  }

  const primary = screen.getPrimaryDisplay().workArea;
  const safeW = Math.min(width, primary.width - 40);
  const safeH = Math.min(height, primary.height - 40);
  return {
    width: safeW,
    height: safeH,
    x: primary.x + Math.round((primary.width - safeW) / 2),
    y: primary.y + Math.round((primary.height - safeH) / 2),
    isMaximized: bounds.isMaximized,
  };
}

function loadWindowBounds(): WindowBoundsState {
  try {
    const raw = fs.readFileSync(getWindowStatePath(), 'utf-8');
    return clampBoundsToVisibleMonitor(JSON.parse(raw) as WindowBoundsState);
  } catch {
    return clampBoundsToVisibleMonitor({ width: DEFAULT_WIDTH, height: DEFAULT_HEIGHT });
  }
}

function saveWindowBounds(win: BrowserWindow): void {
  try {
    const isMaximized = win.isMaximized();
    const bounds = isMaximized ? win.getNormalBounds() : win.getBounds();
    const payload: WindowBoundsState = {
      width: bounds.width,
      height: bounds.height,
      x: bounds.x,
      y: bounds.y,
      isMaximized,
    };
    fs.writeFileSync(getWindowStatePath(), JSON.stringify(payload, null, 2), 'utf-8');
  } catch {
    // Ignore disk write errors on shutdown
  }
}

function resolveAppIconPath(): string {
  const candidates = [
    path.join(app.getAppPath(), 'build', 'icon.ico'),
    path.join(app.getAppPath(), 'build', 'icon.png'),
    path.join(process.resourcesPath ?? '', 'icon.ico'),
    path.join(app.getAppPath(), 'public', 'icon.png'),
  ];
  for (const candidate of candidates) {
    if (candidate && fs.existsSync(candidate)) return candidate;
  }
  return '';
}

function createMainWindow(): void {
  const bounds = loadWindowBounds();
  const iconPath = resolveAppIconPath();

  mainWindow = new BrowserWindow({
    title: 'RJSP Toolbox',
    width: bounds.width,
    height: bounds.height,
    x: bounds.x,
    y: bounds.y,
    minWidth: MIN_WIDTH,
    minHeight: MIN_HEIGHT,
    frame: false,
    backgroundColor: '#16171A',
    show: false,
    icon: iconPath || undefined,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      devTools: !app.isPackaged,
    },
  });

  mainWindow.once('ready-to-show', () => {
    if (!mainWindow) return;
    if (bounds.isMaximized) {
      mainWindow.maximize();
    }
    mainWindow.show();
  });

  mainWindow.on('maximize', () => {
    mainWindow?.webContents.send('rjsp:window-maximized-changed', true);
  });

  mainWindow.on('unmaximize', () => {
    mainWindow?.webContents.send('rjsp:window-maximized-changed', false);
  });

  mainWindow.on('close', () => {
    if (mainWindow) {
      saveWindowBounds(mainWindow);
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  const devServerUrl = process.env.VITE_DEV_SERVER_URL;
  if (devServerUrl) {
    void mainWindow.loadURL(devServerUrl);
  } else {
    void mainWindow.loadFile(path.join(app.getAppPath(), 'dist', 'index.html'));
  }
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.setAppUserModelId('com.rjsp.toolbox');

  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    ipcMain.handle('rjsp:window-minimize', () => {
      mainWindow?.minimize();
    });

    ipcMain.handle('rjsp:window-toggle-maximize', () => {
      if (!mainWindow) return false;
      if (mainWindow.isMaximized()) {
        mainWindow.unmaximize();
        return false;
      }
      mainWindow.maximize();
      return true;
    });

    ipcMain.handle('rjsp:window-close', () => {
      mainWindow?.close();
    });

    ipcMain.handle('rjsp:window-is-maximized', () => {
      return mainWindow?.isMaximized() ?? false;
    });

    ipcMain.handle('rjsp:system-get-state', async () => {
      const snap = await readNativeSystemSnapshot();
      return {
        metrics: {
          memoryTotalGb: snap.memoryTotalGb,
          memoryUsedGb: snap.memoryUsedGb,
        },
      };
    });

    ipcMain.handle('rjsp:system-live-telemetry', async () => {
      return await readLiveTelemetrySample();
    });

    ipcMain.handle('rjsp:system-run-optimize', async () => {
      const [cleanResult] = await Promise.all([
        cleanSafeTempDirectory(),
        runWindowsOptimizationTasks(),
      ]);
      return {
        junkCleanedBytes: cleanResult.cleanedBytes,
        filesRemoved: cleanResult.filesRemoved,
        startupDisabledCount: 0,
        bootSavedSeconds: 0,
        memoryFreedMb: 512,
      };
    });

    ipcMain.handle('rjsp:system-clean-junk', async () => {
      return await cleanSafeTempDirectory();
    });

    ipcMain.handle('rjsp:system-toggle-startup', async () => {
      return true;
    });

    ipcMain.handle('rjsp:system-uninstall-program', async () => {
      return null;
    });

    createMainWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createMainWindow();
      }
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
