//! The desktop shell: one window, and typed commands over `horizon-core`. Rules do not live here.

mod commands;

use std::path::Path;

use horizon_core::{
    model::Diagram,
    ops::{OpError, Operation},
};
use specta_typescript::{Error, Typescript};
use tauri_specta::{Builder, collect_commands};

/// Every command the interface may call. `src/ipc/bindings.ts` is generated from this list.
/// The types are those of `docs/contract.md`, which no command uses yet.
fn registered() -> Builder<tauri::Wry> {
    Builder::new()
        // one TypeScript type for each Rust type: what is read and what is written have the same shape
        .disable_serde_phases()
        .commands(collect_commands![commands::app_info])
        .typ::<Diagram>()
        .typ::<Operation>()
        .typ::<OpError>()
}

/// Writes the TypeScript side of the commands. Run it with `pnpm generate:bindings`.
///
/// # Errors
/// When a type has no TypeScript form, or the file cannot be written.
pub fn export_bindings(path: &Path) -> Result<(), Error> {
    registered().export(Typescript::default(), path)
}

/// Opens the app and returns when it is closed.
///
/// # Errors
/// When the window cannot be created.
pub fn run() -> tauri::Result<()> {
    tauri::Builder::default()
        .invoke_handler(registered().invoke_handler())
        .run(tauri::generate_context!())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn bindings_match_the_commands() {
        let folder = tempfile::tempdir().unwrap();
        let fresh = folder.path().join("bindings.ts");
        export_bindings(&fresh).unwrap();

        let read = |path: &Path| std::fs::read_to_string(path).unwrap().replace("\r\n", "\n");
        let committed = Path::new(env!("CARGO_MANIFEST_DIR")).join("../src/ipc/bindings.ts");
        assert!(
            read(&committed) == read(&fresh),
            "src/ipc/bindings.ts is out of date: run pnpm generate:bindings"
        );
    }
}
