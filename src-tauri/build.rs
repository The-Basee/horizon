use tauri_build::{AppManifest, Attributes};

/// Listed here, a command is refused until `capabilities/main.json` allows it.
const COMMANDS: &[&str] = &[
    "app_info",
    "agent_setup",
    "connected_agents",
    "list_projects",
    "create_project",
    "rename_project",
    "duplicate_project",
    "delete_project",
    "open_project",
    "save_view",
    "list_trash",
    "restore_project",
    "delete_project_forever",
    "recent_changes",
    "get_document",
    "save_document",
    "create_document",
    "open_link",
    "back_up",
    "list_backups",
    "restore_backup",
    "get_diagram",
    "apply_batch",
    "undo",
    "redo",
    "save_layout",
    "search_kit",
    "list_kit",
    "match_icons",
    "get_assets",
    "export_diagram",
    "import_asset",
    "read_dropped",
    "list_images",
    "rename_image",
    "set_dark_version",
    "delete_image",
    "link_folder",
    "open_folder",
    "unlink_folder",
    "sync_folder",
    "resolve_file",
    "quit",
    "keep_open",
];

fn main() -> Result<(), Box<dyn std::error::Error>> {
    tauri_build::try_build(Attributes::new().app_manifest(AppManifest::new().commands(COMMANDS)))?;
    Ok(())
}
