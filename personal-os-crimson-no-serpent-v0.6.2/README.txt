PERSONAL OS — CRIMSON NOIR 0.6.2
================================

This update builds on the 0.6.1 progress-bar fix and adds a source-linked quote rotation plus a corrected India-time greeting.

WHAT CHANGES
------------
- The quote card now uses a curated 22-quote library featuring Carl Jung, Friedrich Nietzsche and Fyodor Dostoevsky.
- Every quote displays its author, work/reference and a clickable source link.
- The morning quote changes at 6:00 AM IST; the night quote changes at 9:00 PM IST.
- Quote selection is deterministic, so the same quote stays visible for the whole slot. It cycles through the complete library before repeating (11 days at two changes per day).
- The quote clock uses Asia/Kolkata time, independently of the computer's configured timezone. Between midnight and 5:59 AM, the previous night's quote remains in place.
- Greetings now use four time bands: Good night (9:00 PM–4:59 AM), Good morning (5:00 AM–11:59 AM), Good afternoon (12:00 PM–4:59 PM), and Good evening (5:00 PM–8:59 PM).
- Greeting and quote updates refresh automatically while the dashboard is open; no restart is needed at the changeover.
- The existing dashboard layout, navigation, task, goal, project, note, planner and local persistence behavior are preserved.

QUOTE LIBRARY NOTE
------------------
The app includes 22 carefully attributed starter quotes, not an unverified 100,000-entry dump. That keeps the wording and authorship checkable. The quote entries are stored locally in frontend/app.js, so the rotation works offline. The source links open only when clicked.

INSTALLATION
------------
1. Extract this update folder directly inside your existing personal-os project folder, alongside BUILD-WINDOWS-INSTALLER.bat.
2. Open Personal-OS-Crimson-No-Serpent-v0.6.2.
3. Double-click APPLY-0.6.2.bat.
4. The script backs up the current frontend, copies the update, removes leftover serpent files, and invokes your existing Windows build script.
5. If the NSIS installer is generated, install it over the existing Personal OS app.

The update does not replace package.json, Cargo.toml, Tauri configuration, SQLite files or saved workspace records. The batch file backs up the current frontend before applying the patch.

The Windows installer must be built on the user's PC. This package is a frontend patch; it does not include a prebuilt native installer.

PROGRESS BAR FIX (0.6.1)
-----------------------
Removed the legacy decorative pseudo-element bars from the four dashboard summary cards. The only visible progress indicator is the live .stat-progress element, whose fill width is calculated from current workspace data.

QUOTE + CLOCK FIX (0.6.2)
------------------------
The quote card is now scheduled from India Standard Time (Asia/Kolkata), with stable morning and night slots. The greeting no longer labels midnight as morning.
