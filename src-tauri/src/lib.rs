//! The desktop shell: one window, and typed commands over `horizon-core`. Rules do not live here.

mod agent_socket;
mod agents;
mod app;
mod background;
mod commands;
mod dropped;
mod error;
mod events;
mod folders;
mod layout_bridge;
#[cfg(feature = "perf")]
mod perf;
#[cfg(target_os = "linux")]
mod pinch;
mod place;
mod places;
mod tray;
mod typing;

use std::path::{Path, PathBuf};

use specta_typescript::{Error, Typescript};
use tauri::{Manager, WebviewWindowBuilder, WindowEvent, path::BaseDirectory};
use tauri_specta::{Builder, ErrorHandlingMode, Event, collect_commands, collect_events};

use app::App;
use background::Background;
use dropped::Dropped;
use events::{
    AgentsChanged, DiagramChanged, DocumentChanged, DrawingRequested, FilesDragged, FolderChanged,
    ImportProgress, Quitting, Saved,
};
use folders::Folders;
use layout_bridge::Bridge;
use place::Place;

/// Every command the interface may call. `src/ipc/bindings.ts` is generated from this list.
/// A new one is also added to `build.rs` and to `capabilities/main.json`.
fn registered() -> Builder<tauri::Wry> {
    Builder::new()
        // one TypeScript type for each Rust type: what is read and what is written have the same shape
        .disable_serde_phases()
        .error_handling(ErrorHandlingMode::Throw)
        .commands(collect_commands![
            commands::app_info,
            commands::agent_setup,
            commands::connected_agents,
            commands::list_projects,
            commands::create_project,
            commands::rename_project,
            commands::duplicate_project,
            commands::delete_project,
            commands::list_trash,
            commands::restore_project,
            commands::delete_project_forever,
            commands::open_project,
            commands::get_project_on_screen,
            commands::save_project_on_screen,
            commands::save_view,
            commands::set_table_refresh,
            commands::get_document,
            commands::save_document,
            commands::create_document,
            commands::components_table,
            commands::document_typing,
            commands::open_link,
            commands::back_up,
            commands::list_backups,
            commands::restore_backup,
            commands::get_diagram,
            commands::recent_changes,
            commands::apply_batch,
            commands::undo,
            commands::redo,
            commands::save_layout,
            commands::drawing_requests,
            commands::answer_drawing,
            commands::get_drawing,
            commands::save_drawing,
            commands::replace_groups,
            commands::search_kit,
            commands::list_kit,
            commands::match_icons,
            commands::get_assets,
            commands::export_diagram,
            commands::copy_picture,
            commands::show_in_folder,
            commands::export_choices,
            commands::save_export_choices,
            commands::import_asset,
            commands::read_copied,
            commands::read_dropped,
            commands::import_zip,
            commands::list_clouds,
            commands::import_cloud,
            commands::stop_import,
            commands::list_images,
            commands::rename_image,
            commands::set_dark_version,
            commands::delete_image,
            commands::link_folder,
            commands::open_folder,
            commands::unlink_folder,
            commands::sync_folder,
            commands::resolve_file,
            commands::quit,
            commands::keep_open,
        ])
        .events(collect_events![
            AgentsChanged,
            DiagramChanged,
            DocumentChanged,
            DrawingRequested,
            FilesDragged,
            FolderChanged,
            ImportProgress,
            Quitting
        ])
        .typ::<error::AppError>()
}

/// Writes the TypeScript side of the commands. Run it with `pnpm generate:bindings`.
///
/// # Errors
/// When a type has no TypeScript form, or the file cannot be written.
pub fn export_bindings(path: &Path) -> Result<(), Error> {
    registered().export(Typescript::default(), path)
}

/// `kit.db`: a debug build, even an installed one, reads the one `pnpm dev` left in the source folder. A release build
/// reads the one of its installer.
fn kit_file(app: &tauri::App) -> tauri::Result<PathBuf> {
    if cfg!(debug_assertions) {
        Ok(Path::new(env!("CARGO_MANIFEST_DIR")).join("../kit/kit.db"))
    } else if cfg!(feature = "perf") {
        // scripts/perf.mjs puts it there. Tauri only looks there when the folder above has the name "target"
        Ok(std::env::current_exe()?.with_file_name("kit.db"))
    } else {
        app.path().resolve("kit.db", BaseDirectory::Resource)
    }
}

