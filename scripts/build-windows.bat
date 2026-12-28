@echo off
setlocal
echo.
echo ============================================================
echo   RJSP Toolbox - Windows Desktop Installer Builder
echo ============================================================
echo.

powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0build-windows.ps1"
set "EXIT_CODE=%errorlevel%"

echo.
if not "%EXIT_CODE%"=="0" (
  echo [FAILED] Build exited with code %EXIT_CODE%. See release\build-kit.log for details.
) else (
  echo [DONE] Installer build finished cleanly. Check the release\ folder.
)
echo.
pause
exit /b %EXIT_CODE%
