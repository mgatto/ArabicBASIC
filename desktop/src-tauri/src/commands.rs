//! The commands the web page can call. Every one is listed in `build.rs` and allowed in
//! `capabilities/default.json`.

use crate::menu::{self, MenuItems, MenuModel};
use crate::process::{Kind, Launcher, ProcessEvent, ProcessManager};
use crate::scope::{Scope, MAX_FILE_BYTES};
use crate::share;
use crate::AppState;
use serde::Serialize;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::Ordering;
use tauri::ipc::Channel;
use tauri::{AppHandle, State};
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons, MessageDialogResult};

// ---- the child processes -------------------------------------------------------------------

/// Starts `arabicbasic lsp` or `arabicbasic session`; its messages arrive on `on_event`.
#[tauri::command]
pub fn open_process(
    kind: String,
    locale: String,
    debug: bool,
    on_event: Channel<ProcessEvent>,
    processes: State<'_, ProcessManager>,
) -> Result<u32, String> {
    let kind = Kind::parse(&kind).ok_or_else(|| format!("unknown kind {kind:?}"))?;
    let launcher = Launcher::locate()?;
    processes.open(
        &launcher,
        kind,
        &locale,
        debug,
        Box::new(move |event| {
            let _ = on_event.send(event);
        }),
    )
}

#[tauri::command]
pub fn send_to_process(id: u32, message: String, processes: State<'_, ProcessManager>) -> Result<(), String> {
    processes.send(id, &message)
}

#[tauri::command]
pub fn close_process(id: u32, processes: State<'_, ProcessManager>) {
    processes.close(id);
}

// ---- the window ----------------------------------------------------------------------------

/// The page is loaded and handles `close-requested`.
#[tauri::command]
pub fn frontend_ready(state: State<'_, AppState>) {
    state.frontend_ready.store(true, Ordering::SeqCst);
}

/// Quits for good (the page has dealt with unsaved changes).
#[tauri::command]
pub fn quit(app: AppHandle, state: State<'_, AppState>) {
    state.quitting.store(true, Ordering::SeqCst);
    app.exit(0);
}

