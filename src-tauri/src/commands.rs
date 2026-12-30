//! One function for each command: read the input, call the core, return its answer.
//!
//! An id arrives as text, so that a wrong one is an `INVALID_VALUE` like any other wrong value.

use horizon_core::{
    AppInfo,
    model::ItemId,
    ops::{
        self, Actor, ApplyError, BatchRequest, BatchResult, Change, DiagramView, HistoryStep,
        IconLookup, Operation,
    },
    projects::{self, ProjectSummary, Template},
};
use serde::Deserialize;
use specta::Type;
use tauri::{AppHandle, Manager, State};

use crate::agents::{self, AgentSetup};
use crate::app::App;
use crate::error::{AppError, AppErrorCode};
use crate::events::DiagramChanged;

type Answer<T> = Result<T, AppError>;

/// Operations that are not read yet, so that a wrong one is reported with its index.
#[derive(Debug, Deserialize, Type)]
#[serde(transparent)]
pub struct Operations(#[specta(type = Vec<Operation>)] Vec<serde_json::Value>);

/// shortcut: no icon exists yet, replace it with the search of the kit in K1.2
struct NoKit;

impl IconLookup for NoKit {
    fn exists(&self, _: &str) -> bool {
        false
    }

    fn suggest(&self, _: &str) -> Vec<String> {
        Vec::new()
    }
}

#[tauri::command]
pub fn app_info() -> AppInfo {
    horizon_core::app_info()
}

/// What to paste in an AI client.
#[tauri::command]
pub fn agent_setup(handle: AppHandle) -> Answer<AgentSetup> {
    let data = handle
        .path()
        .app_data_dir()
        .map_err(|error| AppError::internal(&error))?;
    agents::setup(&data).map_err(|error| AppError::internal(&error))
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
        .run(move |db| ops::apply_batch(db, &NoKit, request))
        .await?;
    if !is_empty {
        app.notify(DiagramChanged {
            diagram_id,
            revision: result.revision,
            actor: Actor::User.to_string(),
            changed_ids: result.changed_ids.clone(),
        });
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
        app.notify(DiagramChanged {
            diagram_id,
            revision: step.revision,
            actor: Actor::User.to_string(),
            changed_ids: step.changed_ids.clone(),
        });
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

#[cfg(test)]
mod tests {
    use std::sync::{Arc, Mutex};

    use serde_json::{Value, json};
    use tauri::{Manager, async_runtime::block_on, test::MockRuntime};

    use super::*;

    struct Bench {
        app: tauri::App<MockRuntime>,
        events: Arc<Mutex<Vec<DiagramChanged>>>,
        _folder: tempfile::TempDir,
    }

    impl Bench {
        fn new() -> Self {
            let folder = tempfile::tempdir().unwrap();
            let events = Arc::new(Mutex::new(Vec::new()));
            let app = tauri::test::mock_app();
            let sent = events.clone();
            app.manage(App::open(folder.path(), move |change| {
                sent.lock().unwrap().push(change);
            }));
            Self {
                app,
                events,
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
    fn a_wrong_id_is_an_invalid_value() {
        let bench = Bench::new();

        let error = block_on(open_project(bench.state(), "nope".to_owned())).unwrap_err();

        assert_eq!(error.code, AppErrorCode::InvalidValue);
    }

    #[test]
    fn data_that_cannot_be_opened_is_explained_without_its_path() {
        let folder = tempfile::tempdir().unwrap();
        // a file where the folder should be
        let path = folder.path().join("data");
        std::fs::write(&path, "").unwrap();
        let app = tauri::test::mock_app();
        app.manage(App::open(&path, |_| {}));

        let error = block_on(list_projects(app.state())).unwrap_err();

        assert_eq!(error.code, AppErrorCode::Internal);
        assert_eq!(error.message, "the data folder cannot be used");
    }
}
