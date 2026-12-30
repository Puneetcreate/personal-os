@echo off
cd /d "%~dp0"
if not exist node_modules (
  echo Installing JavaScript dependencies...
  call npm install
  if errorlevel 1 exit /b 1
)
call npm run tauri dev
