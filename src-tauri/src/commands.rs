//! One function for each command: read the input, call the core, return its answer.
//!
//! An id arrives as text, so that a wrong one is an `INVALID_VALUE` like any other wrong value.

use horizon_core::{
    AppInfo,
    agent::Drawn,
    db::Db,
    db::backup::{self, Backup},
    document::{self, ComponentsTable, Document},
    drawing::{self, DrawingError, Mark},
    export::{self, Choices, ExportError, Format, Picture},
    import::{
        self, Cloud, CloudPack, CloudReport, Copied, ImportError, ImportedAsset, ProjectImage,
        ZipReport,
    },
    kit::{AssetData, KitHit, KitList},
    model::{AssetKey, ItemId},
    ops::{
        self, Actor, ApplyError, BatchRequest, BatchResult, Change, DiagramView, HistoryStep,
        Operation, Placed,
    },
    projects::{self, ProjectSummary, Template, View},
    sync::{self, FolderState, Keep},
};
use serde::{Deserialize, Serialize};
use specta::Type;
use tauri::{AppHandle, Manager, State, async_runtime::spawn_blocking, image::Image};
use tauri_plugin_clipboard_manager::ClipboardExt;
use tauri_plugin_dialog::{DialogExt, FilePath};
use tauri_specta::Event;

use std::path::{Path, PathBuf};
use std::sync::{
    Arc,
    atomic::{AtomicBool, AtomicU32, Ordering},
};

use crate::agents::{self, AgentSetup};
use crate::app::App;
use crate::background::{self, Background};
use crate::dropped::Dropped;
use crate::error::{AppError, AppErrorCode};
use crate::events::{DiagramChanged, DocumentChanged, ImportProgress, Saved};
use crate::folders::{self, Folders};
use crate::layout_bridge::{Bridge, DrawingRequest};
use crate::places;

type Answer<T> = Result<T, AppError>;

