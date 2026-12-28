# RJSP Toolbox - Automated Windows Build Kit Script
$ErrorActionPreference = "Stop"

Write-Host "=== RJSP Toolbox Windows Build Kit ===" -ForegroundColor Cyan

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Write-Error "Node.js 20+ is required to build RJSP Toolbox. Install from https://nodejs.org/"
    exit 1
}

Write-Host "[1/5] Installing application dependencies..." -ForegroundColor Yellow
npm install

Write-Host "[2/5] Installing Electron & Windows installer toolchain..." -ForegroundColor Yellow
npm install --no-save electron@^35.0.0 electron-builder@^25.1.8

Write-Host "[3/5] Generating multi-resolution PNG & Windows .ICO application icons..." -ForegroundColor Yellow
npx tsx scripts/generate-icons.ts

Write-Host "[4/5] Building shared React UI & Electron desktop main process..." -ForegroundColor Yellow
npm run build
npx tsc -p tsconfig.electron.json

Write-Host "[5/5] Packaging standalone Windows executable and NSIS Installer (.exe)..." -ForegroundColor Yellow
npx electron-builder --win nsis --x64 --config electron-builder.yml

Write-Host "Build complete! Installer generated inside .\release\" -ForegroundColor Green
Get-ChildItem -Path ".\release" -Filter "*.exe" | Format-Table Name, Length, LastWriteTime
