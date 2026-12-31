//! Answers the agents that call through `horizon-mcp`.

use std::sync::Arc;

use horizon_core::agent::{self, AgentError, Change, Drawn, Source, Subject, Wanted};
use horizon_core::export::Format;
use horizon_core::model::ItemId;
use horizon_core::ops::Actor;
use horizon_mcp::address::{self, Address};
use horizon_mcp::message::{Failure, Outcome, Request};
use horizon_mcp::params::{
    EditDiagram, ExportDiagram, FileType, GetDiagram, GetDocument, ImportAsset, OpenProject,
    SearchKit, UpdateDocument,
};
use horizon_mcp::server::{self, Host};
use serde::Serialize;
use serde::de::DeserializeOwned;
use serde_json::Value;
use tauri::{AppHandle, Manager};
use tokio::time::Instant;

use crate::app::App;
use crate::background;
use crate::error::{AppError, AppErrorCode};
use crate::events::{DiagramChanged, DocumentChanged, Saved};
use crate::layout_bridge::{Bridge, PATIENCE};

struct Desk(AppHandle);

impl Host for Desk {
    async fn call(&self, request: Request) -> Outcome {
        answer(&self.0.state::<App>(), &self.0.state::<Bridge>(), request).await
    }

    fn agents_changed(&self, names: Vec<String>) {
        background::agents_changed(&self.0, names);
    }
}

async fn answer(app: &App, bridge: &Bridge, request: Request) -> Outcome {
    let Request { client, params, .. } = request;
    match request.method.as_str() {
        "list_projects" => outcome(app.run(agent::list_projects).await),
        "open_project" => outcome(open_project(app, &client, params).await),
        "search_kit" => outcome(search_kit(app, params).await),
        "import_asset" => outcome(import_asset(app, params).await),
        "get_diagram" => outcome(get_diagram(app, params).await),
        "edit_diagram" => outcome(edit_diagram(app, &client, params).await),
        "get_document" => outcome(get_document(app, params).await),
        "update_document" => outcome(update_document(app, &client, params).await),
        "render_diagram" => outcome(render_diagram(app, bridge, params).await),
        "check_diagram" => outcome(check_diagram(app, bridge, params).await),
        "tidy_diagram" => outcome(tidy_diagram(app, &client, params).await),
        "export_diagram" => outcome(export_diagram(app, bridge, params).await),
        method => Outcome::Error(Failure::new(
            "UNKNOWN_METHOD",
            format!("this version of Horizon has no \"{method}\""),
        )),
    }
}

async fn open_project(app: &App, client: &str, params: Value) -> Result<String, AppError> {
    let OpenProject {
        name,
        project_id,
        create,
    } = read(params)?;
    let wanted = Wanted::new(name, project_id, create)?;
    let opened = app.run(move |db| agent::open_project(db, wanted)).await?;
    if let Some(diagram_id) = opened.new_diagram {
        // the list of projects follows the changes of the diagrams
        app.notify(Saved::Diagram(DiagramChanged {
            diagram_id,
            revision: 0,
            actor: actor(client).to_string(),
            changed_ids: Vec::new(),
        }));
    }
    Ok(opened.text)
}

async fn search_kit(app: &App, params: Value) -> Result<String, AppError> {
    let SearchKit { project_id, texts } = read(params)?;
    let kit = app.kit()?;
    app.run(move |db| agent::search_kit(db, &kit, &project_id.unwrap_or_default(), &texts))
        .await
}

async fn import_asset(app: &App, params: Value) -> Result<String, AppError> {
    let ImportAsset {
        project_id,
        name,
        svg,
        path,
        aliases,
    } = read(params)?;
    let source = Source::new(svg, path)?;
    let project_id = project_id.unwrap_or_default();
    app.run(move |db| agent::import_asset(db, &project_id, &name, &aliases, source))
        .await
}

