fn main() {
    // Only the commands listed here can be called from the web view, and each needs a permission
    // (see capabilities/default.json).
    let commands: &[&str] = &[
        "open_process",
        "send_to_process",
        "close_process",
        "frontend_ready",
        "quit",
        "set_menu",
        "set_menu_enabled",
        "pick_folder",
        "pick_file",
        "save_file_as",
        "list_dir",
        "read_file",
        "write_file",
        "open_samples_folder",
        "open_docs",
        "ask_save",
        "selftest_config",
        "report_selftest",
    ];
    tauri_build::try_build(
        tauri_build::Attributes::new().app_manifest(tauri_build::AppManifest::new().commands(commands)),
    )
    .expect("failed to run tauri-build");
}
