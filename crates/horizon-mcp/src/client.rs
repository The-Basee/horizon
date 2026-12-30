//! The end of the link that is in `horizon-mcp`.

use std::collections::HashMap;
use std::io;
use std::process::{Command, Stdio};
use std::sync::{Arc, Mutex, PoisonError};
use std::time::{Duration, Instant};

use interprocess::local_socket::tokio::Stream;
use serde_json::Value;
use tokio::io::{AsyncWriteExt, BufReader};
use tokio::sync::{mpsc, oneshot};

use crate::address::{self, Address};
use crate::message::{Failure, Outcome, Reply, Request, VERSION, read_line, to_line};

/// How long the app may take to start.
const START: Duration = Duration::from_secs(10);
/// How long a call may take. Longer than any answer, so that a stuck app never holds an agent.
const CALL: Duration = Duration::from_secs(60);

/// Finds the app, starts it when it is closed, and passes it the calls.
pub struct Client {
    address: Address,
    start: Box<dyn Fn() -> io::Result<()> + Send + Sync>,
    link: tokio::sync::Mutex<Option<Link>>,
}

/// The calls that wait for an answer. Nothing when the link is broken.
type Waiting = Arc<Mutex<Option<HashMap<u64, oneshot::Sender<Outcome>>>>>;

#[derive(Clone)]
struct Link {
    lines: mpsc::Sender<Vec<u8>>,
    waiting: Waiting,
}

impl Client {
    /// `start` starts the app and does not wait for it.
    pub fn new(
        address: Address,
        start: impl Fn() -> io::Result<()> + Send + Sync + 'static,
    ) -> Self {
        Self {
            address,
            start: Box::new(start),
            link: tokio::sync::Mutex::default(),
        }
    }

    /// Asks the app, for the AI client called `client`.
    ///
    /// # Errors
    /// The refusal of the app, or why it did not answer.
    pub async fn call(&self, client: &str, method: &str, params: Value) -> Result<Value, Failure> {
        static NEXT: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(1);
        let id = NEXT.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
        let line = to_line(&Request {
            v: VERSION,
            id,
            method: method.to_owned(),
            client: client.to_owned(),
            params,
        })
        .map_err(|error| Failure::new("INVALID_MESSAGE", error.to_string()))?;

        let link = self.link().await?;
        let answer = link.expect(id).ok_or_else(closed)?;
        link.lines.send(line).await.map_err(|_| closed())?;
        match tokio::time::timeout(CALL, answer).await {
            Ok(Ok(Outcome::Ok(value))) => Ok(value),
            Ok(Ok(Outcome::Error(failure))) => Err(failure),
            Ok(Err(_)) => Err(closed()),
            Err(_) => {
                link.with_waiting(|waiting| waiting.remove(&id));
                Err(Failure::new(
                    "TIMEOUT",
                    "Horizon did not answer in time. Try again.",
                ))
            }
        }
    }

    /// The open link, or a new one. Calls at the same moment share it, and start the app once.
    async fn link(&self) -> Result<Link, Failure> {
        let mut link = self.link.lock().await;
        if let Some(open) = link.as_ref().filter(|link| link.is_open()) {
            return Ok(open.clone());
        }
        let stream = self.reach().await?;
        Ok(link.insert(Link::new(stream)).clone())
    }

    async fn reach(&self) -> Result<Stream, Failure> {
        if let Ok(stream) = address::connect(&self.address).await {
            return Ok(stream);
        }
        let not_found = |error: io::Error| {
            eprintln!("the app could not be started: {error}");
            Failure::new(
                "APP_NOT_FOUND",
                "Horizon could not be started. Ask the person to open it, then try again.",
            )
        };
        (self.start)().map_err(not_found)?;
        let since = Instant::now();
        loop {
            tokio::time::sleep(Duration::from_millis(50)).await;
            match address::connect(&self.address).await {
                Ok(stream) => return Ok(stream),
                Err(error) if since.elapsed() > START => return Err(not_found(error)),
                Err(_) => {}
            }
        }
    }
}

impl Link {
    fn new(stream: Stream) -> Self {
        let (lines, mut next) = mpsc::channel::<Vec<u8>>(16);
        let waiting: Waiting = Arc::new(Mutex::new(Some(HashMap::new())));
        let link = Self {
            lines,
            waiting: Arc::clone(&waiting),
        };
        tokio::spawn(async move {
            let write = async {
                while let Some(line) = next.recv().await {
                    if (&stream).write_all(&line).await.is_err() {
                        break;
                    }
                }
            };
            // ends when the app is gone, or when nobody holds this link any more
            tokio::select! {
                () = read(&stream, &waiting) => {}
                () = write => {}
            }
            // each call that waits now learns that the app is gone
            waiting
                .lock()
                .unwrap_or_else(PoisonError::into_inner)
                .take();
        });
        link
    }

    fn is_open(&self) -> bool {
        self.with_waiting(|_| ()).is_some()
    }

    fn expect(&self, id: u64) -> Option<oneshot::Receiver<Outcome>> {
        let (sender, receiver) = oneshot::channel();
        self.with_waiting(|waiting| waiting.insert(id, sender))?;
        Some(receiver)
    }

    fn with_waiting<T>(
        &self,
        action: impl FnOnce(&mut HashMap<u64, oneshot::Sender<Outcome>>) -> T,
    ) -> Option<T> {
        with(&self.waiting, action)
    }
}

/// Gives each answer to the call that waits for it.
async fn read(stream: &Stream, waiting: &Waiting) {
    let mut from = BufReader::new(stream);
    while let Ok(Some(line)) = read_line(&mut from).await {
        match serde_json::from_slice::<Reply>(&line) {
            Ok(Reply { id, outcome, .. }) => {
                if let Some(call) = with(waiting, |waiting| waiting.remove(&id)).flatten() {
                    // the agent may have cancelled the call
                    let _ = call.send(outcome);
                }
            }
            Err(error) => eprintln!("an answer of the app cannot be read: {error}"),
        }
    }
}

fn with<T>(
    waiting: &Waiting,
    action: impl FnOnce(&mut HashMap<u64, oneshot::Sender<Outcome>>) -> T,
) -> Option<T> {
    waiting
        .lock()
        .unwrap_or_else(PoisonError::into_inner)
        .as_mut()
        .map(action)
}

fn closed() -> Failure {
    Failure::new(
        "APP_CLOSED",
        "Horizon was closed during the call. Try again to start it.",
    )
}

/// Starts the app that is installed beside this program, without a window.
///
/// # Errors
/// When it is not there, or the system refuses.
pub fn start_the_app() -> io::Result<()> {
    let app = if cfg!(windows) {
        "horizon.exe"
    } else {
        "horizon"
    };
    let mut command = Command::new(std::env::current_exe()?.with_file_name(app));
    // stdout belongs to the protocol of the AI client
    command
        .arg("--background")
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    // the app goes on when the AI client stops this program
    #[cfg(unix)]
    std::os::unix::process::CommandExt::process_group(&mut command, 0);
    #[cfg(windows)]
    {
        const DETACHED_PROCESS: u32 = 0x8;
        const CREATE_NEW_PROCESS_GROUP: u32 = 0x200;
        std::os::windows::process::CommandExt::creation_flags(
            &mut command,
            DETACHED_PROCESS | CREATE_NEW_PROCESS_GROUP,
        );
    }
    command.spawn()?;
    Ok(())
}
