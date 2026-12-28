@echo off
setlocal
echo === RJSP Toolbox Windows Build Kit ===
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0build-windows.ps1"
if %ERRORLEVEL% NEQ 0 (
  echo Build failed with exit code %ERRORLEVEL%.
  exit /b %ERRORLEVEL%
)
echo Done. Check the release\ folder for RJSP-Toolbox-Setup-1.0.0.exe.
endlocal
