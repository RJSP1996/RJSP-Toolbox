# RJSP Toolbox (v1.7.2) — Windows Desktop Build & Installer Guide

RJSP Toolbox uses **one shared UI codebase** (`src/`) for both the Web UI Preview and the native **Electron Windows Desktop Application** (`electron/`).

## Build Kit Contents (`RJSP-Toolbox-BuildKit-v1.7.2.zip`)

- `src/` & pre-compiled `dist/` — Shared React + Tailwind CSS v4 UI with lazy-loaded views & vendor code-splitting, resolution-adaptive layout, (`System Optimizer` with Health Trend charts & Dry-Run Diffs, `Performance Monitor`, `Startup Manager`, `Services & Tasks`, `Winget Manager`, `Junk Cleaner` + Duplicate/Large Scanner, `Registry Cleaner` with `.reg` backup & live verification, `Storage Treemap`, `Script Runner`, `Network & DNS`, `Repair & Specs`, `Program Uninstaller`, `Privacy & Tweaks`, plus Dark, Light & High-Contrast themes)
- `electron/` & pre-compiled `dist-electron/` — Native Windows desktop host (`main.ts`, `preload.ts`, `windowsBackend.ts`) with custom titlebar, multi-monitor DPI & work-area adaptive bounds, live health tray status & `--minimized-tray` login launch, Windows Toast alerts & auto-remediation, `powercfg`, `Appx` removal, SCM Services & Scheduled Tasks hooks, Winget CLI upgrade/install hooks, non-blocking storage treemap scanner, PowerShell runner, real Windows Registry Cleaner (`MuiCache`, `AppCompatFlags`, `Run`/`RunOnce`, `App Paths`, `SharedDLLs`, `Classes\Applications`, `RunMRU`/`TypedPaths`) with UTF-16LE `.reg` rollback backups & post-delete verification, real PowerShell DNS/Network/Repair tools, hardware/SMART specs, and SHA-256 duplicate file scanner
- `build/` — Multi-resolution application icons (`icon.ico` with 16/24/32/48/64/128/256px layers, `icon.png`, `icons/*.png`)
- `electron-builder.yml` — Self-contained NSIS `.exe` installer configuration
- `Build-RJSP-Toolbox-Installer.bat` & `scripts/build-windows.ps1` — Automated one-click build scripts with pre-flight TLS 1.2 / network diagnostics, automatic portable Node.js acquisition (with `curl.exe`, IPv4, mirror, and `winget` fallbacks), isolated packager toolchain, automatic `winCodeSign-2.6.0` pre-extraction (excluding unused macOS `darwin/` symlinks so builds work without Administrator or Developer Mode), and verification of all bundled Chromium/V8/ANGLE/FFmpeg DLLs

## Building the Windows Installer (`.exe`)

1. Extract `RJSP-Toolbox-BuildKit-v1.7.2.zip` on Windows 10/11 (x64).
2. Double-click **`Build-RJSP-Toolbox-Installer.bat`** (or run `.\scripts\build-windows.ps1` in PowerShell).

The script runs pre-flight network & disk checks, locates or downloads Node.js cleanly using TLS 1.2 / `curl.exe`, installs only the isolated Electron + NSIS packager, pre-extracts `winCodeSign-2.6.0` safely without symbolic links, packages the pre-compiled UI + desktop runtime + required DLLs (`ffmpeg.dll`, `libEGL.dll`, `libGLESv2.dll`, `d3dcompiler_47.dll`, `icudtl.dat`), embeds `build/icon.ico`, and outputs **`release\RJSP-Toolbox-Setup-1.7.2.exe`**.

## Updating the Version & Re-Packing the Build Kit

Whenever changes are made to the app:
1. Bump `"version"` in `package.json`.
2. Run `npm run build:kit` — this syncs `src/core/version.ts`, regenerates icons, pre-compiles `dist/` and `dist-electron/`, and outputs an updated `public/downloads/RJSP-Toolbox-BuildKit-v<version>.zip`.
