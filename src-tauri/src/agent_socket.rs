//! Answers the agents that call through `horizon-mcp`.

use std::sync::Arc;

use horizon_core::agent::{self, Wanted};
use horizon_core::ops::Actor;
use horizon_mcp::address::{self, Address};
use horizon_mcp::message::{Failure, Outcome, Request};
use horizon_mcp::params::{EditDiagram, GetDiagram, ImportAsset, OpenProject, SearchKit};
use horizon_mcp::server::{self, Host};
use serde::Serialize;
use serde::de::DeserializeOwned;
use serde_json::Value;
use tauri::{AppHandle, Manager};

use crate::app::App;
use crate::background;
use crate::error::{AppError, AppErrorCode};
use crate::events::{DiagramChanged, Saved};

struct Desk(AppHandle);

impl Host for Desk {
    async fn call(&self, request: Request) -> Outcome {
        answer(&self.0.state::<App>(), request).await
    }

    fn agents_changed(&self, names: Vec<String>) {
        background::agents_changed(&self.0, names);
    }
}

async fn answer(app: &App, request: Request) -> Outcome {
    let Request { client, params, .. } = request;
    match request.method.as_str() {
        "list_projects" => outcome(app.run(agent::list_projects).await),
        "open_project" => outcome(open_project(app, &client, params).await),
        "search_kit" => outcome(search_kit(app, params).await),
        "import_asset" => outcome(import_asset(app, params).await),
        "get_diagram" => outcome(get_diagram(app, params).await),
        "edit_diagram" => outcome(edit_diagram(app, &client, params).await),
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
    } = read(params)?;
    app.run(move |db| agent::import_asset(db, &project_id.unwrap_or_default(), &name, svg))
        .await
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

    use serde_json::json;
    use tauri::async_runtime::block_on;

    use super::*;

    struct Bench {
        app: App,
        events: Arc<Mutex<Vec<DiagramChanged>>>,
        _folder: tempfile::TempDir,
    }

    impl Bench {
        /// Without a kit: no icon exists.
        fn new() -> Self {
            let folder = tempfile::tempdir().unwrap();
            let events = Arc::new(Mutex::new(Vec::new()));
            let sent = events.clone();
            let kit = folder.path().join("kit.db");
            let app = App::open(folder.path(), &kit, move |change| {
                if let Saved::Diagram(change) = change {
                    sent.lock().unwrap().push(change);
                }
            });
            Self {
                app,
                events,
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
            block_on(answer(&self.app, request))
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
        assert_eq!(bench.ok("import_asset", picture), answer);
        let batch = json!([{ "op": "add_component", "name": "Robot", "icon": key, "form": "illustration" }]);
        bench.ok(
            "edit_diagram",
            json!({ "project_id": project, "operations": batch }),
        );
        let text = bench.ok("get_diagram", json!({ "project_id": project }));
        assert!(text.as_str().unwrap().contains(key), "{text}");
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
