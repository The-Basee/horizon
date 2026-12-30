//! Answers the agents that call through `horizon-mcp`.

use std::sync::Arc;

use horizon_core::projects;
use horizon_mcp::address::{self, Address};
use horizon_mcp::message::{Failure, Outcome, Request};
use horizon_mcp::server::{self, Host};
use serde::Serialize;
use tauri::{AppHandle, Manager};

use crate::app::App;
use crate::background;
use crate::error::AppError;

struct Desk(AppHandle);

impl Host for Desk {
    async fn call(&self, request: Request) -> Outcome {
        let app = self.0.state::<App>();
        match request.method.as_str() {
            "list_projects" => outcome(app.run(projects::list).await),
            method => Outcome::Error(Failure::new(
                "UNKNOWN_METHOD",
                format!("this version of Horizon has no \"{method}\""),
            )),
        }
    }

    fn agents_changed(&self, names: Vec<String>) {
        background::agents_changed(&self.0, names);
    }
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
    use super::*;
    use crate::error::AppErrorCode;

    #[test]
    fn a_refusal_keeps_its_code_and_its_message() {
        let refused: Result<(), _> = Err(AppError::new(AppErrorCode::NotFound, "no such project"));
        assert_eq!(
            outcome(refused),
            Outcome::Error(Failure::new("NOT_FOUND", "no such project"))
        );
    }
}
