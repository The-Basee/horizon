//! Both ends of the link, with an app that only says who asked.

#![allow(
    clippy::unwrap_used,
    reason = "helpers of tests, outside a test function"
)]

use std::path::Path;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use horizon_mcp::address::{self, Address};
use horizon_mcp::client::Client;
use horizon_mcp::message::{Failure, Outcome, Request};
use horizon_mcp::server::{Host, serve};
use serde_json::{Value, json};
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};

#[derive(Default)]
struct FakeApp {
    agents: Mutex<Vec<Vec<String>>>,
}

impl Host for FakeApp {
    async fn call(&self, request: Request) -> Outcome {
        match request.method.as_str() {
            "list_projects" => Outcome::Ok(json!([{ "name": "Shop", "for": request.client }])),
            "echo" => {
                // the first question is answered last
                let wait = 40 - request.params.as_u64().unwrap_or_default();
                tokio::time::sleep(Duration::from_millis(wait)).await;
                Outcome::Ok(request.params)
            }
            "wait" => std::future::pending().await,
            method => Outcome::Error(Failure::new("UNKNOWN_METHOD", method)),
        }
    }

    fn agents_changed(&self, names: Vec<String>) {
        self.agents.lock().unwrap().push(names);
    }
}

fn address_in(folder: &Path) -> Address {
    Address::in_folder(folder.join("horizon"))
}

async fn start_app(address: &Address) -> (Arc<FakeApp>, tokio::task::JoinHandle<()>) {
    let app = Arc::new(FakeApp::default());
    let listener = address::listen(address).await.unwrap();
    (Arc::clone(&app), tokio::spawn(serve(listener, app)))
}

fn client(address: &Address) -> Client {
    Client::new(address.clone(), || panic!("the app already runs"))
}

/// Until `check` holds, for at most two seconds.
async fn eventually(check: impl Fn() -> bool) {
    for _ in 0..200 {
        if check() {
            return;
        }
        tokio::time::sleep(Duration::from_millis(10)).await;
    }
    panic!("this never happened");
}

#[tokio::test]
async fn parallel_calls() {
    let folder = tempfile::tempdir().unwrap();
    let address = address_in(folder.path());
    let (app, _task) = start_app(&address).await;
    let (one, two) = (Arc::new(client(&address)), Arc::new(client(&address)));

    let calls: Vec<_> = (0..40_u64)
        .map(|number| {
            let (client, name) = if number % 2 == 0 {
                (&one, "one")
            } else {
                (&two, "two")
            };
            let client = Arc::clone(client);
            tokio::spawn(async move { client.call(name, "echo", json!(number)).await })
        })
        .collect();
    for (number, call) in calls.into_iter().enumerate() {
        assert_eq!(call.await.unwrap(), Ok(json!(number)));
    }
    assert_eq!(app.agents.lock().unwrap().last().unwrap().len(), 2);

    // a client that leaves without a goodbye is forgotten, and the other goes on
    drop(one);
    eventually(|| app.agents.lock().unwrap().last().unwrap() == &["two"]).await;
    assert_eq!(two.call("two", "echo", json!(1)).await, Ok(json!(1)));
}

#[tokio::test]
async fn a_client_that_leaves_during_a_call_is_forgotten() {
    let folder = tempfile::tempdir().unwrap();
    let address = address_in(folder.path());
    let (app, _task) = start_app(&address).await;
    let waiting = tokio::spawn({
        let client = client(&address);
        async move { client.call("a", "wait", Value::Null).await }
    });
    eventually(|| app.agents.lock().unwrap().last() == Some(&vec!["a".to_owned()])).await;

    waiting.abort();

    eventually(|| app.agents.lock().unwrap().last() == Some(&Vec::new())).await;
}