/// Operations that are not read yet, so that a wrong one is reported with its index.
#[derive(Debug, Deserialize, Type)]
#[serde(transparent)]
pub struct Operations(#[specta(type = Vec<Operation>)] Vec<serde_json::Value>);

#[tauri::command]
pub fn app_info() -> AppInfo {
    horizon_core::app_info()
}

/// What to paste in an AI client.
#[tauri::command]
pub fn agent_setup(handle: AppHandle) -> Answer<AgentSetup> {
    let data = places::data(&handle).map_err(|error| AppError::internal(&error))?;
    agents::setup(&data).map_err(|error| AppError::internal(&error))
}

/// The names the connected AI clients give themselves, for example `claude-code`. A name can be there twice.
#[tauri::command]
pub fn connected_agents(background: State<'_, Background>) -> Vec<String> {
    background.agents()
}

/// The last opened first, without the ones in the trash.
#[tauri::command]
pub async fn list_projects(app: State<'_, App>) -> Answer<Vec<ProjectSummary>> {
    app.run(projects::list).await
}

/// Empty without a template.
#[tauri::command]
pub async fn create_project(
    app: State<'_, App>,
    name: String,
    template: Option<Template>,
) -> Answer<ProjectSummary> {
    app.run(move |db| projects::create(db, &name, template))
        .await
}

#[tauri::command]
pub async fn rename_project(
    app: State<'_, App>,
    id: String,
    name: String,
) -> Answer<ProjectSummary> {
    let id = ItemId::try_from(id)?;
    app.run(move |db| projects::rename(db, id, &name)).await
}

#[tauri::command]
pub async fn duplicate_project(app: State<'_, App>, id: String) -> Answer<ProjectSummary> {
    let id = ItemId::try_from(id)?;
    app.run(move |db| projects::duplicate(db, id)).await
}

/// Moves it to the trash.
#[tauri::command]
pub async fn delete_project(app: State<'_, App>, id: String) -> Answer<()> {
    let id = ItemId::try_from(id)?;
    app.run(move |db| projects::delete(db, id)).await
}

/// The last deleted first.
#[tauri::command]
pub async fn list_trash(app: State<'_, App>) -> Answer<Vec<ProjectSummary>> {
    app.run(projects::list_trash).await
}

/// Takes it out of the trash.
#[tauri::command]
pub async fn restore_project(app: State<'_, App>, id: String) -> Answer<ProjectSummary> {
    let id = ItemId::try_from(id)?;
    app.run(move |db| projects::restore(db, id)).await
}

/// Only from the trash. It cannot be undone.
#[tauri::command]
pub async fn delete_project_forever(app: State<'_, App>, id: String) -> Answer<()> {
    let id = ItemId::try_from(id)?;
    app.run(move |db| projects::delete_forever(db, id)).await
}

/// Puts it first in the list.
#[tauri::command]
pub async fn open_project(app: State<'_, App>, id: String) -> Answer<ProjectSummary> {
    let id = ItemId::try_from(id)?;
    app.run(move |db| projects::open(db, id)).await
}

/// The project that was on the screen when the app stopped. `null` for Home, and when it is gone or in the trash.
#[tauri::command]
pub async fn get_project_on_screen(app: State<'_, App>) -> Answer<Option<ItemId>> {
    app.run(projects::on_screen).await
}

/// What the app opens on the next time. `null` is Home.
#[tauri::command]
pub async fn save_project_on_screen(app: State<'_, App>, id: Option<ItemId>) -> Answer<()> {
    app.run(move |db| projects::set_on_screen(db, id)).await
}

/// Remembers what an open project shows. `document_width` is in percent.
#[tauri::command]
pub async fn save_view(
    app: State<'_, App>,
    id: String,
    view: View,
    document_width: u32,
) -> Answer<ProjectSummary> {
    let id = ItemId::try_from(id)?;
    app.run(move |db| projects::save_view(db, id, view, document_width))
        .await
}

/// The text of `arch.md`, or `null` when the project has none.
#[tauri::command]
pub async fn get_document(app: State<'_, App>, project_id: String) -> Answer<Option<Document>> {
    let id = ItemId::try_from(project_id)?;
    app.run(move |db| document::read(db, id)).await
}

/// `base_hash` is the hash of the text the person started from. `DOCUMENT_CHANGED` when it is another one by now.
#[tauri::command]
pub async fn save_document(
    app: State<'_, App>,
    project_id: String,
    markdown: String,
    base_hash: Option<String>,
) -> Answer<Document> {
    let id = ItemId::try_from(project_id)?;
    let save = move |db: &_| document::save(db, id, markdown, base_hash.as_deref(), &Actor::User);
    let saved = app.run(save).await?;
    announce_document(&app, id, &saved);
    Ok(saved)
}

/// Writes an outline with the name of the project. A document that is there stays as it is.
#[tauri::command]
pub async fn create_document(app: State<'_, App>, project_id: String) -> Answer<Document> {
    let id = ItemId::try_from(project_id)?;
    let document = app.run(move |db| document::create(db, id)).await?;
    announce_document(&app, id, &document);
    Ok(document)
}

/// The text with its table of the components made again. Nothing is saved: the interface puts it in what is typed.
#[tauri::command]
pub async fn components_table(
    app: State<'_, App>,
    project_id: String,
    markdown: String,
) -> Answer<ComponentsTable> {
    let id = ItemId::try_from(project_id)?;
    let kit = app.kit()?;
    app.run(move |db| document::components_table(db, &kit, id, &markdown))
        .await
}

/// Whether the table of the components in `arch.md` follows the diagram by itself.
#[tauri::command]
pub async fn set_table_refresh(
    app: State<'_, App>,
    id: String,
    is_on: bool,
) -> Answer<ProjectSummary> {
    let id = ItemId::try_from(id)?;
    app.run(move |db| projects::set_table_refresh(db, id, is_on))
        .await
}

/// Whether the person has written something that is not saved yet: agents wait before they change the text.
#[tauri::command]
pub fn document_typing(
    app: State<'_, App>,
    project_id: String,
    is_typing: bool,
) -> Result<(), AppError> {
    app.typing.set(ItemId::try_from(project_id)?, is_typing);
    Ok(())
}

/// Opens the address of a link in the browser or the mail app of the system.
#[tauri::command]
pub async fn open_link(address: String) -> Answer<()> {
    if !document::may_open(&address) {
        let message = "only web and mail addresses can be opened";
        return Err(AppError::new(AppErrorCode::InvalidValue, message));
    }
    spawn_blocking(move || tauri_plugin_opener::open_url(address, None::<&str>))
        .await
        .map_err(|error| AppError::internal(&error))?
        .map_err(|error| AppError::internal(&error))
}

fn announce_document(app: &App, project_id: ItemId, document: &Document) {
    app.notify(Saved::Document(DocumentChanged {
        project_id,
        hash: document.hash.clone(),
        actor: Actor::User.to_string(),
    }));
}

/// Writes everything in one file of the Downloads folder.
#[tauri::command]
pub async fn back_up(handle: AppHandle, app: State<'_, App>) -> Answer<Backup> {
    let [downloads, _] = backup_folders(&handle)?;
    app.run(move |db| backup::make(db, &downloads)).await
}

/// The backups of the Downloads folder and the ones kept by a restore, the newest first.
#[tauri::command]
pub async fn list_backups(handle: AppHandle, app: State<'_, App>) -> Answer<Vec<Backup>> {
    let folders = backup_folders(&handle)?;
    app.run(move |_| backup::list(&folders)).await
}

/// Replaces everything. What was there is kept as another backup. Read all the data again after it.
#[tauri::command]
pub async fn restore_backup(handle: AppHandle, app: State<'_, App>, name: String) -> Answer<()> {
    let folders = backup_folders(&handle)?;
    app.run(move |db| backup::restore(db, &name, &folders, &folders[1]))
        .await?;
    app.read_clouds();
    Ok(())
}

/// The Downloads folder, then the one of the app.
fn backup_folders(handle: &AppHandle) -> Answer<[PathBuf; 2]> {
    let data = places::data(handle).map_err(|error| AppError::internal(&error))?;
    Ok([downloads(handle)?, data.join("backups")])
}

fn downloads(handle: &AppHandle) -> Answer<PathBuf> {
    places::downloads(handle).map_err(|error| AppError::internal(&error))
}

#[tauri::command]
pub async fn get_diagram(app: State<'_, App>, diagram_id: String) -> Answer<DiagramView> {
    let id = ItemId::try_from(diagram_id)?;
    app.run(move |db| ops::read_diagram(db, id))
        .await?
        .ok_or_else(|| {
            let message = "this diagram does not exist, or its project is in the trash";
            AppError::new(AppErrorCode::NotFound, message)
        })
}

/// The last changes in words, the newest first. At most 50.
#[tauri::command]
pub async fn recent_changes(
    app: State<'_, App>,
    diagram_id: String,
    count: u32,
) -> Answer<Vec<Change>> {
    let id = ItemId::try_from(diagram_id)?;
    app.run(move |db| ops::recent_changes(db, id, count.min(50)))
        .await
}

/// All the operations or none. Refused, the error holds every problem.
#[tauri::command]
pub async fn apply_batch(
    app: State<'_, App>,
    diagram_id: String,
    operations: Operations,
    expected_revision: Option<u32>,
) -> Answer<BatchResult> {
    let diagram_id = ItemId::try_from(diagram_id)?;
    let request = BatchRequest {
        diagram_id,
        actor: Actor::User,
        operations: ops::parse(operations.0).map_err(ApplyError::Refused)?,
        expected_revision,
    };
    let is_empty = request.operations.is_empty();
    let result = app
        .run_with_icons(move |db, icons| ops::apply_batch(db, icons, request))
        .await?;
    if !is_empty {
        app.notify(Saved::Diagram(DiagramChanged {
            diagram_id,
            revision: result.revision,
            actor: Actor::User.to_string(),
            changed_ids: result.changed_ids.clone(),
        }));
    }
    Ok(result)
}

/// `null` when there is nothing to undo.
#[tauri::command]
pub async fn undo(app: State<'_, App>, diagram_id: String) -> Answer<Option<HistoryStep>> {
    let id = ItemId::try_from(diagram_id)?;
    let step = app.run(move |db| ops::undo(db, id)).await?;
    Ok(announce(&app, id, step))
}

/// `null` when there is nothing to do again.
#[tauri::command]
pub async fn redo(app: State<'_, App>, diagram_id: String) -> Answer<Option<HistoryStep>> {
    let id = ItemId::try_from(diagram_id)?;
    let step = app.run(move |db| ops::redo(db, id)).await?;
    Ok(announce(&app, id, step))
}

fn announce(app: &App, diagram_id: ItemId, step: Option<HistoryStep>) -> Option<HistoryStep> {
    step.inspect(|step| {
        app.notify(Saved::Diagram(DiagramChanged {
            diagram_id,
            revision: step.revision,
            actor: Actor::User.to_string(),
            changed_ids: step.changed_ids.clone(),
        }));
    })
}

/// Ignored when the diagram has another revision by now.
#[tauri::command]
pub async fn save_layout(
    app: State<'_, App>,
    diagram_id: String,
    revision: u32,
    geometry: String,
) -> Answer<()> {
    let id = ItemId::try_from(diagram_id)?;
    app.run(move |db| ops::save_layout(db, id, revision, &geometry))
        .await
}

/// Turns the groups of an older diagram into drawings. Answers whether it was done.
#[tauri::command]
pub async fn replace_groups(
    app: State<'_, App>,
    diagram_id: String,
    revision: u32,
    places: Vec<Placed>,
    marks: Vec<Mark>,
    geometry: Option<String>,
) -> Answer<bool> {
    let id = ItemId::try_from(diagram_id)?;
    let changed_ids = places.iter().map(|place| place.id).collect();
    let saved = app
        .run(move |db| {
            let saved = ops::replace_groups(db, id, revision, &places, marks)?;
            // before the window hears of it. Without these places, the layout is only computed again
            if let (Some(revision), Some(geometry)) = (saved, geometry) {
                let _ = ops::save_layout(db, id, revision, &geometry);
            }
            Ok::<_, DrawingError>(saved)
        })
        .await?;
    if let Some(revision) = saved {
        app.notify(Saved::Diagram(DiagramChanged {
            diagram_id: id,
            revision,
            actor: Actor::User.to_string(),
            changed_ids,
        }));
    }
    Ok(saved.is_some())
}

/// The diagrams that agents wait for, until each one is answered.
#[tauri::command]
pub fn drawing_requests(bridge: State<'_, Bridge>) -> Vec<DrawingRequest> {
    bridge.requests()
}

/// `null` when the diagram could not be placed.
#[tauri::command]
pub fn answer_drawing(bridge: State<'_, Bridge>, id: u32, drawn: Option<Drawn>) {
    bridge.answer(id, drawn);
}

/// What the person drew over a diagram.
#[tauri::command]
pub async fn get_drawing(app: State<'_, App>, diagram_id: String) -> Answer<Vec<Mark>> {
    let id = ItemId::try_from(diagram_id)?;
    app.run(move |db| drawing::read(db, id)).await
}

/// Replaces the whole drawing.
#[tauri::command]
pub async fn save_drawing(app: State<'_, App>, diagram_id: String, marks: Vec<Mark>) -> Answer<()> {
    let id = ItemId::try_from(diagram_id)?;
    app.run(move |db| drawing::save(db, id, &marks)).await
}

/// The icons of the kit and of the project, the best match first. At most 100. An empty text gives the last ones used.
#[tauri::command]
pub async fn search_kit(
    app: State<'_, App>,
    text: String,
    project_id: Option<String>,
    limit: u32,
) -> Answer<Vec<KitHit>> {
    let project = project_id.map(ItemId::try_from).transpose()?;
    let kit = app.kit()?;
    app.run(move |db| kit.search(db, &text, project, limit as usize))
        .await
}

/// Every icon of the kit and of the project, with where it comes from. Without the pictures.
#[tauri::command]
pub async fn list_kit(app: State<'_, App>, project_id: Option<String>) -> Answer<KitList> {
    let project = project_id.map(ItemId::try_from).transpose()?;
    let kit = app.kit()?;
    app.run(move |db| kit.list(db, project)).await
}

/// The icon that has each of these names, in the same order. `null` when none has it exactly.
#[tauri::command]
pub async fn match_icons(app: State<'_, App>, names: Vec<String>) -> Answer<Vec<Option<AssetKey>>> {
    Ok(app.kit()?.named(&names))
}

/// The pictures of these icons, each one once. A key that does not exist is left out.
#[tauri::command]
pub async fn get_assets(app: State<'_, App>, keys: Vec<AssetKey>) -> Answer<Vec<AssetData>> {
    let kit = app.kit()?;
    app.run(move |db| kit.assets(db, &keys)).await
}

#[derive(Debug, Serialize, Type)]
pub struct Exported {
    /// The name of the file in the Downloads folder.
    name: String,
    /// The characters that Horizon cannot draw: an empty box is in their place.
    missing: Vec<char>,
    /// Less than 1 when a PDF had to be made smaller: no page can be so long.
    page_scale: f32,
}

/// Writes the SVG text of the interface as a file named after its title. `scale` is for a PNG.
#[tauri::command]
pub async fn export_diagram(
    handle: AppHandle,
    svg: String,
    format: Format,
    scale: f32,
) -> Answer<Exported> {
    let folder = downloads(&handle)?;
    let work = move || {
        let picture = Picture::read(&svg)?;
        let bytes = picture.write(format, scale)?;
        Ok(Exported {
            name: export::save(&folder, picture.title(), format, &bytes)?,
            missing: picture.missing().to_vec(),
            page_scale: picture.page_scale(format),
        })
    };
    spawn_blocking(work)
        .await
        .map_err(|error| AppError::internal(&error))?
        .map_err(|error: ExportError| error.into())
}

/// Puts the SVG text of the interface in the clipboard, as an image. Answers the characters that Horizon cannot draw.
#[tauri::command]
pub async fn copy_picture(handle: AppHandle, svg: String, scale: f32) -> Answer<Vec<char>> {
    let work = move || {
        let picture = Picture::read(&svg)?;
        let pixels = picture.pixels(scale)?;
        let image = Image::new_owned(pixels.rgba, pixels.width, pixels.height);
        handle
            .clipboard()
            .write_image(&image)
            .map_err(|error| AppError::internal(&error))?;
        Ok(picture.missing().to_vec())
    };
    spawn_blocking(work)
        .await
        .map_err(|error| AppError::internal(&error))?
}

/// Shows a file that `export_diagram` wrote, in the file manager of the system. `name` is never a path.
#[tauri::command]
pub async fn show_in_folder(handle: AppHandle, name: String) -> Answer<()> {
    let file = export::saved(&downloads(&handle)?, &name)?;
    spawn_blocking(move || tauri_plugin_opener::reveal_item_in_dir(file))
        .await
        .map_err(|error| AppError::internal(&error))?
        .map_err(|error| AppError::internal(&error))
}

/// What was chosen for the last picture.
#[tauri::command]
pub async fn export_choices(app: State<'_, App>) -> Answer<Choices> {
    app.run(export::last).await
}

#[tauri::command]
pub async fn save_export_choices(app: State<'_, App>, choices: Choices) -> Answer<()> {
    app.run(move |db| export::remember(db, &choices)).await
}

/// Adds an image to a project, under a name made from the one of its file.
#[tauri::command]
pub async fn import_asset(
    app: State<'_, App>,
    project_id: ItemId,
    file_name: String,
    data: Vec<u8>,
) -> Answer<ImportedAsset> {
    app.run(move |db| import::import_asset(db, project_id, &file_name, data))
        .await
}

/// What was copied, ready to be pasted in this project. Its images are added when the project does not have them.
#[tauri::command]
pub async fn read_copied(app: State<'_, App>, project_id: ItemId, text: String) -> Answer<Copied> {
    app.run(move |db| import::read_copied(db, project_id, &text))
        .await
}

/// The content of a file that was dropped on the window. The event `files-dragged` has its id.
#[tauri::command]
pub async fn read_dropped(dropped: State<'_, Dropped>, id: u32) -> Answer<Vec<u8>> {
    let path = dropped.path(id)?;
    let data = spawn_blocking(move || import::read_file(&path))
        .await
        .map_err(|error| AppError::internal(&error))?;
    Ok(data?)
}

/// Whether the person stopped the import of a ZIP.
#[derive(Default)]
pub struct StopImport(Arc<AtomicBool>);

#[tauri::command]
pub fn stop_import(stop: State<'_, StopImport>) {
    stop.0.store(true, Ordering::Relaxed);
}

/// Reads a ZIP and gives it to `work`, with what tells the interface how far it is. `null` when the person stops it.
async fn open_zip<T: Send + 'static>(
    handle: &AppHandle,
    app: &App,
    file: PathBuf,
    work: impl FnOnce(&Db, &Path, &[u8], &dyn Fn(u32, u32) -> bool) -> Result<T, ImportError>
    + Send
    + 'static,
) -> Answer<Option<T>> {
    let stop = handle.state::<StopImport>().0.clone();
    stop.store(false, Ordering::Relaxed);
    let handle = handle.clone();
    let last = AtomicU32::new(u32::MAX);
    let tell = move |done: u32, total: u32| {
        let percent = done * 100 / total.max(1);
        if last.swap(percent, Ordering::Relaxed) != percent
            && let Err(error) = (ImportProgress { done, total }).emit(&handle)
        {
            eprintln!("the interface was not told about an import: {error}");
        }
        !stop.load(Ordering::Relaxed)
    };
    app.run(move |db| {
        let data = import::read_zip(&file)?;
        match work(db, &file, &data, &tell) {
            Err(ImportError::Stopped) => Ok(None),
            answer => answer.map(Some),
        }
    })
    .await
}