async fn get_document(app: &App, params: Value) -> Result<agent::Text, AppError> {
    let GetDocument {
        project_id,
        section,
        outline_only,
    } = read(params)?;
    let project_id = project_id.unwrap_or_default();
    app.run(move |db| agent::get_document(db, &project_id, section.as_deref(), outline_only))
        .await
}

async fn update_document(
    app: &App,
    client: &str,
    params: Value,
) -> Result<agent::Written, AppError> {
    let UpdateDocument {
        project_id,
        hash,
        section,
        markdown,
        create,
    } = read(params)?;
    let project_id = project_id.unwrap_or_default();
    if ItemId::try_from(project_id.clone()).is_ok_and(|id| app.typing.is_typing(id)) {
        return Err(AppError::new(
            AppErrorCode::Refused,
            "the user is editing the document. Nothing was written: wait a few seconds, call get_document, then try again",
        ));
    }
    let change = Change {
        hash,
        section,
        markdown,
        create,
    };
    let author = actor(client);
    let written = app
        .run(move |db| agent::update_document(db, &project_id, &author, change))
        .await?;
    app.notify(Saved::Document(DocumentChanged {
        project_id: written.project_id,
        hash: written.hash.clone(),
        actor: actor(client).to_string(),
    }));
    Ok(written)
}

async fn get_diagram(app: &App, params: Value) -> Result<String, AppError> {
    let GetDiagram { project_id } = read(params)?;
    app.run(move |db| agent::get_diagram(db, &project_id.unwrap_or_default()))
        .await
}

async fn edit_diagram(app: &App, client: &str, params: Value) -> Result<agent::Edited, AppError> {
    let EditDiagram {
        project_id,
        operations,
    } = read(params)?;
    let author = actor(client);
    let edited = app
        .run_with_icons(move |db, icons| {
            let project_id = project_id.unwrap_or_default();
            agent::edit_diagram(db, icons, &project_id, author, operations)
        })
        .await?;
    app.notify(Saved::Diagram(DiagramChanged {
        diagram_id: edited.diagram_id,
        revision: edited.revision,
        actor: actor(client).to_string(),
        changed_ids: edited.changed_ids.clone(),
    }));
    Ok(edited)
}

/// The diagram and its picture, both of the newest revision. `None` for an empty diagram.
async fn drawn(
    app: &App,
    bridge: &Bridge,
    project_id: String,
) -> Result<(Subject, Option<Drawn>), AppError> {
    let deadline = Instant::now() + PATIENCE;
    let now = async || {
        let project_id = project_id.clone();
        app.run(move |db| agent::subject(db, &project_id)).await
    };
    let mut subject = now().await?;
    while !subject.is_empty() {
        let drawn = bridge.draw(subject.project.diagram_id, deadline).await?;
        // changed meanwhile: the picture would be an old one
        subject = now().await?;
        if drawn.revision == subject.revision {
            return Ok((subject, Some(drawn)));
        }
    }
    Ok((subject, None))
}

async fn render_diagram(
    app: &App,
    bridge: &Bridge,
    params: Value,
) -> Result<agent::Rendered, AppError> {
    let GetDiagram { project_id } = read(params)?;
    match drawn(app, bridge, project_id.unwrap_or_default()).await? {
        (subject, Some(drawn)) => app.run(move |_| agent::render(&subject, &drawn)).await,
        (_, None) => Ok(agent::nothing_to_draw()),
    }
}

async fn check_diagram(
    app: &App,
    bridge: &Bridge,
    params: Value,
) -> Result<agent::Checked, AppError> {
    let GetDiagram { project_id } = read(params)?;
    let (subject, drawn) = drawn(app, bridge, project_id.unwrap_or_default()).await?;
    let defects = drawn.map_or_else(Vec::new, |drawn| drawn.defects);
    let kit = app.kit().ok();
    app.run(move |db| agent::check(db, kit.as_deref(), &subject, &defects))
        .await
}