#[tokio::test]
async fn starts_app_once() {
    let folder = tempfile::tempdir().unwrap();
    let address = address_in(folder.path());
    let starts = Arc::new(AtomicUsize::new(0));
    let client = {
        let (address, starts) = (address.clone(), Arc::clone(&starts));
        Client::new(address.clone(), move || {
            starts.fetch_add(1, Ordering::Relaxed);
            let address = address.clone();
            tokio::spawn(async move {
                tokio::time::sleep(Duration::from_millis(200)).await;
                start_app(&address).await.1.await
            });
            Ok(())
        })
    };

    let (one, two) = tokio::join!(
        client.call("a", "echo", json!(1)),
        client.call("a", "echo", json!(2))
    );

    assert_eq!((one, two), (Ok(json!(1)), Ok(json!(2))));
    assert_eq!(starts.load(Ordering::Relaxed), 1);
}

#[tokio::test]
async fn says_that_the_app_cannot_start() {
    let folder = tempfile::tempdir().unwrap();
    let client = Client::new(address_in(folder.path()), || {
        Err(std::io::ErrorKind::NotFound.into())
    });

    let failure = client.call("a", "echo", Value::Null).await.unwrap_err();

    assert_eq!(failure.code, "APP_NOT_FOUND");
}

#[tokio::test]
async fn app_killed_during_call() {
    let folder = tempfile::tempdir().unwrap();
    let address = address_in(folder.path());
    // a runtime that stops takes every open link with it, like the end of a program
    let app = std::thread::spawn({
        let address = address.clone();
        move || {
            tokio::runtime::Runtime::new().unwrap().block_on(async {
                let (app, _task) = start_app(&address).await;
                eventually(|| !app.agents.lock().unwrap().is_empty()).await;
            });
        }
    });
    let client = Client::new(address.clone(), || Ok(()));

    let failure = client.call("a", "wait", Value::Null).await.unwrap_err();
    assert_eq!(failure.code, "APP_CLOSED");
    app.join().unwrap();

    // the next call finds the app that was opened again
    let (_app, _task) = start_app(&address).await;
    assert_eq!(client.call("a", "echo", json!(3)).await, Ok(json!(3)));
}

#[tokio::test]
async fn a_bad_message_does_not_close_the_link() {
    let folder = tempfile::tempdir().unwrap();
    let address = address_in(folder.path());
    let (_app, _task) = start_app(&address).await;
    let stream = address::connect(&address).await.unwrap();
    let mut answers = BufReader::new(&stream).lines();

    let mut codes = Vec::new();
    let deep = "[".repeat(1_000_000);
    for line in [
        "nonsense",
        &deep,
        r#"{"id":4}"#,
        r#"{"v":99,"id":5,"method":"echo","client":"a"}"#,
        r#"{"v":1,"id":6,"method":"nothing","client":"a"}"#,
    ] {
        (&stream)
            .write_all(format!("{line}\n").as_bytes())
            .await
            .unwrap();
        let answer = answers.next_line().await.unwrap().unwrap();
        let answer: Value = serde_json::from_str(&answer).unwrap();
        codes.push((answer["id"].clone(), answer["error"]["code"].clone()));
    }

    let expected = [
        (0, "INVALID_MESSAGE"),
        (0, "INVALID_MESSAGE"),
        (4, "INVALID_MESSAGE"),
        (5, "VERSION"),
        (6, "UNKNOWN_METHOD"),
    ];
    assert_eq!(codes, expected.map(|(id, code)| (json!(id), json!(code))));
}

#[tokio::test]
async fn a_second_app_does_not_take_the_socket() {
    let folder = tempfile::tempdir().unwrap();
    let address = address_in(folder.path());
    let (_app, _task) = start_app(&address).await;

    assert!(address::listen(&address).await.is_err());
    assert_eq!(
        client(&address).call("a", "echo", json!(1)).await,
        Ok(json!(1))
    );
}

