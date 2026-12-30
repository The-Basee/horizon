//! One function for each command: read the input, call the core, return its answer.

use horizon_core::AppInfo;

#[tauri::command]
pub fn app_info() -> AppInfo {
    horizon_core::app_info()
}
