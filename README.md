# Personal OS 0.4.0 — Native Windows desktop application with signed updates

Personal OS is a **Tauri 2 Windows desktop application**. When installed, it opens in its own native desktop window, stores the workspace in a local SQLite database, and includes integrations for Windows notifications, startup and the system tray.

This ZIP is the **native desktop project source**, not a browser preview. A compiled Windows installer is not pre-included because this project was prepared in a Linux environment without the Windows MSVC/Rust build toolchain. Use the included Windows build script to produce the actual installer on your Windows computer.

## Build the Windows installer

### 1. Install the required tools

- **Node.js LTS:** https://nodejs.org/
- **Rust (rustup):** https://www.rust-lang.org/tools/install
- **Visual Studio Build Tools:** https://visualstudio.microsoft.com/visual-cpp-build-tools/ — during setup, select **Desktop development with C++**.
- **Microsoft Edge WebView2 Runtime:** normally already installed on current Windows 10/11 computers. If needed: https://developer.microsoft.com/microsoft-edge/webview2/

The current Tauri SQL and autostart plugins require Rust 1.94 or newer. Update the stable toolchain with `rustup update stable` if required.

### 2. Check your computer

Double-click `CHECK-WINDOWS-REQUIREMENTS.bat`.

### 3. Build the native installer

Double-click `BUILD-WINDOWS-INSTALLER.bat`.

The script will:

1. Verify Node.js, Rust/Cargo and Visual Studio C++ Build Tools.
2. Initialise the Visual Studio x64 compiler environment.
3. Install the project's JavaScript dependencies with `npm install`.
4. Run `npm run tauri build` to compile the native desktop application.
5. Open the folder containing the generated Windows installer.

The first compilation can take a while because Rust dependencies must be downloaded and compiled.

### 4. Install Personal OS

Open:

`src-tauri\\target\\release\\bundle\\nsis\\`

Run the generated `Personal OS_*_x64-setup.exe`. The installer is configured for a per-user installation. After installation, open **Personal OS** from the Windows Start menu.

## 0.3.1 sidebar usability fix

- The sidebar collapse control remains visible while the sidebar is collapsed and changes to an expand arrow.
- Hovering or keyboard-focusing a collapsed navigation icon displays its full section name.
- Search and the sidebar toggle also expose tooltips in collapsed mode.
- Navigation buttons retain accessible names and native title text.

## Native storage and data

The installed desktop app uses SQLite in the application's local data directory. It does not rely on browser localStorage or IndexedDB. Use **Settings → Data & backups** to create and restore portable JSON backups.

## Important validation note

The Windows installer still needs to be built and tested on Windows. In particular, test the actual installed app's SQLite persistence, Windows notification permission, startup registration and system-tray behaviour before trusting it as the only copy of important information. Keep regular backups.

## Project layout

```text
personal-os/
├── frontend/                  # UI loaded inside the native Tauri window
├── src-tauri/                 # Rust desktop host, plugins, permissions and installer config
├── BUILD-WINDOWS-INSTALLER.bat
├── CHECK-WINDOWS-REQUIREMENTS.bat
├── NATIVE-WINDOWS-INSTALL.md
├── package.json
└── vite.config.js
```

## Manual build commands

From PowerShell in this folder, after installing prerequisites:

```powershell
npm install
npm run tauri build
```

Official Tauri Windows prerequisites: https://v2.tauri.app/start/prerequisites/


## Version 0.3.3 visual and sidebar update
- Sidebar toggle remains visible when collapsed and can expand it again.
- Navigation icons show hover tooltips and accessible labels.
- Dragon emblem replaces the previous text mark and updates Windows app icons.
- Smoother navigation, hover and page transitions; respects reduced-motion settings.


## Version 0.3.3 visual updates
- Fixed collapsed sidebar rail sizing and tooltip stacking; the expand control remains visible.
- Updated the dragon emblem and Windows application icons.
- Added a locally bundled dusk mountain background with slow parallax drift and atmospheric glow on the dashboard.
- Updated the dark theme to charcoal, crimson and warm ivory.


## Version 0.3.4 — IST day/night mountain scene and crimson finish

- Added a deterministic mountain-sky cycle that follows India Standard Time (`Asia/Kolkata`): visual sunrise begins around 05:15–06:00, daylight through the day, sunset through 18:45, and a moon/stars night state. The visual artwork uses a consistent 06:00 sunrise / 18:00 sunset rather than a location-specific astronomical calculation.
- The sun follows a smooth, continuous arc across the hero scene; the mountains and cloud haze drift slowly and deterministically. All scene layers are clipped inside the dashboard welcome card.
- Replaced profile initial badges with the dragon emblem; regenerated the Windows `.ico` and all PNG icon sizes from the crimson/ivory dragon asset.
- Standardised the interface accent to crimson/burgundy and restored the warm ivory-on-charcoal hero treatment.
- Matched the HTML/WebView root canvas, app shell and scrollbar track to the active theme to prevent white gutters.

- The underlying mountain panorama is neutral slate/blue-gray so the time-based color grading can shift visibly from cool daylight to crimson sunrise/sunset and deep night.
- The hero time label displays IST, and the sun orb follows a deterministic arc rather than random animation.
- The top-bar and sidebar profile initials have been replaced with the dragon mark; all Windows icon sizes are generated from the same emblem.


## Version 0.4.0 — Signed in-app updates
- Added the Tauri updater and process plugins.
- Added Settings → About → Check for updates and download/install flow.
- Added one-time GitHub Releases feed configuration, signing-key generation helper, and GitHub Actions publish workflow.
- The updater is not active until `CONFIGURE-UPDATES-ONCE.bat`, GitHub repository setup, and GitHub Actions secrets are completed.

## Version 0.4.1

- Sidebar toggle has a dedicated reserved row and cannot overlap navigation icons.
- The welcome-card mountain scene has multi-layer deterministic animation synchronized to India Standard Time.
- Windows app icon assets use the crimson-backed dragon emblem.
- Existing updater public key and endpoint are preserved.

See `UPDATE-0.4.1.md` for publishing and taskbar-pin refresh notes.