async fn tidy_diagram(app: &App, client: &str, params: Value) -> Result<String, AppError> {
    let GetDiagram { project_id } = read(params)?;
    let author = actor(client);
    let tidied = app
        .run_with_icons(move |db, icons| {
            let subject = agent::subject(db, &project_id.unwrap_or_default())?;
            if subject.is_empty() {
                return Ok(None);
            }
            let result = agent::tidy_diagram(db, icons, &subject, author)?;
            Ok::<_, AgentError>(Some((subject.project.diagram_id, result)))
        })
        .await?;
    let Some((diagram_id, result)) = tidied else {
        return Ok(agent::nothing_to_draw().text);
    };
    app.notify(Saved::Diagram(DiagramChanged {
        diagram_id,
        revision: result.revision,
        actor: actor(client).to_string(),
        changed_ids: result.changed_ids,
    }));
    Ok(format!(
        "Laid out again, revision {}. What the person pinned stays. See it with render_diagram.",
        result.revision
    ))
}

async fn export_diagram(app: &App, bridge: &Bridge, params: Value) -> Result<String, AppError> {
    let ExportDiagram {
        project_id,
        name,
        format,
    } = read(params)?;
    let project_id = project_id.unwrap_or_default();
    let format = match format {
        FileType::Png => Format::Png,
        FileType::Svg => Format::Svg,
        FileType::Pdf => Format::Pdf,
    };
    // refused at once: nothing is drawn for it
    let (asked, wanted) = (project_id.clone(), name.clone());
    app.run(move |db| agent::may_export(&agent::subject(db, &asked)?, &wanted, format))
        .await?;
    match drawn(app, bridge, project_id).await? {
        (subject, Some(drawn)) => {
            app.run(move |db| agent::export_diagram(db, &subject, &drawn, &name, format))
                .await
        }
        // emptied meanwhile
        (_, None) => Ok(agent::nothing_to_draw().text),
    }
}

fn read<T: DeserializeOwned>(params: Value) -> Result<T, AppError> {
    serde_json::from_value(params)
        .map_err(|error| AppError::new(AppErrorCode::InvalidValue, error.to_string()))
}

/// The name comes from the AI client: one that breaks the rules of a name does not stop its work.
fn actor(client: &str) -> Actor {
    Actor::agent(client).unwrap_or_else(|_| Actor::Agent("agent".to_owned()))
}

fn outcome(answer: Result<impl Serialize, AppError>) -> Outcome {
    let value = answer.and_then(|answer| {
        serde_json::to_value(answer).map_err(|error| AppError::internal(&error))
    });
    match value {
        Ok(value) => Outcome::Ok(value),
        Err(error) => {
            // the code as the interface reads it, for example NOT_FOUND
            let code = serde_json::to_value(error.code).unwrap_or_default();
            let code = code.as_str().unwrap_or("INTERNAL");
            Outcome::Error(Failure::new(code, error.message))
        }
    }
}

/// Opens the socket. Without it the app still works, only the agents cannot reach it.
pub fn start(app: &AppHandle) {
    let desk = Arc::new(Desk(app.clone()));
    tauri::async_runtime::spawn(async move {
        let listener = match Address::of_this_person() {
            Ok(address) => address::listen(&address).await,
            Err(error) => Err(error),
        };
        match listener {
            Ok(listener) => server::serve(listener, desk).await,
            Err(error) => eprintln!("agents cannot reach the app: {error}"),
        }
    });
}

#[cfg(test)]
mod tests {
    use std::sync::Mutex;

    use horizon_core::{ops::read_diagram, projects, sync};
    use serde_json::json;
    use tauri::async_runtime::block_on;

    use super::*;
    use crate::layout_bridge::tests::page;

    struct Bench {
        app: Arc<App>,
        bridge: Arc<Bridge>,
        events: Arc<Mutex<Vec<DiagramChanged>>>,
        documents: Arc<Mutex<Vec<DocumentChanged>>>,
        _folder: tempfile::TempDir,
    }