/// Adds the images of a ZIP to a project: of a dropped one, or of the one that the person chooses. `null` when they
/// close the window or stop it.
#[tauri::command]
pub async fn import_zip(
    handle: AppHandle,
    app: State<'_, App>,
    dropped: State<'_, Dropped>,
    project_id: ItemId,
    dropped_id: Option<u32>,
) -> Answer<Option<ZipReport>> {
    let file = match dropped_id {
        Some(id) => Some(dropped.path(id)?),
        None => pick_zip(&handle).await?,
    };
    let Some(file) = file else { return Ok(None) };
    open_zip(&handle, &app, file, move |db, _, data, tell| {
        import::import_zip(db, project_id, data, tell)
    })
    .await
}

/// The clouds whose official icons a person can download, and what is there already.
#[tauri::command]
pub async fn list_clouds(app: State<'_, App>) -> Answer<Vec<CloudPack>> {
    app.run(import::list_clouds).await
}

/// Adds the icons of the official pack that the person chooses, for every project. `null` when they close the window
/// or stop it.
#[tauri::command]
pub async fn import_cloud(
    handle: AppHandle,
    app: State<'_, App>,
    cloud: Cloud,
) -> Answer<Option<CloudReport>> {
    let Some(file) = pick_zip(&handle).await? else {
        return Ok(None);
    };
    let report = open_zip(&handle, &app, file, move |db, file, data, tell| {
        let name = file.file_stem().unwrap_or_default().to_string_lossy();
        import::import_cloud(db, cloud, &name, data, tell)
    })
    .await?;
    app.read_clouds();
    Ok(report)
}

