# Personal OS 0.4.1 — Sidebar, animation and icon refinement

## Changes
- Moved the sidebar collapse/expand control into its own reserved row. It is no longer absolutely positioned inside the logo row, so it cannot overlap navigation icons.
- Kept a dedicated, visible expand control in collapsed mode with an accessible label and tooltip.
- Rebuilt the dashboard atmosphere with independently animated cloud layers, haze, light rays, sun halo, stars and foreground ridge. All layers are clipped to the welcome card.
- Updated the India Standard Time scene on a one-second cadence; the deterministic sun path and day/sunrise/sunset/night grading remain tied to Asia/Kolkata. Motion uses fixed CSS cycles, not random placement.
- Replaced the Windows icon PNG/ICO assets with the crimson-backed dragon emblem.
- Preserved the existing updater public key and GitHub Releases endpoint.

## Windows taskbar note
Windows may retain an old pinned shortcut icon after an in-place app upgrade. After installing 0.4.1, unpin the old green Personal OS taskbar shortcut, launch Personal OS from the Start menu, then pin the newly launched dragon icon.

## Upgrade
Publish this version through the existing `Publish Personal OS` GitHub Actions workflow. The version is bumped to 0.4.1 in `package.json`, `src-tauri/Cargo.toml`, and `src-tauri/tauri.conf.json`, so the existing 0.4.0 updater can discover it from the configured `latest.json` feed.