/// Opens the app and returns when it stops.
///
/// # Errors
/// When the window cannot be created, or the system gives no folder for the data.
pub fn run() -> tauri::Result<()> {
    let registered = registered();
    let builder = tauri::Builder::default();
    // first, so that a second copy stops before it does anything
    #[cfg(not(any(feature = "e2e", feature = "perf")))]
    let builder = builder.plugin(tauri_plugin_single_instance::init(|app, options, _| {
        // two agents may start the app at the same moment: that is not a person who opens it
        if !options.iter().any(|option| option == background::OPTION) {
            background::show(app);
        }
    }));
    // a measured copy runs beside the one of the person, and the tests run several copies at the same time, each with its own data
    #[cfg(feature = "e2e")]
    let builder = builder.plugin(tauri_plugin_wdio_webdriver::init());
    let app = builder
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .invoke_handler(registered.invoke_handler())
        .setup(move |app| {
            registered.mount_events(app)?;
            let handle = app.handle().clone();
            let folder = places::data(app)?;
            let (folders, changes) = Folders::new();
            let changed = folders.clone();
            let state = App::open(&folder, &kit_file(app)?, move |change| {
                changed.changed();
                let sent = match change {
                    Saved::Diagram(change) => change.emit(&handle),
                    Saved::Document(change) => change.emit(&handle),
                };
                if let Err(error) = sent {
                    eprintln!("the interface was not told about a change: {error}");
                }
            });
            state.start();
            if let Err(error) = agents::keep_program(&folder) {
                eprintln!("the program for agents was not copied: {error}");
            }
            app.manage(state);
            app.manage(Background::default());
            app.manage(Place::default());
            app.manage(Bridge::to_window(app.handle()));
            app.manage(Dropped::default());
            app.manage(commands::StopImport::default());
            if let Some(config) = app.config().app.windows.first() {
                let window = WebviewWindowBuilder::from_config(app.handle(), config)?;
                #[cfg(feature = "perf")]
                let window = perf::play(window)?;
                let window = window
                    // on Linux, a pasted image can be read in no other way
                    .enable_clipboard_access()
                    // macOS draws its buttons over the interface. Elsewhere the interface has its own, in place of a bar
                    .decorations(cfg!(target_os = "macos"))
                    .build()?;
                place::restore(&window, config);
            }
            let app = app.handle();
            app.manage(folders.clone());
            folders.start(app.clone(), changes);
            tray::start(app);
            #[cfg(target_os = "macos")]
            tray::replace_quit(app)?;
            // a hidden window cannot be driven by the tests
            if !cfg!(feature = "e2e") && std::env::args().any(|option| option == background::OPTION)
            {
                background::stay(app);
            } else {
                background::show(app);
            }
            agent_socket::start(app);
            #[cfg(target_os = "linux")]
            if let Some(window) = app.get_webview_window("main") {
                pinch::give_to_canvas(&window);
            }
            Ok(())
        })
        .on_window_event(|window, event| match event {
            WindowEvent::CloseRequested { api, .. } => {
                api.prevent_close();
                place::remember(window.app_handle());
                background::hide(window.app_handle());
            }
            WindowEvent::Moved(_) | WindowEvent::Resized(_) => place::changed(window.app_handle()),
            WindowEvent::DragDrop(event) => dropped::tell(window, event),
            _ => {}
        })
        .build(tauri::generate_context!())?;
    app.run(|_app, _event| {
        // a click on the icon in the Dock
        #[cfg(target_os = "macos")]
        if let tauri::RunEvent::Reopen { .. } = _event {
            background::show(_app);
        }
    });
    Ok(())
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

    #[test]
    fn the_window_is_allowed_exactly_the_commands() {
        let capability: serde_json::Value =
            serde_json::from_str(include_str!("../capabilities/main.json")).unwrap();
        assert_eq!(capability["windows"], serde_json::json!(["main"]));
        let (commands, others): (Vec<_>, Vec<_>) = capability["permissions"]
            .as_array()
            .unwrap()
            .iter()
            .map(|permission| permission.as_str().unwrap())
            .partition(|permission| permission.starts_with("allow-"));
        // the events, and the title bar that moves the window and holds its buttons. One more has its reason in the pull request
        assert_eq!(
            others,
            [
                "core:event:allow-listen",
                "core:event:allow-unlisten",
                "core:window:allow-close",
                "core:window:allow-internal-toggle-maximize",
                "core:window:allow-minimize",
                "core:window:allow-start-dragging",
                "core:window:allow-toggle-maximize",
            ]
        );
        let mut allowed: Vec<_> = commands
            .iter()
            .map(|name| name.trim_start_matches("allow-").replace('-', "_"))
            .collect();
        allowed.sort();

        let folder = tempfile::tempdir().unwrap();
        let bindings = folder.path().join("bindings.ts");
        export_bindings(&bindings).unwrap();
        let bindings = std::fs::read_to_string(bindings).unwrap();
        // each command is written as __TAURI_INVOKE<Answer>("name", ...
        let mut registered: Vec<_> = bindings
            .lines()
            .filter(|line| line.contains("__TAURI_INVOKE<"))
            .map(|line| line.split('"').nth(1).unwrap().to_owned())
            .collect();
        registered.sort();

        assert_eq!(allowed, registered);
    }
}