/// The images a person added to a project, the last one first.
#[tauri::command]
pub async fn list_images(app: State<'_, App>, project_id: ItemId) -> Answer<Vec<ProjectImage>> {
    app.run(move |db| import::list_images(db, project_id)).await
}

/// `aliases` are the other names it is found by.
#[tauri::command]
pub async fn rename_image(
    app: State<'_, App>,
    key: AssetKey,
    name: String,
    aliases: Vec<String>,
) -> Answer<()> {
    let id = image_id(key)?;
    app.run(move |db| import::rename_image(db, id, &name, &aliases))
        .await
}

/// The picture for the dark theme. `null` takes it away.
#[tauri::command]
pub async fn set_dark_version(
    app: State<'_, App>,
    key: AssetKey,
    data: Option<Vec<u8>>,
) -> Answer<()> {
    let id = image_id(key)?;
    app.run(move |db| import::set_dark_version(db, id, data))
        .await
}

/// What had it as its icon gets the generic look.
#[tauri::command]
pub async fn delete_image(app: State<'_, App>, key: AssetKey) -> Answer<()> {
    let id = image_id(key)?;
    let changed = app
        .run_with_icons(move |db, icons| import::delete_image(db, icons, id))
        .await?;
    if let Some((diagram_id, result)) = changed {
        app.notify(Saved::Diagram(DiagramChanged {
            diagram_id,
            revision: result.revision,
            actor: Actor::User.to_string(),
            changed_ids: result.changed_ids,
        }));
    }
    Ok(())
}

