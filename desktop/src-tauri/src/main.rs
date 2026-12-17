// Only window controls use native APIs. Files stay in webview storage.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("CWemu could not start");
}
