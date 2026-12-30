# Personal OS 0.3.4 — Update instructions

This is a native Tauri Windows project source package. It is not a precompiled `.exe` installer. Build the installer on the Windows PC as described below.

## Before updating

1. Open the currently installed Personal OS 0.3.3.
2. Go to **Settings → Data & backups**.
3. Create a full backup.
4. Copy the exported backup file to a safe location such as Documents.
5. Close Personal OS completely.

## Build 0.3.4

1. Download and extract this ZIP into a new folder. Do not overwrite the old source folder.
2. Open the new `personal-os` folder.
3. Double-click `CHECK-WINDOWS-REQUIREMENTS.bat` and confirm all required tools are found.
4. Double-click `BUILD-WINDOWS-INSTALLER.bat`.
5. Wait until the script reports `BUILD COMPLETED` and opens the NSIS output folder.
6. Run the newly generated `Personal OS_*_x64-setup.exe`.
7. Install over the existing Personal OS installation when Windows offers the existing app. Do not uninstall the old version first.
8. Open Personal OS from the Windows Start menu and confirm the About page shows version 0.3.4.

The SQLite database is stored in the application's data directory, separately from the installed program files. Keep the backup even though a normal same-identifier upgrade should leave that data in place.

## What changed in 0.3.4

- Full-window background colour and scrollbar styling follow the active theme to remove white WebView gutters.
- App accent colours are crimson/burgundy with warm ivory text in dark mode.
- The same crimson/ivory dragon emblem is used in the sidebar brand, profile marks and all Windows icon sizes, including multi-resolution `icon.ico`.
- The dashboard hero has a contained mountain scene with slow deterministic mountain and cloud drift, a sun moving across a calculated arc, and moon/stars at night.
- The scene clock uses `Asia/Kolkata` and refreshes every 30 seconds. The visual model uses a stable stylised 06:00 sunrise / 18:00 sunset rather than a location- and season-specific astronomical calculation.

## Validation boundary

The JavaScript syntax, configuration version consistency, image/icon dimensions, icon resolutions, key scene rules and ZIP integrity were checked. The full Vite/Tauri Windows build still needs to run on the Windows PC; dependency installation could not be completed in the preparation environment.