fn image_id(key: AssetKey) -> Answer<ItemId> {
    match key {
        AssetKey::Project(id) => Ok(id),
        AssetKey::Kit(_) => Err(ImportError::NoImage.into()),
    }
}

/// Asks for a folder in the window of the system. The interface never sends a path.
async fn pick_folder(handle: &AppHandle) -> Answer<Option<PathBuf>> {
    if let Some(folder) = places::picked() {
        return Ok(Some(folder));
    }
    let dialog = handle.dialog().file();
    let folder = spawn_blocking(move || dialog.blocking_pick_folder())
        .await
        .map_err(|error| AppError::internal(&error))?;
    path_of(folder)
}

/// The same, for a ZIP.
async fn pick_zip(handle: &AppHandle) -> Answer<Option<PathBuf>> {
    let dialog = handle.dialog().file().add_filter("ZIP", &["zip"]);
    let file = spawn_blocking(move || dialog.blocking_pick_file())
        .await
        .map_err(|error| AppError::internal(&error))?;
    path_of(file)
}

fn path_of(chosen: Option<FilePath>) -> Answer<Option<PathBuf>> {
    chosen
        .map(|chosen| {
            chosen
                .into_path()
                .map_err(|error| AppError::internal(&error))
        })
        .transpose()
}

/// Links a project to a folder that the person chooses. `null` when they close the window.
#[tauri::command]
pub async fn link_folder(
    handle: AppHandle,
    app: State<'_, App>,
    folders: State<'_, Folders>,
    project_id: String,
) -> Answer<Option<ProjectSummary>> {
    let project_id = ItemId::try_from(project_id)?;
    let Some(folder) = pick_folder(&handle).await? else {
        return Ok(None);
    };
    app.run(move |db| sync::link(db, project_id, &folder))
        .await?;
    folders.changed();
    app.run(move |db| projects::get(db, project_id))
        .await
        .map(Some)
}

