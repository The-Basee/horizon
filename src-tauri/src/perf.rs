//! Only in the build that `scripts/perf.mjs` measures, never shipped: a program plays the person in the window.
//! `places.rs` gives the app its own folder.

use std::env::var_os;

use tauri::{Manager, Runtime, WebviewWindowBuilder};

/// Runs the program of `HORIZON_PERF_PAGE` in the page. Its answer is the title of the page, printed as one line.
pub fn play<'a, R: Runtime, M: Manager<R>>(
    builder: WebviewWindowBuilder<'a, R, M>,
) -> tauri::Result<WebviewWindowBuilder<'a, R, M>> {
    let Some(page) = var_os("HORIZON_PERF_PAGE") else {
        return Ok(builder);
    };
    Ok(builder
        // the system draws fewer frames of a window that is covered
        .always_on_top(true)
        .visible_on_all_workspaces(true)
        .initialization_script(std::fs::read_to_string(page)?)
        .on_document_title_changed(|_, title| {
            if title.starts_with('{') {
                println!("{title}");
            }
        }))
}