    impl Bench {
        /// Without a kit: no icon exists.
        fn new() -> Self {
            let folder = tempfile::tempdir().unwrap();
            let events = Arc::new(Mutex::new(Vec::new()));
            let documents = Arc::new(Mutex::new(Vec::new()));
            let sent = (events.clone(), documents.clone());
            let kit = folder.path().join("kit.db");
            let app = Arc::new(App::open(folder.path(), &kit, move |change| match change {
                Saved::Diagram(change) => sent.0.lock().unwrap().push(change),
                Saved::Document(change) => sent.1.lock().unwrap().push(change),
            }));
            let data = app.clone();
            Self {
                app,
                bridge: page(move |diagram| Some(draw(&data, diagram))),
                events,
                documents,
                _folder: folder,
            }
        }

        fn call(&self, method: &str, params: Value) -> Outcome {
            let request = Request {
                v: 1,
                id: 1,
                method: method.to_owned(),
                client: "claude-code".to_owned(),
                params,
            };
            block_on(answer(&self.app, &self.bridge, request))
        }

        fn ok(&self, method: &str, params: Value) -> Value {
            match self.call(method, params) {
                Outcome::Ok(value) => value,
                Outcome::Error(failure) => panic!("{failure}"),
            }
        }

        fn code(&self, method: &str, params: Value) -> String {
            match self.call(method, params) {
                Outcome::Ok(value) => panic!("{value}"),
                Outcome::Error(failure) => failure.code,
            }
        }

        fn open(&self, name: &str) -> String {
            let text = self.ok("open_project", json!({ "name": name, "create": true }));
            let line = text.as_str().unwrap().lines().nth(1).unwrap();
            line.split(' ').next().unwrap().to_owned()
        }
    }

    /// What the page answers: one line for each component, and never a layout.
    fn draw(app: &App, diagram: ItemId) -> Drawn {
        let view = read_diagram(&app.db().unwrap(), diagram).unwrap().unwrap();
        let names = view.diagram.components.iter().enumerate();
        let lines: String = names
            .map(|(at, item)| {
                format!(
                    r##"<text x="9" y="{}" fill="#fff">{}</text>"##,
                    20 * (at + 1),
                    item.name
                )
            })
            .collect();
        Drawn {
            revision: view.revision,
            svg: format!(
                r#"<svg xmlns="http://www.w3.org/2000/svg" width="400" height="200" viewBox="0 0 400 200">{lines}</svg>"#
            ),
            defects: Vec::new(),
        }
    }

    fn add(name: &str) -> Value {
        json!([{ "op": "add_component", "name": name }])
    }

    #[test]
    fn render_after_edit() {
        let bench = Bench::new();
        let project = bench.open("Shop");
        let call = json!({ "project_id": project });
        let empty = bench.ok("render_diagram", call.clone());
        assert!(empty["text"].as_str().unwrap().contains("nothing to draw"));
        assert_eq!(empty.as_object().unwrap().len(), 1);

        let mut pictures = Vec::new();
        for (revision, name) in [(1, "API"), (2, "Store")] {
            bench.ok(
                "edit_diagram",
                json!({ "project_id": project, "operations": add(name) }),
            );
            let seen = bench.ok("render_diagram", call.clone());
            assert_eq!(
                seen["text"],
                format!("800x400 px, revision {revision}, components={revision}")
            );
            pictures.push(seen["png"].clone());
        }
        assert_ne!(pictures[0], pictures[1]);
        let checked = bench.ok("check_diagram", call);
        assert_eq!(
            checked,
            json!({
                "ok": true,
                "revision": 2,
                "layout_defects": [],
                "suggestions": ["\"API\" has no connection", "\"Store\" has no connection"]
            })
        );
    }

