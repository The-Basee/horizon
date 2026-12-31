//! Where the app reads and writes. The end-to-end tests give each copy of the app its own places: only a build with
//! the feature `e2e` listens to them, and none is ever shipped.

use std::path::PathBuf;

use tauri::path::Result;
use tauri::{Manager, Runtime};

#[cfg(feature = "e2e")]
use std::env::var_os;

/// The folder of the data.
pub fn data<R: Runtime>(app: &impl Manager<R>) -> Result<PathBuf> {
    #[cfg(feature = "e2e")]
    if let Some(folder) = var_os("HORIZON_DATA_DIR") {
        return Ok(folder.into());
    }
    app.path().app_data_dir()
}

/// Where the person finds what is exported.
pub fn downloads<R: Runtime>(app: &impl Manager<R>) -> Result<PathBuf> {
    #[cfg(feature = "e2e")]
    if let Some(folder) = var_os("HORIZON_DATA_DIR") {
        return Ok(PathBuf::from(folder).join("downloads"));
    }
    // some Linux systems have no Downloads folder
    app.path().download_dir().or_else(|_| app.path().home_dir())
}

/// The answer to the window of the system that asks for a folder: a test cannot use that window.
pub fn picked() -> Option<PathBuf> {
    #[cfg(feature = "e2e")]
    return var_os("HORIZON_PICKED_FOLDER").map(PathBuf::from);
    #[cfg(not(feature = "e2e"))]
    None
}
