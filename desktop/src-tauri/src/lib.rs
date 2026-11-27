//! The ArabicBASIC desktop shell. The editor and REPL are a web page (`../ui`); this runs it in a
//! window and gives it what a web page cannot have: the two `arabicbasic` child processes, files
//! the user has chosen, and a native menu.

mod commands;
mod framing;
mod menu;
mod process;
mod scope;
mod share;

use std::sync::atomic::{AtomicBool, Ordering};
use tauri::{Emitter, Manager, RunEvent, WindowEvent};

/// State that crosses commands and window events.
#[derive(Default)]
pub struct AppState {
    /// The page has loaded and listens for `close-requested`. Until then the window closes at once,
    /// so a page that fails to load cannot trap the user.
    pub frontend_ready: AtomicBool,
    /// The page has agreed to quit (it asked about unsaved changes already).
    pub quitting: AtomicBool,
}

/// Asks the page to confirm before the app closes, if it can.
fn request_close(app: &tauri::AppHandle) -> bool {
    let state = app.state::<AppState>();
    if state.quitting.load(Ordering::SeqCst) || !state.frontend_ready.load(Ordering::SeqCst) {
        return false;
    }
    let _ = app.emit("close-requested", ());
    true
}

pub fn run() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(AppState::default())
        .manage(process::ProcessManager::new())
        .manage(scope::Scope::new())
        .manage(menu::MenuItems::default())
        .invoke_handler(tauri::generate_handler![
            commands::open_process,
            commands::send_to_process,
            commands::close_process,
            commands::frontend_ready,
            commands::quit,
            commands::set_menu,
            commands::set_menu_enabled,
            commands::pick_folder,
            commands::pick_file,
            commands::save_file_as,
            commands::list_dir,
            commands::read_file,
            commands::write_file,
            commands::open_samples_folder,
            commands::open_docs,
            commands::ask_save,
            commands::selftest_config,
            commands::report_selftest,
        ])
        .on_menu_event(|app, event| {
            let _ = app.emit("menu", event.id().0.clone());
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                if request_close(window.app_handle()) {
                    api.prevent_close();
                }
            }
        })
        .build(tauri::generate_context!())
        .expect("error while building the ArabicBASIC app");

    app.run(|handle, event| match event {
        RunEvent::ExitRequested { api, code, .. } => {
            // `code` is set when the app itself decided to exit (the `quit` command).
            if code.is_none() && request_close(handle) {
                api.prevent_exit();
            }
        }
        RunEvent::Exit => handle.state::<process::ProcessManager>().kill_all(),
        _ => {}
    });
}