    #[test]
    fn a_change_during_the_wait_is_in_the_picture() {
        let mut bench = Bench::new();
        let project = bench.open("Shop");
        let batch = json!({ "project_id": project, "operations": add("API") });
        bench.ok("edit_diagram", batch.clone());
        let data = bench.app.clone();
        let late = Mutex::new(Some(batch));
        bench.bridge = page(move |diagram| {
            let drawn = draw(&data, diagram);
            // the person works while the page draws
            if let Some(batch) = late.lock().unwrap().take() {
                let operations = batch["operations"].as_array().unwrap().clone();
                let project = batch["project_id"].as_str().unwrap().to_owned();
                let (db, actor) = (data.db().unwrap(), actor("cursor"));
                agent::edit_diagram(&db, &crate::app::NoKit, &project, actor, operations).unwrap();
            }
            Some(drawn)
        });

        let seen = bench.ok("render_diagram", json!({ "project_id": project }));

        assert_eq!(seen["text"], "800x400 px, revision 2, components=2");
    }

    #[test]
    fn tidy_is_announced_and_undone_in_one_step() {
        let bench = Bench::new();
        let project = bench.open("Shop");
        let call = json!({ "project_id": project });
        let empty = bench.ok("tidy_diagram", call.clone());
        assert!(empty.as_str().unwrap().contains("nothing to draw"));
        bench.ok(
            "edit_diagram",
            json!({ "project_id": project, "operations": add("API") }),
        );

        let answer = bench.ok("tidy_diagram", call);

        assert!(answer.as_str().unwrap().contains("revision 2"), "{answer}");
        let events = bench.events.lock().unwrap();
        let last = events.last().unwrap();
        assert_eq!(
            (last.revision, last.actor.as_str()),
            (2, "agent:claude-code")
        );
    }

    #[test]
    fn export_needs_a_folder_and_a_plain_name() {
        let bench = Bench::new();
        let project = bench.open("Shop");
        let call = |name: &str, format: &str| json!({ "project_id": project, "name": name, "format": format });
        bench.ok(
            "edit_diagram",
            json!({ "project_id": project, "operations": add("API") }),
        );
        let Outcome::Error(failure) = bench.call("export_diagram", call("shop", "png")) else {
            panic!("there is no folder");
        };
        assert_eq!(failure.code, "FOLDER_REFUSED");
        assert!(failure.message.contains("Link to a folder"), "{failure}");

        let folder = tempfile::tempdir().unwrap();
        let db = bench.app.db().unwrap();
        let id = projects::list(&db).unwrap()[0].id;
        sync::link(&db, id, folder.path()).unwrap();
        for name in ["../x", "/tmp/x", "con"] {
            let code = bench.code("export_diagram", call(name, "svg"));
            assert_eq!(code, "INVALID_VALUE", "{name}");
        }
        assert_eq!(
            bench.code("export_diagram", call("a", "gif")),
            "INVALID_VALUE"
        );
        for (format, start) in [("png", &b"\x89PNG"[..]), ("svg", b"<svg"), ("pdf", b"%PDF")] {
            let answer = bench.ok("export_diagram", call("shop", format));
            let path = format!("horizon/shop.{format}");
            assert!(answer.as_str().unwrap().contains(&path), "{answer}");
            let bytes = std::fs::read(folder.path().join(path)).unwrap();
            assert!(bytes.starts_with(start), "{format}");
        }
    }

    #[test]
    fn the_interface_is_told_what_an_agent_does() {
        let bench = Bench::new();

        let project = bench.open("Shop");
        bench.open("Shop");
        let batch = json!([{ "op": "add_component", "ref": "api", "name": "API" }]);
        let edited = bench.ok(
            "edit_diagram",
            json!({ "project_id": project, "operations": batch }),
        );

        assert_eq!(edited["revision"], 1);
        assert_eq!(edited["warnings"], json!(["\"API\" has no connection"]));
        assert_eq!(edited.as_object().unwrap().len(), 3);
        let events = bench.events.lock().unwrap();
        let seen: Vec<_> = events
            .iter()
            .map(|event| {
                (
                    event.revision,
                    event.actor.as_str(),
                    event.changed_ids.len(),
                )
            })
            .collect();
        // the second opening made nothing
        assert_eq!(
            seen,
            [(0, "agent:claude-code", 0), (1, "agent:claude-code", 1)]
        );
        assert_eq!(events[0].diagram_id, events[1].diagram_id);
        let text = bench.ok("get_diagram", json!({ "project_id": project }));
        let api = edited["created"]["api"].as_str().unwrap();
        assert!(text.as_str().unwrap().contains(api), "{text}");
        assert!(
            bench
                .ok("list_projects", Value::Null)
                .as_str()
                .unwrap()
                .contains("components=1")
        );
    }