#[cfg(unix)]
#[tokio::test]
async fn socket_mode_0600() {
    use std::os::unix::fs::PermissionsExt;
    let folder = tempfile::tempdir().unwrap();
    let place = folder.path().join("horizon");
    std::fs::create_dir(&place).unwrap();
    std::fs::set_permissions(&place, std::fs::Permissions::from_mode(0o755)).unwrap();

    let (_app, _task) = start_app(&address_in(folder.path())).await;

    let mode = |path: &Path| path.metadata().unwrap().permissions().mode() & 0o777;
    assert_eq!(mode(&place), 0o700);
    assert_eq!(mode(&place.join("agent.sock")), 0o600);
}

#[cfg(unix)]
#[tokio::test]
async fn stale_socket() {
    let folder = tempfile::tempdir().unwrap();
    let place = folder.path().join("horizon");
    std::fs::create_dir(&place).unwrap();
    // its program ended, and the file stays
    drop(std::os::unix::net::UnixListener::bind(place.join("agent.sock")).unwrap());

    let address = address_in(folder.path());
    let (_app, _task) = start_app(&address).await;

    assert_eq!(
        client(&address).call("a", "echo", json!(1)).await,
        Ok(json!(1))
    );
}

/// The real program, as an AI client starts it: every line of its stdout is a message of MCP.
#[cfg(target_os = "linux")]
#[tokio::test]
async fn handshake_and_stdout_only_protocol() {
    use tokio::io::AsyncReadExt;
    let folder = tempfile::tempdir().unwrap();
    let (_app, _task) = start_app(&address_in(folder.path())).await;
    let mut program = tokio::process::Command::new(env!("CARGO_BIN_EXE_horizon-mcp"))
        .env("XDG_RUNTIME_DIR", folder.path())
        .stdin(std::process::Stdio::piped())
        .stdout(std::process::Stdio::piped())
        .kill_on_drop(true)
        .spawn()
        .unwrap();
    let mut stdin = program.stdin.take().unwrap();
    let mut stdout = BufReader::new(program.stdout.take().unwrap()).lines();

    let mut ask = async |message: Value, has_answer: bool| {
        stdin
            .write_all(format!("{message}\n").as_bytes())
            .await
            .unwrap();
        if !has_answer {
            return Value::Null;
        }
        let line = stdout.next_line().await.unwrap().unwrap();
        let answer: Value = serde_json::from_str(&line).unwrap();
        assert_eq!(answer["jsonrpc"], "2.0");
        answer["result"].clone()
    };
    let hello = json!({ "protocolVersion": "2025-06-18", "capabilities": {}, "clientInfo": { "name": "claude-code", "version": "1" } });
    let answer = ask(
        json!({ "jsonrpc": "2.0", "id": 1, "method": "initialize", "params": hello }),
        true,
    )
    .await;
    assert_eq!(answer["serverInfo"]["name"], "horizon-mcp");
    ask(
        json!({ "jsonrpc": "2.0", "method": "notifications/initialized" }),
        false,
    )
    .await;
    let tools = ask(
        json!({ "jsonrpc": "2.0", "id": 2, "method": "tools/list" }),
        true,
    )
    .await;
    assert_eq!(tools["tools"].as_array().unwrap().len(), 12);
    let call = json!({ "name": "list_projects", "arguments": {} });
    let answer = ask(
        json!({ "jsonrpc": "2.0", "id": 3, "method": "tools/call", "params": call }),
        true,
    )
    .await;
    // the name the client gave is the one the app sees
    let text: Value = serde_json::from_str(answer["content"][0]["text"].as_str().unwrap()).unwrap();
    assert_eq!(text, json!([{ "name": "Shop", "for": "claude-code" }]));

    // the end of stdin ends the program, and nothing else was written
    drop(stdin);
    let mut rest = String::new();
    stdout.into_inner().read_to_string(&mut rest).await.unwrap();
    assert_eq!(rest, "");
    assert!(program.wait().await.unwrap().success());
}
