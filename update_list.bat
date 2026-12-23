@echo off
cd /d "%~dp0"

where powershell >nul 2>&1
if errorlevel 1 (
  echo PowerShell tidak dijumpai.
  pause
  exit /b 1
)

powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0update_list.ps1"
echo ExitCode: %ERRORLEVEL%
pause