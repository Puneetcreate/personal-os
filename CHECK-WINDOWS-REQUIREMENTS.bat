@echo off
setlocal
 title Personal OS - Windows prerequisites
 echo PERSONAL OS - WINDOWS PREREQUISITE CHECK
 echo =======================================
 echo.
 where node >nul 2>nul && (echo [OK] Node.js found) || (echo [MISSING] Node.js - https://nodejs.org/)
 where npm >nul 2>nul && (echo [OK] npm found) || (echo [MISSING] npm - install Node.js LTS)
 where rustc >nul 2>nul && (echo [OK] Rust compiler found) || (echo [MISSING] Rust - https://www.rust-lang.org/tools/install)
 where cargo >nul 2>nul && (echo [OK] Cargo found) || (echo [MISSING] Cargo - install Rust with rustup)
 set "VSWHERE=%ProgramFiles(x86)%\Microsoft Visual Studio\Installer\vswhere.exe"
 if exist "%VSWHERE%" (for /f "usebackq tokens=*" %%I in (`"%VSWHERE%" -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath`) do set "VSINSTALL=%%I")
 if defined VSINSTALL (echo [OK] Visual Studio C++ Build Tools found) else (echo [MISSING] Visual Studio Build Tools with Desktop development with C++)
 echo.
 echo WebView2 Runtime is included with most current Windows 10 and Windows 11 installations.
 echo If missing, install the Evergreen Runtime from:
 echo https://developer.microsoft.com/microsoft-edge/webview2/
 echo.
 echo When all prerequisites are installed, run BUILD-WINDOWS-INSTALLER.bat.
 echo.
 pause
