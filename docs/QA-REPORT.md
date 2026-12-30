# Personal OS 0.3.0 — QA report

**QA outcome:** 66 targeted checks passed across browser-preview workflows, failure-path tests, and simulated Tauri integrations.

**Important scope note:** This is a functional QA pass on the HTML/JavaScript application and its adapters. It is not a certification that every native Windows behaviour works. The real Tauri executable could not be compiled or run in this environment because Rust/Cargo and installed npm dependencies were unavailable. Native SQL, notification, and autostart behaviour was exercised against test doubles that implement the documented JavaScript API shape.

## Defects found and corrected

1. **Task creation could appear not to save.** A new open task could be hidden by a previously selected Completed filter. Successful creation now returns the task list to All tasks.
2. **Persistence errors were not always represented honestly.** Browser preview now falls back from localStorage to IndexedDB. If neither is available, it explicitly labels itself session-only. Save failures are propagated, display an error, and do not claim that data is saved.
3. **Desktop storage failures were protected against false success.** If the Tauri SQL API is unavailable or a write fails, the UI reports that the database is unavailable / could not save rather than silently switching to browser storage.
4. **Search results could fail to open.** Search result click handling is now attached to the modal that contains the results.
5. **Failed writes could leave unsaved state visible.** Task completion, recurring-task creation, note creation/archive/deletion, and item deletion now restore the previous in-memory state when persistence fails. Failed form saves keep the form open for retry.
6. **Browser-preview storage status could become stale.** The storage label now updates when storage falls back to session-only mode during use.
7. **The About screen misidentified browser preview as desktop.** Build-type detection now distinguishes localStorage, IndexedDB, temporary preview, native SQLite, and database-error states.
8. **Monthly recurring tasks could drift after a short month.** The recurrence keeps its original day-of-month (for example, January 31 → February 28 → March 31).

## Automated test coverage

| Test area | Checks passed |
|---|---:|
| Core user flows: dashboard, task create/edit/complete/filter, planner views, goals, projects, notes, search, settings and backup export | 26 / 26 |
| Extended flows: filter regression, daily recurrence, search navigation, quick capture, planner navigation, reminder toggle, exports, restore and shortcuts | 16 / 16 |
| Blocked browser storage and truthful session-only status | 2 / 2 |
| Archive/delete flows for notes, tasks, projects and goals | 5 / 5 |
| Weekly/monthly recurrence, month-end handling, recurrence validation and About build label | 6 / 6 |
| Failed-write recovery: task completion, note creation/archive and task deletion | 5 / 5 |
| Simulated Tauri SQLite load/save path | 1 / 1 |
| Simulated Tauri SQLite write failure | 1 / 1 |
| Missing Tauri SQL API detection | 1 / 1 |
| Simulated daily/task notifications and Windows autostart API | 2 / 2 |
| Storage fallback after localStorage becomes unavailable during use | 1 / 1 |
| **Total** | **66 / 66** |

The browser workflow tests ran in Chromium using Playwright. Browser storage was shimmed for deterministic test cases; separate tests explicitly simulated blocked storage. Native Tauri calls were mocked in-browser, so they verify front-end integration and failure handling, not actual Windows plugin execution.

## Static and package checks

- `node --check frontend/app.js`: passed.
- `node --check` on the embedded JavaScript in the standalone HTML preview: passed.
- ZIP archive integrity check: passed.
- Standalone preview generation: passed.
- `npm run build`: **not completed** because Vite dependencies are not installed in this environment (`vite: not found`).
- Native Rust/Tauri build: **not attempted to completion** because Cargo/Rust are unavailable.

## Native Windows smoke tests still required

Before relying on this as the primary copy of personal data, build and test it on the target Windows laptop:

1. Run `npm install` and `npm run tauri dev` from the extracted project folder.
2. Create a task, close the app, relaunch it, and verify the task remains in SQLite.
3. Enable Windows startup, sign out/in, and confirm the app starts hidden in the tray.
4. Enable notifications and verify a daily agenda notification and a scheduled task reminder appear in Windows.
5. Restore a backup and verify notes, tasks, projects, goals, settings and task relationships.
6. Quit using the tray menu and verify the process exits.

Until those native checks are completed, use the portable JSON backup regularly and do not treat the desktop build as fully Windows-verified.


## Version 0.3.1 — Sidebar navigation QA

- Verified the sidebar toggle label and arrow direction are updated for expanded and collapsed states in the `applySidebar` function.
- Verified the collapsed state no longer hides the expand control.
- Verified navigation buttons have `data-tooltip`, `title`, and `aria-label` names.
- Added custom CSS hover/focus tooltips for navigation icons, search, and the expand/collapse control.
- JavaScript syntax check passed.
- Native Windows rendering and click behaviour still require validation on the installed Tauri build.
