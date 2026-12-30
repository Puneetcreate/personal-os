use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    Manager, WindowEvent,
};
use tauri_plugin_sql::{Builder as SqlBuilder, Migration, MigrationKind};
use tauri_plugin_autostart::MacosLauncher;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let migrations = vec![
        Migration { version: 1, description: "create_notes", sql: "CREATE TABLE notes (id TEXT PRIMARY KEY NOT NULL, data TEXT NOT NULL);", kind: MigrationKind::Up },
        Migration { version: 2, description: "create_tasks", sql: "CREATE TABLE tasks (id TEXT PRIMARY KEY NOT NULL, data TEXT NOT NULL);", kind: MigrationKind::Up },
        Migration { version: 3, description: "create_projects", sql: "CREATE TABLE projects (id TEXT PRIMARY KEY NOT NULL, data TEXT NOT NULL);", kind: MigrationKind::Up },
        Migration { version: 4, description: "create_goals", sql: "CREATE TABLE goals (id TEXT PRIMARY KEY NOT NULL, data TEXT NOT NULL);", kind: MigrationKind::Up },
        Migration { version: 5, description: "create_resources", sql: "CREATE TABLE resources (id TEXT PRIMARY KEY NOT NULL, data TEXT NOT NULL);", kind: MigrationKind::Up },
        Migration { version: 6, description: "create_habits", sql: "CREATE TABLE habits (id TEXT PRIMARY KEY NOT NULL, data TEXT NOT NULL);", kind: MigrationKind::Up },
        Migration { version: 7, description: "create_reviews", sql: "CREATE TABLE reviews (id TEXT PRIMARY KEY NOT NULL, data TEXT NOT NULL);", kind: MigrationKind::Up },
        Migration { version: 8, description: "create_settings", sql: "CREATE TABLE settings (id TEXT PRIMARY KEY NOT NULL, data TEXT NOT NULL);", kind: MigrationKind::Up },
    ];

    tauri::Builder::default()
        .plugin(
            SqlBuilder::default()
                .add_migrations("sqlite:personal-os.db", migrations)
                .build(),
        )
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_autostart::init(
            MacosLauncher::LaunchAgent,
            Some(vec!["--background"]),
        ))
        .setup(|app| {
            let open_item = MenuItem::with_id(app, "open", "Open Personal OS", true, None::<&str>)?;
            let quit_item = MenuItem::with_id(app, "quit", "Quit Personal OS", true, None::<&str>)?;
            let tray_menu = Menu::with_items(app, &[&open_item, &quit_item])?;
            let tray_icon = app
                .default_window_icon()
                .cloned()
                .ok_or("Personal OS is missing its default application icon")?;

            TrayIconBuilder::new()
                .icon(tray_icon)
                .menu(&tray_menu)
                .tooltip("Personal OS — Puneet")
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "open" => {
                        if let Some(window) = app.get_webview_window("main") {
                            let _ = window.show();
                            let _ = window.set_focus();
                        }
                    }
                    "quit" => app.exit(0),
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        let app = tray.app_handle();
                        if let Some(window) = app.get_webview_window("main") {
                            let _ = window.show();
                            let _ = window.set_focus();
                        }
                    }
                })
                .build(app)?;

            // The autostart plugin passes --background. Start quietly in the tray after login.
            let background_start = std::env::args().any(|arg| arg == "--background");
            if background_start {
                if let Some(window) = app.get_webview_window("main") {
                    window.hide()?;
                }
            }

            Ok(())
        })
        // Closing the window keeps the app alive in the system tray so reminders can continue.
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                let _ = window.hide();
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running Personal OS");
}