/// Opens the project of a folder that the person chooses. `null` when they close the window.
#[tauri::command]
pub async fn open_folder(
    handle: AppHandle,
    app: State<'_, App>,
    folders: State<'_, Folders>,
) -> Answer<Option<ProjectSummary>> {
    let Some(folder) = pick_folder(&handle).await? else {
        return Ok(None);
    };
    let project = app.run(move |db| sync::open_folder(db, &folder)).await?;
    let id = project.id;
    // its files are read before it is shown
    app.run(move |db| sync::sync(db, id, None)).await?;
    folders.changed();
    Ok(Some(project))
}

/// The files stay in the folder.
#[tauri::command]
pub async fn unlink_folder(
    app: State<'_, App>,
    folders: State<'_, Folders>,
    project_id: String,
) -> Answer<()> {
    let project_id = ItemId::try_from(project_id)?;
    app.run(move |db| sync::unlink(db, project_id)).await?;
    folders.changed();
    Ok(())
}

/// Brings the files in step and says which ones are not. `picture` is the diagram as an SVG. `null` without a folder.
#[tauri::command]
pub async fn sync_folder(
    app: State<'_, App>,
    project_id: String,
    picture: Option<String>,
) -> Answer<Option<FolderState>> {
    let project_id = ItemId::try_from(project_id)?;
    let work = move |db: &_| -> Result<_, AppError> {
        // the text of the interface becomes shapes, like every SVG that is shared
        let picture = picture
            .map(|svg| Picture::read(&svg)?.write(Format::Svg, 1.0))
            .transpose()?
            .and_then(|svg| String::from_utf8(svg).ok());
        Ok(sync::sync(db, project_id, picture.as_deref())?)
    };
    Ok(app.run(work).await?.map(|(state, loaded)| {
        folders::announce(&app, project_id, loaded);
        state
    }))
}

/// Answers a file that changed on both sides. The other version is kept with the backups.
#[tauri::command]
pub async fn resolve_file(
    handle: AppHandle,
    app: State<'_, App>,
    folders: State<'_, Folders>,
    project_id: String,
    path: String,
    keep: Keep,
) -> Answer<()> {
    let project_id = ItemId::try_from(project_id)?;
    let backups = backup_folders(&handle)?[1].join("files");
    let loaded = app
        .run(move |db| sync::resolve(db, project_id, &path, keep, &backups))
        .await?;
    folders::announce(&app, project_id, loaded);
    folders.changed();
    Ok(())
}