    #[test]
    fn import_then_use() {
        let bench = Bench::new();
        let project = bench.open("Shop");
        let svg = r#"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9"><path fill="red" d="M1 1h7v7z"/></svg>"#;
        let picture = json!({ "project_id": project, "name": "Robot.js", "svg": svg });

        let answer = bench.ok("import_asset", picture.clone());
        let (key, name) = answer.as_str().unwrap().split_once(' ').unwrap();

        assert_eq!(name, "\"Robot.js\"");
        // sent twice, it is still one picture
        let again = bench.ok("import_asset", picture);
        assert!(
            again
                .as_str()
                .unwrap()
                .starts_with(answer.as_str().unwrap())
        );
        let batch = json!([{ "op": "add_component", "name": "Robot", "icon": key, "form": "illustration" }]);
        bench.ok(
            "edit_diagram",
            json!({ "project_id": project, "operations": batch }),
        );
        let text = bench.ok("get_diagram", json!({ "project_id": project }));
        assert!(text.as_str().unwrap().contains(key), "{text}");
    }

    #[test]
    fn import_from_the_linked_folder() {
        let bench = Bench::new();
        let project = bench.open("Shop");
        let folder = tempfile::tempdir().unwrap();
        let svg = r#"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9"><path fill="red" d="M1 1h7v7z"/></svg>"#;
        std::fs::write(folder.path().join("robot.svg"), svg).unwrap();
        // a secret under the name of a picture
        std::fs::write(folder.path().join("key.svg"), "TOKEN=hunter2 <a").unwrap();
        let call = |path: &str| json!({ "project_id": project, "name": "Robot", "path": path, "aliases": ["picking"] });
        assert_eq!(
            bench.code("import_asset", call("robot.svg")),
            "FOLDER_REFUSED"
        );
        let db = bench.app.db().unwrap();
        let id = projects::list(&db).unwrap()[0].id;
        sync::link(&db, id, folder.path()).unwrap();

        let answer = bench.ok("import_asset", call("robot.svg"));

        assert!(answer.as_str().unwrap().ends_with("\"Robot\""), "{answer}");
        let images = horizon_core::import::list_images(&db, id).unwrap();
        assert_eq!(images[0].aliases, ["picking"]);
        for path in ["key.svg", "../robot.svg", "nope.svg"] {
            let Outcome::Error(failure) = bench.call("import_asset", call(path)) else {
                panic!("{path}");
            };
            // non_image_reveals_nothing: the same words for each of them
            assert_eq!(failure.code, "FOLDER_REFUSED");
            assert!(
                failure
                    .message
                    .starts_with("there is no picture at this path"),
                "{failure}"
            );
        }
        for wrong in [
            json!({ "project_id": project, "name": "A" }),
            json!({ "project_id": project, "name": "A", "svg": svg, "path": "robot.svg" }),
            json!({ "project_id": project, "name": "A", "svg": svg, "aliases": [" "] }),
        ] {
            assert_eq!(bench.code("import_asset", wrong), "INVALID_VALUE");
        }
    }

