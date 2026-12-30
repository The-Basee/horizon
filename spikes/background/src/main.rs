//! Asks a hidden web view for a computation, and measures the answer. See `docs/decisions/background.md`.
//!
//! `background-spike --measure [--minutes 10] [--throttling-off]` starts the app, puts its window in each situation and
//! prints one CSV line for each call. `--shown` and `--never-shown` do only one part,
//! so that two machines can wait side by side.

use std::collections::HashMap;
use std::error::Error;
use std::io::{BufRead, BufReader, Write};
use std::process::{Child, Command};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::mpsc::{Receiver, Sender, channel};
use std::sync::{Mutex, PoisonError};
use std::thread;
use std::time::{Duration, Instant};

use tauri::utils::config::BackgroundThrottlingPolicy;
use tauri::{AppHandle, Emitter, Manager, State, WebviewUrl, WebviewWindowBuilder};

type Outcome<T> = Result<T, Box<dyn Error>>;

const LIMIT: Duration = Duration::from_secs(60);

fn main() -> Outcome<()> {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let has = |name: &str| args.iter().any(|arg| arg == name);
    if has("--measure") {
        let minutes = args
            .iter()
            .position(|arg| arg == "--minutes")
            .and_then(|at| args.get(at + 1))
            .map_or(Ok(10), |text| text.parse())?;
        let option: &[&str] = if has("--throttling-off") {
            &["--throttling-off"]
        } else {
            &[]
        };
        println!("situation,total_ms,worker_ms,window");
        if !has("--never-shown") {
            measure(minutes, option)?;
        }
        if !has("--shown") {
            measure_never_shown(minutes, option)?;
        }
        Ok(())
    } else {
        app(has("--background"), has("--throttling-off"))
    }
}

// the link: private on Unix. shortcut: a local port on Windows, the named pipe is part of A1.1
#[cfg(unix)]
mod link {
    pub use std::os::unix::net::{UnixListener as Listener, UnixStream as Stream};
    fn path() -> std::path::PathBuf {
        std::env::temp_dir().join("horizon-spike.sock")
    }
    pub fn listen() -> std::io::Result<Listener> {
        let _ = std::fs::remove_file(path());
        Listener::bind(path())
    }
    pub fn connect() -> std::io::Result<Stream> {
        Stream::connect(path())
    }
}
#[cfg(windows)]
mod link {
    pub use std::net::{TcpListener as Listener, TcpStream as Stream};
    const ADDRESS: &str = "127.0.0.1:47811";
    pub fn listen() -> std::io::Result<Listener> {
        Listener::bind(ADDRESS)
    }
    pub fn connect() -> std::io::Result<Stream> {
        Stream::connect(ADDRESS)
    }
}

// ---- the app

#[derive(Default)]
struct Waiting {
    next: AtomicU64,
    calls: Mutex<HashMap<u64, Sender<f64>>>,
}

#[tauri::command]
fn answer(waiting: State<'_, Waiting>, id: u64, ms: f64) {
    let mut calls = waiting.calls.lock().unwrap_or_else(PoisonError::into_inner);
    if let Some(call) = calls.remove(&id) {
        let _ = call.send(ms);
    }
}

/// The page listens: from now on the socket is open.
#[tauri::command]
fn ready(app: AppHandle) {
    thread::spawn(move || {
        if let Err(error) = serve(&app) {
            eprintln!("the socket failed: {error}");
            app.exit(1);
        }
    });
}

fn app(is_background: bool, is_throttling_off: bool) -> Outcome<()> {
    tauri::Builder::default()
        .manage(Waiting::default())
        .invoke_handler(tauri::generate_handler![answer, ready])
        .setup(move |app| {
            #[cfg(target_os = "macos")]
            if is_background {
                app.set_activation_policy(tauri::ActivationPolicy::Accessory);
            }
            let mut window = WebviewWindowBuilder::new(app, "main", WebviewUrl::default())
                .title("Background spike")
                .visible(!is_background)
                .focused(!is_background);
            if is_throttling_off {
                window = window.background_throttling(BackgroundThrottlingPolicy::Disabled);
            }
            window.build()?;
            Ok(())
        })
        .run(tauri::generate_context!())?;
    Ok(())
}

fn serve(app: &AppHandle) -> Outcome<()> {
    for stream in link::listen()?.incoming() {
        // a client that leaves early must not stop the others
        if let Err(error) = stream.map_err(Into::into).and_then(|it| reply(app, it)) {
            eprintln!("a client left: {error}");
        }
    }
    Ok(())
}

