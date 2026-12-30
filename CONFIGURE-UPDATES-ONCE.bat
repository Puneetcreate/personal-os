@echo off
setlocal
cd /d "%~dp0"
title Configure Personal OS Updates
where node >nul 2>nul || (echo Node.js is missing.&pause&exit /b 1)
where npm >nul 2>nul || (echo npm is missing.&pause&exit /b 1)
echo PERSONAL OS - ONE-TIME UPDATE SETUP
echo This creates a signing key on your PC and configures the update feed.
echo Your private key stays in your Windows user profile. Never upload it to the source repository.
echo.
echo Installing project dependencies first...
call npm install
if errorlevel 1 (echo npm install failed.&pause&exit /b 1)
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\configure-updater.ps1"
if errorlevel 1 (echo Update setup did not finish. Read the message above.&pause&exit /b 1)
echo.
echo Setup script completed. Follow UPDATER-SETUP-GUIDE.md for the GitHub repository and secret steps.
pause
