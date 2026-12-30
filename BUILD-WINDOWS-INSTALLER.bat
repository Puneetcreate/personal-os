@echo off
setlocal EnableExtensions DisableDelayedExpansion
cd /d "%~dp0"
set "PROJECT_DIR=%~dp0"
title Build Personal OS Windows Installer

echo ============================================================
echo                 PERSONAL OS - WINDOWS BUILD
echo ============================================================
echo This builds a real Windows desktop installer (.exe).
echo It does NOT launch a browser preview.
echo.

echo [1/5] Checking Node.js...
where node >nul 2>nul
if errorlevel 1 goto :missing_node
where npm >nul 2>nul
if errorlevel 1 goto :missing_npm

echo [2/5] Checking Rust and Cargo...
where rustc >nul 2>nul
if errorlevel 1 goto :missing_rust
where cargo >nul 2>nul
if errorlevel 1 goto :missing_cargo

echo [3/5] Locating Visual Studio C++ Build Tools...
set "VSWHERE=%ProgramFiles(x86)%\Microsoft Visual Studio\Installer\vswhere.exe"
if not exist "%VSWHERE%" goto :missing_vswhere

rem Write the Visual Studio path to a temporary file first. This avoids
rem CMD parsing errors when the path contains parentheses, such as Program Files (x86).
set "VSINSTALL_FILE=%TEMP%\personal-os-vsinstall.txt"
"%VSWHERE%" -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath > "%VSINSTALL_FILE%"
if errorlevel 1 goto :missing_cpp
set "VSINSTALL="
set /p "VSINSTALL="<"%VSINSTALL_FILE%"
del "%VSINSTALL_FILE%" >nul 2>nul
if not defined VSINSTALL goto :missing_cpp
if not exist "%VSINSTALL%\Common7\Tools\VsDevCmd.bat" goto :missing_vsdevcmd

call "%VSINSTALL%\Common7\Tools\VsDevCmd.bat" -arch=x64 -host_arch=x64 >nul
if errorlevel 1 goto :vsdevcmd_failed
where cl >nul 2>nul
if errorlevel 1 goto :missing_cl

echo.
echo Detected tools:
node --version
call npm --version
rustc --version
cargo --version
cl 2>&1 | findstr /C:"Compiler Version" /C:"Version"
echo.
echo [4/5] Installing JavaScript dependencies...
echo This may require internet access and can take a few minutes.
call npm install
if errorlevel 1 goto :npm_failed

echo.
echo [5/5] Building Personal OS as a native Windows desktop app...
echo The first build may take several minutes while Rust dependencies compile.
call npm run tauri build
if errorlevel 1 goto :tauri_failed

if not exist "%PROJECT_DIR%src-tauri\target\release\bundle\nsis\*.exe" goto :installer_missing

echo.
echo ============================================================
echo                 BUILD COMPLETED
echo ============================================================
echo Your Windows installer is in:
echo %PROJECT_DIR%src-tauri\target\release\bundle\nsis\
echo.
start "" "%PROJECT_DIR%src-tauri\target\release\bundle\nsis"
echo Run the Personal OS setup .exe in that folder to install it.
echo After installation, open Personal OS from the Windows Start menu.
echo.
pause
exit /b 0

:missing_node
echo ERROR: Node.js is not installed or not on PATH.
echo Install the Node.js LTS version from https://nodejs.org/
goto :fail

:missing_npm
echo ERROR: npm is not available. Reinstall Node.js LTS.
goto :fail

:missing_rust
echo ERROR: Rust is not installed or not on PATH.
echo Install Rust using rustup: https://www.rust-lang.org/tools/install
goto :fail

:missing_cargo
echo ERROR: Cargo is not available. Reinstall Rust using rustup.
goto :fail

:missing_vswhere
echo ERROR: Visual Studio C++ Build Tools were not found.
echo Install Build Tools and select "Desktop development with C++":
echo https://visualstudio.microsoft.com/visual-cpp-build-tools/
goto :fail

:missing_cpp
echo ERROR: The C++ compiler workload was not found by Visual Studio Installer.
echo Open Visual Studio Installer, Modify Build Tools, and select:
echo "Desktop development with C++".
goto :fail

:missing_vsdevcmd
echo ERROR: Could not locate the Visual Studio developer command environment.
goto :fail

:vsdevcmd_failed
echo ERROR: Could not initialise the Visual Studio C++ build environment.
goto :fail

:missing_cl
echo ERROR: MSVC C++ compiler cl.exe is not available.
goto :fail

:npm_failed
echo ERROR: npm install failed. Check your internet connection and the error above.
goto :fail

:tauri_failed
echo ERROR: Tauri could not build the Windows installer.
echo See the compiler error above. Your source project has not been deleted.
goto :fail

:installer_missing
echo ERROR: The build command finished but no NSIS .exe was found.
echo Check the Tauri output above and the src-tauri\target\release\bundle folder.
goto :fail

:fail
echo.
echo Build stopped. No installer was confirmed.
echo Correct the error shown above, then run this file again.
echo.
pause
exit /b 1