/// Stops the app: the answer to `Quitting`.
#[tauri::command]
pub fn quit(handle: AppHandle) {
    handle.exit(0);
}

/// The other answer to `Quitting`: a text could not be saved, so the person is asked in the window.
#[tauri::command]
pub fn keep_open(handle: AppHandle) {
    background::keep_open(&handle);
}

#[cfg(test)]
mod tests {
    use std::sync::{Arc, Mutex};

    use serde_json::{Value, json};
    use tauri::{Manager, async_runtime::block_on, test::MockRuntime};

    use super::*;

    struct Bench {
        app: tauri::App<MockRuntime>,
        events: Arc<Mutex<Vec<DiagramChanged>>>,
        documents: Arc<Mutex<Vec<DocumentChanged>>>,
        _folder: tempfile::TempDir,
    }

    impl Bench {
        fn new() -> Self {
            let folder = tempfile::tempdir().unwrap();
            let events = Arc::new(Mutex::new(Vec::new()));
            let app = tauri::test::mock_app();
            let documents = Arc::new(Mutex::new(Vec::new()));
            let sent = (events.clone(), documents.clone());
            let kit = folder.path().join("kit.db");
            app.manage(App::open(folder.path(), &kit, move |change| match change {
                Saved::Diagram(change) => sent.0.lock().unwrap().push(change),
                Saved::Document(change) => sent.1.lock().unwrap().push(change),
            }));
            Self {
                app,
                events,
                documents,
                _folder: folder,
            }
        }

        fn state(&self) -> State<'_, App> {
            self.app.state()
        }

        /// A new project and its diagram.
        fn project(&self) -> (String, String) {
            let project = block_on(create_project(self.state(), "A".to_owned(), None)).unwrap();
            let id = project.id.to_string();
            let opened = block_on(open_project(self.state(), id.clone())).unwrap();
            assert_eq!(opened, project);
            (id, opened.diagram_id.to_string())
        }

        fn send(&self, diagram: &str, operations: Value) -> Answer<BatchResult> {
            let operations = serde_json::from_value(operations).unwrap();
            block_on(apply_batch(
                self.state(),
                diagram.to_owned(),
                operations,
                None,
            ))
        }

        fn read(&self, diagram: &str) -> Answer<DiagramView> {
            block_on(get_diagram(self.state(), diagram.to_owned()))
        }

        fn names(&self) -> Vec<String> {
            let projects = block_on(list_projects(self.state())).unwrap();
            projects.into_iter().map(|project| project.name).collect()
        }

