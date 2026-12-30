//! The app without its window: closing it hides it, and an app that nobody uses stops.

use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Mutex, PoisonError};
use std::time::Duration;

use tauri::{AppHandle, Manager, WebviewWindow};
use tauri_specta::Event;

use crate::events::AgentsChanged;
use crate::tray;

/// Given by `horizon-mcp` when it starts the app for an agent.
pub const OPTION: &str = "--background";

/// How long the app stays without a window and without an agent.
const PATIENCE: Duration = Duration::from_mins(5);

#[derive(Default)]
pub struct Background {
    agents: Mutex<Vec<String>>,
    /// Goes up when something changes, so that an older wait ends without an effect.
    changes: AtomicU64,
}

impl Background {
    /// The names of the connected agents.
    pub fn agents(&self) -> Vec<String> {
        self.agents
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .clone()
    }
}

fn window(app: &AppHandle) -> Option<WebviewWindow> {
    app.get_webview_window("main")
}

pub fn show(app: &AppHandle) {
    #[cfg(target_os = "macos")]
    report(app.set_activation_policy(tauri::ActivationPolicy::Regular));
    if let Some(window) = window(app) {
        report(window.show());
        report(window.unminimize());
        report(window.set_focus());
    }
}

pub fn hide(app: &AppHandle) {
    if let Some(window) = window(app) {
        report(window.hide());
    }
    stay(app);
}

/// Goes on without a window, for as long as someone needs it.
pub fn stay(app: &AppHandle) {
    // no icon in the Dock
    #[cfg(target_os = "macos")]
    report(app.set_activation_policy(tauri::ActivationPolicy::Accessory));
    stop_when_unused(app);
}

pub fn agents_changed(app: &AppHandle, names: Vec<String>) {
    let state = app.state::<Background>();
    *state.agents.lock().unwrap_or_else(PoisonError::into_inner) = names;
    tray::refresh(app);
    report(AgentsChanged.emit(app));
    stop_when_unused(app);
}

fn stop_when_unused(app: &AppHandle) {
    let app = app.clone();
    let turn = app
        .state::<Background>()
        .changes
        .fetch_add(1, Ordering::Relaxed)
        + 1;
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(PATIENCE).await;
        let state = app.state::<Background>();
        let is_last = state.changes.load(Ordering::Relaxed) == turn;
        // when the system does not say, the person may see the window
        let is_seen = window(&app).is_some_and(|window| window.is_visible().unwrap_or(true));
        if is_last && !is_seen && state.agents().is_empty() {
            app.exit(0);
        }
    });
}

fn report(done: tauri::Result<()>) {
    if let Err(error) = done {
        eprintln!("the window did not follow: {error}");
    }
}