#[tauri::command]
pub fn set_menu(app: AppHandle, model: MenuModel, items: State<'_, MenuItems>) -> Result<(), String> {
    let built = menu::build(&app, &model, &items)?;
    app.set_menu(built).map(|_| ()).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn set_menu_enabled(id: String, enabled: bool, items: State<'_, MenuItems>) -> Result<(), String> {
    match items.0.lock().unwrap().get(&id) {
        Some(item) => item.set_enabled(enabled).map_err(|e| e.to_string()),
        None => Err(format!("no menu item {id:?}")),
    }
}

// ---- files ---------------------------------------------------------------------------------

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Located {
    pub path: String,
    pub name: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OpenedFile {
    pub path: String,
    pub name: String,
    pub content: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DirEntry {
    pub name: String,
    pub path: String,
    pub is_dir: bool,
}

fn name_of(path: &Path) -> String {
    path.file_name()
        .map_or_else(|| path.display().to_string(), |n| n.to_string_lossy().into_owned())
}

fn located(path: &Path) -> Located {
    Located {
        path: path.to_string_lossy().into_owned(),
        name: name_of(path),
    }
}

/// Reads a text file. A leading byte order mark is dropped.
fn read_text(path: &Path) -> Result<String, String> {
    let size = fs::metadata(path).map_err(|e| e.to_string())?.len();
    if size > MAX_FILE_BYTES {
        return Err(format!("the file is too large ({size} bytes)"));
    }
    let bytes = fs::read(path).map_err(|e| e.to_string())?;
    let text = String::from_utf8(bytes).map_err(|_| "the file is not UTF-8 text".to_owned())?;
    Ok(text.strip_prefix('\u{feff}').map(str::to_owned).unwrap_or(text))
}

/// Lets the user pick the folder to work in.
#[tauri::command]
pub async fn pick_folder(app: AppHandle, scope: State<'_, Scope>) -> Result<Option<Located>, String> {
    let Some(picked) = app.dialog().file().blocking_pick_folder() else {
        return Ok(None);
    };
    let path = picked.into_path().map_err(|e| e.to_string())?;
    let real = scope.grant_folder(&path).ok_or("that is not a folder")?;
    Ok(Some(located(&real)))
}

/// Lets the user pick a file to open.
#[tauri::command]
pub async fn pick_file(app: AppHandle, scope: State<'_, Scope>) -> Result<Option<OpenedFile>, String> {
    let Some(picked) = app
        .dialog()
        .file()
        .add_filter("ArabicBASIC", &["bas"])
        .blocking_pick_file()
    else {
        return Ok(None);
    };
    let path = picked.into_path().map_err(|e| e.to_string())?;
    let real = scope.grant_file(&path).ok_or("cannot open that file")?;
    let content = read_text(&real)?;
    Ok(Some(OpenedFile {
        path: real.to_string_lossy().into_owned(),
        name: name_of(&real),
        content,
    }))
}

/// Lets the user choose where to save, and saves.
#[tauri::command]
pub async fn save_file_as(
    app: AppHandle,
    scope: State<'_, Scope>,
    content: String,
    suggested_name: String,
    start_in: Option<String>,
) -> Result<Option<Located>, String> {
    let mut dialog = app
        .dialog()
        .file()
        .add_filter("ArabicBASIC", &["bas"])
        .set_file_name(suggested_name);
    if let Some(folder) = start_in.as_deref().and_then(|p| scope.check(Path::new(p))) {
        dialog = dialog.set_directory(folder);
    }
    let Some(picked) = dialog.blocking_save_file() else {
        return Ok(None);
    };
    let mut path: PathBuf = picked.into_path().map_err(|e| e.to_string())?;
    if path.extension().is_none() {
        path.set_extension("bas");
    }
    let real = scope.grant_file(&path).ok_or("cannot save there")?;
    fs::write(&real, content).map_err(|e| e.to_string())?;
    Ok(Some(located(&real)))
}

/// The sub-folders and `.bas` files of a granted folder, folders first. Hidden entries are left out.
#[tauri::command]
pub fn list_dir(path: String, scope: State<'_, Scope>) -> Result<Vec<DirEntry>, String> {
    let real = scope.check(Path::new(&path)).ok_or("that folder was not opened")?;
    let mut entries = Vec::new();
    for entry in fs::read_dir(&real).map_err(|e| e.to_string())?.flatten() {
        let name = entry.file_name().to_string_lossy().into_owned();
        if name.starts_with('.') {
            continue;
        }
        // follow links, but only to what the grants allow
        let Some(target) = scope.check(&entry.path()) else {
            continue;
        };
        let is_dir = target.is_dir();
        if is_dir || name.to_lowercase().ends_with(".bas") {
            entries.push(DirEntry {
                name,
                path: entry.path().to_string_lossy().into_owned(),
                is_dir,
            });
        }
        if entries.len() >= 5000 {
            break;
        }
    }
    entries.sort_by(|a, b| {
        b.is_dir
            .cmp(&a.is_dir)
            .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
    });
    Ok(entries)
}

#[tauri::command]
pub fn read_file(path: String, scope: State<'_, Scope>) -> Result<String, String> {
    let real = scope.check(Path::new(&path)).ok_or("that file was not opened")?;
    read_text(&real)
}

#[tauri::command]
pub fn write_file(path: String, content: String, scope: State<'_, Scope>) -> Result<(), String> {
    let real = scope
        .check_writable(Path::new(&path))
        .ok_or("that file was not opened, or it is read-only")?;
    fs::write(real, content).map_err(|e| e.to_string())
}

/// Opens the sample programs installed with the app as a folder the page may read but not change.
/// `None` when this copy of the app has no samples next to it.
#[tauri::command]
pub fn open_samples_folder(scope: State<'_, Scope>) -> Option<Located> {
    let folder = share::examples(&share::locate_here()?);
    scope.grant_read_only_folder(&folder).map(|real| located(&real))
}

/// Opens the user guide installed with the app in the web browser. `false` when this copy of the
/// app has no guide next to it.
#[tauri::command]
pub fn open_docs() -> Result<bool, String> {
    let Some(index) = share::locate_here().and_then(|folder| share::documentation(&folder)) else {
        return Ok(false);
    };
    share::open_in_default_program(&index).map_err(|e| e.to_string())?;
    Ok(true)
}

/// "Save changes?": `save`, `discard` or `cancel`.
#[tauri::command]
pub async fn ask_save(
    app: AppHandle,
    message: String,
    save: String,
    discard: String,
    cancel: String,
) -> Result<String, String> {
    let result = app
        .dialog()
        .message(message)
        .buttons(MessageDialogButtons::YesNoCancelCustom(
            save.clone(),
            discard.clone(),
            cancel,
        ))
        .blocking_show_with_result();
    Ok(match result {
        MessageDialogResult::Yes => "save",
        MessageDialogResult::No => "discard",
        MessageDialogResult::Custom(name) if name == save => "save",
        MessageDialogResult::Custom(name) if name == discard => "discard",
        _ => "cancel",
    }
    .to_owned())
}

// ---- self-test -----------------------------------------------------------------------------

/// What the page's self-test should do, if this build has one.
#[derive(Serialize)]
pub struct SelftestConfig {
    /// The window language to run in (`ar` or `en`), from `ARABICBASIC_SELFTEST_LANG`.
    pub language: Option<String>,
    /// A folder to work in, from `ARABICBASIC_SELFTEST_FOLDER`. A native dialog cannot be driven
    /// from a test, so a self-test build grants this one up front, as picking it would.
    pub folder: Option<Located>,
}

/// `None` in every build but a self-test build.
#[tauri::command]
pub fn selftest_config(app: AppHandle, scope: State<'_, Scope>) -> Option<SelftestConfig> {
    if !cfg!(feature = "selftest") {
        return None;
    }
    // A window started by a script is not always the active one, and an editor in an inactive window
    // closes its completion list as soon as it loses focus. Bring it to the front so the checks do
    // not depend on what else is running.
    if let Some(window) = tauri::Manager::get_webview_window(&app, "main") {
        let _ = window.set_focus();
    }
    let folder = std::env::var("ARABICBASIC_SELFTEST_FOLDER")
        .ok()
        .and_then(|path| scope.grant_folder(Path::new(&path)))
        .map(|real| located(&real));
    Some(SelftestConfig {
        language: std::env::var("ARABICBASIC_SELFTEST_LANG").ok(),
        folder,
    })
}

/// The page's self-test result: written to the file named by `ARABICBASIC_SELFTEST_OUT`, then the
/// app quits.
#[tauri::command]
pub fn report_selftest(app: AppHandle, report: String) -> Result<(), String> {
    if !cfg!(feature = "selftest") {
        return Err("this build has no self-test".to_owned());
    }
    let out =
        std::env::var("ARABICBASIC_SELFTEST_OUT").map_err(|_| "ARABICBASIC_SELFTEST_OUT is not set".to_owned())?;
    fs::write(out, report).map_err(|e| e.to_string())?;
    app.exit(0);
    Ok(())
}
