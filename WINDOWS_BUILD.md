# RJSP Toolbox — Windows Desktop Build & Installer Guide

RJSP Toolbox uses **one shared UI codebase** (`src/`) for both the Web UI Preview and the native **Electron Windows Desktop Application** (`electron/`).

## Build Kit Contents

- `src/` — Shared React + Tailwind CSS v4 dark grey UI (`System Optimizer`, `Performance Monitor`, `Startup Manager`, `Junk Cleaner`, `Program Uninstaller`)
- `electron/` — Native Windows desktop host (`main.ts`, `preload.ts`, `windowsBackend.ts`) with frameless custom titlebar, multi-monitor window bounds persistence, single-instance lock, and Windows OS integration
- `build/` — Multi-resolution application icons (`icon.ico` with 16/24/32/48/64/128/256px layers, `icon.png`, `icons/*.png`) and NSIS script (`installer.nsh`)
- `electron-builder.yml` — Self-contained NSIS `.exe` installer configuration
- `scripts/build-windows.ps1` & `scripts/build-windows.bat` — Automated one-step build & packaging scripts

## Building the Windows Installer (`.exe`)

Run on Windows 10/11 (x64) with Node.js 20+ installed:

```powershell
.\scripts\build-windows.bat
```

Or step-by-step in PowerShell:

```powershell
npm install
npm install --no-save electron@^35.0.0 electron-builder@^25.1.8
npm run generate:icons
npm run build
npm run build:electron
npx electron-builder --win nsis --x64 --config electron-builder.yml
```

The generated installer (`RJSP-Toolbox-Setup-1.0.0.exe`) and unpacked standalone executable (`release/win-unpacked/RJSP Toolbox.exe`) include all Chromium/Node runtime files, assets, and embedded icons with zero external runtime dependencies.

## Installer Features

- Clean installation into user-selected or default directory (`%LOCALAPPDATA%\Programs\RJSP Toolbox`)
- Start Menu shortcut (`System Utilities -> RJSP Toolbox`) and optional Desktop shortcut
- Embedded multi-resolution `RJSP Toolbox` icon across `.exe`, installer, Start Menu, taskbar, and title bar
- Clean Windows Apps & Features registration and uninstaller that preserves user settings on updates
