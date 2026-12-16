// CWemu desktop: shows the bare page in a native window. The page needs no
// native APIs: people add their own files with the page's file pickers, and
// the page keeps them in the webview's own storage.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("CWemu could not start");
}
