import { contextBridge, ipcRenderer } from 'electron';

const desktopApi = {
  isNativeDesktop: true,
  platform: process.platform,
  windowControls: {
    minimize: (): Promise<void> => ipcRenderer.invoke('rjsp:window-minimize'),
    toggleMaximize: (): Promise<boolean> => ipcRenderer.invoke('rjsp:window-toggle-maximize'),
    close: (): Promise<void> => ipcRenderer.invoke('rjsp:window-close'),
    isMaximized: (): Promise<boolean> => ipcRenderer.invoke('rjsp:window-is-maximized'),
    onMaximizeChange: (callback: (maximized: boolean) => void): (() => void) => {
      const listener = (_event: Electron.IpcRendererEvent, value: boolean) => callback(value);
      ipcRenderer.on('rjsp:window-maximized-changed', listener);
      return () => {
        ipcRenderer.removeListener('rjsp:window-maximized-changed', listener);
      };
    },
  },
  system: {
    getInitialState: () => ipcRenderer.invoke('rjsp:system-get-state'),
    getLiveTelemetry: () => ipcRenderer.invoke('rjsp:system-live-telemetry'),
    runFullOptimize: () => ipcRenderer.invoke('rjsp:system-run-optimize'),
    toggleStartupItem: (item: unknown) => ipcRenderer.invoke('rjsp:system-toggle-startup', item),
    cleanJunkCategories: (categories: unknown) => ipcRenderer.invoke('rjsp:system-clean-junk', categories),
    uninstallProgram: (program: unknown, purgeLeftovers: boolean) =>
      ipcRenderer.invoke('rjsp:system-uninstall-program', { program, purgeLeftovers }),
  },
};

contextBridge.exposeInMainWorld('rjspDesktop', desktopApi);
