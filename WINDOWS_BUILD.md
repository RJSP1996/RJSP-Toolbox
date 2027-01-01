# RJSP Toolbox (v1.9.0) — Windows Desktop Build & Installer Guide

RJSP Toolbox uses **one shared UI codebase** (`src/`) for both the Web UI Preview and the native **Electron Windows Desktop Application** (`electron/`).

## Build Kit Contents (`RJSP-Toolbox-BuildKit-v1.9.0.zip`)

- `src/` & pre-compiled `dist/` — Shared React + Tailwind CSS v4 UI with lazy-loaded views & vendor code-splitting, resolution-adaptive layout, Admin / Relaunch as Admin titlebar UAC badge, (`System Optimizer` with real verified Auto-Optimize pipeline & Health Trend charts, `Performance Monitor` with verified process kill & priority error feedback, `Startup Manager`, `Services & Tasks` with verified SCM/Task Scheduler error handling, `Winget Manager` with explicit per-package failure retention, `Junk Cleaner` + full streaming SHA-256 Duplicate Scanner with expanded NVIDIA/AMD/Intel/DirectX GPU shader caches & Windows Defender Scan History/Logs, `Registry Cleaner` with `COM & Extensions` / `StartupApproved` scans, `.reg` backup, one-click Undo, and persistent Ignore whitelist rules, `Storage Treemap` auto-detecting all fixed drives `C:`, `D:`, `E:`, ..., `Script Runner`, `Network & DNS` with verified adapter error feedback, `Repair & Specs` with real-time streaming `SFC`/`DISM` output, `Program Uninstaller` with real filesystem/registry leftover scanning & verified uninstall/purge reporting, `Privacy & Tweaks` with live Windows state hydration & permission verification, plus complete Dark, Light & High-Contrast themes)
- `electron/` & pre-compiled `dist-electron/` — Native Windows desktop host (`main.ts`, `preload.ts`, `windowsBackend.ts`) with custom titlebar, UAC elevation check & one-click relaunch, multi-monitor DPI & work-area adaptive bounds, live health tray status & scheduled tray cleanup reports (`Run Scheduled Cleanup Now`), Windows Toast alerts & auto-remediation, verified `powercfg`, `Appx` removal, SCM Services & Scheduled Tasks hooks, Winget CLI upgrade/install hooks, non-blocking multi-drive storage treemap scanner, PowerShell runner, real Windows Registry Cleaner (`MuiCache`, `AppCompatFlags`, `Run`/`RunOnce`/`StartupApproved`, `App Paths`, `SharedDLLs`, `Classes\Applications`, `Classes\CLSID`, `RunMRU`/`TypedPaths`) with UTF-16LE `.reg` rollback backups & post-delete verification, real Program Uninstaller leftover scanner & verified purge, real PowerShell DNS/Network/Repair tools, hardware/SMART specs, and two-stage full streaming SHA-256 duplicate file scanner
- `build/` — Multi-resolution application icons (`icon.ico` with 16/24/32/48/64/128/256px layers, `icon.png`, `icons/*.png`)
- `electron-builder.yml` — Self-contained NSIS `.exe` installer configuration
- `Build-RJSP-Toolbox-Installer.bat` & `scripts/build-windows.ps1` — Automated one-click build scripts with pre-flight TLS 1.2 / network diagnostics, automatic portable Node.js acquisition (with `curl.exe`, IPv4, mirror, and `winget` fallbacks), isolated packager toolchain, automatic `winCodeSign-2.6.0` pre-extraction (excluding unused macOS `darwin/` symlinks so builds work without Administrator or Developer Mode), verification of all bundled Chromium/V8/ANGLE/FFmpeg DLLs, plus packaging of both the NSIS installer and Portable no-install ZIP

## Building the Windows Installer (`.exe`) & Portable ZIP (`.zip`)

1. Extract `RJSP-Toolbox-BuildKit-v1.9.0.zip` on Windows 10/11 (x64).
2. Double-click **`Build-RJSP-Toolbox-Installer.bat`** (or run `.\scripts\build-windows.ps1` in PowerShell).

The script runs pre-flight network & disk checks, locates or downloads Node.js cleanly using TLS 1.2 / `curl.exe`, installs only the isolated Electron + NSIS packager, pre-extracts `winCodeSign-2.6.0` safely without symbolic links, packages the pre-compiled UI + desktop runtime + required DLLs (`ffmpeg.dll`, `libEGL.dll`, `libGLESv2.dll`, `d3dcompiler_47.dll`, `icudtl.dat`), embeds `build/icon.ico`, and outputs both **`release\RJSP-Toolbox-Setup-1.9.0.exe`** and **`release\RJSP-Toolbox-Portable-1.9.0-win-x64.zip`**.

## Updating the Version & Re-Packing the Build Kit

Whenever changes are made to the app:
1. Bump `"version"` in `package.json`.
2. Run `npm run build:kit` — this syncs `src/core/version.ts`, regenerates icons, pre-compiles `dist/` and `dist-electron/`, and outputs an updated `public/downloads/RJSP-Toolbox-BuildKit-v<version>.zip`.