        fn revisions(&self) -> Vec<u32> {
            let events = self.events.lock().unwrap();
            events.iter().map(|event| event.revision).collect()
        }
    }

    fn add(name: &str) -> Value {
        json!([{ "op": "add_component", "name": name }])
    }

    #[test]
    fn the_commands_of_a_project() {
        let bench = Bench::new();
        let (id, diagram) = bench.project();

        block_on(rename_project(bench.state(), id.clone(), "B".to_owned())).unwrap();
        assert_eq!(bench.names(), ["B"]);
        let copy = block_on(duplicate_project(bench.state(), id.clone())).unwrap();
        assert_eq!(copy.name, "B (copy)");
        block_on(delete_project(bench.state(), id.clone())).unwrap();
        assert_eq!(bench.names(), ["B (copy)"]);
        assert_eq!(
            bench.read(&diagram).unwrap_err().code,
            AppErrorCode::NotFound
        );

        block_on(restore_project(bench.state(), id.clone())).unwrap();
        assert!(bench.read(&diagram).is_ok());
        block_on(delete_project(bench.state(), id.clone())).unwrap();
        assert_eq!(block_on(list_trash(bench.state())).unwrap().len(), 1);
        block_on(delete_project_forever(bench.state(), id)).unwrap();
        assert_eq!(block_on(list_trash(bench.state())).unwrap(), []);
    }

    #[test]
    fn event_after_commit() {
        let bench = Bench::new();
        let (_, diagram) = bench.project();

        let result = bench.send(&diagram, add("API")).unwrap();

        let event = bench.events.lock().unwrap()[0].clone();
        assert_eq!(event.diagram_id.to_string(), diagram);
        assert_eq!((event.revision, event.actor.as_str()), (1, "user"));
        assert_eq!(event.changed_ids, result.changed_ids);
        assert_eq!(bench.read(&diagram).unwrap().revision, 1);
        let changes = block_on(recent_changes(bench.state(), diagram, 3)).unwrap();
        assert_eq!(changes[0].text, "Added API");
    }

    #[test]
    fn no_event_on_error() {
        let bench = Bench::new();
        let (_, diagram) = bench.project();

        let error = bench.send(&diagram, add(" ")).unwrap_err();
        assert_eq!(error.code, AppErrorCode::Refused);
        assert_eq!(error.problems[0].index, Some(0));
        let error = bench
            .send(&diagram, json!([{ "op": "relayout" }, { "op": "explode" }]))
            .unwrap_err();
        assert_eq!(error.problems[0].index, Some(1));
        bench.send(&diagram, json!([])).unwrap();

        assert_eq!(bench.revisions(), [0; 0]);
    }

    #[test]
    fn a_document_is_saved_then_announced() {
        let bench = Bench::new();
        let (id, _) = bench.project();
        let read = || block_on(get_document(bench.state(), id.clone())).unwrap();
        let save = |text: &str, base: &Document| {
            let (text, base) = (text.to_owned(), Some(base.hash.clone()));
            block_on(save_document(bench.state(), id.clone(), text, base))
        };

        assert_eq!(read(), None);
        let outline = block_on(create_document(bench.state(), id.clone())).unwrap();
        let saved = save("mine", &outline).unwrap();
        let late = save("late", &outline).unwrap_err();

        assert_eq!(late.code, AppErrorCode::DocumentChanged);
        assert_eq!(read(), Some(saved.clone()));
        let events = bench.documents.lock().unwrap();
        let hashes: Vec<_> = events.iter().map(|event| event.hash.as_str()).collect();
        assert_eq!(hashes, [outline.hash, saved.hash]);
        assert_eq!(
            (events[0].project_id.to_string(), events[0].actor.as_str()),
            (id.clone(), "user")
        );
    }

    #[test]
    fn a_script_or_a_file_is_not_opened() {
        for address in ["javascript:alert(1)", "file:///etc/passwd"] {
            let error = block_on(open_link(address.to_owned())).unwrap_err();
            assert_eq!(error.code, AppErrorCode::InvalidValue);
        }
    }

    #[test]
    fn undo_and_redo_are_announced() {
        let bench = Bench::new();
        let (_, diagram) = bench.project();
        bench.send(&diagram, add("API")).unwrap();

        let back = |diagram: &str| block_on(undo(bench.state(), diagram.to_owned())).unwrap();
        assert_eq!(back(&diagram).unwrap().revision, 2);
        assert_eq!(back(&diagram), None);
        assert!(bench.read(&diagram).unwrap().diagram.components.is_empty());
        let again = block_on(redo(bench.state(), diagram.clone())).unwrap();
        assert_eq!(again.unwrap().revision, 3);
        assert_eq!(bench.revisions(), [1, 2, 3]);
    }

    #[test]
    fn an_old_layout_is_not_saved() {
        let bench = Bench::new();
        let (_, diagram) = bench.project();
        bench.send(&diagram, add("API")).unwrap();
        let save = |revision, text: &str| {
            let (diagram, text) = (diagram.clone(), text.to_owned());
            block_on(save_layout(bench.state(), diagram, revision, text)).unwrap();
            bench.read(&diagram_of(&bench)).unwrap().geometry
        };
        fn diagram_of(bench: &Bench) -> String {
            bench.events.lock().unwrap()[0].diagram_id.to_string()
        }

        assert_eq!(save(0, "{}"), None);
        assert_eq!(save(1, "{}").as_deref(), Some("{}"));
    }

    #[test]
    fn without_the_kit_only_the_icons_are_refused() {
        let bench = Bench::new();
        let (_, diagram) = bench.project();

        let search = search_kit(bench.state(), "redis".to_owned(), None, 5);
        let errors = [
            block_on(search).unwrap_err(),
            block_on(get_assets(bench.state(), Vec::new())).unwrap_err(),
            block_on(list_kit(bench.state(), None)).unwrap_err(),
        ];
        let icon = json!([{ "op": "add_component", "name": "A", "icon": "redis" }]);
        let refused = bench.send(&diagram, icon).unwrap_err();

        for error in errors {
            assert_eq!(error.code, AppErrorCode::Internal);
            assert_eq!(
                error.message,
                "the icons cannot be read: install Horizon again"
            );
        }
        assert_eq!(refused.code, AppErrorCode::Refused);
        assert!(bench.send(&diagram, add("API")).is_ok());
    }

    #[test]
    fn a_wrong_id_is_an_invalid_value() {
        let bench = Bench::new();

        let error = block_on(open_project(bench.state(), "nope".to_owned())).unwrap_err();
        assert_eq!(error.code, AppErrorCode::InvalidValue);

        let search = search_kit(bench.state(), String::new(), Some("nope".to_owned()), 5);
        assert_eq!(
            block_on(search).unwrap_err().code,
            AppErrorCode::InvalidValue
        );
    }

    #[test]
    fn data_that_cannot_be_opened_is_explained_without_its_path() {
        let folder = tempfile::tempdir().unwrap();
        // a file where the folder should be
        let path = folder.path().join("data");
        std::fs::write(&path, "").unwrap();
        let app = tauri::test::mock_app();
        app.manage(App::open(&path, &path, |_| {}));

        let error = block_on(list_projects(app.state())).unwrap_err();

        assert_eq!(error.code, AppErrorCode::Internal);
        assert_eq!(error.message, "the data folder cannot be used");
    }
}
