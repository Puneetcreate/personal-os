@echo off
setlocal EnableExtensions DisableDelayedExpansion
cd /d "%~dp0"
title Personal OS - Crimson Noir 0.6.2
for %%I in ("%~dp0..") do set "PROJECT_ROOT=%%~fI"
set "PATCH_DIR=%~dp0"

if not exist "%PROJECT_ROOT%\BUILD-WINDOWS-INSTALLER.bat" goto :wrong_folder
if not exist "%PROJECT_ROOT%\frontend\index.html" goto :missing_frontend
if not exist "%PATCH_DIR%\frontend\index.html" goto :missing_patch

set "STAMP="
for /f %%I in ('powershell -NoProfile -Command "Get-Date -Format yyyyMMdd-HHmmss" 2^>nul') do set "STAMP=%%I"
if not defined STAMP set "STAMP=backup"
set "BACKUP_DIR=%PROJECT_ROOT%\frontend-backup-crimson-noir-0.6.2-%STAMP%"

echo.
echo ============================================================
echo             PERSONAL OS - CRIMSON NOIR 0.6.2
echo ============================================================
echo Project: %PROJECT_ROOT%
echo.
echo [1/4] Backing up the current frontend...
robocopy "%PROJECT_ROOT%\frontend" "%BACKUP_DIR%\frontend" /E /COPY:DAT /R:1 /W:1 /NFL /NDL /NJH /NJS >nul
if errorlevel 8 goto :backup_failed
echo Backup created: %BACKUP_DIR%\frontend

echo.
echo [2/4] Applying the redesigned frontend...
robocopy "%PATCH_DIR%\frontend" "%PROJECT_ROOT%\frontend" /E /COPY:DAT /R:1 /W:1 /NFL /NDL /NJH /NJS >nul
if errorlevel 8 goto :copy_failed

echo.
echo [3/4] Removing any leftover serpent runtime and artwork...
if exist "%PROJECT_ROOT%\frontend\serpent.js" del /q "%PROJECT_ROOT%\frontend\serpent.js"
for %%F in ("%PROJECT_ROOT%\frontend\assets\*serpent*.*" "%PROJECT_ROOT%\frontend\assets\celestial-serpent-*.*") do if exist "%%~fF" del /q "%%~fF"
findstr /I /C:"serpentStage" /C:"serpent.js" /C:"crimson-quote-scales" "%PROJECT_ROOT%\frontend\index.html" "%PROJECT_ROOT%\frontend\app.js" "%PROJECT_ROOT%\frontend\styles.css" >nul
if not errorlevel 1 goto :verification_failed
echo Reference layout applied. No snake visuals or runtime remain.
echo Existing task, goal, project and note records are not modified.

echo.
echo [4/4] Building the Windows desktop installer...
call "%PROJECT_ROOT%\BUILD-WINDOWS-INSTALLER.bat"
set "BUILD_EXIT=%ERRORLEVEL%"
set "NSIS_DIR=%PROJECT_ROOT%\src-tauri\target\release\bundle\nsis"
if exist "%NSIS_DIR%\*.exe" goto :installer_found
echo.
echo No new installer EXE was detected. Build exit code: %BUILD_EXIT%
echo The redesigned frontend is applied. Previous frontend backup: %BACKUP_DIR%\frontend
goto :finish

:installer_found
echo.
echo ============================================================
echo             NEW INSTALLER WAS GENERATED
echo ============================================================
echo Installer folder: %NSIS_DIR%
start "" "%NSIS_DIR%"
goto :finish

:wrong_folder
echo ERROR: Extract the update folder directly inside your personal-os project root.
echo The parent folder must contain BUILD-WINDOWS-INSTALLER.bat.
goto :finish
:missing_frontend
echo ERROR: Could not find the existing frontend folder.
goto :finish
:missing_patch
echo ERROR: The patch frontend is missing. Re-extract the ZIP.
goto :finish
:backup_failed
echo ERROR: Backup failed. No files were changed.
goto :finish
:copy_failed
echo ERROR: Copy failed. Restoring the previous frontend...
robocopy "%BACKUP_DIR%\frontend" "%PROJECT_ROOT%\frontend" /MIR /COPY:DAT /R:1 /W:1 /NFL /NDL /NJH /NJS >nul
goto :finish
:verification_failed
echo ERROR: A serpent reference remains in the updated source.
echo Review the source or restore: %BACKUP_DIR%\frontend
goto :finish
:finish
echo.
pause
exit /b 0
