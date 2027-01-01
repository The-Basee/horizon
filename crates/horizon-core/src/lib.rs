//! Rules and data. This crate knows nothing about windows, so every rule can be tested alone.

pub mod agent;
pub mod db;
pub mod document;
pub mod drawing;
pub mod export;
pub mod import;
pub mod kit;
pub mod model;
pub mod ops;
pub mod projects;
mod settings;
pub mod sync;
pub mod window;

use serde::Serialize;

/// What the interface shows about the running app.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, specta::Type)]
pub struct AppInfo {
    pub version: String,
}

#[must_use]
pub fn app_info() -> AppInfo {
    AppInfo {
        version: env!("CARGO_PKG_VERSION").to_owned(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn app_info_has_the_workspace_version() {
        assert_eq!(app_info().version, env!("CARGO_PKG_VERSION"));
    }
}