    #[test]
    fn user_typing_refused_then_ok() {
        let bench = Bench::new();
        let project = bench.open("Shop");
        let id = ItemId::try_from(project.clone()).unwrap();
        let call = json!({ "project_id": project, "markdown": "# Shop" });

        bench.app.typing.set(id, true);
        let Outcome::Error(failure) = bench.call("update_document", call.clone()) else {
            panic!("the person is typing");
        };
        assert_eq!(failure.code, "REFUSED");
        assert!(
            failure.message.starts_with("the user is editing"),
            "{failure}"
        );
        let read = || bench.ok("get_document", json!({ "project_id": project }));
        assert_eq!(read()["hash"], Value::Null);

        bench.app.typing.set(id, false);
        let written = bench.ok("update_document", call.clone());

        assert_eq!(read()["markdown"], "# Shop");
        assert_eq!(read()["hash"], written["hash"]);
        let documents = bench.documents.lock().unwrap();
        assert_eq!(documents.len(), 1);
        assert_eq!(documents[0].project_id, id);
        assert_eq!(documents[0].hash, written["hash"].as_str().unwrap());
        assert_eq!(documents[0].actor, "agent:claude-code");
        drop(documents);
        // without the hash of the text that is there now
        assert_eq!(bench.code("update_document", call), "DOCUMENT_CHANGED");
    }

    #[test]
    fn a_picture_that_is_refused_says_what_to_do() {
        let bench = Bench::new();
        let project = bench.open("Shop");
        let call = json!({ "project_id": project, "name": "Notes", "svg": "not a picture" });

        let Outcome::Error(failure) = bench.call("import_asset", call) else {
            panic!("this is not an SVG");
        };

        assert_eq!(failure.code, "IMAGE_REFUSED");
        assert!(failure.message.contains("Nothing was added"), "{failure}");
        let unnamed = json!({ "project_id": project, "name": " ", "svg": "<svg/>" });
        assert_eq!(bench.code("import_asset", unnamed), "INVALID_VALUE");
        assert_eq!(
            bench.code("import_asset", json!({ "name": "A", "svg": "<svg/>" })),
            "NOT_FOUND"
        );
    }

    #[test]
    fn a_refused_batch_is_not_announced() {
        let bench = Bench::new();
        let project = bench.open("Shop");
        let batch = json!([{ "op": "add_component", "name": "API", "icon": "nope" }]);

        let call = json!({ "project_id": project, "operations": batch });

        let Outcome::Error(failure) = bench.call("edit_diagram", call) else {
            panic!("the icon does not exist");
        };
        assert_eq!(failure.code, "REFUSED");
        assert!(
            failure.message.starts_with("operations[0]")
                && failure.message.contains("Nothing was changed"),
            "{failure}"
        );
        assert_eq!(bench.events.lock().unwrap().len(), 1);
    }

    #[test]
    fn a_wrong_call_has_a_code() {
        let bench = Bench::new();
        let cases = [
            ("explode", Value::Null, "UNKNOWN_METHOD"),
            ("open_project", json!({}), "INVALID_VALUE"),
            (
                "open_project",
                json!({ "name": "A", "project_id": "B" }),
                "INVALID_VALUE",
            ),
            ("open_project", json!({ "name": "A" }), "NOT_FOUND"),
            ("get_diagram", json!({}), "NOT_FOUND"),
            ("edit_diagram", json!({ "operations": [] }), "NOT_FOUND"),
            ("render_diagram", json!({}), "NOT_FOUND"),
            ("check_diagram", json!({}), "NOT_FOUND"),
            ("tidy_diagram", json!({}), "NOT_FOUND"),
            (
                "export_diagram",
                json!({ "name": "a", "format": "png" }),
                "NOT_FOUND",
            ),
            (
                "edit_diagram",
                json!({ "operations": [], "position": 1 }),
                "INVALID_VALUE",
            ),
        ];
        for (method, params, code) in cases {
            assert_eq!(
                bench.code(method, params.clone()),
                code,
                "{method} {params}"
            );
        }
    }

    #[test]
    fn a_client_with_an_impossible_name_can_still_work() {
        assert_eq!(actor(" ").to_string(), "agent:agent");
        assert_eq!(actor("cursor").to_string(), "agent:cursor");
    }
}