fn reply(app: &AppHandle, mut stream: link::Stream) -> Outcome<()> {
    let mut line = String::new();
    BufReader::new(&stream).read_line(&mut line)?;
    if line.is_empty() {
        return Ok(());
    }
    let reply = obey(app, line.trim()).unwrap_or_else(|error| format!("error {error}"));
    writeln!(stream, "{reply}")?;
    Ok(())
}

fn obey(app: &AppHandle, order: &str) -> Outcome<String> {
    let window = app.get_webview_window("main").ok_or("no window")?;
    match order {
        "compute" => {
            let waiting = app.state::<Waiting>();
            let id = waiting.next.fetch_add(1, Ordering::Relaxed);
            let (sender, receiver): (_, Receiver<f64>) = channel();
            waiting
                .calls
                .lock()
                .unwrap_or_else(PoisonError::into_inner)
                .insert(id, sender);
            app.emit("question", id)?;
            return Ok(receiver.recv_timeout(LIMIT)?.to_string());
        }
        "show" => {
            window.unminimize()?;
            window.show()?;
            window.set_focus()?;
        }
        "cover" => {
            WebviewWindowBuilder::new(app, "cover", WebviewUrl::default())
                .maximized(true)
                .always_on_top(true)
                .build()?;
        }
        "uncover" => {
            if let Some(cover) = app.get_webview_window("cover") {
                cover.destroy()?;
            }
        }
        "minimize" => window.minimize()?,
        "hide" => window.hide()?,
        "state" => {
            return Ok(format!(
                "visible={} minimized={} focused={}",
                window.is_visible()?,
                window.is_minimized()?,
                window.is_focused()?
            ));
        }
        "quit" => app.exit(0),
        _ => return Err("unknown order".into()),
    }
    Ok("ok".to_owned())
}

// ---- the client

fn ask(order: &str) -> Outcome<String> {
    let mut stream = link::connect()?;
    writeln!(stream, "{order}")?;
    let mut reply = String::new();
    BufReader::new(stream).read_line(&mut reply)?;
    let reply = reply.trim().to_owned();
    if reply.is_empty() || reply.starts_with("error") {
        return Err(format!("{order}: {reply}").into());
    }
    Ok(reply)
}

fn start(args: &[&str]) -> Outcome<Child> {
    Ok(Command::new(std::env::current_exe()?).args(args).spawn()?)
}

fn wait_for_the_socket(since: Instant) -> Outcome<()> {
    while link::connect().is_err() {
        if since.elapsed() > LIMIT {
            return Err("the app did not start".into());
        }
        thread::sleep(Duration::from_millis(20));
    }
    Ok(())
}

fn stop(mut app: Child) {
    // the app may close the link before it answers
    let _ = ask("quit");
    let _ = app.wait();
}

fn call(situation: &str, since: Instant) {
    let (total, inside) = match ask("compute") {
        Ok(inside) => (since.elapsed().as_millis().to_string(), inside),
        Err(error) => (format!("none ({error})"), String::new()),
    };
    let state = ask("state").unwrap_or_else(|error| error.to_string());
    println!("{situation},{total},{inside},{state}");
}

fn several(situation: &str) {
    for _ in 0..5 {
        call(situation, Instant::now());
    }
}

fn measure(minutes: u64, option: &[&str]) -> Outcome<()> {
    // nothing runs: the time includes the start of the app
    for _ in 0..3 {
        let since = Instant::now();
        let app = start(&[&["--background"], option].concat())?;
        wait_for_the_socket(since)?;
        call("closed", since);
        stop(app);
    }

    let app = start(option)?;
    wait_for_the_socket(Instant::now())?;
    let settle = || thread::sleep(Duration::from_secs(3));
    settle();
    several("visible");
    for (order, situation, back) in [
        ("cover", "covered", "uncover"),
        ("minimize", "minimised", "show"),
        ("hide", "hidden", "show"),
    ] {
        ask(order)?;
        settle();
        several(situation);
        ask(back)?;
        settle();
    }
    ask("hide")?;
    thread::sleep(Duration::from_secs(minutes * 60));
    call(&format!("hidden {minutes} min first"), Instant::now());
    several(&format!("hidden {minutes} min next"));
    stop(app);
    Ok(())
}

/// An app that an agent started: nobody ever saw its window.
fn measure_never_shown(minutes: u64, option: &[&str]) -> Outcome<()> {
    let app = start(&[&["--background"], option].concat())?;
    wait_for_the_socket(Instant::now())?;
    thread::sleep(Duration::from_secs(minutes * 60));
    call(&format!("never shown {minutes} min first"), Instant::now());
    several(&format!("never shown {minutes} min next"));
    stop(app);
    Ok(())
}
